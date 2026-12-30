import { useMemo } from "react";
import { parseZones, cartWeight } from "../utils/shipping";
import { computeTotals, round2, orDefault } from "../utils/pricing";

/* Unit price of a cart line at today's prices: product price plus the chosen options'
   extra price. Same rule as backend/lib/variantPrice.js (the server's version). */
export function liveUnitPrice(product, chosen) {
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

/* Discount preview calculation. The server is the source of truth for the
   final amount (recomputed on order create); this is just a UI hint. */
export function previewCouponDiscount(coupon, subtotalRaw) {
  if (!coupon) return 0;
  const subtotal = Number(subtotalRaw) || 0;
  const value = Number(coupon.value) || 0;
  const minOrder = Number(coupon.minOrder) || 0;
  if (subtotal < minOrder) return 0;
  // Same rounding as the server (round2 to 2 decimals), so the preview matches the charge.
  if (coupon.type === "percent" || coupon.type === "percentage") {
    return Math.min(round2((subtotal * value) / 100), subtotal);
  }
  return Math.min(round2(value), subtotal);
}

/**
 * حسابات السلة: المجموع، الشحن حسب المنطقة والوزن، النقاط، الضريبة، والإجمالي.
 * ما فيها أي UI. الحساب نفسه من src/utils/pricing.js = نفس حساب السيرفر.
 */
export function useCheckout({ items, allProducts, storeSettings, emirate, couponDiscount = 0, redeemPoints = false, userPoints = 0 }) {
  /* ── إعدادات من لوحة التحكم ── */
  const FREE_SHIP_THRESHOLD = orDefault(storeSettings.freeShipThreshold, 200);
  const MIN_ORDER_AMOUNT    = Number(storeSettings.minOrderAmount) || 0;
  const SHIPPING_FEE        = orDefault(storeSettings.shippingFee, 15);
  const POINTS_ENABLED      = storeSettings.pointsEnabled !== false;
  const POINTS_PER_AED      = Number(storeSettings.pointsPerAED) || 1;
  const POINTS_REDEEM_RATE  = Number(storeSettings.pointsRedeemRate) || 100;
  const POINTS_REDEEM_VALUE = Number(storeSettings.pointsRedeemValue) || 10;
  const VAT_ENABLED         = storeSettings.vatEnabled !== false;
  const VAT_PERCENT         = Number(storeSettings.vatPercent) || 0;
  const VAT_INCLUDED        = storeSettings.vatIncluded !== false;

  const maxRedeemSets = POINTS_ENABLED ? Math.floor(userPoints / POINTS_REDEEM_RATE) : 0;

  // Enriched cart items — pull latest name/nameEn/image/weight/price from the products list
  // so language toggle works for items added before the nameEn field was stored, and the
  // total follows price changes made after the item was added. The server charges the live
  // price, so the cart must show it too. Falls back to the stored price if the product is unknown.
  const enrichedItems = useMemo(() => (items || []).map((it) => {
    const p = allProducts.find((x) => String(x.id) === String(it.id));
    return {
      ...it,
      name:   p?.name   ?? it.name,
      nameEn: p?.nameEn ?? it.nameEn,
      image:  p?.image  ?? it.image,
      weight: p?.weight ?? it.weight ?? 0,
      price:  p ? liveUnitPrice(p, it.variantSummary) : it.price,
    };
  }), [items, allProducts]);

  const subtotal = useMemo(
    () => enrichedItems.reduce((s, it) => s + (Number(it.price) || 0) * (Number(it.qty) || 1), 0),
    [enrichedItems]
  );

  const zones = useMemo(() => parseZones(storeSettings.shippingZones), [storeSettings.shippingZones]);
  const totalWeight = useMemo(() => cartWeight(enrichedItems), [enrichedItems]);

  // Same function the server runs when the order is placed (backend/lib/pricing.js),
  // so the total shown here is the total charged.
  const totals = useMemo(() => computeTotals({
    subtotal, couponDiscount, settings: storeSettings,
    pointsBalance: userPoints, wantRedeem: redeemPoints,
    zones, emirate, weightKg: totalWeight,
  }), [subtotal, couponDiscount, storeSettings, userPoints, redeemPoints, zones, emirate, totalWeight]);

  const pointsDiscount     = totals.pointsDiscount;
  const afterDisc          = totals.subtotalAfterDiscounts;
  const vatAmount          = totals.vatAmount;
  const grandTotal         = totals.goodsTotal;            // without shipping (page adds the fee)
  const shipCalc           = { fee: totals.shippingFee, freeShip: totals.freeShip, zone: totals.zone };
  const dynamicShippingFee = totals.shippingFee;
  const isFreeShip         = totals.freeShip;
  // Free-shipping progress is measured on the discounted amount, like the server
  const zoneFreeOver = Number(shipCalc.zone?.freeOver) || FREE_SHIP_THRESHOLD;
  const toFreeShip   = Math.max(0, zoneFreeOver - afterDisc);
  const freeShipPct  = Math.min(100, Math.round((afterDisc / zoneFreeOver) * 100));

  return {
    FREE_SHIP_THRESHOLD, MIN_ORDER_AMOUNT, SHIPPING_FEE,
    POINTS_ENABLED, POINTS_PER_AED, POINTS_REDEEM_RATE, POINTS_REDEEM_VALUE,
    VAT_ENABLED, VAT_PERCENT, VAT_INCLUDED,
    maxRedeemSets, pointsDiscount,
    subtotal, enrichedItems, zones, totalWeight, shipCalc, dynamicShippingFee,
    afterDisc, vatAmount, grandTotal,
    zoneFreeOver, toFreeShip, freeShipPct, isFreeShip,
  };
}
