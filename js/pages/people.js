import { html, useState, Icon, Card, Empty, Field, Page, Sheet, LineChart, Rings, Count, go, toast, buzz, useEditing, shortDate, dayDate, num } from '../ui.js';
import { useStore, list, get, add, patch, remove, feed } from '../store.js';
import { dayKey, lastDays, daysBetween, toDate } from '../logic.js';
import { startInfo, dayColor } from '../data.js';
import { Photo, PersonPhotos } from '../photos.js';
import { Trends } from '../trends.js';
import { nextAnniversary, monthsAfter, together, initials, closeness, workOn, timeTogether } from '../people-logic.js';

const fixed = v => v == null ? '--' : v.toFixed(1);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const gone = (id, text) => { const undo = remove(id); toast(text, undo); };
const first = p => p.name.split(/\s+/)[0];
/** Stats ignore the trial run before the start day. */
function facts() {
  const day = dayKey(), { start, before } = startInfo(day), counts = d => before || d.day >= start;
  return { day, counts, scores: list('relation').filter(counts) };
}
const Badge = ({ v }) => html`<span class="pp-score" style=${v == null ? '' : `background:${dayColor((v - 1) * 100 / 9)};color:#071018`} aria-label=${v == null ? 'No score yet' : `Relationship score ${fixed(v)} of 10`}>${fixed(v)}${v != null && html`<small> of 10</small>`}</span>`;
const Trend = ({ t }) => t == null ? html`<small>Change shows after 2 weeks of scores</small>` : html`<small class=${t > .05 ? 'up' : t < -.05 ? 'down' : ''}>${Math.abs(t) <= .05 ? 'Same as' : `${t > 0 ? 'Up' : 'Down'} ${Math.abs(t).toFixed(1)} from`} 2 weeks ago</small>`;

function PersonSheet({ p, onClose, onDelete }) {
  const [f, set] = useState({ name: '', birthday: '', notes: '', since: '', special: false, ...p });
  const on = k => e => set({ ...f, [k]: e.target.value });
  const save = e => {
    e.preventDefault(); if (!f.name.trim()) return;
    const { id, ideas, ...d } = f, data = { ...d, name: f.name.trim() };
    if (id) patch(id, data); else add('person', data);
    buzz(); toast('Saved'); onClose();
  };
  return html`<${Sheet} title=${p.id ? 'Edit' : 'Add someone'} onClose=${onClose}><form class="form" onSubmit=${save}>
    <${Field} label="Name" hint="A person, or a group like Family"><input required value=${f.name} onInput=${on('name')}/></${Field}>
    <${Field} label="Birthday (optional)"><input type="date" value=${f.birthday} onInput=${on('birthday')}/></${Field}>
    <${Field} label="Notes"><textarea value=${f.notes} onInput=${on('notes')}></textarea></${Field}>
    <label class="check"><input type="checkbox" checked=${f.special} onChange=${e => set({ ...f, special: e.target.checked })}/>Give them their own page</label>
    ${f.special && html`<${Field} label="Together since"><input type="date" max=${dayKey()} value=${f.since} onInput=${on('since')}/></${Field}>`}
    <button class="btn">Save</button>
    ${p.id && html`<button type="button" class="btn bad" onClick=${() => { onClose(); gone(p.id, `${p.name} removed`); onDelete?.(); }}><${Icon} n="trash" size=${18}/>Delete</button>`}</form></${Sheet}>`;
}

const scoreLine = (scores, p, day) => {
  const mine = new Map(scores.filter(s => s.person === p.id).map(s => [s.day, s.score]));
  return lastDays(day, 30).map(d => ({ x: dayDate(d), y: mine.get(d) ?? null }));
};
const Closeness = ({ points }) => html`<p class="quiet">Last 30 days</p><${LineChart} label="Relationship score, last 30 days" points=${points} format=${v => `${num(v, 1)} of 10`}/>`;

function PersonView({ p, onClose }) {
  const { day, scores } = facts(), c = closeness(scores, p.id, day);
  return html`<${Sheet} title=${p.name} onClose=${onClose}>
    <div class="pp-head"><${Badge} v=${c.now}/><${Trend} t=${c.trend}/></div><${Together} id=${p.id}/><p class="quiet">${ABOUT}</p><${Closeness} points=${scoreLine(scores, p, day)}/>
    ${p.notes && html`<p class="notes">${p.notes}</p>`}</${Sheet}>`;
}

