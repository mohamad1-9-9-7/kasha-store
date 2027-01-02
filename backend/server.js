require("./env");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const compression = require("compression");
const crypto = require("crypto");
const rateLimit = require("express-rate-limit");
const { ipKeyGenerator } = require("express-rate-limit");
const { initDB, pool } = require("./db");
const { cacheGET, invalidateOnWrite } = require("./lib/responseCache");

const app = express();

// Behind a proxy/load balancer (Vercel/Render/Heroku)
app.set("trust proxy", 1);

// ── Request ID — attach a short correlation id to every request so we can grep
// logs to pinpoint a single bad request among the noise.
app.use((req, res, next) => {
  req.id = crypto.randomBytes(4).toString("hex");
  res.setHeader("X-Request-Id", req.id);
  next();
});

// Crash safety. After an uncaughtException the process state is undefined
// (open transactions, leaked file handles, half-mutated globals), so we MUST
// exit and let the orchestrator (Render) restart with a clean slate. We log
// first, then call shutdown() if it's defined yet, otherwise exit directly.
process.on("unhandledRejection", (reason) => {
  console.error("[UNHANDLED_REJECTION]", reason?.stack || reason);
});
process.on("uncaughtException", (err) => {
  console.error("[UNCAUGHT_EXCEPTION]", err?.stack || err);
  // Give logs a tick to flush, then exit non-zero so Render restarts the container.
  setTimeout(() => process.exit(1), 200).unref();
});

// Security headers
app.use(helmet());

// gzip JSON responses — the /products endpoint can be a few hundred KB; gzip
// cuts it to a fraction without any client-side change.
app.use(compression());

// CORS — allow configured frontend URL(s), plus any localhost origin so the
// dev server (5173, 5174, …) and Vite preview don't get blocked when hitting
// the deployed backend. Localhost can never be reached by an external attacker
// so it's safe to whitelist regardless of NODE_ENV.
const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";
const allowedOrigins = FRONTEND_URL.split(",").map((s) => s.trim()).filter(Boolean);
const LOCALHOST_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin) return cb(null, true); // mobile apps / curl
      if (LOCALHOST_RE.test(origin)) return cb(null, true);
      if (allowedOrigins.includes(origin)) return cb(null, true);
      // Reject without throwing — throwing turns into a 500 from Express's
      // default error handler, which is misleading. Returning false makes the
      // browser block the request (correct CORS behavior) without poisoning logs.
      return cb(null, false);
    },
    credentials: true,
  })
);

// Stripe webhook needs the raw body for signature checks — mount before express.json.
// Any write under /api clears the public response cache (see lib/responseCache.js).
app.use("/api", invalidateOnWrite);

const payments = require("./routes/payments");
app.post("/api/payments/webhook", express.raw({ type: "application/json", limit: "1mb" }), payments.webhookHandler);
// Mamo: raw bytes for the signature check, any content type (verified in the sandbox).
app.post("/api/mamo/webhook", express.raw({ type: "*/*", limit: "1mb" }), payments.mamoWebhookHandler);

app.use(express.json({ limit: "5mb" }));

// Rate limiting — tighter on auth endpoints, general limit on everything else.
// Per-IP cap is a safety net against a single abusive source. Per-phone cap on
// /login buckets each target phone separately, so one user (or one attacker
// targeting one account) can't lock out the admin or other users from the
// same NAT'd IP.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "عدد محاولات كبير، حاول لاحقاً" },
});
const loginByPhoneLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  // ipKeyGenerator handles IPv6 subnet grouping per express-rate-limit v7.
  // Without it, IPv6 clients throw ERR_ERL_KEY_GEN_IPV6 at request time.
  keyGenerator: (req, res) => {
    const phone = String(req.body?.phone || "").replace(/\D/g, "").slice(-9) || "none";
    return `${ipKeyGenerator(req, res)}:${phone}`;
  },
  skipSuccessfulRequests: true,
  message: { error: "محاولات فاشلة كثيرة لهذا الحساب، جرّب بعد 15 دقيقة" },
});
// 120/min per IP was too tight: a whole mobile carrier NAT shares one IP and got
// 429 after ~95 page views. 600/min still stops a single script hammering the API.
const generalLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: Number(process.env.GENERAL_RATE_LIMIT_PER_MIN) || 600,
  standardHeaders: true,
  legacyHeaders: false,
});

