import React, { useState } from "react";
import { isConfigured as cloudinaryReady, uploadToCloudinary, compressImage } from "../../utils/cloudinary";
import { PERK_ICONS, perksFrom } from "../../content/homePerks";
import { IconTag, IconStore } from "./icons";
import { IGift, IStar, IBox, IEye } from "../../components/ui/icons";

/* One image setting: preview, upload (Cloudinary), paste a link, remove. */
function ImageField({ value, onChange, ratio = "16 / 11", Input }) {
  const [busy, setBusy] = useState(false);
  const upload = async (file) => {
    if (!file) return;
    setBusy(true);
    try {
      const small = await compressImage(file, 2000, 0.85).catch(() => file);
      onChange(await uploadToCloudinary(small));
    } catch (e) { alert(e.message || "ما زبط الرفع"); }
    finally { setBusy(false); }
  };
  return (
    <div className="hs-img">
      <div className="hs-img-prev" style={{ aspectRatio: ratio }}>
        {value ? <img src={value} alt="" /> : <span>ما في صورة</span>}
      </div>
      <div className="hs-img-tools">
        {cloudinaryReady() ? (
          <label className="st-btn-line">
            {busy ? "جاري الرفع…" : value ? "غيّر الصورة" : "ارفع صورة"}
            <input type="file" accept="image/*" hidden disabled={busy} onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
        ) : null}
        {value && <button type="button" className="st-btn-line" onClick={() => onChange("")}>شيل الصورة</button>}
      </div>
      <Input ltr placeholder="أو الصق رابط صورة https://…" value={value || ""} onChange={(e) => onChange(e.target.value.trim())} />
    </div>
  );
}

/*
 * Settings → Home page. Images, hero wording,
 * the four perks under the hero, and which rows appear on the home page.
 * Rendered inside SettingsTab, which passes its row components.
 */

const ICON_LABELS = {
  truck: "شاحنة", gem: "جوهرة", return: "إرجاع", shield: "درع", gift: "هدية",
  star: "نجمة", clock: "ساعة", phone: "هاتف", tag: "سعر", whatsapp: "واتساب",
};

