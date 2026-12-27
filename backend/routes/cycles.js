// Capital cycles: track "turns" of inventory (قلبة). Each cycle has a start
// date, invested capital, partner shares, and (after closing) a snapshot of
// sales, cost and net profit computed from orders in the period.
const router = require("express").Router();
const { pool } = require("../db");
const { requireAdmin } = require("../middleware/auth");
const { v4: uuidv4 } = require("uuid");

// Compute stats for a date range by scanning orders + products.
// A "sale" counts any order that isn't CANCELED.
async function computeStats(fromISO, toISO) {
  const to = toISO || new Date().toISOString();
  const { rows: orderRows } = await pool.query(
    `SELECT data FROM orders
     WHERE created_at >= $1 AND created_at <= $2
       AND (data->>'status') != 'CANCELED'`,
    [fromISO, to]
  );
  if (orderRows.length === 0) {
    return { totalSales: 0, totalCost: 0, netProfit: 0, orderCount: 0, itemsSold: 0 };
  }

  // Build a product → costPrice lookup, so we can attribute cost per item.
  const { rows: productRows } = await pool.query("SELECT data FROM products");
  const costByProductId = new Map();
  productRows.forEach(r => {
    const p = r.data || {};
    if (p.id != null) costByProductId.set(String(p.id), Number(p.costPrice) || 0);
  });

  let totalSales = 0, totalCost = 0, itemsSold = 0;
  for (const row of orderRows) {
    const o = row.data || {};
    const grand = Number(o.totals?.grandTotal ?? o.totals?.subtotal ?? 0);
    totalSales += grand;
    const items = Array.isArray(o.items) ? o.items : [];
    for (const it of items) {
      const qty = Number(it.qty) || 0;
      itemsSold += qty;
      const cp = costByProductId.get(String(it.id)) || 0;
      totalCost += cp * qty;
    }
  }
  const netProfit = totalSales - totalCost;
  return {
    totalSales: +totalSales.toFixed(2),
    totalCost:  +totalCost.toFixed(2),
    netProfit:  +netProfit.toFixed(2),
    orderCount: orderRows.length,
    itemsSold,
  };
}

// GET all cycles (admin). Returns newest first.
router.get("/", requireAdmin, async (req, res) => {
  try {
    const { rows } = await pool.query("SELECT data FROM capital_cycles ORDER BY created_at DESC");
    res.json(rows.map(r => r.data));
  } catch (e) {
    console.error("GET /cycles:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// GET current open cycle + live stats.
router.get("/current", requireAdmin, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT data FROM capital_cycles
       WHERE (data->>'closedAt') IS NULL
       ORDER BY created_at DESC LIMIT 1`
    );
    const cycle = rows[0]?.data || null;
    if (!cycle) return res.json({ cycle: null, stats: null });
    const stats = await computeStats(cycle.startedAt, null);
    res.json({ cycle, stats });
  } catch (e) {
    console.error("GET /cycles/current:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// POST start a new cycle. Fails if there's already an open one.
router.post("/", requireAdmin, async (req, res) => {
  try {
    const { rows: open } = await pool.query(
      `SELECT data FROM capital_cycles WHERE (data->>'closedAt') IS NULL LIMIT 1`
    );
    if (open.length > 0) {
      return res.status(409).json({ error: "يوجد دورة مفتوحة بالفعل. أغلقها أولاً." });
    }
    const { rows: all } = await pool.query(`SELECT data FROM capital_cycles`);
    const nextNumber = all.length + 1;

    const id = uuidv4();
    const body = req.body || {};
    const cycle = {
      id,
      number: nextNumber,
      startedAt: new Date().toISOString(),
      closedAt: null,
      capital: Number(body.capital) || 0,
      notes: String(body.notes || ""),
      partners: Array.isArray(body.partners) && body.partners.length > 0
        ? body.partners
        : [{ name: "الشريك الأول", percent: 50 }, { name: "الشريك الثاني", percent: 50 }],
      snapshot: null,
    };
    await pool.query("INSERT INTO capital_cycles (id, data) VALUES ($1, $2)", [id, cycle]);
    res.json(cycle);
  } catch (e) {
    console.error("POST /cycles:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// PUT update open cycle (capital, notes, partners).
router.put("/:id", requireAdmin, async (req, res) => {
  try {
    const { rows } = await pool.query("SELECT data FROM capital_cycles WHERE id = $1", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "الدورة غير موجودة" });
    const cur = rows[0].data;
    if (cur.closedAt) return res.status(400).json({ error: "لا يمكن تعديل دورة مغلقة" });
    const body = req.body || {};
    const updated = {
      ...cur,
      capital: body.capital != null ? Number(body.capital) : cur.capital,
      notes: body.notes != null ? String(body.notes) : cur.notes,
      partners: Array.isArray(body.partners) ? body.partners : cur.partners,
    };
    await pool.query("UPDATE capital_cycles SET data = $1 WHERE id = $2", [updated, req.params.id]);
    res.json(updated);
  } catch (e) {
    console.error("PUT /cycles:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// POST /:id/close — close a cycle: snapshot stats and set closedAt.
router.post("/:id/close", requireAdmin, async (req, res) => {
  try {
    const { rows } = await pool.query("SELECT data FROM capital_cycles WHERE id = $1", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "الدورة غير موجودة" });
    const cur = rows[0].data;
    if (cur.closedAt) return res.status(400).json({ error: "الدورة مغلقة بالفعل" });
    const closedAt = new Date().toISOString();
    const snapshot = await computeStats(cur.startedAt, closedAt);
    const updated = { ...cur, closedAt, snapshot };
    await pool.query("UPDATE capital_cycles SET data = $1 WHERE id = $2", [updated, req.params.id]);
    res.json(updated);
  } catch (e) {
    console.error("POST /cycles/close:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// DELETE a cycle (admin, careful — intended for cleaning up mistakes).
router.delete("/:id", requireAdmin, async (req, res) => {
  try {
    await pool.query("DELETE FROM capital_cycles WHERE id = $1", [req.params.id]);
    res.json({ ok: true });
  } catch (e) {
    console.error("DELETE /cycles:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

module.exports = router;
