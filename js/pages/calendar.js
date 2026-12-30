import { html, useState, useEffect, Icon, Card, Empty, Page, Bars, Donut, go, buzz, ago, num } from '../ui.js';
import { useStore, feed } from '../store.js';
import { dayKey, addDays, weekday, toDate, fmtTime, eventDays, eventTime, cleanTitle } from '../logic.js';
import { countdowns, lanes, eventType, freeTime } from '../school-logic.js';

export const updated = f => f?.data && f.fetched_at ? `Updated ${ago(f.fetched_at)}${f.error ? '. Last refresh failed' : ''}` : f?.error ? 'Last refresh failed' : null;
const TYPES = { school: ['School', 'var(--blue)'], work: ['Work', 'var(--orange)'], money: ['Money', 'var(--green)'], people: ['People', 'var(--pink)'], sport: ['Sport', 'var(--lime)'], health: ['Health', 'var(--red)'], other: ['Other', 'var(--violet)'] };
const fmt = (day, o) => toDate(day).toLocaleDateString('en-US', o);
const short = day => fmt(day, { month: 'short', day: 'numeric' });
const month = day => day.slice(0, 8) + '01';
const hrs = n => `${num(n, 1)} hr`;
const count = n => `${n} ${n === 1 ? 'event' : 'events'}`;
// Late plans run on to 4 am, when his day ends.
const WAKE = 8, BED = 23;

// The note appears only when the title's time disagrees with the time set on the event.
const titleNote = e => { if (!e.t?.fromTitle || e.allDay) return null; const d = new Date(e.start); return d.getHours() === e.t.h && d.getMinutes() === e.t.m ? null : `title says ${fmtTime(e.t)}`; };
function prep(e) {
  const t = eventTime(e), type = eventType(e.title), from = t ? t.h + t.m / 60 : null, len = t?.len || (e.allDay ? 1 : (new Date(e.end) - new Date(e.start)) / 36e5);
  return { ...e, name: cleanTitle(e.title || 'Untitled'), t, type, color: TYPES[type][1], from, to: t ? Math.min(28, from + Math.max(.5, len || 1)) : null };
}
function index(events) {
  const m = new Map();
  for (const raw of events) { const e = prep(raw); eventDays(raw).forEach((d, i) => m.set(d, [...(m.get(d) || []), i && !raw.allDay ? { ...e, t: null, from: null, to: null } : e])); } // later days of a trip have no start time
  for (const list of m.values()) list.sort((a, b) => (a.from ?? -1) - (b.from ?? -1));
  return d => m.get(d) || [];
}
const timed = list => list.filter(e => e.t);
const hours = list => timed(list).reduce((a, e) => a + e.to - e.from, 0);
const nowHour = () => { const d = new Date(), h = d.getHours() + d.getMinutes() / 60; return h < 4 ? h + 24 : h; };
function useNow() { const [, set] = useState(0); useEffect(() => { const t = setInterval(() => set(n => n + 1), 60000); return () => clearInterval(t); }, []); return nowHour(); }

const Row = ({ e }) => html`<div class="row cal-row" style=${`--e:${e.color}`}><i></i><div><b>${e.name}</b><small>${[TYPES[e.type][0], e.location].filter(Boolean).join(', ')}</small>${titleNote(e) && html`<small class="cal-note">${titleNote(e)}</small>`}</div><span class="end">${fmtTime(e.t)}</span></div>`;

