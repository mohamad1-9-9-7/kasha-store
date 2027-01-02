// Mamo card flow end to end, against an in-memory fake database and a stubbed Mamo API.
// Covers: paid, duplicate delivery, amount mismatch, not captured, paid after auto-cancel,
// unknown order, and the unpaid-order sweeper. Nothing touches the live database or Mamo.
// Run: npm test (from backend/)
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const crypto = require("node:crypto");

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-only-secret-not-real";

// ── in-memory fake database ──────────────────────────────────────────
const db = { orders: new Map(), products: new Map(), txLog: [] };
const fakeQuery = async (sql, params = []) => {
  const s = sql.replace(/\s+/g, " ").trim();
  if (/^(BEGIN|COMMIT|ROLLBACK)$/.test(s)) { db.txLog.push(s); return { rows: [] }; }
  if (s.startsWith("SELECT id, data FROM orders WHERE id = $1")) {
    const d = db.orders.get(params[0]);
    return { rows: d ? [{ id: params[0], data: structuredClone(d) }] : [] };
  }
  if (s.startsWith("SELECT id, data FROM orders WHERE data->>'id' = $1")) {
    const d = [...db.orders.values()].find((o) => o.id === params[0]);
    return { rows: d ? [{ id: d.id, data: structuredClone(d) }] : [] };
  }
  if (s.startsWith("UPDATE orders SET data = $1 WHERE id = $2")) {
    db.orders.set(params[1], structuredClone(params[0]));
    return { rows: [] };
  }
  if (s.startsWith("SELECT data FROM products WHERE id = $1")) {
    const d = db.products.get(params[0]);
    return { rows: d ? [{ data: structuredClone(d) }] : [] };
  }
  if (s.startsWith("UPDATE products SET data = $1 WHERE id = $2")) {
    db.products.set(params[1], structuredClone(params[0]));
    return { rows: [] };
  }
  if (s.startsWith("SELECT id FROM orders WHERE data->'payment'->>'provider' = 'mamo'")) {
    const cutoff = params[0];
    const rows = [...db.orders.values()]
      .filter((o) => o.payment?.provider === "mamo" && o.payment?.status === "CARD_PENDING" && o.createdAt < cutoff)
      .map((o) => ({ id: o.id }));
    return { rows };
  }
  throw new Error("unexpected SQL in test: " + s);
};
const fakePool = { query: fakeQuery, connect: async () => ({ query: fakeQuery, release() {} }) };

// Inject the fake DB and a no-op notifier before the routes load them.
const dbFile = require.resolve(path.join(__dirname, "../db"));
require.cache[dbFile] = { id: dbFile, filename: dbFile, loaded: true, exports: { pool: fakePool } };
const notifyFile = require.resolve(path.join(__dirname, "../lib/orderNotify"));
const notified = [];
require.cache[notifyFile] = {
  id: notifyFile, filename: notifyFile, loaded: true,
  exports: { sendOrderNotifications: (o) => notified.push(o.id) },
};
const payments = require("../routes/payments");
const { mamoWebhookHandler, sweepUnpaidMamoOrders } = payments;
const mamo = require("../lib/mamo");

// ── helpers ──────────────────────────────────────────────────────────
const AUTH = "Bearer flow-test-auth";
const SIGNING = "flow-test-signing-secret";

