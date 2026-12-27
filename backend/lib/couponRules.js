// Checks on admin coupon input. The storefront trusts the server's discount
// math, so a 150% coupon would make an order total zero or negative.
// Returns an Arabic error message, or null when the coupon is valid.
function couponProblem(c) {
  const isPercent = c.type === "percent" || c.type === "percentage";
  const value = Number(c.value);
  if (!Number.isFinite(value) || value <= 0) return "قيمة الكوبون لازم تكون أكبر من صفر";
  if (isPercent && value > 100) return "نسبة الخصم لازم تكون بين 1 و 100";
  if (c.maxUses !== undefined && c.maxUses !== null && c.maxUses !== "") {
    const m = Number(c.maxUses);
    if (!Number.isInteger(m) || m < 0) return "عدد الاستخدامات لازم يكون رقم صحيح (0 = غير محدود)";
  }
  return null;
}

module.exports = { couponProblem };
