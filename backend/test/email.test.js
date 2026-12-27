const test = require("node:test");
const assert = require("node:assert");
const { invoiceEmail, statusEmail, otpEmail } = require("../lib/emailTemplates");

const order = {
  id: "KSH-1", createdAt: "2026-12-18T10:00:00Z",
  customer: { name: "<script>x</script>", phone: "0501234567", address: "دبي" },
  items: [{ name: "منتج", qty: 2, price: 10 }],
  totals: { subtotal: 20, shippingFee: 0, vatPercent: 5, vatIncluded: true, vatAmount: 0.95, grandTotal: 20 },
  payment: { method: "bank", status: "BANK_PENDING" },
};

test("invoice escapes customer input", () => {
  const { html } = invoiceEmail(order, { storeName: "S" });
  assert.ok(!html.includes("<script>x</script>"));
  assert.ok(html.includes("&lt;script&gt;"));
});

test("invoice is a tax invoice only with a TRN", () => {
  assert.match(invoiceEmail(order, { storeName: "S" }).subject, /^فاتورة KSH-1/);
  const tax = invoiceEmail(order, { storeName: "S", trn: "100000000000003" });
  assert.match(tax.subject, /^فاتورة ضريبية/);
  assert.ok(tax.html.includes("100000000000003"));
});

test("invoice shows bank details for bank transfer", () => {
  const { html } = invoiceEmail(order, { bankDetails: "IBAN AE07" });
  assert.ok(html.includes("IBAN AE07"));
  const cash = invoiceEmail({ ...order, payment: { method: "cash" } }, { bankDetails: "IBAN AE07" });
  assert.ok(!cash.html.includes("IBAN AE07"));
});

test("invoice totals", () => {
  const { html } = invoiceEmail(order, {});
  assert.ok(html.includes("20.00 د.إ"));
  assert.ok(html.includes("مجاني"));
});

test("status email only for known statuses", () => {
  assert.equal(statusEmail({ ...order, status: "NEW" }, {}), null);
  assert.match(statusEmail({ ...order, status: "SHIPPED" }, {}).subject, /بالطريق/);
});

test("otp email carries the code", () => {
  assert.ok(otpEmail("123456", {}).html.includes("123456"));
});
