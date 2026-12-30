import { useEffect, useMemo, useState } from "react";
import { priceVat } from "../../Theme";

export const FREE_SHIP_THRESHOLD = 200;
export const NEW_DAYS = 30;

/**
 * كل منطق فلاتر صفحة القسم: الحالة (مربوطة مع الرابط)، القيم المتاحة (facets)،
 * تطبيق الفلاتر والترتيب، والـ chips المفعّلة.
 */
export function useCategoryFilters({ products, productStars, ratingsSummary, searchParams, setSearchParams, t, lang, viewMode, gridCols, freeShipThreshold = FREE_SHIP_THRESHOLD }) {
  // ─── حالة الفلاتر (مربوطة مع الـ URL)
  const [search, setSearch] = useState(searchParams.get("q") || "");
  const [sort, setSort] = useState(searchParams.get("sort") || "default");
  const [priceMin, setPriceMin] = useState(searchParams.get("pmin") || "");
  const [priceMax, setPriceMax] = useState(searchParams.get("pmax") || "");
  const [minStars, setMinStars] = useState(Number(searchParams.get("stars") || 0));

  const initArr = (key) => (searchParams.get(key) ? searchParams.get(key).split(",").filter(Boolean) : []);
  const [brands, setBrands] = useState(initArr("brand"));
  const [colors, setColors] = useState(initArr("color"));
  const [sizes, setSizes] = useState(initArr("size"));
  const [ages, setAges] = useState(initArr("age"));
  const [genders, setGenders] = useState(initArr("gender"));
  const [materials, setMaterials] = useState(initArr("mat"));

  const [availability, setAvailability] = useState(searchParams.get("avail") || ""); // "in" | "out" | ""
  const [onSale, setOnSale] = useState(searchParams.get("sale") === "1");
  const [newArrivals, setNewArrivals] = useState(searchParams.get("new") === "1");
  const [freeShip, setFreeShip] = useState(searchParams.get("ship") === "1");
  const [bestsellers, setBestsellers] = useState(searchParams.get("best") === "1");
  const [minDiscount, setMinDiscount] = useState(Number(searchParams.get("disc") || 0));

  // ─── استخراج القيم المتاحة من منتجات القسم
  const facets = useMemo(() => {
    const brandMap = new Map();
    const colorMap = new Map(); // label → { hex, count }
    const sizeMap = new Map();
    const ageMap = new Map();
    const genderMap = new Map();
    const materialMap = new Map();
    let minP = Infinity, maxP = -Infinity;
    let inStockN = 0, outStockN = 0, onSaleN = 0, newN = 0, shipN = 0, bestN = 0;
    const now = Date.now();

    products.forEach((p) => {
      // Use the VAT-applied price for filter min/max so the slider matches
      // what the customer actually sees on the cards (which use fmtPrice).
      const price = Number(priceVat(p.price)) || 0;
      if (price < minP) minP = price;
      if (price > maxP) maxP = price;

      const stock = p.stock == null || p.stock === "" ? NaN : Number(p.stock); // missing = unknown, not 0
      if (Number.isFinite(stock) && stock <= 0) outStockN++; else inStockN++;

      if (Number(p.oldPrice) > price) onSaleN++;
      if (price >= freeShipThreshold) shipN++;
      if (p.featured) bestN++;

      const created = p.createdAt ? new Date(p.createdAt).getTime() : 0;
      if (created && now - created <= NEW_DAYS * 86400000) newN++;

      const bn = (p.brand || "").trim();
      if (bn) brandMap.set(bn, (brandMap.get(bn) || 0) + 1);

      const gn = (p.targetGender || "").trim();
      if (gn) genderMap.set(gn, (genderMap.get(gn) || 0) + 1);

      const mt = (p.material || "").trim();
      if (mt) materialMap.set(mt, (materialMap.get(mt) || 0) + 1);

      const ra = (p.recommendedAge || "").trim();
      if (ra) ageMap.set(ra, (ageMap.get(ra) || 0) + 1);

      const seenColors = new Set(), seenSizes = new Set(), seenAges = new Set();
      (p.variants || []).forEach((g) => {
        (g.options || []).forEach((o) => {
          if (g.type === "color" && o.label && !seenColors.has(o.label)) {
            seenColors.add(o.label);
            const cur = colorMap.get(o.label) || { hex: o.hex || "#999999", count: 0 };
            cur.count++;
            if (o.hex) cur.hex = o.hex;
            colorMap.set(o.label, cur);
          }
          if ((g.type === "size" || g.type === "number") && o.label && !seenSizes.has(o.label)) {
            seenSizes.add(o.label);
            sizeMap.set(o.label, (sizeMap.get(o.label) || 0) + 1);
          }
          if (g.type === "age" && o.label && !seenAges.has(o.label)) {
            seenAges.add(o.label);
            ageMap.set(o.label, (ageMap.get(o.label) || 0) + 1);
          }
        });
      });
    });

    return {
      brands: [...brandMap.entries()].map(([label, count]) => ({ label, count })).sort((a,b) => b.count - a.count),
      colors: [...colorMap.entries()].map(([label, v]) => ({ label, hex: v.hex, count: v.count })),
      sizes: [...sizeMap.entries()].map(([label, count]) => ({ label, count })),
      ages: [...ageMap.entries()].map(([label, count]) => ({ label, count })),
      genders: [...genderMap.entries()].map(([label, count]) => ({ label, count })),
      materials: [...materialMap.entries()].map(([label, count]) => ({ label, count })),
      priceRange: products.length ? { min: Math.floor(minP), max: Math.ceil(maxP) } : { min: 0, max: 1000 },
      counts: { inStock: inStockN, outStock: outStockN, onSale: onSaleN, new: newN, ship: shipN, best: bestN },
    };
  }, [products, freeShipThreshold]);

  // ─── تطبيق الفلاتر
  const filtered = useMemo(() => {
    let arr = [...products];
    const now = Date.now();

    if (search) arr = arr.filter(p => (p.name || p.nameEn || "").toLowerCase().includes(search.toLowerCase()));

    if (availability === "in") arr = arr.filter(p => { const s = Number(p.stock); return !Number.isFinite(s) || s > 0; });
    if (availability === "out") arr = arr.filter(p => { const s = Number(p.stock); return Number.isFinite(s) && s <= 0; });

    if (onSale) arr = arr.filter(p => Number(p.oldPrice) > Number(p.price));
    if (newArrivals) arr = arr.filter(p => {
      const c = p.createdAt ? new Date(p.createdAt).getTime() : 0;
      return c && now - c <= NEW_DAYS * 86400000;
    });
    if (freeShip) arr = arr.filter(p => Number(p.price) >= freeShipThreshold);
    if (bestsellers) arr = arr.filter(p => p.featured);

    if (minDiscount > 0) arr = arr.filter(p => {
      const old = Number(p.oldPrice), price = Number(p.price);
      if (!(old > price)) return false;
      const pct = Math.round(100 - (price / old) * 100);
      return pct >= minDiscount;
    });

    if (brands.length) arr = arr.filter(p => brands.includes((p.brand || "").trim()));
    if (genders.length) arr = arr.filter(p => genders.includes((p.targetGender || "").trim()));
    if (materials.length) arr = arr.filter(p => materials.includes((p.material || "").trim()));

    const minN = priceMin === "" ? -Infinity : Number(priceMin);
    const maxN = priceMax === "" ? Infinity : Number(priceMax);
    if (Number.isFinite(minN) || Number.isFinite(maxN)) {
      arr = arr.filter((p) => {
        // Match by VAT-applied price (same number the customer sees + same as the slider min/max)
        const pr = Number(priceVat(p.price)) || 0;
        return pr >= minN && pr <= maxN;
      });
    }

    if (colors.length) arr = arr.filter(p =>
      (p.variants || []).some(g => g.type === "color" && (g.options || []).some(o => colors.includes(o.label)))
    );
    if (sizes.length) arr = arr.filter(p =>
      (p.variants || []).some(g => (g.type === "size" || g.type === "number") && (g.options || []).some(o => sizes.includes(o.label)))
    );
    if (ages.length) arr = arr.filter(p => {
      if (ages.includes((p.recommendedAge || "").trim())) return true;
      return (p.variants || []).some(g => g.type === "age" && (g.options || []).some(o => ages.includes(o.label)));
    });

    if (minStars > 0) arr = arr.filter(p => productStars(p.id) >= minStars);

    // الترتيب
    if (sort === "price-asc")  arr.sort((a, b) => Number(a.price) - Number(b.price));
    if (sort === "price-desc") arr.sort((a, b) => Number(b.price) - Number(a.price));
    if (sort === "rating")     arr.sort((a, b) => productStars(b.id) - productStars(a.id));
    if (sort === "bestselling") arr.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || productStars(b.id) - productStars(a.id));
    if (sort === "discount") arr.sort((a, b) => {
      const da = Number(a.oldPrice) > Number(a.price) ? (1 - Number(a.price) / Number(a.oldPrice)) : 0;
      const db = Number(b.oldPrice) > Number(b.price) ? (1 - Number(b.price) / Number(b.oldPrice)) : 0;
      return db - da;
    });
    if (sort === "default" || sort === "newest") {
      arr.sort((a, b) => (new Date(b.createdAt || 0).getTime()) - (new Date(a.createdAt || 0).getTime()));
    }

    return arr;
  }, [products, search, sort, brands, genders, materials, priceMin, priceMax, colors, sizes, ages, minStars, availability, onSale, newArrivals, freeShip, bestsellers, minDiscount, ratingsSummary, freeShipThreshold]);

  // ─── حفظ الفلاتر في URL
  useEffect(() => {
    const p = {};
    if (search) p.q = search;
    if (sort && sort !== "default") p.sort = sort;
    if (priceMin) p.pmin = priceMin;
    if (priceMax) p.pmax = priceMax;
    if (minStars) p.stars = minStars;
    if (brands.length) p.brand = brands.join(",");
    if (colors.length) p.color = colors.join(",");
    if (sizes.length) p.size = sizes.join(",");
    if (ages.length) p.age = ages.join(",");
    if (genders.length) p.gender = genders.join(",");
    if (materials.length) p.mat = materials.join(",");
    if (availability) p.avail = availability;
    if (onSale) p.sale = "1";
    if (newArrivals) p.new = "1";
    if (freeShip) p.ship = "1";
    if (bestsellers) p.best = "1";
    if (minDiscount) p.disc = minDiscount;
    if (viewMode !== "grid") p.view = viewMode;
    if (gridCols) p.cols = gridCols;
    setSearchParams(p, { replace: true });
  }, [search, sort, priceMin, priceMax, minStars, brands, colors, sizes, ages, genders, materials, availability, onSale, newArrivals, freeShip, bestsellers, minDiscount, viewMode, gridCols]);

  // ─── عدّاد الفلاتر المفعّلة + قائمة chips
  const activeChips = useMemo(() => {
    const chips = [];
    if (availability === "in") chips.push({ key: "avail", label: t("f_in_stock"), clear: () => setAvailability("") });
    if (availability === "out") chips.push({ key: "avail", label: t("f_out_of_stock"), clear: () => setAvailability("") });
    if (onSale) chips.push({ key: "sale", label: t("f_on_sale"), clear: () => setOnSale(false) });
    if (newArrivals) chips.push({ key: "new", label: t("f_new_arrivals"), clear: () => setNewArrivals(false) });
    if (freeShip) chips.push({ key: "ship", label: t("f_free_shipping"), clear: () => setFreeShip(false) });
    if (bestsellers) chips.push({ key: "best", label: t("f_bestsellers"), clear: () => setBestsellers(false) });
    if (minDiscount) chips.push({ key: "disc", label: `${minDiscount}%+`, clear: () => setMinDiscount(0) });
    if (priceMin || priceMax) chips.push({ key: "price", label: `${priceMin || 0} – ${priceMax || "∞"}`, clear: () => { setPriceMin(""); setPriceMax(""); } });
    if (minStars) chips.push({ key: "stars", label: `${minStars}+`, clear: () => setMinStars(0) });
    brands.forEach(b => chips.push({ key: `b-${b}`, label: b, clear: () => setBrands(arr => arr.filter(x => x !== b)) }));
    colors.forEach(c => chips.push({ key: `c-${c}`, label: c, clear: () => setColors(arr => arr.filter(x => x !== c)) }));
    sizes.forEach(s => chips.push({ key: `s-${s}`, label: s, clear: () => setSizes(arr => arr.filter(x => x !== s)) }));
    ages.forEach(a => chips.push({ key: `a-${a}`, label: a, clear: () => setAges(arr => arr.filter(x => x !== a)) }));
    genders.forEach(g => chips.push({ key: `g-${g}`, label: g, clear: () => setGenders(arr => arr.filter(x => x !== g)) }));
    materials.forEach(m => chips.push({ key: `m-${m}`, label: m, clear: () => setMaterials(arr => arr.filter(x => x !== m)) }));
    return chips;
  }, [availability, onSale, newArrivals, freeShip, bestsellers, minDiscount, priceMin, priceMax, minStars, brands, colors, sizes, ages, genders, materials, lang]);

  const clearAll = () => {
    setSearch(""); setPriceMin(""); setPriceMax("");
    setBrands([]); setColors([]); setSizes([]); setAges([]); setGenders([]); setMaterials([]);
    setAvailability(""); setOnSale(false); setNewArrivals(false); setFreeShip(false); setBestsellers(false);
    setMinDiscount(0); setMinStars(0);
  };

  const toggleIn = (arr, setter, value) => {
    if (arr.includes(value)) setter(arr.filter(x => x !== value));
    else setter([...arr, value]);
  };

  return {
    search, setSearch, sort, setSort, priceMin, setPriceMin, priceMax, setPriceMax, minStars,
    setMinStars, brands, setBrands, colors, setColors, sizes, setSizes, ages, setAges, genders,
    setGenders, materials, setMaterials, availability, setAvailability, onSale, setOnSale,
    newArrivals, setNewArrivals, freeShip, setFreeShip, bestsellers, setBestsellers,
    minDiscount, setMinDiscount, facets, filtered, activeChips, clearAll, toggleIn,
  };
}
