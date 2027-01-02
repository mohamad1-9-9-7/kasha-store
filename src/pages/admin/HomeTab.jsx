import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { shadow, r, inputBase, btnPrimary, focusIn, focusOut, fmt } from "../../Theme";
import { IconHome, IconFolder, IconTag, IconStar, IconCart, IconCog, IconBox, IconPlus, IconDownload, IconTicket, IconUsers, IconBell, IconStore, IconTruck, IconPin, IconReceipt, IconShare, IconChart, IconMail, IconDisk, IconLock, IconAlert } from "./icons";
import { STATUSES } from "./shared";
import { PageHead, Panel, Empty, Badge } from "./ui";
import NumberFlow from "@number-flow/react";
import FlowPrice from "../../components/FlowPrice";

/* تبويب الرئيسية — إحصاءات، مهام اليوم، إيرادات الأسبوع، آخر الطلبات */
export default function HomeTab({ orders, products, categories, settings, setTab }) {
  const [openOrder, setOpenOrder] = useState(null);

  /* ── إحصاءات ── */
  const stats = useMemo(() => {
    const deliveredOrders = orders.filter(o => o?.status === "DELIVERED");
    const revenue = deliveredOrders.reduce((s, o) => s + (o.totals?.grandTotal || o.total || 0), 0);
    const aov = deliveredOrders.length ? revenue / deliveredOrders.length : 0;
    return {
      orders:     orders.length,
      newOrders:  orders.filter(o => o?.status === "NEW").length,
      processing: orders.filter(o => o?.status === "PROCESSING").length,
      products:   products.length,
      categories: categories.length,
      lowStock:   products.filter(p => Number.isFinite(p.stock) && p.stock <= (p.lowStockThreshold || 5) && p.stock > 0).length,
      outOfStock: products.filter(p => Number.isFinite(p.stock) && p.stock <= 0).length,
      noImage:    products.filter(p => !p.image || !String(p.image).trim()).length,
      noCategory: products.filter(p => !p.category).length,
      revenue,
      aov,
      deliveredCount: deliveredOrders.length,
    };
  }, [orders, products, categories]);

  /* ── مهام اليوم (المشاكل اللي تحتاج معالجة) ── */
  const todayTasks = useMemo(() => {
    const tasks = [];
    if (stats.newOrders > 0) tasks.push({ label: "طلبات جديدة تحتاج معالجة", count: stats.newOrders, color: "var(--bad)", bg: "var(--bad-bg)", border: "var(--bad)", to: "/admin-orders" });
    if (stats.processing > 0) tasks.push({ label: "طلبات قيد المعالجة", count: stats.processing, color: "var(--pro)", bg: "var(--pro-bg)", border: "var(--line)", to: "/admin-orders" });
    if (stats.outOfStock > 0) tasks.push({ label: "منتجات نفد مخزونها", count: stats.outOfStock, color: "var(--bad)", bg: "var(--bad-bg)", border: "var(--bad)", tab: "products" });
    if (stats.lowStock > 0) tasks.push({ label: "مخزون منخفض", count: stats.lowStock, color: "var(--warn)", bg: "var(--warn-bg)", border: "var(--warn)", tab: "products" });
    if (stats.noImage > 0) tasks.push({ label: "منتجات بدون صورة", count: stats.noImage, color: "var(--accent)", bg: "var(--tint)", border: "var(--line)", tab: "products" });
    if (stats.noCategory > 0) tasks.push({ label: "منتجات بدون قسم", count: stats.noCategory, color: "var(--text-3)", tab: "products" });
    return tasks;
  }, [stats]);

  /* ── إيرادات آخر 7 أيام ── */
  const weeklyRevenue = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(); d.setDate(d.getDate() - (6 - i));
      return { label: d.toLocaleDateString("ar-AE", { weekday: "short" }), date: d.toISOString().slice(0, 10), total: 0 };
    });
    orders.filter(o => o?.status === "DELIVERED").forEach(o => {
      const oDate = (o.createdAt || "").slice(0, 10);
      const day = days.find(d => d.date === oDate);
      if (day) day.total += (o.totals?.grandTotal || o.total || 0);
    });
    return days;
  }, [orders]);

  /* ── تحليلات إضافية ── */
  const insights = useMemo(() => {
    // أفضل يوم (حسب الإيرادات)
    const bestDay = weeklyRevenue.reduce((best, d) => (d.total > (best?.total || 0) ? d : best), null);
    // متوسط الطلبات اليومية آخر 7 أيام
    const dailyRev = weeklyRevenue.reduce((s, d) => s + d.total, 0);
    const avgDaily = dailyRev / 7;
    // الإيراد أمس vs الإيراد اليوم
    const today = weeklyRevenue[6]?.total || 0;
    const yesterday = weeklyRevenue[5]?.total || 0;
    const growth = yesterday ? ((today - yesterday) / yesterday) * 100 : (today ? 100 : 0);
    // عدد العملاء الفريدين
    const uniqueCustomers = new Set(orders.map(o => o.phone || o.customer?.phone || "").filter(Boolean)).size;
    // معدّل التحويل (عدد الطلبات / عدد المنتجات × 100) تقدير تقريبي
    return { bestDay, avgDaily, today, yesterday, growth, uniqueCustomers };
  }, [weeklyRevenue, orders]);

  /* ── KPI cards: last 30 days vs the previous 30 ── */
  const kpis = useMemo(() => {
    const now = Date.now();
    const live = orders.filter((o) => o?.status !== "CANCELED");
    const inRange = (o, from, to) => { const t = new Date(o.createdAt || 0).getTime(); return t >= from && t < to; };
    const cur = live.filter((o) => inRange(o, now - 30 * DAY, now + DAY));
    const prev = live.filter((o) => inRange(o, now - 60 * DAY, now - 30 * DAY));
    const rev = (l) => l.reduce((x, o) => x + total(o), 0);
    const phone = (o) => o.customer?.phone || o.phone || "";
    const people = (l) => new Set(l.map(phone).filter(Boolean)).size;
    const allCounts = {};
    orders.forEach((o) => { const p = phone(o); if (p) allCounts[p] = (allCounts[p] || 0) + 1; });
    const curPeople = [...new Set(cur.map(phone).filter(Boolean))];
    const returning = curPeople.length ? Math.round((curPeople.filter((p) => allCounts[p] > 1).length / curPeople.length) * 100) : 0;
    const aov = (l) => (l.length ? rev(l) / l.length : 0);
    const spark = (fn) => buckets(live, 30, 8, fn).map((d) => d.v);
    return [
      { label: "المبيعات", val: fmt(rev(cur)), money: rev(cur), change: pctChange(rev(cur), rev(prev)), sub: "مقارنة بالـ 30 يوم اللي قبل", spark: spark(total), kind: "area" },
      { label: "الطلبات", val: cur.length, change: pctChange(cur.length, prev.length), sub: stats.newOrders ? `${stats.newOrders} بانتظار التجهيز` : "ما في طلب معلّق", spark: spark(() => 1), kind: "bars" },
      { label: "الزباين", val: people(cur), change: pctChange(people(cur), people(prev)), sub: `${returning}% رجعوا اشتروا`, spark: spark(() => 1), kind: "dash" },
      { label: "متوسط الطلب", val: aov(cur) ? fmt(aov(cur)) : "—", money: aov(cur) || null, change: pctChange(aov(cur), aov(prev)), sub: "آخر 30 يوم", spark: spark(total).map((v, i, a) => v / Math.max(1, a.length)), kind: "flat" },
    ];
  }, [orders, stats.newOrders]);

  /* ── أكثر المنتجات مبيعاً ── */
  const topProducts = useMemo(() => {
    const counts = {};
    orders.forEach(o => (o.items || []).forEach(it => {
      counts[it.name] = (counts[it.name] || 0) + (it.qty || 1);
    }));
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, qty]) => ({ name, qty }));
  }, [orders]);

  /* ── آخر الطلبات ── */
  // Newest first, whatever order the list arrived in.
  const recentOrders = useMemo(
    () => [...orders].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)).slice(0, 5),
    [orders]
  );

  const statusCounts = Object.entries(STATUSES).map(([key, s]) => ({ ...s, key, count: orders.filter((o) => o.status === key).length }));
  const maxStatus = Math.max(...statusCounts.map((s) => s.count), 1);
  const lowList = products.filter((p) => Number.isFinite(p.stock) && p.stock <= (p.lowStockThreshold || 5) && p.stock > 0).sort((a, b) => a.stock - b.stock);
  const hour = new Date().getHours();
  const hello = hour < 12 ? "صباح الخير" : "مساء الخير";

  return (
    <div className="hm">
      <PageHead
        eyebrow={new Date().toLocaleDateString("ar-AE", { weekday: "long", day: "numeric", month: "long" })}
        title={hello}
        desc="نظرة سريعة على المتجر: المبيعات، الطلبات، واللي بدّه انتباهك اليوم."
        actions={<>
          <Link to="/admin-orders" className="a-btn-line"><IconBox size={16} /> الطلبات</Link>
          <Link to="/add-product" className="a-btn"><IconPlus size={16} /> منتج جديد</Link>
        </>}
      />

      {/* status strip (same idea as the settings save banner) */}
      <div className="hm-status">
        <span className="hm-dot" style={{ background: todayTasks.length ? "var(--warn)" : "var(--ok)" }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="hm-status-title">{todayTasks.length === 1 ? "في شغلة وحدة بدها انتباهك" : todayTasks.length ? `${todayTasks.length} أمور بدها انتباهك` : "كل شي تمام"}</div>
          <div className="hm-status-sub">{todayTasks.length ? "اضغط على أي واحد لتروح عليه مباشرة." : "ما في طلبات معلّقة ولا مشاكل بالمخزون."}</div>
        </div>
      </div>
      {todayTasks.length > 0 && (
        <div className="hm-tasks">
          {todayTasks.map((task, i) => {
            const inner = (<><span className="hm-task-bar" style={{ background: task.color }} /><span style={{ flex: 1 }}>{task.label}</span><b>{task.count}</b><IconArrow /></>);
            return task.to
              ? <Link key={i} to={task.to} className="hm-task">{inner}</Link>
              : <button key={i} onClick={() => setTab(task.tab)} className="hm-task">{inner}</button>;
          })}
        </div>
      )}

      {/* KPIs — last 30 days vs the 30 before */}
      <div className="hm-kpis">
        {kpis.map((k, i) => (
          <div key={i} className="a-stat hm-kpi" style={{ animationDelay: `${i * 40}ms` }}>
            <div className="hm-kpi-top">
              <div>
                <div className="a-stat-label">{k.label}</div>
                <div className="a-stat-value">
                  {k.money != null ? <FlowPrice value={k.money} />
                    : typeof k.val === "number" ? <NumberFlow value={k.val} locales="en-US" />
                    : k.val}
                </div>
              </div>
              {k.change != null && <span className="hm-chg"><NumberFlow value={k.change} format={{ signDisplay: "exceptZero", minimumFractionDigits: 1, maximumFractionDigits: 1 }} locales="en-US" />%</span>}
            </div>
            <div className="hm-kpi-bot">
              <span className="a-stat-sub">{k.sub}</span>
              <Spark data={k.spark} kind={k.kind} />
            </div>
          </div>
        ))}
      </div>

      <div className="hm-mini">
        {[
          ["المنتجات", stats.products, () => setTab("products")],
          ["الأقسام", stats.categories, () => setTab("cats")],
          ["مخزون منخفض", stats.lowStock, () => setTab("products")],
          ["نفد", stats.outOfStock, () => setTab("products")],
        ].map(([l, v, go]) => (
          <button key={l} className="hm-mini-item" onClick={go || undefined} disabled={!go}>
            <span>{l}</span><b>{v}</b>
          </button>
        ))}
      </div>

      <RevenueChart orders={orders} />

      <div className="hm-2">
        <Panel title="أكثر المنتجات مبيعاً" pad={false}>
          {topProducts.length === 0 ? <Empty title="ما في مبيعات لسّا" desc="أول ما يوصل طلب، رح تبيّن المنتجات الأكثر طلباً هون." /> : (
            <div>
              {topProducts.map((p, i) => (
                <div key={i} className="hm-li">
                  <span className="hm-rank">{i + 1}</span>
                  <span className="hm-li-name">{p.name}</span>
                  <span className="hm-li-meta">{p.qty} قطعة</span>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel title="الطلبات حسب الحالة">
          {orders.length === 0 ? <Empty title="ما في طلبات لسّا" /> : (
            <div style={{ display: "grid", gap: 14 }}>
              {statusCounts.map((s) => (
                <div key={s.key} className="hm-st">
                  <span className="hm-st-lbl">{s.label}</span>
                  <div className="hm-st-track"><div style={{ width: `${(s.count / maxStatus) * 100}%`, background: s.col }} /></div>
                  <b>{s.count}</b>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      <div className="hm-2 is-wide">
        <Panel title="آخر الطلبات" desc="اكبس على أي طلب لتشوف تفاصيله" pad={false} actions={<Link to="/admin-orders" className="a-btn-line sm">عرض الكل</Link>}>
          {recentOrders.length === 0 ? <Empty title="ما في طلبات لسّا" /> : (
            <div style={{ overflowX: "auto" }}>
              <table className="a-table">
                <thead><tr><th>الزبون</th><th>رقم الطلب</th><th>الحالة</th><th style={{ textAlign: "end" }}>المبلغ</th></tr></thead>
                <tbody>
                  {recentOrders.map((o, i) => {
                    const st = STATUSES[o.status] || STATUSES.NEW;
                    return (
                      <tr key={i} className="hm-row" onClick={() => setOpenOrder(o)} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && setOpenOrder(o)}>
                        <td style={{ fontWeight: 500 }}>{o.customer?.name || "—"}</td>
                        <td style={{ color: "var(--text-3)", fontSize: 12, direction: "ltr", textAlign: "end", maxWidth: 140, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{o.id}</td>
                        <td><Badge tone={st.tone}>{st.label}</Badge></td>
                        <td style={{ textAlign: "end", fontWeight: 500, whiteSpace: "nowrap" }}>{fmt(o.totals?.grandTotal || o.total || 0)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel title="مخزون منخفض" pad={false} actions={stats.lowStock > 0 && <Badge tone="bad">{stats.lowStock}</Badge>}>
          {lowList.length === 0 ? <Empty title="كل المنتجات متوفرة" desc="ما في منتج قرّب يخلص." /> : (
            <div style={{ maxHeight: 340, overflowY: "auto" }}>
              {lowList.map((p, i) => (
                <Link key={i} to={`/product/${p.id}`} className="hm-li">
                  <span className="hm-thumb">{p.image && <img src={p.image} alt="" onError={(e) => (e.currentTarget.style.display = "none")} />}</span>
                  <span className="hm-li-name">{p.name}</span>
                  <span className="hm-li-meta" style={{ color: "var(--bad)" }}>بقي {p.stock}</span>
                </Link>
              ))}
            </div>
          )}
        </Panel>
      </div>

      {openOrder && <OrderDrawer order={openOrder} onClose={() => setOpenOrder(null)} />}
      <style>{HM_CSS}</style>
    </div>
  );
}

const total = (o) => Number(o?.totals?.grandTotal || o?.total || 0);
const DAY = 86400000;
const pctChange = (now, before) => (before ? ((now - before) / before) * 100 : now ? 100 : 0);

/* Bucket order totals (or counts) into n equal slices of the last `days` days. */
function buckets(orders, days, n, fn = total) {
  const end = Date.now(), size = (days * DAY) / n;
  const out = Array.from({ length: n }, (_, i) => ({ from: end - days * DAY + i * size, v: 0 }));
  orders.forEach((o) => {
    const t = new Date(o.createdAt || 0).getTime();
    if (!t || t < end - days * DAY || t > end) return;
    const i = Math.min(n - 1, Math.floor((t - (end - days * DAY)) / size));
    out[i].v += fn(o);
  });
  return out;
}

/* Tiny monochrome sparkline: line (with soft fill), bars, or dashed line. */
function Spark({ data = [], kind = "area" }) {
  const W = 96, H = 32, max = Math.max(...data, 1), n = data.length;
  if (!n) return null;
  if (kind === "bars") {
    const w = W / n - 3;
    return (
      <svg className="hm-spark" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        {data.map((v, i) => {
          const h = Math.max(2, (v / max) * (H - 4));
          const shade = ["#D4D4D4", "#A3A3A3", "#A3A3A3", "#525252", "#525252", "#262626", "#111111"][Math.floor((i / n) * 7)];
          return <rect key={i} x={i * (w + 3) + 1} y={H - h - 1} width={w} height={h} fill={shade} />;
        })}
      </svg>
    );
  }
  const pts = data.map((v, i) => [2 + (i / Math.max(n - 1, 1)) * (W - 4), H - 3 - (v / max) * (H - 8)]);
  const line = pts.map((p) => p.map((x) => x.toFixed(1)).join(",")).join(" ");
  return (
    <svg className="hm-spark" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      {kind === "area" && <polygon points={`${line} ${W - 2},${H - 1} 2,${H - 1}`} fill="#111" fillOpacity=".06" />}
      <polyline points={line} fill="none" stroke={kind === "flat" ? "#6B6B6B" : "#111"} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={kind === "dash" ? "3 2" : undefined} />
    </svg>
  );
}

/* Revenue line chart with 7 / 30 / 90 day switch. Cancelled orders don't count. */
function RevenueChart({ orders }) {
  const [range, setRange] = useState(30);
  const live = orders.filter((o) => o?.status !== "CANCELED");
  const n = range === 7 ? 7 : range === 30 ? 10 : 13;
  const data = buckets(live, range, n);
  const sum = data.reduce((x, d) => x + d.v, 0);
  const W = 820, H = 240, L = 56, R = 24, T = 20, B = 34, cw = W - L - R, ch = H - T - B;
  const max = Math.max(...data.map((d) => d.v), 100) * 1.12;
  const pts = data.map((d, i) => ({ x: L + (i / (n - 1)) * cw, y: T + ch - (d.v / max) * ch, d }));
  const line = pts.map((p, i) => `${i ? "L" : "M"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const area = `${line} L ${pts[n - 1].x.toFixed(1)} ${T + ch} L ${pts[0].x.toFixed(1)} ${T + ch} Z`;
  const lbl = (t) => new Date(t).toLocaleDateString("ar-AE", { day: "numeric", month: "short" });
  const short = (v) => (v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k` : Math.round(v));
  return (
    <Panel title="المبيعات" desc={`إجمالي الطلبات (بدون الملغية) · آخر ${range} يوم: ${fmt(sum)}`}
      actions={
        <div className="hm-tf" role="group" aria-label="الفترة">
          {[7, 30, 90].map((d) => <button key={d} className={range === d ? "is-on" : ""} onClick={() => setRange(d)}>{d} يوم</button>)}
        </div>
      }>
      <svg className="hm-line" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="رسم المبيعات">
        {[0, 1, 2, 3].map((i) => {
          const y = T + (ch / 3) * i;
          return (
            <g key={i}>
              <line x1={L} y1={y} x2={W - R} y2={y} stroke="#E5E5E5" />
              <text x={L - 10} y={y + 4} textAnchor="end" fill="#6B6B6B" fontSize="11">{short(max - (max / 3) * i)}</text>
            </g>
          );
        })}
        <path d={area} fill="#111" fillOpacity=".07" />
        <path d={line} fill="none" stroke="#111" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
        {pts.map((p, i) => (
          <g key={i}>
            {(n <= 10 || i % 2 === 0) && <text x={p.x} y={H - 10} textAnchor="middle" fill="#6B6B6B" fontSize="11">{lbl(p.d.from + (range * DAY) / n)}</text>}
            <circle cx={p.x} cy={p.y} r="3.5" fill="#fff" stroke="#111" strokeWidth="1.5"><title>{fmt(p.d.v)}</title></circle>
          </g>
        ))}
      </svg>
    </Panel>
  );
}

const STEPS = ["NEW", "PROCESSING", "SHIPPED", "DELIVERED"];

/* Side panel with one order: status steps, items, address, total. */
function OrderDrawer({ order: o, onClose }) {
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  const cur = STEPS.indexOf(o.status);
  const st = STATUSES[o.status] || STATUSES.NEW;
  return createPortal(
    <div className="hm-drawer-bg" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="hm-drawer" dir="rtl" role="dialog" aria-label="تفاصيل الطلب">
        <div className="hm-dr-head">
          <div>
            <div className="hm-dr-eyebrow">تفاصيل الطلب</div>
            <div className="hm-dr-id">#{String(o.id).slice(-8).toUpperCase()}</div>
          </div>
          <button className="hm-dr-x" onClick={onClose} aria-label="سكّر">✕</button>
        </div>
        <div className="hm-dr-body">
          <div className="hm-dr-row">
            <div>
              <b>{o.customer?.name || "—"}</b>
              <div className="hm-dr-sub">{o.createdAt ? new Date(o.createdAt).toLocaleString("ar-AE", { dateStyle: "medium", timeStyle: "short" }) : ""}</div>
            </div>
            <Badge tone={st.tone}>{st.label}</Badge>
          </div>

          <div>
            <div className="hm-dr-h">مراحل الطلب</div>
            {o.status === "CANCELED" ? <div className="hm-dr-sub">هالطلب انلغى.</div> : STEPS.map((k, i) => (
              <div key={k} className={`hm-step${i <= cur ? " is-done" : ""}`}>
                <span className="hm-step-dot" />{i < STEPS.length - 1 && <span className={`hm-step-line${i < cur ? " is-done" : ""}`} />}
                <span>{STATUSES[k].label}</span>
              </div>
            ))}
          </div>

          <div>
            <div className="hm-dr-h">المنتجات</div>
            <div className="hm-dr-items">
              {(o.items || []).map((it, i) => (
                <div key={i} className="hm-dr-item">
                  <div><div className="hm-dr-name">{it.name}</div><div className="hm-dr-sub">الكمية {it.qty || 1}</div></div>
                  <b>{fmt((Number(it.price) || 0) * (Number(it.qty) || 1))}</b>
                </div>
              ))}
            </div>
          </div>

          {(o.customer?.city || o.customer?.address) && (
            <div>
              <div className="hm-dr-h">عنوان التوصيل</div>
              <div style={{ fontSize: 13, lineHeight: 1.7 }}>{[o.customer?.city, o.customer?.address].filter(Boolean).join(" — ")}</div>
              {o.customer?.phone && <div className="hm-dr-sub" style={{ direction: "ltr", textAlign: "end" }}>{o.customer.phone}</div>}
            </div>
          )}

          <div className="hm-dr-total"><span>الإجمالي</span><b>{fmt(total(o))}</b></div>
          <Link to="/admin-orders" className="a-btn" style={{ width: "100%" }}>افتح بصفحة الطلبات</Link>
        </div>
      </aside>
    </div>,
    document.body
  );
}

const IconArrow = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--text-3)" }}><path d="M15 18l-6-6 6-6" /></svg>
);

const HM_CSS = `
.hm-kpi { display: flex; flex-direction: column; justify-content: space-between; gap: 14px; transition: border-color .15s; }
.hm-kpi:hover { border-color: #A3A3A3; }
.hm-kpi-top, .hm-kpi-bot { display: flex; justify-content: space-between; gap: 10px; }
.hm-kpi-top { align-items: flex-start; }
.hm-kpi-bot { align-items: flex-end; }
.hm-chg { font-size: 11px; font-weight: 500; padding: 2px 8px; border: 1px solid var(--line); background: var(--surface-2); border-radius: 2px; direction: ltr; font-variant-numeric: tabular-nums; white-space: nowrap; }
.hm-spark { width: 96px; height: 32px; flex-shrink: 0; }
.hm-tf { display: inline-flex; border: 1px solid var(--line); border-radius: 3px; background: var(--bg); padding: 2px; }
.hm-tf button { padding: 6px 12px; font-size: 12px; font-weight: 500; border: none; background: none; color: var(--text-3); border-radius: 2px; cursor: pointer; font-family: inherit; transition: background .15s, color .15s; }
.hm-tf button.is-on { background: var(--ink); color: #fff; }
.hm-line { width: 100%; height: 250px; display: block; overflow: visible; font-family: inherit; }
.hm-row { cursor: pointer; }
.hm-row:focus-visible { outline: 2px solid #111; outline-offset: -2px; }
.hm-drawer-bg { position: fixed; inset: 0; z-index: 2000; background: rgba(0,0,0,.3); backdrop-filter: blur(1px); display: flex; justify-content: flex-end; animation: fadeIn .2s ease; }
[dir="rtl"] .hm-drawer-bg, .hm-drawer-bg { justify-content: flex-start; }
.hm-drawer { width: 100%; max-width: 440px; height: 100%; background: #fff; border-inline-start: 1px solid #E5E5E5; display: flex; flex-direction: column; animation: hmSlide .26s cubic-bezier(.22,1,.36,1); font-family: var(--font-body); color: #111; }
@keyframes hmSlide { from { transform: translateX(100%); } to { transform: none; } }
.hm-dr-head { padding: 16px 24px; border-bottom: 1px solid #E5E5E5; display: flex; align-items: center; justify-content: space-between; }
.hm-dr-eyebrow { font-size: 11px; color: #6B6B6B; letter-spacing: .08em; }
.hm-dr-id { font-size: 16px; font-weight: 600; margin-top: 2px; direction: ltr; text-align: end; }
.hm-dr-x { width: 32px; height: 32px; border: 1px solid #E5E5E5; border-radius: 3px; background: #fff; cursor: pointer; font-size: 13px; }
.hm-dr-x:hover { background: #F5F5F5; }
.hm-dr-body { flex: 1; overflow-y: auto; padding: 24px; display: grid; gap: 24px; align-content: start; }
.hm-dr-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-bottom: 16px; border-bottom: 1px solid #E5E5E5; font-size: 13px; }
.hm-dr-sub { font-size: 12px; color: #6B6B6B; margin-top: 2px; }
.hm-dr-h { font-size: 11px; color: #6B6B6B; font-weight: 500; letter-spacing: .08em; margin-bottom: 10px; }
.hm-step { position: relative; display: flex; align-items: center; gap: 12px; height: 34px; font-size: 13px; color: #6B6B6B; }
.hm-step.is-done { color: #111; font-weight: 500; }
.hm-step-dot { width: 10px; height: 10px; border: 1px solid #D4D4D4; background: #fff; border-radius: 1px; flex-shrink: 0; position: relative; z-index: 1; }
.hm-step.is-done .hm-step-dot { background: #111; border-color: #111; }
.hm-step-line { position: absolute; inset-inline-start: 4.5px; top: 22px; width: 1px; height: 24px; background: #E5E5E5; }
.hm-step-line.is-done { background: #111; }
.hm-dr-items { border: 1px solid #E5E5E5; border-radius: 3px; padding: 0 14px; background: #FAFAFA; }
.hm-dr-item { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 0; border-bottom: 1px solid #E5E5E5; font-size: 13px; }
.hm-dr-item:last-child { border-bottom: none; }
.hm-dr-name { font-weight: 500; }
.hm-dr-item b { font-variant-numeric: tabular-nums; white-space: nowrap; }
.hm-dr-total { display: flex; justify-content: space-between; align-items: center; padding-top: 16px; border-top: 1px solid #E5E5E5; font-size: 13px; color: #6B6B6B; }
.hm-dr-total b { font-size: 16px; color: #111; font-variant-numeric: tabular-nums; }

.hm { animation: fadeUp .35s ease both; }
.hm-status { display: flex; align-items: center; gap: 14px; border: 1px solid var(--line); border-radius: 3px; padding: 14px 18px; background: var(--surface); }
.hm-dot { width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0; box-shadow: 0 0 0 4px rgba(0,0,0,.04); }
.hm-status-title { font-size: 14px; font-weight: 600; }
.hm-status-sub { font-size: 12px; color: var(--text-3); margin-top: 2px; }
.hm-tasks { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 8px; margin-top: 10px; }
.hm-task { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border: 1px solid var(--line); background: var(--surface); border-radius: 3px; font-family: inherit; font-size: 13.5px; color: var(--text); text-decoration: none; cursor: pointer; text-align: start; transition: border-color .15s; }
.hm-task:hover { border-color: var(--line-strong); }
.hm-task-bar { width: 3px; height: 22px; border-radius: 2px; flex-shrink: 0; }
.hm-task b { font-weight: 600; }
.hm-kpis { display: grid; grid-template-columns: repeat(4, minmax(0,1fr)); gap: 12px; margin-top: 24px; }
.hm-kpis .a-stat { animation: fadeUp .4s ease both; }
.hm-mini { display: flex; border: 1px solid var(--line); border-radius: 3px; background: var(--surface); margin: 12px 0 24px; overflow-x: auto; scrollbar-width: none; }
.hm-mini-item { flex: 1; min-width: 120px; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 14px 18px; background: none; border: none; border-inline-start: 1px solid var(--line); font-family: inherit; font-size: 13px; color: var(--text-3); cursor: pointer; transition: background .15s; }
.hm-mini-item:first-child { border-inline-start: none; }
.hm-mini-item:hover:not(:disabled) { background: var(--surface-2); }
.hm-mini-item:disabled { cursor: default; }
.hm-mini-item b { font-size: 16px; font-weight: 600; color: var(--text); }
.hm-total { font-size: 15px; font-weight: 600; }
.hm-chart { display: flex; align-items: stretch; gap: 14px; height: 200px; }
.hm-col { flex: 1; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 8px; min-width: 0; }
.hm-bar { width: 100%; max-width: 56px; border-radius: 3px 6px 2px 2px; transition: height .8s var(--ease); }
.hm-col-val { font-size: 11px; color: var(--text-2); min-height: 14px; }
.hm-col-lbl { font-size: 11.5px; color: var(--text-3); white-space: nowrap; }
.hm-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 16px; align-items: start; }
.hm-2.is-wide { grid-template-columns: 1.5fr 1fr; }
.hm-2 .a-panel + .a-panel { margin-top: 0; }
.hm-li { display: flex; align-items: center; gap: 12px; padding: 13px 22px; border-bottom: 1px solid var(--line); font-size: 13.5px; color: var(--text); text-decoration: none; transition: background .12s; }
.hm-li:last-child { border-bottom: none; }
a.hm-li:hover { background: var(--surface-2); }
.hm-rank { width: 24px; height: 24px; border-radius: 50%; background: var(--surface-2); font-size: 12px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; color: var(--text-2); }
.hm-li:first-child .hm-rank { background: var(--ink); color: var(--on-ink); }
.hm-li-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hm-li-meta { font-size: 12.5px; color: var(--text-3); white-space: nowrap; }
.hm-thumb { width: 34px; height: 34px; border-radius: 3px; overflow: hidden; background: var(--surface-2); flex-shrink: 0; }
.hm-thumb img { width: 100%; height: 100%; object-fit: cover; }
.hm-st { display: flex; align-items: center; gap: 14px; font-size: 13px; }
.hm-st-lbl { width: 92px; color: var(--text-2); flex-shrink: 0; }
.hm-st-track { flex: 1; height: 6px; background: var(--surface-2); border-radius: 999px; overflow: hidden; }
.hm-st-track div { height: 100%; border-radius: 999px; transition: width .8s var(--ease); }
.hm-st b { width: 26px; text-align: end; font-weight: 600; }
@media (max-width: 1000px) { .hm-kpis { grid-template-columns: repeat(2, minmax(0,1fr)); } .hm-2, .hm-2.is-wide { grid-template-columns: 1fr; } }
/* الجوال: بطاقة وحدة بكل سطر، لأن عمودين بعرض 375 يخلّي النص ينكسر كلمة كلمة */
@media (max-width: 560px) { .hm-kpis { grid-template-columns: minmax(0,1fr); } }
@media (max-width: 520px) { .hm-chart { gap: 6px; height: 160px; } .hm-col-val { display: none; } .a-stat-value { font-size: 21px; } }
`;
