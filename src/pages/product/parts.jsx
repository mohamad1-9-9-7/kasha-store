import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { C, shadow, fmt, fmtPrice, priceVat, prodName } from "../../Theme";
import { IBox } from "../../components/ui/icons";

export function useCountdown(endIso) {
  const [left, setLeft] = useState(() => endIso ? new Date(endIso) - Date.now() : 0);
  useEffect(() => {
    if (!endIso) return;
    const t = setInterval(() => setLeft(new Date(endIso) - Date.now()), 1000);
    return () => clearInterval(t);
  }, [endIso]);
  if (!endIso || left <= 0) return null;
  const h = Math.floor(left / 3600000), m = Math.floor(left / 60000) % 60, s = Math.floor(left / 1000) % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/* ── نجوم ── */
export function Stars({ value, size = 20, onChange }) {
  const [hover, setHover] = useState(0);
  return (
    <div style={{ display: "flex", gap: 3 }}>
      {[1,2,3,4,5].map(i => (
        <span key={i}
          onClick={() => onChange && onChange(i)}
          onMouseEnter={() => onChange && setHover(i)}
          onMouseLeave={() => onChange && setHover(0)}
          style={{ fontSize: size, cursor: onChange ? "pointer" : "default", color: i <= (hover || value) ? "var(--warn)" : "var(--line)", transition: "color .1s", lineHeight: 1 }}>★</span>
      ))}
    </div>
  );
}

/* ── كارد منتج مصغر ── */
export function ProductCard({ p }) {
  const pct = (p.oldPrice > p.price) ? Math.round(100 - (p.price / p.oldPrice) * 100) : null;
  return (
    <Link to={`/product/${p.id}`} style={{ textDecoration: "none", display: "block", background: "var(--surface)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", boxShadow: shadow.sm, overflow: "hidden", transition: "transform .2s, box-shadow .2s" }}
      onMouseOver={e => { e.currentTarget.style.transform = "translateY(-4px)"; e.currentTarget.style.boxShadow = shadow.md; }}
      onMouseOut={e => { e.currentTarget.style.transform = "translateY(0)"; e.currentTarget.style.boxShadow = shadow.sm; }}>
      <div style={{ height: 160, background: "var(--bg)", position: "relative", overflow: "hidden" }}>
        {p.image
          ? <img src={p.image} alt={prodName(p)} style={{ width: "100%", height: "100%", objectFit: "cover" }} onError={e => e.currentTarget.style.display="none"} />
          : <div style={{ width:"100%",height:"100%",display:"flex",alignItems:"center",justifyContent:"center",fontSize:32,opacity:.25 }}><IBox size={18} /></div>
        }
        {pct && <span style={{ position:"absolute",top:8,right:8,background: "var(--accent)", color: "var(--on-ink)",borderRadius:999,padding:"3px 8px",fontSize:11,fontWeight:800 }}>-{pct}%</span>}
      </div>
      <div style={{ padding: "12px 14px" }}>
        <div style={{ fontWeight: 700, fontSize: 13, color: "var(--text)", marginBottom: 6, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{prodName(p)}</div>
        <div style={{ display:"flex", alignItems:"center", gap:8 }}>
          <span style={{ fontWeight: 900, fontSize: 15, color: "var(--text)" }}>{fmtPrice(p.price)}</span>
          {p.oldPrice > p.price && <span style={{ textDecoration:"line-through", fontSize:12, color:"var(--text-3)" }}>{fmtPrice(p.oldPrice)}</span>}
        </div>
      </div>
    </Link>
  );
}

