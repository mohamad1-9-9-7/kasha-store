const router = require("express").Router();
const { pool } = require("../db");
const { requireAuth, requireAdmin, verifyToken } = require("../middleware/auth");

// Strip anything that can execute script when rendered: tags, event handlers,
// and dangerous URL schemes. React escapes by default, but defense-in-depth
// matters: a future admin UI that uses innerHTML on a comment would otherwise
// run whatever the attacker stored.
function sanitizeComment(raw) {
  let s = String(raw || "");
  s = s.replace(/<[^>]*>/g, "");          // drop HTML tags entirely
  s = s.replace(/\u0000/g, "");            // null bytes
  // Dangerous URL schemes written inline (javascript:, data:, vbscript:)
  s = s.replace(/\b(?:javascript|data|vbscript)\s*:/gi, "");
  return s.trim().slice(0, 500);
}

// Only accept review photos hosted on Cloudinary. Any other host — including
// http (mixed content) or an attacker-controlled site serving a redirect to
// `javascript:` — is rejected.
const CLOUDINARY_RE = /^https:\/\/res\.cloudinary\.com\/[a-z0-9_-]+\/image\/upload\//i;
function isAllowedPhotoUrl(u) {
  return typeof u === "string" && u.length <= 500 && CLOUDINARY_RE.test(u);
}

// GET /ratings/summary — aggregate avg/count of approved ratings per product (public)
router.get("/summary", async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT product_id,
              AVG(((data->>'stars')::int))::float AS avg,
              COUNT(*)::int AS count
       FROM ratings
       WHERE (data->>'approved')::bool = true
       GROUP BY product_id`
    );
    const out = {};
    rows.forEach((r) => {
      out[r.product_id] = { avg: Number(r.avg) || 0, count: r.count };
    });
    res.json(out);
  } catch (e) {
    console.error("GET /ratings/summary:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// The id of the logged-in caller, or null. Used only to mark a shopper's own
// review; anonymous and invalid tokens just get null.
function viewerIdFrom(req) {
  const h = req.headers.authorization;
  if (!h?.startsWith("Bearer ")) return null;
  try { return verifyToken(h.slice(7))?.id || null; } catch { return null; }
}

// GET approved ratings for a product (public).
// The reviewer's account id (their phone) is never sent out. Each review gets
// `mine: true` only for its own author.
router.get("/:productId", async (req, res) => {
  try {
    const viewer = viewerIdFrom(req);
    const { rows } = await pool.query(
      "SELECT user_id, data FROM ratings WHERE product_id = $1 ORDER BY created_at DESC",
      [req.params.productId]
    );
    const approved = rows
      .filter((r) => r.data && r.data.approved === true)
      .map((r) => {
        const { userId: _omit, ...pub } = r.data;
        return { ...pub, mine: !!viewer && r.user_id === viewer };
      });
    res.json(approved);
  } catch (e) {
    console.error("GET /ratings:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// GET /ratings/admin/pending — all pending ratings (admin)
router.get("/admin/pending", requireAdmin, async (req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT product_id, user_id, data FROM ratings ORDER BY created_at DESC"
    );
    const pending = rows
      .filter((r) => r.data && r.data.approved !== true)
      .map((r) => ({ productId: r.product_id, userId: r.user_id, ...r.data }));
    res.json(pending);
  } catch (e) {
    console.error("GET /ratings/admin/pending:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// GET /ratings/admin/all — all ratings (admin)
router.get("/admin/all", requireAdmin, async (req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT product_id, user_id, data FROM ratings ORDER BY created_at DESC"
    );
    res.json(rows.map((r) => ({ productId: r.product_id, userId: r.user_id, ...r.data })));
  } catch (e) {
    console.error("GET /ratings/admin/all:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// POST submit/update rating (requires login, starts as pending)
router.post("/:productId", requireAuth, async (req, res) => {
  try {
    const productId = req.params.productId;
    const userId = req.user.id;
    const stars = parseInt(req.body?.stars);
    const comment = sanitizeComment(req.body?.comment);
    const name = sanitizeComment(req.body?.name || "مستخدم").slice(0, 60);
    const photos = (Array.isArray(req.body?.photos) ? req.body.photos : [])
      .filter(isAllowedPhotoUrl)
      .slice(0, 5);

    if (!Number.isInteger(stars) || stars < 1 || stars > 5) {
      return res.status(400).json({ error: "التقييم يجب أن يكون بين 1 و 5" });
    }

    // "Verified buyer" = this account has a delivered order with this product
    const { rows: bought } = await pool.query(
      `SELECT 1 FROM orders
        WHERE data->'customer'->>'phone' = $1
          AND data->>'status' = 'DELIVERED'
          AND data->'items' @> $2::jsonb
        LIMIT 1`,
      [userId, JSON.stringify([{ id: productId }])]
    );

    const data = {
      userId,
      name,
      stars,
      comment,
      photos,
      verified: bought.length > 0,
      date: new Date().toISOString(),
      approved: false,
    };

    await pool.query(
      `INSERT INTO ratings (product_id, user_id, data)
       VALUES ($1, $2, $3)
       ON CONFLICT (product_id, user_id) DO UPDATE
       SET data = $3, created_at = NOW()`,
      [productId, userId, data]
    );
    res.json(data);
  } catch (e) {
    console.error("POST /ratings:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// PUT /ratings/admin/:productId/:userId — approve/reject (admin)
router.put("/admin/:productId/:userId", requireAdmin, async (req, res) => {
  try {
    const approved = req.body?.approved === true;
    const { rows } = await pool.query(
      "SELECT data FROM ratings WHERE product_id = $1 AND user_id = $2",
      [req.params.productId, req.params.userId]
    );
    if (!rows.length) return res.status(404).json({ error: "التقييم غير موجود" });
    const updated = { ...rows[0].data, approved };
    await pool.query(
      "UPDATE ratings SET data = $1 WHERE product_id = $2 AND user_id = $3",
      [updated, req.params.productId, req.params.userId]
    );
    res.json(updated);
  } catch (e) {
    console.error("PUT /ratings/admin:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// DELETE own rating
router.delete("/:productId", requireAuth, async (req, res) => {
  try {
    await pool.query(
      "DELETE FROM ratings WHERE product_id = $1 AND user_id = $2",
      [req.params.productId, req.user.id]
    );
    res.json({ ok: true });
  } catch (e) {
    console.error("DELETE /ratings:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// DELETE /ratings/admin/:productId/:userId — admin deletes any rating
router.delete("/admin/:productId/:userId", requireAdmin, async (req, res) => {
  try {
    await pool.query(
      "DELETE FROM ratings WHERE product_id = $1 AND user_id = $2",
      [req.params.productId, req.params.userId]
    );
    res.json({ ok: true });
  } catch (e) {
    console.error("DELETE /ratings/admin:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

module.exports = router;
