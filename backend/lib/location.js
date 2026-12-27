// GPS pin sent with an order. Only two numbers inside the valid range are kept.
// Anything else is dropped, including any `mapLink` string a client sends.
// Map links are built from these numbers on the client, so a stored value can
// never become a `javascript:` URL.
function numberOrNaN(v) {
  if (typeof v === "number") return v;
  if (typeof v === "string" && v.trim() !== "") return Number(v);
  return NaN;
}

function sanitizeLocation(raw) {
  if (!raw || typeof raw !== "object") return null;
  const lat = numberOrNaN(raw.lat);
  const lng = numberOrNaN(raw.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

module.exports = { sanitizeLocation };
