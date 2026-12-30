import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useLang } from "../context/LanguageContext";
import { T } from "../i18n";
import { useSettings } from "../hooks/useSettings";
import { apiFetch, setToken } from "../api";
import { IUser, IGift, IBag, IPhone, ILock, IMail, IPin, IEye, IEyeOff } from "../components/ui/icons";

const EMIRATES_AR = ["دبي", "أبو ظبي", "الشارقة", "عجمان", "رأس الخيمة", "الفجيرة", "أم القيوين"];
const EMIRATES_EN = ["Dubai", "Abu Dhabi", "Sharjah", "Ajman", "Ras Al Khaimah", "Fujairah", "Umm Al Quwain"];

/**
 * صفحة Login/Register موحّدة مع تحويلة بصرية ناعمة بين النمطين.
 * الاستخدام:
 *   <AuthPage mode="login" />    ← تبدأ بـ Login
 *   <AuthPage mode="register" /> ← تبدأ بـ Register
 */
export default function AuthPage({ mode: initialMode = "login" }) {
  const { lang, toggle } = useLang();
  const t = (k) => T[lang][k] ?? T.ar[k] ?? k;
  const isRtl = lang === "ar";
  const navigate = useNavigate();
  const { settings } = useSettings();
  const location = useLocation();
  const storeName = isRtl ? settings.storeName || t("store_name") : settings.storeNameEn || t("store_name");
  const emailReady = settings.emailReady === true;
  const waNumber = String(settings.whatsapp || "").replace(/\D/g, "");

  // Where to go after signing in: the page that sent the visitor here
  // (route guards pass it as state.from), else ?next=, else home.
  const [nextPath] = useState(() => {
    const raw = location.state?.from || new URLSearchParams(location.search).get("next") || "";
    return raw.startsWith("/") && !raw.startsWith("//") && !/^\/(user-login|register)/.test(raw) ? raw : "/home";
  });

  const [mode, setMode] = useState(initialMode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Invite link (/register?ref=CODE): keep the code even if the URL changes.
  const [refCode] = useState(() => {
    try {
      const fromUrl = new URLSearchParams(window.location.search).get("ref");
      if (fromUrl && /^[A-Za-z0-9]{4,12}$/.test(fromUrl)) { localStorage.setItem("refCode", fromUrl.toUpperCase()); return fromUrl.toUpperCase(); }
      return localStorage.getItem("refCode") || "";
    } catch { return ""; }
  });

  // /user-login and /register render this same component, so React keeps its
  // state when a link moves between them. Follow the route's mode.
  useEffect(() => { setMode(initialMode); }, [initialMode]);

  // sync with url
  useEffect(() => {
    const path = mode === "login" ? "/user-login" : "/register";
    if (window.location.pathname !== path) {
      window.history.replaceState(null, "", path);
    }
  }, [mode]);

  // ── حقول تسجيل الدخول
  const [loginMethod, setLoginMethod] = useState("phone"); // "phone" | "email" | "reset"
  const [loginPhone, setLoginPhone] = useState("");
  const [loginPass, setLoginPass] = useState("");

  // ── OTP state للدخول بالإيميل
  const [otpEmail, setOtpEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpStep, setOtpStep] = useState(1); // 1 = enter email, 2 = enter code
  const [otpMessage, setOtpMessage] = useState("");
  const [newPass, setNewPass] = useState("");
  const [resendIn, setResendIn] = useState(0);
  useEffect(() => {
    if (resendIn <= 0) return;
    const id = setTimeout(() => setResendIn((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [resendIn]);
  const switchMethod = (m) => { setLoginMethod(m); setError(""); setOtpMessage(""); setOtpStep(1); setOtpCode(""); setNewPass(""); };

  // ── حقول التسجيل
  const EMIRATES = isRtl ? EMIRATES_AR : EMIRATES_EN;
  const [rForm, setRForm] = useState({ name: "", phone: "", email: "", city: EMIRATES[0], address: "", password: "", confirmPassword: "" });
  const [showPw, setShowPw] = useState(false);
  const setR = (k) => (e) => setRForm((f) => ({ ...f, [k]: e.target.value }));

  const handleLogin = async (e) => {
    e?.preventDefault?.();
    setError("");
    if (!loginPhone.trim() || !loginPass) return setError(t("err_fill_all"));
    setLoading(true);
    const loginRequest = () => apiFetch("/api/auth/login", {
      method: "POST", body: { phone: loginPhone.trim(), password: loginPass },
    });
    try {
      // انقطاع الاتصال (السيرفر يعيد التشغيل مثلاً) = TypeError من المتصفح، نعيد المحاولة مرة وحدة.
      // الدخول ما يغيّر شي بالسيرفر، فإعادة الإرسال آمنة.
      let data;
      try { data = await loginRequest(); }
      catch (err) {
        if (!(err instanceof TypeError)) throw err;
        await new Promise((r) => setTimeout(r, 1200));
        data = await loginRequest();
      }
      const { token, user } = data;
      setToken(token);
      localStorage.setItem("user", JSON.stringify(user));
      if (user?.isAdmin === true) {
        localStorage.setItem("isAdmin", "true");
        navigate(nextPath !== "/home" ? nextPath : "/admin-dashboard", { replace: true });
      } else {
        localStorage.removeItem("isAdmin");
        navigate(nextPath, { replace: true });
      }
    } catch (err) {
      setError(err instanceof TypeError
        ? (lang === "ar" ? "تعذّر الاتصال بالسيرفر، جرّب مرة ثانية" : "Couldn't reach the server, please try again")
        : err.message);
    }
    finally { setLoading(false); }
  };

  const handleSendOtp = async (e) => {
    e?.preventDefault?.();
    setError(""); setOtpMessage("");
    const email = otpEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setError(lang === "ar" ? "البريد غير صحيح" : "Invalid email");
    setLoading(true);
    try {
      await apiFetch("/api/auth/email/send-otp", { method: "POST", body: { email } });
      setOtpStep(2);
      setResendIn(60);
      setOtpMessage(lang === "ar" ? "إذا الإيميل مسجّل عنا، وصلك رمز. شوف الوارد أو الـ Spam." : "If this email is registered, a code is on its way. Check inbox or spam.");
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  const handleVerifyOtp = async (e) => {
    e?.preventDefault?.();
    setError("");
    const code = otpCode.trim();
    if (!/^\d{6}$/.test(code)) return setError(lang === "ar" ? "الرمز يجب أن يكون 6 أرقام" : "Code must be 6 digits");
    const resetting = loginMethod === "reset";
    if (resetting && newPass.length < 8) return setError(t("err_pass_short"));
    setLoading(true);
    try {
      const { token, user } = await apiFetch(resetting ? "/api/auth/email/reset-password" : "/api/auth/email/verify-otp", {
        method: "POST", body: { email: otpEmail.trim().toLowerCase(), code, ...(resetting ? { newPassword: newPass } : {}) },
      });
      setToken(token);
      localStorage.setItem("user", JSON.stringify(user));
      // Same admin rule as the password login above: an admin keeps the admin flag and lands on the dashboard.
      if (user?.isAdmin === true) {
        localStorage.setItem("isAdmin", "true");
        navigate(nextPath !== "/home" ? nextPath : "/admin-dashboard", { replace: true });
      } else {
        localStorage.removeItem("isAdmin");
        navigate(nextPath, { replace: true });
      }
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  const handleRegister = async (e) => {
    e?.preventDefault?.();
    setError("");
    const phone = rForm.phone.replace(/\s/g, "");
    if (!phone || !rForm.name.trim() || !rForm.address.trim()) return setError(t("err_fill_all"));
    if (!/^05\d{8}$/.test(phone)) return setError(t("err_phone_format"));
    if (rForm.password.length < 8) return setError(t("err_pass_short"));
    if (rForm.password !== rForm.confirmPassword) return setError(t("err_pass_mismatch"));
    const email = rForm.email.trim().toLowerCase();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setError(isRtl ? "الإيميل غير صحيح" : "Invalid email");
    setLoading(true);
    try {
      const { token, user } = await apiFetch("/api/auth/register", {
        method: "POST",
        body: { name: rForm.name.trim(), phone, ...(email ? { email } : {}), city: rForm.city, address: rForm.address.trim(), password: rForm.password, ...(refCode ? { referralCode: refCode } : {}) },
      });
      localStorage.removeItem("refCode");
      setToken(token);
      localStorage.setItem("user", JSON.stringify(user));
      localStorage.removeItem("isAdmin");
      navigate(nextPath, { replace: true });
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  const isLogin = mode === "login";

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg)", fontFamily: "var(--font-body)", direction: isRtl ? "rtl" : "ltr", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, position: "relative", overflow: "hidden" }}>
      <style>{AUTH_CSS}</style>

      {/* خلفية نابضة */}
      <div className="auth-glow auth-glow-1" />
      <div className="auth-glow auth-glow-2" />
      <div className="auth-glow auth-glow-3" />

      {/* زر اللغة */}
      <button onClick={toggle}
        style={{
          position: "fixed", top: 16, [isRtl ? "left" : "right"]: 16, zIndex: 500,
          background: "transparent", border: "1px solid var(--line)",
          borderRadius: 999, padding: "7px 14px", fontWeight: 500, fontSize: 12, cursor: "pointer",
          color: "var(--text-2)", fontFamily: "var(--font-body)",
        }}>
        {t("lang_toggle")}
      </button>

      <div className={`auth-card ${isLogin ? "is-login" : "is-register"}`}>

        {/* نموذج تسجيل الدخول */}
        <div className="auth-pane auth-login-pane">
          <div className="auth-pane-inner">
            <Link to="/home" style={{ display: "inline-flex", alignItems: "center", gap: 8, marginBottom: 18, textDecoration: "none" }}>
              <span className="auth-logo">{storeName}</span>
            </Link>

            <h2 style={{ fontSize: 32, fontWeight: 700, color: "var(--text)", margin: "0 0 6px", fontFamily: "var(--font-display)" }}>{t("login_title")}</h2>
            <p style={{ color: "var(--text-3)", fontSize: 13, margin: "0 0 18px" }}>{t("login_desc")}</p>

            {/* اختيار طريقة الدخول — "رمز على الإيميل" بس إذا الإيميل مضبوط */}
            {emailReady && loginMethod !== "reset" && <div style={{ display: "flex", gap: 0, marginBottom: 20, background: "var(--surface-2)", border: "none", borderRadius: "var(--radius)", padding: 3 }}>
              <button type="button"
                onClick={() => switchMethod("phone")}
                style={{ flex: 1, padding: "8px 12px", borderRadius: "var(--radius)", border: "none", background: loginMethod === "phone" ? "var(--surface)" : "transparent", color: loginMethod === "phone" ? "var(--text)" : "var(--text-3)", boxShadow: loginMethod === "phone" ? "var(--shadow)" : "none", fontWeight: 500, fontSize: 13, cursor: "pointer", fontFamily: "var(--font-body)", transition: "all .15s" }}>
                {lang === "ar" ? "هاتف" : "Phone"}
              </button>
              <button type="button"
                onClick={() => switchMethod("email")}
                style={{ flex: 1, padding: "8px 12px", borderRadius: "var(--radius)", border: "none", background: loginMethod === "email" ? "var(--surface)" : "transparent", color: loginMethod === "email" ? "var(--text)" : "var(--text-3)", boxShadow: loginMethod === "email" ? "var(--shadow)" : "none", fontWeight: 500, fontSize: 13, cursor: "pointer", fontFamily: "var(--font-body)", transition: "all .15s" }}>
                {lang === "ar" ? "رمز على الإيميل" : "Email code"}
              </button>
            </div>}
            {loginMethod === "reset" && (
              <div className="auth-reset-head">
                <b>{isRtl ? "نسيت كلمة السر؟" : "Forgot password?"}</b>
                <span>{isRtl ? "اكتب إيميل حسابك، منبعتلك رمز، وبتختار كلمة سر جديدة." : "Enter your account email. We'll send a code so you can set a new password."}</span>
              </div>
            )}

            {loginMethod === "phone" && (
              <form onSubmit={handleLogin}>
                <div className="auth-input">
                  <span className="auth-input-icon"><IPhone size={18} /></span>
                  <input type="tel" inputMode="numeric" placeholder={t("phone_label")}
                    value={loginPhone} onChange={e => setLoginPhone(e.target.value)}
                    style={{ direction: "ltr", textAlign: isRtl ? "right" : "left" }} />
                </div>
                <div className="auth-input">
                  <span className="auth-input-icon"><ILock size={18} /></span>
                  <input type={showPw ? "text" : "password"} placeholder={t("pass_label")}
                    value={loginPass} onChange={e => setLoginPass(e.target.value)} />
                  <button type="button" onClick={() => setShowPw(v => !v)} className="auth-input-eye">
                    {showPw ? <IEyeOff size={18} /> : <IEye size={18} />}
                  </button>
                </div>
                <div className="auth-forgot">
                  {emailReady ? (
                    <button type="button" onClick={() => switchMethod("reset")}>{isRtl ? "نسيت كلمة السر؟" : "Forgot password?"}</button>
                  ) : waNumber ? (
                    <a href={`https://wa.me/${waNumber}?text=${encodeURIComponent(isRtl ? "نسيت كلمة سر حسابي" : "I forgot my account password")}`} target="_blank" rel="noreferrer">{isRtl ? "نسيت كلمة السر؟ راسلنا" : "Forgot password? Message us"}</a>
                  ) : null}
                </div>
                {error && <div className="auth-error">{error}</div>}
                <button type="submit" disabled={loading} className="auth-submit">
                  {loading ? "…" : t("login_btn")}
                </button>
              </form>
            )}

            {loginMethod !== "phone" && otpStep === 1 && (
              <form onSubmit={handleSendOtp}>
                <div className="auth-input">
                  <span className="auth-input-icon"><IMail size={18} /></span>
                  <input type="email" placeholder={lang === "ar" ? "البريد الإلكتروني" : "Email address"}
                    value={otpEmail} onChange={e => setOtpEmail(e.target.value)}
                    style={{ direction: "ltr", textAlign: isRtl ? "right" : "left" }} />
                </div>
                {error && <div className="auth-error">{error}</div>}
                <button type="submit" disabled={loading} className="auth-submit">
                  {loading ? "…" : (lang === "ar" ? "أرسل الرمز" : "Send Code")}
                </button>
                <p style={{ color: "var(--text-3)", fontSize: 11, textAlign: "center", margin: "10px 0 0" }}>
                  {lang === "ar" ? "بيشتغل للحسابات اللي ضايفة إيميل" : "Works for accounts with a saved email"}
                </p>
                {loginMethod === "reset" && (
                  <button type="button" className="auth-link-sm" onClick={() => switchMethod("phone")}>{isRtl ? "→ رجوع للدخول" : "← Back to sign in"}</button>
                )}
              </form>
            )}

            {loginMethod !== "phone" && otpStep === 2 && (
              <form onSubmit={handleVerifyOtp}>
                {otpMessage && <div style={{ color: "var(--ok)", fontSize: 12, textAlign: "center", marginBottom: 12 }}>{otpMessage}</div>}
                <div className="auth-input">
                  <span className="auth-input-icon"><ILock size={18} /></span>
                  <input type="text" inputMode="numeric" maxLength={6} placeholder={lang === "ar" ? "الرمز المكوّن من 6 أرقام" : "6-digit code"}
                    value={otpCode} onChange={e => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    style={{ direction: "ltr", textAlign: "center", fontSize: 20, letterSpacing: 6, fontFamily: "monospace" }}
                    autoComplete="one-time-code" autoFocus />
                </div>
                {loginMethod === "reset" && (
                  <div className="auth-input">
                    <span className="auth-input-icon"><ILock size={18} /></span>
                    <input type={showPw ? "text" : "password"} autoComplete="new-password" placeholder={isRtl ? "كلمة السر الجديدة (8 خانات أو أكتر)" : "New password (8+ characters)"}
                      value={newPass} onChange={e => setNewPass(e.target.value)} />
                    <button type="button" onClick={() => setShowPw(v => !v)} className="auth-input-eye">
                      {showPw ? <IEyeOff size={18} /> : <IEye size={18} />}
                    </button>
                  </div>
                )}
                {error && <div className="auth-error">{error}</div>}
                <button type="submit" disabled={loading} className="auth-submit">
                  {loading ? "…" : loginMethod === "reset" ? (isRtl ? "احفظ وادخل" : "Save & sign in") : (lang === "ar" ? "دخول" : "Login")}
                </button>
                <div className="auth-otp-actions">
                  <button type="button" onClick={() => { setOtpStep(1); setOtpCode(""); setError(""); }}>
                    {lang === "ar" ? "تغيير الإيميل" : "Change email"}
                  </button>
                  <button type="button" disabled={resendIn > 0 || loading} onClick={handleSendOtp}>
                    {resendIn > 0 ? (isRtl ? `إعادة الإرسال بعد ${resendIn} ث` : `Resend in ${resendIn}s`) : (isRtl ? "ابعت الرمز مرة تانية" : "Resend code")}
                  </button>
                </div>
              </form>
            )}

            <p className="auth-switch">
              {t("no_account")}{" "}
              <button type="button" onClick={() => { setMode("register"); setError(""); }} className="auth-switch-btn">
                {t("register_link")}
              </button>
            </p>
          </div>
        </div>

        {/* نموذج التسجيل */}
        <form className="auth-pane auth-register-pane" onSubmit={handleRegister}>
          <div className="auth-pane-inner">
            <h2 style={{ fontSize: 32, fontWeight: 700, color: "var(--text)", margin: "0 0 6px", fontFamily: "var(--font-display)" }}>{t("register_title")}</h2>
            <p style={{ color: "var(--text-3)", fontSize: 13, margin: "0 0 18px" }}>{t("welcome_desc")}</p>
            {refCode && (
              <div style={{ background: "var(--ok-bg)", border: "none", color: "var(--ok)", borderRadius: "var(--radius)", padding: "8px 12px", fontSize: 13, fontWeight: 700, margin: "-8px 0 14px" }}>{lang === "ar" ? "دعاك صديق! بتاخدوا نقاط هدية الإثنين بعد ما يوصلك أول طلب." : "A friend invited you! You both get bonus points after your first delivery."}
              </div>
            )}

            <div className="auth-grid-2">
              <div className="auth-input auth-input-sm">
                <span className="auth-input-icon"><IUser size={18} /></span>
                <input placeholder={t("name_label")} value={rForm.name} onChange={setR("name")} />
              </div>
              <div className="auth-input auth-input-sm">
                <span className="auth-input-icon"><IPhone size={18} /></span>
                <input type="tel" inputMode="numeric" placeholder={t("phone_label")}
                  value={rForm.phone} onChange={setR("phone")}
                  style={{ direction: "ltr", textAlign: isRtl ? "right" : "left" }} />
              </div>
            </div>

            <div className="auth-input auth-input-sm">
              <span className="auth-input-icon"><IMail size={18} /></span>
              <input type="email" autoComplete="email" placeholder={isRtl ? "الإيميل (اختياري، للفواتير)" : "Email (optional, for invoices)"}
                value={rForm.email} onChange={setR("email")} style={{ direction: "ltr", textAlign: isRtl ? "right" : "left" }} />
            </div>

            <div className="auth-grid-2">
              <div className="auth-input auth-input-sm">
                <span className="auth-input-icon"><IPin size={18} /></span>
                <select value={rForm.city} onChange={setR("city")}>
                  {EMIRATES.map(em => <option key={em} value={em}>{em}</option>)}
                </select>
              </div>
              <div className="auth-input auth-input-sm">
                <span className="auth-input-icon"><IPin size={18} /></span>
                <input placeholder={t("address_label")} value={rForm.address} onChange={setR("address")} />
              </div>
            </div>

            <div className="auth-input auth-input-sm">
              <span className="auth-input-icon"><ILock size={18} /></span>
              <input type={showPw ? "text" : "password"} placeholder={t("pass_label")}
                value={rForm.password} onChange={setR("password")} />
              <button type="button" onClick={() => setShowPw(v => !v)} className="auth-input-eye">
                {showPw ? <IEyeOff size={18} /> : <IEye size={18} />}
              </button>
            </div>

            <div className="auth-input auth-input-sm">
              <span className="auth-input-icon"><ILock size={18} /></span>
              <input type="password" placeholder={t("confirm_pass")} value={rForm.confirmPassword} onChange={setR("confirmPassword")} />
            </div>

            {!isLogin && error && <div className="auth-error">{error}</div>}

            <button type="submit" disabled={loading} className="auth-submit">
              {loading ? "…" : t("register_btn")}
            </button>

            <p className="auth-switch">
              {t("have_account")}{" "}
              <button type="button" onClick={() => { setMode("login"); setError(""); }} className="auth-switch-btn">
                {t("login_link")}
              </button>
            </p>
          </div>
        </form>

        {/* اللوحة المتحرّكة (الترحيب / الانضمام) */}
        <div className="auth-welcome">
          <div className="auth-welcome-side auth-welcome-login">
            <div className="auth-w-eyebrow">{isRtl ? "أهلاً من جديد" : "Welcome back"}</div>
            <h3 className="auth-w-title">{t("welcome_back")}</h3>
            <p className="auth-w-text">{t("welcome_desc")}</p>

            <div style={{ marginTop: 22, display: "grid", gap: 8 }}>
              {(t("features_list") || []).map((f, i) => (
                <div key={i} className="auth-w-feat">{f}</div>
              ))}
            </div>

            <button onClick={() => { setMode("register"); setError(""); }} className="auth-ghost-btn">
              {t("register_link")} →
            </button>
          </div>

          <div className="auth-welcome-side auth-welcome-register">
            <div className="auth-w-eyebrow">{isRtl ? "حساب جديد" : "New account"}</div>
            <h3 className="auth-w-title">
              {isRtl ? "انضمّ إلينا!" : "Join Us!"}
            </h3>
            <p className="auth-w-text">
              {isRtl ? "اعمل حساب جديد واستمتع بالعروض والنقط" : "Create an account and enjoy offers and points"}
            </p>

            <div style={{ marginTop: 22, display: "grid", gap: 8 }}>
              {(t("features_list") || []).map((f, i) => (
                <div key={i} className="auth-w-feat">{f}</div>
              ))}
            </div>

            <button onClick={() => { setMode("login"); setError(""); }} className="auth-ghost-btn">
              ← {t("login_link")}
            </button>
          </div>

          {waNumber && (
            <a href={`https://wa.me/${waNumber}`} target="_blank" rel="noreferrer" className="auth-wa">{t("contact_us")}
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

/* ═══════════════ CSS ═══════════════ */
const AUTH_CSS = `
.auth-glow { display: none; }
@keyframes authIn { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: none; } }

.auth-card {
  position: relative; width: 100%; max-width: 940px; height: 650px;
  background: var(--surface); border: 1px solid var(--line);
  border-radius: var(--radius-lg); overflow: hidden;
  box-shadow: var(--shadow-lg); animation: authIn .5s var(--ease) both; z-index: 2;
}
.auth-pane {
  position: absolute; top: 0; width: 50%; height: 100%;
  display: flex; align-items: center; justify-content: center;
  padding: 36px 44px; box-sizing: border-box;
  transition: transform .8s cubic-bezier(.65,0,.3,1), opacity .4s ease; z-index: 1;
}
.auth-pane-inner { width: 100%; max-width: 340px; }
[dir="ltr"] .auth-login-pane    { left: 0; }
[dir="ltr"] .auth-register-pane { left: 0; opacity: 0; pointer-events: none; }
[dir="ltr"] .auth-card.is-register .auth-login-pane    { transform: translateX(100%); opacity: 0; pointer-events: none; }
[dir="ltr"] .auth-card.is-register .auth-register-pane { transform: translateX(100%); opacity: 1; pointer-events: auto; }
[dir="rtl"] .auth-login-pane    { right: 0; }
[dir="rtl"] .auth-register-pane { right: 0; opacity: 0; pointer-events: none; }
[dir="rtl"] .auth-card.is-register .auth-login-pane    { transform: translateX(-100%); opacity: 0; pointer-events: none; }
[dir="rtl"] .auth-card.is-register .auth-register-pane { transform: translateX(-100%); opacity: 1; pointer-events: auto; }

/* Welcome panel: always dark, gold accents (same in both themes). */
.auth-welcome {
  position: absolute; top: 0; width: 50%; height: 100%;
  background: radial-gradient(120% 80% at 80% 0%, #2a2117 0%, #0E0E10 55%);
  color: #F2EEE8; overflow: hidden; z-index: 3;
  transition: transform .8s cubic-bezier(.65,0,.3,1);
}
.auth-welcome::after { content: ""; position: absolute; inset: 18px; border: 1px solid rgba(214,180,122,.22); border-radius: calc(var(--radius-lg) - 2px); pointer-events: none; }
[dir="ltr"] .auth-welcome { right: 0; }
[dir="ltr"] .auth-card.is-register .auth-welcome { transform: translateX(-100%); }
[dir="rtl"] .auth-welcome { left: 0; }
[dir="rtl"] .auth-card.is-register .auth-welcome { transform: translateX(100%); }
.auth-welcome-side { position: absolute; inset: 0; padding: 64px 52px; display: flex; flex-direction: column; justify-content: center; align-items: flex-start; transition: opacity .5s ease, transform .8s var(--ease); pointer-events: none; }
.auth-welcome-login    { opacity: 1; pointer-events: auto; }
.auth-welcome-register { opacity: 0; transform: translateY(12px); }
.auth-card.is-register .auth-welcome-login    { opacity: 0; transform: translateY(12px); pointer-events: none; }
.auth-card.is-register .auth-welcome-register { opacity: 1; transform: none; pointer-events: auto; }
.auth-w-eyebrow { font-size: 11px; letter-spacing: .22em; color: #D6B47A; margin-bottom: 18px; }
.auth-w-title { font-family: var(--font-display); font-size: 40px; line-height: 1.2; font-weight: 700; margin: 0 0 14px; color: #F2EEE8; }
.auth-w-text { color: rgba(242,238,232,.7); font-size: 14px; line-height: 1.9; margin: 0; max-width: 30ch; }
.auth-w-feat { color: rgba(242,238,232,.85); font-size: 13px; padding: 8px 0; border-bottom: 1px solid rgba(255,255,255,.08); min-width: 220px; }
.auth-ghost-btn { margin-top: 30px; background: transparent; color: #D6B47A; border: 1px solid #D6B47A; border-radius: 999px; padding: 11px 26px; font-weight: 500; font-size: 13px; cursor: pointer; font-family: var(--font-body); transition: background .2s, color .2s; }
.auth-ghost-btn:hover { background: #D6B47A; color: #0E0E10; }
.auth-wa { position: absolute; bottom: 34px; inset-inline-start: 52px; color: rgba(242,238,232,.6); font-size: 12px; border-bottom: 1px solid rgba(242,238,232,.25); padding-bottom: 2px; }
.auth-wa:hover { color: #D6B47A; }

/* Fields: underline style */
.auth-input { position: relative; margin-bottom: 14px; }
.auth-input input, .auth-input select {
  width: 100%; padding: 13px 40px; background: transparent;
  border: 1px solid var(--line-strong); border-radius: var(--radius);
  color: var(--text); font-size: 14px; outline: none; box-sizing: border-box;
  font-family: var(--font-body); transition: border-color .2s;
}
.auth-input select option { background: var(--surface); color: var(--text); }
.auth-input input:focus, .auth-input select:focus { border-color: var(--text) !important; }
.auth-input input::placeholder { color: var(--text-3); }
.auth-input-sm input, .auth-input-sm select { padding-top: 11px; padding-bottom: 11px; font-size: 13px; }
.auth-input-icon { position: absolute; top: 50%; transform: translateY(-50%); color: var(--text-3); pointer-events: none; display: flex; }
[dir="ltr"] .auth-input-icon { left: 12px; }
[dir="rtl"] .auth-input-icon { right: 12px; }
.auth-input-eye { position: absolute; top: 50%; transform: translateY(-50%); background: none; border: none; cursor: pointer; color: var(--text-3); padding: 0; display: flex; }
[dir="ltr"] .auth-input-eye { right: 12px; }
[dir="rtl"] .auth-input-eye { left: 12px; }
.auth-error { background: var(--bad-bg); color: var(--bad); border-radius: var(--radius); padding: 10px 12px; font-size: 12px; margin-bottom: 12px; }
.auth-submit { width: 100%; height: 50px; background: var(--ink); color: var(--on-ink); border: none; border-radius: var(--radius); font-weight: 500; font-size: 15px; cursor: pointer; font-family: var(--font-body); transition: background .2s, transform .15s; margin-top: 6px; }
.auth-submit:hover:not(:disabled) { background: var(--ink-hover); }
.auth-submit:active:not(:disabled) { transform: scale(.99); }
.auth-submit:disabled { opacity: .6; cursor: not-allowed; }
.auth-switch { text-align: center; color: var(--text-3); font-size: 13px; margin: 20px 0 0; }
.auth-switch-btn { background: none; border: none; color: var(--text); font-weight: 600; cursor: pointer; font-size: 13px; font-family: var(--font-body); border-bottom: 1px solid currentColor; padding: 0 0 1px; }
.auth-switch-btn:hover { color: var(--accent); }
.auth-forgot { display: flex; justify-content: flex-end; margin: -4px 0 12px; }
.auth-forgot button, .auth-forgot a { background: none; border: none; padding: 0; font-size: 12px; color: var(--text-2); cursor: pointer; font-family: var(--font-body); }
.auth-forgot button:hover, .auth-forgot a:hover { color: var(--text); text-decoration: underline; }
.auth-reset-head { margin: 0 0 18px; display: grid; gap: 4px; }
.auth-reset-head b { font-size: 15px; color: var(--text); }
.auth-reset-head span { font-size: 12.5px; color: var(--text-3); line-height: 1.7; }
.auth-otp-actions { display: flex; justify-content: space-between; gap: 10px; margin-top: 12px; }
.auth-otp-actions button, .auth-link-sm { background: none; border: none; padding: 0; color: var(--text-3); font-size: 12px; cursor: pointer; font-family: var(--font-body); }
.auth-otp-actions button:hover:not(:disabled), .auth-link-sm:hover { color: var(--text); }
.auth-otp-actions button:disabled { opacity: .5; cursor: default; }
.auth-link-sm { display: block; margin: 12px auto 0; }
.auth-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.auth-logo { display: inline-block; font-family: var(--font-display); font-size: 28px; font-weight: 700; color: var(--text); margin-bottom: 10px; }

@media (max-width: 820px) {
  .auth-card { height: auto; min-height: 560px; border: none; box-shadow: none; background: transparent; }
  .auth-pane { width: 100%; padding: 28px 8px; }
  .auth-welcome { display: none; }
  .auth-register-pane { opacity: 0; pointer-events: none; transform: none !important; }
  .auth-card.is-register .auth-login-pane    { opacity: 0; pointer-events: none; transform: none !important; position: absolute; }
  .auth-card.is-register .auth-register-pane { opacity: 1; pointer-events: auto; position: relative; }
}
`;
