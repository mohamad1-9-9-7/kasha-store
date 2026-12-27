// Public response cache: hit/miss, auth bypass, write invalidation. Run: npm test (from backend/)
const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { cacheGET, invalidateOnWrite } = require("../lib/responseCache");

function startApp() {
  const app = express();
  let calls = 0;
  app.use("/api", invalidateOnWrite);
  app.use("/api/items", cacheGET(60 * 1000));
  app.get("/api/items", (req, res) => {
    calls++;
    res.json({ n: calls, auth: !!req.headers.authorization });
  });
  app.post("/api/items", (req, res) => res.json({ ok: true }));
  return new Promise((resolve) => {
    const server = app.listen(0, () => {
      const base = `http://127.0.0.1:${server.address().port}`;
      resolve({ base, server, count: () => calls });
    });
  });
}

async function get(base, path, headers = {}) {
  const r = await fetch(base + path, { headers });
  return { status: r.status, cache: r.headers.get("x-cache"), body: await r.json() };
}

test("anonymous GET is cached and served from cache", async () => {
  const s = await startApp();
  try {
    const a = await get(s.base, "/api/items?x=1");
    const b = await get(s.base, "/api/items?x=1");
    assert.equal(a.cache, "MISS");
    assert.equal(b.cache, "HIT");
    assert.equal(b.body.n, a.body.n);
    assert.equal(s.count(), 1);
  } finally {
    s.server.close();
  }
});

test("requests with Authorization bypass the cache", async () => {
  const s = await startApp();
  try {
    const h = { authorization: "Bearer x" };
    await get(s.base, "/api/items?y=1", h);
    await get(s.base, "/api/items?y=1", h);
    assert.equal(s.count(), 2);
  } finally {
    s.server.close();
  }
});

test("a write under /api clears cached GETs", async () => {
  const s = await startApp();
  try {
    await get(s.base, "/api/items?z=1");
    await fetch(s.base + "/api/items", { method: "POST" });
    const after = await get(s.base, "/api/items?z=1");
    assert.equal(after.cache, "MISS");
    assert.equal(s.count(), 2);
  } finally {
    s.server.close();
  }
});
