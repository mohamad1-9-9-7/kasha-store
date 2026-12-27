// Public storefront address: SITE_URL, else the first FRONTEND_URL entry.
function siteUrl() {
  const raw = process.env.SITE_URL || (process.env.FRONTEND_URL || "").split(",")[0] || "http://localhost:5173";
  return raw.trim().replace(/\/+$/, "");
}

/** Link to the customer's tracking page for an order. */
function trackUrl(order) {
  if (!order?.id || !order?.trackToken) return "";
  return `${siteUrl()}/track/${encodeURIComponent(order.id)}?t=${encodeURIComponent(order.trackToken)}`;
}

module.exports = { siteUrl, trackUrl };
