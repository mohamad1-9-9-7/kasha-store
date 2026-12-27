import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { apiFetch } from "../../api";
import { IconMail, IconLock, IconCog, IconReceipt, IconStore } from "./icons";
import { IMail, IBell, ICheck, ISearch } from "../../components/ui/icons";
import { isConfigured as cloudinaryReady, uploadToCloudinary } from "../../utils/cloudinary";

/*
 * Settings → Email. The account the store sends from (any mailbox over SMTP,
 * or a Resend API key), what gets sent, a live preview of the invoice, and a
 * test send. Rendered inside SettingsTab, which passes its row components.
 */

const PRESETS = [
  { id: "gmail",     label: "Gmail",            host: "smtp.gmail.com",      port: 465, secure: true,
    help: "لازم تفعّل التحقق بخطوتين، وبعدين اعمل «كلمة سر تطبيقات» من myaccount.google.com/apppasswords. حط هي بدل كلمة سر حسابك." },
  { id: "outlook",   label: "Outlook / Hotmail", host: "smtp-mail.outlook.com", port: 587, secure: false,
    help: "بعض حسابات Outlook الشخصية ما عاد تسمح بالإرسال بكلمة السر. إذا ما زبط، جرّب Gmail أو Resend." },
  { id: "office365", label: "Microsoft 365",     host: "smtp.office365.com",  port: 587, secure: false,
    help: "لازم يكون SMTP AUTH مفعّل للحساب من لوحة Microsoft 365." },
  { id: "zoho",      label: "Zoho Mail",         host: "smtp.zoho.com",       port: 465, secure: true,
    help: "إذا الحساب فيه تحقق بخطوتين، اعمل Application-Specific Password من إعدادات Zoho." },
  { id: "hostinger", label: "Hostinger",         host: "smtp.hostinger.com",  port: 465, secure: true,
    help: "استعمل الإيميل وكلمة السر تبع صندوق البريد اللي عملته بـ Hostinger." },
  { id: "custom",    label: "سيرفر تاني",        host: "", port: 465, secure: true,
    help: "خود البيانات من شركة الاستضافة: Host و Port. المنفذ 465 مع SSL، أو 587 بدون." },
];

function presetFor(host) {
  return PRESETS.find((p) => p.host && p.host === host)?.id || (host ? "custom" : "gmail");
}

