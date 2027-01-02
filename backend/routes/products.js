const router = require("express").Router();
const { pool } = require("../db");
const { requireAdmin, requireDangerConfirm, verifyToken } = require("../middleware/auth");
const { v4: uuidv4 } = require("uuid");
const { translate } = require("../lib/translate");

// رابط الدفع اختياري، لكن إذا انكتب لازم يكون https صالح (يمنع javascript: وغيره)
function isBadPaymentLink(v) {
  if (v === undefined || v === null || v === "") return false;
  if (typeof v !== "string") return true;
  try { return new URL(v.trim()).protocol !== "https:"; } catch { return true; }
}

function isAdminRequest(req) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return false;
  try {
    return verifyToken(header.slice(7))?.role === "admin";
  } catch {
    return false;
  }
}

// Internal fields — never expose to the storefront
//   costPrice, priceWithoutTax → cost accounting
//   vendorSku                  → supplier's original SKU, kept for image-file matching
function stripPrivate(data) {
  if (!data) return data;
  const { costPrice, priceWithoutTax, vendorSku, ...rest } = data;
  return rest;
}

// GET products (public — non-admins never see costPrice).
// Backwards-compatible: if no `?page` is passed, returns the first 500 products
// as a flat array (legacy callers expect this). Pass ?page=1&limit=50 for proper
// paginated response with metadata.
router.get("/", async (req, res) => {
  try {
    const admin = isAdminRequest(req);
    const paginated = req.query.page != null || req.query.limit != null;
    const limit = Math.min(500, Math.max(1, parseInt(req.query.limit) || 500));
    const page  = Math.max(1, parseInt(req.query.page) || 1);
    const offset = (page - 1) * limit;

    // Hidden products are for the admin only. The storefront never gets them.
    const visibleOnly = admin ? "" : "WHERE (data->>'hidden') IS DISTINCT FROM 'true'";
    const { rows } = await pool.query(
      `SELECT data FROM products ${visibleOnly} ORDER BY created_at LIMIT $1 OFFSET $2`,
      [limit, offset]
    );
    const items = rows.map((r) => admin ? r.data : stripPrivate(r.data));

    if (!paginated) return res.json(items);

    const { rows: cRows } = await pool.query(`SELECT COUNT(*)::int AS c FROM products ${visibleOnly}`);
    const total = cRows[0]?.c || 0;
    res.json({
      items,
      page,
      limit,
      total,
      hasMore: offset + items.length < total,
    });
  } catch (e) {
    console.error("GET /products:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// GET /products/also-bought?ids=a,b&limit=8
// "Customers who bought this also bought…" — products that appear in the same
// (non-canceled) orders as any of the given ids, most frequent first.
// Returns ids only; the page already has the product list. Cached 10 min.
const alsoCache = new Map();
const ALSO_TTL = 10 * 60 * 1000;
router.get("/also-bought", async (req, res) => {
  try {
    const ids = String(req.query.ids || "").split(",").map((x) => x.trim()).filter(Boolean).slice(0, 20);
    const limit = Math.min(12, Math.max(1, parseInt(req.query.limit) || 8));
    if (!ids.length) return res.json([]);
    const key = [...ids].sort().join(",") + "|" + limit;
    const hit = alsoCache.get(key);
    if (hit && Date.now() - hit.at < ALSO_TTL) return res.json(hit.ids);

    const { rows } = await pool.query(
      `SELECT b->>'id' AS id, COUNT(DISTINCT o.id)::int AS n
         FROM orders o
         CROSS JOIN LATERAL jsonb_array_elements(o.data->'items') a
         CROSS JOIN LATERAL jsonb_array_elements(o.data->'items') b
        WHERE a->>'id' = ANY($1::text[])
          AND NOT (b->>'id' = ANY($1::text[]))
          AND COALESCE(o.data->>'status', '') <> 'CANCELED'
        GROUP BY b->>'id'
        ORDER BY n DESC
        LIMIT $2`,
      [ids, limit]
    );
    const out = rows.map((r) => r.id);
    if (alsoCache.size > 500) alsoCache.clear();
    alsoCache.set(key, { at: Date.now(), ids: out });
    res.json(out);
  } catch (e) {
    console.error("GET /products/also-bought:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// GET /products/showcase — small-payload endpoint for the home page.
// Returns at most `limit` featured + `limit` sale products (deduped). Only the
// columns the home-page cards actually use, so we send a few KB instead of the
// full catalogue. Non-admins, so no cost/private fields leak.
router.get("/showcase", async (req, res) => {
  try {
    const limit = Math.min(20, Math.max(1, parseInt(req.query.limit) || 12));
    const { rows } = await pool.query(
      `SELECT data FROM products
        WHERE (data->>'hidden') IS DISTINCT FROM 'true'
          AND (
               (data->>'featured') = 'true'
            OR (
              CASE WHEN data->>'oldPrice' ~ '^\\s*[0-9]+(\\.[0-9]+)?\\s*$' THEN (data->>'oldPrice')::numeric ELSE 0 END
              >
              CASE WHEN data->>'price' ~ '^\\s*[0-9]+(\\.[0-9]+)?\\s*$' THEN (data->>'price')::numeric ELSE 0 END
            )
          )
        ORDER BY (data->>'featured') DESC, created_at DESC
        LIMIT $1`,
      [limit * 2]
    );
    // Trim to the fields a card renders — image, price, name, badges.
    const slim = rows.map(r => {
      const p = stripPrivate(r.data);
      return {
        id: p.id,
        name: p.name,
        nameEn: p.nameEn,
        price: p.price,
        oldPrice: p.oldPrice,
        currency: p.currency,
        image: p.image,
        images: Array.isArray(p.images) ? p.images.slice(0, 1) : undefined,
        category: p.category,
        featured: p.featured,
        badges: p.badges,
        stock: p.stock,
        color: p.color,
        brand: p.brand,
      };
    });
    res.json(slim);
  } catch (e) {
    console.error("GET /products/showcase:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// GET /products/:id — one product, for the product page. Much faster than
// loading the whole catalogue just to show a single item.
router.get("/:id", async (req, res) => {
  try {
    const { rows } = await pool.query("SELECT data FROM products WHERE id = $1", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "المنتج غير موجود" });
    const admin = isAdminRequest(req);
    // A hidden product looks like a missing one to the storefront.
    if (!admin && rows[0].data?.hidden) return res.status(404).json({ error: "المنتج غير موجود" });
    res.json(admin ? rows[0].data : stripPrivate(rows[0].data));
  } catch (e) {
    console.error("GET /products/:id:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// Translate a batch of product records in parallel with bounded concurrency.
// Only fills the Arabic field when it's empty and the English field has content.
async function autoTranslateBatch(records, concurrency = 4) {
  const needs = [];
  records.forEach((rec, idx) => {
    if (!rec.name && rec.nameEn) needs.push({ idx, field: "name", src: rec.nameEn });
    if (!rec.description && rec.descriptionEn) needs.push({ idx, field: "description", src: rec.descriptionEn });
  });

  let translated = 0;
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, needs.length) }, async () => {
    while (cursor < needs.length) {
      const job = needs[cursor++];
      try {
        const out = await translate(job.src);
        if (out && out !== job.src) {
          records[job.idx][job.field] = out;
          translated++;
        }
      } catch (e) {
        console.warn(`translate failed for record ${job.idx}.${job.field}:`, e.message);
      }
    }
  });
  await Promise.all(workers);
  return translated;
}

// Ensure a category with the given name exists; create it if missing.
// Returns the name (unchanged) for convenience.
async function ensureCategory(client, name) {
  if (!name) return name;
  const { rows } = await client.query(
    "SELECT id FROM categories WHERE data->>'name' = $1 LIMIT 1",
    [name]
  );
  if (rows.length) return name;
  const id = uuidv4();
  const cat = { id, name, hidden: false, createdAt: new Date().toISOString() };
  await client.query("INSERT INTO categories (id, data) VALUES ($1, $2)", [id, cat]);
  return name;
}

// POST bulk import products (admin) — body: { products: [...] }
// Query params:
//   ?translate=1        → EN → AR auto-translation for empty Arabic fields
//   ?targetCategory=X   → override every row's category with X (auto-creates the category if missing)
//   ?markFeatured=1     → set featured=true on every imported row (shown on homepage)
router.post("/bulk", requireAdmin, async (req, res) => {
  const client = await pool.connect();
  try {
    const list = Array.isArray(req.body?.products) ? req.body.products : [];
    if (!list.length) return res.status(400).json({ error: "لا توجد منتجات للاستيراد" });

    const targetCategory = String(req.query.targetCategory || "").trim();
    const markFeatured = req.query.markFeatured === "1" || req.query.markFeatured === "true";

    // Build records first (no DB work yet, so translation can run freely)
    const records = [];
    const ownSku = new Map(); // record -> true when the row carried its own SKU
    const errors = [];
    let skipped = 0;

    for (let i = 0; i < list.length; i++) {
      const p = list[i] || {};
      const fallbackName = p.name || p.nameEn;
      if (!fallbackName) { skipped++; errors.push({ row: i + 1, error: "اسم المنتج مفقود" }); continue; }
      // If supplier only gave "Price Without Tax", use it as initial sale price.
      // Admin can override later from the edit page.
      const rawPrice = (p.price !== undefined && p.price !== "") ? p.price : p.priceWithoutTax;
      const price = Number(rawPrice);
      if (!Number.isFinite(price) || price < 0) {
        skipped++; errors.push({ row: i + 1, error: `السعر غير صالح (${rawPrice})` }); continue;
      }

      const sku = p.sku ? String(p.sku).trim() : ("KSH-" + uuidv4().slice(0, 8).toUpperCase());
      const rawCategory = p.category ? String(p.category).trim() : "";
      const record = {
        id: String(p.id || sku),
        sku,
        vendorSku: p.vendorSku ? String(p.vendorSku).trim() : "",
        name: p.name ? String(p.name).trim() : "",
        nameEn: p.nameEn ? String(p.nameEn).trim() : "",
        price,
        oldPrice: p.oldPrice !== undefined && p.oldPrice !== "" ? Number(p.oldPrice) : undefined,
        costPrice: p.costPrice !== undefined && p.costPrice !== "" ? Number(p.costPrice) : undefined,
        priceWithoutTax: p.priceWithoutTax !== undefined && p.priceWithoutTax !== "" ? Number(p.priceWithoutTax) : undefined,
        currency: p.currency || "AED",
        category: targetCategory || rawCategory,
        supplierCategory: rawCategory && targetCategory && rawCategory !== targetCategory ? rawCategory : undefined,
        featured: markFeatured || !!p.featured,
        brand: p.brand ? String(p.brand).trim() : "",
        // 0 means sold out. A missing value is left undefined: insert defaults it to 1, update keeps the stored stock.
        stock: Number.isFinite(parseInt(p.stock, 10)) ? Math.max(0, parseInt(p.stock, 10)) : undefined,
        weight: p.weight !== undefined && p.weight !== "" ? Number(p.weight) : undefined,
        packageWeight: p.packageWeight !== undefined && p.packageWeight !== "" ? Number(p.packageWeight) : undefined,
        volumetricWeight: p.volumetricWeight !== undefined && p.volumetricWeight !== "" ? Number(p.volumetricWeight) : undefined,
        productDimensions: p.productDimensions ? String(p.productDimensions).trim() : "",
        packageDimensions: p.packageDimensions ? String(p.packageDimensions).trim() : "",
        targetGender: p.targetGender ? String(p.targetGender).trim() : "",
        recommendedAge: p.recommendedAge ? String(p.recommendedAge).trim() : "",
        color: p.color ? String(p.color).trim() : "",
        material: p.material ? String(p.material).trim() : "",
        returns: p.returns ? String(p.returns).trim() : "",
        description: p.description ? String(p.description).trim() : "",
        descriptionEn: p.descriptionEn ? String(p.descriptionEn).trim() : "",
        badges: typeof p.badges === "string"
          ? p.badges.split(/[,|]/).map((s) => s.trim()).filter(Boolean)
          : Array.isArray(p.badges) ? p.badges : [],
        image: p.image || "",
        images: typeof p.images === "string"
          ? p.images.split(/[,|]/).map((s) => s.trim()).filter(Boolean)
          : Array.isArray(p.images) ? p.images : (p.image ? [p.image] : []),
        metaTitle: p.metaTitle || "",
        metaDescription: p.metaDescription || "",
        createdAt: new Date().toISOString(),
      };
      records.push(record);
      ownSku.set(record, !!(p.sku && String(p.sku).trim()));
    }

    // Auto-translate empty Arabic fields when requested (default on)
    const shouldTranslate = req.query.translate !== "0" && req.query.translate !== "false";
    let translated = 0;
    if (shouldTranslate) {
      translated = await autoTranslateBatch(records);
    }
    // Ensure every record ends up with an Arabic name (fallback to English)
    for (const r of records) {
      if (!r.name) r.name = r.nameEn;
    }

    await client.query("BEGIN");
    let inserted = 0, updated = 0;

    if (targetCategory) await ensureCategory(client, targetCategory);

    // A value that carries nothing (blank text, empty list, missing number) must not
    // overwrite what is stored: a re-import sheet without photos must not wipe them.
    const isBlank = (v) => v === undefined || v === null || v === "" ||
      (Array.isArray(v) && v.length === 0) || (typeof v === "number" && !Number.isFinite(v));

    for (const record of records) {
      // A row with its own SKU matches only by SKU, so a supplier's product number can
      // never overwrite a different product. A row without a SKU is matched by id.
      const existing = ownSku.get(record)
        ? await client.query("SELECT id FROM products WHERE data->>'sku' = $1 LIMIT 1", [record.sku])
        : await client.query("SELECT id FROM products WHERE id = $1 LIMIT 1", [record.id]);
      if (existing.rows.length) {
        const existingId = existing.rows[0].id;
        record.id = existingId; // keep original id on update
        // Merge, not replace: fields this sheet doesn't have (variants, hidden,
        // paymentLink, ...) survive, and blank sheet values keep the stored value.
        const fields = Object.fromEntries(Object.entries(record).filter(([, v]) => !isBlank(v)));
        await client.query("UPDATE products SET data = data || $1::jsonb WHERE id = $2", [fields, existingId]);
        updated++;
      } else {
        // The id may already belong to another product (for example a supplier's product
        // number). Never let the insert collide with it: take a fresh id instead.
        const taken = await client.query("SELECT 1 FROM products WHERE id = $1", [record.id]);
        if (taken.rows.length) record.id = "KSH-" + uuidv4().slice(0, 8).toUpperCase();
        if (record.stock === undefined) record.stock = 1;
        await client.query("INSERT INTO products (id, data) VALUES ($1, $2)", [record.id, record]);
        inserted++;
      }
    }

    await client.query("COMMIT");
    res.json({ inserted, updated, skipped, translated, errors });
  } catch (e) {
    try { await client.query("ROLLBACK"); } catch {}
    console.error("POST /products/bulk:", e);
    res.status(500).json({ error: "خطأ في الاستيراد: " + e.message });
  } finally {
    client.release();
  }
});

// POST create/upsert product (admin)
router.post("/", requireAdmin, async (req, res) => {
  try {
    const product = req.body || {};
    if (!product.id) return res.status(400).json({ error: "معرف المنتج مطلوب" });
    if (!product.name) return res.status(400).json({ error: "اسم المنتج مطلوب" });
    const price = Number(product.price);
    if (!Number.isFinite(price) || price < 0) return res.status(400).json({ error: "السعر غير صالح" });
    if (isBadPaymentLink(product.paymentLink)) return res.status(400).json({ error: "رابط الدفع غير صالح (لازم يبدأ بـ https://)" });
    const id = String(product.id);
    await pool.query(
      "INSERT INTO products (id, data) VALUES ($1, $2) ON CONFLICT (id) DO UPDATE SET data = $2",
      [id, product]
    );
    res.json(product);
  } catch (e) {
    console.error("POST /products:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// PUT update product (admin)
router.put("/:id", requireAdmin, async (req, res) => {
  try {
    const { rows } = await pool.query("SELECT data FROM products WHERE id = $1", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "المنتج غير موجود" });
    if (isBadPaymentLink(req.body?.paymentLink)) return res.status(400).json({ error: "رابط الدفع غير صالح (لازم يبدأ بـ https://)" });
    const prev = rows[0].data;
    const updated = { ...prev, ...req.body, id: prev.id };
    await pool.query("UPDATE products SET data = $1 WHERE id = $2", [updated, req.params.id]);

    // Stock crossed from 0 → positive? Fire restock notifications.
    const prevStock = Number(prev.stock);
    const newStock = Number(updated.stock);
    if (Number.isFinite(prevStock) && Number.isFinite(newStock) && prevStock <= 0 && newStock > 0) {
      const { notifyRestock } = require("./stockAlerts");
      notifyRestock(String(req.params.id)).catch(e => console.error("notifyRestock:", e.message));
    }

    res.json(updated);
  } catch (e) {
    console.error("PUT /products:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// POST /api/products/delete-all — removes every product. Needs the admin password
// check first (see /api/auth/confirm-admin).
router.post("/delete-all", requireAdmin, requireDangerConfirm, async (req, res) => {
  try {
    const { rowCount } = await pool.query("DELETE FROM products");
    res.json({ ok: true, deleted: rowCount });
  } catch (e) {
    console.error("POST /products/delete-all:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// DELETE product (admin)
router.delete("/:id", requireAdmin, async (req, res) => {
  try {
    await pool.query("DELETE FROM products WHERE id = $1", [req.params.id]);
    res.json({ ok: true });
  } catch (e) {
    console.error("DELETE /products:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

module.exports = router;
