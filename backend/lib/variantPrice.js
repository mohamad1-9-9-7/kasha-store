// Server-side price of one unit of a cart line: the product's price plus the extra price
// of each chosen option (priceAdj, e.g. +20 for a bigger size). Only options that exist
// on the product count, and each group counts once, so a client cannot make up a price.
// Options are matched the same way the order route checks them: by group name, then label.
function unitPriceWithOptions(product, chosen) {
  const base = Number(product?.price) || 0;
  const groups = Array.isArray(product?.variants) ? product.variants : [];
  const picks = Array.isArray(chosen) ? chosen : [];
  let extra = 0;
  for (const grp of groups) {
    const pick = picks.find((v) => v && v.group === grp.name);
    if (!pick) continue;
    const opt = (Array.isArray(grp.options) ? grp.options : []).find((o) => o && o.label === pick.value);
    if (opt) extra += Number(opt.priceAdj) || 0;
  }
  return Math.max(0, Math.round((base + extra) * 100) / 100);
}

module.exports = { unitPriceWithOptions };