function Countdown({ since, today, step, title }) {
  const a = nextAnniversary(since, today, step), span = daysBetween(a.count > 1 ? monthsAfter(since, (a.count - 1) * step) : since, a.day);
  return html`<${Card} title=${title} c="pink" half><${Rings} size=${104} rings=${[{ value: span - a.left, max: span, color: 'var(--pink)', label: title }]}><b>${a.left || 'Today'}</b>${a.left > 0 && html`<span>${a.left === 1 ? 'day' : 'days'}</span>`}</${Rings}><p class="quiet pp-mid">${plural(a.count, step === 1 ? 'month' : 'year')} on ${dayDate(a.day)}</p></${Card}>`;
}
function Ideas({ p, editing }) {
  const [t, set] = useState(''), ideas = p.ideas || [], save = next => patch(p.id, { ideas: next }, 'person');
  return html`<${Card} title="Date and gift ideas" icon="gift" c="pink">
    ${ideas.map((x, i) => html`<div class="row" key=${i + x.t}><button class="grow" aria-pressed=${!!x.done} onClick=${() => { buzz(); save(ideas.map((y, j) => j === i ? { ...y, done: !y.done } : y)); }}><${Icon} n=${x.done ? 'check-circle' : 'circle'} fill=${x.done} size=${22}/><div class=${x.done ? 'pp-done' : ''}>${x.t}</div></button>${editing && html`<button class="icon-btn" aria-label=${`Delete ${x.t}`} onClick=${() => { buzz(); const old = ideas; save(ideas.filter((_, j) => j !== i)); toast('Idea deleted', () => save(old)); }}><${Icon} n="trash" size=${18}/></button>`}</div>`)}
    <form class="pp-add" onSubmit=${e => { e.preventDefault(); if (!t.trim()) return; buzz(); save([...ideas, { t: t.trim(), done: false }]); set(''); }}><input aria-label="New idea" placeholder="Something they want, a place to go" value=${t} onInput=${e => set(e.target.value)}/><button class="icon-btn" aria-label="Add idea"><${Icon} n="plus"/></button></form></${Card}>`;
}
function Crumbl() {
  const c = feed('crumbl')?.data;
  if (!c?.cookies?.length) return null;
  return html`<${Card} title="Crumbl lineup" icon="bowl-food" c="pink">${c.cookies.map(k => html`<div class="row" key=${k.name}>${k.image && html`<img class="pp-cookie" src=${k.image} alt="" loading="lazy"/>`}<div><b>${k.name}</b>${k.note && html`<small>${k.note}</small>`}</div></div>`)}
    <p class="quiet pp-gap">Week of ${shortDate(c.week)}${c.url && html`. <a href=${c.url} target="_blank" rel="noopener">See it on Crumbl</a>`}</p></${Card}>`;
}
function Special({ p, onEdit }) {
  const editing = useEditing(), { day, scores } = facts(), t = p.since ? together(p.since, day) : null, close = closeness(scores, p.id, day);
  return html`<${Page} title=${p.name} back="people" editable sub=${p.since ? `Since ${toDate(p.since).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}` : null}>
    ${t ? html`<${Card} cls="wide pp-hero" c="pink"><div class="pp-days"><${Count} value=${t.days} format=${v => num(Math.round(v))}/></div><p>${t.days === 1 ? 'day' : 'days'} together. ${plural(t.years, 'year')}, ${plural(t.months, 'month')}.</p></${Card}><${Countdown} since=${p.since} today=${day} step=${1} title="Monthly anniversary"/><${Countdown} since=${p.since} today=${day} step=${12} title="Yearly anniversary"/>`
      : html`<${Card} cls="wide" c="pink"><${Field} label="Together since"><input type="date" max=${day} onChange=${e => e.target.value && patch(p.id, { since: e.target.value })}/></${Field}></${Card}>`}
    <${Card} title="Relationship score" icon="chart-line" c="pink"><div class="pp-head"><${Badge} v=${close.now}/><${Trend} t=${close.trend}/></div><${Together} id=${p.id}/><p class="quiet">${ABOUT}</p><${Closeness} points=${scoreLine(scores, p, day)}/></${Card}>
    <${Crumbl}/>
    <${Ideas} p=${p} editing=${editing}/>
    <${PersonPhotos} person=${p.id}/>
    ${p.notes && html`<${Card} title="Notes" icon="notebook" c="pink"><p class="notes">${p.notes}</p></${Card}>`}
    ${editing && html`<button class="btn soft wide" onClick=${onEdit}><${Icon} n="pencil-simple" size=${18}/>Edit details</button>`}</${Page}>`;
}

