// Tables in the admin's JSON backup.
// Left out on purpose: email_otps (live login codes) and client_errors (logs).
const BACKUP_TABLES = [
  "products",
  "categories",
  "orders",
  "users",
  "coupons",
  "settings",
  "ratings",
  "abandoned_carts",
  "capital_cycles",
  "stock_alerts",
];

// Settings fields that never go into a backup file. Whoever restores a backup
// has to enter these again by hand.
const REDACTED_SETTINGS = [
  "adminPasswordHash",
  "smtpPass",
  "resendApiKey",
  "waCloudToken",
  "telegramBotToken",
  "adminWebhookUrl",
];

// Returns a copy of a settings row with the secret fields removed.
function redactSettingsRow(row) {
  const data = { ...(row?.data || {}) };
  for (const k of REDACTED_SETTINGS) delete data[k];
  return { ...row, data };
}

module.exports = { BACKUP_TABLES, REDACTED_SETTINGS, redactSettingsRow };
