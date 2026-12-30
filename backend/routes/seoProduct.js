// Server-rendered product pages for crawlers + Google Merchant feed.
//
// The store is a single-page app, so a product page's HTML has no price or
// name until JavaScript runs. Google Shopping (free listings), WhatsApp /
// Telegram / X link previews and AI search crawlers need that data in the
// HTML itself. vercel.json sends crawler user-agents for /product/:id here;
// people still get the normal app.
//
//   GET /seo/product/:id  → HTML with <title>, Open Graph tags and JSON-LD
//   GET /feed.xml         → Google Merchant Center product feed (RSS 2.0)
const router = require("express").Router();
const { pool } = require("../db");
const { siteUrl, xmlEscape } = require("./seo");
const { orDefault } = require("../lib/pricing");

const htmlEscape = (s) => String(s ?? "").replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" }[c]));
// JSON inside <script> must not be able to close the tag
const jsonForScript = (obj) => JSON.stringify(obj).replace(/</g, "\\u003c");

const RETURN_DAYS = 7; // matches the default returns page (src/content/storePages.js)

async function loadSettings() {
  const { rows } = await pool.query("SELECT data FROM settings WHERE id = 'main'");
  return rows[0]?.data || {};
}

function isVisible(p) {
  return p && p.hidden !== true && p.hidden !== "true";
}

function absImage(url, base) {
  if (!url) return `${base}/og-default.png`;
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith("data:")) return `${base}/og-default.png`; // inline images can't be shared
  return base + (url.startsWith("/") ? url : `/${url}`);
}

function plain(text, max = 5000) {
  return String(text || "").replace(/\s+/g, " ").trim().slice(0, max);
}

/** Schema.org Product JSON-LD with offer, shipping and return policy. */
function productJsonLd(p, id, { base, settings, rating }) {
  const url = `${base}/product/${encodeURIComponent(id)}`;
  const images = [p.image, ...(Array.isArray(p.images) ? p.images : [])].filter(Boolean).map((u) => absImage(u, base));
  const inStock = Number(p.stock) > 0;
  const freeOver = orDefault(settings.freeShipThreshold, 200);
  const shipFee = orDefault(settings.shippingFee, 15);
  const price = Number(p.price) || 0;

  const ld = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name || p.nameEn,
    ...(p.nameEn && p.nameEn !== p.name ? { alternateName: p.nameEn } : {}),
    description: plain(p.description || p.descriptionEn) || undefined,
    image: [...new Set(images)].slice(0, 10),
    sku: String(id),
    ...(p.brand ? { brand: { "@type": "Brand", name: p.brand } } : {}),
    ...(p.category ? { category: p.category } : {}),
    offers: {
      "@type": "Offer",
      url,
      priceCurrency: "AED",
      price: price.toFixed(2),
      availability: inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
      seller: { "@type": "Organization", name: settings.storeName || "كشخة" },
      shippingDetails: {
        "@type": "OfferShippingDetails",
        shippingRate: { "@type": "MonetaryAmount", value: price >= freeOver ? 0 : shipFee, currency: "AED" },
        shippingDestination: { "@type": "DefinedRegion", addressCountry: "AE" },
        deliveryTime: {
          "@type": "ShippingDeliveryTime",
          handlingTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: 1, unitCode: "DAY" },
          transitTime: { "@type": "QuantitativeValue", minValue: 1, maxValue: 3, unitCode: "DAY" },
        },
      },
      hasMerchantReturnPolicy: {
        "@type": "MerchantReturnPolicy",
        applicableCountry: "AE",
        returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
        merchantReturnDays: RETURN_DAYS,
        returnMethod: "https://schema.org/ReturnByMail",
        returnFees: "https://schema.org/FreeReturn",
      },
    },
  };
  if (rating && rating.count > 0) {
    ld.aggregateRating = { "@type": "AggregateRating", ratingValue: rating.avg.toFixed(1), reviewCount: rating.count };
  }
  return ld;
}

async function ratingFor(id) {
  try {
    const { rows } = await pool.query(
      `SELECT COUNT(*)::int AS count, COALESCE(AVG((data->>'stars')::numeric), 0)::float AS avg
         FROM ratings
        WHERE product_id = $1
          AND (data->>'approved')::bool = true`,
      [String(id)]
    );
    return rows[0];
  } catch {
    return null; // ratings table shape differs → just skip the stars
  }
}

