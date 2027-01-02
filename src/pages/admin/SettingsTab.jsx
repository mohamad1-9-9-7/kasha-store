import React, { useMemo, useState } from "react";
import { motion, MotionConfig } from "motion/react";
import NumberFlow from "@number-flow/react";
import { IconStar, IconStore, IconTruck, IconPin, IconReceipt, IconShare, IconChart, IconMail, IconDisk, IconLock, IconAlert, IconCog, IconTag } from "./icons";
import { IPhone, IMail, IWhatsApp, IGift, ITag, IGem, ISearch, IBell, IBox, ICheck } from "../../components/ui/icons";
import DangerConfirm from "../../components/DangerConfirm";
import { API_URL, getToken } from "../../api";
import ShippingZonesEditor from "./ShippingZonesEditor";
import BackupCard from "./BackupCard";
import AdminPasswordCard from "./AdminPasswordCard";
import StorePagesEditor from "./StorePagesEditor";
import ClientErrorsCard from "./ClientErrorsCard";
import EmailSettings from "./EmailSettings";
import HomeSettings from "./HomeSettings";

/*
 * Settings tab — "settings console" layout:
 *   side list of sections → one section at a time → optional tabs → rows
 *   (icon + name + one-line description on one side, the control on the other).
 * The settings state and auto-save live in the parent (abandoned carts and the
 * setup wizard use them too).
 */

/* ── motion ── one easing curve for the whole page (ease-out, no bounce) ── */
const EASE = [0.22, 1, 0.36, 1];
const rowsIn = { hidden: {}, show: { transition: { staggerChildren: 0.04, delayChildren: 0.04 } } };
const rowIn = { hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: EASE } } };
const fmt2 = { minimumFractionDigits: 2, maximumFractionDigits: 2 };

/* ── small building blocks ── */
function Row({ Icon, title, hint, children, wide }) {
  return (
    <motion.div variants={rowIn} className={`st-row${wide ? " is-wide" : ""}`}>
      <div className="st-row-label">
        {Icon && <span className="st-row-ic"><Icon size={18} /></span>}
        <div>
          <div className="st-row-title">{title}</div>
          {hint && <div className="st-row-hint">{hint}</div>}
        </div>
      </div>
      <div className="st-row-ctrl">{children}</div>
    </motion.div>
  );
}

function Switch({ checked, onChange, label }) {
  return (
    <label className="st-switch">
      <input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="st-switch-track"><span className="st-switch-dot" /></span>
      {label && <span className="st-switch-label">{checked ? label[0] : label[1]}</span>}
    </label>
  );
}

const Input = ({ ltr, suffix, ...p }) => (
  <div className="st-input-wrap">
    <input className="st-input" style={ltr ? { direction: "ltr", textAlign: "left" } : undefined} {...p} />
    {suffix && <span className="st-suffix">{suffix}</span>}
  </div>
);

const Note = ({ children }) => <div className="st-note">{children}</div>;

