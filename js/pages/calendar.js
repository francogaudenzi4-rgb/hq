import { html, useState, Icon, Card, Empty, Page, go, buzz, ago, dayDate } from '../ui.js';
import { useStore, feed } from '../store.js';
import { dayKey, addDays, weekday, toDate, fmtTime, eventTime, cleanTitle } from '../logic.js';
import { countdowns, eventType, stripDays, safeDays } from '../school-logic.js';

export const updated = f => f?.data && f.fetched_at ? `Updated ${ago(f.fetched_at)}${f.error ? '. Last refresh failed' : ''}` : f?.error ? 'Last refresh failed' : null;
const TYPES = { school: ['School', 'var(--blue)'], work: ['Work', 'var(--orange)'], money: ['Money', 'var(--green)'], people: ['People', 'var(--pink)'], sport: ['Sport', 'var(--lime)'], health: ['Health', 'var(--red)'], other: ['Other', 'var(--violet)'] };
const fmt = (day, o) => toDate(day).toLocaleDateString('en-US', o);
const short = day => fmt(day, { month: 'short', day: 'numeric' });
const month = day => day.slice(0, 8) + '01';
const count = n => `${n} ${n === 1 ? 'event' : 'events'}`;

// The note appears only when the title's time disagrees with the time set on the event.
const titleNote = e => { if (!e.t?.fromTitle || e.allDay) return null; const d = new Date(e.start); return d.getHours() === e.t.h && d.getMinutes() === e.t.m ? null : `title says ${fmtTime(e.t)}`; };
function prep(e) {
  const t = eventTime(e), type = eventType(e.title);
  return { ...e, name: cleanTitle(e.title || 'Untitled'), t, type, color: TYPES[type][1], from: t ? t.h + t.m / 60 : null };
}
function index(events) {
  const m = new Map();
  for (const raw of events) { const e = prep(raw); safeDays(raw).forEach((d, i) => m.set(d, [...(m.get(d) || []), i && !raw.allDay ? { ...e, t: null, from: null } : e])); } // later days of a trip have no start time
  for (const list of m.values()) list.sort((a, b) => (a.from ?? -1) - (b.from ?? -1));
  return d => m.get(d) || [];
}
const Row = ({ e }) => html`<div class="row cal-row" style=${`--e:${e.color}`}><i></i><div><b>${e.name}</b><small>${[TYPES[e.type][0], e.location].filter(Boolean).join(', ')}</small>${titleNote(e) && html`<small class="cal-note">${titleNote(e)}</small>`}</div><span class="end">${fmtTime(e.t)}</span></div>`;

