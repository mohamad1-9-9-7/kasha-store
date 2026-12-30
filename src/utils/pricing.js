// Cart preview of the order money math. MUST stay identical to
// backend/lib/pricing.js (the server's source of truth) — the test
// backend/test/pricing.parity.test.mjs checks both give the same numbers.
import { computeShipping } from "./shipping.js";

export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// Same rule as backend/lib/pricing.js: 0 stays 0, only a missing or blank value takes the default.
export const orDefault = (v, d) => (v === undefined || v === null || v === "" || !Number.isFinite(Number(v)) ? d : Number(v));

/**
 * @param {object} p
 * @param {number} p.subtotal        sum of price × qty (DB prices)
 * @param {number} p.couponDiscount  already-validated coupon discount
 * @param {number} p.bundleDiscount  bundle-tier discount (0 for normal orders)
 * @param {object} p.settings        store settings row
 * @param {number} p.pointsBalance   customer's points (0 for guests)
 * @param {boolean} p.wantRedeem     customer ticked "use my points"
 * @param {Array}  p.zones           parsed shipping zones
 * @param {string} p.emirate         customer's emirate value
 * @param {number} p.weightKg        total cart weight
 */
export function computeTotals({ subtotal, couponDiscount = 0, bundleDiscount = 0, settings = {}, pointsBalance = 0, wantRedeem = false, zones = [], emirate, weightKg = 0 }) {
  subtotal = round2(subtotal);

  // ── Loyalty points: whole "sets" only, never more than what's left to pay ──
  const pointsEnabled     = settings.pointsEnabled !== false;
  const pointsPerAED      = Number(settings.pointsPerAED)      || 1;
  const pointsRedeemRate  = Number(settings.pointsRedeemRate)  || 100;
  const pointsRedeemValue = Number(settings.pointsRedeemValue) || 10;
  let pointsDiscount = 0;
  let pointsRedeemed = 0;
  if (pointsEnabled && wantRedeem && pointsRedeemRate > 0 && pointsRedeemValue > 0) {
    const afterCoupon   = Math.max(0, subtotal - couponDiscount - bundleDiscount);
    const setsAvailable = Math.floor((Number(pointsBalance) || 0) / pointsRedeemRate);
    const setsCapped    = Math.floor(afterCoupon / pointsRedeemValue);
    const setsUsed      = Math.min(setsAvailable, setsCapped);
    if (setsUsed > 0) {
      pointsRedeemed = setsUsed * pointsRedeemRate;
      pointsDiscount = round2(setsUsed * pointsRedeemValue);
    }
  }

  // ── Shipping: free-shipping threshold is checked AFTER discounts ──
  const subtotalAfterDiscounts = Math.max(0, subtotal - couponDiscount - bundleDiscount - pointsDiscount);
  const ship = computeShipping({
    zones,
    emirate,
    subtotal: subtotalAfterDiscounts,
    weightKg,
    fallbackFee: orDefault(settings.shippingFee, 15),
    fallbackFreeOver: orDefault(settings.freeShipThreshold, 200),
  });

  // ── VAT on goods after discounts (not on shipping) ──
  const vatEnabled  = settings.vatEnabled !== false;
  const vatPercent  = Number(settings.vatPercent) || 0;
  const vatIncluded = settings.vatIncluded !== false;
  let vatAmount = 0;
  if (vatEnabled && vatPercent > 0) {
    vatAmount = vatIncluded
      ? round2(subtotalAfterDiscounts - subtotalAfterDiscounts / (1 + vatPercent / 100))
      : round2(subtotalAfterDiscounts * (vatPercent / 100));
  }

  const goodsTotal = vatEnabled && !vatIncluded ? round2(subtotalAfterDiscounts + vatAmount) : subtotalAfterDiscounts;
  const grandTotal = round2(goodsTotal + ship.fee);
  const earned = pointsEnabled ? Math.floor(goodsTotal * pointsPerAED) : 0;

  return {
    subtotal,
    pointsDiscount,
    pointsRedeemed,
    subtotalAfterDiscounts,
    shippingFee: ship.fee,
    freeShip: ship.freeShip,
    zone: ship.zone,
    zoneName: ship.zoneName ?? ship.zone?.name ?? null,
    vatEnabled,
    vatPercent: vatEnabled ? vatPercent : 0,
    vatIncluded,
    vatAmount,
    goodsTotal,
    grandTotal,
    earned,
  };
}

