// Shared carts: a shopper turns their cart into a link, and someone else pays from it.
// The link carries a random token. The database keeps only its SHA-256 hash, so a
// leaked table cannot be used to open anyone's link.
const crypto = require("crypto");

const TTL_MS = 7 * 24 * 60 * 60 * 1000; // a link lasts 7 days
const MAX_LINES = 50;
const MAX_QTY = 999;
const TOKEN_RE = /^[A-Za-z0-9_-]{32}$/;

function newShareToken() {
  return crypto.randomBytes(24).toString("base64url"); // 24 random bytes = 32 URL-safe characters
}

function hashShareToken(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}

function isShareToken(value) {
  return typeof value === "string" && TOKEN_RE.test(value);
}

function clip(value, max) {
  return String(value ?? "").slice(0, max);
}

// Keeps only what identifies each cart line. Prices are never stored: the store
// prices a link when it is opened, and again when it is paid.
function cleanShareItems(raw) {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_LINES) return null;
  const lines = [];
  for (const it of raw) {
    const id = clip(it?.id, 64).trim();
    if (!id) continue;
    const variants = (Array.isArray(it?.variantSummary) ? it.variantSummary : [])
      .slice(0, 6)
      .map((v) => ({ group: clip(v?.group, 60), value: clip(v?.value, 80) }))
      .filter((v) => v.group && v.value);
    lines.push({
      id,
      name: clip(it?.name, 200),
      qty: Math.min(MAX_QTY, Math.max(1, Math.floor(Number(it?.qty) || 1))),
      variantSummary: variants,
    });
  }
  return lines.length ? lines : null;
}

// "ordered" once a payer has used the link; "expired" after 7 days; otherwise "open".
function shareStatus(data, now = Date.now()) {
  if (data?.orderId) return "ordered";
  const exp = Date.parse(data?.expiresAt || "");
  if (!Number.isFinite(exp) || exp <= now) return "expired";
  return "open";
}

// The owner of a shared cart sees the order in her history, but not the payer's
// contact details, location, notes, transfer reference or tracking token.
function ownerView(order, viewerId) {
  const owner = order?.sharedCartOwnerId;
  if (!owner || viewerId == null || String(owner) !== String(viewerId)) return order;
  const payer = String(order.customer?.phone || "");
  if (payer && payer === String(viewerId)) return order; // she paid it herself
  const { phone, email, address, location, notes, ...customer } = order.customer || {};
  const { transferRef, ...payment } = order.payment || {};
  const { trackToken, ...rest } = order;
  return { ...rest, customer, payment };
}

// Inside an order transaction: lock the link's row, so two payers can't both use it.
async function lockOpenShare(client, token) {
  if (!isShareToken(token)) return null;
  const { rows } = await client.query(
    "SELECT id, data FROM shared_carts WHERE id = $1 FOR UPDATE",
    [hashShareToken(token)]
  );
  if (!rows.length || shareStatus(rows[0].data) !== "open") return null;
  return rows[0];
}

module.exports = {
  TTL_MS,
  newShareToken,
  hashShareToken,
  isShareToken,
  cleanShareItems,
  shareStatus,
  lockOpenShare,
  ownerView,
};
