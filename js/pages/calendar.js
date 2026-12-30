import { html, useState, Icon, Card, Empty, Seg, Page, go, ago } from '../ui.js';
import { useStore, feed } from '../store.js';
import { dayKey, addDays, weekday, toDate, fmtTime, lastDays } from '../logic.js';
import { eventsOn } from './today.js';
import { countdowns, lanes } from '../school-logic.js';

export const updated = f => f?.fetched_at ? `Updated ${ago(f.fetched_at)}${f.error ? '. Last refresh failed' : ''}` : f?.error ? 'Last refresh failed' : null;
const fmt = (day, o) => toDate(day).toLocaleDateString('en-US', o);
const month = day => day.slice(0, 8) + '01';
const HOUR = 44;

// The note appears only when the title's time disagrees with the time set on the event.
const titleNote = e => { if (!e.t?.fromTitle || e.allDay) return null; const d = new Date(e.start); return !e.allDay && d.getHours() === e.t.h && d.getMinutes() === e.t.m ? null : `title says ${e.t.h % 12 || 12}${e.t.m ? ':' + String(e.t.m).padStart(2, '0') : ''}`; };
const Row = ({ e }) => html`<div class="row"><div><b>${e.name}</b>${e.location && html`<small>${e.location}</small>`}${titleNote(e) && html`<small class="cal-note">${titleNote(e)}</small>`}</div><span class="end">${fmtTime(e.t)}</span></div>`;

function Agenda({ sel, start, today, cls }) {
  const days = [sel]; for (let d = addDays(sel, 1); d < addDays(start, 7); d = addDays(d, 1)) if (eventsOn(d).length) days.push(d);
  return html`<div class=${'wide cal-agenda ' + cls}>${days.map(d => { const ev = eventsOn(d); return html`<${Card} key=${d} title=${d === today ? 'Today' : fmt(d, { weekday: 'long', month: 'short', day: 'numeric' })}>${ev.length ? ev.map(e => html`<${Row} key=${e.id} e=${e}/>`) : html`<p class="quiet">Nothing planned.</p>`}</${Card}>`; })}</div>`;
}
function Strip({ days, sel, today, onPick }) {
  return html`<div class="cal-strip cal-phone wide">${days.map(d => { const n = eventsOn(d).length; return html`<button key=${d} class=${d === today ? 'today' : ''} aria-pressed=${d === sel} aria-label=${`${fmt(d, { weekday: 'long', month: 'long', day: 'numeric' })}, ${n} events`} onClick=${() => onPick(d)}><small>${fmt(d, { weekday: 'narrow' })}</small><b>${+d.slice(8)}</b><i class=${n ? 'on' : ''}></i></button>`; })}</div>`;
}
function Month({ sel, today, onPick }) {
  const first = month(sel), start = addDays(first, -weekday(first)), cells = [];
  for (let d = start; d < month(addDays(first, 32)) || cells.length % 7; d = addDays(d, 1)) cells.push(d);
  return html`<${Card} cls="wide"><div class="cal-month">${cells.slice(0, 7).map(d => html`<small key=${'h' + d} aria-hidden="true">${fmt(d, { weekday: 'narrow' })}</small>`)}${cells.map(d => { const ev = eventsOn(d); return html`<button key=${d} class=${(d === today ? 'today ' : '') + (month(d) !== first ? 'out' : '')} aria-pressed=${d === sel} aria-label=${`${fmt(d, { month: 'long', day: 'numeric' })}, ${ev.length} events`} onClick=${() => onPick(d)}><b>${+d.slice(8)}</b><i class=${ev.length ? 'on' : ''}></i>${ev.slice(0, 2).map(e => html`<span>${e.name}</span>`)}</button>`; })}</div></${Card}>`;
}
function span(e) {
  const from = e.t.h + e.t.m / 60; const len = e.allDay ? 1 : (new Date(e.end) - new Date(e.start)) / 36e5;
  return { e, from, to: Math.min(24, from + Math.max(.6, len || 1)) };
}
function WeekGrid({ days, today }) {
  const cols = days.map(d => { const ev = eventsOn(d); return { d, all: ev.filter(e => !e.t), blocks: lanes(ev.filter(e => e.t).map(span)) }; });
  const blocks = cols.flatMap(c => c.blocks), lo = Math.floor(Math.min(8, ...blocks.map(b => b.from))), hi = Math.ceil(Math.max(21, ...blocks.map(b => b.to)));
  const hours = Array.from({ length: hi - lo }, (_, i) => lo + i);
  return html`<${Card} cls="wide cal-week"><div class="cal-cols"><span></span>${cols.map(c => html`<h3 key=${c.d} class=${c.d === today ? 'today' : ''}>${fmt(c.d, { weekday: 'short' })} ${+c.d.slice(8)}</h3>`)}
    <small>All day</small>${cols.map(c => html`<div key=${'a' + c.d} class="cal-allday">${c.all.map(e => html`<div key=${e.id} title=${e.name}>${e.name}</div>`)}</div>`)}
    <div class="cal-hours">${hours.map(h => html`<small style=${`height:${HOUR}px`}>${fmtTime({ h, m: 0 })}</small>`)}</div>
    ${cols.map(c => html`<div key=${'t' + c.d} class="cal-day" style=${`height:${hours.length * HOUR}px;--hour:${HOUR}px`}>${c.blocks.map(b => html`<div key=${b.e.id} class="cal-block" title=${[b.e.name, fmtTime(b.e.t), b.e.location, titleNote(b.e)].filter(Boolean).join(', ')} style=${`top:${(b.from - lo) * HOUR}px;height:${(b.to - b.from) * HOUR - 2}px;left:${b.lane / b.lanes * 100}%;width:${100 / b.lanes}%`}><b>${b.e.name}</b><small>${fmtTime(b.e.t)}</small>${titleNote(b.e) && html`<small class="cal-note">${titleNote(b.e)}</small>`}</div>`)}</div>`)}</div></${Card}>`;
}
const OpenGoogle = () => html`<a class="btn soft wide" href="https://calendar.google.com" target="_blank" rel="noopener"><${Icon} n="arrow-square-out" size=${18}/>Open Google Calendar</a>`;

