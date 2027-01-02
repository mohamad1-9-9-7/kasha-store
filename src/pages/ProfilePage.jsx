import React, { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { inputBase, focusIn, focusOut, safeParse } from "../Theme";
import MiniNav from "../components/MiniNav";
import { useToast } from "../context/ToastContext";
import { useLang } from "../context/LanguageContext";
import { T } from "../i18n";
import { apiFetch, setToken } from "../api";
import { useSettings } from "../hooks/useSettings";
import { IEye, IEyeOff, IBox, IGift, IWhatsApp, IArrow } from "../components/ui/icons";

const EMIRATES_AR = ["دبي", "أبو ظبي", "الشارقة", "عجمان", "رأس الخيمة", "الفجيرة", "أم القيوين"];
const EMIRATES_EN = ["Dubai", "Abu Dhabi", "Sharjah", "Ajman", "Ras Al Khaimah", "Fujairah", "Umm Al Quwain"];

const lbl = { display: "block", marginBottom: 8, fontWeight: 500, fontSize: 13, color: "var(--text-2)" };
const panel = { background: "var(--glass-bg)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", padding: "26px", display: "grid", gap: 16 };

export default function ProfilePage() {
  const navigate = useNavigate();
  const showLoyalty = useSettings().settings.showLoyalty === true; // points and invite are hidden unless on
  const toast    = useToast();
  const { lang } = useLang();
  const t = k => T[lang][k] ?? T.ar[k] ?? k;
  const EMIRATES = lang === "ar" ? EMIRATES_AR : EMIRATES_EN;
  const user     = safeParse("user");

  const [form, setForm] = useState({
    name:     user?.name     || "",
    phone:    user?.phone    || "",
    email:    user?.email    || "",
    city:     user?.city     || "",
    address:  user?.address  || "",
    password: "",
    newPw:    "",
    confirmPw:"",
  });
  const [showPw, setShowPw] = useState(false);
  const [tab, setTab]       = useState("info"); // info | security
  const [delOpen, setDelOpen] = useState(false);
  const [delPw, setDelPw]     = useState("");
  const [busy, setBusy]       = useState(false);
  const isAr = lang === "ar";
  const [ref, setRef] = useState(null); // invite-a-friend info

  useEffect(() => {
    if (!user) return;
    apiFetch("/api/auth/me/referral").then(setRef).catch(() => setRef(null));
  }, []);
  const inviteLink = ref?.code ? `${window.location.origin}/register?ref=${ref.code}` : "";
  const inviteText = isAr
    ? `جرّب متجر كشخة 🛍️ سجّل من هالرابط وبناخد نقاط هدية الإثنين: ${inviteLink}`
    : `Try Kashkha 🛍️ Sign up with my link and we both get bonus points: ${inviteLink}`;

  if (!user) { navigate("/user-login"); return null; }

  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

  const saveInfo = async () => {
    if (!form.name.trim()) return toast("يرجى تعبئة الاسم", "error");
    const email = form.email.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return toast("البريد الإلكتروني غير صحيح", "error");
    try {
      const { user: updated } = await apiFetch("/api/auth/profile", {
        method: "PUT",
        body: { name: form.name.trim(), city: form.city, address: form.address.trim(), email },
      });
      localStorage.setItem("user", JSON.stringify(updated));
      toast("تم حفظ المعلومات", "success");
    } catch (err) {
      toast(err.message || "خطأ في الحفظ", "error");
    }
  };

  const changePw = async () => {
    if (form.newPw.length < 8) return toast(isAr ? "كلمة المرور الجديدة قصيرة (8 خانات على الأقل)" : "New password too short (8+ characters)", "error");
    if (form.newPw !== form.confirmPw) return toast("كلمات المرور غير متطابقة", "error");
    try {
      await apiFetch("/api/auth/change-password", {
        method: "PUT",
        body: { currentPassword: form.password, newPassword: form.newPw },
      });
      setForm(f => ({ ...f, password: "", newPw: "", confirmPw: "" }));
      toast("تم تغيير كلمة المرور", "success");
    } catch (err) {
      toast(err.message || "خطأ في تغيير كلمة المرور", "error");
    }
  };

  // Download everything the store holds about this customer (JSON file)
  const exportData = async () => {
    setBusy(true);
    try {
      const data = await apiFetch("/api/auth/me/export");
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `my-data-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (err) {
      toast(err.message || "Error", "error");
    } finally { setBusy(false); }
  };

  const deleteAccount = async () => {
    if (!delPw) return toast(isAr ? "اكتب كلمة المرور" : "Enter your password", "error");
    setBusy(true);
    try {
      await apiFetch("/api/auth/me", { method: "DELETE", body: { password: delPw } });
      ["user", "isAdmin", "cart", "wishlist"].forEach((k) => localStorage.removeItem(k));
      setToken(null);
      toast(isAr ? "انحذف حسابك" : "Your account was deleted", "success");
      navigate("/home", { replace: true });
    } catch (err) {
      toast(err.message || "Error", "error");
    } finally { setBusy(false); }
  };

  const logout = () => {
    localStorage.removeItem("user");
    localStorage.removeItem("isAdmin");
    setToken(null);
    navigate("/user-login", { replace: true });
  };

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg)", fontFamily: "var(--font-body)", direction: lang === "ar" ? "rtl" : "ltr" }}>
      <style>{`
        @keyframes fadeUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}
        @media(max-width:600px){
          .profile-name-grid { grid-template-columns: 1fr !important; }
          .profile-card-row  { flex-wrap: wrap !important; }
          .profile-orders-btn{ margin-right: 0 !important; }
        }
        .profile-tile { display: flex; align-items: center; gap: 12px; padding: 16px 18px; background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius-lg); color: var(--text); font-size: 14px; text-decoration: none; transition: border-color .2s; }
        a.profile-tile:hover { border-color: var(--text); }
        @media(max-width:600px){ .profile-card-row { flex-wrap: nowrap !important; }
        }
      `}</style>
      <MiniNav backTo="/home" />

      <main style={{ maxWidth: 680, margin: "0 auto", padding: "clamp(28px, 5vw, 56px) 20px 80px", animation: "fadeUp .4s ease both" }}>

        {/* الهوية */}
        <div className="profile-card-row" style={{ display: "flex", alignItems: "center", gap: 20, marginBottom: 28 }}>
          <div style={{ width: 68, height: 68, borderRadius: "50%", background: "var(--surface-2)", border: "1px solid var(--line)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text)", fontFamily: "var(--font-display)", fontWeight: 600, fontSize: 28, flexShrink: 0 }}>
            {(user.name || user.phone || "م").charAt(0)}
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="eyebrow">{isAr ? "حسابي" : "My account"}</div>
            <h1 className="display" style={{ fontSize: "clamp(28px, 5vw, 42px)", lineHeight: 1.2, margin: "6px 0 4px" }}>{user.name || (isAr ? "بدون اسم" : "No name")}</h1>
            <div style={{ color: "var(--text-3)", fontSize: 13 }}><span style={{ direction: "ltr", unicodeBidi: "isolate" }}>{user.phone}</span>{user.city && <> · {user.city}</>}</div>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: showLoyalty && user.points > 0 ? "1fr 1fr" : "1fr", gap: 12, marginBottom: 28 }}>
          <Link to="/my-orders" className="profile-tile">
            <IBox size={20} sw={1.4} />
            <span style={{ flex: 1 }}>{t("my_orders")}</span>
            <IArrow size={15} />
          </Link>
          {showLoyalty && user.points > 0 && (
            <div className="profile-tile" style={{ cursor: "default" }}>
              <IGift size={20} sw={1.4} />
              <span style={{ flex: 1 }}>{isAr ? "نقاطك" : "Your points"}</span>
              <b style={{ fontWeight: 600, color: "var(--accent)" }}>{user.points}</b>
            </div>
          )}
        </div>

        {/* تابز */}
        <div style={{ borderBottom: "1px solid var(--line)", marginBottom: 20, display: "flex", gap: 26 }}>
          {[{ key: "info", label: lang === "ar" ? "المعلومات" : "Info" }, { key: "security", label: lang === "ar" ? "الأمان" : "Security" }].map(t => (
            <button key={t.key} onClick={() => setTab(t.key)}
              style={{ padding: "12px 0", marginBottom: -1, fontWeight: tab === t.key ? 600 : 400, fontSize: 14, color: tab === t.key ? "var(--text)" : "var(--text-3)", background: "none", border: "none", cursor: "pointer", fontFamily: "var(--font-body)", transition: "color .2s", borderBottom: tab === t.key ? "2px solid var(--text)" : "2px solid transparent" }}>
              {t.label}
            </button>
          ))}
        </div>

        {/* المعلومات */}
        {tab === "info" && (
          <div style={panel}>
            <div className="profile-name-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div>
                <label style={lbl}>{t("name_label")}</label>
                <input value={form.name} onChange={set("name")} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
              </div>
              <div>
                <label style={lbl}>{t("phone_label")}</label>
                <input value={form.phone} onChange={set("phone")} style={{ ...inputBase, direction: "ltr", textAlign: "right" }} onFocus={focusIn} onBlur={focusOut} />
              </div>
            </div>
            <div>
              <label style={lbl}>{lang === "ar" ? "البريد الإلكتروني (اختياري)" : "Email (optional)"}</label>
              <input type="email" value={form.email} onChange={set("email")}
                placeholder={lang === "ar" ? "لاستلام الفواتير والدخول بالرمز" : "For invoices & code login"}
                style={{ ...inputBase, direction: "ltr", textAlign: lang === "ar" ? "right" : "left" }}
                onFocus={focusIn} onBlur={focusOut} />
            </div>
            <div>
              <label style={lbl}>{t("city_label")}</label>
              <select value={form.city} onChange={set("city")} style={{ ...inputBase, cursor: "pointer" }} onFocus={focusIn} onBlur={focusOut}>
                <option value="">{lang === "ar" ? "اختر المدينة" : "Select city"}</option>
                {EMIRATES.map(em => <option key={em}>{em}</option>)}
              </select>
            </div>
            <div>
              <label style={lbl}>{t("address_label")}</label>
              <textarea rows={2} value={form.address} onChange={set("address")} style={{ ...inputBase, resize: "vertical" }} onFocus={focusIn} onBlur={focusOut} />
            </div>
            <button onClick={saveInfo} style={{ height: 50, background: "var(--ink)", color: "var(--on-ink)", border: "none", borderRadius: "var(--radius)", fontWeight: 500, fontSize: 15, cursor: "pointer", fontFamily: "var(--font-body)" }}>{t("save")}
            </button>
          </div>
        )}

        {/* ادعُ صديق */}
        {showLoyalty && tab === "info" && ref?.enabled && ref.code && (
          <div style={{ background: "var(--glass-bg)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", padding: "22px 24px", marginTop: 16, display: "grid", gap: 12 }}>
            <div className="display" style={{ fontSize: 24, color: "var(--text)" }}>{isAr ? "ادعُ صديق" : "Invite a friend"}</div>
            <div style={{ fontSize: 14, color: "var(--text-2)", lineHeight: 1.8 }}>
              {isAr
                ? `لما صديقك يسجّل من رابطك ويوصله أول طلب، كل واحد فيكم بياخد ${ref.points} نقطة.`
                : `When a friend signs up with your link and gets their first order, you each get ${ref.points} points.`}
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center", background: "var(--bg)", borderRadius: "var(--radius)", padding: "10px 12px", border: "1px dashed var(--line-strong)" }}>
              <span style={{ flex: 1, fontSize: 13, direction: "ltr", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--text-2)" }}>{inviteLink}</span>
              <button onClick={() => navigator.clipboard?.writeText(inviteLink).then(() => toast(isAr ? "انسخ الرابط" : "Link copied", "success"))}
                style={{ background: "var(--ink)", color: "var(--on-ink)", border: "none", borderRadius: "var(--radius)", padding: "7px 12px", fontWeight: 600, fontSize: 12, cursor: "pointer", fontFamily: "inherit" }}>
                {isAr ? "نسخ" : "Copy"}
              </button>
            </div>
            <a href={`https://wa.me/?text=${encodeURIComponent(inviteText)}`} target="_blank" rel="noreferrer"
              className="btn-line" style={{ justifyContent: "center" }}><IWhatsApp size={16} /> {isAr ? "ابعته على واتساب" : "Share on WhatsApp"}
            </a>
            <div style={{ display: "flex", gap: 16, fontSize: 13, color: "var(--text-2)", flexWrap: "wrap" }}>
              <span>{isAr ? "أصدقاء انضموا" : "Joined"}: <b style={{ color: "var(--text)" }}>{ref.joined}</b></span>
              <span>{isAr ? "بانتظار أول طلب" : "Waiting for first order"}: <b style={{ color: "var(--text)" }}>{ref.pending}</b></span>
              <span>{isAr ? "نقاط كسبتها" : "Points earned"}: <b style={{ color: "var(--text)" }}>{ref.pointsEarned}</b></span>
            </div>
          </div>
        )}

        {/* الأمان */}
        {tab === "security" && (
          <div style={panel}>
            <div>
              <label style={lbl}>{lang === "ar" ? "كلمة المرور الحالية" : "Current Password"}</label>
              <div style={{ position: "relative" }}>
                <input type={showPw ? "text" : "password"} value={form.password} onChange={set("password")} style={{ ...inputBase, paddingLeft: 44 }} onFocus={focusIn} onBlur={focusOut} />
                <button type="button" onClick={() => setShowPw(!showPw)} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", fontSize: 17, color: "var(--text-3)" }}>{showPw ? <IEyeOff size={18} /> : <IEye size={18} />}</button>
              </div>
            </div>
            <div>
              <label style={lbl}>{lang === "ar" ? "كلمة المرور الجديدة" : "New Password"}</label>
              <input type="password" value={form.newPw} onChange={set("newPw")} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
            </div>
            <div>
              <label style={lbl}>{t("confirm_pass")}</label>
              <input type="password" value={form.confirmPw} onChange={set("confirmPw")} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
            </div>
            <button onClick={changePw} style={{ padding: "13px", background: "var(--ink)", color: "var(--on-ink)", border: "none", borderRadius: "var(--radius)", fontWeight: 500, fontSize: 15, cursor: "pointer", fontFamily: "var(--font-body)" }}>{lang === "ar" ? "تغيير كلمة المرور" : "Change Password"}
            </button>
            <div style={{ height: 1, background: "var(--surface-2)" }} />
            {/* بياناتي */}
            <div style={{ display: "grid", gap: 8 }}>
              <div style={{ fontWeight: 600, fontSize: 15, color: "var(--text)" }}>{isAr ? "بياناتي" : "My data"}</div>
              <button onClick={exportData} disabled={busy} style={{ padding: "11px", background: "var(--bg)", color: "var(--text)", border: "1.5px solid var(--line)", borderRadius: "var(--radius-lg)", fontWeight: 600, fontSize: 14, cursor: busy ? "wait" : "pointer", fontFamily: "var(--font-body)" }}>{isAr ? "نزّل نسخة من بياناتي" : "Download my data"}
              </button>
              {!delOpen ? (
                <button onClick={() => setDelOpen(true)} style={{ padding: "11px", background: "none", color: "var(--text-3)", border: "none", fontSize: 13, cursor: "pointer", textDecoration: "underline", fontFamily: "var(--font-body)" }}>
                  {isAr ? "حذف الحساب" : "Delete account"}
                </button>
              ) : (
                <div style={{ background: "var(--bad-bg)", border: "1.5px solid var(--bad)", borderRadius: "var(--radius-lg)", padding: 14, display: "grid", gap: 10 }}>
                  <div style={{ fontWeight: 600, color: "var(--bad)" }}>{isAr ? "حذف الحساب نهائياً" : "Delete account permanently"}</div>
                  <div style={{ fontSize: 13, color: "var(--text-2)", lineHeight: 1.8 }}>
                    {isAr
                      ? "رح ينحذف حسابك ونقاطك وتنبيهاتك، وما فيك ترجعهم. الطلبات القديمة بتضل محفوظة لأن القانون الضريبي بيطلب نحتفظ بالفواتير، بس منشيل منها إيميلك وملاحظاتك وموقعك."
                      : "Your account, points and alerts will be deleted and can't be restored. Past orders are kept because tax law requires keeping invoices, but your email, notes and map pin are removed from them."}
                  </div>
                  <input type="password" value={delPw} onChange={(e) => setDelPw(e.target.value)} placeholder={isAr ? "كلمة المرور للتأكيد" : "Password to confirm"} style={inputBase} onFocus={focusIn} onBlur={focusOut} />
                  <div style={{ display: "flex", gap: 8 }}>
                    <button onClick={deleteAccount} disabled={busy} style={{ flex: 1, padding: "11px", background: "var(--accent)", color: "var(--on-ink)", border: "none", borderRadius: "var(--radius)", fontWeight: 600, cursor: busy ? "wait" : "pointer", fontFamily: "var(--font-body)" }}>
                      {isAr ? "احذف حسابي" : "Delete my account"}
                    </button>
                    <button onClick={() => { setDelOpen(false); setDelPw(""); }} style={{ padding: "11px 16px", background: "var(--glass-bg)", color: "var(--text)", border: "1.5px solid var(--line)", borderRadius: "var(--radius)", fontWeight: 600, cursor: "pointer", fontFamily: "var(--font-body)" }}>
                      {isAr ? "إلغاء" : "Cancel"}
                    </button>
                  </div>
                </div>
              )}
            </div>
            <div style={{ height: 1, background: "var(--surface-2)" }} />
            <button onClick={logout} style={{ padding: "12px", background: "transparent", color: "var(--bad)", border: "1px solid var(--line-strong)", borderRadius: "var(--radius)", fontWeight: 500, fontSize: 14, cursor: "pointer", fontFamily: "var(--font-body)" }}>{t("nav_logout")}
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
