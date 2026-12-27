// Map links for a shopper's GPS pin. They are built only from validated
// numbers, never from a stored string, so an old or forged value cannot
// become a javascript: URL.

export function cleanLocation(loc) {
  if (!loc || typeof loc !== "object") return null;
  const num = (v) => (typeof v === "number" || (typeof v === "string" && v.trim() !== "") ? Number(v) : NaN);
  const lat = num(loc.lat);
  const lng = num(loc.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

export function mapsHref(loc) {
  const p = cleanLocation(loc);
  return p ? `https://maps.google.com/?q=${p.lat},${p.lng}` : null;
}

export function wazeHref(loc) {
  const p = cleanLocation(loc);
  return p ? `https://www.waze.com/ul?ll=${p.lat},${p.lng}&navigate=yes` : null;
}
