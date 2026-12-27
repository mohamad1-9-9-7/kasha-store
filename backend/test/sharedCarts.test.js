// Shared carts: link format, storage, the public view, order locking and the owner's
// view of orders. The routers run over HTTP with an in-memory fake database, so nothing
// touches the live database.
const test = require("node:test");
const assert = require("node:assert");
const path = require("node:path");
const crypto = require("node:crypto");
const express = require("express");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-only-secret-not-real";
const SECRET = process.env.JWT_SECRET;

const lib = require("../lib/sharedCart");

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

const OWNER = "971500000001";
const userToken = (id) => jwt.sign({ id, role: "user", name: "t" }, SECRET);
const adminToken = () => jwt.sign({ id: "admin", role: "admin" }, SECRET);

// Fake database for the shared_carts, products and orders statements used here.
function makeFakePool({ products = [], orders = [] } = {}) {
  const shared = new Map(); // hash of link -> data
  const productRows = new Map(products.map((p) => [String(p.id), p]));
  const calls = [];
  const pool = {
    shared,
    calls,
    async query(sql, params = []) {
      calls.push({ sql, params });
      const s = sql.replace(/\s+/g, " ").trim();
      if (s.startsWith("SELECT COUNT(*)::int AS c FROM shared_carts")) {
        const [owner, now] = params;
        const c = [...shared.values()].filter((d) => d.ownerId === owner && !d.orderId && d.expiresAt > now).length;
        return { rows: [{ c }] };
      }
      if (s.startsWith("DELETE FROM shared_carts")) return { rows: [] };
      if (s.startsWith("INSERT INTO shared_carts")) {
        shared.set(params[0], params[1]);
        return { rows: [] };
      }
      if (s.startsWith("SELECT data FROM shared_carts WHERE id")) {
        const d = shared.get(params[0]);
        return { rows: d ? [{ data: d }] : [] };
      }
      if (s.startsWith("SELECT id, data FROM products WHERE id = ANY")) {
        const ids = params[0].map(String).filter((id) => productRows.has(id));
        return { rows: ids.map((id) => ({ id, data: productRows.get(id) })) };
      }
      if (s.startsWith("SELECT data FROM orders")) return { rows: orders.map((data) => ({ data })) };
      return { rows: [] };
    },
    // Transaction client used by lockOpenShare: only the locked SELECT matters here.
    client() {
      return {
        async query(sql, params = []) {
          calls.push({ sql, params });
          if (sql.includes("FOR UPDATE")) {
            const d = shared.get(params[0]);
            return { rows: d ? [{ id: params[0], data: d }] : [] };
          }
          return { rows: [] };
        },
      };
    },
  };
  return pool;
}

const FUTURE = () => new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString();
const PAST = () => new Date(Date.now() - 3600 * 1000).toISOString();

// ───────────────────────── lib ─────────────────────────

test("link tokens are 32 URL-safe characters and only their hash is stored", () => {
  const t = lib.newShareToken();
  assert.match(t, /^[A-Za-z0-9_-]{32}$/);
  assert.equal(lib.isShareToken(t), true);
  assert.equal(lib.isShareToken("short"), false);
  assert.equal(lib.isShareToken(undefined), false);
  assert.equal(lib.hashShareToken(t), crypto.createHash("sha256").update(t).digest("hex"));
  assert.notEqual(lib.newShareToken(), t);
});

test("cleanShareItems keeps only identifiers, clamps quantity and never keeps prices", () => {
  assert.equal(lib.cleanShareItems([]), null);
  assert.equal(lib.cleanShareItems("nope"), null);
  assert.equal(lib.cleanShareItems(Array.from({ length: 51 }, (_, i) => ({ id: `p${i}` }))), null);
  assert.equal(lib.cleanShareItems([{ qty: 2 }]), null, "a line without an id is dropped");

  const out = lib.cleanShareItems([
    {
      id: " p1 ", name: "Lamp", qty: 0, price: 1,
      variantSummary: [{ group: "Color", value: "Red" }, { group: "", value: "x" }],
    },
    { id: "p2", qty: 5000 },
    { id: "p3", qty: "3.7" },
  ]);
  assert.deepStrictEqual(out, [
    { id: "p1", name: "Lamp", qty: 1, variantSummary: [{ group: "Color", value: "Red" }] },
    { id: "p2", name: "", qty: 999, variantSummary: [] },
    { id: "p3", name: "", qty: 3, variantSummary: [] },
  ]);
  for (const line of out) assert.equal("price" in line, false);
});