const ABOUT = 'Score: how close you said you felt in your newest nightly check-in about them, 1 to 10.';
const lastRated = (scores, id, day) => scores.filter(s => s.person === id && s.score >= 1 && s.day <= day).map(s => s.day).sort().at(-1);
const rated = d => d ? `Last rated ${dayDate(d)}` : 'Not rated yet';
/** Nothing until a night check-in has named them. */
function Together({ id }) {
  const { day, counts } = facts(), t = timeTogether(list('checkin').filter(counts), id, day);
  return t.last && html`<small class="pp-time">Time together: ${plural(t.days, 'day')} in the last 30, last ${dayDate(t.last)}</small>`;
}
/** Newest photo of them, shown whole, or their initials. */
function Face({ p }) {
  const photo = list('photo').filter(x => x.person === p.id).sort((a, b) => a.day < b.day ? -1 : 1).at(-1);
  return photo ? html`<${Photo} photo=${photo} cls="pp-face"/>` : html`<span class="avatar pp-initials" aria-hidden="true">${initials(p.name)}</span>`;
}

function Mine({ people, editing, onOpen, onAdd }) {
  if (!people.length) return html`<div class="wide"><${Empty} icon="users" text="Add the people and groups you want to keep close." action="Add someone" onAction=${onAdd}/></div>`;
  const { day, scores } = facts(), ids = new Set(people.map(p => p.id)), mine = scores.filter(s => ids.has(s.person));
  const rows = [...people].sort((a, b) => a.name.localeCompare(b.name)), others = rows.filter(p => !p.special);
  const work = workOn({ people: rows, scores: mine, moments: list('moment'), today: day });
  const info = p => { const c = closeness(mine, p.id, day), last = lastRated(mine, p.id, day); return { c, last }; };
  return html`${rows.filter(p => p.special).map(p => { const { c, last } = info(p); return html`<${Card} key=${p.id} cls="wide pp-partner" c="pink" to=${'people/' + p.id}>
      <${Face} p=${p}/><h2>${p.name}</h2><div class="pp-head"><${Badge} v=${c.now}/>${c.now != null && html`<${Trend} t=${c.trend}/>`}</div><p class="quiet">${rated(last)}</p><${Together} id=${p.id}/></${Card}>`; })}
    <p class="quiet wide">${ABOUT}</p>
    ${others.length > 0 && html`<${Card} title="Your people" icon="users" c="pink" cls="wide">${others.map(p => { const { c, last } = info(p); return html`<div class="pp-row" key=${p.id}><button class="pp-who" onClick=${() => onOpen(p)}><${Face} p=${p}/><div><b>${p.name}</b><small>${rated(last)}</small><${Together} id=${p.id}/>${c.now != null && html`<${Trend} t=${c.trend}/>`}</div><${Badge} v=${c.now}/></button>${editing && html`<button class="icon-btn" aria-label=${`Edit ${p.name}`} onClick=${() => onOpen(p, true)}><${Icon} n="pencil-simple"/></button>`}</div>`; })}</${Card}>`}
    ${work.length > 0 && html`<${Card} title="Who could use some time" icon="target" c="pink">${work.map(w => html`<button class="pp-work" key=${w.person.id} onClick=${() => onOpen(w.person)}><b>${w.person.name}: ${w.text.charAt(0).toLowerCase() + w.text.slice(1)}</b>${w.ideas.map(i => html`<small>${i}</small>`)}</button>`)}</${Card}>`}
    <${Trends} title="Your social side" c="pink" keys=${['social', 'outgoing']}/>`;
}

export default function People({ arg }) {
  useStore(); const editing = useEditing();
  const [edit, setEdit] = useState(null), [view, setView] = useState(null), [linked, setLinked] = useState(arg);
  const people = list('person'), target = arg ? get(arg) : null;
  // A link to an ordinary person (from search) opens their detail.
  const viewing = people.find(p => p.id === (view || (!target?.special && linked)));
  const sheet = edit && html`<${PersonSheet} key=${edit.id || 'new'} p=${edit} onClose=${() => setEdit(null)} onDelete=${target?.special ? () => go('people') : null}/>`;
  if (target?.special) return html`<${Special} p=${target} onEdit=${() => setEdit(target)}/>${sheet}`;
  const open = (p, forEdit) => { buzz(); if (forEdit) setEdit(p); else if (p.special) go('people/' + p.id); else setView(p.id); };
  return html`<${Page} title="People" back="more" editable action="Add someone" onAction=${() => setEdit({})}>
    <${Mine} people=${people} editing=${editing} onOpen=${open} onAdd=${() => setEdit({})}/>
  </${Page}>
  ${viewing && html`<${PersonView} p=${viewing} onClose=${() => { setView(null); setLinked(null); }}/>`}${sheet}`;
}
