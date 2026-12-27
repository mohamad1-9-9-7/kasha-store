// Lightweight error reporter — no external SDKs, no bundle bloat.
// Errors go to our own backend (POST /api/client-errors), which groups them,
// shows them in the admin settings and alerts the admin (Telegram or email).
// Optional: VITE_ERROR_WEBHOOK_URL (Discord/Slack/Make) gets a copy too.
import { API_URL } from "../api";

const WEBHOOK = import.meta.env.VITE_ERROR_WEBHOOK_URL || "";
const BACKEND = `${API_URL}/api/client-errors`;
const sentThisSession = new Set(); // one report per error per page load

let installed = false;

// Drop query string + hash so we don't leak sensitive params (auth tokens,
// password-reset codes, OAuth state, search queries with personal info).
// We keep origin + path because they're useful for triage.
function safeUrl() {
  if (typeof location === "undefined") return "";
  try {
    const u = new URL(location.href);
    const path = u.pathname.length > 200 ? u.pathname.slice(0, 200) + "…" : u.pathname;
    return u.origin + path;
  } catch {
    return "";
  }
}

function buildPayload(error, extra = {}) {
  const err = error instanceof Error ? error : new Error(String(error));
  return {
    message: err.message?.slice(0, 500) || "unknown",
    stack: err.stack?.split("\n").slice(0, 6).join("\n") || "",
    url: safeUrl(),
    ua: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 200) : "",
    ts: new Date().toISOString(),
    ...extra,
  };
}

export function reportError(error, extra = {}) {
  const payload = buildPayload(error, extra);
  // Always log locally so devs can see in console
  console.warn("[reportError]", payload);
  if (import.meta.env.DEV) return; // don't report our own dev-server errors
  const key = payload.message + payload.stack.split("\n")[1];
  if (sentThisSession.has(key)) return;
  sentThisSession.add(key);
  beacon(BACKEND, JSON.stringify(payload));
  if (!WEBHOOK) return;
  try {
    // sendBeacon survives page unload; falls back to fetch
    const body = JSON.stringify({ content: `🐛 ${payload.message}`, payload });
    if (navigator.sendBeacon) {
      navigator.sendBeacon(WEBHOOK, new Blob([body], { type: "application/json" }));
    } else {
      fetch(WEBHOOK, { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
    }
  } catch {/* never let the reporter itself throw */}
}

function beacon(url, body) {
  try {
    // text/plain keeps sendBeacon a "simple" CORS request (no preflight);
    // the backend parses it as JSON.
    if (navigator.sendBeacon && navigator.sendBeacon(url, new Blob([body], { type: "text/plain" }))) return;
    fetch(url, { method: "POST", headers: { "Content-Type": "text/plain" }, body, keepalive: true }).catch(() => {});
  } catch {/* never throw from the reporter */}
}

export function installGlobalErrorHandlers() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("error", (e) => {
    reportError(e.error || e.message, { source: "window.error", filename: e.filename, lineno: e.lineno, colno: e.colno });
  });
  window.addEventListener("unhandledrejection", (e) => {
    reportError(e.reason, { source: "unhandledrejection" });
  });
}
