// Hearts, saved products, and the admin customer record. The routers run over HTTP with an
// in-memory fake database, so nothing touches the live database.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-only-secret-not-real";
const SECRET = process.env.JWT_SECRET;

const { buildCustomerRecord } = require("../lib/customerRecord");

function loadRouter(relPath, fakePool) {
  const dbFile = require.resolve(path.join(__dirname, "../db"));
  require.cache[dbFile] = { id: dbFile, filename: dbFile, loaded: true, exports: { pool: fakePool } };
  const file = require.resolve(path.join(__dirname, relPath));
  delete require.cache[file];
  return require(file);
}

function startApp(router, mountPath) {
  const app = express();
  app.use(express.json({ limit: "1mb" }));
  app.use(mountPath, router);
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () =>
      resolve({ server, base: `http://127.0.0.1:${server.address().port}` })
    );
  });
}

async function withApp(router, mountPath, fn) {
  const { server, base } = await startApp(router, mountPath);
  try {
    return await fn(base);
  } finally {
    server.close();
  }
}

function call(base, method, p, { body, token } = {}) {
  return fetch(base + p, {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

const WIFE = "971500000001";
const HUSBAND = "971500000002";
const customerToken = (id) => jwt.sign({ id, role: "user", name: "t" }, SECRET);
const adminToken = () => jwt.sign({ id: "admin", role: "admin" }, SECRET);

const DAY = 24 * 60 * 60 * 1000;
const t = (s) => new Date(s);

// The fake database covers exactly the statements the routes under test send.
function makeFakeDb() {
  const products = new Map([
    ["p1", { name: "Oud Bakhoor", price: 120, category: "Bakhoor", image: "a.jpg" }],
    ["p2", { name: "Musk Oil", price: 80, category: "Oils", images: ["m.jpg"] }],
    ["p3", { name: "Hidden item", price: 10, hidden: true }],
  ]);
  const users = new Map([
    [WIFE, { data: { name: "Sara", city: "Dubai", points: 40, email: "s@example.com", password: "HASH" }, created_at: t("2026-01-05T00:00:00Z") }],
    [HUSBAND, { data: { name: "Omar", city: "Dubai", points: 0 }, created_at: t("2026-02-01T00:00:00Z") }],
  ]);
  const orders = [
    { data: { id: "o1", customer: { phone: WIFE }, status: "NEW", createdAt: "2026-11-01T10:00:00.000Z", totals: { grandTotal: 126 }, payment: { method: "cash" },
      items: [{ id: "p1", name: "Oud", qty: 1, price: 120, category: "Bakhoor" }] }, created_at: t("2026-11-01T10:00:00Z") },
    { data: { id: "o2", customer: { phone: WIFE }, status: "CANCELED", createdAt: "2026-11-05T10:00:00.000Z", totals: { grandTotal: 84 },
      items: [{ id: "p2", name: "Musk", qty: 1, price: 80, category: "Oils" }] }, created_at: t("2026-11-05T10:00:00Z") },
    { data: { id: "o3", customer: { phone: WIFE }, status: "DELIVERED", createdAt: "2026-12-01T10:00:00.000Z", totals: { grandTotal: 320 },
      items: [{ id: "p2", name: "Musk", qty: 1, price: 80, category: "Oils" }, { id: "p1", name: "Oud", qty: 2, price: 120, category: "Bakhoor" }] }, created_at: t("2026-12-01T10:00:00Z") },
    // Husband paid from the wife's shared cart: it is in her history, not her purchases.
    { data: { id: "o4", customer: { phone: HUSBAND }, sharedCartOwnerId: WIFE, status: "NEW", createdAt: "2026-12-10T10:00:00.000Z", totals: { grandTotal: 120 },
      items: [{ id: "p1", name: "Oud", qty: 1, price: 120, category: "Bakhoor" }] }, created_at: t("2026-12-10T10:00:00Z") },
  ];
  const likeRows = [
    { product_id: "p1", user_id: WIFE, created_at: t("2026-12-02T09:00:00Z") },
    { product_id: "p3", user_id: WIFE, created_at: t("2026-12-03T09:00:00Z") },
    { product_id: "gone", user_id: WIFE, created_at: t("2026-12-04T09:00:00Z") },
  ];
  const savedRows = [{ user_id: WIFE, product_id: "p2", created_at: t("2026-12-05T09:00:00Z") }];
  const calls = [];

  return {
    calls,
    likeRows,
    savedRows,
    async query(sql, params = []) {
      calls.push(sql);
      const s = sql.replace(/\s+/g, " ").trim();
      // ── hearts ──
      if (s.startsWith("SELECT product_id, COUNT(*)::int AS n FROM product_likes")) {
        const m = new Map();
        for (const r of likeRows) m.set(r.product_id, (m.get(r.product_id) || 0) + 1);
        return { rows: [...m].map(([product_id, n]) => ({ product_id, n })) };
      }
      if (s.startsWith("SELECT product_id FROM product_likes WHERE user_id")) {
        return { rows: likeRows.filter((r) => r.user_id === params[0]).map((r) => ({ product_id: r.product_id })) };
      }
      if (s.startsWith("SELECT COUNT(*)::int AS n FROM product_likes")) {
        return { rows: [{ n: likeRows.filter((r) => r.product_id === params[0]).length }] };
      }
      if (s.startsWith("INSERT INTO product_likes")) {
        const [pid, uid] = params;
        if (!likeRows.some((r) => r.product_id === pid && r.user_id === uid)) {
          likeRows.push({ product_id: pid, user_id: uid, created_at: new Date() });
        }
        return { rows: [] };
      }
      if (s.startsWith("DELETE FROM product_likes")) {
        const [pid, uid] = params;
        for (let i = likeRows.length - 1; i >= 0; i--) {
          if (likeRows[i].product_id === pid && likeRows[i].user_id === uid) likeRows.splice(i, 1);
        }
        return { rows: [] };
      }
      // ── products ──
      if (s.startsWith("SELECT data FROM products WHERE id")) {
        const p = products.get(String(params[0]));
        return { rows: p ? [{ data: p }] : [] };
      }
      if (s.startsWith("SELECT id, data FROM products WHERE id = ANY")) {
        const rows = params[0].filter((id) => products.has(id)).map((id) => ({ id, data: products.get(id) }));
        return { rows };
      }
      // ── saved products ──
      if (s.startsWith("SELECT product_id FROM saved_products WHERE user_id")) {
        const rows = savedRows
          .filter((r) => r.user_id === params[0])
          .sort((a, b) => b.created_at - a.created_at)
          .slice(0, params[1]);
        return { rows: rows.map((r) => ({ product_id: r.product_id })) };
      }
      if (s.startsWith("SELECT COUNT(*)::int AS n FROM saved_products")) {
        return { rows: [{ n: savedRows.filter((r) => r.user_id === params[0]).length }] };
      }
      if (s.startsWith("INSERT INTO saved_products (user_id, product_id) SELECT")) {
        const [uid, ids] = params;
        for (const pid of ids) {
          const p = products.get(pid);
          const taken = savedRows.some((r) => r.user_id === uid && r.product_id === pid);
          if (p && !p.hidden && !taken) savedRows.push({ user_id: uid, product_id: pid, created_at: new Date() });
        }
        return { rows: [] };
      }
      if (s.startsWith("INSERT INTO saved_products (user_id, product_id) VALUES")) {
        const [uid, pid] = params;
        if (!savedRows.some((r) => r.user_id === uid && r.product_id === pid)) {
          savedRows.push({ user_id: uid, product_id: pid, created_at: new Date() });
        }
        return { rows: [] };
      }
      if (s.startsWith("DELETE FROM saved_products")) {
        const [uid, pid] = params;
        for (let i = savedRows.length - 1; i >= 0; i--) {
          if (savedRows[i].user_id === uid && savedRows[i].product_id === pid) savedRows.splice(i, 1);
        }
        return { rows: [] };
      }
      // ── customer record ──
      if (s.startsWith("SELECT data, created_at FROM users WHERE id")) {
        const u = users.get(String(params[0]));
        return { rows: u ? [{ data: u.data, created_at: u.created_at }] : [] };
      }
      if (s.startsWith("SELECT data, created_at FROM orders")) {
        const id = params[0];
        return { rows: orders.filter((r) => r.data.customer?.phone === id || r.data.sharedCartOwnerId === id) };
      }
      if (s.startsWith("SELECT product_id, created_at FROM product_likes")) {
        return { rows: likeRows.filter((r) => r.user_id === params[0]) };
      }
      if (s.startsWith("SELECT product_id, created_at FROM saved_products")) {
        return { rows: savedRows.filter((r) => r.user_id === params[0]) };
      }
      throw new Error("unexpected SQL in fake pool: " + s.slice(0, 120));
    },
  };
}

// ── the customer record (pure function) ──

test("record: totals and habits count only the customer's own live orders", () => {
  const rec = buildCustomerRecord({
    id: WIFE,
    user: { name: "Sara", city: "Dubai", points: 40, email: "s@example.com", password: "HASH" },
    userCreatedAt: t("2026-01-05T00:00:00Z"),
    orders: [
      { data: { id: "a", customer: { phone: WIFE }, status: "NEW", createdAt: "2026-11-01T10:00:00.000Z", totals: { grandTotal: 126 },
        items: [{ id: "p1", qty: 1, category: "Bakhoor" }] }, created_at: null },
      { data: { id: "b", customer: { phone: WIFE }, status: "CANCELED", createdAt: "2026-11-05T10:00:00.000Z", totals: { grandTotal: 84 },
        items: [{ id: "p2", qty: 1, category: "Oils" }] }, created_at: null },
      { data: { id: "c", customer: { phone: WIFE }, status: "DELIVERED", createdAt: "2026-12-01T10:00:00.000Z", totals: { grandTotal: 320 },
        items: [{ id: "p2", qty: 1, category: "Oils" }, { id: "p1", qty: 2, category: "Bakhoor" }] }, created_at: null },
      { data: { id: "d", customer: { phone: HUSBAND }, sharedCartOwnerId: WIFE, status: "NEW", createdAt: "2026-12-10T10:00:00.000Z",
        totals: { grandTotal: 120 }, items: [{ id: "p1", qty: 1, category: "Bakhoor" }] }, created_at: null },
    ],
    likes: [],
    saved: [],
    products: new Map(),
    now: Date.parse("2026-12-11T10:00:00.000Z"),
  });

  assert.equal(rec.summary.ordersCount, 2);
  assert.equal(rec.summary.cancelledCount, 1);
  assert.equal(rec.summary.totalSpent, 446);
  assert.equal(rec.summary.avgOrder, 223);
  assert.equal(rec.summary.daysSinceLastOrder, 10);
  assert.equal(rec.summary.fromSharedCartCount, 1);
  // Bakhoor: 1 + 2 from live orders. Oils: only the delivered order's 1 (the cancelled one is skipped).
  assert.deepEqual(rec.summary.topCategories, [{ category: "Bakhoor", qty: 3 }, { category: "Oils", qty: 1 }]);
  const fromCart = rec.orders.find((o) => o.id === "d");
  assert.equal(fromCart.role, "from_cart");
  assert.equal(rec.orders.find((o) => o.id === "b").status, "CANCELED");
  // The password never leaves the server.
  assert.equal("password" in rec.customer, false);
});

test("record: hearts and saved products show the product, and a deleted product is marked", () => {
  const rec = buildCustomerRecord({
    id: WIFE,
    user: { name: "Sara" },
    userCreatedAt: null,
    orders: [],
    likes: [{ product_id: "p1", created_at: t("2026-12-02T09:00:00Z") }, { product_id: "gone", created_at: t("2026-12-04T09:00:00Z") }],
    saved: [{ product_id: "p2", created_at: t("2026-12-05T09:00:00Z") }],
    products: new Map([
      ["p1", { name: "Oud Bakhoor", price: 120, image: "a.jpg" }],
      ["p2", { name: "Musk Oil", price: 80, images: ["m.jpg"] }],
    ]),
  });
  assert.equal(rec.liked[0].name, "Oud Bakhoor");
  assert.equal(rec.liked[0].price, 120);
  assert.equal(rec.liked[1].deleted, true);
  assert.equal(rec.saved[0].image, "m.jpg");
  assert.equal(rec.summary.likesCount, 2);
  assert.equal(rec.summary.savedCount, 1);
  assert.equal(rec.summary.ordersCount, 0);
  assert.equal(rec.summary.daysSinceLastOrder, null);
});

// ── hearts ──

test("GET /api/likes is public; a signed-in customer also gets her own hearts", async () => {
  const db = makeFakeDb();
  const router = loadRouter("../routes/likes", db);
  await withApp(router, "/api/likes", async (base) => {
    const anon = await (await call(base, "GET", "/api/likes")).json();
    assert.deepEqual(anon.counts, { p1: 1, p3: 1, gone: 1 });
    assert.deepEqual(anon.mine, []);

    const mine = await (await call(base, "GET", "/api/likes", { token: customerToken(WIFE) })).json();
    assert.deepEqual(mine.mine.sort(), ["gone", "p1", "p3"]);
  });
});

test("POST /api/likes/:id: signed-in customers only; one heart per customer; hidden or unknown products refused", async () => {
  const db = makeFakeDb();
  const router = loadRouter("../routes/likes", db);
  await withApp(router, "/api/likes", async (base) => {
    assert.equal((await call(base, "POST", "/api/likes/p2")).status, 401);
    assert.equal((await call(base, "POST", "/api/likes/p2", { token: adminToken() })).status, 403);
    assert.equal((await call(base, "POST", "/api/likes/p3", { token: customerToken(HUSBAND) })).status, 404);
    assert.equal((await call(base, "POST", "/api/likes/nope", { token: customerToken(HUSBAND) })).status, 404);

    const first = await (await call(base, "POST", "/api/likes/p1", { token: customerToken(HUSBAND) })).json();
    assert.deepEqual(first, { liked: true, count: 2 });
    const again = await (await call(base, "POST", "/api/likes/p1", { token: customerToken(HUSBAND) })).json();
    assert.deepEqual(again, { liked: true, count: 2 });
  });
});

test("DELETE /api/likes/:id takes back only the customer's own heart", async () => {
  const db = makeFakeDb();
  const router = loadRouter("../routes/likes", db);
  await withApp(router, "/api/likes", async (base) => {
    const gone = await (await call(base, "DELETE", "/api/likes/p1", { token: customerToken(HUSBAND) })).json();
    assert.deepEqual(gone, { liked: false, count: 1 });
    const still = await (await call(base, "DELETE", "/api/likes/p1", { token: customerToken(HUSBAND) })).json();
    assert.deepEqual(still, { liked: false, count: 1 });
  });
});

// ── saved products ──

test("saved products are private to the signed-in customer", async () => {
  const db = makeFakeDb();
  const router = loadRouter("../routes/saved", db);
  await withApp(router, "/api/saved", async (base) => {
    assert.equal((await call(base, "GET", "/api/saved")).status, 401);
    assert.equal((await call(base, "GET", "/api/saved", { token: adminToken() })).status, 403);
    const mine = await (await call(base, "GET", "/api/saved", { token: customerToken(WIFE) })).json();
    assert.deepEqual(mine.ids, ["p2"]);
  });
});

test("POST and DELETE /api/saved/:id add and remove one product; hidden products are refused", async () => {
  const db = makeFakeDb();
  const router = loadRouter("../routes/saved", db);
  await withApp(router, "/api/saved", async (base) => {
    assert.equal((await call(base, "POST", "/api/saved/p3", { token: customerToken(WIFE) })).status, 404);
    assert.deepEqual(await (await call(base, "POST", "/api/saved/p1", { token: customerToken(WIFE) })).json(), { saved: true });
    const after = await (await call(base, "GET", "/api/saved", { token: customerToken(WIFE) })).json();
    assert.deepEqual(after.ids.sort(), ["p1", "p2"]);
    assert.deepEqual(await (await call(base, "DELETE", "/api/saved/p1", { token: customerToken(WIFE) })).json(), { saved: false });
    const end = await (await call(base, "GET", "/api/saved", { token: customerToken(WIFE) })).json();
    assert.deepEqual(end.ids, ["p2"]);
  });
});

test("PUT /api/saved merges the device list: only visible, existing products are kept", async () => {
  const db = makeFakeDb();
  const router = loadRouter("../routes/saved", db);
  await withApp(router, "/api/saved", async (base) => {
    const res = await call(base, "PUT", "/api/saved", { token: customerToken(HUSBAND), body: { ids: ["p1", "p3", "nope", "p2", "p1"] } });
    const body = await res.json();
    assert.deepEqual(body.ids.sort(), ["p1", "p2"]);
  });
});

// ── the admin's customer record route ──

test("GET /api/users/:id/record is admin only and returns the whole record", async () => {
  const db = makeFakeDb();
  const router = loadRouter("../routes/users", db);
  await withApp(router, "/api/users", async (base) => {
    assert.equal((await call(base, "GET", `/api/users/${WIFE}/record`, { token: customerToken(WIFE) })).status, 403);
    assert.equal((await call(base, "GET", "/api/users/971599999999/record", { token: adminToken() })).status, 404);

    const rec = await (await call(base, "GET", `/api/users/${WIFE}/record`, { token: adminToken() })).json();
    assert.equal(rec.customer.name, "Sara");
    assert.equal("password" in rec.customer, false);
    assert.equal(rec.summary.ordersCount, 2);
    assert.equal(rec.summary.totalSpent, 446);
    assert.equal(rec.summary.fromSharedCartCount, 1);
    assert.equal(rec.summary.likesCount, 3);
    assert.equal(rec.summary.savedCount, 1);
    assert.equal(rec.liked.find((p) => p.id === "gone").deleted, true);
    assert.equal(rec.saved[0].name, "Musk Oil");
  });
});