test("shareStatus: open until used or expired", () => {
  assert.equal(lib.shareStatus({ expiresAt: FUTURE() }), "open");
  assert.equal(lib.shareStatus({ expiresAt: FUTURE(), orderId: "ORD-1" }), "ordered");
  assert.equal(lib.shareStatus({ expiresAt: PAST() }), "expired");
  assert.equal(lib.shareStatus({}), "expired");
});

test("lockOpenShare returns the row only for an open link, and never queries a malformed token", async () => {
  const pool = makeFakePool();
  const token = lib.newShareToken();
  const id = lib.hashShareToken(token);
  pool.shared.set(id, { ownerId: OWNER, items: [], expiresAt: FUTURE(), orderId: null });
  const client = pool.client();

  const row = await lib.lockOpenShare(client, token);
  assert.equal(row.id, id);
  assert.ok(pool.calls.some((c) => c.sql.includes("FOR UPDATE")), "the row is locked");

  assert.equal(await lib.lockOpenShare(client, lib.newShareToken()), null, "unknown link");

  pool.shared.set(id, { ownerId: OWNER, items: [], expiresAt: FUTURE(), orderId: "ORD-9" });
  assert.equal(await lib.lockOpenShare(client, token), null, "already used");

  pool.shared.set(id, { ownerId: OWNER, items: [], expiresAt: PAST(), orderId: null });
  assert.equal(await lib.lockOpenShare(client, token), null, "expired");

  const before = pool.calls.length;
  assert.equal(await lib.lockOpenShare(client, "not a token!"), null);
  assert.equal(pool.calls.length, before, "malformed token does not reach the database");
});

test("ownerView hides the payer's details from the owner only", () => {
  const order = {
    id: "ORD-1",
    sharedCartOwnerId: OWNER,
    customer: {
      name: "Sara", phone: "0500000002", email: "s@example.com", address: "Street 1",
      city: "dubai", cityLabel: "دبي", location: { lat: 25.1, lng: 55.2 }, notes: "gate",
    },
    payment: { method: "bank", transferRef: "REF-123" },
    trackToken: "secret-track",
    items: [{ id: "p1", qty: 1 }],
    totals: { grandTotal: 100 },
  };

  const forOwner = lib.ownerView(order, OWNER);
  assert.deepStrictEqual(forOwner.customer, { name: "Sara", city: "dubai", cityLabel: "دبي" });
  assert.deepStrictEqual(forOwner.payment, { method: "bank" });
  assert.equal("trackToken" in forOwner, false);
  assert.deepStrictEqual(forOwner.items, order.items);
  assert.deepStrictEqual(forOwner.totals, order.totals);
  assert.equal(forOwner.sharedCartOwnerId, OWNER);

  assert.equal(lib.ownerView(order, "0500000002"), order, "the payer sees everything");
  assert.equal(lib.ownerView(order, "0599999999"), order, "other shoppers see the order as stored");
  assert.equal(lib.ownerView(order, null), order, "admin view");

  const selfPaid = { ...order, customer: { ...order.customer, phone: OWNER } };
  assert.equal(lib.ownerView(selfPaid, OWNER), selfPaid, "the owner who paid herself sees everything");

  const plain = { id: "ORD-2", customer: { phone: OWNER }, items: [] };
  assert.equal(lib.ownerView(plain, OWNER), plain, "orders without a link are untouched");
});

// ───────────────────────── routes ─────────────────────────

test("POST /api/shared-carts: login required, shoppers only, valid cart needed", async () => {
  const pool = makeFakePool();
  const router = loadRouter("../routes/sharedCarts", pool);
  const { server, base } = await startApp(router, "/api/shared-carts");
  try {
    const items = [{ id: "p1", name: "Lamp", qty: 1, variantSummary: [] }];
    assert.equal((await call(base, "POST", "/api/shared-carts", { body: { items } })).status, 401);
    assert.equal((await call(base, "POST", "/api/shared-carts", { body: { items }, token: adminToken() })).status, 403);
    assert.equal((await call(base, "POST", "/api/shared-carts", { body: { items: [] }, token: userToken(OWNER) })).status, 400);
    assert.equal(pool.shared.size, 0, "nothing stored on refusals");
  } finally {
    server.close();
  }
});

