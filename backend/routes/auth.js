const router = require("express").Router();
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const { pool } = require("../db");
const { requireAuth, requireAdmin } = require("../middleware/auth");
const { normalizePhone, isValidPhone } = require("../lib/phone");
const { sendMail, loadSettings, isConfigured: isMailConfigured } = require("../lib/mailer");
const { otpEmail } = require("../lib/emailTemplates");
const crypto = require("crypto");
const rateLimit = require("express-rate-limit");
const referrals = require("../lib/referrals");

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

function normalizeEmail(e) {
  return String(e || "").trim().toLowerCase();
}

// Hash OTP before storing so a DB leak doesn't expose live codes. HMAC-SHA256
// with JWT_SECRET as the key — same secret already guards the rest of auth.
function hashOtp(code) {
  return crypto.createHmac("sha256", JWT_SECRET).update(String(code)).digest("hex");
}

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.error("FATAL: JWT_SECRET is not set. Refusing to start auth routes without it.");
  process.exit(1);
}

const ADMIN_PHONE = process.env.ADMIN_PHONE;
const ADMIN_PASSWORD_HASH = process.env.ADMIN_PASSWORD_HASH; // bcrypt hash — required
if (!ADMIN_PHONE || !ADMIN_PASSWORD_HASH) {
  console.error(
    "FATAL: ADMIN_PHONE and ADMIN_PASSWORD_HASH are required. " +
    "Generate a hash with: node -e \"console.log(require('bcryptjs').hashSync('YOUR_PASSWORD', 10))\""
  );
  process.exit(1);
}

const sign = (payload) => jwt.sign(payload, JWT_SECRET, { expiresIn: "7d" });

// Admin password hash lives in settings.main.adminPasswordHash once the admin
// changes it through the UI. The env value is the bootstrap that lets the very
// first login work; after a UI change the DB value wins. This way admins can
// rotate their password without redeploying / editing .env on the server.
async function getAdminHash() {
  try {
    const { rows } = await pool.query("SELECT data FROM settings WHERE id = 'main'");
    const stored = rows[0]?.data?.adminPasswordHash;
    if (stored) return stored;
  } catch (e) {
    console.error("getAdminHash:", e.message);
  }
  return ADMIN_PASSWORD_HASH;
}

async function setAdminHash(newHash) {
  const { rows } = await pool.query("SELECT data FROM settings WHERE id = 'main'");
  const merged = { ...(rows[0]?.data || {}), adminPasswordHash: newHash };
  await pool.query(
    `INSERT INTO settings (id, data) VALUES ('main', $1)
     ON CONFLICT (id) DO UPDATE SET data = $1`,
    [merged]
  );
}

// Constant-time string comparison to mitigate timing attacks
function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Generic message to avoid user enumeration
const INVALID_CREDS = "رقم الهاتف أو كلمة المرور غير صحيحة";

