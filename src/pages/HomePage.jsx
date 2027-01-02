import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { slugify, catName, prodName, fmtPrice } from "../Theme";
import { useLang } from "../context/LanguageContext";
import { useTheme } from "../context/ThemeContext";
import { useCategories } from "../hooks/useCategories";
import { useProducts } from "../hooks/useProducts";
import { useRatingsSummary } from "../hooks/useRatings";
import { useSettings } from "../hooks/useSettings";
import { getRecentlyViewed } from "../utils/recentlyViewed";
import { cldOptimize, realImages, isPlaceholderImg } from "../utils/cloudinary";
import HeroSlider from "../components/HeroSlider";
import { motion } from "motion/react";
import FlashSaleBanner from "../components/FlashSaleBanner";
import ProductCard, { ProductGrid } from "../components/ProductCard";
import { AnnouncementBar, SiteHeader, SiteFooter } from "../components/SiteChrome";
import { IGem } from "../components/ui/icons";
import { PERK_ICONS, perksFrom } from "../content/homePerks";

// Each home section rises and fades in once, as it scrolls into view.
const revealSec = {
  initial: { opacity: 0, y: 24 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.15 },
  transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] },
};

// Same tiers as the bundle page.
const BUNDLE_TIERS = [["2", 10], ["3", 15], ["4", 20]];

function SectionHead({ title, sub, to, cta }) {
  return (
    <div className="sec-head reveal">
      <div>
        <h2 className="sec-title">{title}</h2>
        {sub && <p className="sec-sub">{sub}</p>}
      </div>
      {to && <Link to={to} className="btn-line btn-sm">{cta}</Link>}
    </div>
  );
}