export default function Calendar() {
  useStore(); const today = dayKey(), f = feed('calendar'); const [sel, setSel] = useState(today), [view, setView] = useState('week');
  if (!f?.data) return html`<${Page} title="Calendar" back="more"><div class="wide"><${Empty} icon="calendar-blank" text=${f?.error ? 'Calendar could not be read. Check the link in Settings.' : 'Not connected yet. Add your Google Calendar link in Settings.'} action="Open Settings" onAction=${() => go('settings')}/></div><${OpenGoogle}/></${Page}>`;
  const start = addDays(sel, -weekday(sel)), days = lastDays(addDays(start, 6), 7), isMonth = view === 'month';
  const move = n => setSel(!isMonth ? addDays(sel, n * 7) : month(addDays(month(sel), n < 0 ? -1 : 32)));
  const label = isMonth ? fmt(sel, { month: 'long', year: 'numeric' }) : `${fmt(start, { month: 'short', day: 'numeric' })} to ${fmt(days[6], { month: 'short', day: 'numeric' })}`;
  const next = countdowns(f.data.events || [], today);
  return html`<${Page} title="Calendar" back="more" sub=${updated(f)}>
    <div class="wide cal-bar"><button class="icon-btn" aria-label=${isMonth ? 'Previous month' : 'Previous week'} onClick=${() => move(-1)}><${Icon} n="caret-left"/></button><h2>${label}</h2><button class="icon-btn" aria-label=${isMonth ? 'Next month' : 'Next week'} onClick=${() => move(1)}><${Icon} n="caret-right"/></button><button class="chip" onClick=${() => setSel(today)}>Today</button><${Seg} label="View" options=${[['week', 'Week'], ['month', 'Month']]} value=${view} onChange=${setView}/></div>
    ${isMonth ? html`<${Month} sel=${sel} today=${today} onPick=${setSel}/>` : html`<${Strip} days=${days} sel=${sel} today=${today} onPick=${setSel}/><${WeekGrid} days=${days} today=${today}/>`}
    <${Agenda} sel=${sel} start=${start} today=${today} cls=${isMonth ? '' : 'cal-phone'}/>
    ${next.length > 0 && html`<${Card} title="Coming up" icon="flag" cls="wide"><div class="cal-count">${next.map(e => html`<div key=${e.id}><div class="big">${e.left}<small> days</small></div><b>${e.name}</b><small>${fmt(e.day, { month: 'short', day: 'numeric' })}</small></div>`)}</div></${Card}>`}
    <${OpenGoogle}/></${Page}>`;
}
