const { pool } = require("../db");

// Order lifecycle helpers shared by routes/orders.js and routes/payments.js:
// stock reserve/restore and coupon + loyalty accounting on cancel/reactivate.

// A rule the admin can fix (coupon expired, not enough points). The PUT route
// returns it as a 409 with this message instead of a generic 500.
function bizError(msg) {
  const e = new Error(msg);
  e.status = 409;
  return e;
}

// Helper: find order row by either id column or data->>'id' (handles legacy rows).
// Pass `lock: true` from inside a transaction (PUT/DELETE) so concurrent
// cancellations serialize on this row — without the lock, two simultaneous
// cancel requests both see status=NEW, both decrement coupon.uses by 1, and
// both refund the user's points, double-crediting.
async function findOrderRow(id, client = pool, { lock = false } = {}) {
  const suffix = lock ? " FOR UPDATE" : "";
  let { rows } = await client.query(`SELECT id, data FROM orders WHERE id = $1${suffix}`, [id]);
  if (rows.length) return rows[0];
  const r = await client.query(`SELECT id, data FROM orders WHERE data->>'id' = $1${suffix}`, [id]);
  return r.rows[0] || null;
}

/**
 * يرجّع مخزون كل منتجات الطلب (عند الإلغاء أو الحذف).
 * idempotent: لو المخزون مرجوع مسبقاً ما بيرجع مرتين.
 */
async function restoreStockForOrder(client, order) {
  if (order.stockRestored) return order;
  for (const it of (order.items || [])) {
    const pid = String(it.id || "");
    const qty = Number(it.qty) || 0;
    if (!pid || qty < 1) continue;
    const { rows } = await client.query(
      "SELECT data FROM products WHERE id = $1 FOR UPDATE",
      [pid]
    );
    if (!rows.length) continue; // المنتج اتحذف — تخطّاه
    const prod = rows[0].data;
    if (Number.isFinite(prod.stock)) {
      const updated = { ...prod, stock: prod.stock + qty };
      await client.query("UPDATE products SET data = $1 WHERE id = $2", [updated, pid]);
    }
  }
  return { ...order, stockRestored: true };
}

/**
 * يخصم المخزون (عند الرجوع من حالة CANCELED لأي حالة نشطة).
 */
async function deductStockForOrder(client, order) {
  if (!order.stockRestored) return order; // المخزون لسا مخصوم
  for (const it of (order.items || [])) {
    const pid = String(it.id || "");
    const qty = Number(it.qty) || 0;
    if (!pid || qty < 1) continue;
    const { rows } = await client.query(
      "SELECT data FROM products WHERE id = $1 FOR UPDATE",
      [pid]
    );
    if (!rows.length) continue;
    const prod = rows[0].data;
    if (Number.isFinite(prod.stock)) {
      // Refuse instead of clamping at 0: a silent clamp hides an oversell.
      if (prod.stock < qty) throw bizError(`المخزون غير كافٍ لـ "${prod.name}" (المتاح: ${prod.stock})`);
      const updated = { ...prod, stock: prod.stock - qty };
      await client.query("UPDATE products SET data = $1 WHERE id = $2", [updated, pid]);
    }
  }
  const { stockRestored, ...rest } = order;
  return rest;
}

/**
 * Refund the coupon use + reverse the loyalty points (give back redeemed,
 * take back earned) when an order is canceled. Idempotent via the
 * `accountingReversed` flag so double-cancellation can't double-refund.
 */
async function reverseAccountingForOrder(client, order) {
  if (order.accountingReversed) return order;

  // Coupon — decrement uses count
  const couponCode = order.totals?.couponCode;
  if (couponCode) {
    const { rows: cRows } = await client.query(
      "SELECT data FROM coupons WHERE id = $1 FOR UPDATE",
      [couponCode]
    );
    if (cRows.length) {
      const c = cRows[0].data;
      const newUses = Math.max(0, (Number(c.uses) || 0) - 1);
      await client.query(
        "UPDATE coupons SET data = $1 WHERE id = $2",
        [{ ...c, uses: newUses }, couponCode]
      );
    }
  }

  // Loyalty points — only reverse for registered users (guests have no account),
  // and only if they were actually taken (card orders take them once paid).
  const phone = order.customer?.phone;
  const earned = Number(order.loyaltyPoints?.earned)   || 0;
  const redeemed = Number(order.loyaltyPoints?.redeemed) || 0;
  if (!order.isGuest && phone && (earned > 0 || redeemed > 0) && order.loyaltyPoints?.applied !== false) {
    const { rows: uRows } = await client.query(
      "SELECT data FROM users WHERE id = $1 FOR UPDATE",
      [phone]
    );
    if (uRows.length) {
      const u = uRows[0].data;
      // Reverse: subtract earned, add back redeemed (clamp at 0)
      const newPoints = Math.max(0, (Number(u.points) || 0) - earned + redeemed);
      await client.query(
        "UPDATE users SET data = $1 WHERE id = $2",
        [{ ...u, points: newPoints }, phone]
      );
    }
  }

  return { ...order, accountingReversed: true };
}

