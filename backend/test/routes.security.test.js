// Route-level checks for the security fixes. The real routers run over HTTP,
// but the database and the mailer are in-memory fakes, so nothing touches the
// live database or sends real email.
const test = require("node:test");
const assert = require("node:assert");
const path = require("node:path");
const express = require("express");
const jwt = require("jsonwebtoken");

// Must be set before middleware/auth loads. Test-only value.
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-only-secret-not-real";
const SECRET = process.env.JWT_SECRET;

function makeFakePool(seed = {}) {
  const tables = { abandoned_carts: new Map(), ratings: [], settings: [], ...seed };
  const calls = [];
  return {
    tables,
    calls,
    async query(sql, params = []) {
      calls.push({ sql, params });
      const s = sql.replace(/\s+/g, " ").trim();
      if (s.startsWith("SELECT data FROM abandoned_carts WHERE id")) {
        const row = tables.abandoned_carts.get(params[0]);
        return { rows: row ? [{ data: row }] : [] };
      }
      if (s === "SELECT data FROM abandoned_carts ORDER BY updated_at DESC") {
        return { rows: [...tables.abandoned_carts.values()].map((data) => ({ data })) };
      }
      if (s === "SELECT id, data FROM abandoned_carts ORDER BY updated_at DESC") {
        return { rows: [...tables.abandoned_carts.entries()].map(([id, data]) => ({ id, data })) };
      }
      if (s.startsWith("INSERT INTO abandoned_carts")) {
        tables.abandoned_carts.set(params[0], params[1]);
        return { rows: [] };
      }
      if (s.startsWith("UPDATE abandoned_carts SET data")) {
        tables.abandoned_carts.set(params[1], params[0]);
        return { rows: [] };
      }
      if (s.startsWith("SELECT user_id, data FROM ratings")) {
        return {
          rows: tables.ratings
            .filter((r) => r.product_id === params[0])
            .map((r) => ({ user_id: r.user_id, data: r.data })),
        };
      }
      if (s === "SELECT * FROM settings") return { rows: tables.settings };
      return { rows: [] };
    },
  };
}

// Load a router with the fake pool (and optionally a fake mailer) in place of the real modules.
function loadRouter(relPath, fakePool, mailer) {
  const dbFile = require.resolve(path.join(__dirname, "../db"));
  require.cache[dbFile] = { id: dbFile, filename: dbFile, loaded: true, exports: { pool: fakePool } };
  if (mailer) {
    const mailFile = require.resolve(path.join(__dirname, "../lib/mailer"));
    require.cache[mailFile] = { id: mailFile, filename: mailFile, loaded: true, exports: mailer };
  }
  const file = require.resolve(path.join(__dirname, relPath));
  delete require.cache[file];
  return require(file);
}

