const test = require("node:test");
const assert = require("node:assert");
const { couponProblem } = require("../lib/couponRules");

test("valid percent coupon", () => {
  assert.strictEqual(couponProblem({ type: "percent", value: 15, maxUses: 0 }), null);
  assert.strictEqual(couponProblem({ type: "percent", value: 100 }), null);
});

test("percent above 100 is refused (would make the order total negative)", () => {
  assert.ok(couponProblem({ type: "percent", value: 150 }));
});

test("value must be positive", () => {
  assert.ok(couponProblem({ type: "percent", value: 0 }));
  assert.ok(couponProblem({ type: "fixed", value: "" }));
  assert.ok(couponProblem({ type: "fixed", value: -5 }));
});

test("fixed amount above 100 is allowed", () => {
  assert.strictEqual(couponProblem({ type: "fixed", value: 250 }), null);
});

test("maxUses: blank or 0 means unlimited, negative or fractional is refused", () => {
  assert.strictEqual(couponProblem({ type: "fixed", value: 10, maxUses: "" }), null);
  assert.strictEqual(couponProblem({ type: "fixed", value: 10, maxUses: 0 }), null);
  assert.ok(couponProblem({ type: "fixed", value: 10, maxUses: -1 }));
  assert.ok(couponProblem({ type: "fixed", value: 10, maxUses: 2.5 }));
});
