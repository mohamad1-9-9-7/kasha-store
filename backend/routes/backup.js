const router = require("express").Router();
const { pool } = require("../db");
const { requireAdmin } = require("../middleware/auth");
const { BACKUP_TABLES, REDACTED_SETTINGS, redactSettingsRow } = require("../lib/backup");

// GET /api/backup — admin downloads a full JSON backup of the store DB.
// Secrets (SMTP password, API keys, bot tokens, admin password hash) are left
// out. Restoring a backup means entering them again in the settings page.
router.get("/", requireAdmin, async (req, res) => {
  try {
    const out = {
      meta: {
        createdAt: new Date().toISOString(),
        version: 2,
        store: "kashkha",
        secretsRemoved: REDACTED_SETTINGS,
      },
      data: {},
    };

    for (const t of BACKUP_TABLES) {
      if (t === "ratings") {
        const { rows } = await pool.query("SELECT product_id, user_id, data, created_at FROM ratings");
        out.data.ratings = rows;
      } else if (t === "settings") {
        const { rows } = await pool.query("SELECT * FROM settings");
        out.data.settings = rows.map(redactSettingsRow);
      } else {
        const { rows } = await pool.query(`SELECT * FROM ${t}`);
        out.data[t] = rows;
      }
    }

    // Remove password hashes from users for safety in the exported file
    if (Array.isArray(out.data.users)) {
      out.data.users = out.data.users.map((u) => {
        const data = u.data || {};
        const { password, ...safe } = data;
        return { ...u, data: { ...safe, password: "***REDACTED***" } };
      });
    }

    // Redact the admin password hash from the settings row. Backups land on
    // local disks, email, and cloud storage — exporting a recoverable hash
    // alongside the admin phone gives an attacker who steals the file an
    // offline cracking target tied to a known account.
    if (Array.isArray(out.data.settings)) {
      out.data.settings = out.data.settings.map((s) => {
        const data = s.data || {};
        if (data.adminPasswordHash) {
          return { ...s, data: { ...data, adminPasswordHash: "***REDACTED***" } };
        }
        return s;
      });
    }

    const filename = `kashkha-backup-${new Date().toISOString().slice(0, 10)}.json`;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(JSON.stringify(out, null, 2));
  } catch (e) {
    console.error("GET /backup:", e);
    res.status(500).json({ error: "خطأ في إنشاء النسخة: " + e.message });
  }
});

// GET /api/backup/stats — quick counts for the admin UI
router.get("/stats", requireAdmin, async (req, res) => {
  try {
    const tables = ["products", "categories", "orders", "users", "coupons", "ratings", "abandoned_carts"];
    const stats = {};
    for (const t of tables) {
      const { rows } = await pool.query(`SELECT COUNT(*)::int AS n FROM ${t}`);
      stats[t] = rows[0]?.n || 0;
    }
    res.json(stats);
  } catch (e) {
    console.error("GET /backup/stats:", e);
    res.status(500).json({ error: "خطأ في الخادم" });
  }
});

module.exports = router;