function Strip({ days, on, sel, today, onPick }) {
  const max = Math.max(4, ...days.map(d => on(d).length));
  return html`<div class="cal-strip wide">${days.map(d => { const ev = on(d); return html`<button key=${d} class=${d === today ? 'today' : ''} aria-pressed=${d === sel} aria-label=${`${fmt(d, { weekday: 'long', month: 'long', day: 'numeric' })}, ${count(ev.length)}`} onClick=${() => onPick(d)}><small>${fmt(d, { weekday: 'narrow' })}</small><b>${+d.slice(8)}</b><span>${ev.map(e => html`<i style=${`height:${22 / max}px;background:${e.color}`}></i>`)}</span></button>`; })}</div>`;
}
function Stats({ on, days, today, onPick }) {
  const now = useNow(), ev = on(today), from = Math.max(WAKE, Math.min(BED, now)), free = freeTime(timed(ev), from, BED), next = timed(ev).find(e => e.from > now);
  const busy = [...days].sort((a, b) => hours(on(b)) - hours(on(a)) || on(b).length - on(a).length)[0];
  return html`<${Card} title="Free today" icon="clock" half><div class="big">${num(free.free, 1)}<small> hr left</small></div><p class="quiet">${free.free ? `Longest gap ${hrs(free.longest)}, until 11 pm` : 'Nothing open before 11 pm'}</p><p class="quiet">${next ? `Next: ${next.name}, ${fmtTime(next.t)}` : 'No more timed events'}</p></${Card}>
    <${Card} title="Busiest day" icon="fire" c="orange" half>${on(busy).length ? html`<button class="cal-busy" onClick=${() => { buzz(); onPick(busy); }}><span class="big">${fmt(busy, { weekday: 'short' })}<small> ${short(busy)}</small></span><span class="quiet">${count(on(busy).length)}, ${hrs(hours(on(busy)))} timed</span></button>` : html`<p class="quiet">Nothing on this week.</p>`}</${Card}>`;
}
function Timeline({ day, on, today }) {
  const now = useNow(), ev = on(day), all = ev.filter(e => !e.t), blocks = lanes(timed(ev).map(e => ({ e, from: e.from, to: e.to })));
  const lo = Math.floor(Math.min(WAKE, ...blocks.map(b => b.from), ...(day === today ? [now] : []))), hi = Math.ceil(Math.max(BED, ...blocks.map(b => b.to), ...(day === today ? [now] : [])));
  const H = 34;
  return html`<${Card} title=${day === today ? 'Today' : fmt(day, { weekday: 'long', month: 'short', day: 'numeric' })} icon="calendar-blank" cls="wide cal-phone">
    ${all.length > 0 && html`<div class="cal-allday">${all.map(e => html`<div key=${e.id} style=${`--e:${e.color}`}>${e.name}</div>`)}</div>`}
    ${!ev.length && html`<p class="quiet">Nothing planned. The whole day is open.</p>`}
    <div class="cal-line" style=${`height:${(hi - lo) * H}px`}>
      ${Array.from({ length: hi - lo }, (_, i) => html`<small key=${i} style=${`top:${i * H}px`}>${fmtTime({ h: (lo + i) % 24, m: 0 })}</small>`)}
      <div style=${`--hour:${H}px`}>${blocks.map(b => html`<div key=${b.e.id} class="cal-block" style=${`--e:${b.e.color};top:${(b.from - lo) * H}px;height:${(b.to - b.from) * H - 2}px;left:${b.lane / b.lanes * 100}%;width:${100 / b.lanes}%`}><b>${b.e.name}</b><small>${[fmtTime(b.e.t), b.e.location].filter(Boolean).join(', ')}</small>${titleNote(b.e) && html`<small class="cal-note">${titleNote(b.e)}</small>`}</div>`)}
      ${day === today && html`<hr class="cal-now" style=${`top:${(now - lo) * H}px`} aria-label="Now"/>`}</div></div></${Card}>`;
}
function WeekGrid({ days, on, today }) {
  const now = useNow(), cols = days.map(d => { const ev = on(d); return { d, all: ev.filter(e => !e.t), blocks: lanes(timed(ev).map(e => ({ e, from: e.from, to: e.to }))) }; });
  const blocks = cols.flatMap(c => c.blocks), lo = Math.floor(Math.min(WAKE, ...blocks.map(b => b.from))), hi = Math.ceil(Math.max(BED, ...blocks.map(b => b.to))), H = 40;
  const list = Array.from({ length: hi - lo }, (_, i) => lo + i);
  return html`<${Card} cls="wide cal-week"><div class="cal-cols"><span></span>${cols.map(c => html`<h3 key=${c.d} class=${c.d === today ? 'today' : ''}>${fmt(c.d, { weekday: 'short' })} ${+c.d.slice(8)}</h3>`)}
    <small>All day</small>${cols.map(c => html`<div key=${'a' + c.d} class="cal-allday">${c.all.map(e => html`<div key=${e.id} title=${e.name} style=${`--e:${e.color}`}>${e.name}</div>`)}</div>`)}
    <div class="cal-hours">${list.map(h => html`<small style=${`height:${H}px`}>${fmtTime({ h: h % 24, m: 0 })}</small>`)}</div>
    ${cols.map(c => html`<div key=${'t' + c.d} class="cal-day" style=${`height:${list.length * H}px;--hour:${H}px`}>${c.blocks.map(b => html`<div key=${b.e.id} class="cal-block" title=${[b.e.name, fmtTime(b.e.t), b.e.location, titleNote(b.e)].filter(Boolean).join(', ')} style=${`--e:${b.e.color};top:${(b.from - lo) * H}px;height:${(b.to - b.from) * H - 2}px;left:${b.lane / b.lanes * 100}%;width:${100 / b.lanes}%`}><b>${b.e.name}</b><small>${fmtTime(b.e.t)}</small>${titleNote(b.e) && html`<small class="cal-note">${titleNote(b.e)}</small>`}</div>`)}
      ${c.d === today && now >= lo && now <= hi && html`<hr class="cal-now" style=${`top:${(now - lo) * H}px`} aria-label="Now"/>`}</div>`)}</div></${Card}>`;
}
function Hours({ days, on, today }) {
  const by = Object.keys(TYPES).map(k => ({ label: TYPES[k][0], color: TYPES[k][1], value: days.reduce((a, d) => a + hours(on(d).filter(e => e.type === k)), 0) })), total = by.reduce((a, p) => a + p.value, 0);
  const prev = days.reduce((a, d) => a + hours(on(addDays(d, -7))), 0);
  return html`<${Card} title="Hours by type" icon="chart-donut" half cls="cal-mid">${total ? html`<${Donut} parts=${by} size=${118} center=${num(total, 1)} sub="hours" format=${hrs} label="Timed hours this week by type"/><div class="legend">${by.filter(p => p.value).map(p => html`<span key=${p.label}><i style=${`background:${p.color}`}></i>${p.label}</span>`)}</div>` : html`<p class="quiet">No timed events this week.</p>`}</${Card}>
    <${Card} title="Week load" icon="chart-bar" half cls="cal-mid"><${Bars} label="Timed hours by day" height=${110} format=${hrs} bars=${days.map(d => ({ label: fmt(d, { weekday: 'narrow' }), full: short(d), value: hours(on(d)), hi: d === today }))}/><p class="quiet">${prev ? `${total >= prev ? 'Up' : 'Down'} ${hrs(Math.abs(total - prev))} on last week` : `${hrs(total)} timed this week`}</p></${Card}>`;
}
function Month({ on, sel, today, onPick }) {
  const first = month(sel), start = addDays(first, -weekday(first)), cells = [];
  for (let d = start; d < month(addDays(first, 32)) || cells.length % 7; d = addDays(d, 1)) cells.push(d);
  const max = Math.max(3, ...cells.map(d => on(d).length)), inMonth = cells.filter(d => month(d) === first);
  const move = n => { buzz(); onPick(month(addDays(first, n < 0 ? -1 : 32))); };
  return html`<${Card} title=${fmt(sel, { month: 'long', year: 'numeric' })} icon="calendar-blank" cls="wide"><div class="cal-bar"><button class="icon-btn" aria-label="Previous month" onClick=${() => move(-1)}><${Icon} n="caret-left"/></button><p class="quiet">${count(inMonth.reduce((a, d) => a + on(d).length, 0))}, ${inMonth.filter(d => !on(d).length).length} open days</p><button class="icon-btn" aria-label="Next month" onClick=${() => move(1)}><${Icon} n="caret-right"/></button></div>
    <div class="cal-month">${cells.slice(0, 7).map(d => html`<small key=${'h' + d} aria-hidden="true">${fmt(d, { weekday: 'narrow' })}</small>`)}${cells.map(d => { const ev = on(d); return html`<button key=${d} class=${(d === today ? 'today ' : '') + (month(d) !== first ? 'out' : '')} style=${`--l:${ev.length ? .18 + ev.length / max * .62 : 0}`} aria-pressed=${d === sel} aria-label=${`${fmt(d, { month: 'long', day: 'numeric' })}, ${count(ev.length)}`} onClick=${() => onPick(d)}><b>${+d.slice(8)}</b>${ev.slice(0, 2).map(e => html`<span>${e.name}</span>`)}</button>`; })}</div></${Card}>`;
}
function Agenda({ on, sel, today }) {
  const days = []; for (let i = 0; i < 30 && days.length < 8; i++) { const d = addDays(sel, i); if (on(d).length) days.push(d); }
  return html`<${Card} title="Agenda" icon="list-checks" cls="wide">${days.length ? days.map(d => html`<div key=${d}><h3 class="cal-h">${d === today ? 'Today' : fmt(d, { weekday: 'long', month: 'short', day: 'numeric' })}</h3>${on(d).map(e => html`<${Row} key=${e.id} e=${e}/>`)}</div>`) : html`<p class="quiet">Nothing in the 30 days from ${short(sel)}.</p>`}</${Card}>`;
}
const OpenGoogle = () => html`<a class="btn soft wide" href="https://calendar.google.com" target="_blank" rel="noopener" onClick=${buzz}><${Icon} n="arrow-square-out" size=${18}/>Open Google Calendar</a>`;