export default function SettingsTab({
  settings, setSettings, autoSaveState, handleSaveSettings, setShowWizard,
  products, categories, refreshProducts, refreshCategories,
}) {
  const set = (k) => (v) => setSettings((s) => ({ ...s, [k]: v }));
  const setVal = (k, conv = (x) => x) => (e) => set(k)(conv(e.target.value));
  const num = (x) => Number(x) || 0;

  const [dangerModal, setDangerModal] = useState(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState("store");
  const [tab, setTab] = useState({});

  const SECTIONS = [
    { group: "المتجر" },
    { id: "store",    Icon: IconStore,   label: "معلومات المتجر",   desc: "الاسم، التواصل، والبيانات الرسمية اللي بتظهر للزباين وبالفواتير.", keywords: "اسم متجر واتساب إعلان بريد عنوان trn رخصة شركة سوشيال انستغرام تيك توك",
      tabs: [["details", "التفاصيل"], ["legal", "البيانات الرسمية"], ["social", "السوشيال"]] },
    { id: "home",     Icon: IconStar,    label: "الصفحة الرئيسية",  desc: "الصور، النص الكبير، المميزات تحته، وشو الأقسام اللي بتظهر.", keywords: "رئيسية home hero صورة صور خلفية مميزات أقسام عروض باقة جديد",
      tabs: [["images", "الصور"], ["texts", "النصوص"], ["perks", "المميزات"], ["sections", "الأقسام"]] },
    { id: "pages",    Icon: IconReceipt, label: "صفحات المتجر",     desc: "سياسة الخصوصية، الشروط، الإرجاع، والأسئلة الشائعة.", keywords: "سياسة خصوصية شروط أحكام إرجاع أسئلة faq" },
    { group: "البيع" },
    { id: "shipping", Icon: IconTruck,   label: "الشحن والضريبة",   desc: "رسوم التوصيل، الشحن المجاني، المناطق، وضريبة القيمة المضافة.", keywords: "شحن مجاني رسوم حد أدنى مناطق إمارات وزن ضريبة vat",
      tabs: [["fees", "الرسوم"], ["zones", "مناطق الشحن"], ["vat", "الضريبة"]] },
    { id: "payments", Icon: IconReceipt, label: "طرق الدفع",        desc: "شو بيقدر الزبون يختار وقت الدفع، وبيانات حسابك البنكي.", keywords: "دفع كاش استلام تحويل بنك iban بطاقة stripe apple pay" },
    { id: "loyalty",  Icon: IconStar,    label: "النقاط والدعوات",  desc: "كافئ الزباين على الشراء وعلى دعوة أصحابهم.", keywords: "loyalty نقط نقاط خصم استبدال ولاء دعوة صديق referral" },
    { group: "التسويق والتنبيهات" },
    { id: "pixels",   Icon: IconChart,   label: "بكسلات التتبع",    desc: "اربط المتجر مع إعلانات ميتا وتيك توك وتحليلات جوجل.", keywords: "facebook pixel google analytics tiktok بكسل تتبع" },
    { id: "email",    Icon: IconMail,    label: "الإيميل والفواتير", desc: "الحساب اللي بتطلع منه الفواتير ورموز الدخول وإشعارات الزباين.", keywords: "ايميل إيميل بريد smtp gmail فاتورة invoice resend رسائل",
      tabs: [["account", "الحساب"], ["messages", "الرسائل والفاتورة"], ["test", "تجربة"]] },
    { id: "notify",   Icon: IconMail,    label: "إشعارات الطلبات",  desc: "توصلك رسالة تلقائية مع كل طلب جديد.", keywords: "webhook whatsapp telegram notify إشعار طلب تيليغرام",
      tabs: [["telegram", "تيليغرام"], ["whatsapp", "واتساب"], ["webhook", "Webhook"]] },
    { id: "errors",   Icon: IconAlert,   label: "أخطاء الزباين",    desc: "مشاكل صارت عند الزباين بالموقع.", keywords: "أخطاء errors bugs مشاكل" },
    { group: "النظام" },
    { id: "backup",   Icon: IconDisk,    label: "النسخ الاحتياطي",  desc: "نزّل نسخة من بيانات المتجر أو رجّعها.", keywords: "backup نسخ احتياطي تصدير استرجاع" },
    { id: "security", Icon: IconLock,    label: "الأمان",            desc: "كلمة سر لوحة التحكم.", keywords: "كلمة سر مرور password admin أمان security" },
    { id: "danger",   Icon: IconAlert,   label: "منطقة الخطر",      desc: "حذف جماعي. ما في تراجع.", keywords: "حذف كل خطر danger", danger: true },
  ];
  const items = SECTIONS.filter((s) => s.id);
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return null;
    return new Set(items.filter((s) => (s.label + " " + s.keywords + " " + s.desc).toLowerCase().includes(q)).map((s) => s.id));
  }, [query]); // eslint-disable-line react-hooks/exhaustive-deps

  const sec = items.find((s) => s.id === active) || items[0];
  const curTab = tab[sec.id] || sec.tabs?.[0]?.[0];

  const saveLabel = { saving: "جاري الحفظ…", saved: "تم الحفظ", error: "فشل الحفظ", dirty: "في تغييرات لسا ما انحفظت" }[autoSaveState] || "الحفظ التلقائي شغّال";
  const saveDot = { saving: "#B98A2E", saved: "#3F6E4E", error: "#A8392B", dirty: "#B98A2E" }[autoSaveState] || "#3F6E4E";

  // Uses fetch directly, not apiFetch: apiFetch logs the admin out on 401/403,
  // and a wrong password here must only show a message.
  const dangerPost = async (path, body, headers = {}) => {
    const res = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}`, ...headers },
      body: JSON.stringify(body || {}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "فشل الحذف");
    return data;
  };

  // Bulk delete: the admin password is checked first (confirm-admin), and the
  // delete itself needs the short-lived token that comes back.
  const dangerRow = (title, hint, count, endpoint, after) => (
    <Row Icon={IconAlert} title={`${title} (${count})`} hint={hint}>
      <button className="st-btn-danger" disabled={!count} onClick={() => setDangerModal({
        title: `${title} (${count})`,
        message: `${hint}. هذا الإجراء ما فيه تراجع.`,
        passwordMode: true,
        error: "",
        onConfirm: async (password) => {
          setDangerModal((m) => ({ ...m, busy: true, error: "" }));
          try {
            const { token } = await dangerPost("/api/auth/confirm-admin", { password });
            await dangerPost(endpoint, {}, { "x-danger-token": token });
            await after();
            setDangerModal(null);
            alert("تم الحذف");
          } catch (e) {
            setDangerModal((m) => ({ ...m, busy: false, error: e.message || "فشل الحذف" }));
          }
        },
      })}>احذف الكل</button>
    </Row>
  );

  /* ── section bodies ── */
  const body = () => {
    switch (sec.id) {
      case "store":
        if (curTab === "legal") return (<>
          <Row Icon={IconStore} title="اسم الشركة الرسمي" hint="متل ما هو مكتوب بالرخصة التجارية">
            <Input placeholder="—" value={settings.legalName || ""} onChange={setVal("legalName")} />
          </Row>
          <Row Icon={IconReceipt} title="الرقم الضريبي (TRN)" hint="إذا كنت مسجّل بالضريبة بالإمارات. بيحوّل الفاتورة لـ «فاتورة ضريبية»">
            <Input ltr placeholder="100xxxxxxxxxxx3" value={settings.trn || ""} onChange={setVal("trn", (v) => v.replace(/[^0-9]/g, "").slice(0, 15))} />
          </Row>
          <Row Icon={ITag} title="رقم الرخصة التجارية" hint="بيظهر بالفاتورة وبصفحة تواصل معنا">
            <Input ltr placeholder="—" value={settings.tradeLicense || ""} onChange={setVal("tradeLicense")} />
          </Row>
          <Row Icon={IconPin} title="عنوان المتجر" hint="عنوان المكتب أو المستودع بالإمارات">
            <Input placeholder="مثال: دبي، الإمارات" value={settings.storeAddress || ""} onChange={setVal("storeAddress")} />
          </Row>
        </>);
        if (curTab === "social") return (<>
          {[["instagram", "إنستغرام", "instagram.com/…"], ["tiktok", "تيك توك", "tiktok.com/@…"], ["facebook", "فيسبوك", "facebook.com/…"], ["twitter", "إكس (تويتر)", "x.com/…"]].map(([k, l, ph]) => (
            <Row key={k} Icon={IconShare} title={l} hint="الرابط بيظهر بأسفل الموقع">
              <Input ltr placeholder={ph} value={settings[k] || ""} onChange={setVal(k)} />
            </Row>
          ))}
        </>);
        return (<>
          <Row Icon={IconStore} title="اسم المتجر" hint="بيظهر بأعلى الموقع، بالفواتير، وبالإيميلات">
            <Input value={settings.storeName || ""} onChange={setVal("storeName")} />
          </Row>
          <Row Icon={IconStore} title="اسم المتجر بالإنجليزي" hint="للزوار اللي مختارين اللغة الإنجليزية">
            <Input ltr placeholder="Kashkha" value={settings.storeNameEn || ""} onChange={setVal("storeNameEn")} />
          </Row>
          <Row Icon={IWhatsApp} title="رقم واتساب" hint="مع رمز الدولة وبدون +. الزباين بيراسلوك عليه">
            <Input ltr placeholder="971585446473" value={settings.whatsapp || ""} onChange={setVal("whatsapp")} />
          </Row>
          <Row Icon={IMail} title="إيميل خدمة الزباين" hint="بيظهر بصفحة تواصل معنا وبالفاتورة">
            <Input ltr type="email" placeholder="support@example.com" value={settings.contactEmail || ""} onChange={setVal("contactEmail")} />
          </Row>
          <Row Icon={IBell} title="إيميل الإشعارات" hint="خاص فيك. ما بيظهر للزباين">
            <Input ltr type="email" placeholder="you@example.com" value={settings.storeEmail || ""} onChange={setVal("storeEmail")} />
          </Row>
          <Row Icon={IconTag} title="شريط الإعلان العلوي" hint="سطر قصير بأعلى كل الصفحات">
            <Input value={settings.announcement || ""} onChange={setVal("announcement")} />
            {settings.announcement && <div className="st-preview">{settings.announcement}</div>}
          </Row>
          <Row Icon={IconTag} title="شريط الإعلان بالإنجليزي" hint="فاضي = بيظهر النص العربي. امسح الاتنين لتخفي الشريط">
            <Input ltr value={settings.announcementEn || ""} onChange={setVal("announcementEn")} />
          </Row>
        </>);

      case "shipping":
        if (curTab === "zones") return <div className="st-embed"><ShippingZonesEditor settings={settings} setSettings={setSettings} embedded /></div>;
        if (curTab === "vat") {
          const p = settings.vatPercent || 0;
          return (<>
            <Row Icon={IconReceipt} title="ضريبة القيمة المضافة" hint="فعّلها إذا متجرك مسجّل بالضريبة">
              <Switch checked={settings.vatEnabled} onChange={set("vatEnabled")} label={["مفعّلة", "متوقفة"]} />
            </Row>
            <div style={{ opacity: settings.vatEnabled ? 1 : 0.45, pointerEvents: settings.vatEnabled ? "auto" : "none" }}>
              <Row Icon={IGem} title="نسبة الضريبة" hint="النسبة الرسمية بالإمارات 5%">
                <Input type="number" min="0" max="100" step="0.1" suffix="%" value={settings.vatPercent ?? 5} onChange={setVal("vatPercent", num)} />
              </Row>
              <Row Icon={IconCog} title="طريقة الاحتساب" hint="المعتاد بالإمارات: السعر شامل الضريبة">
                <select className="st-input" value={settings.vatIncluded ? "included" : "added"} onChange={(e) => set("vatIncluded")(e.target.value === "included")}>
                  <option value="included">السعر شامل الضريبة</option>
                  <option value="added">تنضاف فوق السعر</option>
                </select>
              </Row>
              <Note>
                مثال: منتج بـ 100 درهم ←{" "}
                {settings.vatIncluded
                  ? <>منها <NumberFlow value={(100 * p) / (100 + p)} format={fmt2} locales="en-US" /> درهم ضريبة</>
                  : <>100 + <NumberFlow value={p} format={fmt2} locales="en-US" /> ضريبة = <NumberFlow value={100 + p} format={fmt2} locales="en-US" /> درهم</>}
              </Note>
            </div>
          </>);
        }
        return (<>
          <Row Icon={IGift} title="حد الشحن المجاني" hint="أي طلب فوق هالمبلغ شحنه مجاني">
            <Input type="number" min="0" suffix="درهم" value={settings.freeShipThreshold ?? 200} onChange={setVal("freeShipThreshold", num)} />
          </Row>
          <Row Icon={IconTruck} title="رسوم التوصيل" hint="للطلبات اللي تحت حد الشحن المجاني">
            <Input type="number" min="0" suffix="درهم" value={settings.shippingFee ?? 15} onChange={setVal("shippingFee", num)} />
          </Row>
          <Row Icon={IBox} title="الحد الأدنى للطلب" hint="خلّيه 0 إذا ما بدك حد أدنى">
            <Input type="number" min="0" suffix="درهم" value={settings.minOrderAmount ?? 0} onChange={setVal("minOrderAmount", num)} />
          </Row>
          <Row Icon={IWhatsApp} title="«اطلب عبر واتساب» بالسلة" hint="بيبعتلك السلة كرسالة جاهزة. الطلب بتكمّله إنت مع الزبون">
            <Switch checked={settings.whatsappOrderEnabled !== false} onChange={set("whatsappOrderEnabled")} label={["ظاهر", "مخفي"]} />
          </Row>
        </>);

      case "loyalty":
        return (<>
          <Row Icon={IconStar} title="نظام النقاط" hint="الزبون بيجمع نقاط مع كل طلب وبيستبدلها بخصم">
            <Switch checked={settings.pointsEnabled} onChange={set("pointsEnabled")} label={["مفعّل", "متوقف"]} />
          </Row>
          <div style={{ opacity: settings.pointsEnabled ? 1 : 0.45, pointerEvents: settings.pointsEnabled ? "auto" : "none" }}>
            <Row Icon={IGem} title="نقاط لكل درهم" hint="مثلاً 1 يعني كل درهم = نقطة">
              <Input type="number" min="0" step="0.1" suffix="نقطة" value={settings.pointsPerAED ?? 1} onChange={setVal("pointsPerAED", num)} />
            </Row>
            <Row Icon={IconTag} title="نقاط الاستبدال" hint="كم نقطة لازم يجمع ليستبدل">
              <Input type="number" min="1" suffix="نقطة" value={settings.pointsRedeemRate ?? 100} onChange={setVal("pointsRedeemRate", (v) => Number(v) || 1)} />
            </Row>
            <Row Icon={IGift} title="قيمة الخصم" hint="الخصم مقابل نقاط الاستبدال">
              <Input type="number" min="0" step="0.5" suffix="درهم" value={settings.pointsRedeemValue ?? 10} onChange={setVal("pointsRedeemValue", num)} />
            </Row>
            <Note>طلب بـ 150 درهم بيربح <NumberFlow value={Math.floor(150 * (settings.pointsPerAED || 0))} locales="en-US" /> نقطة · كل {settings.pointsRedeemRate || 0} نقطة = {settings.pointsRedeemValue || 0} درهم خصم</Note>
          </div>
          <Row Icon={IGift} title="ادعُ صديق" hint="الصديق وصاحب الدعوة بياخدوا نقاط لما يوصل أول طلب للصديق">
            <Switch checked={settings.referralEnabled !== false} onChange={set("referralEnabled")} label={["مفعّل", "متوقف"]} />
          </Row>
          <Row Icon={IconStar} title="نقاط الدعوة" hint="لكل واحد منهم">
            <Input type="number" min="0" suffix="نقطة" value={settings.referralPoints ?? 200} onChange={setVal("referralPoints", num)} />
          </Row>
        </>);

      case "home":
        return <HomeSettings settings={settings} setSettings={setSettings} curTab={curTab} ui={{ Row, Switch, Input, Note }} />;

      case "email":
        return <EmailSettings settings={settings} setSettings={setSettings} curTab={curTab} ui={{ Row, Switch, Input, Note }} />;

      case "payments":
        return (<>
          <Row Icon={IGift} title="الدفع عند الاستلام" hint="الزبون بيدفع كاش أو بطاقة للمندوب">
            <Switch checked={settings.cashEnabled !== false} onChange={set("cashEnabled")} label={["ظاهر", "مخفي"]} />
          </Row>
          <Row Icon={IconReceipt} title="تحويل بنكي" hint="الزبون بيحوّل وبيكتب رقم المرجع">
            <Switch checked={settings.bankEnabled !== false} onChange={set("bankEnabled")} label={["ظاهر", "مخفي"]} />
          </Row>
          <div style={{ opacity: settings.bankEnabled !== false ? 1 : 0.45, pointerEvents: settings.bankEnabled !== false ? "auto" : "none" }}>
            <Row Icon={IconStore} title="بيانات الحساب البنكي" hint="بتظهر بالسلة لما يختار تحويل، وبإيميل الفاتورة">
              <textarea className="st-input" rows={4} style={{ height: "auto", padding: 12, direction: "ltr", textAlign: "left", resize: "vertical" }}
                placeholder={"Bank: Emirates NBD\nName: KASHKHA TRADING\nIBAN: AE07 0331 2345 6789 0123 456"}
                value={settings.bankDetails || ""} onChange={setVal("bankDetails")} />
            </Row>
          </div>
          <Row Icon={IGem} title="الدفع بالبطاقة و Apple Pay" hint="عن طريق Stripe">
            <span className="st-row-hint" style={{ margin: 0 }}>بيظهر لحاله لما تنضاف مفاتيح Stripe على السيرفر.</span>
          </Row>
          {settings.cashEnabled === false && settings.bankEnabled === false && (
            <Note>انتبه: سكّرت الكاش والتحويل. إذا Stripe مش مربوط، الزباين ما رح يقدروا يطلبوا.</Note>
          )}
        </>);

      case "pages":
        return <div className="st-embed"><StorePagesEditor settings={settings} setSettings={setSettings} /></div>;

      case "pixels":
        return (<>
          <Note>الصق الـ ID بس، بدون روابط أو أكواد. الكود بيتحمّل تلقائياً للزوار.</Note>
          <Row Icon={IconChart} title="Meta Pixel" hint="Meta Business ← Events Manager">
            <Input ltr placeholder="1234567890123456" value={settings.fbPixelId || ""} onChange={setVal("fbPixelId", (v) => v.trim())} />
          </Row>
          <Row Icon={IconChart} title="Google Analytics (GA4)" hint="Admin ← Data Streams">
            <Input ltr placeholder="G-XXXXXXXXXX" value={settings.gaMeasurementId || ""} onChange={setVal("gaMeasurementId", (v) => v.trim())} />
          </Row>
          <Row Icon={IconChart} title="TikTok Pixel" hint="TikTok Ads Manager ← Assets ← Events">
            <Input ltr placeholder="ABCDEFGHIJ1234567890" value={settings.tiktokPixelId || ""} onChange={setVal("tiktokPixelId", (v) => v.trim())} />
          </Row>
        </>);

      case "notify":
        if (curTab === "whatsapp") return (<>
          <Note>بتحتاج حساب WhatsApp Business وتطبيق على developers.facebook.com.</Note>
          <Row Icon={ILockLike} title="Access Token" hint="من تطبيق واتساب على Meta">
            <Input ltr placeholder="EAAxxxx…" value={settings.waCloudToken || ""} onChange={setVal("waCloudToken", (v) => v.trim())} />
          </Row>
          <Row Icon={IPhone} title="Phone Number ID" hint="رقم تعريف خط الإرسال">
            <Input ltr placeholder="123456789012345" value={settings.waCloudPhoneId || ""} onChange={setVal("waCloudPhoneId", (v) => v.trim())} />
          </Row>
          <Row Icon={IWhatsApp} title="رقمك" hint="الرقم اللي بتوصله الإشعارات، مع 971">
            <Input ltr placeholder="971585446473" value={settings.waAdminPhone || ""} onChange={setVal("waAdminPhone", (v) => v.trim())} />
          </Row>
        </>);
        if (curTab === "webhook") return (<>
          <Row Icon={IconShare} title="Webhook URL" hint="كل طلب بيوصل كـ JSON. بيشتغل مع Zapier و Make و n8n">
            <Input ltr placeholder="https://hooks.zapier.com/…" value={settings.adminWebhookUrl || ""} onChange={setVal("adminWebhookUrl", (v) => v.trim())} />
          </Row>
        </>);
        return (<>
          <Note>الأسهل: افتح تيليغرام، روح على @BotFather، اعمل بوت وخود التوكن. ابعت رسالة للبوت وبعدين خود الـ Chat ID.</Note>
          <Row Icon={ILockLike} title="Bot Token" hint="من @BotFather">
            <Input ltr placeholder="1234567890:ABC-DEF…" value={settings.telegramBotToken || ""} onChange={setVal("telegramBotToken", (v) => v.trim())} />
          </Row>
          <Row Icon={IBell} title="Chat ID" hint="المحادثة اللي بتوصلها الإشعارات">
            <Input ltr placeholder="123456789" value={settings.telegramChatId || ""} onChange={setVal("telegramChatId", (v) => v.trim())} />
          </Row>
        </>);

      case "errors":   return <div className="st-embed"><ClientErrorsCard /></div>;
      case "backup":   return <div className="st-embed"><BackupCard /></div>;
      case "security": return <div className="st-embed"><AdminPasswordCard /></div>;
      case "danger":
        return (<>
          {dangerRow("حذف كل المنتجات", "رح تنحذف كل المنتجات من المتجر نهائياً", products.length,
            "/api/products/delete-all", refreshProducts)}
          {dangerRow("حذف كل الأقسام", "المنتجات المرتبطة ما رح تظهر بصفحات الأقسام", categories.length,
            "/api/categories/delete-all", refreshCategories)}
        </>);
      default: return null;
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="st">
        {/* ── side list ── */}
        <aside className="st-nav">
          <div className="st-search">
            <ISearch size={15} />
            <input placeholder="ابحث بالإعدادات…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          {SECTIONS.map((s, i) => {
            if (s.group) return <div key={i} className="st-group">{s.group}</div>;
            if (matches && !matches.has(s.id)) return null;
            const Ic = s.Icon;
            return (
              <button key={s.id} className={`st-item${s.id === sec.id ? " is-on" : ""}${s.danger ? " is-danger" : ""}`}
                onClick={() => { setActive(s.id); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                {s.id === sec.id && <motion.span layoutId="st-nav-pill" className="st-pill" transition={{ type: "spring", stiffness: 420, damping: 38 }} />}
                <Ic size={17} /><span>{s.label}</span>
              </button>
            );
          })}
          {matches && matches.size === 0 && <div className="st-empty">ما في نتائج</div>}
          <button className="st-wizard" onClick={() => setShowWizard(true)}><IconCog size={15} /> معالج الإعداد السريع</button>
        </aside>

        {/* ── content ── */}
        <motion.section className="st-main" key={sec.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: EASE }}>
          <div className="st-status">
            <motion.span className="st-status-dot" animate={{ backgroundColor: saveDot }} transition={{ duration: 0.35, ease: EASE }} />
            <div style={{ flex: 1 }}>
              <div className="st-status-title">{saveLabel}</div>
              <div className="st-status-sub">كل تغيير بينحفظ لحاله بعد ثانية.</div>
            </div>
            <button className="st-btn-line" onClick={handleSaveSettings}>{autoSaveState === "saved" ? <><ICheck size={14} /> محفوظ</> : "احفظ الآن"}</button>
          </div>

          <h1 className={`st-h1${sec.danger ? " is-danger" : ""}`}>{sec.label}</h1>
          <p className="st-desc">{sec.desc}</p>

          {sec.tabs && (
            <div className="st-tabs" role="tablist">
              {sec.tabs.map(([k, l]) => (
                <button key={k} role="tab" aria-selected={curTab === k} className={curTab === k ? "is-on" : ""}
                  onClick={() => setTab((t) => ({ ...t, [sec.id]: k }))}>
                  {l}
                  {curTab === k && <motion.span layoutId="st-tab-bar" className="st-tab-bar" transition={{ type: "spring", stiffness: 500, damping: 42 }} />}
                </button>
              ))}
            </div>
          )}

          <motion.div className="st-rows" key={`${sec.id}-${curTab}`} initial="hidden" animate="show" variants={rowsIn}>{body()}</motion.div>
        </motion.section>
      </div>

      <DangerConfirm
        open={!!dangerModal}
        title={dangerModal?.title || ""}
        message={dangerModal?.message || ""}
        requiredText={dangerModal?.requiredText || "حذف"}
        passwordMode={!!dangerModal?.passwordMode}
        error={dangerModal?.error || ""}
        busy={!!dangerModal?.busy}
        onCancel={() => !dangerModal?.busy && setDangerModal(null)}
        onConfirm={(pw) => dangerModal?.onConfirm?.(pw)}
      />

      <style>{ST_CSS}</style>
    </MotionConfig>
  );
}

/* Lock-ish icon for secrets/tokens (reuse the admin lock at row size). */
const ILockLike = (p) => <IconLock {...p} />;

const ST_CSS = `
.st { display: grid; grid-template-columns: 230px minmax(0, 1fr); gap: 0; align-items: start; background: #fff; border: 1px solid #ECE9E4; border-radius: 3px; overflow: hidden; min-height: 70vh; animation: fadeUp .35s cubic-bezier(.22,1,.36,1) both; font-family: var(--font-body); }
.st-nav { position: sticky; top: 0; align-self: stretch; border-inline-end: 1px solid #ECE9E4; padding: 16px 12px; display: flex; flex-direction: column; gap: 2px; background: #fff; }
.st-search { display: flex; align-items: center; gap: 8px; background: #F6F5F2; border: 1px solid #ECE9E4; border-radius: 3px; padding: 0 10px; color: #8A857D; margin-bottom: 10px; }
.st-search input { flex: 1; border: none; background: transparent; outline: none; padding: 9px 0; font-size: 13px; font-family: inherit; color: #141414; }
.st-search input:focus { box-shadow: none !important; }
.st-group { font-size: 11px; color: #A19B92; padding: 14px 10px 6px; letter-spacing: .02em; }
.st-item { display: flex; align-items: center; gap: 12px; width: 100%; padding: 9px 12px; border: none; background: transparent; border-radius: 3px; cursor: pointer; font-family: inherit; font-size: 14px; color: #2B2926; text-align: start; transition: background .15s; }
.st-item svg { color: #6B665F; flex-shrink: 0; }
.st-item:hover { background: #F6F5F2; }
.st-item { position: relative; isolation: isolate; }
.st-item.is-on { color: #141414; font-weight: 600; }
.st-item.is-on svg { color: #141414; }
.st-pill { position: absolute; inset: 0; background: #F0EEEA; border-radius: 3px; z-index: -1; }
.st-item.is-danger, .st-item.is-danger svg { color: #A8392B; }
.st-empty { font-size: 12px; color: #A19B92; padding: 8px 12px; }
.st-wizard { margin-top: auto; display: flex; align-items: center; gap: 8px; justify-content: center; padding: 10px; border: 1px dashed #D9D4CC; background: transparent; border-radius: 3px; font-family: inherit; font-size: 12px; color: #6B665F; cursor: pointer; margin-top: 20px; }
.st-wizard:hover { border-color: #141414; color: #141414; }

.st-main { padding: 24px clamp(20px, 3vw, 40px) 48px; min-width: 0; }
.st-status { display: flex; align-items: center; gap: 14px; border: 1px solid #ECE9E4; border-radius: 3px; padding: 14px 18px; background: #FBFAF8; }
.st-status-dot { width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0; box-shadow: 0 0 0 4px rgba(0,0,0,.04); }
.st-status-title { font-size: 14px; font-weight: 600; color: #141414; }
.st-status-sub { font-size: 12px; color: #8A857D; margin-top: 2px; }
.st-btn-line { display: inline-flex; align-items: center; gap: 6px; background: #fff; border: 1px solid #D9D4CC; color: #141414; border-radius: 3px; padding: 8px 14px; font-size: 13px; font-family: inherit; cursor: pointer; }
.st-btn-line:hover { border-color: #141414; }

.st-h1 { font-size: 26px; font-weight: 700; color: #141414; margin: 36px 0 6px; letter-spacing: -.01em; }
.st-h1.is-danger { color: #A8392B; }
.st-desc { font-size: 14px; color: #8A857D; margin: 0 0 8px; }
.st-tabs { display: flex; gap: 28px; border-bottom: 1px solid #ECE9E4; margin: 24px 0 4px; overflow-x: auto; scrollbar-width: none; }
.st-tabs button { position: relative; background: none; border: none; padding: 0 0 12px; font-family: inherit; font-size: 14px; font-weight: 600; color: #A19B92; cursor: pointer; border-bottom: 2px solid transparent; margin-bottom: -1px; white-space: nowrap; transition: color .2s cubic-bezier(.22,1,.36,1); }
.st-tabs button:hover { color: #141414; }
.st-tabs button.is-on { color: #141414; }
.st-tab-bar { position: absolute; left: 0; right: 0; bottom: -2px; height: 2px; background: #141414; border-radius: 2px; }

.st-rows { max-width: 820px; }
.st-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 32px; align-items: center; padding: 22px 0; border-bottom: 1px solid #F0EEEA; }
.st-row:last-child { border-bottom: none; }
.st-row-label { display: flex; gap: 12px; align-items: flex-start; }
.st-row-ic { color: #3A3733; display: flex; margin-top: 2px; flex-shrink: 0; }
.st-row-title { font-size: 15px; font-weight: 600; color: #141414; }
.st-row-hint { font-size: 12.5px; color: #8A857D; margin-top: 4px; line-height: 1.6; }
.st-row-ctrl { min-width: 0; }
.st-input-wrap { position: relative; display: flex; align-items: center; }
.st-input { width: 100%; height: 42px; padding: 0 12px; border: 1px solid #E3DFD8; border-radius: 3px; font-size: 14px; font-family: inherit; color: #141414; background: #fff; outline: none; transition: border-color .15s, box-shadow .15s; }
.st-input:hover { border-color: #CFC9BF; }
.st-input:focus { border-color: #141414 !important; box-shadow: 0 0 0 3px rgba(20,20,20,.06) !important; }
.st-input-wrap .st-input:not(:only-child) { padding-inline-end: 56px; }
.st-suffix { position: absolute; inset-inline-end: 12px; font-size: 12px; color: #8A857D; pointer-events: none; }
.st-preview { margin-top: 8px; background: #EFEBE4; color: #5C5751; border-radius: 3px; padding: 7px 12px; font-size: 12px; text-align: center; }
.st-note { background: #FBFAF8; border: 1px solid #F0EEEA; border-radius: 3px; padding: 12px 16px; font-size: 13px; color: #5C5751; line-height: 1.7; margin: 18px 0 4px; }
.st-embed { padding-top: 20px; }

.st-switch { display: inline-flex; align-items: center; gap: 10px; cursor: pointer; user-select: none; }
.st-switch input { position: absolute; opacity: 0; width: 0; height: 0; }
.st-switch-track { width: 40px; height: 22px; border-radius: 999px; background: #DAD5CD; position: relative; transition: background .3s cubic-bezier(.22,1,.36,1); flex-shrink: 0; }
.st-switch-dot { position: absolute; top: 3px; inset-inline-start: 3px; width: 16px; height: 16px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.2); transition: transform .45s cubic-bezier(.34,1.56,.64,1); }
.st-switch input:checked + .st-switch-track { background: #141414; }
.st-switch input:checked + .st-switch-track .st-switch-dot { transform: translateX(18px); }
[dir="rtl"] .st-switch input:checked + .st-switch-track .st-switch-dot, .st[dir="rtl"] .st-switch input:checked + .st-switch-track .st-switch-dot { transform: translateX(-18px); }
.st-switch input:focus-visible + .st-switch-track { outline: 2px solid #141414; outline-offset: 2px; }
.st-switch-label { font-size: 13px; color: #5C5751; }

.st-btn-danger { background: #fff; color: #A8392B; border: 1px solid #E8C4BC; border-radius: 3px; padding: 9px 16px; font-size: 13px; font-family: inherit; cursor: pointer; }
.st-btn-danger:hover:not(:disabled) { background: #A8392B; color: #fff; border-color: #A8392B; }
.st-btn-danger:disabled { opacity: .4; cursor: not-allowed; }

@media (max-width: 900px) {
  .st { grid-template-columns: 1fr; }
  .st-nav { position: relative; flex-direction: row; flex-wrap: nowrap; overflow-x: auto; border-inline-end: none; border-bottom: 1px solid #ECE9E4; padding: 10px; gap: 4px; scrollbar-width: none; }
  .st-search, .st-group, .st-wizard { display: none; }
  .st-item { width: auto; white-space: nowrap; padding: 8px 12px; }
  .st-row { grid-template-columns: 1fr; gap: 12px; padding: 18px 0; }
  .st-h1 { margin-top: 24px; font-size: 22px; }
}
`;
