const test = require("node:test");
const assert = require("node:assert");
const { sanitizeLocation } = require("../lib/location");

test("keeps valid numeric coordinates", () => {
  assert.deepStrictEqual(sanitizeLocation({ lat: 25.2048, lng: 55.2708 }), { lat: 25.2048, lng: 55.2708 });
});

test("accepts numeric strings", () => {
  assert.deepStrictEqual(sanitizeLocation({ lat: "25.2", lng: "55.27" }), { lat: 25.2, lng: 55.27 });
});

test("drops a client-supplied mapLink (javascript: payload)", () => {
  const out = sanitizeLocation({ lat: 25, lng: 55, mapLink: "javascript:alert(1)" });
  assert.deepStrictEqual(out, { lat: 25, lng: 55 });
  assert.ok(!("mapLink" in out));
});

test("rejects empty, missing or non-numeric values", () => {
  assert.strictEqual(sanitizeLocation(null), null);
  assert.strictEqual(sanitizeLocation("x"), null);
  assert.strictEqual(sanitizeLocation({}), null);
  assert.strictEqual(sanitizeLocation({ lat: "", lng: "" }), null); // "" must not become 0
  assert.strictEqual(sanitizeLocation({ lat: "abc", lng: 55 }), null);
  assert.strictEqual(sanitizeLocation({ lat: 25, lng: null }), null);
});

test("rejects out-of-range coordinates", () => {
  assert.strictEqual(sanitizeLocation({ lat: 91, lng: 0 }), null);
  assert.strictEqual(sanitizeLocation({ lat: 0, lng: -181 }), null);
});
