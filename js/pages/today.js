import { html, useState, useRef, Icon, Card, Sheet, go, toast, buzz, num } from '../ui.js';
import { useStore, list, has, put, remove, patch, feed, settings, status, get } from '../store.js';
import { dayKey, addDays, daysBetween, greeting, dayProgress, habitStats, checkId, eventTime, eventDays, cleanTitle, fmtTime, sum, keyOf } from '../logic.js';
import { Scene } from '../scene.js'; import { openLog, logWater } from '../log.js'; import { Memory } from '../photos.js';

const isDone = (day, id) => has(checkId(day, id));
export function toggleHabit(h, day) {
  const id = checkId(day, h.id); buzz();
  if (has(id)) remove(id); else put('check', id, { day, habit: h.id, at: new Date().toISOString() });
}
function Habit({ h, day, later, onMore }) {
  const done = isDone(day, h.id), s = habitStats(h, d => isDone(d, h.id), day); const t = useRef(), held = useRef(false);
  const down = () => { held.current = false; t.current = setTimeout(() => { held.current = true; buzz(); onMore(h); }, 480); }, up = () => clearTimeout(t.current);
  return html`<button class=${`habit${done ? ' done' : ''}${later ? ' later' : ''}`} aria-pressed=${done} onPointerDown=${down} onPointerUp=${up} onPointerLeave=${up} onPointerCancel=${up} onContextMenu=${e => { e.preventDefault(); up(); if (!held.current) onMore(h); held.current = true; }} onClick=${() => { if (held.current) { held.current = false; return; } toggleHabit(h, dayKey()); }}>
    <${Icon} n=${done ? 'check-circle' : h.icon} fill size=${26}/><span>${h.name}<small>${later && !done ? (h.slot === 'night' ? 'Before bed' : 'This evening') : s.streak > 1 ? `${s.streak} days in a row` : s.total > 1 ? `${s.kept} of ${s.total} days` : done ? 'Done' : 'Day 1'}</small></span></button>`;
}
function HabitSheet({ h, day, onClose }) {
  const s = habitStats(h, d => isDone(d, h.id), day), y = addDays(day, -1), yDone = isDone(y, h.id);
  return html`<${Sheet} title=${h.name} onClose=${onClose}><div class="split"><div><div class="big">${s.streak}</div><small>days in a row, best ${s.best}</small></div><div><div class="big">${s.kept}<small> of ${s.total}</small></div><small>days kept in total</small></div></div>
    ${(!h.start || y >= h.start) && html`<button class="row" aria-pressed=${yDone} onClick=${() => toggleHabit(h, y)}><span class="dot"><${Icon} n=${yDone ? 'check-circle' : 'circle'} fill=${yDone}/></span><div><b>Yesterday</b><small>${yDone ? 'Done. Tap if that was wrong.' : 'Forgot to tick it? Tap to fix.'}</small></div></button>`}
    ${h.link && html`<a class="btn" href=${h.link}>Open app</a>`}<button class="btn soft" onClick=${() => { onClose(); go('habits'); }}>Edit habits</button></${Sheet}>`;
}
export function WaterGlass({ pct }) {
  return html`<svg viewBox="0 0 104 132" width="104" height="132" aria-hidden="true"><defs><clipPath id="glass"><path d="M10 6 H94 L85 118 Q84 127 75 127 H29 Q20 127 19 118Z"/></clipPath></defs><g clip-path="url(#glass)"><rect width="104" height="132" fill="var(--ground)"/><g class="lvl" style=${`transform:translateY(${(1 - Math.min(1, pct)) * 116}px)`}><path d="M-6 14 Q20 6 46 14 T98 14 T150 14 V260 H-6Z" fill="#4aa3ea"/><path d="M-6 19 Q20 12 46 19 T98 19 T150 19 V260 H-6Z" fill="#7fc4ff" opacity=".55"/></g></g><path d="M10 6 H94 L85 118 Q84 127 75 127 H29 Q20 127 19 118Z" fill="none" stroke="#cfe6ff" stroke-opacity=".6" stroke-width="3" stroke-linejoin="round"/></svg>`;
}
export function WaterCard({ day }) {
  const goal = settings().waterGoal, oz = sum(list('water').filter(w => w.day === day).map(w => w.oz)), btns = list('waterbtn').sort((a, b) => a.order - b.order).slice(0, 3);
  return html`<${Card}><div class="water"><${WaterGlass} pct=${oz / goal}/><div><div class="big">${num(oz)}<small> of ${goal} oz</small></div><p class="quiet" style="margin-top:6px">${oz >= goal ? 'Goal reached' : `${num(goal - oz)} oz to go`}</p><div class="chips">${btns.map(b => html`<button class="chip" onClick=${() => logWater(b.oz, b.name)}>${b.name} ${b.oz}</button>`)}<button class="chip" aria-label="Another amount" onClick=${() => openLog('water')}><${Icon} n="plus" size=${18}/></button></div></div></div></${Card}>`;
}
export function eventsOn(day) {
  return (feed('calendar')?.data?.events || []).filter(e => eventDays(e).includes(day)).map(e => ({ ...e, t: eventTime(e), name: cleanTitle(e.title) })).sort((a, b) => (a.t ? a.t.h * 60 + a.t.m : -1) - (b.t ? b.t.h * 60 + b.t.m : -1));
}
function NextUp({ day, now }) {
  const f = feed('calendar'); if (!f?.data) return html`<${Card} title="Calendar" icon="calendar-blank"><p class="quiet">Connect Google Calendar to see your plans here.</p><button class="btn soft" style="margin-top:12px" onClick=${() => go('settings')}>Connect calendar</button></${Card}>`;
  const mins = now.getHours() * 60 + now.getMinutes(); const today = eventsOn(day).filter(e => !e.t || day !== keyOf(now) || e.t.h * 60 + e.t.m > mins - 60); const tomorrow = eventsOn(addDays(day, 1)); const rows = (today.length ? today : tomorrow).slice(0, 4);
  return html`<${Card} title=${today.length ? 'Today' : tomorrow.length ? 'Tomorrow' : 'Calendar'} icon="calendar-blank" action="Week" to="calendar">${rows.length ? rows.map(e => html`<div class="row"><div><b>${e.name}</b>${e.location && html`<small>${e.location}</small>`}</div><span class="end">${fmtTime(e.t)}</span></div>`) : html`<p class="quiet">Nothing planned today or tomorrow.</p>`}</${Card}>`;
}
const FEEL = [['smiley-sad', 'Rough'], ['smiley-nervous', 'Low'], ['smiley-meh', 'Okay'], ['smiley', 'Good'], ['smiley-wink', 'Great']];
const ENERGY = [['battery-low', 'Drained'], ['battery-low', 'Tired'], ['battery-high', 'Steady'], ['lightning', 'Fresh'], ['fire', 'Charged']];
export const Moods = ({ set, value, onPick, label }) => html`<div class="moods" role="group" aria-label=${label}>${set.map(([i, t], k) => html`<button aria-pressed=${value === k + 1} onClick=${() => onPick(k + 1)}><${Icon} n=${i} fill size=${28}/>${t}</button>`)}</div>`;
export function MomentList({ day }) { const m = list('moment').filter(x => x.day === day).sort((a, b) => a.at < b.at ? -1 : 1); return m.map(x => html`<div class="row"><${Icon} n=${x.good ? 'thumbs-up' : 'thumbs-down'} fill cls=${x.good ? 'up' : 'down'}/><div>${x.text}</div></div>`); }
function CheckIn({ day, hour }) {
  const pm = hour >= 20 || hour < 4, part = pm ? 'pm' : 'am', id = `checkin:${part}:${day}`, c = get(id) || {}, y = addDays(day, -1), look = pm ? day : y; const moments = list('moment').filter(m => m.day === look);
  if (!pm && hour >= 14 && c.feel == null) return null;
  const save = p => { buzz(); patch(id, { day, part, ...p }, 'checkin'); };
  return html`<${Card} title=${pm ? 'How was today?' : 'How did you sleep?'} icon=${pm ? 'moon-stars' : 'sun-horizon'}><${Moods} label="How it was" set=${FEEL} value=${c.feel} onPick=${v => save({ feel: v })}/>${c.feel && html`<p class="quiet" style="margin:12px 0 4px">Energy right now</p><${Moods} label="Energy" set=${ENERGY} value=${c.energy} onPick=${v => save({ energy: v })}/>`}
    ${moments.length > 0 && html`<h3 style="margin-top:16px">${pm ? 'From today' : 'From yesterday'}</h3><${MomentList} day=${look}/>`}
    ${pm && html`<div class="split" style="margin-top:12px"><button class="btn soft" onClick=${() => openLog('good')}><${Icon} n="thumbs-up" fill size=${18}/>Good</button><button class="btn soft" onClick=${() => openLog('bad')}><${Icon} n="thumbs-down" fill size=${18}/>Bad</button></div>`}</${Card}>`;
}
function Todos({ day }) {
  const open = list('todo').filter(t => !t.done).sort((a, b) => (a.due || '9') < (b.due || '9') ? -1 : 1);
  return html`<${Card} title="To do once" icon="list-checks" action="Add" onAction=${() => openLog('todo')}>${open.length ? open.slice(0, 5).map(t => html`<button class="row" onClick=${() => { patch(t.id, { done: true, doneDay: day }); buzz(); toast('Done', () => patch(t.id, { done: false, doneDay: null })); }}><${Icon} n="circle" size=${26}/><div><b>${t.title}</b>${t.due && html`<small>${daysBetween(day, t.due) < 0 ? 'Overdue' : daysBetween(day, t.due) === 0 ? 'Today' : `In ${daysBetween(day, t.due)} days`}</small>`}</div></button>`) : html`<p class="quiet">All clear.</p>`}</${Card}>`;
}
function Laundry({ day }) {
  const last = list('laundry').map(l => l.day).sort().pop(), n = last ? daysBetween(last, day) : null;
  return html`<${Card}><div class="row" style="min-height:0"><span class="dot"><${Icon} n="washing-machine" fill/></span><div><b>${n == null ? 'Laundry' : n === 0 ? 'Laundry done today' : `${n} ${n === 1 ? 'day' : 'days'} since laundry`}</b><small class=${n >= 8 ? 'down' : ''}>${n == null ? 'Tap after your next load' : n >= 8 ? 'Do it now while it fits in one load' : 'Still one load'}</small></div>${n !== 0 && html`<button class="chip" onClick=${() => { const id = `laundry:${day}`; put('laundry', id, { day }); buzz(); toast('Laundry done', () => remove(id)); }}>Done</button>`}</div></${Card}>`;
}
function Bored() {
  const all = list('fun'); const [i, set] = useState(() => Math.floor(Math.random() * 1000)); if (!all.length) return null; const f = all[i % all.length];
  return html`<${Card}><div class="row" style="min-height:0"><span class="dot"><${Icon} n=${f.icon || 'star'} fill/></span><div><small>Bored?</small><b>${f.title}</b></div><button class="icon-btn" aria-label="Another idea" onClick=${() => set(i + 1)}><${Icon} n="shuffle"/></button></div></${Card}>`;
}
export default function Today() {
  useStore(); const [more, setMore] = useState(null), [show, setShow] = useState(false); const now = new Date(), hour = now.getHours(), day = dayKey(now), s = settings();
  const habits = list('habit').sort((a, b) => a.order - b.order), p = dayProgress(habits, isDone, day, hour); const n = s.startDay ? daysBetween(s.startDay, day) + 1 : 1;
  const line = !p.due.length ? 'Add your first habit' : p.done.length === p.due.length ? 'Everything is done' : p.now.length ? `${p.now.length} to do now` : 'Done for now, the rest is tonight';
  return html`<${Scene} hour=${hour} done=${p.done.length} total=${p.due.length} title=${`${greeting(hour)}${s.name ? ', ' + s.name : ''}`} sub=${now.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}><p>Day ${n}</p></${Scene}>
  <div class="stack"><section class="wide"><header class="card-h" style="margin:0 2px 10px"><h2>${line}</h2>${p.done.length > 0 && html`<button class="link" onClick=${() => setShow(!show)}>${show ? 'Hide done' : `${p.done.length} done`}</button>`}</header>
    <div class="habits">${p.now.map(h => html`<${Habit} key=${h.id} h=${h} day=${day} onMore=${setMore}/>`)}${p.later.map(h => html`<${Habit} key=${h.id} h=${h} day=${day} later onMore=${setMore}/>`)}${show && p.done.map(h => html`<${Habit} key=${h.id} h=${h} day=${day} onMore=${setMore}/>`)}</div></section>
    <${CheckIn} day=${day} hour=${hour}/><${WaterCard} day=${day}/><${NextUp} day=${day} now=${now}/><${Todos} day=${day}/><${Laundry} day=${day}/><${Bored}/><${Memory}/>
    ${status.storage ? html`<p class="down wide" role="alert">${status.storage}</p>` : status.pending > 0 && (status.error || !status.online) && html`<p class="quiet wide" role="status">${status.pending} ${status.pending === 1 ? 'change' : 'changes'} waiting to sync. Saved on this device.</p>`}</div>
  ${more && html`<${HabitSheet} h=${more} day=${day} onClose=${() => setMore(null)}/>`}`;
}