export default function HomeSettings({ settings, setSettings, curTab, ui }) {
  const { Row, Switch, Input, Note } = ui;
  const set = (k) => (v) => setSettings((s) => ({ ...s, [k]: v }));
  const setVal = (k) => (e) => set(k)(e.target.value);

  if (curTab === "images") return (<>
    <Note>صور بدون كتابة ولا لوغو، لأن النص بيكتبه الموقع. الصورة الأولى بتطلع بأول شريحة فوق، وصورة الباقة بتطلع بشريحة الباقة وبالبانر تبعها.</Note>
    <Row Icon={IconStore} title="صورة الواجهة" hint="عريضة، حوالي 16:11. بتطلع جنب العنوان الكبير">
      <ImageField value={settings.homeHeroImage} onChange={set("homeHeroImage")} Input={Input} />
    </Row>
    <Row Icon={IconStore} title="صورة الواجهة للوضع الغامق" hint="اختياري. فاضي = بتطلع نفس الصورة الأولى">
      <ImageField value={settings.homeHeroImageDark} onChange={set("homeHeroImageDark")} Input={Input} />
    </Row>
    <Row Icon={IGift} title="صورة «اصنع باقتك»" hint="حوالي 4:3. فاضي = بيطلع مربع فيه نسبة الخصم">
      <ImageField value={settings.homeBundleImage} onChange={set("homeBundleImage")} ratio="4 / 3" Input={Input} />
    </Row>
    {!cloudinaryReady() && <Note>رفع الصور مش مفعّل على هالنسخة. الصق رابط الصورة بدالو.</Note>}
    <Note>صور الأقسام بترفعها من «إدارة الأقسام».</Note>
    <style>{HS_CSS}</style>
  </>);

  if (curTab === "perks") {
    const perks = perksFrom(settings);
    while (perks.length < 4) perks.push({ icon: "gem", title: "", sub: "", titleEn: "", subEn: "" });
    const save = (next) => set("homePerks")(JSON.stringify(next));
    const edit = (i, k, v) => save(perks.map((p, j) => (j === i ? { ...p, [k]: v } : p)));
    return (<>
      <Note>الأربع مميزات اللي تحت الصورة الكبيرة. امسح العنوان لتخفي ميزة. فاضي بالإنجليزي = بيظهر العربي.</Note>
      {perks.map((p, i) => {
        const Icon = PERK_ICONS[p.icon] || PERK_ICONS.gem;
        return (
          <div key={i} className="hs-perk">
            <div className="hs-perk-head">
              <span className="hs-perk-ic"><Icon size={20} /></span>
              <b>ميزة {i + 1}</b>
              <select className="st-input hs-icon-sel" value={p.icon} onChange={(e) => edit(i, "icon", e.target.value)}>
                {Object.keys(PERK_ICONS).map((k) => <option key={k} value={k}>{ICON_LABELS[k] || k}</option>)}
              </select>
            </div>
            <div className="hs-grid">
              <Input placeholder="العنوان" value={p.title || ""} onChange={(e) => edit(i, "title", e.target.value)} />
              <Input placeholder="سطر صغير تحته" value={p.sub || ""} onChange={(e) => edit(i, "sub", e.target.value)} />
              <Input ltr placeholder="Title (English)" value={p.titleEn || ""} onChange={(e) => edit(i, "titleEn", e.target.value)} />
              <Input ltr placeholder="Subtitle (English)" value={p.subEn || ""} onChange={(e) => edit(i, "subEn", e.target.value)} />
            </div>
          </div>
        );
      })}
      <button type="button" className="st-btn-line" style={{ marginTop: 14 }} onClick={() => set("homePerks")("")}>رجّع النصوص الافتراضية</button>
      <style>{HS_CSS}</style>
    </>);
  }

  if (curTab === "sections") return (<>
    <Row Icon={IconTag} title="العروض" hint="شريط العرض المحدود وقسم المنتجات المخفّضة">
      <Switch checked={settings.homeShowSale !== false} onChange={set("homeShowSale")} label={["ظاهر", "مخفي"]} />
    </Row>
    <Row Icon={IGift} title="اعمل باقتك" hint="مخفي افتراضياً. لما يكون ظاهر: بانر الرئيسية، شريحة الهيرو، وروابط الموقع">
      <Switch checked={settings.showBundles === true} onChange={set("showBundles")} label={["ظاهر", "مخفي"]} />
    </Row>
    <Row Icon={IGift} title="نقاط الولاء" hint="مخفي افتراضياً. لما يكون ظاهر: الزبون يشوف رصيد نقاطه، ويستبدلها بالسلة. النقاط تنحسب وتنضاف بالطلبات حتى لو مخفية">
      <Switch checked={settings.showLoyalty === true} onChange={set("showLoyalty")} label={["ظاهر", "مخفي"]} />
    </Row>
    <Row Icon={IBox} title="وصل حديثاً" hint="آخر المنتجات اللي ضفتها">
      <Switch checked={settings.homeShowNew !== false} onChange={set("homeShowNew")} label={["ظاهر", "مخفي"]} />
    </Row>
    <Row Icon={IEye} title="شفتهن مؤخراً" hint="كل زبون بيشوف المنتجات اللي فتحها قبل">
      <Switch checked={settings.homeShowRecent !== false} onChange={set("homeShowRecent")} label={["ظاهر", "مخفي"]} />
    </Row>
    <Note>الشرائح بأعلى الصفحة بتعرض كمان لحد 3 منتجات مميزة (★). علّم المنتج «مميز» من صفحة المنتجات ليطلع فيها.</Note>
  </>);

  // "texts" tab
  return (<>
    <Note>نص أول شريحة بأعلى الصفحة الرئيسية. بعدها بتتبدّل الشرائح بين الباقة والمنتجات المميزة.</Note>
    <Row Icon={IconStore} title="العنوان الكبير" hint="فاضي = «الأناقة في بساطتها»">
      <Input value={settings.homeHeroTitle || ""} onChange={setVal("homeHeroTitle")} />
    </Row>
    <Row Icon={IconStore} title="العنوان بالإنجليزي">
      <Input ltr value={settings.homeHeroTitleEn || ""} onChange={setVal("homeHeroTitleEn")} />
    </Row>
    <Row Icon={IStar} title="السطر تحت العنوان">
      <Input value={settings.homeHeroText || ""} onChange={setVal("homeHeroText")} />
    </Row>
    <Row Icon={IStar} title="السطر بالإنجليزي">
      <Input ltr value={settings.homeHeroTextEn || ""} onChange={setVal("homeHeroTextEn")} />
    </Row>
  </>);
}

const HS_CSS = `
.hs-perk { border: 1px solid #ECE9E4; border-radius: 3px; padding: 16px; margin-top: 14px; }
.hs-perk-head { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; }
.hs-perk-head b { font-size: 14px; flex: 1; }
.hs-perk-ic { width: 36px; height: 36px; border-radius: 3px; background: #F6F5F2; display: inline-flex; align-items: center; justify-content: center; color: #141414; }
.hs-icon-sel { width: 140px !important; height: 36px !important; }
.hs-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
@media (max-width: 640px) { .hs-grid { grid-template-columns: 1fr; } }
.hs-img { display: grid; gap: 8px; width: 100%; max-width: 420px; }
.hs-img-prev { width: 100%; border: 1px solid #ECE9E4; border-radius: 3px; background: #F6F5F2; overflow: hidden; display: flex; align-items: center; justify-content: center; color: #8A857D; font-size: 12px; }
.hs-img-prev img { width: 100%; height: 100%; object-fit: cover; display: block; }
.hs-img-tools { display: flex; gap: 8px; flex-wrap: wrap; }
`;