test("POST /api/shared-carts stores a hash of the link, not the link", async () => {
  const pool = makeFakePool();
  const router = loadRouter("../routes/sharedCarts", pool);
  const { server, base } = await startApp(router, "/api/shared-carts");
  try {
    const res = await call(base, "POST", "/api/shared-carts", {
      body: { items: [{ id: "p1", name: "Lamp", qty: 2, price: 1, variantSummary: [{ group: "Color", value: "Red" }] }] },
      token: userToken(OWNER),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.match(body.token, /^[A-Za-z0-9_-]{32}$/);
    assert.equal(pool.shared.has(body.token), false, "the raw link is not a key");
    const row = pool.shared.get(lib.hashShareToken(body.token));
    assert.ok(row, "stored under its hash");
    assert.equal(row.ownerId, OWNER);
    assert.equal(row.orderId, null);
    assert.deepStrictEqual(row.items, [{ id: "p1", name: "Lamp", qty: 2, variantSummary: [{ group: "Color", value: "Red" }] }]);
    assert.equal(JSON.stringify([...pool.shared.values()]).includes(body.token), false);
    const days = (Date.parse(row.expiresAt) - Date.now()) / (24 * 3600 * 1000);
    assert.ok(days > 6.9 && days < 7.1, "lasts 7 days");
  } finally {
    server.close();
  }
});

test("POST /api/shared-carts allows at most 20 open links per shopper", async () => {
  const pool = makeFakePool();
  for (let i = 0; i < 20; i++) pool.shared.set(`h${i}`, { ownerId: OWNER, items: [], expiresAt: FUTURE(), orderId: null });
  const router = loadRouter("../routes/sharedCarts", pool);
  const { server, base } = await startApp(router, "/api/shared-carts");
  try {
    const res = await call(base, "POST", "/api/shared-carts", {
      body: { items: [{ id: "p1", qty: 1 }] },
      token: userToken(OWNER),
    });
    assert.equal(res.status, 429);
  } finally {
    server.close();
  }
});

test("GET /api/shared-carts/:token: unknown or malformed links are 404", async () => {
  const pool = makeFakePool();
  const router = loadRouter("../routes/sharedCarts", pool);
  const { server, base } = await startApp(router, "/api/shared-carts");
  try {
    assert.equal((await call(base, "GET", `/api/shared-carts/${lib.newShareToken()}`)).status, 404);
    assert.equal((await call(base, "GET", "/api/shared-carts/abc")).status, 404);
  } finally {
    server.close();
  }
});

test("GET open link: current prices, unavailable lines flagged, owner not shown", async () => {
  const products = [
    { id: "p1", name: "Lamp", nameEn: "Lamp EN", price: 40, stock: 5, image: "https://img.example/lamp.jpg", category: "lighting", weight: 1.5 },
    { id: "p2", name: "Chair", price: 100, stock: 0 },
    { id: "p3", name: "Vase", price: 25, hidden: true },
  ];
  const pool = makeFakePool({ products });
  const token = lib.newShareToken();
  pool.shared.set(lib.hashShareToken(token), {
    ownerId: OWNER,
    items: [
      { id: "p1", name: "Old lamp name", qty: 2, variantSummary: [] },
      { id: "p2", name: "Chair", qty: 1, variantSummary: [] },
      { id: "p3", name: "Vase", qty: 1, variantSummary: [] },
    ],
    expiresAt: FUTURE(),
    orderId: null,
  });
  const router = loadRouter("../routes/sharedCarts", pool);
  const { server, base } = await startApp(router, "/api/shared-carts");
  try {
    const res = await call(base, "GET", `/api/shared-carts/${token}`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, "open");
    assert.equal(body.subtotal, 80, "only the available line counts: 40 x 2");
    const [lamp, chair, vase] = body.items;
    assert.equal(lamp.name, "Lamp", "name comes from the product today");
    assert.equal(lamp.price, 40);
    assert.equal(lamp.available, true);
    assert.equal(lamp.image, "https://img.example/lamp.jpg");
    assert.equal(lamp.weight, 1.5);
    assert.equal(chair.available, false, "out of stock");
    assert.equal(vase.available, false, "hidden product");
    assert.equal(JSON.stringify(body).includes(OWNER), false, "owner is never shown");
  } finally {
    server.close();
  }
});

test("GET used or expired link returns its status only", async () => {
  const pool = makeFakePool();
  const usedToken = lib.newShareToken();
  const oldToken = lib.newShareToken();
  pool.shared.set(lib.hashShareToken(usedToken), { ownerId: OWNER, items: [{ id: "p1", qty: 1, variantSummary: [] }], expiresAt: FUTURE(), orderId: "ORD-5" });
  pool.shared.set(lib.hashShareToken(oldToken), { ownerId: OWNER, items: [{ id: "p1", qty: 1, variantSummary: [] }], expiresAt: PAST(), orderId: null });
  const router = loadRouter("../routes/sharedCarts", pool);
  const { server, base } = await startApp(router, "/api/shared-carts");
  try {
    const used = await (await call(base, "GET", `/api/shared-carts/${usedToken}`)).json();
    assert.equal(used.status, "ordered");
    assert.equal("items" in used, false);
    const old = await (await call(base, "GET", `/api/shared-carts/${oldToken}`)).json();
    assert.equal(old.status, "expired");
    assert.equal("items" in old, false);
  } finally {
    server.close();
  }
});

test("GET open link: a chosen option's extra price is part of the line price", async () => {
  const products = [
    { id: "p9", name: "Abaya", price: 200, stock: 10,
      variants: [{ name: "Size", options: [{ label: "S", priceAdj: 0 }, { label: "XL", priceAdj: 30 }] }] },
  ];
  const pool = makeFakePool({ products });
  const token = lib.newShareToken();
  pool.shared.set(lib.hashShareToken(token), {
    ownerId: OWNER,
    items: [{ id: "p9", name: "Abaya", qty: 2, variantSummary: [{ group: "Size", value: "XL" }] }],
    expiresAt: FUTURE(),
    orderId: null,
  });
  const router = loadRouter("../routes/sharedCarts", pool);
  const { server, base } = await startApp(router, "/api/shared-carts");
  try {
    const body = await (await call(base, "GET", `/api/shared-carts/${token}`)).json();
    assert.equal(body.items[0].price, 230, "200 + 30 for the XL option");
    assert.equal(body.subtotal, 460, "230 x 2");
  } finally {
    server.close();
  }
});

test("GET /api/orders: the owner sees a paid-from-her-link order without the payer's details", async () => {
  const PAYER = "0500000002";
  const orders = [
    // Her own order.
    { id: "ORD-A", customer: { name: "Mine", phone: OWNER, address: "Home 1" }, trackToken: "t-a", items: [], totals: {} },
    // Paid by someone else from her link.
    {
      id: "ORD-B", sharedCartOwnerId: OWNER, trackToken: "t-b", items: [], totals: { grandTotal: 90 },
      customer: { name: "Husband", phone: PAYER, email: "h@example.com", address: "Work 9", city: "dubai", location: { lat: 1, lng: 2 } },
      payment: { method: "bank", transferRef: "X1" },
    },
  ];
  const pool = makeFakePool({ orders });
  const router = loadRouter("../routes/orders", pool);
  const { server, base } = await startApp(router, "/api/orders");
  try {
    const res = await call(base, "GET", "/api/orders", { token: userToken(OWNER) });
    assert.equal(res.status, 200);
    const list = await res.json();
    const byId = Object.fromEntries(list.map((o) => [o.id, o]));

    assert.equal(byId["ORD-A"].customer.address, "Home 1", "own order unchanged");
    assert.equal(byId["ORD-A"].trackToken, "t-a");

    assert.equal(byId["ORD-B"].customer.phone, undefined);
    assert.equal(byId["ORD-B"].customer.address, undefined);
    assert.equal(byId["ORD-B"].customer.email, undefined);
    assert.equal(byId["ORD-B"].customer.name, "Husband");
    assert.equal(byId["ORD-B"].trackToken, undefined);
    assert.equal(byId["ORD-B"].payment.transferRef, undefined);
    assert.equal(byId["ORD-B"].totals.grandTotal, 90);

    const sql = pool.calls.find((c) => c.sql.includes("FROM orders")).sql;
    assert.match(sql, /sharedCartOwnerId/);
  } finally {
    server.close();
  }
});
