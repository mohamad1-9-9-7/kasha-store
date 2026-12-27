import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";

// Flash sale that resets every 24 hours. Timer anchor is stored in localStorage
// so each user sees a consistent countdown they can trust, not a page-refresh reset.
const STORAGE_KEY = "kx_flash_sale_end";
const DURATION_MS = 24 * 60 * 60 * 1000; // 24 hours

function getEndTime() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const t = Number(stored);
      if (t > Date.now()) return t;
    }
  } catch {}
  const next = Date.now() + DURATION_MS;
  try { localStorage.setItem(STORAGE_KEY, String(next)); } catch {}
  return next;
}

function pad(n) { return String(Math.max(0, n)).padStart(2, "0"); }

export default function FlashSaleBanner({ lang = "ar", ctaHref = "/home#deals" }) {
  const isAr = lang === "ar";
  const [end, setEnd] = useState(getEndTime);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (now >= end) {
      try { localStorage.removeItem(STORAGE_KEY); } catch {}
      setEnd(getEndTime());
    }
  }, [now, end]);

  const diff = Math.max(0, end - now);
  const hours   = Math.floor(diff / (60 * 60 * 1000));
  const minutes = Math.floor((diff % (60 * 60 * 1000)) / (60 * 1000));
  const seconds = Math.floor((diff % (60 * 1000)) / 1000);

  return (
    <section className="fs-wrap" dir={isAr ? "rtl" : "ltr"}>
      <div className="fs-inner">
        <div className="fs-left">
          <div>
            <div className="fs-title">{isAr ? "عرض لفترة محدودة" : "Limited Time Offer"}</div>
            <div className="fs-sub">{isAr ? "خصومات تصل إلى 50%" : "Up to 50% off selected items"}</div>
          </div>
        </div>

        <div className="fs-timer" aria-label={isAr ? "الوقت المتبقي" : "Time left"}>
          <TimeBox value={pad(hours)}   label={isAr ? "ساعة" : "H"} />
          <span className="fs-colon">:</span>
          <TimeBox value={pad(minutes)} label={isAr ? "دقيقة" : "M"} />
          <span className="fs-colon">:</span>
          <TimeBox value={pad(seconds)} label={isAr ? "ثانية" : "S"} />
        </div>

        <Link to={ctaHref} className="fs-cta">{isAr ? "تسوق الآن" : "Shop Now"}</Link>
      </div>

      <style>{`
        .fs-wrap {
          background: var(--bg);
          color: var(--text);
          font-family: var(--font-body);
          border-bottom: 1px solid var(--line);
        }
        .fs-inner {
          max-width: 1400px;
          margin: 0 auto;
          padding: 14px 20px;
          display: flex;
          align-items: center;
          gap: 20px;
          flex-wrap: wrap;
          justify-content: center;
        }
        .fs-left { display: flex; align-items: center; gap: 10px; flex: 1 1 auto; min-width: 180px; }
        .fs-flame { display: none; }
        .fs-title { font-size: 11px; font-weight: 600; line-height: 1; color: var(--accent); letter-spacing: 2px; text-transform: uppercase; }
        .fs-sub   { font-size: 13px; font-weight: 500; color: var(--text); margin-top: 6px; }
        .fs-timer { display: inline-flex; align-items: center; gap: 3px; }
        .fs-colon { font-size: 14px; font-weight: 500; color: var(--text-2); }
        .fs-cta {
          background: transparent;
          color: var(--text);
          padding: 8px 18px;
          border: 1px solid var(--text);
          font-weight: 600;
          font-size: 12px;
          text-decoration: none;
          white-space: nowrap;
          letter-spacing: 0.5px;
          text-transform: uppercase;
          transition: background .18s, color .18s;
        }
        .fs-cta:hover { background: var(--ink); color: var(--on-ink); }
        @media (max-width: 500px) {
          .fs-inner { gap: 10px; padding: 12px 14px; }
          .fs-sub { font-size: 12px; }
        }
      `}</style>
    </section>
  );
}

function TimeBox({ value, label }) {
  return (
    <div className="fs-tb">
      <div className="fs-tb-val">{value}</div>
      <div className="fs-tb-lbl">{label}</div>
      <style>{`
        .fs-tb {
          background: transparent;
          padding: 2px 6px;
          min-width: 32px;
          text-align: center;
        }
        .fs-tb-val {
          font-size: 14px;
          font-weight: 600;
          line-height: 1;
          font-variant-numeric: tabular-nums;
          color: var(--text);
        }
        .fs-tb-lbl { font-size: 9px; font-weight: 500; color: var(--text-2); margin-top: 2px; letter-spacing: 0.5px; text-transform: uppercase; }
      `}</style>
    </div>
  );
}
