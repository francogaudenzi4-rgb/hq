import { html, useState, Icon, Card, Page, Sheet, Field, Bars, toast, buzz, burst, go, shortDate } from '../ui.js';
import { useStore, list, get, add, patch, remove } from '../store.js';
import { dayKey, addDays, daysBetween, lastDays } from '../logic.js';

const dueWord = (due, day) => { const n = daysBetween(day, due); return n < 0 ? `Overdue, ${shortDate(due)}` : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : shortDate(due); };
/** Open items split into today (with overdue), later and no date; finished ones grouped by the day they were done, newest first. */
export function groups(todos, day) {
  const open = todos.filter(t => !t.done), by = new Map();
  for (const t of todos.filter(t => t.done).sort((a, b) => (b.doneDay || '').localeCompare(a.doneDay || ''))) by.set(t.doneDay || '', [...(by.get(t.doneDay || '') || []), t]);
  const byDue = (a, b) => a.due.localeCompare(b.due);
  return { today: open.filter(t => t.due && t.due <= day).sort(byDue), later: open.filter(t => t.due > day).sort(byDue), none: open.filter(t => !t.due), done: [...by] };
}
/** The circle ticks it off, the words open it. */
export function TodoRow({ t, day, onOpen }) {
  const flip = e => { buzz(); if (!t.done) burst(e.currentTarget); const was = { done: !!t.done, doneDay: t.doneDay || null }; patch(t.id, t.done ? { done: false, doneDay: null } : { done: true, doneDay: day }); toast(t.done ? 'Open again' : 'Done', () => patch(t.id, was)); };
  return html`<div class=${'row todo' + (t.done ? ' was-done' : '')}><button class="todo-tick" aria-pressed=${!!t.done} aria-label=${t.done ? `Open ${t.title} again` : `Finish ${t.title}`} onClick=${flip}><${Icon} n=${t.done ? 'check-circle' : 'circle'} fill=${!!t.done} size=${22}/></button>
    <button class="todo-text" onClick=${() => { buzz(); onOpen(t); }}><b>${t.title}</b>${!t.done && t.due && html`<small class=${t.due < day ? 'down' : ''}>${dueWord(t.due, day)}</small>`}</button></div>`;
}
function EditSheet({ t, day, onClose }) {
  const [title, setTitle] = useState(t.title), [due, setDue] = useState(t.due || '');
  return html`<${Sheet} title="Edit to-do" onClose=${onClose}><form class="form" onSubmit=${e => { e.preventDefault(); if (!title.trim()) return; patch(t.id, { title: title.trim(), due: due || null }); buzz(); onClose(); }}>
    <${Field} label="What"><input required value=${title} onInput=${e => setTitle(e.target.value)}/></${Field}><${Field} label="When"><input type="date" value=${due} onInput=${e => setDue(e.target.value)}/></${Field}>
    <div class="chips">${[['Today', day], ['Tomorrow', addDays(day, 1)], ['No date', '']].map(([w, d]) => html`<button type="button" class="chip" aria-pressed=${due === d} onClick=${() => setDue(d)}>${w}</button>`)}</div><button class="btn">Save</button></form>
    ${t.done && html`<p class="quiet">${t.doneDay ? `Finished ${shortDate(t.doneDay)}` : 'Finished'}</p>`}
    <button class="btn bad" onClick=${() => { toast('To-do deleted', remove(t.id)); onClose(); }}>Delete</button></${Sheet}>`;
}

export default function Todo({ arg }) {
  useStore(); const day = dayKey(), [title, setTitle] = useState(''), [when, setWhen] = useState(''), [open, setOpen] = useState(arg || null), [days, setDays] = useState(14);
  const g = groups(list('todo'), day), t = open && get(open), week = lastDays(day, 7), doneOn = new Map(g.done.map(([d, x]) => [d, x.length]));
  const close = () => { setOpen(null); if (arg) go('todo'); };
  const Section = (name, rows, empty) => (rows.length > 0 || empty) && html`<${Card} title=${`${name}, ${rows.length}`} c="blue">${rows.length ? rows.map(x => html`<${TodoRow} key=${x.id} t=${x} day=${day} onOpen=${x => setOpen(x.id)}/>`) : html`<p class="quiet">${empty}</p>`}</${Card}>`;
  return html`<${Page} title="To do" back="today" sub=${`${g.today.length + g.later.length + g.none.length} open`}>
    <${Card} cls="wide" c="blue"><form class="wform" onSubmit=${e => { e.preventDefault(); if (!title.trim()) return; add('todo', { title: title.trim(), ...(when ? { due: when } : {}) }); buzz(); setTitle(''); }}><input placeholder="Add something" aria-label="New to-do" value=${title} onInput=${e => setTitle(e.target.value)}/><button class="chip" disabled=${!title.trim()}>Add</button></form>
      <div class="chips todo-when" role="group" aria-label="When">${[['No date', ''], ['Today', day], ['Tomorrow', addDays(day, 1)]].map(([w, d]) => html`<button class="chip" aria-pressed=${when === d} onClick=${() => { buzz(); setWhen(d); }}>${w}</button>`)}<input type="date" aria-label="Another day" value=${when} onInput=${e => setWhen(e.target.value)}/></div></${Card}>
    ${Section('Today', g.today, 'Nothing due today.')}${Section('Later', g.later)}${Section('No date', g.none)}
    <${Card} title="Finished per day" icon="chart-bar" c="gold"><${Bars} label="Finished per day" height=${80} rest=${`${week.reduce((a, d) => a + (doneOn.get(d) || 0), 0)} in 7 days`} bars=${week.map(d => ({ label: String(+d.slice(8)), full: shortDate(d), value: doneOn.get(d) || 0, hi: d === day }))}/></${Card}>
    <${Card} title="Finished" icon="check-circle" c="gold" cls="wide">${g.done.length ? g.done.slice(0, days).map(([d, rows]) => html`<div key=${d}><h3 class="todo-day">${!d ? 'Earlier' : d === day ? 'Today' : shortDate(d) + (d.slice(0, 4) === day.slice(0, 4) ? '' : `, ${d.slice(0, 4)}`)}</h3>${rows.map(x => html`<${TodoRow} key=${x.id} t=${x} day=${day} onOpen=${x => setOpen(x.id)}/>`)}</div>`) : html`<p class="quiet">Finished things stay here.</p>`}
      ${g.done.length > days && html`<button class="btn soft wide" onClick=${() => setDays(days + 30)}>Show older</button>`}</${Card}>
    ${t && html`<${EditSheet} key=${t.id} t=${t} day=${day} onClose=${close}/>`}</${Page}>`;
}
