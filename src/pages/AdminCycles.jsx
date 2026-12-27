import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiFetch } from "../api";
import AdminLayout from "../components/AdminLayout";

const fmt = n => (Number(n) || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function StatCard({ label, value, color = "#1A1A1A", bg = "var(--tint)", suffix = "AED" }) {
  return (
    <div style={{ background: "var(--surface)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", boxShadow: "none", padding: 18 }}>
      <div style={{ fontSize: 12, color: "var(--text-2)", fontWeight: 700, marginBottom: 6 }}>{label}</div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
        <span style={{ fontSize: 24, fontWeight: 700, color }}>{fmt(value)}</span>
        <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text-3)" }}>{suffix}</span>
      </div>
      <div style={{ marginTop: 10, height: 4, background: bg, borderRadius: 999 }} />
    </div>
  );
}

export default function AdminCycles() {
  const nav = useNavigate();
  const [current, setCurrent] = useState(null);
  const [stats, setStats] = useState(null);
  const [cycles, setCycles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  // New cycle form state
  const [capital, setCapital] = useState("");
  const [notes, setNotes] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      setLoading(true);
      const [cur, all] = await Promise.all([
        apiFetch("/api/cycles/current"),
        apiFetch("/api/cycles"),
      ]);
      setCurrent(cur.cycle);
      setStats(cur.stats);
      setCycles(Array.isArray(all) ? all : []);
    } catch (e) {
      setErr(e?.message || "خطأ في التحميل");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function startCycle() {
    if (busy) return;
    if (!capital || Number(capital) <= 0) { alert("أدخل رأس المال"); return; }
    setBusy(true);
    try {
      await apiFetch("/api/cycles", { method: "POST", body: JSON.stringify({ capital: Number(capital), notes }) });
      setCapital(""); setNotes(""); setShowNew(false);
      await load();
    } catch (e) {
      alert(e?.message || "فشل البدء");
    } finally { setBusy(false); }
  }

  async function closeCycle() {
    if (!current) return;
    if (!confirm("هل تريد إغلاق الدورة الحالية؟ سيتم حفظ الأرقام كـ snapshot نهائي.")) return;
    setBusy(true);
    try {
      await apiFetch(`/api/cycles/${current.id}/close`, { method: "POST" });
      await load();
    } catch (e) { alert(e?.message || "فشل الإغلاق"); }
    finally { setBusy(false); }
  }

  const liveNetProfit = stats?.netProfit || 0;
  const roi = current?.capital > 0 ? ((liveNetProfit / current.capital) * 100) : 0;
  const partners = current?.partners || [];

  return (
    <AdminLayout title="دورات رأس المال" desc="تابع كل دفعة بضاعة: قديش صرفت، قديش بعت، وقديش رجعلك.">

      {loading && <div style={{ textAlign: "center", color: "var(--text-2)", padding: 40 }}>جاري التحميل...</div>}
      {err && <div style={{ background: "var(--bad-bg)", color: "var(--bad)", padding: 14, borderRadius: "var(--radius)", marginBottom: 14 }}>{err}</div>}

      {/* ═ Current cycle ═ */}
      {!loading && !current && !showNew && (
        <div style={{ background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 3, padding: "48px 24px", textAlign: "center", marginBottom: 20 }}>
          <h2 style={{ margin: "0 0 6px", fontSize: 16, fontWeight: 600 }}>ما في دورة مفتوحة</h2>
          <p style={{ margin: "0 0 18px", fontSize: 13, color: "var(--text-3)" }}>ابدأ دورة جديدة لتتابع رأس المال والأرباح وحصص الشركاء.</p>
          <button onClick={() => setShowNew(true)} className="a-btn">+ بدء دورة جديدة</button>
        </div>
      )}

      {showNew && (
        <div style={{ background: "var(--surface)", borderRadius: "var(--radius-lg)", padding: 20, border: "1px solid var(--text)", marginBottom: 20 }}>
          <h3 style={{ margin: "0 0 14px", fontSize: 16, fontWeight: 700, color: "var(--text)" }}>بدء دورة جديدة</h3>
          <label style={{ display: "block", fontSize: 13, fontWeight: 700, color: "var(--text-2)", marginBottom: 6 }}>رأس المال المستثمر (درهم)</label>
          <input type="number" value={capital} onChange={e => setCapital(e.target.value)} placeholder="مثلاً: 500" style={{ width: "100%", padding: 14, fontSize: 16, borderRadius: "var(--radius)", border: "1px solid var(--line)", marginBottom: 14, fontFamily: "var(--font-body)", direction: "rtl" }} />
          <label style={{ display: "block", fontSize: 13, fontWeight: 700, color: "var(--text-2)", marginBottom: 6 }}>ملاحظات (اختياري)</label>
          <input type="text" value={notes} onChange={e => setNotes(e.target.value)} placeholder="مثلاً: شراء بضاعة من دبي" style={{ width: "100%", padding: 14, fontSize: 16, borderRadius: "var(--radius)", border: "1px solid var(--line)", marginBottom: 14, fontFamily: "var(--font-body)", direction: "rtl" }} />
          <div style={{ display: "flex", gap: 10 }}>
            <button onClick={startCycle} disabled={busy} style={{ flex: 2, padding: 14, background: "var(--ink)", color: "var(--on-ink)", border: "none", borderRadius: "var(--radius)", fontWeight: 700, fontSize: 15, cursor: "pointer", fontFamily: "var(--font-body)", opacity: busy ? 0.5 : 1 }}>{busy ? "..." : "ابدأ"}</button>
            <button onClick={() => { setShowNew(false); setCapital(""); setNotes(""); }} style={{ flex: 1, padding: 14, background: "var(--surface-2)", color: "var(--text-2)", border: "none", borderRadius: "var(--radius)", fontWeight: 700, fontSize: 14, cursor: "pointer", fontFamily: "var(--font-body)" }}>إلغاء</button>
          </div>
        </div>
      )}

      {current && (
        <div style={{ marginBottom: 24 }}>
          {/* Current cycle header */}
          <div style={{ background: "var(--ink)", color: "var(--on-ink)", borderRadius: "var(--radius-lg)", padding: 20, marginBottom: 14, position: "relative", overflow: "hidden" }}>
            <div style={{ position: "absolute", top: -40, left: -40, width: 160, height: 160, borderRadius: "50%", background: "rgba(139,92,246,0.2)", filter: "blur(40px)" }} />
            <div style={{ position: "relative" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                <span style={{ background: "rgba(16,185,129,0.25)", border: "1px solid rgba(16,185,129,0.5)", color: "#A7F3D0", padding: "4px 12px", borderRadius: 999, fontSize: 11, fontWeight: 600 }}>● دورة مفتوحة</span>
                <span style={{ fontSize: 24, fontWeight: 700 }}>#{current.number}</span>
              </div>
              <div style={{ fontSize: 13, color: "var(--line-strong)" }}>بدأت في</div>
              <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 14 }}>{new Date(current.startedAt).toLocaleString("ar-AE")}</div>
              {current.notes && <div style={{ fontSize: 13, color: "var(--text-3)", fontStyle: "italic" }}>‌ {current.notes}</div>}
            </div>
          </div>

          {/* Stats grid */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 14 }}>
            <StatCard label="رأس المال" value={current.capital} color="#1A1A1A" bg="var(--tint)" />
            <StatCard label="إجمالي المبيعات" value={stats?.totalSales || 0} color="var(--text-2)" bg="#E0F2FE" />
            <StatCard label="إجمالي التكلفة" value={stats?.totalCost || 0} color="var(--warn)" bg="var(--warn-bg)" />
            <StatCard label="صافي الربح" value={liveNetProfit} color={liveNetProfit >= 0 ? "var(--ok)" : "var(--bad)"} bg={liveNetProfit >= 0 ? "var(--ok-bg)" : "#FEE2E2"} />
          </div>

          {/* ROI */}
          <div style={{ background: "var(--surface)", borderRadius: "var(--radius-lg)", padding: 18, border: "1px solid var(--line)", boxShadow: "none", marginBottom: 14 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <span style={{ fontSize: 13, color: "var(--text-2)", fontWeight: 700 }}>نسبة الربح على رأس المال (ROI)</span>
              <span style={{ fontSize: 22, fontWeight: 700, color: roi >= 0 ? "var(--ok)" : "var(--bad)" }}>{roi.toFixed(1)}%</span>
            </div>
            <div style={{ height: 8, background: "var(--surface-2)", borderRadius: 999, overflow: "hidden" }}>
              <div style={{ height: "100%", width: `${Math.min(100, Math.max(0, roi))}%`, background: "var(--ok)", transition: "width .4s" }} />
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10, fontSize: 11, color: "var(--text-3)", fontWeight: 600 }}>
              <span>{stats?.orderCount || 0} طلب</span>
              <span>{stats?.itemsSold || 0} قطعة مباعة</span>
            </div>
          </div>

          {/* Partners */}
          <div style={{ background: "var(--surface)", borderRadius: "var(--radius-lg)", padding: 18, border: "1px solid var(--line)", boxShadow: "none", marginBottom: 14 }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text)", marginBottom: 12 }}>حصص الشركاء من الربح</div>
            {partners.map((pt, i) => {
              const share = (liveNetProfit * (Number(pt.percent) || 0)) / 100;
              return (
                <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderBottom: i < partners.length - 1 ? "1px dashed #F0EDE6" : "none" }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text)" }}>{pt.name}</div>
                    <div style={{ fontSize: 11, color: "var(--text-3)" }}>{pt.percent}% من الربح</div>
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 700, color: share >= 0 ? "var(--ok)" : "var(--bad)" }}>{fmt(share)}</div>
                </div>
              );
            })}
          </div>

          {/* Close button */}
          <button onClick={closeCycle} disabled={busy} style={{ width: "100%", padding: 14, background: "var(--bad-bg)", color: "var(--bad)", border: "1px solid var(--bad)", borderRadius: "var(--radius-lg)", fontWeight: 600, fontSize: 14, cursor: "pointer", fontFamily: "var(--font-body)" }}>
            {busy ? "..." : "إغلاق الدورة الحالية"}
          </button>
        </div>
      )}

      {/* ═ Cycle history ═ */}
      {cycles.filter(c => c.closedAt).length > 0 && (
        <div style={{ marginTop: 10 }}>
          <h2 style={{ margin: "0 0 12px", fontSize: 16, fontWeight: 700, color: "var(--text)" }}>الدورات السابقة</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {cycles.filter(c => c.closedAt).map(c => {
              const net = c.snapshot?.netProfit || 0;
              const roiC = c.capital > 0 ? ((net / c.capital) * 100) : 0;
              return (
                <div key={c.id} style={{ background: "var(--surface)", borderRadius: "var(--radius-lg)", padding: 14, border: "1px solid var(--line)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 }}>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text)" }}>الدورة #{c.number}</div>
                      <div style={{ fontSize: 11, color: "var(--text-3)" }}>{new Date(c.startedAt).toLocaleDateString("ar-AE")} ن {new Date(c.closedAt).toLocaleDateString("ar-AE")}</div>
                    </div>
                    <span style={{ background: roiC >= 0 ? "var(--ok-bg)" : "var(--bad-bg)", color: roiC >= 0 ? "var(--ok)" : "var(--bad)", padding: "3px 10px", borderRadius: 999, fontSize: 11, fontWeight: 600 }}>{roiC.toFixed(1)}%</span>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, fontSize: 11 }}>
                    <div><div style={{ color: "var(--text-3)", marginBottom: 2 }}>رأس المال</div><div style={{ fontWeight: 600, color: "var(--text)" }}>{fmt(c.capital)}</div></div>
                    <div><div style={{ color: "var(--text-3)", marginBottom: 2 }}>المبيعات</div><div style={{ fontWeight: 600, color: "var(--text-2)" }}>{fmt(c.snapshot?.totalSales)}</div></div>
                    <div><div style={{ color: "var(--text-3)", marginBottom: 2 }}>الربح</div><div style={{ fontWeight: 600, color: net >= 0 ? "var(--ok)" : "var(--bad)" }}>{fmt(net)}</div></div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
