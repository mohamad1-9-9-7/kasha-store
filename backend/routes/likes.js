// Hearts on products. Everyone sees the count; a signed-in customer can heart a product once.
const router = require("express").Router();
const rateLimit = require("express-rate-limit");
const { pool } = require("../db");
const { requireCustomer, verifyToken } = require("../middleware/auth");

const writeLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "ضغطات كثيرة، جرّب بعد دقيقة" },
});

// The signed-in customer's id from the token, or null. The counts are public,
// so a missing or bad token is not an error here.
function viewerId(req) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return null;
  try {
    const user = verifyToken(header.slice(7));
    return user?.role === "user" ? String(user.id) : null;
  } catch {
    return null;
  }
}

async function countHearts(productId) {
  const { rows } = await pool.query("SELECT COUNT(*)::int AS n FROM product_likes WHERE product_id = $1", [productId]);
  return rows[0]?.n || 0;
}

// Public: the heart count of every product, plus this customer's own hearts when signed in.
router.get("/", async (req, res) => {
  try {
    const me = viewerId(req);
    const { rows } = await pool.query("SELECT product_id, COUNT(*)::int AS n FROM product_likes GROUP BY product_id");
    const counts = {};
    for (const r of rows) counts[r.product_id] = r.n;
    let mine = [];
    if (me) {
      const { rows: own } = await pool.query("SELECT product_id FROM product_likes WHERE user_id = $1", [me]);
      mine = own.map((r) => r.product_id);
    }
    res.json({ counts, mine });
  } catch (e) {
    console.error("GET /likes:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// Heart a product. Hearting it again still leaves one heart.
router.post("/:productId", writeLimiter, requireCustomer, async (req, res) => {
  const productId = String(req.params.productId || "");
  try {
    const { rows } = await pool.query("SELECT data FROM products WHERE id = $1", [productId]);
    if (!rows.length || rows[0].data?.hidden) return res.status(404).json({ error: "المنتج غير موجود" });
    await pool.query(
      "INSERT INTO product_likes (product_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
      [productId, String(req.user.id)]
    );
    res.json({ liked: true, count: await countHearts(productId) });
  } catch (e) {
    console.error("POST /likes:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// Take back your own heart.
router.delete("/:productId", writeLimiter, requireCustomer, async (req, res) => {
  const productId = String(req.params.productId || "");
  try {
    await pool.query("DELETE FROM product_likes WHERE product_id = $1 AND user_id = $2", [productId, String(req.user.id)]);
    res.json({ liked: false, count: await countHearts(productId) });
  } catch (e) {
    console.error("DELETE /likes:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

module.exports = router;
