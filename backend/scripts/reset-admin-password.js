// Reset the admin password stored in the database.
// Use this when the admin password is forgotten. It writes a new bcrypt hash to
// settings.main.adminPasswordHash, which login checks before ADMIN_PASSWORD_HASH.
//
// Usage (from the backend folder):
//   node scripts/reset-admin-password.js "NewPassword123"
//
// Needs DATABASE_URL in ~/.kashkha/backend.env (loaded by ../env.js).
// The password can stay in shell history, so clear it afterward if needed.
require("../env");
const bcrypt = require("bcryptjs");
const { pool } = require("../db");

(async () => {
  const password = process.argv[2];
  if (!password || password.length < 8) {
    console.error("Give a new password of at least 8 characters as the argument.");
    process.exit(1);
  }
  const hash = await bcrypt.hash(password, 12);
  const { rows } = await pool.query("SELECT data FROM settings WHERE id = 'main'");
  const merged = { ...(rows[0]?.data || {}), adminPasswordHash: hash };
  await pool.query(
    `INSERT INTO settings (id, data) VALUES ('main', $1)
     ON CONFLICT (id) DO UPDATE SET data = $1`,
    [merged]
  );
  console.log("Admin password updated. Log in with the new password.");
  await pool.end();
})().catch((e) => {
  console.error("Failed:", e.message);
  process.exit(1);
});
