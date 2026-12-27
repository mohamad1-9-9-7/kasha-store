const express = require("express");
const router = express.Router();
const crypto = require("crypto");
const rateLimit = require("express-rate-limit");
const { pool } = require("../db");
const { requireAdmin } = require("../middleware/auth");
const { sendMail, isConfigured: mailConfigured } = require("../lib/mailer");

// Errors that happen in customers' browsers, so the admin hears about them.
// The browser POSTs here (src/utils/errorReporter.js); the same error is grouped
// by fingerprint, and the admin gets at most one alert per error per 6 hours.

const reportLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false });
const ALERT_EVERY_MS = 6 * 60 * 60 * 1000;

const clip = (v, n) => String(v ?? "").slice(0, n);

// Noise from browser extensions, ad blockers and flaky networks — not our bugs.
const IGNORE = [/ResizeObserver loop/i, /^Script error\.?$/i, /extension:\/\//i, /Failed to fetch/i, /NetworkError/i, /Load failed/i];

// The browser sends text/plain (sendBeacon without a CORS preflight).
router.post("/", reportLimiter, express.text({ type: "text/plain", limit: "20kb" }), async (req, res) => {
  res.status(204).end(); // never make the browser wait or retry
  try {
    let b = req.body || {};
    if (typeof b === "string") { try { b = JSON.parse(b); } catch { return; } }
    const message = clip(b.message, 500);
    if (!message || IGNORE.some((re) => re.test(message))) return;
    const stack = clip(b.stack, 2000);
    // Group by message + first stack frame (line numbers change per build, so drop them)
    const frame = (stack.split("\n")[1] || "").replace(/:\d+:\d+/g, "");
    const fingerprint = crypto.createHash("sha1").update(message + "|" + frame).digest("hex");

    const { rows } = await pool.query(
      `INSERT INTO client_errors (fingerprint, message, stack, url, ua, source)
         VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (fingerprint) DO UPDATE
         SET count = client_errors.count + 1, last_seen = NOW(),
             url = EXCLUDED.url, ua = EXCLUDED.ua
       RETURNING count, notified_at`,
      [fingerprint, message, stack, clip(b.url, 300), clip(b.ua, 200), clip(b.source, 40)]
    );
    const row = rows[0];
    const due = !row.notified_at || Date.now() - new Date(row.notified_at).getTime() > ALERT_EVERY_MS;
    if (due) {
      await pool.query("UPDATE client_errors SET notified_at = NOW() WHERE fingerprint = $1", [fingerprint]);
      alertAdmin({ message, url: clip(b.url, 300), count: row.count }).catch(() => {});
    }
  } catch (e) {
    console.error("client-errors:", e.message);
  }
});

async function alertAdmin({ message, url, count }) {
  const { rows } = await pool.query("SELECT data FROM settings WHERE id = 'main'");
  const s = rows[0]?.data || {};
  const text = `🐛 خطأ عند زبون في الموقع\n${message}\nالصفحة: ${url || "-"}\nعدد المرات: ${count}`;
  if (s.telegramBotToken && s.telegramChatId) {
    await fetch(`https://api.telegram.org/bot${s.telegramBotToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: s.telegramChatId, text }),
    });
  } else if (s.storeEmail && (await mailConfigured())) {
    const esc = (t) => String(t).replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]));
    await sendMail({ to: s.storeEmail, subject: "🐛 خطأ عند زبون في الموقع", html: `<pre dir="auto">${esc(text)}</pre>` });
  }
  console.error("[client-error]", message, url, `x${count}`);
}

// Admin: latest errors, most recent first.
router.get("/", requireAdmin, async (req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT fingerprint, message, stack, url, ua, source, count, first_seen, last_seen FROM client_errors ORDER BY last_seen DESC LIMIT 50"
    );
    res.json(rows);
  } catch (e) {
    console.error("GET client-errors:", e.message);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// Admin: mark fixed (delete) one error, or all with ?all=1.
router.delete("/:fingerprint", requireAdmin, async (req, res) => {
  try {
    if (req.params.fingerprint === "all") await pool.query("DELETE FROM client_errors");
    else await pool.query("DELETE FROM client_errors WHERE fingerprint = $1", [req.params.fingerprint]);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

module.exports = router;