router.get("/seo/product/:id", async (req, res) => {
  const base = siteUrl();
  const id = String(req.params.id);
  try {
    const [{ rows }, settings] = await Promise.all([
      pool.query("SELECT data FROM products WHERE id = $1", [id]),
      loadSettings(),
    ]);
    const p = rows[0]?.data;
    if (!isVisible(p)) {
      return res.status(404).type("html").send(`<!doctype html><html><head><meta name="robots" content="noindex"><title>Not found</title></head><body>Not found</body></html>`);
    }
    const store = settings.storeName || "كشخة";
    const url = `${base}/product/${encodeURIComponent(id)}`;
    const title = `${p.name || p.nameEn} | ${store}`;
    const desc = plain(p.description || p.descriptionEn, 200) || `${p.name} — ${Number(p.price)} AED`;
    const img = absImage(p.image, base);
    const ld = productJsonLd(p, id, { base, settings, rating: await ratingFor(id) });

    res.set("Cache-Control", "public, max-age=600").type("html").send(`<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<title>${htmlEscape(title)}</title>
<meta name="description" content="${htmlEscape(desc)}">
<link rel="canonical" href="${htmlEscape(url)}">
<meta property="og:type" content="product">
<meta property="og:site_name" content="${htmlEscape(store)}">
<meta property="og:title" content="${htmlEscape(p.name || p.nameEn)}">
<meta property="og:description" content="${htmlEscape(desc)}">
<meta property="og:url" content="${htmlEscape(url)}">
<meta property="og:image" content="${htmlEscape(img)}">
<meta property="product:price:amount" content="${Number(p.price) || 0}">
<meta property="product:price:currency" content="AED">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${jsonForScript(ld)}</script>
</head>
<body>
<main>
<h1>${htmlEscape(p.name || p.nameEn)}</h1>
${p.nameEn && p.nameEn !== p.name ? `<h2>${htmlEscape(p.nameEn)}</h2>` : ""}
<img src="${htmlEscape(img)}" alt="${htmlEscape(p.name || p.nameEn)}" width="600" height="600">
<p><strong>${(Number(p.price) || 0).toFixed(2)} AED</strong>${Number(p.oldPrice ?? p.compareAt) > Number(p.price) ? ` <del>${Number(p.oldPrice ?? p.compareAt).toFixed(2)} AED</del>` : ""}</p>
<p>${Number(p.stock) > 0 ? "متوفر / In stock" : "غير متوفر / Out of stock"}</p>
${p.description ? `<p>${htmlEscape(p.description)}</p>` : ""}
${p.descriptionEn ? `<p lang="en" dir="ltr">${htmlEscape(p.descriptionEn)}</p>` : ""}
<p><a href="${htmlEscape(url)}">${htmlEscape(store)}</a></p>
</main>
</body>
</html>`);
  } catch (e) {
    console.error("seo product:", e.message);
    res.status(500).type("text/plain").send("unavailable");
  }
});

// ── Google Merchant Center feed ──
let feedCache = { xml: "", at: 0 };
const FEED_CACHE_MS = 60 * 60 * 1000;

function feedItem(p, id, { base, settings }) {
  const url = `${base}/product/${encodeURIComponent(id)}`;
  const price = Number(p.price) || 0;
  // Products store the old price as oldPrice (compareAt is an older name, kept as a fallback).
  const compareAt = Number(p.oldPrice ?? p.compareAt) || 0;
  const extra = (Array.isArray(p.images) ? p.images : []).filter((u) => u && u !== p.image).slice(0, 10);
  const freeOver = orDefault(settings.freeShipThreshold, 200);
  const shipFee = orDefault(settings.shippingFee, 15);
  const tag = (k, v) => (v === undefined || v === null || v === "" ? "" : `      <g:${k}>${xmlEscape(v)}</g:${k}>\n`);
  return (
    "    <item>\n" +
    tag("id", id) +
    tag("title", plain(p.name || p.nameEn, 150)) +
    tag("description", plain(p.description || p.descriptionEn || p.name, 5000)) +
    tag("link", url) +
    tag("image_link", absImage(p.image, base)) +
    extra.map((u) => tag("additional_image_link", absImage(u, base))).join("") +
    tag("availability", Number(p.stock) > 0 ? "in_stock" : "out_of_stock") +
    tag("condition", "new") +
    // On sale: price = the old price, sale_price = what they pay now
    (compareAt > price
      ? tag("price", `${compareAt.toFixed(2)} AED`) + tag("sale_price", `${price.toFixed(2)} AED`)
      : tag("price", `${price.toFixed(2)} AED`)) +
    tag("brand", p.brand || settings.storeName || "Kashkha") +
    tag("identifier_exists", p.gtin ? "yes" : "no") +
    tag("gtin", p.gtin) +
    tag("product_type", p.category) +
    `      <g:shipping><g:country>AE</g:country><g:price>${price >= freeOver ? 0 : shipFee}.00 AED</g:price></g:shipping>\n` +
    "    </item>\n"
  );
}

router.get("/feed.xml", async (req, res) => {
  try {
    if (!feedCache.xml || Date.now() - feedCache.at > FEED_CACHE_MS) {
      const base = siteUrl();
      const [{ rows }, settings] = await Promise.all([
        pool.query("SELECT id, data FROM products WHERE (data->>'hidden') IS DISTINCT FROM 'true'"),
        loadSettings(),
      ]);
      const items = rows.filter((r) => r.data && Number(r.data.price) > 0).map((r) => feedItem(r.data, r.id, { base, settings }));
      feedCache = {
        at: Date.now(),
        xml:
          `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">\n  <channel>\n` +
          `    <title>${xmlEscape(settings.storeName || "Kashkha")}</title>\n    <link>${xmlEscape(base)}</link>\n    <description>Product feed</description>\n` +
          items.join("") +
          `  </channel>\n</rss>\n`,
      };
    }
    res.type("application/xml").set("Cache-Control", "public, max-age=3600").send(feedCache.xml);
  } catch (e) {
    console.error("feed:", e.message);
    res.status(500).type("text/plain").send("feed unavailable");
  }
});

module.exports = router;
module.exports.productJsonLd = productJsonLd; // for tests
module.exports.feedItem = feedItem;
