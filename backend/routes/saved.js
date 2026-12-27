// Saved products (المحفوظات). Kept on the customer's account so the admin record is complete.
// A list saved on this device is merged into the account once after sign-in (PUT).
const router = require("express").Router();
const rateLimit = require("express-rate-limit");
const { pool } = require("../db");
const { requireCustomer } = require("../middleware/auth");

const MAX_SAVED = 500;
const writeLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "طلبات كثيرة، جرّب بعد دقيقة" },
});

async function savedIds(uid) {
  const { rows } = await pool.query(
    "SELECT product_id FROM saved_products WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2",
    [uid, MAX_SAVED]
  );
  return rows.map((r) => r.product_id);
}

async function savedCount(uid) {
  const { rows } = await pool.query("SELECT COUNT(*)::int AS n FROM saved_products WHERE user_id = $1", [uid]);
  return rows[0]?.n || 0;
}

router.get("/", requireCustomer, async (req, res) => {
  try {
    res.json({ ids: await savedIds(String(req.user.id)) });
  } catch (e) {
    console.error("GET /saved:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// Merge the list kept on this device into the account. Hidden or deleted products are skipped.
router.put("/", writeLimiter, requireCustomer, async (req, res) => {
  const uid = String(req.user.id);
  try {
    const asked = [...new Set((Array.isArray(req.body?.ids) ? req.body.ids : []).map((x) => String(x)).filter(Boolean))];
    const room = Math.max(0, MAX_SAVED - (await savedCount(uid)));
    const ids = asked.slice(0, room);
    if (ids.length) {
      await pool.query(
        `INSERT INTO saved_products (user_id, product_id)
         SELECT $1, p.id FROM products p
         WHERE p.id = ANY($2::text[]) AND p.data->>'hidden' IS DISTINCT FROM 'true'
         ON CONFLICT DO NOTHING`,
        [uid, ids]
      );
    }
    res.json({ ids: await savedIds(uid) });
  } catch (e) {
    console.error("PUT /saved:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

router.post("/:productId", writeLimiter, requireCustomer, async (req, res) => {
  const uid = String(req.user.id);
  const productId = String(req.params.productId || "");
  try {
    const { rows } = await pool.query("SELECT data FROM products WHERE id = $1", [productId]);
    if (!rows.length || rows[0].data?.hidden) return res.status(404).json({ error: "المنتج غير موجود" });
    if ((await savedCount(uid)) >= MAX_SAVED) return res.status(400).json({ error: "وصلت للحد الأقصى من المحفوظات" });
    await pool.query(
      "INSERT INTO saved_products (user_id, product_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
      [uid, productId]
    );
    res.json({ saved: true });
  } catch (e) {
    console.error("POST /saved:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

router.delete("/:productId", writeLimiter, requireCustomer, async (req, res) => {
  try {
    await pool.query(
      "DELETE FROM saved_products WHERE user_id = $1 AND product_id = $2",
      [String(req.user.id), String(req.params.productId || "")]
    );
    res.json({ saved: false });
  } catch (e) {
    console.error("DELETE /saved:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

module.exports = router;
