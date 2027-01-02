import { QuoteLine } from '../parts.js';
import { html, useState, useEditing, Field, Icon, Card, Page, Bars, Facts, toast, buzz, burst, dayDate, shortDate } from '../ui.js';
import { useStore, list, put, remove, settings, saveSettings } from '../store.js';
import { dayKey, addDays, daysBetween, toDate } from '../logic.js';
import { startInfo } from '../data.js';
import { laundryFromPurchases } from '../life.js';
import { washDays, gaps, nextWash, byWeekday, monthCells, shiftMonth } from '../laundry-logic.js';

export const washes = today => washDays(list('laundry'), laundryFromPurchases(), today);
/** Adds or takes away his wash on a day, with undo. A purchase cannot be taken away here. */
export function toggleWash(day, el) {
  buzz(); const mine = list('laundry').filter(l => l.day === day), bought = laundryFromPurchases().includes(day);
  if (mine.length) { const undo = mine.map(l => remove(l.id)); return toast(bought ? 'Still marked from a purchase' : 'Wash removed', () => undo.forEach(u => u())); }
  if (bought) return toast('From a purchase');
  const id = `laundry:${day}`; put('laundry', id, { day }); if (el) burst(el, 'var(--cyan)'); toast('Wash added', () => remove(id));
}
export const WashButton = ({ day, done }) => html`<button class="chip wash-done" aria-pressed=${done} onClick=${e => toggleWash(day, e.currentTarget)}><${Icon} n=${done ? 'check-circle' : 'circle'} fill=${done} size=${16}/>${done ? 'Done today' : 'Did it today'}</button>`;

const WEEK = [['Mo', 'Monday', 1], ['Tu', 'Tuesday', 2], ['We', 'Wednesday', 3], ['Th', 'Thursday', 4], ['Fr', 'Friday', 5], ['Sa', 'Saturday', 6], ['Su', 'Sunday', 0]];
const days_ = n => `${n} ${n === 1 ? 'day' : 'days'}`;
function Calendar({ days, today }) {
  const [month, set] = useState(today.slice(0, 7)), st = startInfo(today), min = st.before ? '' : st.start, { blanks, days: cells } = monthCells(month), washed = new Set(days), name = toDate(month + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const step = n => { buzz(); set(shiftMonth(month, n)); };
  return html`<${Card} cls="wide" c="cyan" title="Wash days" icon="calendar-blank"><div class="wash-month"><button class="icon-btn" aria-label="Earlier month" disabled=${month <= min.slice(0, 7)} onClick=${() => step(-1)}><${Icon} n="caret-left"/></button><b>${name}</b><button class="icon-btn" aria-label="Later month" disabled=${month >= today.slice(0, 7)} onClick=${() => step(1)}><${Icon} n="caret-right"/></button></div>
    <div class="wash-cal">${WEEK.map(([s]) => html`<small aria-hidden="true">${s}</small>`)}${Array.from({ length: blanks }, () => html`<i></i>`)}${cells.map(d => html`<button key=${d} class=${d === today ? 'now' : ''} aria-label=${`${dayDate(d)}${washed.has(d) ? ', washed' : ''}`} aria-pressed=${washed.has(d)} disabled=${d > today || d < min} onClick=${e => toggleWash(d, e.currentTarget)}>${+d.slice(8)}</button>`)}</div></${Card}>`;
}

export default function Laundry() {
  useStore(); const today = dayKey(), days = washes(today), last = days.at(-1), n = last ? daysBetween(last, today) : null, gap=settings().washGap, next = gap && last ? {usual:gap, day:addDays(last,gap), left:gap-n} : nextWash(days, today), per = byWeekday(days), between = gaps(days).slice(-10);
  return html`<${Page} title="Laundry" editable back="more">
    ${useEditing() && html`<${Card} title="Wash reminder" cls="wide" icon="clock"><${Field} label="Days between washes" hint="Leave blank for your usual gap"><input type="number" min="1" max="365" placeholder="Automatic" value=${gap??''} onChange=${e=>{const el=e.target; if(el.checkValidity()) saveSettings({washGap:+el.value||null}); else el.reportValidity();}}/></${Field}></${Card}>`}
    <${Card} half c="cyan" title="Last wash" icon="washing-machine"><div class="big">${n ?? '--'}<small> ${n === 1 ? 'day ago' : 'days ago'}</small></div><${WashButton} day=${today} done=${n === 0}/></${Card}>
    <${Card} half c="cyan" title="Next wash" icon="clock"><div class="big">${!next ? '--' : next.left > 0 ? shortDate(next.day) : 'Due'}</div>${next ? html`<${Facts} items=${[[days_(next.usual), gap?'chosen gap':'usual gap']]}/>` : html`<p class="quiet">Waiting for wash history</p>`}</${Card}>
    <${Calendar} days=${days} today=${today}/>
    ${days.length > 0 && html`<${Card} cls="wide" c="cyan" title="Which weekdays" icon="chart-bar"><${Bars} rest="" label="Washes by weekday" format=${v => `${v} ${v === 1 ? 'wash' : 'washes'}`} bars=${WEEK.map(([s, full, i]) => ({ label: s, full, value: per[i] }))}/></${Card}>`}
    ${between.length > 0 && html`<${Card} cls="wide" c="cyan" title="Days between washes" icon="chart-bar"><${Bars} label="Days between washes" format=${days_} bars=${between.map(g => ({ label: String(+g.day.slice(8)), full: dayDate(g.day), value: g.n }))}/></${Card}>`}
  <${QuoteLine} place="laundry"/></${Page}>`;
}
