export const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3002";

export function getToken() {
  return localStorage.getItem("token");
}

export function setToken(token) {
  if (token) localStorage.setItem("token", token);
  else localStorage.removeItem("token");
}

// True only for a signed-in customer. The customer-only routes (saved list, hearts)
// answer 403 to an admin, and apiFetch then signs the admin out, so the storefront
// must not call them with an admin token.
export function isCustomerSignedIn() {
  const token = getToken();
  if (!token) return false;
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(payload)).role === "user";
  } catch {
    return false;
  }
}

export async function apiFetch(path, { body, ...options } = {}) {
  const token = getToken();
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  // 401 = توكن منتهي/خاطئ، 403 = مفيش صلاحية
  if (res.status === 401 || res.status === 403) {
    const isAdminAction = localStorage.getItem("isAdmin") === "true";
    // امسح الجلسة التالفة
    setToken(null);
    localStorage.removeItem("user");
    if (isAdminAction) {
      localStorage.removeItem("isAdmin");
      if (!location.pathname.includes("/user-login")) {
        // وجّه الأدمن لتسجيل الدخول الموحّد
        alert(res.status === 401 ? "⏰ انتهت جلسة الأدمن — سجّل دخول من جديد" : "🔒 هالحساب مو أدمن — سجّل دخول بحساب الأدمن");
        location.href = "/user-login";
      }
    }
    const err = await res.json().catch(() => ({ error: res.status === 401 ? "جلسة منتهية" : "ممنوع" }));
    throw new Error(err.error || "غير مصرح");
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "خطأ في الخادم" }));
    throw new Error(err.error || "خطأ غير معروف");
  }
  return res.json();
}

// Every order, newest first. GET /api/orders without paging returns only the
// latest 200, which made the admin totals wrong past 200 orders. This pages
// through the whole list (200 per request) and drops duplicates that a new
// order can cause while paging.
export async function fetchAllOrders() {
  const limit = 200;
  const first = await apiFetch(`/api/orders?page=1&limit=${limit}`);
  const pages = Math.ceil((Number(first.total) || 0) / limit);
  let items = first.items || [];
  if (pages > 1) {
    const rest = await Promise.all(
      Array.from({ length: pages - 1 }, (_, i) => apiFetch(`/api/orders?page=${i + 2}&limit=${limit}`))
    );
    for (const r of rest) items = items.concat(r.items || []);
  }
  const seen = new Set();
  const unique = [];
  for (const o of items) {
    if (!seen.has(o.id)) { seen.add(o.id); unique.push(o); }
  }
  return unique;
}
