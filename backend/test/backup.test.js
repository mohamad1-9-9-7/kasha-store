const test = require("node:test");
const assert = require("node:assert");
const { BACKUP_TABLES, REDACTED_SETTINGS, redactSettingsRow } = require("../lib/backup");

test("backup includes the business tables that were missing", () => {
  assert.ok(BACKUP_TABLES.includes("capital_cycles"));
  assert.ok(BACKUP_TABLES.includes("stock_alerts"));
});

test("backup never includes live login codes", () => {
  assert.ok(!BACKUP_TABLES.includes("email_otps"));
});

test("settings row loses every secret and keeps the rest", () => {
  const row = {
    id: "main",
    data: {
      storeName: "كشخة",
      smtpPass: "p",
      resendApiKey: "re_x",
      adminPasswordHash: "$2a$10$hash",
      waCloudToken: "EAA",
      telegramBotToken: "123:abc",
      adminWebhookUrl: "https://hook.example/xyz",
      whatsapp: "971500000000",
    },
  };
  const out = redactSettingsRow(row);
  for (const k of REDACTED_SETTINGS) assert.ok(!(k in out.data), `${k} must be removed`);
  assert.strictEqual(out.data.storeName, "كشخة");
  assert.strictEqual(out.data.whatsapp, "971500000000");
  assert.strictEqual(out.id, "main");
  // Input is not mutated
  assert.strictEqual(row.data.smtpPass, "p");
});

test("redaction tolerates a missing row", () => {
  assert.deepStrictEqual(redactSettingsRow(null), { data: {} });
});
