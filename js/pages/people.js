import { html, useState, Icon, Card, Empty, Field, Page, Sheet, LineChart, Spark, Radar, Rings, Count, go, toast, buzz, useEditing, shortDate, num } from '../ui.js';
import { useStore, list, get, add, patch, remove, feed } from '../store.js';
import { dayKey, lastDays, daysBetween, toDate } from '../logic.js';
import { startInfo, dayColor } from '../data.js';
import { PersonPhotos } from '../photos.js';
import { nextAnniversary, monthsAfter, together, initials, closeness, overall, workOn } from '../people-logic.js';

const fixed = v => v == null ? '--' : v.toFixed(1);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const gone = (id, text) => { const undo = remove(id); toast(text, undo); };
const first = p => p.name.split(/\s+/)[0];
/** Stats ignore the trial run before the start day. */
function facts() {
  const day = dayKey(), { start, before } = startInfo(day), counts = d => before || d.day >= start;
  return { day, counts, scores: list('relation').filter(counts) };
}
const Badge = ({ v }) => html`<span class="pp-score" style=${v == null ? '' : `background:${dayColor((v - 1) * 25)};color:#071018`} aria-label=${v == null ? 'No score yet' : `Closeness ${fixed(v)} of 5`}>${fixed(v)}</span>`;
const Trend = ({ t }) => t == null ? html`<small>Trend after 2 weeks</small>` : html`<small class=${t > .05 ? 'up' : t < -.05 ? 'down' : ''}>${Math.abs(t) <= .05 ? 'Same as' : `${t > 0 ? 'Up' : 'Down'} ${Math.abs(t).toFixed(1)} from`} 2 weeks ago</small>`;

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
  return lastDays(day, 30).map(d => ({ x: shortDate(d), y: mine.get(d) ?? null }));
};
const Closeness = ({ points }) => html`<${LineChart} label="Closeness, last 30 days" points=${points} format=${v => `${num(v, 1)} of 5`}/>`;

function PersonView({ p, onClose }) {
  const { day, scores } = facts(), c = closeness(scores, p.id, day);
  return html`<${Sheet} title=${p.name} onClose=${onClose}>
    <div class="pp-head"><${Badge} v=${c.now}/><${Trend} t=${c.trend}/></div><${Closeness} points=${scoreLine(scores, p, day)}/>
    ${p.notes && html`<p class="notes">${p.notes}</p>`}</${Sheet}>`;
}

