const test = require("node:test");
const assert = require("node:assert/strict");
const { unitPriceWithOptions } = require("../lib/variantPrice");

const product = {
  price: 100,
  variants: [
    { name: "Size", options: [{ label: "S", priceAdj: 0 }, { label: "L", priceAdj: 20 }] },
    { name: "Color", options: [{ label: "Red" }, { label: "Gold", priceAdj: 15.5 }] },
  ],
};

test("no options chosen: base price", () => {
  assert.equal(unitPriceWithOptions(product, []), 100);
  assert.equal(unitPriceWithOptions(product, undefined), 100);
});

test("adds the chosen options' extra price, one pick per group", () => {
  assert.equal(
    unitPriceWithOptions(product, [{ group: "Size", value: "L" }, { group: "Color", value: "Gold" }]),
    135.5
  );
  // Two picks from the same group: only the first one counts.
  assert.equal(
    unitPriceWithOptions(product, [{ group: "Size", value: "L" }, { group: "Size", value: "S" }]),
    120
  );
});

test("ignores options the product does not have", () => {
  assert.equal(unitPriceWithOptions(product, [{ group: "Size", value: "XXL" }]), 100);
  assert.equal(unitPriceWithOptions(product, [{ group: "Weight", value: "L" }]), 100);
  assert.equal(unitPriceWithOptions(product, [null, "L", {}]), 100);
});

test("a bad priceAdj counts as 0, and the price never goes below 0", () => {
  const p = {
    price: 10,
    variants: [{ name: "X", options: [{ label: "a", priceAdj: "abc" }, { label: "b", priceAdj: -50 }] }],
  };
  assert.equal(unitPriceWithOptions(p, [{ group: "X", value: "a" }]), 10);
  assert.equal(unitPriceWithOptions(p, [{ group: "X", value: "b" }]), 0);
});

test("rounds to 2 decimals, and a product with no price is 0", () => {
  const p = { price: 0.1, variants: [{ name: "X", options: [{ label: "a", priceAdj: 0.2 }] }] };
  assert.equal(unitPriceWithOptions(p, [{ group: "X", value: "a" }]), 0.3);
  assert.equal(unitPriceWithOptions({}, []), 0);
});
