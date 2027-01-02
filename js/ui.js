import { html, useState, useEffect, useRef, useMemo } from '../vendor/preact.js';
import { actions, undoAction, useStore } from './store.js';
export * from './charts.js';
export { html, h, render, Component, useState, useEffect, useRef, useMemo, useCallback, useLayoutEffect } from '../vendor/preact.js';

export const Icon = ({ n, fill, size = 22, cls = '' }) => html`<svg class=${'ic ' + cls} width=${size} height=${size} aria-hidden="true"><use href=${`icons/sprite.svg#${n}${fill ? '-fill' : ''}`}/></svg>`;
export const go = path => { location.hash = '#/' + path; };
// iPhones only give web apps a tap feel through a switch, so a hidden one is flicked.
let sw; export const buzz = () => { if (navigator.vibrate) return navigator.vibrate(8); if (!sw) { sw = document.createElement('label'); sw.style.cssText = 'position:fixed;opacity:0;pointer-events:none;left:-99px'; sw.ariaHidden = 'true'; sw.innerHTML = '<input type="checkbox" switch tabindex="-1">'; document.body.append(sw); } sw.click(); };
/** Little sparks from the thing just finished */
export function burst(el, color = 'var(--gold)') { if (!el || matchMedia('(prefers-reduced-motion:reduce)').matches) return; const b = el.getBoundingClientRect(); for (let i = 0; i < 12; i++) { const d = document.createElement('i'), a = i / 12 * 6.28, r = 34 + Math.random() * 38; d.className = 'burst'; d.style.cssText = `left:${b.left + b.width / 2}px;top:${b.top + b.height / 2}px;background:${i % 3 ? color : '#fff'}`; document.body.append(d); d.animate([{ transform: 'translate(-50%,-50%) scale(1)' }, { transform: `translate(${Math.cos(a) * r}px,${Math.sin(a) * r}px) scale(0)`, opacity: .2 }], { duration: 620, easing: 'cubic-bezier(.1,.8,.3,1)' }).onfinish = () => d.remove(); } }
// ---- edit mode: names and settings can only be changed after pressing Edit ----
let editing = false; const editFns = new Set(); export const setEditing = v => { editing = v; editFns.forEach(f => f()); };
export function useEditing() { const [, set] = useState(0); useEffect(() => { const f = () => set(n => n + 1); editFns.add(f); return () => editFns.delete(f); }, []); return editing; }

