import React from "react";
import DualRangeSlider from "../../components/DualRangeSlider";
import { Section, Checkbox, ShowMoreList, IconOffers, IconBox, IconPrice, IconStarI, IconTagI, IconPalette, IconRuler, IconBroom } from "./filterParts";

/* الشريط الجانبي للفلاتر — نفس المحتوى للديسكتوب والدراوَر */
export default function FilterSidebar({ f, t, lang }) {
  const {
    search, setSearch, sort, setSort, priceMin, setPriceMin, priceMax, setPriceMax, minStars,
    setMinStars, brands, setBrands, colors, setColors, sizes, setSizes, ages, setAges, genders,
    setGenders, materials, setMaterials, availability, setAvailability, onSale, setOnSale,
    newArrivals, setNewArrivals, freeShip, setFreeShip, bestsellers, setBestsellers,
    minDiscount, setMinDiscount, facets, filtered, activeChips, clearAll, toggleIn,
  } = f;

  return (
    <>
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        paddingBottom: 10, borderBottom: "2px solid var(--line)",
        position: "sticky", top: -16, background: "var(--surface)", zIndex: 5, marginInline: -18, marginTop: -16,
        padding: "16px 18px 10px", borderTopLeftRadius: 16, borderTopRightRadius: 16,
      }}>
        <h3 style={{ margin: 0, fontSize: 18, fontWeight: 900, color: "var(--text)" }}>
          {t("f_filters")}
          {activeChips.length > 0 && (
            <span style={{ marginInlineStart: 8, background: "var(--ink)", color: "var(--on-ink)", borderRadius: 999, padding: "2px 9px", fontSize: 11, fontWeight: 800 }}>
              {activeChips.length}
            </span>
          )}
        </h3>
        {activeChips.length > 0 && (
          <button onClick={clearAll} style={{
            background: "var(--bad-bg)", border: "1px solid var(--bad)", color: "var(--bad)", fontSize: 11, fontWeight: 800,
            cursor: "pointer", fontFamily: "var(--font-body)", borderRadius: 999, padding: "4px 10px",
            display: "inline-flex", alignItems: "center", gap: 5,
          }}>
            <IconBroom size={12} /> {t("f_clear_all")}
          </button>
        )}
      </div>

      {/* العروض */}
      <Section title={t("f_offers")} Icon={IconOffers}>
        <Checkbox label={t("f_on_sale")} count={facets.counts.onSale} checked={onSale} onChange={setOnSale} />
        <Checkbox label={t("f_new_arrivals")} count={facets.counts.new} checked={newArrivals} onChange={setNewArrivals} />
        <Checkbox label={t("f_free_shipping")} count={facets.counts.ship} checked={freeShip} onChange={setFreeShip} />
        <Checkbox label={t("f_bestsellers")} count={facets.counts.best} checked={bestsellers} onChange={setBestsellers} />
        <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
          {[20, 50].map(v => (
            <button key={v} onClick={() => setMinDiscount(minDiscount === v ? 0 : v)} style={{
              background: minDiscount === v ? "var(--ink)" : "var(--surface-2)", color: minDiscount === v ? "var(--on-ink)" : "var(--text-2)",
              border: `1.5px solid ${minDiscount === v ? "var(--text)" : "transparent"}`, borderRadius: 999,
              padding: "5px 12px", fontSize: 12, fontWeight: 800, cursor: "pointer", fontFamily: "var(--font-body)",
              transition: "all .15s ease",
            }}>
              {lang === "ar" ? `خصم ${v}%+` : `${v}%+ off`}
            </button>
          ))}
        </div>
      </Section>

      {/* التوفر */}
      <Section title={t("f_availability")} Icon={IconBox}>
        <Checkbox label={t("f_in_stock")} count={facets.counts.inStock} checked={availability === "in"} onChange={v => setAvailability(v ? "in" : "")} />
        <Checkbox label={t("f_out_of_stock")} count={facets.counts.outStock} checked={availability === "out"} onChange={v => setAvailability(v ? "out" : "")} />
      </Section>

      {/* السعر */}
      <Section title={t("f_price")} Icon={IconPrice}>
        {(() => {
          const curLo = priceMin === "" ? facets.priceRange.min : Number(priceMin);
          const curHi = priceMax === "" ? facets.priceRange.max : Number(priceMax);
          const currency = lang === "ar" ? "درهم" : "AED";
          const presets = lang === "ar" ? [
            { l: "أقل من 50", min: "", max: 50 },
            { l: "50 – 150",   min: 50, max: 150 },
            { l: "150 – 500",  min: 150, max: 500 },
            { l: "أكثر من 500", min: 500, max: "" },
          ] : [
            { l: "Under 50", min: "", max: 50 },
            { l: "50 – 150", min: 50, max: 150 },
            { l: "150 – 500", min: 150, max: 500 },
            { l: "Over 500", min: 500, max: "" },
          ];
          const isActivePreset = (p) =>
            String(p.min) === String(priceMin) && String(p.max) === String(priceMax);
          return (
            <>
              {/* عرض النطاق الحالي */}
              <div style={{
                display: "flex", justifyContent: "space-between", alignItems: "center",
                background: "var(--bg)", border: "1px solid var(--line)", borderRadius: "var(--radius)",
                padding: "8px 12px", marginBottom: 12,
              }}>
                <div>
                  <div style={{ fontSize: 10, color: "var(--text-3)", fontWeight: 700, marginBottom: 2 }}>{t("f_price_from")}</div>
                  <div style={{ fontSize: 14, color: "var(--text)", fontWeight: 900 }}>
                    {curLo} <span style={{ fontSize: 10, color: "var(--text-2)" }}>{currency}</span>
                  </div>
                </div>
                <div style={{ height: 1, background: "var(--surface-2)", flex: 1, margin: "0 12px" }} />
                <div style={{ textAlign: "end" }}>
                  <div style={{ fontSize: 10, color: "var(--text-3)", fontWeight: 700, marginBottom: 2 }}>{t("f_price_to")}</div>
                  <div style={{ fontSize: 14, color: "var(--text)", fontWeight: 900 }}>
                    {curHi} <span style={{ fontSize: 10, color: "var(--text-2)" }}>{currency}</span>
                  </div>
                </div>
              </div>

              <DualRangeSlider
                min={facets.priceRange.min}
                max={facets.priceRange.max}
                valueMin={curLo}
                valueMax={curHi}
                onChange={(lo, hi) => {
                  setPriceMin(lo === facets.priceRange.min ? "" : String(lo));
                  setPriceMax(hi === facets.priceRange.max ? "" : String(hi));
                }}
              />

              {/* حقول إدخال يدوي */}
              <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 10, marginBottom: 10 }}>
                <input
                  type="number" inputMode="numeric" min={0}
                  placeholder={t("f_price_from")} value={priceMin}
                  onChange={e => setPriceMin(e.target.value)}
                  style={{ flex: 1, padding: "8px 10px", borderRadius: "var(--radius)", border: "1px solid var(--line)", fontSize: 12, fontFamily: "var(--font-body)", outline: "none", background: "var(--surface)", minWidth: 0, boxSizing: "border-box", textAlign: "center", fontWeight: 700, color: "var(--text)" }}
                />
                <span style={{ color: "var(--text-3)", fontWeight: 800 }}>—</span>
                <input
                  type="number" inputMode="numeric" min={0}
                  placeholder={t("f_price_to")} value={priceMax}
                  onChange={e => setPriceMax(e.target.value)}
                  style={{ flex: 1, padding: "8px 10px", borderRadius: "var(--radius)", border: "1px solid var(--line)", fontSize: 12, fontFamily: "var(--font-body)", outline: "none", background: "var(--surface)", minWidth: 0, boxSizing: "border-box", textAlign: "center", fontWeight: 700, color: "var(--text)" }}
                />
              </div>

              {/* شرائح جاهزة */}
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {presets.map((x) => {
                  const active = isActivePreset(x);
                  return (
                    <button
                      key={x.l}
                      onClick={() => { setPriceMin(String(x.min)); setPriceMax(String(x.max)); }}
                      style={{
                        background: active ? "var(--ink)" : "var(--surface-2)",
                        color: active ? "#fff" : "var(--text-2)",
                        border: `1.5px solid ${active ? "var(--text)" : "transparent"}`,
                        borderRadius: 999, padding: "5px 11px",
                        fontSize: 11, fontWeight: 800, cursor: "pointer",
                        fontFamily: "var(--font-body)",
                        transition: "all .15s ease",
                      }}
                    >
                      {x.l}
                    </button>
                  );
                })}
              </div>
            </>
          );
        })()}
      </Section>

      {/* التقييم */}
      <Section title={t("f_rating")} Icon={IconStarI}>
        {[4.5, 4, 3].map(v => (
          <Checkbox key={v}
            label={`${v}+ ${t("f_stars_plus")}`}
            checked={minStars === v}
            onChange={(on) => setMinStars(on ? v : 0)}
          />
        ))}
      </Section>

      {/* الماركات */}
      {facets.brands.length > 0 && (
        <Section title={t("f_brand")} Icon={IconTagI}>
          <ShowMoreList
            items={facets.brands}
            lang={lang}
            renderItem={(b) => (
              <Checkbox
                key={b.label}
                label={b.label}
                count={b.count}
                checked={brands.includes(b.label)}
                onChange={() => toggleIn(brands, setBrands, b.label)}
              />
            )}
          />
        </Section>
      )}

      {/* اللون */}
      {facets.colors.length > 0 && (
        <Section title={t("f_color")} Icon={IconPalette}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {facets.colors.map((c) => {
              const active = colors.includes(c.label);
              return (
                <button key={c.label}
                  title={`${c.label} (${c.count})`}
                  onClick={() => toggleIn(colors, setColors, c.label)}
                  style={{
                    display: "flex", alignItems: "center", gap: 5, padding: "3px 9px 3px 3px",
                    background: active ? "var(--tint)" : "var(--bg)",
                    border: `1.5px solid ${active ? "var(--text)" : "var(--line)"}`, borderRadius: 999,
                    cursor: "pointer", fontFamily: "var(--font-body)", fontSize: 11, fontWeight: 700, color: "var(--text-2)",
                  }}>
                  <span style={{ display: "inline-block", width: 18, height: 18, borderRadius: "50%", background: c.hex, border: "1.5px solid #fff", boxShadow: "0 0 0 1px var(--line)" }} />
                  {c.label}
                  <span style={{ color: "var(--text-3)", fontSize: 10 }}>({c.count})</span>
                </button>
              );
            })}
          </div>
        </Section>
      )}

      {/* المقاس */}
      {facets.sizes.length > 0 && (
        <Section title={t("f_size")} Icon={IconRuler}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {facets.sizes.map((s) => {
              const active = sizes.includes(s.label);
              return (
                <button key={s.label} onClick={() => toggleIn(sizes, setSizes, s.label)}
                  style={{
                    minWidth: 40, padding: "6px 10px", background: active ? "var(--ink)" : "var(--surface)",
                    color: active ? "#fff" : "var(--text-2)", border: `1.5px solid ${active ? "var(--text)" : "var(--line)"}`,
                    borderRadius: "var(--radius)", fontSize: 12, fontWeight: 800, cursor: "pointer", fontFamily: "var(--font-body)",
                  }}>
                  {s.label} <span style={{ fontSize: 10, opacity: .7 }}>({s.count})</span>
                </button>
              );
            })}
          </div>
        </Section>
      )}

      {/* العمر */}
      {facets.ages.length > 0 && (
        <Section title={t("f_age")} Icon={IconTagI}>
          <ShowMoreList
            items={facets.ages}
            lang={lang}
            renderItem={(a) => (
              <Checkbox
                key={a.label}
                label={a.label}
                count={a.count}
                checked={ages.includes(a.label)}
                onChange={() => toggleIn(ages, setAges, a.label)}
              />
            )}
          />
        </Section>
      )}

      {/* الجنس */}
      {facets.genders.length > 0 && (
        <Section title={t("f_gender")} Icon={IconTagI}>
          {facets.genders.map((g) => (
            <Checkbox
              key={g.label}
              label={g.label}
              count={g.count}
              checked={genders.includes(g.label)}
              onChange={() => toggleIn(genders, setGenders, g.label)}
            />
          ))}
        </Section>
      )}

      {/* المادة */}
      {facets.materials.length > 0 && (
        <Section title={t("f_material")} Icon={IconTagI}>
          <ShowMoreList
            items={facets.materials}
            lang={lang}
            renderItem={(m) => (
              <Checkbox
                key={m.label}
                label={m.label}
                count={m.count}
                checked={materials.includes(m.label)}
                onChange={() => toggleIn(materials, setMaterials, m.label)}
              />
            )}
          />
        </Section>
      )}
    </>
  );
}
