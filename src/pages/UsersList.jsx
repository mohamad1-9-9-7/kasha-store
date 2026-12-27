import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { shadow, inputBase, focusIn, focusOut } from "../Theme";
import { apiFetch } from "../api";
import AdminLayout from "../components/AdminLayout";

const AVATARS = ["var(--ink)"];

export default function UsersList() {
  const navigate = useNavigate();
  const [customers, setCustomers] = useState([]);
  const [search, setSearch]       = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [selected, setSelected]   = useState(null); // عميل مفتوح

  useEffect(() => {
    if (localStorage.getItem("isAdmin") !== "true") { navigate("/user-login"); return; }
    apiFetch("/api/users").then(setCustomers).catch(() => {});
  }, []);

  const cities = useMemo(() => [...new Set(customers.map(c => c.city).filter(Boolean))], [customers]);

  const filtered = useMemo(() => {
    let arr = [...customers];
    if (search)     arr = arr.filter(c => (c.name||"").includes(search) || (c.phone||"").includes(search));
    if (cityFilter) arr = arr.filter(c => c.city === cityFilter);
    return arr;
  }, [customers, search, cityFilter]);

  const deleteUser = async (customer) => {
    if (!window.confirm("حذف هذا العميل؟")) return;
    const id = customer.id || customer.phone;
    try { await apiFetch(`/api/users/${id}`, { method: "DELETE" }); } catch {}
    setCustomers(prev => prev.filter(c => (c.id || c.phone) !== id));
    if (selected?.id === id || selected?.phone === customer.phone) setSelected(null);
  };

  const avatarColor = (name) => AVATARS[(name || "م").charCodeAt(0) % AVATARS.length];

  return (
    <AdminLayout title="العملاء" desc="كل الزباين المسجّلين، طلباتهم ونقاطهم.">
      <style>{`
        @keyframes shimmer { 0%{background-position:200% center} 100%{background-position:-200% center} }
        @keyframes fadeUp  { from{opacity:0;transform:translateY(14px)} to{opacity:1;transform:translateY(0)} }
        .row-hover { transition: background .15s; cursor: pointer; }
        .row-hover:hover { background: var(--surface-2)!important; }
      `}</style>

      <div style={{ animation: "fadeUp .4s ease both" }}>

        {/* إحصاءات */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 14, marginBottom: 24 }}>
          {[
            { label: "إجمالي العملاء", val: customers.length },
            { label: "المدن المسجلة",  val: cities.length    },
            { label: "نتائج البحث",    val: filtered.length  },
          ].map((s, i) => (
            <div key={i} style={{ background: "var(--surface)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", padding: "20px", animation: `fadeUp .4s ${i * .07}s both` }}>
              <div style={{ color: "var(--text-2)", fontSize: 13, marginBottom: 6 }}>{s.label}</div>
              <div style={{ fontWeight: 700, fontSize: 28, color: "var(--text)", lineHeight: 1 }}>{s.val}</div>
            </div>
          ))}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: selected ? "1fr 360px" : "1fr", gap: 20, alignItems: "start" }}>

          {/* القائمة */}
          <div style={{ display: "grid", gap: 16 }}>

            {/* فلاتر */}
            <div style={{ background: "var(--surface)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", padding: "16px 20px", display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
              <div style={{ flex: 1, minWidth: 200, position: "relative" }}>
                <input placeholder="ابحث بالاسم أو الهاتف..." value={search} onChange={e => setSearch(e.target.value)}
                  style={{ ...inputBase, paddingRight: 14 }} onFocus={focusIn} onBlur={focusOut} />
              </div>
              <select value={cityFilter} onChange={e => setCityFilter(e.target.value)}
                style={{ ...inputBase, width: "auto", minWidth: 140, cursor: "pointer" }} onFocus={focusIn} onBlur={focusOut}>
                <option value="">كل المدن</option>
                {cities.map(c => <option key={c}>{c}</option>)}
              </select>
              {(search || cityFilter) && (
                <button onClick={() => { setSearch(""); setCityFilter(""); }} style={{ background: "var(--bad-bg)", color: "var(--bad)", border: "none", borderRadius: "var(--radius)", padding: "10px 16px", fontWeight: 700, fontSize: 13, cursor: "pointer", fontFamily: "var(--font-body)" }}>× مسح</button>
              )}
            </div>

            {/* الجدول */}
            <div style={{ background: "var(--surface)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", overflow: "hidden" }}>
              {filtered.length === 0 ? (
                <div style={{ textAlign: "center", padding: "64px 20px", color: "var(--text-3)" }}>
                  <h3 style={{ fontWeight: 600, color: "var(--text)", marginBottom: 8 }}>{search || cityFilter ? "لا توجد نتائج" : "لا يوجد عملاء بعد"}</h3>
                  <p>{search || cityFilter ? "جرّب تغيير معايير البحث" : "سيظهر العملاء هنا بعد تسجيلهم"}</p>
                </div>
              ) : (
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ background: "var(--bg)", borderBottom: "1px solid var(--line)" }}>
                      {["العميل", "رقم الهاتف", "المدينة", "العنوان", "إجراءات"].map(h => (
                        <th key={h} style={{ padding: "14px 18px", textAlign: "right", fontWeight: 700, fontSize: 13, color: "var(--text-2)" }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((c, i) => (
                      <tr key={i} className="row-hover"
                        onClick={() => setSelected(selected?.phone === c.phone ? null : c)}
                        style={{ borderBottom: "1px solid var(--line)", background: selected?.phone === c.phone ? "var(--surface-2)" : "var(--surface)" }}>
                        <td style={{ padding: "14px 18px" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                            <div style={{ width: 40, height: 40, borderRadius: "50%", background: avatarColor(c.name), display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 700, fontSize: 16, flexShrink: 0 }}>
                              {(c.name || c.phone || "م").charAt(0)}
                            </div>
                            <span style={{ fontWeight: 700, fontSize: 14, color: "var(--text)" }}>{c.name || "—"}</span>
                          </div>
                        </td>
                        <td style={{ padding: "14px 18px" }}>
                          {c.phone
                            ? <span style={{ direction: "ltr", display: "inline-block", fontWeight: 600, fontSize: 14, color: "var(--text-2)" }}>{c.phone}</span>
                            : <span style={{ fontSize: 12, color: "var(--text)", fontWeight: 600 }}>{c.email || "—"}</span>
                          }
                          {c.loginType === "google" && <span style={{ marginRight: 6, background: "var(--tint)", color: "var(--text)", borderRadius: 999, padding: "2px 8px", fontSize: 11, fontWeight: 700 }}>G</span>}
                        </td>
                        <td style={{ padding: "14px 18px" }}>
                          {c.city && <span style={{ background: "var(--tint)", color: "var(--text)", borderRadius: 999, padding: "3px 12px", fontSize: 13, fontWeight: 700 }}>{c.city}</span>}
                        </td>
                        <td style={{ padding: "14px 18px" }}>
                          <span style={{ color: "var(--text-2)", fontSize: 13 }}>{c.address ? (c.address.length > 28 ? c.address.slice(0, 28) + "..." : c.address) : "—"}</span>
                        </td>
                        <td style={{ padding: "14px 18px" }} onClick={e => e.stopPropagation()}>
                          <div style={{ display: "flex", gap: 6 }}>
                            <button onClick={() => navigate(`/customers/${encodeURIComponent(c.id || c.phone)}`)}
                              style={{ background: "var(--surface-2)", color: "var(--text)", border: "none", borderRadius: "var(--radius)", padding: "6px 12px", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "var(--font-body)" }}>
                              السجل
                            </button>
                            <a href={`https://wa.me/${c.phone?.replace(/^0/, "971")}`} target="_blank" rel="noreferrer"
                              style={{ background: "var(--ok-bg)", color: "var(--ok)", border: "none", borderRadius: "var(--radius)", padding: "6px 12px", fontSize: 12, fontWeight: 700, textDecoration: "none" }}>
                              واتساب
                            </a>
                            <button onClick={() => deleteUser(c)}
                              style={{ background: "var(--bad-bg)", color: "var(--bad)", border: "none", borderRadius: "var(--radius)", padding: "6px 12px", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "var(--font-body)" }}>
                              حذف
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* بطاقة التفاصيل */}
          {selected && (
            <div style={{ background: "var(--surface)", borderRadius: "var(--radius-lg)", border: "1px solid var(--line)", overflow: "hidden", position: "sticky", top: 20, animation: "fadeUp .3s ease both" }}>
              <div style={{ background: "var(--surface)", borderBottom: "1px solid var(--line)", padding: "28px 24px", position: "relative" }}>
                <button onClick={() => setSelected(null)} style={{ position: "absolute", top: 14, left: 14, background: "var(--surface-2)", border: "none", borderRadius: "var(--radius)", width: 30, height: 30, color: "var(--text)", fontSize: 16, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>×</button>
                <div style={{ width: 64, height: 64, borderRadius: "50%", background: avatarColor(selected.name), display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 700, fontSize: 26, margin: "0 auto 14px" }}>
                  {(selected.name || selected.phone || "م").charAt(0)}
                </div>
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontWeight: 600, fontSize: 18, color: "var(--text)" }}>{selected.name || "بدون اسم"}</div>
                  <div style={{ color: "var(--text-3)", fontSize: 13, marginTop: 4, direction: "ltr" }}>{selected.phone}</div>
                </div>
              </div>
              <div style={{ padding: "20px 24px", display: "grid", gap: 14 }}>
                {[
                  { label: "المدينة",  val: selected.city    },
                  { label: "العنوان",  val: selected.address },
                ].map((row, i) => row.val && (
                  <div key={i}>
                    <div style={{ fontSize: 12, color: "var(--text-3)", marginBottom: 3 }}>{row.label}</div>
                    <div style={{ fontWeight: 700, color: "var(--text)", fontSize: 14 }}>{row.val}</div>
                  </div>
                ))}
                <div style={{ height: 1, background: "var(--surface-2)" }} />
                <button onClick={() => navigate(`/customers/${encodeURIComponent(selected.id || selected.phone)}`)} className="a-btn">
                  فتح السجل الكامل
                </button>
                <a href={`https://wa.me/${selected.phone?.replace(/^0/, "971")}`} target="_blank" rel="noreferrer"
                  className="a-btn"
                  onMouseOver={e => e.currentTarget.style.opacity = ".85"}
                  onMouseOut={e => e.currentTarget.style.opacity = "1"}>
                  تواصل عبر واتساب
                </a>
                <button onClick={() => deleteUser(selected)}
                  className="a-btn-danger" style={{ width: "100%" }}>
                  حذف العميل
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