// User register
router.post("/register", async (req, res) => {
  try {
    const { name, phone, password, city = "", address = "", referralCode, email } = req.body || {};
    if (!name || !phone || !password) return res.status(400).json({ error: "البيانات ناقصة" });
    const normPhone = normalizePhone(phone);
    if (!isValidPhone(normPhone)) return res.status(400).json({ error: "رقم الهاتف غير صحيح" });
    if (String(password).length < 8) return res.status(400).json({ error: "كلمة المرور يجب أن تكون 8 خانات على الأقل" });
    if (String(name).length > 100 || String(city).length > 100 || String(address).length > 200) {
      return res.status(400).json({ error: "طول الحقول يتجاوز الحد المسموح" });
    }

    const exists = await pool.query("SELECT id FROM users WHERE id = $1", [normPhone]);
    if (exists.rows.length > 0) return res.status(400).json({ error: "رقم الهاتف مسجل مسبقاً" });

    // Optional email: invoices and password reset go to it. Unique, like on /profile.
    let normEmail;
    if (email) {
      normEmail = normalizeEmail(email);
      if (!EMAIL_RE.test(normEmail) || normEmail.length > 254) return res.status(400).json({ error: "البريد الإلكتروني غير صالح" });
      const { rows: taken } = await pool.query("SELECT id FROM users WHERE data->>'email' = $1 LIMIT 1", [normEmail]);
      if (taken.length) return res.status(409).json({ error: "البريد مستخدم من حساب آخر" });
    }

    const hashed = await bcrypt.hash(password, 10);
    // Invited by a friend? Remember who — the reward is paid on first delivery.
    const referredBy = referralCode ? await referrals.findReferrer(pool, referralCode) : null;
    const userData = {
      ...(referredBy && referredBy !== normPhone ? { referredBy } : {}),
      name: String(name).trim(),
      phone: normPhone,
      city: String(city).trim(),
      address: String(address).trim(),
      ...(normEmail ? { email: normEmail } : {}),
      password: hashed,
      points: 0,
      createdAt: new Date().toISOString(),
    };
    await pool.query("INSERT INTO users (id, data) VALUES ($1, $2)", [normPhone, userData]);

    const user = { name: userData.name, phone: normPhone, email: normEmail, city: userData.city, address: userData.address, points: 0 };
    res.json({ token: sign({ id: normPhone, role: "user", name: userData.name }), user });
  } catch (e) {
    console.error("register:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// Unified login — handles both admin and regular users from a single endpoint.
// We branch on the phone matching ADMIN_PHONE; everything else falls through
// to the DB-backed user lookup. Both branches use the same generic error
// message so an attacker can't tell whether a phone is admin, registered, or
// non-existent.
router.post("/login", async (req, res) => {
  try {
    const { phone, password } = req.body || {};
    if (!phone || !password) return res.status(400).json({ error: "البيانات ناقصة" });
    const normPhone = normalizePhone(phone);

    // Admin path — phone matches the configured admin phone
    if (safeEqual(normPhone, normalizePhone(ADMIN_PHONE))) {
      const adminHash = await getAdminHash();
      const passOk = await bcrypt.compare(String(password), adminHash);
      if (!passOk) return res.status(401).json({ error: INVALID_CREDS });
      const token = sign({ id: "admin", role: "admin" });
      const user = { phone: normPhone, isAdmin: true };
      return res.json({ token, user });
    }

    // Regular user path
    const result = await pool.query("SELECT data FROM users WHERE id = $1", [normPhone]);
    if (!result.rows.length) {
      // Bcrypt-compare against a throwaway hash to keep response time roughly
      // constant whether the phone exists or not (mitigates timing-based user
      // enumeration). We don't care about the result.
      await bcrypt.compare(String(password), ADMIN_PASSWORD_HASH);
      return res.status(401).json({ error: INVALID_CREDS });
    }

    const u = result.rows[0].data;
    const valid = await bcrypt.compare(password, u.password);
    if (!valid) return res.status(401).json({ error: INVALID_CREDS });

    const user = { name: u.name, phone: normPhone, city: u.city, address: u.address, points: u.points || 0 };
    res.json({ token: sign({ id: normPhone, role: "user", name: u.name }), user });
  } catch (e) {
    console.error("login:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// POST /api/auth/confirm-admin { password } — admin only. Checks the admin
// password again before a bulk delete, and returns a 2-minute token for it.
router.post("/confirm-admin", requireAdmin, async (req, res) => {
  try {
    const password = String(req.body?.password || "");
    if (!password) return res.status(400).json({ error: "اكتب كلمة السر" });
    const ok = await bcrypt.compare(password, await getAdminHash());
    if (!ok) return res.status(400).json({ error: "كلمة السر غير صحيحة" });
    const token = jwt.sign({ id: "admin", role: "danger-confirm" }, JWT_SECRET, { expiresIn: "2m" });
    res.json({ token });
  } catch (e) {
    console.error("confirm-admin:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// PUT /api/auth/profile — update name, city, address
router.put("/profile", requireAuth, async (req, res) => {
  try {
    const { name, city, address, email } = req.body || {};
    if (!name) return res.status(400).json({ error: "الاسم مطلوب" });
    if (String(name).length > 100 || String(city || "").length > 100 || String(address || "").length > 200) {
      return res.status(400).json({ error: "طول الحقول يتجاوز الحد المسموح" });
    }
    let normEmail = null;
    if (email != null && email !== "") {
      normEmail = normalizeEmail(email);
      if (!EMAIL_RE.test(normEmail) || normEmail.length > 254) {
        return res.status(400).json({ error: "البريد الإلكتروني غير صالح" });
      }
      // Email must be unique across users — otherwise two accounts could share
      // one OTP inbox.
      const { rows: taken } = await pool.query(
        "SELECT id FROM users WHERE data->>'email' = $1 AND id <> $2 LIMIT 1",
        [normEmail, req.user.id]
      );
      if (taken.length) return res.status(409).json({ error: "البريد مستخدم من حساب آخر" });
    }
    const { rows } = await pool.query("SELECT data FROM users WHERE id = $1", [req.user.id]);
    if (!rows.length) return res.status(404).json({ error: "المستخدم غير موجود" });
    const updated = {
      ...rows[0].data,
      name: String(name).trim(),
      city: String(city || "").trim(),
      address: String(address || "").trim(),
      email: normEmail || undefined,
    };
    await pool.query("UPDATE users SET data = $1 WHERE id = $2", [updated, req.user.id]);
    const user = {
      name: updated.name,
      phone: req.user.id,
      email: normEmail || undefined,
      city: updated.city,
      address: updated.address,
      points: updated.points || 0,
    };
    res.json({ user });
  } catch (e) {
    console.error("profile:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// PUT /api/auth/change-password
// Handles both admins (hash stored in settings.main.adminPasswordHash) and
// regular users (hash stored in users.data.password). Branching on JWT role
// keeps a single client-facing endpoint.
router.put("/change-password", requireAuth, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword) return res.status(400).json({ error: "البيانات ناقصة" });
    if (String(newPassword).length < 8) return res.status(400).json({ error: "كلمة المرور الجديدة يجب أن تكون 8 خانات على الأقل" });

    if (req.user?.role === "admin") {
      const currentHash = await getAdminHash();
      const valid = await bcrypt.compare(String(currentPassword), currentHash);
      if (!valid) return res.status(401).json({ error: "كلمة المرور الحالية خاطئة" });
      // Cost 12 — modern recommendation. Only the admin path uses 12 because
      // user registration/login still uses 10 and we don't want to invalidate
      // existing user hashes here.
      const hashed = await bcrypt.hash(String(newPassword), 12);
      await setAdminHash(hashed);
      return res.json({ ok: true });
    }

    const { rows } = await pool.query("SELECT data FROM users WHERE id = $1", [req.user.id]);
    if (!rows.length) return res.status(404).json({ error: "المستخدم غير موجود" });
    const valid = await bcrypt.compare(currentPassword, rows[0].data.password);
    if (!valid) return res.status(401).json({ error: "كلمة المرور الحالية خاطئة" });
    const hashed = await bcrypt.hash(newPassword, 10);
    const updated = { ...rows[0].data, password: hashed };
    await pool.query("UPDATE users SET data = $1 WHERE id = $2", [updated, req.user.id]);
    res.json({ ok: true });
  } catch (e) {
    console.error("change-password:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// GET /api/auth/me/referral — the customer's invite code + how it's going
router.get("/me/referral", requireAuth, async (req, res) => {
  try {
    if (req.user?.role === "admin") return res.json({ enabled: false });
    const { rows: st } = await pool.query("SELECT data FROM settings WHERE id = 'main'");
    const cfg = referrals.settingsOf(st[0]?.data || {});
    if (!cfg.enabled) return res.json({ enabled: false });
    const code = await referrals.ensureCode(pool, req.user.id);
    const { rows } = await pool.query("SELECT data FROM users WHERE id = $1", [req.user.id]);
    const d = rows[0]?.data || {};
    const { rows: pend } = await pool.query(
      "SELECT COUNT(*)::int AS n FROM users WHERE data->>'referredBy' = $1 AND data->'referralRewarded' IS NULL",
      [req.user.id]
    );
    res.json({
      enabled: true,
      code,
      points: cfg.points,
      joined: Number(d.referralCount) || 0,
      pending: pend[0]?.n || 0,
      pointsEarned: Number(d.referralPointsEarned) || 0,
    });
  } catch (e) {
    console.error("referral:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// ── Personal data: export + account deletion (UAE PDPL, Decree-Law 45/2021) ──

// GET /api/auth/me/export — everything we hold about the signed-in customer
router.get("/me/export", requireAuth, async (req, res) => {
  try {
    if (req.user?.role === "admin") return res.status(400).json({ error: "غير متاح لحساب الأدمن" });
    const id = req.user.id;
    const { rows: u } = await pool.query("SELECT data FROM users WHERE id = $1", [id]);
    if (!u.length) return res.status(404).json({ error: "المستخدم غير موجود" });
    const { password, ...profile } = u[0].data || {};
    const [orders, ratings, alerts] = await Promise.all([
      pool.query("SELECT data FROM orders WHERE data->'customer'->>'phone' = $1 ORDER BY data->>'createdAt' DESC", [id]),
      pool.query("SELECT product_id, data FROM ratings WHERE user_id = $1", [id]),
      pool.query("SELECT product_id, email, phone, created_at, notified_at FROM stock_alerts WHERE user_id = $1 OR phone = $1", [id]),
    ]);
    const strip = (o) => { const { trackToken, payment, ...rest } = o; return { ...rest, payment: payment ? { method: payment.method, status: payment.status } : undefined }; };
    res.set("Content-Disposition", `attachment; filename="my-data-${new Date().toISOString().slice(0, 10)}.json"`);
    res.json({
      exportedAt: new Date().toISOString(),
      profile: { phone: id, ...profile },
      orders: orders.rows.map((r) => strip(r.data)),
      ratings: ratings.rows.map((r) => ({ productId: r.product_id, ...r.data })),
      stockAlerts: alerts.rows,
    });
  } catch (e) {
    console.error("export:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// DELETE /api/auth/me  { password } — removes the account and its personal data.
// Orders stay (UAE tax law: keep invoices 5 years) but lose the email, notes and
// map pin; ratings stay with the name replaced.
const deleteLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 5, standardHeaders: true, legacyHeaders: false });
router.delete("/me", requireAuth, deleteLimiter, async (req, res) => {
  if (req.user?.role === "admin") return res.status(400).json({ error: "ما بينحذف حساب الأدمن" });
  const id = req.user.id;
  const client = await pool.connect();
  try {
    const { rows } = await client.query("SELECT data FROM users WHERE id = $1", [id]);
    if (!rows.length) return res.status(404).json({ error: "المستخدم غير موجود" });
    const ok = rows[0].data?.password && await bcrypt.compare(String(req.body?.password || ""), rows[0].data.password);
    if (!ok) return res.status(400).json({ error: "كلمة المرور خاطئة" }); // not 401: that would log the user out

    await client.query("BEGIN");
    await client.query("DELETE FROM users WHERE id = $1", [id]);
    await client.query("DELETE FROM abandoned_carts WHERE id = $1", [id]);
    await client.query("DELETE FROM stock_alerts WHERE user_id = $1 OR phone = $1", [id]);
    if (rows[0].data?.email) await client.query("DELETE FROM email_otps WHERE email = $1", [rows[0].data.email]);
    await client.query(
      `UPDATE ratings SET data = jsonb_set(data - 'userId', '{name}', '"زبون سابق"'::jsonb) WHERE user_id = $1`,
      [id]
    );
    await client.query(
      `UPDATE orders
          SET data = jsonb_set(data, '{customer}', (data->'customer') - 'email' - 'notes' - 'location') || '{"accountDeleted":true}'::jsonb
        WHERE data->'customer'->>'phone' = $1`,
      [id]
    );
    await client.query("COMMIT");
    res.json({ ok: true });
  } catch (e) {
    try { await client.query("ROLLBACK"); } catch {}
    console.error("delete account:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  } finally {
    client.release();
  }
});

// ── Email OTP login (passwordless, optional path) ──────────────────────────
// Only works for users who've added an email to their profile. First-time
// signup still uses phone+password — this is a convenience for existing users
// who'd rather not remember a password.
router.post("/email/send-otp", async (req, res) => {
  try {
    if (!(await isMailConfigured())) {
      return res.status(503).json({ error: "خدمة البريد غير مفعّلة حالياً" });
    }
    const email = normalizeEmail(req.body?.email);
    if (!EMAIL_RE.test(email) || email.length > 254) {
      return res.status(400).json({ error: "البريد الإلكتروني غير صالح" });
    }

    // Generic response whether or not the email is registered — never confirm
    // which emails exist in the DB. We only actually send if the account exists.
    const { rows } = await pool.query(
      "SELECT id FROM users WHERE data->>'email' = $1 LIMIT 1",
      [email]
    );
    if (rows.length) {
      const code = String(crypto.randomInt(100000, 1000000));
      const codeHash = hashOtp(code);
      const expiresAt = new Date(Date.now() + OTP_TTL_MS);
      await pool.query(
        `INSERT INTO email_otps (email, code_hash, expires_at, attempts, created_at)
           VALUES ($1, $2, $3, 0, NOW())
         ON CONFLICT (email) DO UPDATE SET code_hash = $2, expires_at = $3, attempts = 0, created_at = NOW()`,
        [email, codeHash, expiresAt]
      );
      // Fire-and-forget: don't let a slow SMTP block the response, and don't
      // leak timing info that would reveal whether the email exists.
      loadSettings().then((store) => sendMail({ to: email, ...otpEmail(code, store), text: `رمز الدخول: ${code} (صالح 10 دقائق)` })).catch(e => console.error("OTP mail failed:", e.message));
    }

    res.json({ ok: true, message: "إذا كان البريد مسجّلاً، سيصلك رمز قريباً" });
  } catch (e) {
    console.error("send-otp:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

/**
 * Check a code from email_otps and consume it on success.
 * Returns { email, userId, user } or { status, error }.
 */
async function consumeOtp(rawEmail, rawCode) {
  const email = normalizeEmail(rawEmail);
  const code = String(rawCode || "").trim();
  if (!email || !/^\d{6}$/.test(code)) return { status: 400, error: "البيانات ناقصة" };

  const { rows } = await pool.query("SELECT code_hash, expires_at, attempts FROM email_otps WHERE email = $1", [email]);
  if (!rows.length) return { status: 401, error: "رمز غير صالح" };
  const row = rows[0];
  if (new Date(row.expires_at) < new Date()) {
    await pool.query("DELETE FROM email_otps WHERE email = $1", [email]);
    return { status: 401, error: "انتهت صلاحية الرمز" };
  }
  if (row.attempts >= MAX_OTP_ATTEMPTS) {
    await pool.query("DELETE FROM email_otps WHERE email = $1", [email]);
    return { status: 429, error: "محاولات كثيرة، اطلب رمزاً جديداً" };
  }
  if (hashOtp(code) !== row.code_hash) {
    await pool.query("UPDATE email_otps SET attempts = attempts + 1 WHERE email = $1", [email]);
    return { status: 401, error: "رمز غير صالح" };
  }
  await pool.query("DELETE FROM email_otps WHERE email = $1", [email]);
  const { rows: uRows } = await pool.query("SELECT id, data FROM users WHERE data->>'email' = $1 LIMIT 1", [email]);
  if (!uRows.length) return { status: 404, error: "الحساب غير موجود" };
  return { email, userId: uRows[0].id, user: uRows[0].data };
}

function sessionFor(r) {
  const u = r.user;
  const user = { name: u.name, phone: r.userId, email: r.email, city: u.city, address: u.address, points: u.points || 0 };
  return { token: sign({ id: r.userId, role: "user", name: u.name }), user };
}

router.post("/email/verify-otp", async (req, res) => {
  try {
    const r = await consumeOtp(req.body?.email, req.body?.code);
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(sessionFor(r));
  } catch (e) {
    console.error("verify-otp:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

// Forgot password: the code from /email/send-otp proves the inbox; set a new
// password and log in.
router.post("/email/reset-password", async (req, res) => {
  try {
    const newPassword = String(req.body?.newPassword || "");
    if (newPassword.length < 8) return res.status(400).json({ error: "كلمة المرور يجب أن تكون 8 خانات على الأقل" });
    if (newPassword.length > 200) return res.status(400).json({ error: "كلمة المرور طويلة" });
    const r = await consumeOtp(req.body?.email, req.body?.code);
    if (r.error) return res.status(r.status).json({ error: r.error });
    const hashed = await bcrypt.hash(newPassword, 10);
    await pool.query("UPDATE users SET data = data || $1::jsonb WHERE id = $2", [{ password: hashed }, r.userId]);
    res.json(sessionFor(r));
  } catch (e) {
    console.error("reset-password:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

module.exports = router;
