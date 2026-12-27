// The cart (src/utils/pricing.js) and the server (backend/lib/pricing.js) must
// compute the same totals, or customers see one price and pay another.
// This runs both on hundreds of random orders and compares every field.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const server = require("../lib/pricing.js");
const client = await import("../../src/utils/pricing.js");
const serverShip = require("../lib/shipping.js");
const clientShip = await import("../../src/utils/shipping.js");

// Small seeded RNG so a failure is reproducible
let seed = 42;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

const ZONES = [
  { name: "Dubai", emirates: ["dubai", "sharjah"], fee: 10, freeOver: 150, perKg: 2 },
  { name: "Rest", emirates: ["*"], fee: 25, freeOver: 0, perKg: 3.5 },
];

function randomCase() {
  return {
    subtotal: Math.round(rnd() * 1200 * 100) / 100,
    couponDiscount: pick([0, 0, 10, 25, 50.5]),
    bundleDiscount: pick([0, 0, 15]),
    settings: {
      pointsEnabled: rnd() > 0.2, pointsPerAED: pick([1, 2]), pointsRedeemRate: pick([50, 100]), pointsRedeemValue: pick([5, 10]),
      shippingFee: pick([0, 15, 20]), freeShipThreshold: pick([0, 100, 200]),
      vatEnabled: rnd() > 0.2, vatPercent: pick([0, 5]), vatIncluded: rnd() > 0.5,
    },
    pointsBalance: pick([0, 40, 150, 1000]),
    wantRedeem: rnd() > 0.5,
    zones: rnd() > 0.5 ? ZONES : [],
    emirate: pick(["dubai", "abu-dhabi", "", "fujairah"]),
    weightKg: Math.round(rnd() * 8 * 10) / 10,
  };
}

const comparable = (r) => ({ ...r, zone: r.zone?.name ?? null });

test("cart and server agree on 500 random orders", () => {
  for (let i = 0; i < 500; i++) {
    const c = randomCase();
    assert.deepEqual(comparable(client.computeTotals(c)), comparable(server.computeTotals(c)), `case ${i}: ${JSON.stringify(c)}`);
  }
});

test("cart and server shipping agree", () => {
  for (let i = 0; i < 300; i++) {
    const c = randomCase();
    const args = { zones: c.zones, emirate: c.emirate, subtotal: c.subtotal, weightKg: c.weightKg, fallbackFee: 15, fallbackFreeOver: 200 };
    const a = clientShip.computeShipping(args), b = serverShip.computeShipping(args);
    assert.equal(a.fee, b.fee, `case ${i}`);
    assert.equal(a.freeShip, b.freeShip, `case ${i}`);
  }
});
