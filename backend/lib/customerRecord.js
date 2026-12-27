// One customer's record for the admin: profile, orders, hearts, saved products, and a short
// summary for studying buying habits. These are pure functions; the route loads the rows.

const DAY_MS = 24 * 60 * 60 * 1000;

const money = (n) => Math.round((Number(n) || 0) * 100) / 100;

function iso(v) {
  if (!v) return null;
  const d = new Date(v);
  return Number.isFinite(d.getTime()) ? d.toISOString() : null;
}

function productCard(product, productId, at) {
  const p = product || null;
  return {
    id: String(productId),
    name: p ? p.name || p.nameEn || String(productId) : String(productId),
    nameEn: p?.nameEn || "",
    image: p ? p.image || (Array.isArray(p.images) ? p.images[0] : "") || "" : "",
    price: p ? money(p.price) : null,
    deleted: !p,
    at: iso(at),
  };
}

function orderRow(o, createdAt, role) {
  return {
    id: String(o.id || ""),
    createdAt,
    status: o.status || "NEW",
    // "placed": this customer paid. "from_cart": someone else paid from this customer's shared cart.
    role,
    grandTotal: money(o.totals?.grandTotal),
    paymentMethod: o.payment?.method || "",
    items: (Array.isArray(o.items) ? o.items : []).map((it) => ({
      id: String(it.id || ""),
      name: it.name || "",
      qty: Number(it.qty) || 0,
      price: money(it.price),
      category: it.category || "",
      variantSummary: Array.isArray(it.variantSummary)
        ? it.variantSummary.map((v) => ({ group: v?.group || "", value: v?.value || "" }))
        : [],
    })),
  };
}

/**
 * @param {object} input
 * @param {string} input.id          customer id (the phone)
 * @param {object} input.user        the users row data
 * @param {Date|string} input.userCreatedAt
 * @param {Array<{data, created_at}>} input.orders   orders placed by, or paid from the shared cart of, this customer
 * @param {Array<{product_id, created_at}>} input.likes
 * @param {Array<{product_id, created_at}>} input.saved
 * @param {Map<string, object>} input.products       product data by id
 */
function buildCustomerRecord({ id, user, userCreatedAt, orders, likes, saved, products, now = Date.now() }) {
  const cid = String(id);
  const placed = [];
  const fromCart = [];
  for (const r of orders) {
    const o = r.data || {};
    const at = iso(o.createdAt || r.created_at);
    if (String(o.customer?.phone || "") === cid) placed.push({ o, at });
    else if (String(o.sharedCartOwnerId || "") === cid) fromCart.push({ o, at });
  }

  // Totals and habits count only orders this customer paid for, and skip cancelled ones.
  const live = placed.filter(({ o }) => String(o.status || "NEW") !== "CANCELED");
  const totalSpent = money(live.reduce((s, { o }) => s + (Number(o.totals?.grandTotal) || 0), 0));
  const dates = live.map((x) => x.at).filter(Boolean).sort();
  const firstOrderAt = dates[0] || null;
  const lastOrderAt = dates[dates.length - 1] || null;

  const categories = new Map();
  for (const { o } of live) {
    for (const it of Array.isArray(o.items) ? o.items : []) {
      const key = String(it.category || "").trim() || "بدون فئة";
      categories.set(key, (categories.get(key) || 0) + (Number(it.qty) || 0));
    }
  }
  const topCategories = [...categories.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([category, qty]) => ({ category, qty }));

  const orderRows = [
    ...placed.map(({ o, at }) => orderRow(o, at, "placed")),
    ...fromCart.map(({ o, at }) => orderRow(o, at, "from_cart")),
  ].sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));

  const liked = likes.map((l) => productCard(products.get(String(l.product_id)), l.product_id, l.created_at));
  const savedList = saved.map((s) => productCard(products.get(String(s.product_id)), s.product_id, s.created_at));

  const u = user || {};
  return {
    customer: {
      id: cid,
      name: u.name || "",
      phone: cid,
      email: u.email || "",
      city: u.city || "",
      address: u.address || "",
      points: Number(u.points) || 0,
      loginType: u.loginType || "",
      registeredAt: iso(userCreatedAt),
    },
    summary: {
      ordersCount: live.length,
      cancelledCount: placed.length - live.length,
      totalSpent,
      avgOrder: live.length ? money(totalSpent / live.length) : 0,
      firstOrderAt,
      lastOrderAt,
      daysSinceLastOrder: lastOrderAt ? Math.floor((now - new Date(lastOrderAt).getTime()) / DAY_MS) : null,
      fromSharedCartCount: fromCart.length,
      likesCount: liked.length,
      savedCount: savedList.length,
      topCategories,
    },
    orders: orderRows,
    liked,
    saved: savedList,
  };
}

module.exports = { buildCustomerRecord };
