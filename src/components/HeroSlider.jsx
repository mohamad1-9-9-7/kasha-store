import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

const AUTO_ROTATE_MS = 6500;

// Warm studio gradients used when a slide has no photo (and under the photo while it loads).
const FALLBACK = [
  "radial-gradient(circle at 26% 48%, rgba(214,180,122,.28) 0%, transparent 48%), linear-gradient(125deg, #DED4C5 0%, #EFEAE2 45%, #F6F3EE 100%)",
  "radial-gradient(circle at 24% 52%, rgba(196,148,92,.34) 0%, transparent 50%), linear-gradient(130deg, #D9C9B8 0%, #ECE2D7 48%, #F6F3EE 100%)",
];
const FALLBACK_DARK = "radial-gradient(circle at 25% 50%, rgba(139,58,44,.32) 0%, transparent 52%), linear-gradient(130deg, #1E1B19 0%, #3A322D 45%, #5C4B42 100%)";

const NOISE = "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 240 240' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

/*
 * Home hero: full-width photo behind the text, slow zoom (Ken Burns), fine grain,
 * a warm glow, and a fade from the text side so the words stay sharp.
 * slides: [{ key, eyebrow, title, text, image, dark?, primary: {to,label}, secondary?: {to,label} }]
 * dark: a deep slide with light text (in any theme).
 * Rotates every 6.5s (pauses on hover); dots + arrows; light parallax on scroll.
 */
