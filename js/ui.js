import { html, useState, useEffect, useRef, useMemo } from '../vendor/preact.js';
export { html, h, render, Component, useState, useEffect, useRef, useMemo, useCallback, useLayoutEffect } from '../vendor/preact.js';

export const Icon = ({ n, fill, size = 22, cls = '' }) => html`<svg class=${'ic ' + cls} width=${size} height=${size} aria-hidden="true"><use href=${`icons/sprite.svg#${n}${fill ? '-fill' : ''}`}/></svg>`;
export const go = path => { location.hash = '#/' + path; };
export const buzz = () => navigator.vibrate?.(8);

export const money = (n, cents = false) => n == null ? '--' : n.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
export const num = (n, d = 0) => n == null ? '--' : n.toLocaleString('en-US', { maximumFractionDigits: d });
export const shortDate = key => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
export const ago = iso => { const m = Math.round((Date.now() - new Date(iso)) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} hr ago` : `${Math.round(m / 1440)} days ago`; };

export const Card = ({ title, icon, action, onAction, to, children, cls = '' }) => html`<section class=${'card ' + cls}>
  ${title && html`<header class="card-h">${icon && html`<${Icon} n=${icon} fill size=${18}/>`}<h2>${title}</h2>
    ${action && html`<button class="link" onClick=${onAction || (() => go(to))}>${action}</button>`}</header>`}${children}</section>`;
export const Empty = ({ icon, text, action, onAction }) => html`<div class="empty"><${Icon} n=${icon} size=${28}/><p>${text}</p>${action && html`<button class="btn soft" onClick=${onAction}>${action}</button>`}</div>`;
export const Seg = ({ options, value, onChange, label }) => html`<div class="seg" role="group" aria-label=${label}>${options.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return html`<button aria-pressed=${v === value} onClick=${() => onChange(v)}>${t}</button>`; })}</div>`;
export const Field = ({ label, hint, children }) => html`<label class="field"><span>${label}</span>${children}${hint && html`<small>${hint}</small>`}</label>`;
export const Page = ({ title, sub, action, onAction, back, children }) => html`<div class="page"><header class="page-h">${back && html`<button class="icon-btn" aria-label="Back" onClick=${() => go(back)}><${Icon} n="caret-left"/></button>`}<div><h1>${title}</h1>${sub && html`<p>${sub}</p>`}</div>${action && html`<button class="icon-btn" aria-label=${action} onClick=${onAction}><${Icon} n="plus"/></button>`}</header>${children}</div>`;

/** Bottom sheet on phones, centred panel on laptops. Native dialog, so Escape and focus work. */
export function Sheet({ title, onClose, children }) {
  const ref = useRef();
  useEffect(() => { const d = ref.current; d.showModal(); return () => d.open && d.close(); }, []);
  return html`<dialog ref=${ref} class="sheet" aria-label=${title} onCancel=${e => { e.preventDefault(); onClose(); }} onClick=${e => e.target === ref.current && onClose()}>
    <div class="sheet-in"><header><h2>${title}</h2><button class="icon-btn" aria-label="Close" onClick=${onClose}><${Icon} n="x"/></button></header>${children}</div></dialog>`;
}

let toastFn = () => {};
export const toast = (text, undo) => toastFn({ text, undo, k: Math.random() });
export function Toaster() {
  const [t, set] = useState(null); toastFn = set;
  useEffect(() => { if (!t) return; const i = setTimeout(() => set(null), t.undo ? 6000 : 3000); return () => clearTimeout(i); }, [t]);
  return html`<div class="toast-wrap" role="status">${t && html`<div class="toast" key=${t.k}><span>${t.text}</span>${t.undo && html`<button onClick=${() => { t.undo(); set(null); }}>Undo</button>`}</div>`}</div>`;
}

/** points: [{x: label, y: number|null}]. Drag or tap to read a value. */
export function LineChart({ points, format = num, goal, height = 150, label, color = 'var(--powder)', rest }) {
  const [at, setAt] = useState(null), [W, setW] = useState(340), box = useRef(); const H = height, P = 10;
  useEffect(() => { if (!box.current) return; const o = new ResizeObserver(([e]) => setW(Math.max(200, Math.round(e.contentRect.width)))); o.observe(box.current); return () => o.disconnect(); }, [points.length]);
  const pts = points.map((p, i) => ({ ...p, i })).filter(p => p.y != null);
  if (pts.length < 2) return html`<p class="quiet">Two entries are needed to draw this line.</p>`;
  const ys = pts.map(p => p.y).concat(goal != null ? [goal] : []); let lo = Math.min(...ys), hi = Math.max(...ys); const padY = (hi - lo || Math.abs(hi) * .02 || 1) * .15; lo -= padY; hi += padY;
  const x = i => P + i / Math.max(1, points.length - 1) * (W - 2 * P), y = v => H - 18 - (v - lo) / (hi - lo) * (H - 34);
  const d = pts.map((p, k) => `${k ? 'L' : 'M'}${x(p.i).toFixed(1)} ${y(p.y).toFixed(1)}`).join(''); const cur = pts[at ?? pts.length - 1] || pts[pts.length - 1];
  const pick = e => { const b = e.currentTarget.getBoundingClientRect(); const px = (e.clientX - b.left) / b.width * W; let k = 0; pts.forEach((p, j) => { if (Math.abs(x(p.i) - px) < Math.abs(x(pts[k].i) - px)) k = j; }); setAt(k); };
  return html`<figure class="chart" ref=${box}><figcaption>${rest && at == null ? html`<span>${rest}</span>` : rest ? html`<span><strong>${format(cur.y)}</strong> on ${cur.x}</span>` : html`<b>${format(cur.y)}</b><span>${cur.x}</span>`}</figcaption>
    <svg viewBox=${`0 0 ${W} ${H}`} role="img" aria-label=${`${label}. From ${format(pts[0].y)} to ${format(pts[pts.length - 1].y)}`} onPointerDown=${pick} onPointerMove=${e => (e.buttons || e.pointerType === 'mouse') && pick(e)} onPointerLeave=${() => setAt(null)} style="touch-action:pan-y">
      ${goal != null && html`<line x1=${P} x2=${W - P} y1=${y(goal)} y2=${y(goal)} class="goal"/><text x=${W - P} y=${y(goal) - 5} text-anchor="end" class="axis">goal ${format(goal)}</text>`}
      <path d=${`${d}L${x(pts[pts.length - 1].i)} ${H - 18}L${x(pts[0].i)} ${H - 18}Z`} fill=${color} opacity=".12"/><path d=${d} fill="none" stroke=${color} stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx=${x(cur.i)} cy=${y(cur.y)} r="5" fill=${color} stroke="var(--surface)" stroke-width="2.5"/>
      <text x=${P} y=${H - 3} class="axis">${points[0].x}</text><text x=${W - P} y=${H - 3} text-anchor="end" class="axis">${points[points.length - 1].x}</text></svg></figure>`;
}
/** bars: [{label, value|null, hi?}] */
export function Bars({ bars, format = num, goal, height = 120, label }) {
  const max = Math.max(goal || 0, ...bars.map(b => b.value || 0)) || 1;
  return html`<div class="bars" role="img" aria-label=${`${label}: ${bars.map(b => `${b.label} ${b.value == null ? 'none' : format(b.value)}`).join(', ')}`} style=${`--h:${height}px`}>
    ${goal ? html`<i class="bars-goal" style=${`bottom:calc(20px + ${goal / max} * (var(--h) - 40px))`}></i>` : ''}
    ${bars.map(b => html`<div class=${b.hi ? 'hi' : ''}><em>${b.value == null ? '' : format(b.value)}</em><span style=${`height:calc(${(b.value || 0) / max} * (var(--h) - 40px))`}></span><small>${b.label}</small></div>`)}</div>`;
}
/** parts: [{label, value, color}] */
export function Donut({ parts, center, sub, size = 180, label }) {
  const total = parts.reduce((a, p) => a + Math.max(0, p.value), 0) || 1; const R = 42, C = 2 * Math.PI * R; let off = 0;
  return html`<div class="donut" style=${`width:${size}px;height:${size}px`}><svg viewBox="0 0 100 100" role="img" aria-label=${label}><circle cx="50" cy="50" r=${R} fill="none" stroke="var(--surface-2)" stroke-width="10"/>
    ${parts.filter(p => p.value > 0).map(p => { const f = p.value / total, gap = parts.length > 1 ? .8 : 0, seg = html`<circle cx="50" cy="50" r=${R} fill="none" stroke=${p.color} stroke-width="10" stroke-dasharray=${`${Math.max(.5, f * C - gap)} ${C}`} stroke-dashoffset=${-off * C} transform="rotate(-90 50 50)"/>`; off += f; return seg; })}</svg><div><b>${center}</b>${sub && html`<span>${sub}</span>`}</div></div>`;
}
export function Meter({ value, max, color = 'var(--powder)', label }) { return html`<div class="meter" role="progressbar" aria-label=${label} aria-valuenow=${value} aria-valuemax=${max}><i style=${`width:${Math.min(100, value / (max || 1) * 100)}%;background:${color}`}></i></div>`; }
/** cells: [{key, level: 0..1|null}] oldest first */
export const Heat = ({ cells, label }) => html`<div class="heat" role="img" aria-label=${label}>${cells.map(c => html`<i title=${c.key} style=${c.level == null ? '' : `--l:${c.level}`} class=${c.level == null ? 'none' : ''}></i>`)}</div>`;
