// SEO product data, tracking privacy, referral codes. Run: npm test (from backend/)
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret";
const test = require("node:test");
const assert = require("node:assert/strict");
const { productJsonLd, feedItem } = require("../routes/seoProduct");
const { publicTrackView } = require("../routes/orders");
const referrals = require("../lib/referrals");

const P = { name: "كريم", nameEn: "Cream", price: 85, compareAt: 120, stock: 3, image: "/img/a.jpg", images: ["/img/a.jpg", "https://cdn.x/b.jpg"], brand: "B", category: "Skin", description: "وصف" };
const SETTINGS = { storeName: "كشخة", freeShipThreshold: 200, shippingFee: 15 };

test("JSON-LD has price, stock, shipping and return policy", () => {
  const ld = productJsonLd(P, "p1", { base: "https://shop.ae", settings: SETTINGS, rating: { count: 2, avg: 4.5 } });
  assert.equal(ld["@type"], "Product");
  assert.equal(ld.offers.price, "85.00");
  assert.equal(ld.offers.priceCurrency, "AED");
  assert.match(ld.offers.availability, /InStock/);
  assert.equal(ld.offers.shippingDetails.shippingRate.value, 15);
  assert.equal(ld.offers.hasMerchantReturnPolicy.merchantReturnDays, 7);
  assert.deepEqual(ld.image, ["https://shop.ae/img/a.jpg", "https://cdn.x/b.jpg"]); // absolute + deduped
  assert.equal(ld.aggregateRating.reviewCount, 2);
});

test("JSON-LD: out of stock, free shipping, no rating", () => {
  const ld = productJsonLd({ ...P, stock: 0, price: 250 }, "p1", { base: "https://shop.ae", settings: SETTINGS, rating: { count: 0, avg: 0 } });
  assert.match(ld.offers.availability, /OutOfStock/);
  assert.equal(ld.offers.shippingDetails.shippingRate.value, 0);
  assert.equal(ld.aggregateRating, undefined);
});

test("feed item: sale price and escaping", () => {
  const xml = feedItem({ ...P, name: "A & <B>" }, "p1", { base: "https://shop.ae", settings: SETTINGS });
  assert.match(xml, /<g:price>120.00 AED<\/g:price>/);
  assert.match(xml, /<g:sale_price>85.00 AED<\/g:sale_price>/);
  assert.match(xml, /A &amp; &lt;B&gt;/);
  assert.match(xml, /<g:availability>in_stock<\/g:availability>/);
});

test("tracking page never exposes phone, address, email or tokens", () => {
  const view = publicTrackView({
    id: "ORD-1", status: "SHIPPED", createdAt: "2026-01-01",
    trackToken: "secret", payment: { method: "card", status: "PAID", token: "paytoken", sessionId: "cs_1" },
    customer: { name: "Sara Ali", phone: "0501234567", address: "Villa 9", email: "s@x.com", location: { lat: 1, lng: 2 }, city: "dubai" },
    items: [{ id: "p1", name: "x", qty: 1, cost: 5 }], totals: { grandTotal: 100 },
  });
  const json = JSON.stringify(view);
  for (const secret of ["0501234567", "Villa 9", "s@x.com", "secret", "paytoken", "cs_1", '"lat"', '"cost"']) {
    assert.ok(!json.includes(secret), `leaked ${secret}`);
  }
  assert.equal(view.firstName, "Sara");
  assert.equal(view.status, "SHIPPED");
});

test("referral codes are readable and unambiguous", () => {
  for (let i = 0; i < 200; i++) assert.match(referrals.newCode(), /^[A-HJ-NP-Z2-9]{6}$/);
});

test("referral settings: off when points are off", () => {
  assert.equal(referrals.settingsOf({ pointsEnabled: false }).enabled, false);
  assert.equal(referrals.settingsOf({}).points, 200);
  assert.equal(referrals.settingsOf({ referralEnabled: false }).enabled, false);
});
