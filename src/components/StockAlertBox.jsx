import React, { useState } from "react";
import { apiFetch } from "../api";
import { safeParse } from "../Theme";
import { IBell } from "./ui/icons";

export default function StockAlertBox({ productId, lang = "ar" }) {
  const isAr = lang === "ar";
  const user = safeParse("user");
  const [email, setEmail] = useState(user?.email || "");
  const [phone] = useState(user?.phone || "");
  const [status, setStatus] = useState("idle"); // idle | loading | sent | error
  const [message, setMessage] = useState("");

  const submit = async (e) => {
    e?.preventDefault?.();
    setMessage("");
    const em = email.trim().toLowerCase();
    if (!em && !phone) {
      setStatus("error");
      setMessage(isAr ? "أدخل بريدك الإلكتروني" : "Enter your email");
      return;
    }
    if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) {
      setStatus("error");
      setMessage(isAr ? "البريد الإلكتروني غير صحيح" : "Invalid email");
      return;
    }
    setStatus("loading");
    try {
      const res = await apiFetch("/api/stock-alerts", {
        method: "POST",
        body: { productId, email: em, phone },
      });
      setStatus("sent");
      setMessage(
        res?.already
          ? (isAr ? "أنت مسجّل مسبقاً، سنخبرك فور توفره" : "Already subscribed — you'll be notified")
          : (isAr ? "سنخبرك فور توفّر المنتج" : "We'll notify you when it's back")
      );
    } catch (err) {
      setStatus("error");
      setMessage(err?.message || (isAr ? "حدث خطأ، حاول لاحقاً" : "Something went wrong"));
    }
  };

  if (status === "sent") {
    return (
      <div style={{
        marginTop: 12, padding: "16px 18px",
        background: "var(--ok-bg)", border: "1px solid #D1FAE5",
        borderRadius: "var(--radius-lg)", display: "flex", alignItems: "center", gap: 10,
      }}>
        <span style={{ fontSize: 20 }}><IBell size={18} /></span>
        <span style={{ color: "var(--ok)", fontSize: 14, fontWeight: 600 }}>{message}</span>
      </div>
    );
  }

  return (
    <form onSubmit={submit} style={{
      marginTop: 12, padding: "16px 18px",
      background: "var(--bg)", border: "1px solid var(--line)",
      borderRadius: "var(--radius-lg)",
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
        <span style={{ fontSize: 20 }}><IBell size={18} /></span>
        <span style={{ color: "var(--text)", fontSize: 14, fontWeight: 700 }}>
          {isAr ? "خبّرني لما يرجع" : "Notify me when back in stock"}
        </span>
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={isAr ? "بريدك الإلكتروني" : "Your email"}
          style={{
            flex: 1, padding: "10px 12px", borderRadius: "var(--radius)",
            border: "1px solid var(--line)", background: "var(--surface)",
            fontSize: 14, fontFamily: "var(--font-body)",
            direction: "ltr", textAlign: isAr ? "right" : "left",
          }}
        />
        <button
          type="submit"
          disabled={status === "loading"}
          style={{
            padding: "10px 18px", borderRadius: "var(--radius)",
            background: "var(--ink)", color: "var(--on-ink)",
            border: "none", fontWeight: 700, fontSize: 13,
            cursor: status === "loading" ? "wait" : "pointer",
            fontFamily: "var(--font-body)",
            whiteSpace: "nowrap",
          }}>
          {status === "loading" ? "..." : (isAr ? "سجّلني" : "Notify me")}
        </button>
      </div>
      {status === "error" && (
        <div style={{ color: "var(--bad)", fontSize: 12, marginTop: 8 }}>{message}</div>
      )}
      <div style={{ fontSize: 11, color: "#9B9B9B", marginTop: 8 }}>
        {isAr ? "رسالة واحدة فقط لما يرجع. ما في spam." : "One email when restocked. No spam."}
      </div>
    </form>
  );
}
