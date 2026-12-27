import React, { useEffect, useState } from "react";
import { useLang } from "../context/LanguageContext";
import { IGift } from "./ui/icons";

// Shown at most once per week per device.
const STORAGE_KEY = "kx_exit_popup_shown_at";
const COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 1 week
const COUPON_CODE = "COMEBACK10";

// Mobile trigger: 30s of idle time after any interaction, OR back-forward cache restore.
// Desktop trigger: mouse leaves window from the top edge.
export default function ExitIntentPopup() {
  const { lang } = useLang();
  const isAr = lang === "ar";
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    // Respect cooldown
    try {
      const last = Number(localStorage.getItem(STORAGE_KEY) || "0");
      if (Date.now() - last < COOLDOWN_MS) return;
    } catch {}

    let fired = false;
    const fire = () => {
      if (fired) return;
      fired = true;
      setOpen(true);
      try { localStorage.setItem(STORAGE_KEY, String(Date.now())); } catch {}
    };

    // Desktop: mouseout to top of window
    const onMouseOut = (e) => {
      if (fired) return;
      if (e.clientY <= 0 && !e.relatedTarget && !e.toElement) fire();
    };

    // Mobile: trigger after user has been on page >20s AND scrolled at least once
    let scrolled = false;
    const onScroll = () => { scrolled = true; };
    const mobileTimer = setTimeout(() => {
      if (scrolled && window.innerWidth < 768) fire();
    }, 20000);

    document.addEventListener("mouseout", onMouseOut);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      document.removeEventListener("mouseout", onMouseOut);
      window.removeEventListener("scroll", onScroll);
      clearTimeout(mobileTimer);
    };
  }, []);

  const close = () => setOpen(false);
  const copy = () => {
    try {
      navigator.clipboard.writeText(COUPON_CODE);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  if (!open) return null;

  return (
    <div className="ei-overlay" dir={isAr ? "rtl" : "ltr"} onClick={close}>
      <div className="ei-card" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true">
        <button className="ei-close" onClick={close} aria-label="Close">•</button>

        <div className="ei-emoji"><IGift size={18} /></div>
        <h2 className="ei-title">
          {isAr ? "استنى! قبل ما تطلع..." : "Wait! Before you go..."}
        </h2>
        <p className="ei-sub">
          {isAr
            ? "خذ خصم 10% على طلبك الأول! اكتب الكوبون عند الدفع."
            : "Get 10% off your first order! Apply the coupon at checkout."}
        </p>

        <div className="ei-code-wrap">
          <div className="ei-code">{COUPON_CODE}</div>
          <button className="ei-copy" onClick={copy}>
            {copied ? (isAr ? "تم النسخ" : "Copied") : (isAr ? "نسخ" : "Copy")}
          </button>
        </div>

        <div className="ei-note">
          {isAr ? "العرض صالح لمدة 24 ساعة فقط" : "Offer valid for 24 hours only"}
        </div>

        <button onClick={close} className="ei-dismiss">
          {isAr ? "متابعة التسوق ن" : "Continue Shopping ن"}
        </button>
      </div>

      <style>{`
        .ei-overlay {
          position: fixed; inset: 0; z-index: 9999;
          background: rgba(10,14,39,0.78);
          backdrop-filter: blur(6px);
          display: flex; align-items: center; justify-content: center;
          padding: 20px;
          animation: ei-fade .25s ease;
          font-family: var(--font-body);
        }
        @keyframes ei-fade { from { opacity: 0 } to { opacity: 1 } }
        @keyframes ei-pop {
          0% { opacity: 0; transform: scale(0.85); }
          60% { opacity: 1; transform: scale(1.03); }
          100% { opacity: 1; transform: scale(1); }
        }
        .ei-card {
          position: relative;
          background: linear-gradient(145deg, var(--surface) 0%, var(--bg) 100%);
          border-radius: var(--radius-lg);
          padding: 32px 28px 24px;
          max-width: 400px;
          width: 100%;
          text-align: center;
          box-shadow: 0 30px 80px rgba(0,0,0,0.4);
          animation: ei-pop .4s cubic-bezier(.17,.89,.32,1.28);
          border: 2px solid rgba(236,72,153,0.2);
        }
        .ei-close {
          position: absolute; top: 12px; left: 12px;
          width: 32px; height: 32px;
          background: var(--surface-2);
          border: none;
          border-radius: 50%;
          cursor: pointer;
          font-size: 14px;
          color: var(--text-2);
          display: flex; align-items: center; justify-content: center;
        }
        [dir="rtl"] .ei-close { left: auto; right: 12px; }
        .ei-emoji { font-size: 56px; margin-bottom: 8px; animation: ei-bounce 2s infinite; }
        @keyframes ei-bounce {
          0%, 100% { transform: translateY(0) rotate(-5deg); }
          50% { transform: translateY(-8px) rotate(5deg); }
        }
        .ei-title {
          margin: 0 0 8px;
          font-size: 22px;
          font-weight: 900;
          color: var(--text);
          background: linear-gradient(135deg, var(--accent), #F97316);
          -webkit-background-clip: text;
          background-clip: text;
          -webkit-text-fill-color: transparent;
        }
        .ei-sub { margin: 0 0 20px; font-size: 14px; color: var(--text-2); line-height: 1.6; }
        .ei-code-wrap {
          display: flex; align-items: stretch;
          border: 2px dashed var(--accent);
          border-radius: var(--radius-lg);
          overflow: hidden;
          margin-bottom: 14px;
        }
        .ei-code {
          flex: 1;
          padding: 14px;
          font-family: monospace;
          font-weight: 900;
          font-size: 20px;
          color: #BE185D;
          letter-spacing: 2px;
          background: rgba(236,72,153,0.05);
        }
        .ei-copy {
          padding: 14px 20px;
          background: linear-gradient(135deg, var(--accent), #F97316);
          color: white;
          border: none;
          font-weight: 900;
          font-size: 13px;
          cursor: pointer;
          font-family: var(--font-body);
        }
        .ei-note { font-size: 12px; color: var(--text-3); font-weight: 600; margin-bottom: 14px; }
        .ei-dismiss {
          width: 100%; padding: 13px;
          background: var(--ink); color: white;
          border: none; border-radius: var(--radius-lg);
          font-weight: 800; font-size: 14px;
          cursor: pointer;
          font-family: var(--font-body);
          transition: transform .15s;
        }
        .ei-dismiss:active { transform: scale(0.97); }
      `}</style>
    </div>
  );
}
