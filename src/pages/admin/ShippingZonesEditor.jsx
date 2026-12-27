import React from "react";
import { shadow, r, inputBase, btnPrimary, focusIn, focusOut, fmt } from "../../Theme";
import { CARD, lbl } from "./shared";

/* ════════════════════ مناطق الشحن ════════════════════ */
const EMIRATE_OPTS = [
  { value: "dubai", label: "دبي" },
  { value: "abu-dhabi", label: "أبوظبي" },
  { value: "sharjah", label: "الشارقة" },
  { value: "ajman", label: "عجمان" },
  { value: "umm-al-quwain", label: "أم القيوين" },
  { value: "ras-al-khaimah", label: "رأس الخيمة" },
  { value: "fujairah", label: "الفجيرة" },
];

export default function ShippingZonesEditor({ settings, setSettings, embedded = false }) {
  const parseZ = () => {
    try { return JSON.parse(settings.shippingZones || "[]") || []; } catch { return []; }
  };
  const zones = parseZ();

  const save = (next) => {
    setSettings((s) => ({ ...s, shippingZones: JSON.stringify(next) }));
  };

  const addZone = () => save([...zones, { name: "منطقة جديدة", emirates: [], fee: 15, freeOver: 200, perKg: 0 }]);
  const updateZone = (i, patch) => save(zones.map((z, idx) => (idx === i ? { ...z, ...patch } : z)));
  const delZone = (i) => save(zones.filter((_, idx) => idx !== i));
  const toggleEmirate = (i, val) => {
    const z = zones[i];
    const list = new Set(z.emirates || []);
    list.has(val) ? list.delete(val) : list.add(val);
    updateZone(i, { emirates: Array.from(list) });
  };

  const Wrapper = embedded ? "div" : "div";
  const wrapperStyle = embedded ? {} : { background: "var(--surface)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", padding: "24px" };

  return (
    <Wrapper style={wrapperStyle}>
      {!embedded && <h3 style={{ fontWeight: 600, fontSize: 17, color: "var(--text)", marginBottom: 8 }}>مناطق الشحن (حسب الإمارة + الوزن)</h3>}
      <p style={{ fontSize: 13, color: "var(--text-2)", marginBottom: 16 }}>
        قسّم الإمارات لمناطق برسوم مختلفة. لو فضيت المناطق، بيشتغل الشحن الثابت من الأعلى.
      </p>

      {zones.map((z, i) => (
        <div key={i} style={{ border: "1px solid var(--tint)", borderRadius: "var(--radius-lg)", padding: "16px", marginBottom: 12, background: "var(--bg)" }}>
          <div style={{ display: "flex", gap: 10, marginBottom: 10, alignItems: "center" }}>
            <input value={z.name} onChange={(e) => updateZone(i, { name: e.target.value })}
              placeholder="اسم المنطقة"
              style={{ flex: 1, border: "1px solid var(--line)", borderRadius: "var(--radius)", padding: "8px 12px", fontSize: 14, fontWeight: 700, fontFamily: "var(--font-body)", outline: "none" }} />
            <button onClick={() => delZone(i)} style={{ background: "var(--bad-bg)", color: "var(--bad)", border: "none", borderRadius: "var(--radius)", padding: "6px 12px", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "var(--font-body)" }}>حذف</button>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginBottom: 10 }}>
            <div>
              <label style={{ fontSize: 11, color: "var(--text-2)", fontWeight: 700 }}>رسوم الشحن الأساسية (درهم)</label>
              <input type="number" min="0" value={z.fee ?? 0} onChange={(e) => updateZone(i, { fee: Number(e.target.value) || 0 })} style={inputBase} />
            </div>
            <div>
              <label style={{ fontSize: 11, color: "var(--text-2)", fontWeight: 700 }}>شحن مجاني فوق (درهم)</label>
              <input type="number" min="0" value={z.freeOver ?? 0} onChange={(e) => updateZone(i, { freeOver: Number(e.target.value) || 0 })} style={inputBase} />
            </div>
            <div>
              <label style={{ fontSize: 11, color: "var(--text-2)", fontWeight: 700 }}>تكلفة كل كغ إضافي (درهم)</label>
              <input type="number" min="0" step="0.5" value={z.perKg ?? 0} onChange={(e) => updateZone(i, { perKg: Number(e.target.value) || 0 })} style={inputBase} />
            </div>
          </div>

          <div>
            <div style={{ fontSize: 11, color: "var(--text-2)", fontWeight: 700, marginBottom: 6 }}>الإمارات المشمولة</div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {EMIRATE_OPTS.map((em) => {
                const active = (z.emirates || []).includes(em.value);
                return (
                  <button key={em.value} type="button" onClick={() => toggleEmirate(i, em.value)}
                    style={{ background: active ? "var(--ink)" : "var(--surface)", color: active ? "var(--on-ink)" : "var(--text-2)", border: `1px solid ${active ? "var(--text)" : "var(--line)"}`, borderRadius: 999, padding: "5px 12px", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "var(--font-body)" }}>
                    {em.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ))}

      <button onClick={addZone} style={{ background: "var(--tint)", color: "var(--text)", border: "1.5px dashed var(--accent)", borderRadius: "var(--radius)", padding: "10px 18px", fontWeight: 600, fontSize: 14, cursor: "pointer", fontFamily: "var(--font-body)" }}>إضافة منطقة شحن
      </button>
    </Wrapper>
  );
}