// Order matters: per-phone limiter runs first on /login so admin can still log
// in when another phone (user or attacker) has exhausted its bucket.
const otpSendLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req, res) =>
    `${ipKeyGenerator(req, res)}:${String(req.body?.email || "").toLowerCase()}`,
  message: { error: "طلبات كثيرة لإرسال الرمز، جرّب بعد ساعة" },
});
const authRoutes = require("./routes/auth");
app.use("/api/auth/login", loginByPhoneLimiter);
app.use("/api/auth/email/send-otp", otpSendLimiter);
app.use("/api/auth", authLimiter, authRoutes);
app.use(generalLimiter);
// Public catalog reads are cached for 30s (anonymous only, cleared on any write).
app.use("/api/products", cacheGET(30 * 1000), require("./routes/products"));
app.use("/api/categories", cacheGET(30 * 1000), require("./routes/categories"));
app.use("/api/orders", require("./routes/orders"));
app.use("/api/coupons", require("./routes/coupons"));
app.use("/api/settings", cacheGET(30 * 1000), require("./routes/settings"));
app.use("/api/users", require("./routes/users"));
app.use("/api/ratings", require("./routes/ratings"));
app.use("/api/abandoned-carts", require("./routes/abandonedCarts"));
app.use("/api/shared-carts", require("./routes/sharedCarts"));
// Hearts: the public counts are cached like the catalog (a write under /api clears the cache).
app.use("/api/likes", cacheGET(30 * 1000), require("./routes/likes"));
app.use("/api/saved", require("./routes/saved"));
app.use("/api/cycles", require("./routes/cycles"));
app.use("/api/backup", require("./routes/backup"));
app.use("/api/delivery", require("./routes/delivery"));
app.use("/api/stock-alerts", require("./routes/stockAlerts"));
app.use("/api/payments", payments.router);
app.use("/api/client-errors", require("./routes/clientErrors"));

app.use("/", require("./routes/seo")); // /sitemap.xml, /robots.txt
app.use("/", require("./routes/seoProduct")); // /seo/product/:id (crawlers), /feed.xml

app.get("/", (req, res) => res.json({ status: "كشخة backend يشتغل ✅" }));

// Health probe — used by Render and uptime monitors.
// Verifies DB connectivity, doesn't expose internals.
async function healthHandler(req, res) {
  try {
    await pool.query("SELECT 1");
    res.json({ ok: true, ts: new Date().toISOString() });
  } catch (e) {
    res.status(503).json({ ok: false });
  }
}
app.get("/healthz", healthHandler);
app.get("/api/health", healthHandler); // same probe, under /api for uptime tools

// Centralized error handler — hides internals from the client, but logs
// enough context (request id, route, method, status, message) to debug.
app.use((err, req, res, next) => {
  const status = err.status || 500;
  console.error(JSON.stringify({
    level: "error",
    rid: req.id,
    method: req.method,
    path: req.originalUrl,
    status,
    message: err?.message || String(err),
    // Stack only in non-production to avoid leaking paths in logs aggregators
    stack: process.env.NODE_ENV === "production" ? undefined : err?.stack,
    ts: new Date().toISOString(),
  }));
  if (res.headersSent) return next(err);
  res.status(status).json({ error: "خطأ في الخادم", rid: req.id });
});

const PORT = process.env.PORT || 3002;
const server = initDB()
  .then(() => {
    // Cancel Mamo card orders that were never paid (30 min), every 5 min.
    setInterval(() => {
      payments.sweepUnpaidMamoOrders().catch((e) => console.error("mamo sweep:", e.message));
    }, 5 * 60 * 1000);
    return app.listen(PORT, () => console.log(`🚀 Server on port ${PORT}`));
  })
  .catch((e) => {
    console.error("DB init failed:", e);
    process.exit(1);
  });

// Graceful shutdown — Render sends SIGTERM ~30s before forcibly killing the
// container. Drain HTTP + DB connections so in-flight requests aren't truncated.
function shutdown(signal) {
  console.log(`[${signal}] shutting down gracefully...`);
  Promise.resolve(server).then((s) => {
    s?.close?.(() => {
      pool.end().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(0), 8000).unref();
  });
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT",  () => shutdown("SIGINT"));
