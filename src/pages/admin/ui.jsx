import React, { useId } from "react";
import { motion } from "motion/react";

/*
 * Shared admin building blocks, in the "settings console" look:
 * big page title + one-line description, white panels with thin lines,
 * rows (label on one side, value on the other), quiet buttons and tables.
 * The matching CSS (.a-*) is global for every admin page (AdminLayout).
 */

export function PageHead({ title, desc, actions, eyebrow }) {
  return (
    <header className="a-head">
      <div style={{ minWidth: 0 }}>
        {eyebrow && <div className="a-eyebrow">{eyebrow}</div>}
        <h1 className="a-h1">{title}</h1>
        {desc && <p className="a-desc">{desc}</p>}
      </div>
      {actions && <div className="a-head-actions">{actions}</div>}
    </header>
  );
}

export function Panel({ title, desc, actions, children, pad = true, style, className = "" }) {
  return (
    <section className={`a-panel ${className}`} style={style}>
      {(title || actions) && (
        <div className="a-panel-head">
          <div style={{ minWidth: 0 }}>
            {title && <h2 className="a-panel-title">{title}</h2>}
            {desc && <div className="a-panel-desc">{desc}</div>}
          </div>
          {actions && <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>{actions}</div>}
        </div>
      )}
      <div className={pad ? "a-panel-body" : ""}>{children}</div>
    </section>
  );
}

export function Row({ Icon, title, hint, children }) {
  return (
    <div className="a-row">
      <div className="a-row-label">
        {Icon && <span className="a-row-ic"><Icon size={18} /></span>}
        <div>
          <div className="a-row-title">{title}</div>
          {hint && <div className="a-row-hint">{hint}</div>}
        </div>
      </div>
      <div className="a-row-ctrl">{children}</div>
    </div>
  );
}

export function Tabs({ tabs, value, onChange }) {
  const uid = useId(); // unique per Tabs instance, so two tab bars never share an underline
  return (
    <div className="a-tabs" role="tablist">
      {tabs.map(([k, label, count]) => (
        <button key={k} role="tab" aria-selected={value === k} className={value === k ? "is-on" : ""} onClick={() => onChange(k)}>
          {label}{count != null && <span className="a-tab-count">{count}</span>}
          {value === k && <motion.span layoutId={`a-tab-bar-${uid}`} className="a-tab-bar" transition={{ type: "spring", stiffness: 500, damping: 42 }} />}
        </button>
      ))}
    </div>
  );
}

export function Empty({ Icon, title, desc, action }) {
  return (
    <div className="a-empty">
      {Icon && <Icon size={30} />}
      <div className="a-empty-title">{title}</div>
      {desc && <div className="a-empty-desc">{desc}</div>}
      {action}
    </div>
  );
}

export const Badge = ({ tone = "neutral", children }) => <span className={`a-badge is-${tone}`}><i />{children}</span>;

