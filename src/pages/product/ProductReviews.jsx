import React, { useEffect, useState } from "react";
import { shadow } from "../../Theme";
import { submitRating } from "../../hooks/useRatings";
import { Stars } from "./parts";
import { isConfigured as uploadsEnabled, uploadToCloudinary, compressImage } from "../../utils/cloudinary";

const MAX_PHOTOS = 3;
const fmtDay = (d, lang) => { try { return new Date(d).toLocaleDateString(lang === "ar" ? "ar-AE" : "en-AE", { year: "numeric", month: "short", day: "numeric" }); } catch { return ""; } };

/* قسم التقييمات بصفحة المنتج: المتوسط، نموذج التقييم، والقائمة */
export default function ProductReviews({ id, ratings, refreshRatings, avgRating, user, t, lang }) {
  const [myStars, setMyStars]       = useState(0);
  const [myComment, setMyComment]   = useState("");
  const [submitted, setSubmitted]   = useState(false);
  const [submittingRating, setSubmittingRating] = useState(false);
  const [photos, setPhotos]         = useState([]);   // uploaded URLs
  const [uploading, setUploading]   = useState(false);
  const isAr = lang === "ar";

  const addPhotos = async (files) => {
    const room = MAX_PHOTOS - photos.length;
    const list = Array.from(files || []).filter((f) => f.type.startsWith("image/")).slice(0, room);
    if (!list.length) return;
    setUploading(true);
    try {
      const urls = await Promise.all(list.map(async (f) => uploadToCloudinary(await compressImage(f))));
      setPhotos((p) => [...p, ...urls].slice(0, MAX_PHOTOS));
    } catch {
      alert(isAr ? "ما انرفعت الصورة، جرّب مرة تانية" : "Upload failed, try again");
    } finally { setUploading(false); }
  };

  /* تحميل تقييم المستخدم الحالي من البيانات المجلوبة */
  useEffect(() => {
    if (!user || !ratings.length) return;
    // The server marks the caller's own review (`mine`); the account id is not sent to shoppers.
    const mine = ratings.find(r => r.mine);
    if (mine) { setMyStars(mine.stars); setMyComment(mine.comment || ""); setPhotos(mine.photos || []); setSubmitted(true); }
  }, [ratings, user]);

  const handleSubmitRating = async () => {
    if (!myStars || submittingRating) return;
    if (!user) { alert(lang === "ar" ? "سجّل الدخول أولاً لتقييم المنتج" : "Please sign in to rate this product"); return; }
    try {
      setSubmittingRating(true);
      await submitRating(id, {
        stars: myStars,
        comment: myComment.trim(),
        name: user.name || "مستخدم",
        photos,
      });
      await refreshRatings();
      setSubmitted(true);
      alert(lang === "ar" ? "شكراً! تقييمك قيد المراجعة وسيظهر بعد موافقة الإدارة." : "Thanks! Your review is pending approval.");
    } catch (e) {
      alert((lang === "ar" ? "فشل إرسال التقييم: " : "Failed to submit review: ") + (e.message || ""));
    } finally {
      setSubmittingRating(false);
    }
  };

  return (
    <div style={{ background: "var(--surface)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", boxShadow: shadow.sm, padding: "28px", marginTop: 24, animation: "fadeUp .5s .1s ease both" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 22, flexWrap: "wrap", gap: 12 }}>
        <h2 style={{ fontWeight: 900, fontSize: 18, color: "var(--text)", margin: 0 }}>{t("ratings_title")}</h2>
        {ratings.length > 0 && (
          <div style={{ display: "flex", alignItems: "center", gap: 10, background: "var(--warn-bg)", borderRadius: "var(--radius-lg)", padding: "8px 16px" }}>
            <Stars value={Math.round(avgRating)} size={20} />
            <span style={{ fontWeight: 900, fontSize: 22, color: "var(--warn)" }}>{avgRating.toFixed(1)}</span>
            <span style={{ color: "var(--text-3)", fontSize: 13 }}>{t("ratings_avg")} {ratings.length} {t("ratings_count")}</span>
          </div>
        )}
      </div>

      {/* نموذج التقييم */}
      {user && !submitted && (
        <div style={{ background: "var(--bg)", borderRadius: "var(--radius-lg)", padding: "20px", marginBottom: 24, border: "1.5px dashed var(--accent)" }}>
          <div style={{ fontWeight: 700, fontSize: 15, color: "var(--text-2)", marginBottom: 12 }}>{t("rate_me")}</div>
          <Stars value={myStars} size={28} onChange={setMyStars} />
          <textarea placeholder={t("rate_comment_ph")} value={myComment} onChange={e => setMyComment(e.target.value)} rows={3}
            style={{ width: "100%", marginTop: 12, padding: "12px 14px", borderRadius: "var(--radius)", border: "1.5px solid var(--line)", fontSize: 14, fontFamily: "var(--font-body)", color: "var(--text-2)", background: "var(--surface)", resize: "vertical", boxSizing: "border-box", outline: "none" }}
            onFocus={e => e.target.style.borderColor = "var(--text)"} onBlur={e => e.target.style.borderColor = "var(--line)"} />
          {uploadsEnabled() && (
            <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap", alignItems: "center" }}>
              {photos.map((u, k) => (
                <div key={u} style={{ position: "relative" }}>
                  <img src={u} alt="" style={{ width: 64, height: 64, objectFit: "cover", borderRadius: "var(--radius)", border: "1px solid var(--line)" }} />
                  <button type="button" onClick={() => setPhotos((p) => p.filter((_, j) => j !== k))} aria-label={isAr ? "شيل الصورة" : "Remove photo"}
                    style={{ position: "absolute", top: -6, insetInlineEnd: -6, width: 22, height: 22, borderRadius: "50%", border: "none", background: "var(--ink)", color: "var(--on-ink)", fontSize: 12, cursor: "pointer" }}>✕</button>
                </div>
              ))}
              {photos.length < MAX_PHOTOS && (
                <label style={{ width: 64, height: 64, borderRadius: "var(--radius)", border: "1.5px dashed #999", display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", fontSize: 11, color: "var(--text-2)", cursor: uploading ? "wait" : "pointer", textAlign: "center" }}>
                  <input type="file" accept="image/*" multiple hidden disabled={uploading} onChange={(e) => { addPhotos(e.target.files); e.target.value = ""; }} />
                  {uploading ? "⏳" : <><span style={{ fontSize: 20 }}>📷</span>{isAr ? "صورة" : "Photo"}</>}
                </label>
              )}
            </div>
          )}
          <button onClick={handleSubmitRating} disabled={!myStars || submittingRating || uploading}
            style={{ marginTop: 12, padding: "10px 24px", background: myStars ? "var(--ink)" : "var(--surface-2)", color: myStars ? "var(--on-ink)" : "var(--text-3)", border: "none", borderRadius: "var(--radius)", fontWeight: 700, fontSize: 14, cursor: myStars && !submittingRating ? "pointer" : "not-allowed", fontFamily: "var(--font-body)", opacity: submittingRating ? 0.6 : 1 }}>
            {submittingRating ? (lang === "ar" ? "جاري الإرسال..." : "Sending...") : t("rate_submit")}
          </button>
        </div>
      )}

      {submitted && (
        <div style={{ background: "var(--ok-bg)", borderRadius: "var(--radius-lg)", padding: "12px 16px", marginBottom: 20, color: "var(--ok)", fontWeight: 700, fontSize: 14 }}>
          {t("rate_thanks")}
        </div>
      )}

      {!user && (
        <div style={{ background: "var(--tint)", borderRadius: "var(--radius-lg)", padding: "14px 16px", marginBottom: 20, color: "var(--text)", fontWeight: 700, fontSize: 14 }}>
          {t("rate_login")}
        </div>
      )}

      {/* قائمة التقييمات */}
      {ratings.length === 0 ? (
        <div style={{ textAlign: "center", padding: "32px", color: "var(--text-3)", background: "var(--bg)", borderRadius: "var(--radius-lg)", border: "2px dashed var(--line)" }}>
          <div style={{ fontSize: 36, marginBottom: 10 }}>⭐</div>
          <div style={{ fontWeight: 700 }}>{t("ratings_empty")}</div>
        </div>
      ) : (
        <div style={{ display: "grid", gap: 14 }}>
          {ratings.map((r, i) => (
            <div key={i} style={{ background: "var(--bg)", borderRadius: "var(--radius-lg)", padding: "16px 18px", border: "1px solid var(--line)", display: "flex", gap: 14, alignItems: "flex-start" }}>
              <div style={{ width: 42, height: 42, borderRadius: "50%", background: `hsl(${(r.name||"م").charCodeAt(0)*37}deg,60%,55%)`, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 900, fontSize: 16, flexShrink: 0 }}>
                {(r.name || "م").charAt(0)}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4, flexWrap: "wrap" }}>
                  <span style={{ fontWeight: 800, fontSize: 14, color: "var(--text)" }}>{r.name}</span>
                  <Stars value={r.stars} size={14} />
                  {r.verified && <span style={{ fontSize: 11, fontWeight: 800, color: "var(--ok)", background: "var(--ok-bg)", borderRadius: 999, padding: "2px 8px" }}>{isAr ? "اشترى المنتج" : "Verified buyer"}</span>}
                  <span style={{ fontSize: 12, color: "var(--text-3)", marginInlineStart: "auto" }}>{fmtDay(r.date, lang)}</span>
                </div>
                {r.comment && <p style={{ fontSize: 14, color: "var(--text-2)", lineHeight: 1.7, margin: 0 }}>{r.comment}</p>}
                {r.photos?.length > 0 && (
                  <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                    {r.photos.map((u, k) => (
                      <a key={k} href={u} target="_blank" rel="noreferrer noopener">
                        <img src={u} alt={isAr ? "صورة من الزبون" : "Customer photo"} loading="lazy" style={{ width: 72, height: 72, objectFit: "cover", borderRadius: "var(--radius)", border: "1px solid var(--line)" }} />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