function Countdown({ since, today, step, title }) {
  const a = nextAnniversary(since, today, step), span = daysBetween(a.count > 1 ? monthsAfter(since, (a.count - 1) * step) : since, a.day);
  return html`<${Card} title=${title} c="pink" half><${Rings} size=${104} rings=${[{ value: span - a.left, max: span, color: 'var(--pink)', label: title }]}><b>${a.left || 'Today'}</b>${a.left > 0 && html`<span>${a.left === 1 ? 'day' : 'days'}</span>`}</${Rings}><p class="quiet pp-mid">${plural(a.count, step === 1 ? 'month' : 'year')} on ${shortDate(a.day)}</p></${Card}>`;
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
    ${t ? html`<${Card} cls="wide pp-hero" c="pink"><div class="pp-days"><${Count} value=${t.days} format=${v => num(Math.round(v))}/></div><p>${t.days === 1 ? 'day' : 'days'} together. ${plural(t.years, 'year')}, ${plural(t.months, 'month')}.</p></${Card}><${Countdown} since=${p.since} today=${day} step=${1} title="Next monthly"/><${Countdown} since=${p.since} today=${day} step=${12} title="Next yearly"/>`
      : html`<${Card} cls="wide" c="pink"><${Field} label="Together since"><input type="date" max=${day} onChange=${e => e.target.value && patch(p.id, { since: e.target.value })}/></${Field}></${Card}>`}
    <${Card} title="Closeness" icon="chart-line" c="pink"><div class="pp-head"><${Badge} v=${close.now}/><${Trend} t=${close.trend}/></div><${Closeness} points=${scoreLine(scores, p, day)}/></${Card}>
    <${Crumbl}/>
    <${Ideas} p=${p} editing=${editing}/>
    <${PersonPhotos} person=${p.id}/>
    ${p.notes && html`<${Card} title="Notes" icon="notebook" c="pink"><p class="notes">${p.notes}</p></${Card}>`}
    ${editing && html`<button class="btn soft wide" onClick=${onEdit}><${Icon} n="pencil-simple" size=${18}/>Edit details</button>`}</${Page}>`;
}

function Outgoing() {
  const { day, counts } = facts(), byDay = new Map(list('checkin').filter(c => c.part === 'pm' && c.outgoing != null && counts(c)).map(c => [c.day, c.outgoing]));
  const points = lastDays(day, 30).map(d => ({ x: shortDate(d), y: byDay.get(d) ?? null })), newest = points.findLast(x => x.y != null);
  return html`<${Card} title="How outgoing you felt" icon="smiley" c="pink">${newest ? html`<div class="big">${num(newest.y, 1)}<small> of 5 on ${newest.x}</small></div><${LineChart} label="How outgoing you felt, last 30 days" points=${points} format=${v => `${num(v, 1)} of 5`}/>`
    : html`<p class="quiet">Your night check-in fills this in.</p>`}</${Card}>`;
}

function Mine({ people, editing, onOpen, onAdd }) {
  if (!people.length) return html`<div class="wide"><${Empty} icon="users" text="Add the people and groups you want to keep close." action="Add someone" onAction=${onAdd}/></div>`;
  const { day, scores } = facts(), ids = new Set(people.map(p => p.id)), mine = scores.filter(s => ids.has(s.person));
  const close = new Map(people.map(p => [p.id, closeness(mine, p.id, day)])), all = overall([...close.values()]);
  const days30 = lastDays(day, 30);
  // Each day is everyone's newest score as of then, so the line ends on the big number.
  const history = days30.map(d => ({ x: shortDate(d), y: overall(people.map(p => closeness(mine, p.id, d))).now }));
  const rows = [...people].sort((a, b) => a.name.localeCompare(b.name)), mapped = rows.filter(p => close.get(p.id).now != null);
  let axes = mapped.map(p => { const c = close.get(p.id); return { label: first(p).slice(0, 9), value: c.now / 5, was: c.was == null ? null : c.was / 5 }; });
  if (axes.some(a => a.was == null)) axes = axes.map(({ was, ...a }) => a); // a partial outline would draw missing people as zero
  // The radar draws one <g> per axis, in order.
  const tapMap = e => { const g = e.target.closest('g'); if (g) onOpen(mapped[[...g.parentNode.querySelectorAll('g')].indexOf(g)]); };
  const work = workOn({ people: rows, scores: mine, moments: list('moment'), today: day });
  return html`<${Card} title="Closeness" icon="heart" c="pink" cls="wide"><div class="big">${fixed(all.now)}<small> of 5</small></div><${Trend} t=${all.trend}/><${Closeness} points=${history}/></${Card}>
    <${Card} title="Closeness map" icon="users" c="pink">${axes.length >= 3 ? html`<div onClick=${tapMap}><${Radar} label="Closeness" size=${250} axes=${axes}/></div><p class="quiet">Further out is closer. Tap a name.</p>` : html`<p class="quiet">The map draws once 3 have a score from your check-ins. ${axes.length} so far.</p>`}</${Card}>
    <${Card} title="Work on" icon="target" c="pink">${work.length ? work.map(w => html`<button class="pp-work" key=${w.person.id} onClick=${() => onOpen(w.person)}><b>${w.person.name}: ${w.text.charAt(0).toLowerCase() + w.text.slice(1)}</b>${w.ideas.map(i => html`<small>${i}</small>`)}</button>`) : html`<p class="quiet">Nothing stands out today.</p>`}</${Card}>
    <${Card} title="Everyone" icon="users" c="pink">${rows.map(p => html`<div class="pp-row" key=${p.id}><button class="pp-who" onClick=${() => onOpen(p)}><span class="avatar" aria-hidden="true">${initials(p.name)}</span><div><b>${p.name}</b></div><div class="pp-spark"><${Spark} values=${days30.map(d => mine.find(s => s.person === p.id && s.day === d)?.score ?? null)} height=${26}/></div><${Badge} v=${close.get(p.id).now}/></button>${editing && html`<button class="icon-btn" aria-label=${`Edit ${p.name}`} onClick=${() => onOpen(p, true)}><${Icon} n="pencil-simple"/></button>`}</div>`)}</${Card}>
    <${Outgoing}/>`;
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