export default function EmailSettings({ settings, setSettings, curTab, ui }) {
  const { Row, Switch, Input, Note } = ui;
  const set = (k) => (v) => setSettings((s) => ({ ...s, [k]: v }));
  const setVal = (k, conv = (x) => x) => (e) => set(k)(conv(e.target.value));

  const [status, setStatus] = useState(null);
  const [preset, setPreset] = useState(() => presetFor(settings.smtpHost));
  const [testTo, setTestTo] = useState(settings.storeEmail || "");
  const [test, setTest] = useState({ state: "idle", msg: "" });
  const [preview, setPreview] = useState(null);
  const [uploading, setUploading] = useState(false);

  const provider = settings.emailProvider === "resend" ? "resend" : "smtp";
  const refreshStatus = () => apiFetch("/api/settings/email/status").then(setStatus).catch(() => {});
  useEffect(() => { refreshStatus(); }, []);
  // The status reflects the saved settings, so re-check after autosave settles.
  useEffect(() => { const id = setTimeout(refreshStatus, 2500); return () => clearTimeout(id); },
    [settings.smtpHost, settings.smtpUser, settings.smtpPass, settings.resendApiKey, settings.emailFromAddress, provider]);

  const pickPreset = (id) => {
    setPreset(id);
    const p = PRESETS.find((x) => x.id === id);
    if (p && p.host) setSettings((s) => ({ ...s, smtpHost: p.host, smtpPort: p.port, smtpSecure: p.secure }));
    if (p && !p.host) setSettings((s) => ({ ...s, smtpHost: "" }));
  };

  const sendTest = async () => {
    setTest({ state: "busy", msg: "" });
    try {
      await new Promise((r) => setTimeout(r, 1300)); // let autosave land first
      await apiFetch("/api/settings/email/test", { method: "POST", body: { to: testTo.trim() } });
      setTest({ state: "ok", msg: `انبعتت لـ ${testTo.trim()}. شوف صندوق الوارد (أو الـ Spam).` });
      refreshStatus();
    } catch (e) {
      setTest({ state: "err", msg: e.message });
    }
  };

  const openPreview = async () => {
    try {
      await new Promise((r) => setTimeout(r, 1300));
      const r = await apiFetch("/api/settings/email/preview");
      setPreview(r.html);
    } catch (e) { alert(e.message); }
  };

  const uploadLogo = async (file) => {
    if (!file) return;
    setUploading(true);
    try { set("logoUrl")(await uploadToCloudinary(file)); }
    catch (e) { alert(e.message); }
    finally { setUploading(false); }
  };

  const statusBox = (
    <div className={`em-status ${status?.configured ? "is-ok" : "is-off"}`}>
      <span className="em-dot" />
      <div>
        <div className="em-status-title">{status == null ? "جاري الفحص…" : status.configured ? "الإيميل جاهز" : "الإيميل مش مضبوط لسا"}</div>
        <div className="em-status-sub">
          {status?.configured
            ? `الرسائل بتطلع من ${status.from}. جرّب ترسل رسالة تجربة لتتأكد.`
            : "بدون حساب إيميل، الفواتير ورموز الدخول وتنبيهات المخزون ما بتنبعت."}
        </div>
      </div>
    </div>
  );

  const secretInput = (k, placeholder) => {
    const saved = settings[k + "Set"] && settings[k] !== "__clear__";
    const value = settings[k] === "__clear__" ? "" : settings[k] || "";
    return (
      <div style={{ display: "flex", gap: 8 }}>
        <div style={{ flex: 1 }}>
          <Input ltr type="password" autoComplete="new-password" placeholder={saved ? "محفوظة •••••••• (اكتب لتغيّرها)" : placeholder}
            value={value} onChange={setVal(k, (v) => v.trim())} />
        </div>
        {(saved || value) && (
          <button type="button" className="st-btn-line" onClick={() => setSettings((s) => ({ ...s, [k]: "__clear__", [k + "Set"]: false }))}>امسح</button>
        )}
      </div>
    );
  };

  /* ── tabs ── */
  if (curTab === "messages") return (<>
    <Row Icon={IconReceipt} title="ابعت الفاتورة مع كل طلب" hint="الزبون بيوصله إيميل فيه الفاتورة كاملة ورابط التتبع (إذا كتب إيميله)">
      <Switch checked={settings.emailInvoiceOnOrder !== false} onChange={set("emailInvoiceOnOrder")} label={["مفعّل", "متوقف"]} />
    </Row>
    <Row Icon={IBell} title="تحديثات حالة الطلب" hint="لما تغيّر الحالة (عم نجهّز، بالطريق، وصل، انلغى) بيوصل الزبون إيميل">
      <Switch checked={settings.emailStatusUpdates !== false} onChange={set("emailStatusUpdates")} label={["مفعّل", "متوقف"]} />
    </Row>
    <Row Icon={IMail} title="نسخة إلك من كل طلب" hint={settings.storeEmail ? `بتوصل على ${settings.storeEmail}` : "حط «إيميل الإشعارات» بمعلومات المتجر أول"}>
      <Switch checked={!!settings.emailAdminOnOrder} onChange={set("emailAdminOnOrder")} label={["مفعّل", "متوقف"]} />
    </Row>
    <Row Icon={IconStore} title="شعار الإيميلات" hint="بيظهر بأعلى كل إيميل. بدونه بيظهر اسم المتجر">
      <div style={{ display: "grid", gap: 8 }}>
        <Input ltr placeholder="https://…/logo.png" value={settings.logoUrl || ""} onChange={setVal("logoUrl", (v) => v.trim())} />
        {cloudinaryReady() && (
          <label className="st-btn-line" style={{ justifySelf: "start" }}>
            {uploading ? "جاري الرفع…" : "ارفع صورة"}
            <input type="file" accept="image/*" hidden onChange={(e) => uploadLogo(e.target.files?.[0])} />
          </label>
        )}
        {settings.logoUrl && <img src={settings.logoUrl} alt="" style={{ height: 40, objectFit: "contain", justifySelf: "start" }} />}
      </div>
    </Row>
    <Row Icon={IconCog} title="سطر أسفل الإيميل" hint="مثلاً: «الإرجاع مجاني خلال 7 أيام»">
      <Input value={settings.emailFooterNote || ""} onChange={setVal("emailFooterNote")} />
    </Row>
    <Row Icon={ISearch} title="شكل الفاتورة" hint="بتطلع بالبيانات المحفوظة: الاسم، الشعار، الرقم الضريبي، وبيانات التحويل">
      <button type="button" className="st-btn-line" onClick={openPreview}>معاينة الفاتورة</button>
    </Row>
    {preview && createPortal(
      <div className="em-modal" onClick={() => setPreview(null)}>
        <div className="em-modal-box" onClick={(e) => e.stopPropagation()}>
          <div className="em-modal-head">
            <b>معاينة إيميل الفاتورة</b>
            <button type="button" className="st-btn-line" onClick={() => setPreview(null)}>سكّر</button>
          </div>
          <iframe title="preview" srcDoc={preview} sandbox="" style={{ width: "100%", height: "min(75vh, 820px)", border: 0, background: "#F6F5F2", display: "block" }} />
        </div>
        <style>{EM_CSS}</style>
      </div>, document.body
    )}
    <style>{EM_CSS}</style>
  </>);

  if (curTab === "test") return (<>
    {statusBox}
    <Row Icon={IMail} title="ابعت رسالة تجربة" hint="أسرع طريقة لتتأكد إن الإعدادات صح">
      <div style={{ display: "flex", gap: 8 }}>
        <div style={{ flex: 1 }}><Input ltr type="email" placeholder="you@example.com" value={testTo} onChange={(e) => setTestTo(e.target.value)} /></div>
        <button type="button" className="st-btn-line" disabled={test.state === "busy" || !testTo.includes("@")} onClick={sendTest}>
          {test.state === "busy" ? "عم نبعت…" : "ابعت"}
        </button>
      </div>
      {test.msg && <div className={`em-result ${test.state === "ok" ? "is-ok" : "is-err"}`}>{test.state === "ok" && <ICheck size={14} />} {test.msg}</div>}
    </Row>
    <style>{EM_CSS}</style>
  </>);

  // "account" tab
  const p = PRESETS.find((x) => x.id === preset) || PRESETS[0];
  return (<>
    {statusBox}
    <Row Icon={IconMail} title="طريقة الإرسال" hint="الأسهل: إيميل Gmail عادي. للمتاجر الكبيرة: Resend">
      <select className="st-input" value={provider} onChange={(e) => set("emailProvider")(e.target.value)}>
        <option value="smtp">إيميل عادي (Gmail، Outlook، Zoho…)</option>
        <option value="resend">Resend (مفتاح API)</option>
      </select>
    </Row>

    {provider === "resend" ? (<>
      <Note>اعمل حساب على resend.com، وثّق الدومين تبعك (مثلاً kashkha.ae) من قسم Domains، وبعدين اعمل API Key.</Note>
      <Row Icon={IconLock} title="API Key" hint="بيبلّش بـ re_">
        {secretInput("resendApiKey", "re_xxxxxxxx")}
      </Row>
      <Row Icon={IMail} title="إيميل المرسل" hint="لازم يكون على الدومين الموثّق">
        <Input ltr type="email" placeholder="orders@kashkha.ae" value={settings.emailFromAddress || ""} onChange={setVal("emailFromAddress", (v) => v.trim())} />
      </Row>
    </>) : (<>
      <Row Icon={IconCog} title="مزوّد الإيميل" hint="منعبّي السيرفر والمنفذ عنك">
        <select className="st-input" value={preset} onChange={(e) => pickPreset(e.target.value)}>
          {PRESETS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
        </select>
      </Row>
      <Note>{p.help}</Note>
      {preset === "custom" && (<>
        <Row Icon={IconCog} title="SMTP Host" hint="مثلاً mail.yourdomain.com">
          <Input ltr placeholder="smtp.example.com" value={settings.smtpHost || ""} onChange={setVal("smtpHost", (v) => v.trim())} />
        </Row>
        <Row Icon={IconCog} title="المنفذ (Port)" hint="465 أو 587">
          <Input ltr type="number" value={settings.smtpPort ?? 465} onChange={setVal("smtpPort", (v) => Number(v) || 0)} />
        </Row>
        <Row Icon={IconLock} title="SSL" hint="مفعّل مع 465، متوقف مع 587">
          <Switch checked={settings.smtpSecure !== false} onChange={set("smtpSecure")} label={["مفعّل", "متوقف"]} />
        </Row>
      </>)}
      <Row Icon={IMail} title="الإيميل" hint="الحساب اللي رح تطلع منه الرسائل">
        <Input ltr type="email" autoComplete="off" placeholder="store@gmail.com" value={settings.smtpUser || ""} onChange={setVal("smtpUser", (v) => v.trim())} />
      </Row>
      <Row Icon={IconLock} title="كلمة السر" hint={preset === "gmail" ? "كلمة سر التطبيقات (16 حرف)، مش كلمة سر Gmail" : "كلمة سر صندوق البريد"}>
        {secretInput("smtpPass", "••••••••")}
      </Row>
    </>)}

    <Row Icon={IconStore} title="اسم المرسل" hint="الاسم اللي بيشوفه الزبون بصندوق الوارد">
      <Input placeholder={settings.storeName || "كشخة"} value={settings.emailFromName || ""} onChange={setVal("emailFromName")} />
    </Row>
    <Note>ردود الزباين بتروح على «إيميل خدمة الزباين» من معلومات المتجر{settings.contactEmail ? ` (${settings.contactEmail})` : ""}.</Note>
    <style>{EM_CSS}</style>
  </>);
}

const EM_CSS = `
.em-status { display: flex; gap: 12px; align-items: flex-start; border-radius: 3px; padding: 14px 16px; margin: 20px 0 4px; border: 1px solid #ECE9E4; background: #FBFAF8; }
.em-status .em-dot { width: 10px; height: 10px; border-radius: 50%; margin-top: 5px; flex-shrink: 0; background: #B98A2E; box-shadow: 0 0 0 4px rgba(185,138,46,.12); }
.em-status.is-ok .em-dot { background: #3F6E4E; box-shadow: 0 0 0 4px rgba(63,110,78,.12); }
.em-status-title { font-size: 14px; font-weight: 600; color: #141414; }
.em-status-sub { font-size: 12.5px; color: #8A857D; margin-top: 3px; line-height: 1.6; }
.em-result { margin-top: 10px; font-size: 13px; line-height: 1.7; border-radius: 3px; padding: 10px 12px; display: flex; gap: 6px; align-items: flex-start; }
.em-result.is-ok { background: #EEF4EF; color: #3F6E4E; }
.em-result.is-err { background: #F8ECE9; color: #A8392B; }
.em-modal { position: fixed; inset: 0; background: rgba(20,20,20,.55); z-index: 9999; display: flex; align-items: center; justify-content: center; padding: 16px; animation: fadeIn .2s ease both; }
.em-modal-box { background: #fff; border-radius: 3px; width: min(720px, 100%); overflow: hidden; box-shadow: 0 24px 60px rgba(0,0,0,.25); }
.em-modal-head { display: flex; justify-content: space-between; align-items: center; padding: 12px 16px; border-bottom: 1px solid #ECE9E4; font-size: 14px; }
`;
