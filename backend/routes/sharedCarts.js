const router = require("express").Router();
const rateLimit = require("express-rate-limit");
const { pool } = require("../db");
const { unitPriceWithOptions } = require("../lib/variantPrice");
const { requireAuth } = require("../middleware/auth");
const {
  TTL_MS,
  newShareToken,
  hashShareToken,
  isShareToken,
  cleanShareItems,
  shareStatus,
} = require("../lib/sharedCart");

const createLimiter = rateLimit({ windowMs: 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false });
const viewLimiter = rateLimit({ windowMs: 60 * 1000, max: 60, standardHeaders: true, legacyHeaders: false });

// A shopper may hold this many open links at once (not used yet, not expired).
const MAX_OPEN_LINKS = 20;

// A shopper turns their cart into a link. Only the hash of the link is stored.
router.post("/", requireAuth, createLimiter, async (req, res) => {
  try {
    if (req.user?.role !== "user") {
      return res.status(403).json({ error: "سجّل دخولك كزبون عشان تشارك السلة" });
    }
    const items = cleanShareItems(req.body?.items);
    if (!items) return res.status(400).json({ error: "السلة فارغة أو غير صالحة" });

    const now = Date.now();
    const ownerId = String(req.user.id);
    const { rows } = await pool.query(
      `SELECT COUNT(*)::int AS c FROM shared_carts
        WHERE data->>'ownerId' = $1 AND data->>'orderId' IS NULL AND data->>'expiresAt' > $2`,
      [ownerId, new Date(now).toISOString()]
    );
    if ((rows[0]?.c || 0) >= MAX_OPEN_LINKS) {
      return res.status(429).json({ error: "عندك روابط كثيرة فعّالة. استنى لين تنتهي وحدة منها" });
    }

    // Rows untouched for 60 days are removed. Paid orders keep their own record.
    pool.query("DELETE FROM shared_carts WHERE updated_at < NOW() - INTERVAL '60 days'").catch(() => {});

    const token = newShareToken();
    const expiresAt = new Date(now + TTL_MS).toISOString();
    await pool.query(
      "INSERT INTO shared_carts (id, data, updated_at) VALUES ($1, $2, NOW())",
      [hashShareToken(token), { ownerId, items, createdAt: new Date(now).toISOString(), expiresAt, orderId: null }]
    );
    res.json({ token, expiresAt });
  } catch (e) {
    console.error("POST /shared-carts:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// Anyone with the link can see the cart. Prices come from the store's products right
// now, never from the link. The owner's identity is never shown.
router.get("/:token", viewLimiter, async (req, res) => {
  try {
    const token = req.params.token;
    if (!isShareToken(token)) return res.status(404).json({ error: "الرابط غير صحيح" });
    const { rows } = await pool.query("SELECT data FROM shared_carts WHERE id = $1", [hashShareToken(token)]);
    if (!rows.length) return res.status(404).json({ error: "الرابط غير صحيح" });

    const data = rows[0].data;
    const status = shareStatus(data);
    if (status !== "open") return res.json({ status, expiresAt: data.expiresAt });

    const { rows: pRows } = await pool.query(
      "SELECT id, data FROM products WHERE id = ANY($1)",
      [data.items.map((it) => it.id)]
    );
    const byId = new Map(pRows.map((r) => [String(r.id), r.data]));
    let subtotal = 0;
    const items = data.items.map((it) => {
      // Name, image and weight come from the product as it is now, so the page is never stale.
      const p = byId.get(String(it.id));
      const available = !!p && !p.hidden && (!Number.isFinite(p.stock) || p.stock >= it.qty);
      const price = available ? unitPriceWithOptions(p, it.variantSummary) : null;
      if (available) subtotal += price * it.qty;
      return {
        id: it.id,
        name: (p && p.name) || it.name,
        nameEn: (p && p.nameEn) || "",
        image: (p && (p.image || p.images?.[0])) || "",
        category: (p && p.category) || "",
        weight: Number(p?.weight) || 0,
        qty: it.qty,
        variantSummary: it.variantSummary,
        price,
        available,
      };
    });
    res.json({ status, expiresAt: data.expiresAt, items, subtotal: Math.round(subtotal * 100) / 100 });
  } catch (e) {
    console.error("GET /shared-carts/:token:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

module.exports = router;