export default function Calendar() {
  useStore(); const today = dayKey(), f = feed('calendar'); const [picked, setSel] = useState(null), sel = picked ?? today; // unpicked follows today, also after a night in the background
  if (!f?.data) return html`<${Page} title="Calendar" back="more"><div class="wide"><${Empty} icon="calendar-blank" text=${f?.error ? 'Calendar could not be read. Check the address in Settings.' : 'Not connected yet. The calendar address can only be copied on a computer, at calendar.google.com.'} action="Open calendar settings" onAction=${() => go('settings/calendar')}/></div><${OpenGoogle}/></${Page}>`;
  const events = f.data.events || [], on = index(events), start = addDays(sel, -weekday(sel)), days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const pick = d => { buzz(); setSel(d === today ? null : d); };
  const next = countdowns(events, today, 4);
  return html`<${Page} title="Calendar" back="more" sub=${updated(f)}>
    <div class="wide cal-bar"><button class="icon-btn" aria-label="Previous week" onClick=${() => pick(addDays(sel, -7))}><${Icon} n="caret-left"/></button><h2>${short(start)} to ${short(days[6])}</h2><button class="icon-btn" aria-label="Next week" onClick=${() => pick(addDays(sel, 7))}><${Icon} n="caret-right"/></button><button class="chip" onClick=${() => pick(today)}>Today</button></div>
    <${Strip} days=${days} on=${on} sel=${sel} today=${today} onPick=${pick}/>
    <${Stats} on=${on} days=${days} today=${today} onPick=${pick}/>
    <${Timeline} day=${sel} on=${on} today=${today}/>
    <${WeekGrid} days=${days} on=${on} today=${today}/>
    <${Hours} days=${days} on=${on} today=${today}/>
    ${next.length > 0 && html`<div class="cal-count wide">${next.map(e => { const [name, color] = TYPES[eventType(e.name)]; return html`<button key=${e.id} class="press" style=${`--e:${color}`} onClick=${() => pick(e.day)}><span class="big">${e.left}<small> days</small></span><b>${e.name}</b><small>${short(e.day)}, ${name.toLowerCase()}</small></button>`; })}</div>`}
    <${Month} on=${on} sel=${sel} today=${today} onPick=${pick}/>
    <${Agenda} on=${on} sel=${sel} today=${today}/>
    <${OpenGoogle}/></${Page}>`;
}