export default function HeroSlider({ slides = [], lang = "ar" }) {
  const [idx, setIdx] = useState(0);
  const timerRef = useRef(null);
  const rootRef = useRef(null);
  const ar = lang === "ar";
  const n = slides.length;

  const start = () => {
    clearInterval(timerRef.current);
    if (n > 1) timerRef.current = setInterval(() => setIdx((i) => (i + 1) % n), AUTO_ROTATE_MS);
  };
  useEffect(() => { start(); return () => clearInterval(timerRef.current); }, [n]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (idx >= n) setIdx(0); }, [idx, n]);

  // Background moves a little slower than the page (skipped when the user prefers less motion).
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const y = window.scrollY;
        if (y > 800 || !rootRef.current) return;
        rootRef.current.style.setProperty("--hx-par", `${(y * 0.14).toFixed(1)}px`);
      });
    };
    window.addEventListener("scroll", on, { passive: true });
    return () => { window.removeEventListener("scroll", on); cancelAnimationFrame(raf); };
  }, []);

  if (n === 0) return null;
  const go = (i) => { setIdx((i + n) % n); start(); };

  return (
    <section ref={rootRef} className="hx" dir={ar ? "rtl" : "ltr"} onMouseEnter={() => clearInterval(timerRef.current)} onMouseLeave={start}>
      {slides.map((s, i) => {
        const on = i === idx;
        return (
          <div key={s.key || i} className={`hx-slide${on ? " is-on" : ""}${s.dark ? " is-dark" : ""}`} aria-hidden={!on}>
            <div className="hx-bg">
              {/* key restarts the slow zoom each time the slide comes back */}
              <div key={on ? `on-${idx}` : "off"} className="hx-media" style={{ background: s.dark ? FALLBACK_DARK : FALLBACK[i % FALLBACK.length] }}>
                {s.image && <img src={s.image} alt="" loading={i === 0 ? "eager" : "lazy"} fetchpriority={i === 0 ? "high" : "low"} onError={(e) => { e.currentTarget.style.display = "none"; }} />}
              </div>
            </div>
            <div className="hx-noise" />
            <div className="hx-glow" />
            <div className="hx-scrim" />
            <div className="hx-in">
              <div className="hx-copy">
                {s.eyebrow && <div className="hx-eyebrow">{s.eyebrow}</div>}
                {i === 0 ? <h1 className="hx-title">{s.title}</h1> : <h2 className="hx-title">{s.title}</h2>}
                {s.text && <p className="hx-text">{s.text}</p>}
                <div className="hx-cta">
                  {s.primary && <Link to={s.primary.to} className="btn-ink" tabIndex={on ? 0 : -1}>{s.primary.label}</Link>}
                  {s.secondary && <Link to={s.secondary.to} className="btn-line" tabIndex={on ? 0 : -1}>{s.secondary.label}</Link>}
                </div>
              </div>
            </div>
          </div>
        );
      })}

      {n > 1 && (
        <div className="hx-in hx-controls">
          <div className="hx-dots">
            {slides.map((_, i) => (
              <button key={i} className={`hx-dot${i === idx ? " is-on" : ""}`} onClick={() => go(i)} aria-label={`${ar ? "شريحة" : "Slide"} ${i + 1}`} />
            ))}
          </div>
          <div className="hx-arrows">
            <button className="hx-arrow" onClick={() => go(idx - 1)} aria-label={ar ? "السابق" : "Previous"}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="i-flip-ltr"><polyline points="9 18 15 12 9 6" /></svg>
            </button>
            <button className="hx-arrow" onClick={() => go(idx + 1)} aria-label={ar ? "التالي" : "Next"}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="i-flip-ltr"><polyline points="15 18 9 12 15 6" /></svg>
            </button>
          </div>
        </div>
      )}

      <style>{`
        .hx { position: relative; overflow: hidden; background: var(--surface-2); border-bottom: 1px solid var(--line); min-height: 480px; display: grid; }
        @media (min-width: 820px) { .hx { min-height: 540px; } }
        .hx-slide { grid-area: 1 / 1; position: relative; display: flex; align-items: center; padding: 48px 0 72px; opacity: 0; visibility: hidden; pointer-events: none; transition: opacity .9s cubic-bezier(.22,1,.36,1), visibility .9s; }
        .hx-slide.is-on { opacity: 1; visibility: visible; pointer-events: auto; z-index: 2; }
        .hx-bg { position: absolute; inset: -24px; overflow: hidden; z-index: 0; transform: translate3d(0, var(--hx-par, 0px), 0); will-change: transform; }
        .hx-media { width: 100%; height: 100%; }
        .hx-slide.is-on .hx-media { animation: hxBurns 14s ease-out forwards; }
        @keyframes hxBurns { from { transform: scale(1); } to { transform: scale(1.06) translate3d(-.6%, -.4%, 0); } }
        .hx-media img { width: 100%; height: 100%; object-fit: cover; display: block; opacity: .92; mix-blend-mode: multiply; }
        [dir="rtl"] .hx-media img { object-position: left center; }
        [dir="ltr"] .hx-media img { object-position: right center; }
        .hx-slide.is-dark .hx-media img { mix-blend-mode: normal; opacity: .72; }
        [data-theme="dark"] .hx-media img { mix-blend-mode: normal; opacity: .55; }
        .hx-noise { position: absolute; inset: 0; z-index: 1; pointer-events: none; opacity: .055; background-image: ${NOISE}; }
        .hx-glow { position: absolute; inset: 0; z-index: 1; pointer-events: none; background: radial-gradient(circle at 22% 50%, rgba(214,180,122,.24) 0%, transparent 45%); }
        [dir="ltr"] .hx-glow { background: radial-gradient(circle at 78% 50%, rgba(214,180,122,.24) 0%, transparent 45%); }
        /* Fade from the text side so the words stay crisp. */
        .hx-scrim { position: absolute; inset: 0; z-index: 2; pointer-events: none; --sc: 246,243,238; background: linear-gradient(to left, rgba(var(--sc),.96) 0%, rgba(var(--sc),.84) 38%, rgba(var(--sc),.25) 72%, rgba(var(--sc),.08) 100%); }
        [dir="ltr"] .hx-scrim { background: linear-gradient(to right, rgba(var(--sc),.96) 0%, rgba(var(--sc),.84) 38%, rgba(var(--sc),.25) 72%, rgba(var(--sc),.08) 100%); }
        [data-theme="dark"] .hx-scrim { --sc: 12,12,14; }
        .hx-slide.is-dark .hx-scrim { --sc: 20,18,17; }
        .hx-in { position: relative; z-index: 3; width: 100%; max-width: 1280px; margin: 0 auto; padding: 0 20px; }
        .hx-copy { max-width: 580px; }
        .hx-eyebrow { font-size: 11px; text-transform: uppercase; letter-spacing: .16em; color: var(--accent); font-weight: 600; margin-bottom: 12px; }
        .hx-title { font-family: var(--font-display); font-weight: 600; font-size: clamp(32px, 5vw, 54px); line-height: 1.15; margin: 0 0 16px; color: var(--text); text-wrap: balance; }
        .hx-text { font-size: 15px; color: var(--text-2); max-width: 500px; margin: 0 0 26px; line-height: 1.8; }
        .hx-cta { display: flex; flex-wrap: wrap; gap: 12px; }
        .hx-slide.is-on .hx-copy > * { animation: hxUp .8s cubic-bezier(.22,1,.36,1) both; }
        .hx-slide.is-on .hx-copy > *:nth-child(2) { animation-delay: .08s; }
        .hx-slide.is-on .hx-copy > *:nth-child(3) { animation-delay: .16s; }
        .hx-slide.is-on .hx-copy > *:nth-child(4) { animation-delay: .24s; }
        @keyframes hxUp { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
        .hx-slide.is-dark .hx-title { color: #F6F3EE; }
        .hx-slide.is-dark .hx-text { color: #D8D1C7; }
        .hx-slide.is-dark .hx-eyebrow { color: #D6B47A; }
        .hx-slide.is-dark .btn-line { color: #F6F3EE; border-color: rgba(246,243,238,.35); }
        .hx-slide.is-dark .btn-line:hover { border-color: #D6B47A; color: #D6B47A; }
        .hx-controls { position: absolute; bottom: 20px; left: 0; right: 0; z-index: 5; display: flex; align-items: center; justify-content: space-between; pointer-events: none; }
        .hx-controls > * { pointer-events: auto; }
        .hx-dots { display: flex; gap: 8px; }
        .hx-dot { width: 22px; height: 3px; padding: 0; border: none; background: var(--line-strong); cursor: pointer; transition: background .25s, width .25s; }
        .hx-dot.is-on { background: var(--accent); width: 38px; }
        .hx-arrows { display: flex; gap: 8px; }
        .hx-arrow { width: 34px; height: 34px; border: 1px solid var(--line); background: rgba(255,255,255,.72); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); color: var(--text); border-radius: var(--radius); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; transition: border-color .2s, color .2s; }
        [data-theme="dark"] .hx-arrow { background: rgba(21,21,24,.75); }
        .hx-arrow:hover { border-color: var(--accent); color: var(--accent); }
        @media (max-width: 640px) {
          .hx-slide { padding: 36px 0 72px; }
          /* On phones the photo sits under the whole text, so fade from the bottom too. */
          .hx-scrim { background: linear-gradient(to top, rgba(var(--sc),.97) 0%, rgba(var(--sc),.88) 45%, rgba(var(--sc),.45) 100%) !important; }
        }
        @media (prefers-reduced-motion: reduce) { .hx-slide.is-on .hx-media { animation: none; } }
      `}</style>
    </section>
  );
}