export default function HomePage() {
  const { lang } = useLang();
  const { theme } = useTheme();
  const ar = lang === "ar";
  const { categories: rawCats } = useCategories();
  const cats = rawCats
    .filter((c) => c?.name && !c.hidden)
    .sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
  const { products: allProds } = useProducts({ showcase: true });
  const ratings = useRatingsSummary();
  const rate = (id) => ({ stars: Number(ratings[String(id)]?.avg || 0), count: Number(ratings[String(id)]?.count || 0) });
  const { settings } = useSettings();
  const show = (k) => settings[k] !== false;
  const showBundles = settings.showBundles === true; // off unless the owner turns it on
  const perks = perksFrom(settings);
  const [recentIds, setRecentIds] = useState([]);
  useEffect(() => { setRecentIds(getRecentlyViewed().map((p) => String(p.id))); }, []);

  const visible = allProds.filter((p) => !p.hidden);
  const featured = visible.filter((p) => p.featured || (p.badges || []).some((b) => /جديد|مميز|featured/i.test(b))).slice(0, 8);
  const sale = visible.filter((p) => Number(p.oldPrice) > Number(p.price)).slice(0, 8);
  const newest = [...visible].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)).slice(0, 8);
  const byId = new Map(visible.map((p) => [String(p.id), p]));
  const recent = recentIds.map((id) => byId.get(id)).filter(Boolean).slice(0, 8);
  const newIn = newest.filter((p) => !featured.includes(p)).slice(0, 8);
  const catHref = (c) => `/category/${encodeURIComponent(slugify(c.name || c.nameEn))}`;
  const maxSave = BUNDLE_TIERS[BUNDLE_TIERS.length - 1][1];

  /* ── Hero slides: the store's own slide, then the bundle, then up to 3 picked products ── */
  const heroImg = (theme === "dark" && settings.homeHeroImageDark) || settings.homeHeroImage;
  const bundleImg = settings.homeBundleImage;
  const shop = { to: "/search?q=", label: ar ? "تسوّق الآن" : "Shop now" };
  const build = { to: "/bundle", label: ar ? "اصنع باقتك" : "Build a bundle" };
  const slides = [{
    key: "store",
    eyebrow: ar ? "مجموعة هالموسم" : "This season",
    title: (ar ? settings.homeHeroTitle : settings.homeHeroTitleEn) || (ar ? "الأناقة في بساطتها" : "Quiet luxury for every day"),
    text: (ar ? settings.homeHeroText : settings.homeHeroTextEn) || (ar ? "منتجات مختارة بعناية من كل الأقسام، وتوصيل سريع لكل الإمارات." : "Carefully chosen products from every category, with fast delivery across the UAE."),
    image: heroImg ? cldOptimize(heroImg, { w: 1400 }) : "",
    primary: shop, secondary: showBundles ? build : null,
  }];
  if (showBundles) slides.push({
    key: "bundle", dark: true,
    eyebrow: ar ? "باقات التوفير" : "Bundle savings",
    title: ar ? `اختار من 2 لـ 4 منتجات ووفّر لحد ${maxSave}%` : `Pick 2–4 products and save up to ${maxSave}%`,
    text: ar ? "جمّع هداياك أو أغراضك بباقة وحدة، والخصم بيطلع لحاله." : "Put your gifts or essentials in one bundle; the discount applies automatically.",
    image: bundleImg ? cldOptimize(bundleImg, { w: 1400 }) : "",
    primary: build, secondary: shop,
  });
  const seen = new Set();
  [...featured, ...sale].filter((p) => realImages(p).length && !seen.has(p.id) && seen.add(p.id)).slice(0, 3).forEach((p) => {
    const pct = Number(p.oldPrice) > Number(p.price) ? Math.round(100 - (p.price / p.oldPrice) * 100) : 0;
    slides.push({
      key: `p${p.id}`,
      eyebrow: pct ? (ar ? `خصم ${pct}% لفترة محدودة` : `${pct}% off, limited time`) : (ar ? "اخترناه إلك" : "Our pick"),
      title: prodName(p),
      text: pct ? `${fmtPrice(p.price)} · ${ar ? "بدل" : "was"} ${fmtPrice(p.oldPrice)}` : fmtPrice(p.price),
      image: cldOptimize(realImages(p)[0], { w: 1200, h: 825 }),
      primary: { to: `/product/${p.id}`, label: ar ? "شوف المنتج" : "View product" }, secondary: shop,
    });
  });

  return (
    <div className="hp-root" dir={ar ? "rtl" : "ltr"} style={{ color: "var(--text)", minHeight: "100vh" }}>
      <AnnouncementBar />
      <SiteHeader />

      <HeroSlider slides={slides} lang={lang} />

      {/* Real products right after the hero: featured, or newest when nothing is featured */}
      {(featured.length > 0 || newest.length > 0) && (
        <motion.section {...revealSec} className="hp-wrap hp-sec">
          <SectionHead
            title={featured.length ? (ar ? "الأكثر طلباً" : "Featured") : (ar ? "وصل حديثاً" : "New in")}
            sub={featured.length ? (ar ? "مختارات زباينّا" : "Our customers' favourites") : (ar ? "آخر الإضافات" : "Latest additions")}
            to="/search?q=" cta={ar ? "عرض الكل" : "View all"} />
          <ProductGrid>{(featured.length ? featured : newest).map((p, i) => <ProductCard key={p.id} p={p} idx={i} rating={rate(p.id)} showCategory />)}</ProductGrid>
        </motion.section>
      )}

      {/* Perks */}
      <div className="hp-perks-band">
        <div className="hp-wrap hp-perks">
          {perks.map((p, i) => {
            const Icon = PERK_ICONS[p.icon] || IGem;
            return (
              <div key={i} className="hp-perk">
                <span className="hp-perk-ic"><Icon size={18} sw={1.5} /></span>
                <div><b>{(!ar && p.titleEn) || p.title}</b>{(p.sub || p.subEn) && <span>{(!ar && p.subEn) || p.sub}</span>}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Sale */}
      {show("homeShowSale") && sale.length > 0 && (<>
        <FlashSaleBanner lang={lang} ctaHref="/search?q=" />
        <motion.section {...revealSec} className="hp-wrap hp-sec">
          <SectionHead title={ar ? "عروض مختارة" : "Selected offers"} sub={ar ? "أسعار خاصة لفترة محدودة" : "Special prices for a limited time"} to="/search?q=" cta={ar ? "عرض الكل" : "View all"} />
          <ProductGrid>{sale.map((p, i) => <ProductCard key={p.id} p={p} idx={i} rating={rate(p.id)} showCategory />)}</ProductGrid>
        </motion.section>
      </>)}

      {/* Bundle banner */}
      {showBundles && (
        <motion.section {...revealSec} className="hp-wrap hp-sec-sm">
          <div className="hp-bundle hp-glass reveal">
            <div className="hp-bundle-copy">
              <div className="hx-eyebrow">{ar ? "وفّر أكتر" : "Save more"}</div>
              <h2 className="sec-title">{ar ? `اصنع باقتك الخاصة ووفّر لحد ${maxSave}%` : `Build your own bundle and save up to ${maxSave}%`}</h2>
              <p className="sec-sub hp-bundle-p">
                {ar ? "اختار منتجين وخود خصم 10%، 3 منتجات 15%، أو 4 منتجات 20%." : "Pick 2 products for 10% off, 3 for 15%, or 4 for 20%."}
              </p>
              <div className="hp-steps">
                {(ar ? ["اختار المنتجات", `وفّر لحد ${maxSave}%`, "أضفها للسلة"] : ["Pick products", `Save up to ${maxSave}%`, "Add to bag"]).map((s, i) => (
                  <span key={i}><b>{i + 1}</b>{s}</span>
                ))}
              </div>
              <Link to="/bundle" className="btn-ink">{ar ? "ابدأ الباقة" : "Start a bundle"}</Link>
            </div>
            {bundleImg ? (
              <div className="hp-bundle-img"><img src={cldOptimize(bundleImg, { w: 900 })} alt="" loading="lazy" /></div>
            ) : (
              <div className="hp-bundle-box">
                <div className="hp-bundle-pct">{maxSave}%</div>
                <div>{ar ? "أقصى توفير على الباقات" : "Max bundle saving"}</div>
              </div>
            )}
          </div>
        </motion.section>
      )}

      {/* Categories */}
      {cats.length > 0 && (
        <motion.section {...revealSec} className="hp-wrap hp-sec" id="categories">
          <SectionHead title={ar ? "تسوّق حسب القسم" : "Shop by category"} sub={ar ? "كل اللي بدك ياه، بمكان واحد" : "Everything you need, in one place"} />
          <div className="hp-cats">
            {cats.slice(0, 12).map((c, i) => (
              <a key={c.id || i} href={catHref(c)} onClick={(e) => { e.preventDefault(); window.location.assign(catHref(c)); }} className="hp-cat hp-glass">
                <div className="hp-cat-art">
                  {c.image && !isPlaceholderImg(c.image)
                    ? <img src={cldOptimize(c.image, { w: 500, h: 375 })} alt="" loading={i < 6 ? "eager" : "lazy"} onError={(e) => { e.currentTarget.style.display = "none"; }} />
                    : <span>{catName(c).charAt(0)}</span>}
                </div>
                <div className="hp-cat-name">{catName(c)}</div>
              </a>
            ))}
          </div>
        </motion.section>
      )}

      {/* New in — its own row when "featured" took the slot above */}
      {show("homeShowNew") && featured.length > 0 && newIn.length >= 4 && (
        <motion.section {...revealSec} className="hp-wrap hp-sec">
          <SectionHead title={ar ? "وصل حديثاً" : "New in"} sub={ar ? "آخر الإضافات" : "Latest additions"} to="/search?q=" cta={ar ? "عرض الكل" : "View all"} />
          <ProductGrid>{newIn.map((p, i) => <ProductCard key={p.id} p={p} idx={i} rating={rate(p.id)} showCategory />)}</ProductGrid>
        </motion.section>
      )}

      {/* Recently viewed — this visitor's own history */}
      {show("homeShowRecent") && recent.length >= 2 && (
        <motion.section {...revealSec} className="hp-wrap hp-sec">
          <SectionHead title={ar ? "شفتهن مؤخراً" : "Recently viewed"} />
          <ProductGrid>{recent.map((p, i) => <ProductCard key={p.id} p={p} idx={i} rating={rate(p.id)} showCategory />)}</ProductGrid>
        </motion.section>
      )}

      <SiteFooter />

      <style>{HP_CSS}</style>
    </div>
  );
}

const HP_CSS = `
.hp-wrap { max-width: 1280px; margin: 0 auto; padding-inline: 20px; }
.hp-sec { padding-block: 48px; }
.hp-sec-sm { padding-block: 28px; }

.hp-perks-band { background: var(--surface); border-bottom: 1px solid var(--line); }
.hp-perks { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; padding-block: 22px; }
.hp-perk { display: flex; align-items: flex-start; gap: 12px; }
.hp-perk-ic { width: 38px; height: 38px; border: 1px solid var(--line); border-radius: var(--radius); display: flex; align-items: center; justify-content: center; color: var(--accent); flex-shrink: 0; }
.hp-perk b { display: block; font-size: 13px; font-weight: 600; line-height: 1.4; }
.hp-perk > div > span { display: block; margin-top: 2px; font-size: 11px; line-height: 1.5; color: var(--text-2); }

.hp-bundle { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); padding: 36px; display: grid; grid-template-columns: 1.4fr .6fr; gap: 28px; align-items: center; box-shadow: var(--shadow); }
.hp-bundle-copy { display: flex; flex-direction: column; align-items: flex-start; }
.hp-bundle-p { margin: 8px 0 16px; }
.hp-steps { display: flex; flex-wrap: wrap; gap: 8px 18px; margin-bottom: 22px; font-size: 13px; color: var(--text); }
.hp-steps span { display: inline-flex; align-items: center; gap: 8px; }
.hp-steps b { width: 22px; height: 22px; border: 1px solid var(--line-strong); border-radius: var(--radius); display: inline-flex; align-items: center; justify-content: center; font-size: 11px; color: var(--accent); }
.hp-bundle-box { text-align: center; border: 1px solid var(--line); padding: 24px; border-radius: var(--radius); background: var(--surface-2); font-size: 12px; color: var(--text-2); }
.hp-bundle-pct { font-family: var(--font-display); font-size: 44px; color: var(--accent); line-height: 1; margin-bottom: 6px; }
.hp-bundle-img { aspect-ratio: 4 / 3; border: 1px solid var(--line); border-radius: var(--radius); overflow: hidden; }
.hp-bundle-img img { width: 100%; height: 100%; object-fit: cover; display: block; }
.hp-bundle:has(.hp-bundle-img) { grid-template-columns: 1fr 1fr; }

.hp-cats { display: grid; grid-template-columns: repeat(6, 1fr); gap: 14px; }
.hp-cat { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); overflow: hidden; text-align: center; color: var(--text); transition: border-color .2s, transform .2s; }
.hp-cat:hover { border-color: var(--accent); transform: translateY(-2px); }
.hp-cat-art { aspect-ratio: 4 / 3; background: var(--surface-2); display: flex; align-items: center; justify-content: center; overflow: hidden; }
.hp-cat-art img { width: 100%; height: 100%; object-fit: cover; display: block; transition: transform .8s var(--ease); }
.hp-cat:hover .hp-cat-art img { transform: scale(1.04); }
.hp-cat-art span { font-family: var(--font-display); font-size: 44px; color: var(--line-strong); }
.hp-cat-name { padding: 12px 8px; font-size: 13px; font-weight: 500; border-top: 1px solid var(--line); }

@media (max-width: 1023px) { .hp-cats { grid-template-columns: repeat(3, 1fr); } }
@media (max-width: 779px) {
  .hp-bundle, .hp-bundle:has(.hp-bundle-img) { grid-template-columns: 1fr; padding: 24px; }
  .hp-perks { grid-template-columns: 1fr 1fr; }
}
@media (max-width: 639px) {
  .hp-sec { padding-block: 36px; }
  .hp-cats { grid-template-columns: 1fr 1fr; gap: 10px; }
}

/* ── Crystal glass look ── */
.hp-root { --gl: rgba(255,255,255,.5); --gl-hi: rgba(255,255,255,.92); --gl-lo: rgba(255,255,255,.1); --gl-edge: rgba(255,255,255,.8); --gl-shadow: 0 22px 44px -22px rgba(92,48,30,.32);
  background: radial-gradient(900px 520px at 8% -8%, #f7e8dd 0%, transparent 60%), radial-gradient(760px 480px at 100% 35%, #e9d4c7 0%, transparent 60%), radial-gradient(700px 420px at 30% 100%, #f2e7dd 0%, transparent 60%), var(--bg); }
:root[data-theme="dark"] .hp-root { --gl: rgba(44,39,36,.5); --gl-hi: rgba(255,255,255,.14); --gl-lo: rgba(255,255,255,.02); --gl-edge: rgba(255,255,255,.16); --gl-shadow: 0 22px 44px -22px rgba(0,0,0,.7);
  background: radial-gradient(900px 520px at 8% -8%, #3d2d25 0%, transparent 60%), radial-gradient(760px 480px at 100% 35%, #2a211d 0%, transparent 60%), var(--bg); }

.hp-glass, .hp-root .pc {
  position: relative; isolation: isolate; overflow: hidden; border-radius: 18px;
  background: linear-gradient(145deg, var(--gl-hi) 0%, var(--gl) 42%, var(--gl-lo) 100%);
  backdrop-filter: blur(18px) saturate(170%); -webkit-backdrop-filter: blur(18px) saturate(170%);
  border: 1px solid var(--gl-edge);
  box-shadow: inset 0 1px 0 var(--gl-hi), inset 1px 0 0 rgba(255,255,255,.25), inset 0 -1px 0 rgba(0,0,0,.06), var(--gl-shadow);
  transition: transform .45s ease, box-shadow .45s ease;
}
/* bevelled edge: bright on the top-left, fading out */
.hp-glass::before, .hp-root .pc::before {
  content: ""; position: absolute; inset: 0; border-radius: inherit; padding: 1.2px; pointer-events: none; z-index: 2;
  background: linear-gradient(155deg, rgba(255,255,255,.98) 0%, rgba(255,255,255,.1) 30%, rgba(255,255,255,0) 55%, rgba(255,255,255,.55) 100%);
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor;
  mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
}
/* light sheen that sweeps across on hover */
.hp-glass::after, .hp-root .pc::after {
  content: ""; position: absolute; top: 0; bottom: 0; left: -60%; width: 45%; pointer-events: none; z-index: 3;
  background: linear-gradient(105deg, transparent 0%, rgba(255,255,255,.36) 50%, transparent 100%);
  transform: skewX(-18deg); transition: left .9s ease;
}
.hp-glass:hover, .hp-root .pc:hover {
  transform: translateY(-3px);
  box-shadow: inset 0 1px 0 var(--gl-hi), inset 1px 0 0 rgba(255,255,255,.3), inset 0 -1px 0 rgba(0,0,0,.06), 0 30px 56px -24px rgba(92,48,30,.42);
}
.hp-glass:hover::after, .hp-root .pc:hover::after { left: 130%; }

.hp-perks-band { background: var(--gl); backdrop-filter: blur(16px) saturate(160%); -webkit-backdrop-filter: blur(16px) saturate(160%); border-block: 1px solid var(--gl-edge); box-shadow: inset 0 1px 0 var(--gl-hi); }
.hp-perk-ic { background: linear-gradient(145deg, var(--gl-hi), var(--gl-lo)); border-color: var(--gl-edge); border-radius: 12px; box-shadow: inset 0 1px 0 var(--gl-hi), 0 8px 16px -10px rgba(92,48,30,.45); backdrop-filter: blur(8px); }
.hp-bundle-box { background: linear-gradient(145deg, var(--gl-hi), var(--gl-lo)); border-color: var(--gl-edge); box-shadow: inset 0 1px 0 var(--gl-hi); }
.hp-cat-art { background: transparent; }
.hp-cat-name { border-top-color: var(--gl-edge); }

@media (prefers-reduced-motion: reduce) {
  .hp-glass, .hp-root .pc, .hp-glass::after, .hp-root .pc::after { transition: none !important; }
}
`;
