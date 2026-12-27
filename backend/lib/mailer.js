const nodemailer = require("nodemailer");
const { pool } = require("../db");

/*
 * Outgoing email. The account is set from the admin panel
 * (Settings → Email) and stored in the settings row. The env vars below are
 * only a fallback for installs that set them before the panel existed:
 *   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM, SMTP_SECURE
 *
 * Two providers:
 *   smtp   — any mailbox (Gmail app password, Outlook, Zoho, Hostinger, …)
 *   resend — resend.com HTTP API (just an API key, no SMTP)
 */

const CACHE_MS = 15_000;
let _settings = null;
let _settingsAt = 0;

async function loadSettings() {
  if (_settings && Date.now() - _settingsAt < CACHE_MS) return _settings;
  try {
    const { rows } = await pool.query("SELECT data FROM settings WHERE id = 'main'");
    _settings = rows[0]?.data || {};
  } catch {
    _settings = _settings || {};
  }
  _settingsAt = Date.now();
  return _settings;
}

/** Call after the settings row changes so the next email uses the new account. */
function invalidate() {
  _settings = null;
  _transporter = null;
  _transporterKey = "";
}

/** The active email account, from the panel first and env second. */
async function getConfig() {
  const s = await loadSettings();
  const provider = s.emailProvider === "resend" ? "resend" : "smtp";
  const fromName = (s.emailFromName || s.storeName || "").trim();

  if (provider === "resend") {
    const key = (s.resendApiKey || "").trim();
    const fromEmail = (s.emailFromAddress || "").trim();
    if (!key || !fromEmail) return null;
    return { provider, key, fromEmail, fromName, replyTo: s.contactEmail || "" };
  }

  const host = (s.smtpHost || process.env.SMTP_HOST || "").trim();
  const user = (s.smtpUser || process.env.SMTP_USER || "").trim();
  const pass = s.smtpPass || process.env.SMTP_PASS || "";
  if (!host || !user || !pass) return null;
  const port = Number(s.smtpPort || process.env.SMTP_PORT) || 587;
  const secure = s.smtpHost
    ? (s.smtpSecure === undefined ? port === 465 : !!s.smtpSecure)
    : String(process.env.SMTP_SECURE || "").toLowerCase() === "true" || port === 465;
  const fromEmail = (s.emailFromAddress || "").trim() || user;
  const envFrom = !s.smtpHost && process.env.SMTP_FROM;
  return { provider, host, port, secure, user, pass, fromEmail, fromName, envFrom, replyTo: s.contactEmail || "" };
}

let _transporter = null;
let _transporterKey = "";
function smtpTransport(cfg) {
  const key = [cfg.host, cfg.port, cfg.secure, cfg.user, cfg.pass].join("|");
  if (_transporter && _transporterKey === key) return _transporter;
  _transporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: { user: cfg.user, pass: cfg.pass },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
  });
  _transporterKey = key;
  return _transporter;
}

async function isConfigured() {
  return !!(await getConfig());
}

function fromHeader(cfg) {
  if (cfg.envFrom) return cfg.envFrom;
  const name = cfg.fromName.replace(/["<>]/g, "");
  return name ? `"${name}" <${cfg.fromEmail}>` : cfg.fromEmail;
}

/** Plain-text fallback so spam filters and old clients get something readable. */
function htmlToText(html) {
  return String(html || "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();
}

/**
 * Send one email. Never throws.
 * Returns { ok: true } | { ok: false, error } | { skipped: true } (no account set).
 */
async function sendMail({ to, subject, html, text, replyTo }) {
  if (!to) return { skipped: true };
  const cfg = await getConfig();
  if (!cfg) return { skipped: true };
  const plain = text || htmlToText(html);
  const reply = replyTo || cfg.replyTo || undefined;
  try {
    if (cfg.provider === "resend") {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${cfg.key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: fromHeader(cfg), to: [to], subject, html, text: plain, ...(reply ? { reply_to: reply } : {}) }),
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) return { ok: false, error: body.message || `Resend ${r.status}` };
      return { ok: true, messageId: body.id };
    }
    const info = await smtpTransport(cfg).sendMail({ from: fromHeader(cfg), to, subject, html, text: plain, ...(reply ? { replyTo: reply } : {}) });
    return { ok: true, messageId: info.messageId };
  } catch (e) {
    console.error("sendMail error:", e.message);
    return { ok: false, error: e.message };
  }
}

/** Turn a provider error into a sentence the store owner can act on. */
function explainError(msg = "") {
  const m = String(msg);
  if (/Invalid login|535|Username and Password not accepted|authentication failed|EAUTH/i.test(m))
    return "الإيميل أو كلمة السر غلط. مع Gmail لازم تستعمل «كلمة سر التطبيقات» مش كلمة سر حسابك.";
  if (/ENOTFOUND|getaddrinfo/i.test(m)) return "عنوان السيرفر (Host) غلط.";
  if (/ETIMEDOUT|ECONNREFUSED|timeout|Greeting never received/i.test(m))
    return "ما قدرنا نوصل للسيرفر. جرّب المنفذ 465 مع SSL، أو 587 بدونه.";
  if (/wrong version number|SSL routines/i.test(m)) return "إعداد SSL ما بيناسب المنفذ. 465 = SSL مفعّل، 587 = SSL متوقف.";
  if (/domain is not verified|not verified/i.test(m)) return "الدومين تبع إيميل المرسل لسا مش موثّق عند Resend.";
  return m;
}

module.exports = { sendMail, isConfigured, getConfig, invalidate, loadSettings, explainError };