const tidy = (n, d) => Math.round(n * 10 ** d) / 10 ** d || 0; // never "-0"
export const money = (n, cents = false) => n == null ? '--' : tidy(n, cents ? 2 : 0).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
export const num = (n, d = 0) => n == null ? '--' : tidy(n, d).toLocaleString('en-US', { maximumFractionDigits: d });
export const shortDate = key => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
export const ago = iso => { const m = Math.round((Date.now() - new Date(iso)) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} hr ago` : m < 2160 ? '1 day ago' : `${Math.round(m / 1440)} days ago`; };

/** "1 h 20 min ago" for the last time something synced. */
export const sinceSync = (iso, now = Date.now()) => { const m = Math.max(0, Math.floor((now - new Date(iso)) / 60000)), h = Math.floor(m / 60), d = Math.floor(h / 24); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : h < 24 ? `${h} h${m % 60 ? ` ${m % 60} min` : ''} ago` : `${d} ${d === 1 ? 'day' : 'days'} ago`; };
/** Tiny line under a page or card title: when its data last arrived. Older than a day turns orange. */
export const Synced = ({ at }) => at ? html`<small class=${`synced${Date.now() - new Date(at) > 864e5 ? ' old' : ''}`}><${Icon} n="arrows-clockwise" size=${11}/>Synced ${sinceSync(at)}</small>` : null;
/** "5,031/10,000 oz" with the real number bold, a wide slash and a small dim total. Any other text is returned as it is. */
export const Ratio = ({ v }) => { const m = typeof v === 'string' && v.match(/^([\d.,$-]+)\/([\d.,$]+)(\s?\S.*)?$/); return m ? html`<span class="ratio" aria-label=${`${m[1]} of ${m[2]}${m[3] || ''}`}><b>${m[1]}</b><i>/</i><span>${m[2]}${m[3] || ''}</span></span>` : v; };
/** Numbers instead of sentences: [['90 oz', 'avg'], ['0/2', 'goals hit']]. The label is one to three words. */
export const Facts = ({ items }) => html`<dl class="facts">${items.filter(i => i && i[0] != null).map(([n, l]) => html`<div key=${l}><dt>${l}</dt><dd><${Ratio} v=${n}/></dd></div>`)}</dl>`;
/** info = one plain sentence behind a small "i", so the card itself stays short. */
/** c = color: blue cyan violet pink red orange gold lime green. half = two per row on phones. to = whole card opens a page. */
export const Card = ({ title, icon, action, onAction, to, children, cls = '', c = 'blue', half, info }) => { const [why, setWhy] = useState(false), inner = html`${title && html`<header class="card-h">${icon && html`<${Icon} n=${icon} fill size=${15}/>`}<h2>${title}</h2>${info && !(to && !action) && html`<button class="why" aria-label=${`What is ${title}?`} aria-expanded=${why} onClick=${() => { buzz(); setWhy(!why); }}><${Icon} n="info" fill=${why} size=${15}/></button>`}${action ? html`<button class="link" onClick=${onAction || (() => go(to))}>${action}</button>` : to && html`<${Icon} n="caret-right" size=${13} cls="more"/>`}</header>`}${why && html`<p class="quiet why-text">${info}</p>`}${children}`; const k = `card c-${c} ${half ? 'half' : ''} ${cls}`;
  return to && !action ? html`<a class=${k + ' press'} href=${'#/' + to} onClick=${buzz}>${inner}</a>` : html`<section class=${k}>${inner}</section>`; };
export const Empty = ({ icon, text, action, onAction }) => html`<div class="empty"><${Icon} n=${icon} size=${28}/><p>${text}</p>${action && html`<button class="btn soft" onClick=${onAction}>${action}</button>`}</div>`;
export const Seg = ({ options, value, onChange, label }) => html`<div class="seg" role="group" aria-label=${label}>${options.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return html`<button aria-pressed=${v === value} onClick=${() => onChange(v)}>${t}</button>`; })}</div>`;
export const Field = ({ label, hint, children }) => html`<label class="field"><span>${label}</span>${children}${hint && html`<small>${hint}</small>`}</label>`;
/** Undo button with the full list of recent actions. Sits in every page header. */
export function UndoButton() { useStore(); const [open, set] = useState(false), n = actions().length; if (!n && !open) return null;
  return html`<button class="icon-btn" aria-label=${`Undo, ${n} recent`} onClick=${() => { buzz(); set(true); }}><${Icon} n="arrow-counter-clockwise"/></button>${open && html`<${Sheet} title="Undo" onClose=${() => set(false)}>${n ? html`<p class="quiet">Undo any of these, in any order.</p><div>${actions().slice(0, 40).map(a => html`<div class="row" key=${a.id}><div><b>${a.title}</b><small>${a.detail}, ${ago(a.at)}</small></div><button class="chip" onClick=${() => { buzz(); undoAction(a.id); }}>Undo</button></div>`)}</div>` : html`<p class="quiet">Nothing left to undo.</p>`}</${Sheet}>`}`; }
/** editable adds an Edit button; read it with useEditing(). */
export function EditButton({on, toggle}) {
  return html`<button class="chip c-gold hq-edit" aria-pressed=${on} onClick=${()=>{buzz(); toggle(!on); if (!on) window.scrollTo(0,0);}}>
    <${Icon} n=${on?'check-circle':'pencil-simple'} size=${17}/>${on?'Done':'Edit'}</button>`;
}
const editLinks = {
  'Stats':[['journal','Ratings & reports'],['habits','Habits'],['health','Health'],['settings/goals','Goals'],['screen','Screen Time']],
  'More':[['settings/goals','Profile & goals'],['habits','Habits'],['settings','Connections']],
  'About you':[['settings/goals','Profile & goals'],['journal','Reports']],
  'Good and bad days':[['report/am','Morning report'],['report/pm','Night report']],
  Calendar:[['settings/calendar','Google Calendar'],['settings/canvas','Canvas'],['school','Semester dates']],
  'Files & notes':[['settings/notes','Apple Notes'],['settings/google','Drive & Gmail']],
  Chargers:[['settings/sleeper','Fantasy league']],
  Music:[['settings/spotify','Spotify account']], Claude:[['settings/laptop','Laptop setup']],
  Settings:[['settings/goals','Profile & goals'],['settings/data','Account & backup']],
};
export function Page({ title, sub, synced, action, onAction, back, editable, children }) { const on = useEditing(), links = Object.hasOwn(editLinks,title) && (!editable || title==='About you') ? editLinks[title] : null; useEffect(() => () => setEditing(false), []);
  return html`<div class="page"><header class="page-h">${back && html`<button class="icon-btn" aria-label="Back" onClick=${() => go(back)}><${Icon} n="caret-left"/></button>`}<div><h1>${title}</h1>${sub && html`<p>${sub}</p>`}<${Synced} at=${synced}/></div><${UndoButton}/>${action && (!editable || on) && html`<button class="icon-btn" aria-label=${action} onClick=${onAction}><${Icon} n="plus"/></button>`}${(editable || links) && html`<${EditButton} on=${on} toggle=${setEditing}/>`}</header>
    ${on && links && html`<div class="card wide chips">${links.map(([path,name])=>html`<a href=${'#/'+path} class="chip" onClick=${buzz}>${name}</a>`)}</div>`}
    ${children}</div>`; }
export function Password({ value, onInput, ...rest }) { const [show, set] = useState(false); const on = e => { e.preventDefault(); set(true); }, off = () => set(false); return html`<div class="pw"><input type=${show ? 'text' : 'password'} value=${value} onInput=${onInput} ...${rest}/><button type="button" aria-label="Hold to show password" onPointerDown=${on} onPointerUp=${off} onPointerLeave=${off} onPointerCancel=${off} onContextMenu=${e => e.preventDefault()}><${Icon} n="eye" fill=${show}/></button></div>`; }

/** Bottom sheet on phones, centred panel on laptops. Native dialog, so Escape and focus work. */
export function Sheet({ title, onClose, children }) {
  const ref = useRef();
  useEffect(() => { const d = ref.current; d.showModal(); return () => d.open && d.close(); }, []);
  return html`<dialog ref=${ref} class="sheet" aria-label=${title} onCancel=${e => { e.preventDefault(); onClose(); }} onClick=${e => e.target === ref.current && onClose()}>
    <div class="sheet-in"><header><h2>${title}</h2><button class="icon-btn" aria-label="Close" onClick=${onClose}><${Icon} n="x"/></button></header>${children}</div></dialog>`;
}

let toastFn = () => {};
/** Shows the action with its own Undo. Several can be on screen; older ones stay in the Undo list. */
export const toast = (text, undo) => toastFn({ text, undo, k: Math.random() });
export function Toaster() { const [ts, set] = useState([]); toastFn = t => { set(x => [...x.slice(-2), t]); setTimeout(() => set(x => x.filter(y => y.k !== t.k)), t.undo ? 7000 : 2600); };
  return html`<div class="toast-wrap" role="status">${ts.map(t => html`<div class="toast" key=${t.k}><span>${t.text}</span>${t.undo && html`<button onClick=${() => { buzz(); t.undo(); set(x => x.filter(y => y.k !== t.k)); }}>Undo</button>`}</div>`)}</div>`; }
/** A rating in 0.1 steps. Blank until touched, so a skipped question stores nothing; `prefill` only places the thumb. */
export function Slider({ label, value, prefill, words, onChange, min = 0, max = 10, step = .1, format }) {
  const [drag, setDrag] = useState(null), sent = useRef(value), set = drag ?? value ?? null, at = set ?? prefill ?? (min + max) / 2;
  const word = words?.[Math.round((at - min) / (max - min) * (words.length - 1))], display = format ? format(at) : at.toFixed(step === 1 ? 0 : 1), text = `${display}${word ? `, ${word}` : ''}`;
  useEffect(() => { sent.current = value; }, [value]);
  const commit = v => { setDrag(null); const n = Math.round(v * 10) / 10; if (n === sent.current) return; sent.current = n; buzz(); onChange(n); };
  return html`<div class=${`slider5${set == null ? ' unset' : ''}`}><div><b>${set == null && prefill == null ? '--' : display}</b><span>${set != null ? word : prefill != null ? 'Last time. Tap or slide' : format ? 'Slide to set time' : 'Slide to rate'}</span></div>
    <input type="range" min=${min} max=${max} step=${step} value=${at} aria-label=${label} aria-valuetext=${set == null ? `Not rated, ${text}` : text} style=${`--p:${(at - min) / (max - min) * 100}%`} onInput=${e => setDrag(+e.target.value)} onChange=${e => commit(+e.target.value)} onClick=${e => { if (value == null) commit(+e.target.value); }}/>
    ${words && html`<div class="ends" aria-hidden="true"><small>${words[0]}</small><small>${words.at(-1)}</small></div>`}</div>`;
}
export function Meter({ value, max, color = 'var(--c)', label }) { return html`<div class="meter" role="progressbar" aria-label=${label} aria-valuenow=${value} aria-valuemax=${max}><i style=${`width:${Math.min(100, value / (max || 1) * 100)}%;background:${color}`}></i></div>`; }