function Strip({ days, on, sel, today, onPick }) {
  const max = Math.max(4, ...days.map(d => on(d).length));
  return html`<div class="cal-strip wide">${days.map(d => { const ev = on(d); return html`<button key=${d} class=${d === today ? 'today' : ''} aria-pressed=${d === sel} aria-label=${`${fmt(d, { weekday: 'long', month: 'long', day: 'numeric' })}, ${count(ev.length)}`} onClick=${() => onPick(d)}><small>${fmt(d, { weekday: 'narrow' })}</small><b>${+d.slice(8)}</b><span>${ev.map(e => html`<i style=${`height:${22 / max}px;background:${e.color}`}></i>`)}</span></button>`; })}</div>`;
}
// One short line when the day is empty; otherwise only as tall as its events.
function Day({ day, on, today }) {
  const ev = on(day), name = day === today ? 'Today' : fmt(day, { weekday: 'long', month: 'short', day: 'numeric' });
  return ev.length ? html`<${Card} title=${name} icon="calendar-blank" cls="wide">${ev.map(e => html`<${Row} key=${e.id} e=${e}/>`)}</${Card}>` : html`<p class="quiet wide">${name}: nothing planned</p>`;
}
function Month({ on, sel, today, onPick }) {
  const first = month(sel), start = addDays(first, -weekday(first)), cells = [];
  for (let d = start; d < month(addDays(first, 32)) || cells.length % 7; d = addDays(d, 1)) cells.push(d);
  const max = Math.max(3, ...cells.map(d => on(d).length)), inMonth = cells.filter(d => month(d) === first);
  const move = n => { buzz(); onPick(month(addDays(first, n < 0 ? -1 : 32))); };
  return html`<${Card} title=${fmt(sel, { month: 'long', year: 'numeric' })} icon="calendar-blank" cls="wide"><div class="cal-bar"><button class="icon-btn" aria-label="Previous month" onClick=${() => move(-1)}><${Icon} n="caret-left"/></button><p class="quiet">${count(inMonth.reduce((a, d) => a + on(d).length, 0))} this month</p><button class="icon-btn" aria-label="Next month" onClick=${() => move(1)}><${Icon} n="caret-right"/></button></div>
    <div class="cal-month">${cells.slice(0, 7).map(d => html`<small key=${'h' + d} aria-hidden="true">${fmt(d, { weekday: 'narrow' })}</small>`)}${cells.map(d => { const ev = on(d); return html`<button key=${d} class=${(d === today ? 'today ' : '') + (month(d) !== first ? 'out' : '')} style=${`--l:${ev.length ? .18 + ev.length / max * .62 : 0}`} aria-pressed=${d === sel} aria-label=${`${fmt(d, { month: 'long', day: 'numeric' })}, ${count(ev.length)}`} onClick=${() => onPick(d)}><b>${+d.slice(8)}</b>${ev.slice(0, 2).map(e => html`<span>${e.name}</span>`)}</button>`; })}</div></${Card}>`;
}
function Agenda({ on, sel, today }) {
  const days = []; for (let i = 0; i < 30 && days.length < 8; i++) { const d = addDays(sel, i); if (on(d).length) days.push(d); }
  return html`<${Card} title="Next days with plans" icon="list-checks" cls="wide">${!on(sel).length && days.length > 0 && html`<p class="quiet">Nothing on ${sel === today ? 'today' : dayDate(sel)}. Coming up:</p>`}${days.length ? days.map(d => html`<div key=${d}><h3 class="cal-h">${d === today ? 'Today' : fmt(d, { weekday: 'long', month: 'short', day: 'numeric' })}</h3>${on(d).map(e => html`<${Row} key=${e.id} e=${e}/>`)}</div>`) : html`<p class="quiet">Nothing in the 30 days from ${short(sel)}.</p>`}</${Card}>`;
}
const OpenGoogle = () => html`<a class="btn soft wide" href="https://calendar.google.com" target="_blank" rel="noopener" onClick=${buzz}><${Icon} n="arrow-square-out" size=${18}/>Open Google Calendar</a>`;

export default function Calendar() {
  useStore(); const today = dayKey(), f = feed('calendar'); const [picked, setSel] = useState(null), sel = picked ?? today; // unpicked follows today, also after a night in the background
  if (!f?.data) return html`<${Page} title="Calendar" back="more"><div class="wide"><${Empty} icon="calendar-blank" text=${f?.error ? 'Calendar could not be read. Check the address in Settings.' : 'Not connected yet. The calendar address can only be copied on a computer, at calendar.google.com.'} action="Open calendar settings" onAction=${() => go('settings/calendar')}/></div><${OpenGoogle}/></${Page}>`;
  const events = f.data.events || [], on = index(events), days = stripDays(sel, today);
  const pick = d => { buzz(); setSel(d === today ? null : d); };
  const next = countdowns(events, today, 4);
  return html`<${Page} title="Calendar" back="more" sub=${updated(f)}>
    <div class="wide cal-bar"><button class="icon-btn" aria-label="Previous week" onClick=${() => pick(addDays(sel, -7))}><${Icon} n="caret-left"/></button><h2>${short(days[0])} to ${short(days[6])}</h2><button class="icon-btn" aria-label="Next week" onClick=${() => pick(addDays(sel, 7))}><${Icon} n="caret-right"/></button><button class="chip" onClick=${() => pick(today)}>Today</button></div>
    <${Strip} days=${days} on=${on} sel=${sel} today=${today} onPick=${pick}/>
    <${Day} day=${sel} on=${on} today=${today}/>
    ${next.length > 0 && html`<div class="cal-count wide">${next.map(e => { const [name, color] = TYPES[eventType(e.name)]; return html`<button key=${e.id} class="press" style=${`--e:${color}`} onClick=${() => pick(e.day)}><span class="big">${e.left}<small> days away</small></span><b>${e.name}</b><small>${dayDate(e.day)}, ${name.toLowerCase()}</small></button>`; })}</div>`}
    <${Month} on=${on} sel=${sel} today=${today} onPick=${pick}/>
    <${Agenda} on=${on} sel=${sel} today=${today}/>
    <${OpenGoogle}/></${Page}>`;
}
