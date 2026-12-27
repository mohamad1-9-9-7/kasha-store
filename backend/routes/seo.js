const router = require("express").Router();
const { pool } = require("../db");

// /sitemap.xml and /robots.txt for search engines.
// The frontend (Vercel) rewrites /sitemap.xml and /robots.txt to these routes,
// so Google sees them on the store's own domain.

// Must match slugify() in src/Theme.js — category URLs are built from it.
function slugify(s) {
  return String(s || "").trim().toLowerCase()
    .normalize("NFKC")
    .replace(/[ً-ٰٟۖ-ۭ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, "-");
}

const xmlEscape = (s) => String(s).replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" }[c]));

const { siteUrl } = require("../lib/siteUrl");

const STATIC_PATHS = [
  ["/home", "daily", "1.0"],
  ["/search", "weekly", "0.5"],
  ["/contact", "monthly", "0.4"],
  ["/page/faq", "monthly", "0.4"],
  ["/page/returns", "yearly", "0.3"],
  ["/page/privacy", "yearly", "0.2"],
  ["/page/terms", "yearly", "0.2"],
];

let cache = { xml: "", at: 0 };
const CACHE_MS = 60 * 60 * 1000; // 1h — products don't change by the minute

router.get("/sitemap.xml", async (req, res) => {
  try {
    if (!cache.xml || Date.now() - cache.at > CACHE_MS) {
      const base = siteUrl();
      const [{ rows: prods }, { rows: cats }] = await Promise.all([
        pool.query("SELECT id, COALESCE(data->>'updatedAt', data->>'createdAt', data->>'created_at') AS ts FROM products WHERE COALESCE((data->>'hidden')::boolean, false) = false"),
        pool.query("SELECT data->>'name' AS name, data->>'nameEn' AS name_en FROM categories"),
      ]);
      const urls = [
        ...STATIC_PATHS.map(([p, freq, prio]) => ({ loc: base + p, freq, prio })),
        ...cats.map((c) => ({ loc: `${base}/category/${encodeURIComponent(slugify(c.name || c.name_en))}`, freq: "daily", prio: "0.8" })),
        ...prods.map((p) => ({ loc: `${base}/product/${encodeURIComponent(p.id)}`, freq: "weekly", prio: "0.7", lastmod: p.ts ? String(p.ts).slice(0, 10) : null })),
      ];
      cache = {
        at: Date.now(),
        xml: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
          urls.map((u) => `  <url><loc>${xmlEscape(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ""}<changefreq>${u.freq}</changefreq><priority>${u.prio}</priority></url>`).join("\n") +
          `\n</urlset>\n`,
      };
    }
    res.type("application/xml").set("Cache-Control", "public, max-age=3600").send(cache.xml);
  } catch (e) {
    console.error("sitemap:", e.message);
    res.status(500).type("text/plain").send("sitemap unavailable");
  }
});

router.get("/robots.txt", (req, res) => {
  const base = siteUrl();
  res.type("text/plain").send(
    [
      "User-agent: *",
      "Allow: /",
      // Private / per-user pages — nothing for search engines there
      "Disallow: /admin-dashboard", "Disallow: /admin-orders", "Disallow: /add-product",
      "Disallow: /customers", "Disallow: /manage-categories", "Disallow: /coupons",
      "Disallow: /bulk-import", "Disallow: /cycles",
      "Disallow: /cart", "Disallow: /my-orders", "Disallow: /profile", "Disallow: /wishlist",
      "Disallow: /payment/", "Disallow: /user-login", "Disallow: /register", "Disallow: /track/",
      "",
      `Sitemap: ${base}/sitemap.xml`,
      "",
    ].join("\n")
  );
});

module.exports = router;
module.exports.slugify = slugify; // for tests
module.exports.siteUrl = siteUrl;
module.exports.xmlEscape = xmlEscape;

