const router = require("express").Router();
const { pool } = require("../db");
const { requireAdmin } = require("../middleware/auth");
const { sendMail, isConfigured: isMailConfigured } = require("../lib/mailer");

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// POST /api/stock-alerts  — subscribe to a product's restock
//   body: { productId, email? , phone? }
// Guest-friendly: no auth required. One email per product (duplicate => no-op).
router.post("/", async (req, res) => {
  try {
    const productId = String(req.body?.productId || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const phone = String(req.body?.phone || "").trim();
    if (!productId) return res.status(400).json({ error: "المنتج مطلوب" });
    if (!email && !phone) return res.status(400).json({ error: "أدخل بريد إلكتروني أو رقم هاتف" });
    if (email && (!EMAIL_RE.test(email) || email.length > 254)) {
      return res.status(400).json({ error: "البريد الإلكتروني غير صالح" });
    }

    // Verify product exists — cheap, and keeps junk out of the table
    const { rows: pRows } = await pool.query("SELECT 1 FROM products WHERE id = $1", [productId]);
    if (!pRows.length) return res.status(404).json({ error: "المنتج غير موجود" });

    // De-dup against pending alerts for the same contact
    const { rows: existing } = await pool.query(
      `SELECT id FROM stock_alerts
        WHERE product_id = $1 AND notified_at IS NULL
          AND ((email IS NOT NULL AND email = $2) OR (phone IS NOT NULL AND phone = $3))
        LIMIT 1`,
      [productId, email || null, phone || null]
    );
    if (existing.length) {
      return res.json({ ok: true, already: true });
    }

    await pool.query(
      `INSERT INTO stock_alerts (product_id, email, phone, user_id)
       VALUES ($1, $2, $3, $4)`,
      [productId, email || null, phone || null, null]
    );
    res.json({ ok: true });
  } catch (e) {
    console.error("POST /stock-alerts:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// GET /api/stock-alerts  — admin only, list waiters grouped by product
router.get("/", requireAdmin, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT sa.product_id, COUNT(*)::int AS pending,
              MAX(sa.created_at) AS last_signup,
              COALESCE(p.data->>'name', sa.product_id) AS product_name,
              CASE WHEN p.data->>'stock' ~ '^\\s*[0-9]+\\s*$' THEN (p.data->>'stock')::int END AS current_stock
         FROM stock_alerts sa
         LEFT JOIN products p ON p.id = sa.product_id
        WHERE sa.notified_at IS NULL
        GROUP BY sa.product_id, p.data
        ORDER BY pending DESC, last_signup DESC`
    );
    res.json(rows);
  } catch (e) {
    console.error("GET /stock-alerts:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// Send pending alerts for a single product. Called from products PATCH when
// stock crosses from 0 to positive. Idempotent — only hits each subscriber once.
async function notifyRestock(productId) {
  try {
    const { rows: pRows } = await pool.query(
      `SELECT data->>'name' AS name, data->>'image' AS image,
              CASE WHEN data->>'price' ~ '^\\s*[0-9]+(\\.[0-9]+)?\\s*$' THEN (data->>'price')::numeric ELSE 0 END AS price
         FROM products WHERE id = $1`,
      [productId]
    );
    if (!pRows.length) return;
    const prod = pRows[0];

    const { rows: subs } = await pool.query(
      "SELECT id, email FROM stock_alerts WHERE product_id = $1 AND notified_at IS NULL AND email IS NOT NULL",
      [productId]
    );
    if (!subs.length) return;

    // Without a configured mailer nothing can be sent. Leave the alerts pending
    // so they go out once the email account is set up. Marking them notified here
    // would drop them silently.
    if (!(await isMailConfigured())) return;

    // Mark a subscriber notified only after their email went out. A failed send
    // stays pending and is retried on the next restock.
    const sentIds = [];
    for (const s of subs) {
      const r = await sendMail({
        to: s.email,
        subject: `رجع للمخزون — ${prod.name}`,
        html: restockEmailHTML(prod, productId),
        text: `المنتج "${prod.name}" رجع متوفر. تفقّده في المتجر.`,
      }).catch((e) => ({ ok: false, error: e.message }));
      if (r && r.ok) sentIds.push(s.id);
      else console.error("restock mail:", r?.error || "unknown");
    }
    if (sentIds.length) {
      await pool.query(
        "UPDATE stock_alerts SET notified_at = NOW() WHERE id = ANY($1::int[])",
        [sentIds]
      );
    }
  } catch (e) {
    console.error("notifyRestock:", e.message);
  }
}

function restockEmailHTML(prod, productId) {
  const frontend = (process.env.FRONTEND_URL || "").split(",")[0].trim() || "";
  const link = frontend ? `${frontend}/product/${encodeURIComponent(productId)}` : "";
  const img = prod.image ? `<img src="${prod.image}" alt="" style="max-width:100%;border-radius:8px;margin:12px 0" />` : "";
  return `
<!DOCTYPE html>
<html dir="rtl" lang="ar">
<body style="font-family:Tahoma,Arial,sans-serif;background:#FAF7F2;padding:24px;color:#1A1A1A;margin:0">
  <div style="max-width:480px;margin:auto;background:#fff;border:1px solid #E8E4DE;border-radius:8px;overflow:hidden">
    <div style="padding:24px;text-align:center">
      <div style="font-size:12px;color:#8B3A2C;font-weight:700;letter-spacing:1px;margin-bottom:6px">رجع للمخزون</div>
      <div style="font-size:20px;font-weight:700;color:#1A1A1A;margin-bottom:4px">${escape(prod.name)}</div>
      <div style="font-size:16px;color:#6B6B6B">${Number(prod.price || 0).toFixed(2)} د.إ</div>
      ${img}
      ${link ? `<a href="${link}" style="display:inline-block;background:#1A1A1A;color:#fff;padding:12px 28px;border-radius:4px;text-decoration:none;font-weight:600;margin-top:12px">شوف المنتج</a>` : ""}
      <div style="font-size:11px;color:#9B9B9B;margin-top:20px">كنت طلبت أن نخبرك لما يرجع — يلا قبل ما ينفذ مرة ثانية!</div>
    </div>
  </div>
</body>
</html>`.trim();
}

function escape(s) {
  return String(s || "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
}

module.exports = router;
module.exports.notifyRestock = notifyRestock;