/* Global admin CSS — injected once by AdminLayout. */
export const ADMIN_UI_CSS = `
.a-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 20px; flex-wrap: wrap; margin: 4px 0 28px; }
.a-eyebrow { font-size: 12px; color: var(--text-3); margin-bottom: 6px; }
.a-h1 { font-size: 28px; font-weight: 700; color: var(--text); margin: 0; letter-spacing: -.01em; line-height: 1.25; }
.a-desc { font-size: 14px; color: var(--text-3); margin: 6px 0 0; max-width: 60ch; line-height: 1.6; }
.a-head-actions { display: flex; gap: 10px; flex-wrap: wrap; }

.a-panel { background: var(--surface); border: 1px solid var(--line); border-radius: 3px; overflow: hidden; }
.a-panel + .a-panel { margin-top: 16px; }
.a-panel-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 18px 22px; border-bottom: 1px solid var(--line); }
.a-panel-title { font-size: 15px; font-weight: 600; margin: 0; color: var(--text); }
.a-panel-desc { font-size: 12.5px; color: var(--text-3); margin-top: 3px; }
.a-panel-body { padding: 20px 22px; }

.a-row { display: grid; grid-template-columns: minmax(0,1fr) minmax(0,1fr); gap: 28px; align-items: center; padding: 18px 0; border-bottom: 1px solid var(--line); }
.a-row:last-child { border-bottom: none; }
.a-row-label { display: flex; gap: 12px; align-items: flex-start; }
.a-row-ic { color: var(--text-2); display: flex; margin-top: 2px; }
.a-row-title { font-size: 14.5px; font-weight: 600; color: var(--text); }
.a-row-hint { font-size: 12.5px; color: var(--text-3); margin-top: 3px; line-height: 1.6; }

.a-tabs { display: flex; gap: 26px; border-bottom: 1px solid var(--line); margin: 0 0 20px; overflow-x: auto; scrollbar-width: none; }
.a-tabs button { background: none; border: none; padding: 0 0 12px; font-family: inherit; font-size: 14px; font-weight: 600; color: var(--text-3); cursor: pointer; border-bottom: 2px solid transparent; margin-bottom: -1px; white-space: nowrap; display: inline-flex; align-items: center; gap: 6px; transition: color .15s, border-color .15s; }
.a-tabs button { position: relative; }
.a-tabs button:hover { color: var(--text); }
.a-tabs button.is-on { color: var(--text); }
.a-tab-bar { position: absolute; left: 0; right: 0; bottom: -2px; height: 2px; background: var(--text); border-radius: 2px; }
.a-tab-count { font-size: 11px; font-weight: 500; background: var(--surface-2); color: var(--text-2); border-radius: 999px; padding: 1px 7px; }
.a-tabs button.is-on .a-tab-count { background: var(--ink); color: var(--on-ink); }

.a-btn, .a-btn-line, .a-btn-danger { display: inline-flex; align-items: center; justify-content: center; gap: 8px; height: 40px; padding: 0 16px; border-radius: 3px; font-family: inherit; font-size: 13.5px; font-weight: 500; cursor: pointer; text-decoration: none; white-space: nowrap; transition: background .15s, border-color .15s, color .15s, opacity .15s; }
.a-btn { background: var(--ink); color: var(--on-ink); border: 1px solid var(--ink); }
.a-btn:hover:not(:disabled) { background: var(--ink-hover); }
.a-btn-line { background: var(--surface); color: var(--text); border: 1px solid var(--line-strong); }
.a-btn-line:hover:not(:disabled) { border-color: var(--text); }
.a-btn-danger { background: var(--surface); color: var(--bad); border: 1px solid #E8C4BC; }
.a-btn-danger:hover:not(:disabled) { background: var(--bad); color: #fff; border-color: var(--bad); }
.a-btn:disabled, .a-btn-line:disabled, .a-btn-danger:disabled { opacity: .45; cursor: not-allowed; }
.a-btn.sm, .a-btn-line.sm, .a-btn-danger.sm { height: 32px; padding: 0 12px; font-size: 12.5px; }

.a-input { width: 100%; height: 40px; padding: 0 12px; border: 1px solid var(--line-strong); border-radius: 3px; font-size: 14px; font-family: inherit; color: var(--text); background: var(--surface); outline: none; transition: border-color .15s, box-shadow .15s; }
.a-input:focus { border-color: var(--text) !important; box-shadow: 0 0 0 3px rgba(20,20,20,.06) !important; }

.a-table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
.a-table th { text-align: start; font-weight: 500; font-size: 12px; color: var(--text-3); padding: 12px 16px; border-bottom: 1px solid var(--line); background: var(--surface); white-space: nowrap; }
.a-table td { padding: 14px 16px; border-bottom: 1px solid var(--line); color: var(--text); vertical-align: middle; }
.a-table tr:last-child td { border-bottom: none; }
.a-table tbody tr { transition: background .12s; }
.a-table tbody tr:hover { background: var(--surface-2); }

/* Strictly monochrome status pills: the shade says how far along it is. */
.a-badge { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 500; padding: 2px 8px; border-radius: 2px; white-space: nowrap; border: 1px solid transparent; }
.a-badge i { display: none; }
.a-badge.is-neutral { background: #fff; color: #6B6B6B; border-color: #E5E5E5; }
.a-badge.is-ink { background: #fff; color: #404040; border-color: #D4D4D4; }
.a-badge.is-pro { background: #F5F5F5; color: #111; border-color: #D4D4D4; }
.a-badge.is-warn { background: #262626; color: #fff; border-color: #262626; }
.a-badge.is-ok { background: #111; color: #fff; border-color: #111; }
.a-badge.is-bad { background: #fff; color: #6B6B6B; border-color: #E5E5E5; text-decoration: line-through; text-decoration-color: #A3A3A3; }

.a-empty { display: flex; flex-direction: column; align-items: center; gap: 8px; text-align: center; padding: 56px 20px; color: var(--text-3); }
.a-empty-title { font-size: 15px; font-weight: 600; color: var(--text); margin-top: 6px; }
.a-empty-desc { font-size: 13px; max-width: 42ch; line-height: 1.6; }
.a-empty .a-btn, .a-empty .a-btn-line { margin-top: 10px; }

.a-stat { background: var(--surface); border: 1px solid var(--line); border-radius: 3px; padding: 18px 20px; }
.a-stat-label { font-size: 11px; text-transform: uppercase; letter-spacing: .1em; color: var(--text-3); font-weight: 500; display: flex; align-items: center; gap: 8px; }
.a-stat-value { font-size: 24px; font-weight: 600; color: var(--text); margin-top: 6px; letter-spacing: -.01em; font-variant-numeric: tabular-nums; }
.a-stat-sub { font-size: 12px; color: var(--text-3); margin-top: 4px; }

/* Normalise older admin markup that still uses inline styles. */
.adm-content table thead tr { background: transparent !important; }
.adm-content table th { font-weight: 500 !important; font-size: 12px !important; color: var(--text-3) !important; background: transparent !important; white-space: nowrap; }
.adm-content select, .adm-content input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]), .adm-content textarea { font-family: inherit; }
.adm-content input[type=checkbox] { accent-color: var(--ink); }

@media (max-width: 700px) {
  .a-h1 { font-size: 22px; }
  .a-head { margin-bottom: 20px; }
  .a-row { grid-template-columns: 1fr; gap: 10px; }
  .a-panel-head, .a-panel-body { padding-inline: 16px; }
}
`;
