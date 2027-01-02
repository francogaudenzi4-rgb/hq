import { trendRows } from '../trends.js';
import { QuoteLine } from '../parts.js';
import { html, useState, useEditing, Icon, Card, Page, Sheet, Field, Bars, toast, buzz, burst, go, dayDate } from '../ui.js';
import { useStore, list, get, add, patch, remove } from '../store.js';
import { dayKey, lastDays } from '../logic.js';

/** A to-do means "soon", with no date. `today` and `later` stay empty for the home page, which adds the three lists up. */
export function groups(todos) {
  const by = new Map();
  for (const t of todos.filter(t => t.done).sort((a, b) => (b.doneDay || '').localeCompare(a.doneDay || ''))) by.set(t.doneDay || '', [...(by.get(t.doneDay || '') || []), t]);
  return { today: [], later: [], none: todos.filter(t => !t.done), done: [...by] };
}
/** The circle ticks it off, the words open it. */
export function TodoRow({ t, day, onOpen }) {
  const editing=useEditing();
  const flip = e => { buzz(); if (!t.done) burst(e.currentTarget); const was = { done: !!t.done, doneDay: t.doneDay || null }; patch(t.id, t.done ? { done: false, doneDay: null } : { done: true, doneDay: day }); toast(t.done ? 'Open again' : 'Done', () => patch(t.id, was)); };
  return html`<div class=${'row todo' + (t.done ? ' was-done' : '')}><button class="todo-tick" aria-pressed=${!!t.done} aria-label=${t.done ? `Open ${t.title} again` : `Finish ${t.title}`} onClick=${flip}><${Icon} n=${t.done ? 'check-circle' : 'circle'} fill=${!!t.done} size=${22}/></button>
    <button class="todo-text" onClick=${() => { buzz(); onOpen(t); }}><b>${t.title}</b>${editing && html` <${Icon} n="pencil-simple" size=${16}/>`}</button></div>`;
}
function EditSheet({ t, onClose }) {
  const [title, setTitle] = useState(t.title);
  return html`<${Sheet} title="Edit to-do" onClose=${onClose}><form class="form" onSubmit=${e => { e.preventDefault(); if (!title.trim()) return; patch(t.id, { title: title.trim() }); buzz(); onClose(); }}>
    <${Field} label="What"><input required value=${title} onInput=${e => setTitle(e.target.value)}/></${Field}><button class="btn">Save</button></form>
    ${t.done && html`<p class="quiet">${t.doneDay ? `Finished ${dayDate(t.doneDay)}` : 'Finished'}</p>`}
    <button class="btn bad" onClick=${() => { toast('To-do deleted', remove(t.id)); onClose(); }}>Delete</button></${Sheet}>`;
}

export default function Todo({ arg }) {
  useStore(); const day = dayKey(), [title, setTitle] = useState(''), [open, setOpen] = useState(arg || null), [days, setDays] = useState(14);
  const g = groups(list('todo')), t = open && get(open), week = lastDays(day, 7), doneOn = new Map(g.done.map(([d, x]) => [d, x.length]));
  const close = () => { setOpen(null); if (arg) go('todo'); };
  const rows = x => x.map(x => html`<${TodoRow} key=${x.id} t=${x} day=${day} onOpen=${x => setOpen(x.id)}/>`);
  const ratings = trendRows("todo", ['priorities', 'realistic', 'control', 'quietTime', 'readyTomorrow', 'noise', 'taskFriction', 'distractions'], "Planning", "blue", 3);
  return html`<${Page} title="To do" editable back="today">
    <${Card} cls="wide" c="blue"><form class="wform" onSubmit=${e => { e.preventDefault(); if (!title.trim()) return; add('todo', { title: title.trim() }); buzz(); setTitle(''); }}><input placeholder="Add something" aria-label="New to-do" value=${title} onInput=${e => setTitle(e.target.value)}/><button class="chip" disabled=${!title.trim()}>Add</button></form></${Card}>
    <${Card} title=${`To do soon, ${g.none.length}`} c="blue" cls="wide">${g.none.length ? rows(g.none) : html`<p class="quiet">Nothing waiting</p>`}</${Card}>
    ${ratings[0]}<${Card} title="Finished, last 7 days" icon="chart-bar" c="gold"><${Bars} label="To-dos finished per day" height=${80} rest=${`${week.reduce((a, d) => a + (doneOn.get(d) || 0), 0)} finished`} bars=${week.map(d => ({ label: String(+d.slice(8)), full: dayDate(d), value: doneOn.get(d) || 0, hi: d === day }))}/></${Card}>
    ${ratings[1]}<${Card} title="Finished" icon="check-circle" c="gold" cls="wide">${g.done.length ? g.done.slice(0, days).map(([d, x]) => html`<div key=${d}><h3 class="todo-day">${!d ? 'Earlier' : (d === day ? 'Today, ' : '') + dayDate(d) + (d.slice(0, 4) === day.slice(0, 4) ? '' : `, ${d.slice(0, 4)}`)}</h3>${rows(x)}</div>`) : html`<p class="quiet">Nothing finished yet</p>`}
      ${g.done.length > days && html`<button class="btn soft wide" onClick=${() => setDays(days + 30)}>Show older</button>`}</${Card}>
    ${t && html`<${EditSheet} key=${t.id} t=${t} onClose=${close}/>`}${ratings[2]}<${QuoteLine} place="todo"/></${Page}>`;
}