async function withEnv(vars, fn) {
  const saved = {};
  for (const k of Object.keys(vars)) {
    saved[k] = process.env[k];
    if (vars[k] === undefined) delete process.env[k];
    else process.env[k] = vars[k];
  }
  try { return await fn(); } finally {
    for (const k of Object.keys(saved)) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
}

// Mamo's API: GET /payments/{id} returns whatever the test put here.
let mamoPayments = new Map();
const realFetch = globalThis.fetch;
globalThis.fetch = async (url) => {
  const m = /\/payments\/([^/?]+)$/.exec(url);
  const p = m && mamoPayments.get(decodeURIComponent(m[1]));
  if (!p) return new Response(JSON.stringify({ message: "not found" }), { status: 404 });
  return new Response(JSON.stringify(p), { status: 200, headers: { "Content-Type": "application/json" } });
};
test.after(() => { globalThis.fetch = realFetch; });

function signed(obj) {
  const body = Buffer.from(JSON.stringify(obj));
  const sig = crypto.createHmac("sha256", SIGNING).update(body).digest("hex");
  return { body, headers: { authorization: AUTH, "mamo-signature": sig } };
}
function fakeRes() { return { code: null, sendStatus(c) { this.code = c; return this; } }; }
async function deliver(obj) {
  const { body, headers } = signed(obj);
  const res = fakeRes();
  await mamoWebhookHandler({ body, get: (h) => headers[h.toLowerCase()] }, res);
  return res.code;
}

const minutesAgo = (m) => new Date(Date.now() - m * 60 * 1000).toISOString();

function order(over = {}) {
  return {
    id: "ORD-1",
    status: "NEW",
    createdAt: minutesAgo(1),
    items: [{ id: "p1", qty: 2 }],
    totals: { grandTotal: 119.9 },
    customer: { phone: "0500000000" },
    isGuest: true,
    payment: { method: "card", provider: "mamo", status: "CARD_PENDING", token: "tok", mamoLinkId: "MB-LINK-1", mamoUrl: "https://pay.mamopay.com/x" },
    ...over,
  };
}
const captured = (over = {}) => ({
  id: "PAY-1", status: "captured", payment_link_id: "MB-LINK-1", external_id: "ORD-1",
  amount: 119.9, amount_currency: "AED", ...over,
});
const EVENT = (id = "PAY-1", type = "payment.succeeded") => ({ event_type: type, id });

function reset() {
  db.orders.clear(); db.products.clear(); db.txLog.length = 0;
  mamoPayments = new Map(); notified.length = 0;
}

const ENV = { MAMO_API_KEY: "k", MAMO_BASE_URL: undefined, MAMO_WEBHOOK_AUTH_HEADER: AUTH, MAMO_WEBHOOK_SIGNING_SECRET: SIGNING };

// Call a GET/POST route handler from the payments router without a real HTTP server.
function routeHandler(method, routePath) {
  const layer = payments.router.stack.find((l) => l.route && l.route.path === routePath && l.route.methods[method]);
  if (!layer) throw new Error(`no ${method} ${routePath} route`);
  return layer.route.stack[0].handle;
}
function jsonRes() {
  return { code: 200, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
}

test("payment.failed then retry: order stays unpaid and checkout reuses the same link", async () => {
  reset();
  db.orders.set("ORD-1", order());
  await withEnv(ENV, async () => {
    assert.equal(await deliver(EVENT("PAY-1", "payment.failed")), 200);
    const res = jsonRes();
    await routeHandler("post", "/checkout")({ body: { orderId: "ORD-1", token: "tok" }, headers: {}, get: () => "" }, res);
    assert.equal(res.code, 200, "retry must not be refused");
    assert.equal(res.body.url, "https://pay.mamopay.com/x");
  });
  const o = db.orders.get("ORD-1");
  assert.equal(o.payment.status, "CARD_PENDING");
  assert.equal(o.status, "NEW");
  assert.deepEqual(notified, []);
});

test("success URL opened directly: status endpoint never marks the order paid", async () => {
  reset();
  db.orders.set("ORD-1", order());
  mamoPayments.set("PAY-1", captured());
  await withEnv(ENV, async () => {
    const res = jsonRes();
    await routeHandler("get", "/status/:orderId")({ params: { orderId: "ORD-1" }, query: { t: "tok" } }, res);
    assert.equal(res.body.paymentStatus, "CARD_PENDING");
  });
  assert.equal(db.orders.get("ORD-1").payment.status, "CARD_PENDING");
  assert.deepEqual(notified, []);
});

test("paid: a captured payment that matches marks the order PAID once and notifies", async () => {
  reset();
  db.orders.set("ORD-1", order());
  mamoPayments.set("PAY-1", captured());
  await withEnv(ENV, async () => {
    assert.equal(await deliver(EVENT()), 200);
  });
  const o = db.orders.get("ORD-1");
  assert.equal(o.payment.status, "PAID");
  assert.equal(o.payment.paymentRef, "PAY-1");
  assert.equal(o.payment.amountPaid, 119.9);
  assert.deepEqual(notified, ["ORD-1"]);
});

test("duplicate delivery: same payment again changes nothing and notifies once", async () => {
  reset();
  db.orders.set("ORD-1", order());
  mamoPayments.set("PAY-1", captured());
  await withEnv(ENV, async () => {
    assert.equal(await deliver(EVENT()), 200);
    assert.equal(await deliver(EVENT()), 200);
  });
  assert.equal(db.orders.get("ORD-1").payment.status, "PAID");
  assert.deepEqual(notified, ["ORD-1"]);
});

test("amount mismatch: never fulfilled, flagged for review", async () => {
  reset();
  db.orders.set("ORD-1", order());
  mamoPayments.set("PAY-1", captured({ amount: 10 }));
  await withEnv(ENV, async () => {
    assert.equal(await deliver(EVENT()), 200);
  });
  assert.equal(db.orders.get("ORD-1").payment.status, "REVIEW_MISMATCH");
  assert.deepEqual(notified, []);
});

test("wrong payment link: never fulfilled, flagged for review", async () => {
  reset();
  db.orders.set("ORD-1", order());
  mamoPayments.set("PAY-1", captured({ payment_link_id: "MB-LINK-OTHER" }));
  await withEnv(ENV, async () => {
    assert.equal(await deliver(EVENT()), 200);
  });
  assert.equal(db.orders.get("ORD-1").payment.status, "REVIEW_MISMATCH");
  assert.deepEqual(notified, []);
});

test("not captured yet (authorized): order untouched", async () => {
  reset();
  db.orders.set("ORD-1", order());
  mamoPayments.set("PAY-1", captured({ status: "authorized" }));
  await withEnv(ENV, async () => {
    assert.equal(await deliver(EVENT()), 200);
  });
  assert.equal(db.orders.get("ORD-1").payment.status, "CARD_PENDING");
  assert.deepEqual(notified, []);
});

test("paid after auto-cancel: stays canceled, flagged PAID_AFTER_CANCEL, owner decides", async () => {
  reset();
  db.orders.set("ORD-1", order({ status: "CANCELED", payment: { ...order().payment, status: "CARD_EXPIRED" } }));
  mamoPayments.set("PAY-1", captured());
  await withEnv(ENV, async () => {
    assert.equal(await deliver(EVENT()), 200);
  });
  const o = db.orders.get("ORD-1");
  assert.equal(o.status, "CANCELED");
  assert.equal(o.payment.status, "PAID_AFTER_CANCEL");
});

test("unknown order id: acknowledged, nothing written", async () => {
  reset();
  mamoPayments.set("PAY-9", captured({ external_id: "ORD-404" }));
  await withEnv(ENV, async () => {
    assert.equal(await deliver(EVENT("PAY-9")), 200);
  });
  assert.equal(db.orders.size, 0);
  assert.deepEqual(notified, []);
});

test("payment.failed: acknowledged, order not canceled (customer may retry)", async () => {
  reset();
  db.orders.set("ORD-1", order());
  await withEnv(ENV, async () => {
    assert.equal(await deliver(EVENT("PAY-1", "payment.failed")), 200);
  });
  assert.equal(db.orders.get("ORD-1").payment.status, "CARD_PENDING");
});

test("sweeper: cancels unpaid Mamo orders older than 30 min and restores stock", async () => {
  reset();
  db.products.set("p1", { id: "p1", stock: 5 });
  db.orders.set("ORD-OLD", order({ id: "ORD-OLD", createdAt: minutesAgo(45) }));
  db.orders.set("ORD-NEW", order({ id: "ORD-NEW", createdAt: minutesAgo(5) }));
  db.orders.set("ORD-OTHER", order({ id: "ORD-OTHER", createdAt: minutesAgo(45), payment: { method: "card", provider: "other", status: "CARD_PENDING", token: "t" } }));
  const n = await sweepUnpaidMamoOrders();
  assert.equal(n, 1);
  const old = db.orders.get("ORD-OLD");
  assert.equal(old.status, "CANCELED");
  assert.equal(old.payment.status, "CARD_EXPIRED");
  assert.equal(db.products.get("p1").stock, 7, "2 units back on the shelf");
  assert.equal(db.orders.get("ORD-NEW").status, "NEW", "recent order untouched");
  assert.equal(db.orders.get("ORD-OTHER").status, "NEW", "only Mamo orders are swept");
});

test("sweeper: a paid order is never canceled", async () => {
  reset();
  db.orders.set("ORD-PAID", order({ id: "ORD-PAID", createdAt: minutesAgo(45), payment: { ...order().payment, status: "PAID" } }));
  assert.equal(await sweepUnpaidMamoOrders(), 0);
  assert.equal(db.orders.get("ORD-PAID").status, "NEW");
});
