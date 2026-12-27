import React, { useEffect, useState } from "react";

/**
 * Order placed: a calm full-screen card — check mark, order number, and a small
 * truck that drives in along a line. Closes itself and calls onDone.
 *   {show && <TruckSuccess orderId={...} itemsCount={3} lang="ar" onDone={...} />}
 */
export default function TruckSuccess({ orderId, lang = "ar", onDone, durationMs = 3800 }) {
  const [leaving, setLeaving] = useState(false);
  const [visible, setVisible] = useState(true);
  const ar = lang === "ar";

  useEffect(() => {
    const t1 = setTimeout(() => setLeaving(true), durationMs - 350);
    const t2 = setTimeout(() => { setVisible(false); onDone?.(); }, durationMs);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [durationMs, onDone]);

  if (!visible) return null;

  return (
    <div className={`ts${leaving ? " is-leaving" : ""}`} dir={ar ? "rtl" : "ltr"} role="status" aria-live="polite">
      <div className="ts-card">
        <svg className="ts-check" viewBox="0 0 52 52" width="56" height="56" aria-hidden="true">
          <circle cx="26" cy="26" r="25" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" d="M15 27l7 7 15-16" />
        </svg>
        <h2 className="ts-title">{ar ? "تم تأكيد طلبك" : "Your order is confirmed"}</h2>
        {orderId && (
          <p className="ts-sub">
            {ar ? "رقم الطلب" : "Order number"}: <b dir="ltr">#{String(orderId).slice(-8).toUpperCase()}</b>
          </p>
        )}
        <div className="ts-lane" aria-hidden="true">
          <div className="ts-truck">
            <svg width="78" height="44" viewBox="0 0 80 46" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="2" y="8" width="46" height="28" rx="2" fill="currentColor" fillOpacity=".12" />
              <path d="M48 16h16l10 10v10H48V16z" fill="currentColor" fillOpacity=".22" />
              <circle cx="18" cy="38" r="6" fill="var(--surface)" />
              <circle cx="62" cy="38" r="6" fill="var(--surface)" />
            </svg>
          </div>
        </div>
        <p className="ts-note">{ar ? "رح نتواصل معك قريباً لتأكيد التوصيل." : "We'll contact you soon to confirm delivery."}</p>
      </div>
      <style>{`
        .ts { position: fixed; inset: 0; z-index: 2000; background: rgba(12,12,14,.58); backdrop-filter: blur(2px); display: flex; align-items: center; justify-content: center; padding: 16px; font-family: var(--font-body); animation: tsIn .25s ease; }
        .ts.is-leaving { animation: tsOut .35s ease forwards; }
        .ts-card { width: 100%; max-width: 460px; background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); box-shadow: var(--shadow-lg, 0 20px 56px rgba(0,0,0,.25)); padding: 40px 28px 32px; text-align: center; animation: tsUp .45s cubic-bezier(.22,1,.36,1); }
        .ts-check { color: var(--accent); margin: 0 auto 14px; display: block; }
        .ts-check circle { stroke-dasharray: 160; stroke-dashoffset: 160; animation: tsDraw .6s ease forwards; }
        .ts-check path { stroke-dasharray: 48; stroke-dashoffset: 48; animation: tsDraw .35s .5s ease forwards; }
        .ts-title { font-family: var(--font-display); font-weight: 600; font-size: clamp(24px, 4vw, 30px); color: var(--accent); margin: 0 0 6px; }
        .ts-sub { font-size: 13px; color: var(--text-2); margin: 0; }
        .ts-sub b { color: var(--text); font-variant-numeric: tabular-nums; }
        .ts-lane { position: relative; height: 70px; border-bottom: 2px solid var(--line); overflow: hidden; margin: 22px auto 16px; max-width: 360px; color: var(--accent); }
        .ts-truck { position: absolute; bottom: 4px; animation: tsDrive 2.4s ease-in-out forwards; }
        [dir="rtl"] .ts-truck { transform: scaleX(-1); animation-name: tsDriveRtl; }
        .ts-note { font-size: 12px; color: var(--text-3); margin: 0; }
        @keyframes tsIn { from { opacity: 0; } }
        @keyframes tsOut { to { opacity: 0; } }
        @keyframes tsUp { from { opacity: 0; transform: translateY(12px); } }
        @keyframes tsDraw { to { stroke-dashoffset: 0; } }
        @keyframes tsDrive { 0% { left: -90px; } 60%, 100% { left: calc(50% - 39px); } }
        @keyframes tsDriveRtl { 0% { left: calc(100% + 10px); } 60%, 100% { left: calc(50% - 39px); } }
        @media (prefers-reduced-motion: reduce) { .ts-truck { animation: none; left: calc(50% - 39px); } }
      `}</style>
    </div>
  );
}
