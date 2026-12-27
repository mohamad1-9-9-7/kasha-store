import React, { useEffect, useState } from "react";
import { fetchAllRatings, moderateRating, adminDeleteRating } from "../../hooks/useRatings";
import { shadow, r, inputBase, btnPrimary, focusIn, focusOut, fmt } from "../../Theme";
import { CARD, lbl } from "./shared";

/* ════════════════════════════════════════════════════════════════
   RatingsModeration — تبويب مراجعة التقييمات
   ════════════════════════════════════════════════════════════════ */
export default function RatingsModeration({ products }) {
  const [ratings, setRatings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("pending"); // pending | approved | all
  const [busyKey, setBusyKey] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const data = await fetchAllRatings();
      setRatings(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const productName = (id) => {
    const p = products.find(x => String(x.id) === String(id));
    return p?.name || `منتج ${id}`;
  };

  const filtered = ratings.filter(r => {
    if (filter === "pending")  return r.approved !== true;
    if (filter === "approved") return r.approved === true;
    return true;
  });

  const act = async (r, action) => {
    const key = `${r.productId}:${r.userId}`;
    setBusyKey(key);
    try {
      if (action === "approve") await moderateRating(r.productId, r.userId, true);
      if (action === "reject")  await moderateRating(r.productId, r.userId, false);
      if (action === "delete")  {
        if (!confirm("حذف التقييم نهائياً؟")) { setBusyKey(""); return; }
        await adminDeleteRating(r.productId, r.userId);
      }
      await load();
    } catch (e) {
      alert("فشل العملية: " + (e.message || ""));
    } finally {
      setBusyKey("");
    }
  };

  const counts = {
    pending:  ratings.filter(r => r.approved !== true).length,
    approved: ratings.filter(r => r.approved === true).length,
    all:      ratings.length,
  };

  return (
    <div style={{ display: "grid", gap: 18, animation: "fadeUp .4s ease both" }}>
      {/* فلاتر */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {[
          { key: "pending",  label: `قيد المراجعة (${counts.pending})`,  col: "var(--warn)", bg: "var(--warn-bg)" },
          { key: "approved", label: `مقبولة (${counts.approved})`,        col: "var(--ok)", bg: "var(--ok-bg)" },
          { key: "all",      label: `الكل (${counts.all})`,               col: "#6B6B6B", bg: "var(--surface-2)" },
        ].map(f => (
          <button key={f.key} onClick={() => setFilter(f.key)}
            style={{
              padding: "10px 18px", borderRadius: "var(--radius)",
              background: filter === f.key ? f.col : f.bg,
              color: filter === f.key ? "#fff" : f.col,
              border: "none", fontWeight: 600, fontSize: 13, cursor: "pointer",
              fontFamily: "var(--font-body)",
            }}>
            {f.label}
          </button>
        ))}
        <button onClick={load}
          style={{ padding: "10px 14px", borderRadius: "var(--radius)", background: "var(--tint)", color: "var(--text)", border: "none", fontWeight: 600, fontSize: 13, cursor: "pointer", fontFamily: "var(--font-body)", marginInlineStart: "auto" }}>تحديث
        </button>
      </div>

      {/* القائمة */}
      {loading ? (
        <div style={{ padding: 40, textAlign: "center", color: "var(--text-2)" }}>جاري التحميل...</div>
      ) : filtered.length === 0 ? (
        <div style={{ padding: 40, textAlign: "center", background: "var(--surface)", borderRadius: "var(--radius-lg)", border: "2px dashed var(--line)" }}>
          <div style={{ color: "var(--text-2)", fontWeight: 700 }}>
            {filter === "pending" ? "لا توجد تقييمات قيد المراجعة" : "لا توجد تقييمات"}
          </div>
        </div>
      ) : (
        <div style={{ display: "grid", gap: 12 }}>
          {filtered.map(r => {
            const key = `${r.productId}:${r.userId}`;
            const busy = busyKey === key;
            return (
              <div key={key} style={{
                background: "var(--surface)", borderRadius: "var(--radius-lg)",
                border: `1px solid ${r.approved ? "var(--ok)" : "var(--warn)"}`,
                padding: "16px 18px",
              }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, marginBottom: 8 }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14, color: "var(--text)" }}>
                      {r.name} — {"★".repeat(r.stars || 0)}{"☆".repeat(5 - (r.stars || 0))}
                    </div>
                    <div style={{ fontSize: 12, color: "var(--text-2)", marginTop: 3 }}>
                      على: <b>{productName(r.productId)}</b>
                    </div>
                    <div style={{ fontSize: 11, color: "var(--text-3)", marginTop: 2, direction: "ltr", textAlign: "right" }}>
                      {r.userId} · {r.date ? new Date(r.date).toLocaleString("ar-AE") : ""}
                    </div>
                  </div>
                  <span style={{
                    background: r.approved ? "var(--ok-bg)" : "var(--warn-bg)",
                    color: r.approved ? "var(--ok)" : "var(--warn)",
                    borderRadius: 999, padding: "4px 10px", fontSize: 11, fontWeight: 600,
                  }}>
                    {r.approved ? "مقبول" : "قيد المراجعة"}
                  </span>
                </div>
                {r.comment && (
                  <div style={{
                    background: "var(--bg)", borderRadius: "var(--radius)", padding: "10px 14px",
                    fontSize: 13, color: "var(--text-2)", marginTop: 8, lineHeight: 1.6,
                  }}>
                    {r.comment}
                  </div>
                )}
                {r.photos?.length > 0 && (
                  <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                    {r.photos.map((u, k) => (
                      <a key={k} href={u} target="_blank" rel="noreferrer noopener">
                        <img src={u} alt="" style={{ width: 64, height: 64, objectFit: "cover", borderRadius: "var(--radius)", border: "1px solid var(--line)" }} />
                      </a>
                    ))}
                  </div>
                )}
                {r.verified && <div style={{ fontSize: 12, color: "var(--ok)", fontWeight: 700, marginTop: 6 }}>اشترى المنتج</div>}
                <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                  {!r.approved && (
                    <button disabled={busy} onClick={() => act(r, "approve")}
                      style={{ background: "var(--ok)", color: "#fff", border: "none", borderRadius: "var(--radius)", padding: "8px 16px", fontWeight: 600, fontSize: 13, cursor: busy ? "wait" : "pointer", fontFamily: "var(--font-body)" }}>قبول
                    </button>
                  )}
                  {r.approved && (
                    <button disabled={busy} onClick={() => act(r, "reject")}
                      style={{ background: "var(--warn)", color: "#fff", border: "none", borderRadius: "var(--radius)", padding: "8px 16px", fontWeight: 600, fontSize: 13, cursor: busy ? "wait" : "pointer", fontFamily: "var(--font-body)" }}>إخفاء
                    </button>
                  )}
                  <button disabled={busy} onClick={() => act(r, "delete")}
                    style={{ background: "var(--bad-bg)", color: "var(--bad)", border: "1px solid var(--bad)", borderRadius: "var(--radius)", padding: "8px 16px", fontWeight: 600, fontSize: 13, cursor: busy ? "wait" : "pointer", fontFamily: "var(--font-body)" }}>حذف
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

