const router = require("express").Router();
const { pool } = require("../db");
const { requireAdmin, requireDangerConfirm, verifyToken } = require("../middleware/auth");
const { v4: uuidv4 } = require("uuid");

function slugify(s) {
  return String(s || "")
    .trim()
    .toLowerCase()
    .replace(/[؀-ۿ]+/g, (m) => m)
    .replace(/[^a-z0-9؀-ۿ\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function isAdminRequest(req) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return false;
  try {
    const u = verifyToken(header.slice(7));
    return u?.role === "admin";
  } catch {
    return false;
  }
}

async function loadAll() {
  const { rows } = await pool.query("SELECT data, created_at FROM categories");
  return rows
    .map((r) => ({ ...r.data, _createdAt: r.created_at }))
    .sort((a, b) => {
      const oa = Number.isFinite(+a.order) ? +a.order : Number.POSITIVE_INFINITY;
      const ob = Number.isFinite(+b.order) ? +b.order : Number.POSITIVE_INFINITY;
      if (oa !== ob) return oa - ob;
      return new Date(a._createdAt) - new Date(b._createdAt);
    })
    .map(({ _createdAt, ...c }) => c);
}

async function nextOrder() {
  const all = await loadAll();
  const max = all.reduce((m, c) => Math.max(m, Number.isFinite(+c.order) ? +c.order : -1), -1);
  return max + 1;
}

async function ensureUniqueSlug(desired, ignoreId) {
  const all = await loadAll();
  const taken = new Set(all.filter((c) => c.id !== ignoreId).map((c) => c.slug).filter(Boolean));
  if (!taken.has(desired)) return desired;
  let i = 2;
  while (taken.has(`${desired}-${i}`)) i++;
  return `${desired}-${i}`;
}

async function countProductsIn(name) {
  if (!name) return 0;
  const { rows } = await pool.query("SELECT COUNT(*)::int AS c FROM products WHERE (data->>'category') = $1", [name]);
  return rows[0]?.c || 0;
}

router.get("/", async (req, res) => {
  try {
    const all = await loadAll();
    const visible = isAdminRequest(req) ? all : all.filter((c) => !c.hidden);
    res.json(visible);
  } catch (e) {
    console.error("GET /categories:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

router.post("/", requireAdmin, async (req, res) => {
  try {
    const name = String(req.body?.name || "").trim();
    if (!name) return res.status(400).json({ error: "اسم القسم مطلوب" });
    const id = uuidv4();
    const base = { id, name, nameEn: "", image: "", banner: "", description: "", slug: "", order: 0, hidden: false, featured: false, metaTitle: "", metaDescription: "" };
    const merged = { ...base, ...req.body, id, name };
    merged.slug = await ensureUniqueSlug(slugify(merged.slug || merged.nameEn || merged.name), id);
    merged.order = await nextOrder();
    await pool.query("INSERT INTO categories (id, data) VALUES ($1, $2)", [id, merged]);
    res.json(merged);
  } catch (e) {
    console.error("POST /categories:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

router.put("/:id", requireAdmin, async (req, res) => {
  try {
    const { rows } = await pool.query("SELECT data FROM categories WHERE id = $1", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "القسم غير موجود" });
    const current = rows[0].data;
    const next = { ...current, ...req.body, id: current.id };
    if (req.body?.slug !== undefined) {
      next.slug = await ensureUniqueSlug(slugify(req.body.slug || next.name), current.id);
    }
    if (req.body?.name && req.body.name !== current.name) {
      await pool.query("UPDATE products SET data = jsonb_set(data, '{category}', to_jsonb($1::text)) WHERE (data->>'category') = $2", [req.body.name, current.name]);
    }
    await pool.query("UPDATE categories SET data = $1 WHERE id = $2", [next, req.params.id]);
    res.json(next);
  } catch (e) {
    console.error("PUT /categories:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

router.post("/reorder", requireAdmin, async (req, res) => {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
    if (!ids.length) return res.status(400).json({ error: "قائمة الترتيب فارغة" });
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      for (let i = 0; i < ids.length; i++) {
        await client.query(
          "UPDATE categories SET data = jsonb_set(data, '{order}', to_jsonb($1::int)) WHERE id = $2",
          [i, ids[i]]
        );
      }
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
    res.json({ ok: true });
  } catch (e) {
    console.error("POST /categories/reorder:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

router.post("/move-products", requireAdmin, async (req, res) => {
  try {
    const from = String(req.body?.from || "").trim();
    const to   = String(req.body?.to || "").trim();
    if (!from || !to || from === to) return res.status(400).json({ error: "تحقّق من الاسمين" });
    const r = await pool.query(
      "UPDATE products SET data = jsonb_set(data, '{category}', to_jsonb($1::text)) WHERE (data->>'category') = $2",
      [to, from]
    );
    res.json({ ok: true, moved: r.rowCount });
  } catch (e) {
    console.error("POST /categories/move-products:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// POST /api/categories/delete-all — removes every category. Products are kept.
// Needs the admin password check first (see /api/auth/confirm-admin).
router.post("/delete-all", requireAdmin, requireDangerConfirm, async (req, res) => {
  try {
    const { rowCount } = await pool.query("DELETE FROM categories");
    res.json({ ok: true, deleted: rowCount });
  } catch (e) {
    console.error("POST /categories/delete-all:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

router.delete("/:id", requireAdmin, async (req, res) => {
  try {
    const { rows } = await pool.query("SELECT data FROM categories WHERE id = $1", [req.params.id]);
    if (!rows.length) return res.json({ ok: true });
    const cat = rows[0].data;
    const count = await countProductsIn(cat.name);
    if (count > 0 && req.query.force !== "1") {
      return res.status(409).json({ error: "القسم فيه منتجات", count });
    }
    await pool.query("DELETE FROM categories WHERE id = $1", [req.params.id]);
    res.json({ ok: true, count });
  } catch (e) {
    console.error("DELETE /categories:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

module.exports = router;
