// Loyalty points for card orders: taken only once Mamo confirms the payment, and
// never reversed for an order that never took them. In-memory fake database only.
// Run: npm test (from backend/)
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

// ── in-memory fake users table ───────────────────────────────────────
const users = new Map();
const fakeClient = {
  async query(sql, params = []) {
    const s = sql.replace(/\s+/g, " ").trim();
    if (s.startsWith("SELECT data FROM users WHERE id = $1")) {
      const d = users.get(params[0]);
      return { rows: d ? [{ data: structuredClone(d) }] : [] };
    }
    if (s.startsWith("UPDATE users SET data = $1 WHERE id = $2")) {
      users.set(params[1], structuredClone(params[0]));
      return { rows: [] };
    }
    throw new Error("unexpected SQL in test: " + s);
  },
};
const dbFile = require.resolve(path.join(__dirname, "../db"));
require.cache[dbFile] = { id: dbFile, filename: dbFile, loaded: true, exports: { pool: { query: fakeClient.query } } };

const life = require("../lib/orderLifecycle");

const PHONE = "0500000000";
const user = () => users.get(PHONE).points;
const registered = (over = {}) => ({
  id: "ORD-R", status: "NEW", isGuest: false, customer: { phone: PHONE },
  totals: {}, loyaltyPoints: { earned: 5, redeemed: 100, applied: false }, ...over,
});

test.beforeEach(() => {
  users.clear();
  users.set(PHONE, { phone: PHONE, points: 300 });
});

test("paying a card order takes the redeemed points and credits the earned ones", async () => {
  const paid = await life.applyLoyaltyForOrder(fakeClient, registered());
  assert.equal(user(), 205); // 300 - 100 + 5
  assert.equal(paid.loyaltyPoints.applied, true);
});

test("paying twice does not take points twice", async () => {
  const once = await life.applyLoyaltyForOrder(fakeClient, registered());
  await life.applyLoyaltyForOrder(fakeClient, once);
  assert.equal(user(), 205);
});

test("canceling an unpaid card order gives back nothing, because nothing was taken", async () => {
  await life.reverseAccountingForOrder(fakeClient, registered());
  assert.equal(user(), 300);
});

test("canceling a legacy order (no applied flag) still reverses its points", async () => {
  const legacy = registered({ loyaltyPoints: { earned: 5, redeemed: 100 } });
  await life.reverseAccountingForOrder(fakeClient, legacy);
  assert.equal(user(), 395); // 300 - 5 + 100
});

test("a guest card order never touches a user row", async () => {
  const guest = registered({ isGuest: true });
  const out = await life.applyLoyaltyForOrder(fakeClient, guest);
  assert.equal(user(), 300);
  assert.equal(out.loyaltyPoints.applied, true);
});
