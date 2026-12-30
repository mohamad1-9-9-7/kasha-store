// Money math tests. Run: npm test (from backend/)
const test = require("node:test");
const assert = require("node:assert/strict");
const { computeTotals } = require("../lib/pricing");
const { computeShipping, parseZones } = require("../lib/shipping");

const BASE = {
  pointsEnabled: true, pointsPerAED: 1, pointsRedeemRate: 100, pointsRedeemValue: 10,
  shippingFee: 15, freeShipThreshold: 200,
  vatEnabled: true, vatPercent: 5, vatIncluded: true,
};
const ZONES = [
  { name: "Dubai", emirates: ["dubai"], fee: 10, freeOver: 150, perKg: 2 },
  { name: "Rest", emirates: ["*"], fee: 25, freeOver: 300, perKg: 3 },
];

test("plain order under the free-shipping threshold pays the flat fee", () => {
  const r = computeTotals({ subtotal: 100, settings: BASE });
  assert.equal(r.shippingFee, 15);
  assert.equal(r.grandTotal, 115);
  assert.equal(r.goodsTotal, 100);
});

test("free shipping is decided AFTER discounts", () => {
  // 210 before coupon → would be free; 190 after coupon → must pay
  const r = computeTotals({ subtotal: 210, couponDiscount: 20, settings: BASE });
  assert.equal(r.subtotalAfterDiscounts, 190);
  assert.equal(r.freeShip, false);
  assert.equal(r.shippingFee, 15);
  assert.equal(r.grandTotal, 205);
});

test("free shipping at exactly the threshold", () => {
  const r = computeTotals({ subtotal: 200, settings: BASE });
  assert.equal(r.freeShip, true);
  assert.equal(r.grandTotal, 200);
});

test("VAT included is backed out, not added", () => {
  const r = computeTotals({ subtotal: 105, settings: BASE });
  assert.equal(r.vatAmount, 5);
  assert.equal(r.goodsTotal, 105);
});

test("VAT excluded is added on top of goods, not on shipping", () => {
  const r = computeTotals({ subtotal: 100, settings: { ...BASE, vatIncluded: false } });
  assert.equal(r.vatAmount, 5);
  assert.equal(r.goodsTotal, 105);
  assert.equal(r.grandTotal, 120); // 105 + 15 shipping, no VAT on shipping
});

test("VAT disabled", () => {
  const r = computeTotals({ subtotal: 100, settings: { ...BASE, vatEnabled: false } });
  assert.equal(r.vatAmount, 0);
  assert.equal(r.vatPercent, 0);
});

test("points: whole sets only, limited by balance", () => {
  const r = computeTotals({ subtotal: 500, settings: BASE, pointsBalance: 250, wantRedeem: true });
  assert.equal(r.pointsRedeemed, 200); // 2 sets of 100
  assert.equal(r.pointsDiscount, 20);
});

test("points never exceed the order value", () => {
  const r = computeTotals({ subtotal: 25, settings: BASE, pointsBalance: 10000, wantRedeem: true });
  assert.equal(r.pointsDiscount, 20); // 2 sets fit under 25, a 3rd would go over
  assert.ok(r.subtotalAfterDiscounts >= 0);
});

test("points ignored when not requested or disabled", () => {
  assert.equal(computeTotals({ subtotal: 500, settings: BASE, pointsBalance: 1000 }).pointsDiscount, 0);
  assert.equal(computeTotals({ subtotal: 500, settings: { ...BASE, pointsEnabled: false }, pointsBalance: 1000, wantRedeem: true }).pointsDiscount, 0);
});

test("earned points are on goods total, excluding shipping", () => {
  const r = computeTotals({ subtotal: 100, settings: { ...BASE, pointsPerAED: 2 } });
  assert.equal(r.earned, 200);
});

test("discounts can't push the total below zero", () => {
  const r = computeTotals({ subtotal: 50, couponDiscount: 80, settings: BASE });
  assert.equal(r.subtotalAfterDiscounts, 0);
  assert.ok(r.grandTotal >= 0);
});

test("zones: own emirate, wildcard fallback, weight surcharge", () => {
  const dubai = computeShipping({ zones: ZONES, emirate: "dubai", subtotal: 100, weightKg: 3 });
  assert.equal(dubai.fee, 14); // 10 + (3-1)*2
  const other = computeShipping({ zones: ZONES, emirate: "fujairah", subtotal: 100, weightKg: 1 });
  assert.equal(other.fee, 25);
  assert.equal(other.zoneName, "Rest");
  const freeDubai = computeShipping({ zones: ZONES, emirate: "dubai", subtotal: 150, weightKg: 9 });
  assert.equal(freeDubai.fee, 0);
});

test("shipping fails closed on bad numbers", () => {
  const r = computeShipping({ zones: [], emirate: "", subtotal: "abc", weightKg: undefined });
  assert.equal(r.freeShip, false);
  assert.equal(r.fee, 15);
});

test("parseZones tolerates junk", () => {
  assert.deepEqual(parseZones(""), []);
  assert.deepEqual(parseZones("{not json"), []);
  assert.deepEqual(parseZones('{"a":1}'), []);
  assert.equal(parseZones(JSON.stringify(ZONES)).length, 2);
});

// A setting of 0 must keep 0. Before, "|| 15" and "|| 200" turned a 0 shipping fee into 15
// and "never free" (0) into free above 200.
test("shippingFee 0 is a real zero, not the 15 default", () => {
  const t = computeTotals({ subtotal: 50, settings: { ...BASE, shippingFee: 0 }, emirate: "dubai" });
  assert.equal(t.shippingFee, 0);
});

test("freeShipThreshold 0 means never free, not the 200 default", () => {
  const t = computeTotals({ subtotal: 500, settings: { ...BASE, freeShipThreshold: 0, shippingFee: 15 }, emirate: "dubai" });
  assert.equal(t.freeShip, false);
  assert.equal(t.shippingFee, 15);
});

test("a blank shipping setting still falls back to the default", () => {
  const t = computeTotals({ subtotal: 50, settings: { ...BASE, shippingFee: "" }, emirate: "dubai" });
  assert.equal(t.shippingFee, 15);
});