function fakeMailer(sent) {
  return {
    isConfigured: async () => true,
    sendMail: async (msg) => {
      sent.push(msg);
      return { ok: true };
    },
  };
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

const userToken = (phone) => jwt.sign({ id: phone, role: "user", name: "t" }, SECRET);
const adminToken = () => jwt.sign({ id: "admin", role: "admin" }, SECRET);

const CART_ITEMS = [{ id: "p1", name: "Item", price: 10, qty: 1 }];
function cartBody(extra = {}) {
  return {
    customer: { name: "Typed", phone: "+971 50 000 0001", email: "a@example.com", city: "dubai", address: "street 1" },
    items: CART_ITEMS,
    subtotal: 10,
    ...extra,
  };
}

test("abandoned cart: guests cannot save a cart", async () => {
  const pool = makeFakePool();
  const router = loadRouter("../routes/abandonedCarts", pool, fakeMailer([]));
  const { server, base } = await startApp(router, "/api/abandoned-carts");
  try {
    const r = await call(base, "POST", "/api/abandoned-carts", { body: cartBody() });
    assert.equal(r.status, 401);
    assert.equal(pool.tables.abandoned_carts.size, 0);
    assert.ok(!pool.calls.some((c) => c.sql.startsWith("INSERT")));
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test("abandoned cart: a shopper's cart is keyed by their account phone, not the typed one", async () => {
  const pool = makeFakePool();
  const router = loadRouter("../routes/abandonedCarts", pool, fakeMailer([]));
  const { server, base } = await startApp(router, "/api/abandoned-carts");
  try {
    // The token id is 971…, the form typed +971…, and a body id for someone else is ignored.
    const r = await call(base, "POST", "/api/abandoned-carts", {
      body: cartBody({ id: "971500000002" }),
      token: userToken("971500000001"),
    });
    assert.equal(r.status, 200);
    assert.ok(!pool.tables.abandoned_carts.has("0500000002"));
    const row = pool.tables.abandoned_carts.get("0500000001");
    assert.ok(row, "row is keyed by the canonical account phone");
    assert.equal(row.registered, true);
    assert.equal(row.customer.phone, "0500000001");
    assert.ok(!("ownerHash" in row));
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test("abandoned cart: one shopper cannot overwrite another shopper's cart", async () => {
  const bRow = { id: "0500000002", registered: true, customer: { name: "B" }, items: CART_ITEMS, subtotal: 10 };
  const pool = makeFakePool({ abandoned_carts: new Map([["0500000002", bRow]]) });
  const router = loadRouter("../routes/abandonedCarts", pool, fakeMailer([]));
  const { server, base } = await startApp(router, "/api/abandoned-carts");
  try {
    const r = await call(base, "POST", "/api/abandoned-carts", {
      body: cartBody({ id: "971500000002", customer: { name: "Attacker", phone: "0500000002", email: "x@example.com" } }),
      token: userToken("971500000001"),
    });
    assert.equal(r.status, 200);
    assert.equal(pool.tables.abandoned_carts.get("0500000002").customer.name, "B");
    assert.equal(pool.tables.abandoned_carts.get("0500000001").customer.name, "Attacker");
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test("abandoned cart: admin list never shows an owner-token hash from older rows", async () => {
  const old = { id: "0500000003", ownerHash: "deadbeef", customer: { name: "Old" }, items: CART_ITEMS, subtotal: 10 };
  const pool = makeFakePool({ abandoned_carts: new Map([["0500000003", old]]) });
  const router = loadRouter("../routes/abandonedCarts", pool, fakeMailer([]));
  const { server, base } = await startApp(router, "/api/abandoned-carts");
  try {
    const denied = await call(base, "GET", "/api/abandoned-carts");
    assert.equal(denied.status, 401);
    const r = await call(base, "GET", "/api/abandoned-carts", { token: adminToken() });
    const text = await r.text();
    assert.equal(r.status, 200);
    assert.ok(!text.includes("deadbeef") && !text.includes("ownerHash"));
    assert.equal(JSON.parse(text)[0].customer.name, "Old");
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test("abandoned cart: reminders go only to registered shoppers, once per address", async () => {
  const sent = [];
  const now = new Date().toISOString();
  const pool = makeFakePool({
    abandoned_carts: new Map([
      ["0500000011", { registered: true, customer: { name: "A", email: "shopper@example.com" }, items: CART_ITEMS, subtotal: 10, updatedAt: now }],
      ["0500000012", { registered: true, customer: { name: "B", email: "SHOPPER@example.com" }, items: CART_ITEMS, subtotal: 10, updatedAt: now }],
      ["0500000013", { customer: { name: "Guest", email: "guest@example.com" }, items: CART_ITEMS, subtotal: 10, updatedAt: now }],
    ]),
  });
  const router = loadRouter("../routes/abandonedCarts", pool, fakeMailer(sent));
  const { server, base } = await startApp(router, "/api/abandoned-carts");
  try {
    const denied = await call(base, "POST", "/api/abandoned-carts/admin/remind-all", { body: {} });
    assert.equal(denied.status, 401);
    const r = await call(base, "POST", "/api/abandoned-carts/admin/remind-all", { body: {}, token: adminToken() });
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { sent: 1, skipped: 2, failed: 0, errors: [] });
    assert.deepEqual(sent.map((m) => m.to), ["shopper@example.com"]);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test("abandoned cart: a single reminder refuses a guest cart", async () => {
  const sent = [];
  const pool = makeFakePool({
    abandoned_carts: new Map([["0500000013", { customer: { name: "Guest", email: "guest@example.com" }, items: CART_ITEMS, subtotal: 10 }]]),
  });
  const router = loadRouter("../routes/abandonedCarts", pool, fakeMailer(sent));
  const { server, base } = await startApp(router, "/api/abandoned-carts");
  try {
    const r = await call(base, "POST", "/api/abandoned-carts/admin/0500000013/remind", { body: {}, token: adminToken() });
    assert.equal(r.status, 400);
    assert.equal(sent.length, 0);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test("ratings: public list never returns the reviewer's account id", async () => {
  const pool = makeFakePool({
    ratings: [
      { product_id: "p1", user_id: "971500000001", data: { userId: "971500000001", name: "A", stars: 5, approved: true } },
      { product_id: "p1", user_id: "971500000002", data: { userId: "971500000002", name: "B", stars: 4, approved: true } },
      { product_id: "p1", user_id: "971500000003", data: { userId: "971500000003", name: "C", stars: 3, approved: false } },
    ],
  });
  const router = loadRouter("../routes/ratings", pool);
  const { server, base } = await startApp(router, "/api/ratings");
  try {
    let r = await call(base, "GET", "/api/ratings/p1");
    let text = await r.text();
    let list = JSON.parse(text);
    assert.equal(list.length, 2, "only approved reviews");
    assert.ok(!text.includes("971500000001") && !text.includes("userId"), "no account ids in the response");
    assert.deepEqual(list.map((x) => x.mine), [false, false]);

    r = await call(base, "GET", "/api/ratings/p1", { token: userToken("971500000002") });
    list = await r.json();
    assert.deepEqual(list.map((x) => [x.name, x.mine]), [["A", false], ["B", true]]);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test("backup: settings secrets are not in the downloaded file", async () => {
  const pool = makeFakePool({
    settings: [{
      id: "main",
      data: {
        storeName: "كشخة",
        smtpPass: "SECRET-SMTP-PASS",
        resendApiKey: "re_SECRET_KEY",
        adminPasswordHash: "$2a$10$SECRETHASH",
        telegramBotToken: "123:SECRET-BOT",
      },
    }],
  });
  const router = loadRouter("../routes/backup", pool);
  const { server, base } = await startApp(router, "/api/backup");
  try {
    const denied = await call(base, "GET", "/api/backup");
    assert.equal(denied.status, 401);

    const r = await call(base, "GET", "/api/backup", { token: adminToken() });
    assert.equal(r.status, 200);
    const text = await r.text();
    for (const secret of ["SECRET-SMTP-PASS", "re_SECRET_KEY", "SECRETHASH", "SECRET-BOT"]) {
      assert.ok(!text.includes(secret), `${secret} must not be in the backup`);
    }
    const out = JSON.parse(text);
    assert.equal(out.data.settings[0].data.storeName, "كشخة");
    assert.ok("capital_cycles" in out.data && "stock_alerts" in out.data);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test("coupons: a 150% coupon is refused and nothing is written", async () => {
  const pool = makeFakePool();
  const router = loadRouter("../routes/coupons", pool);
  const { server, base } = await startApp(router, "/api/coupons");
  try {
    const bad = await call(base, "POST", "/api/coupons", {
      body: { code: "BIG", type: "percent", value: 150 },
      token: adminToken(),
    });
    assert.equal(bad.status, 400);
    assert.ok(!pool.calls.some((c) => c.sql.startsWith("INSERT")), "no write for a refused coupon");

    const ok = await call(base, "POST", "/api/coupons", {
      body: { code: "OK10", type: "percent", value: 10, maxUses: 0 },
      token: adminToken(),
    });
    assert.equal(ok.status, 200);
    assert.ok(pool.calls.some((c) => c.sql.startsWith("INSERT")));
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