/**
 * Re-apply coupon use + loyalty points when a canceled order is reactivated.
 * Throws if the coupon is now exhausted or the user no longer has enough
 * points — caller should ROLLBACK.
 */
async function reapplyAccountingForOrder(client, order) {
  if (!order.accountingReversed) return order;

  // Coupon — re-validate (still active, still has capacity) before re-incrementing
  const couponCode = order.totals?.couponCode;
  if (couponCode) {
    const { rows: cRows } = await client.query(
      "SELECT data FROM coupons WHERE id = $1 FOR UPDATE",
      [couponCode]
    );
    if (cRows.length) {
      const c = cRows[0].data;
      if (c.active === false) throw bizError("الكوبون لم يعد نشطاً");
      if (c.expiry && Date.now() > new Date(c.expiry).getTime()) throw bizError("الكوبون منتهي الصلاحية");
      if (c.maxUses && (Number(c.uses) || 0) >= c.maxUses) throw bizError("الكوبون استُنفد");
      await client.query(
        "UPDATE coupons SET data = $1 WHERE id = $2",
        [{ ...c, uses: (Number(c.uses) || 0) + 1 }, couponCode]
      );
    }
  }

  // Loyalty points — re-deduct redeemed, re-credit earned (only if they were taken)
  const phone = order.customer?.phone;
  const earned = Number(order.loyaltyPoints?.earned)   || 0;
  const redeemed = Number(order.loyaltyPoints?.redeemed) || 0;
  if (!order.isGuest && phone && (earned > 0 || redeemed > 0) && order.loyaltyPoints?.applied !== false) {
    const { rows: uRows } = await client.query(
      "SELECT data FROM users WHERE id = $1 FOR UPDATE",
      [phone]
    );
    if (uRows.length) {
      const u = uRows[0].data;
      const balance = Number(u.points) || 0;
      if (balance < redeemed) throw bizError("رصيد النقاط لم يعد كافياً لإعادة تفعيل الطلب");
      const newPoints = Math.max(0, balance - redeemed) + earned;
      await client.query(
        "UPDATE users SET data = $1 WHERE id = $2",
        [{ ...u, points: newPoints }, phone]
      );
    }
  }

  const { accountingReversed, ...rest } = order;
  return rest;
}


/**
 * Take the loyalty points of a card order once Mamo has confirmed the payment.
 * Card orders are saved with `applied: false`, so an unpaid checkout never costs
 * points. Legacy orders (no flag) count as applied. Caller holds the transaction.
 */
async function applyLoyaltyForOrder(client, order) {
  const lp = order.loyaltyPoints || {};
  if (lp.applied !== false) return order;
  const phone = order.customer?.phone;
  const earned = Number(lp.earned) || 0;
  const redeemed = Number(lp.redeemed) || 0;
  if (!order.isGuest && phone && (earned > 0 || redeemed > 0)) {
    const { rows: uRows } = await client.query(
      "SELECT data FROM users WHERE id = $1 FOR UPDATE",
      [phone]
    );
    if (uRows.length) {
      const u = uRows[0].data;
      const newPoints = Math.max(0, (Number(u.points) || 0) - redeemed) + earned;
      await client.query(
        "UPDATE users SET data = $1 WHERE id = $2",
        [{ ...u, points: newPoints }, phone]
      );
    }
  }
  return { ...order, loyaltyPoints: { ...lp, applied: true } };
}

/**
 * Cancel an order inside a transaction the caller opened: restore stock and
 * reverse coupon + points. Idempotent through the flags the helpers set.
 */
async function cancelOrderInTx(client, order, extra = {}) {
  let updated = { ...order, ...extra, status: "CANCELED" };
  if (order.status !== "CANCELED") {
    updated = await restoreStockForOrder(client, updated);
    updated = await reverseAccountingForOrder(client, updated);
  }
  return updated;
}

module.exports = {
  findOrderRow,
  restoreStockForOrder,
  deductStockForOrder,
  reverseAccountingForOrder,
  reapplyAccountingForOrder,
  applyLoyaltyForOrder,
  cancelOrderInTx,
};
