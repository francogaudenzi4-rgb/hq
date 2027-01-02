import { QuoteLine } from '../parts.js';
import { html, useState, Icon, Card, Empty, Field, Page, Sheet, LineChart, Spark, Rings, Meter, Count, Facts, Synced, go, toast, buzz, useEditing, shortDate, dayDate, num } from '../ui.js';
import { useStore, list, get, add, patch, remove, feed, syncedAt } from '../store.js';
import { dayKey, lastDays, daysBetween, toDate } from '../logic.js';
import { startInfo, dayColor } from '../data.js';
import { Photo, PersonPhotos } from '../photos.js';
import { trendRows } from '../trends.js';
import { nextAnniversary, monthsAfter, together, initials, closeness, workOn, timeTogether } from '../people-logic.js';

const fixed = v => v == null ? '--' : v.toFixed(1);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const gone = (id, text) => { const undo = remove(id); toast(text, undo); };
const first = p => p.name.split(/\s+/)[0].slice(0, 9);
/** Stats ignore the trial run before the start day. */
function facts() {
  const day = dayKey(), { start, before } = startInfo(day), counts = d => before || d.day >= start;
  return { day, counts, scores: list('relation').filter(counts) };
}
const Badge = ({ v }) => html`<span class="pp-score" style=${v == null ? '' : `background:${dayColor(v * 10)};color:#071018`} aria-label=${v == null ? 'No score yet' : `Relationship score ${fixed(v)}/10`}>${fixed(v)}${v != null && html`<small><i class="slash">/</i>10</small>`}</span>`;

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
    <${Field} label="Name" hint="Person or group"><input required value=${f.name} onInput=${on('name')}/></${Field}>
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
const Closeness = ({ points }) => html`<${LineChart} label="Relationship score, last 30 days" points=${points} format=${v => `${num(v, 1)}/10`}/>`;
const Tiny = ({ scores, p, day }) => html`<div class="pp-trend"><${Spark} dates=${lastDays(day, 30)} format=${v => num(v, 1) + '/10'} values=${scoreLine(scores, p, day).map(x => x.y)} height=${26}/></div>`;
/** Change, last rated and time together: only for someone he opened or tapped. */
function Since({ scores, p, day }) {
  const c = closeness(scores, p.id, day), last = lastRated(scores, p.id, day), { counts } = facts(), t = timeTogether(list('checkin').filter(counts), p.id, day);
  const change = c.trend == null ? null : `${c.trend > .05 ? '+' : c.trend < -.05 ? '-' : ''}${Math.abs(c.trend).toFixed(1)}`;
  return html`<${Facts} items=${[[change, 'in 2 weeks'], [last ? dayDate(last) : null, 'last rated'], [t.last ? `${t.days}/30` : null, 'days together'], [t.last ? dayDate(t.last) : null, 'last together']]}/>`;
}

function PersonView({ p, onClose }) {
  const { day, scores } = facts(), c = closeness(scores, p.id, day);
  return html`<${Sheet} title=${p.name} onClose=${onClose}>
    <div class="pp-head"><${Badge} v=${c.now}/><${Since} scores=${scores} p=${p} day=${day}/></div><${Closeness} points=${scoreLine(scores, p, day)}/>
    ${p.notes && html`<p class="notes">${p.notes}</p>`}</${Sheet}>`;
}

function Countdown({ since, today, step, title }) {
  const a = nextAnniversary(since, today, step), span = daysBetween(a.count > 1 ? monthsAfter(since, (a.count - 1) * step) : since, a.day);
  return html`<${Card} title=${title} c="pink" half><${Rings} size=${104} rings=${[{ value: span - a.left, max: span, color: 'var(--pink)', label: title }]}><b>${a.left || 'Today'}</b>${a.left > 0 && html`<span>${a.left === 1 ? 'day' : 'days'}</span>`}</${Rings}><p class="quiet pp-mid">${plural(a.count, step === 1 ? 'month' : 'year')}, ${dayDate(a.day)}</p></${Card}>`;
}
function Ideas({ p, editing }) {
  const [t, set] = useState(''), ideas = p.ideas || [], save = next => patch(p.id, { ideas: next }, 'person');
  return html`<${Card} title="Date and gift ideas" icon="gift" c="pink">
    ${ideas.map((x, i) => html`<div class="row" key=${i + x.t}><button class="grow" aria-pressed=${!!x.done} onClick=${() => { buzz(); save(ideas.map((y, j) => j === i ? { ...y, done: !y.done } : y)); }}><${Icon} n=${x.done ? 'check-circle' : 'circle'} fill=${x.done} size=${22}/><div class=${x.done ? 'pp-done' : ''}>${x.t}</div></button>${editing && html`<button class="icon-btn" aria-label=${`Delete ${x.t}`} onClick=${() => { buzz(); const old = ideas; save(ideas.filter((_, j) => j !== i)); toast('Idea deleted', () => save(old)); }}><${Icon} n="trash" size=${18}/></button>`}</div>`)}
    <form class="pp-add" onSubmit=${e => { e.preventDefault(); if (!t.trim()) return; buzz(); save([...ideas, { t: t.trim(), done: false }]); set(''); }}><input aria-label="New idea" placeholder="Gift or place" value=${t} onInput=${e => set(e.target.value)}/><button class="icon-btn" aria-label="Add idea"><${Icon} n="plus"/></button></form></${Card}>`;
}
function Crumbl() {
  const c = feed('crumbl')?.data;
  if (!c?.cookies?.length) return null;
  return html`<${Card} title="Crumbl lineup" icon="bowl-food" c="pink">${c.cookies.map(k => html`<div class="row" key=${k.name}>${k.image && html`<img class="pp-cookie" src=${k.image} alt="" loading="lazy"/>`}<div><b>${k.name}</b>${k.note && html`<small>${k.note}</small>`}</div></div>`)}
    <p class="quiet pp-gap">Week of ${shortDate(c.week)}${c.url && html` · <a href=${c.url} target="_blank" rel="noopener">Crumbl</a>`}</p><${Synced} at=${syncedAt('crumbl')}/></${Card}>`;
}
function Special({ p, onEdit }) {
  const editing = useEditing(), { day, scores } = facts(), t = p.since ? together(p.since, day) : null, close = closeness(scores, p.id, day);
  return html`<${Page} title=${p.name} back="people" editable sub=${p.since ? `Since ${toDate(p.since).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}` : null}>
    ${t ? html`<${Card} cls="wide pp-hero" c="pink"><div class="pp-days"><${Count} value=${t.days} format=${v => num(Math.round(v))}/></div><p>${t.days === 1 ? 'day' : 'days'} together</p><${Facts} items=${[[t.years || null, t.years === 1 ? 'year' : 'years'], [t.months || null, t.months === 1 ? 'month' : 'months']]}/></${Card}><${Countdown} since=${p.since} today=${day} step=${1} title="Monthly anniversary"/><${Countdown} since=${p.since} today=${day} step=${12} title="Yearly anniversary"/>`
      : html`<${Card} cls="wide" c="pink"><${Field} label="Together since"><input type="date" max=${day} onChange=${e => e.target.value && patch(p.id, { since: e.target.value })}/></${Field}></${Card}>`}
    <${Card} title="Relationship score" icon="chart-line" c="pink" info=${ABOUT}><div class="pp-head"><${Badge} v=${close.now}/><${Since} scores=${scores} p=${p} day=${day}/></div><${Closeness} points=${scoreLine(scores, p, day)}/></${Card}>
    <${Crumbl}/>
    <${Ideas} p=${p} editing=${editing}/>
    <${PersonPhotos} person=${p.id}/>
    ${p.notes && html`<${Card} title="Notes" icon="notebook" c="pink"><p class="notes">${p.notes}</p></${Card}>`}
    ${editing && html`<button class="btn soft wide" onClick=${onEdit}><${Icon} n="pencil-simple" size=${18}/>Edit details</button>`}</${Page}>`;
}

const ABOUT = 'How close you felt, 0 to 10, from your latest check-in about them.';
const lastRated = (scores, id, day) => scores.filter(s => s.person === id && Number.isFinite(s.score) && s.score >= 0 && s.day <= day).map(s => s.day).sort().at(-1);
/** Newest photo of them, shown whole, or their initials. */
function Face({ p }) {
  const photo = list('photo').filter(x => x.person === p.id).sort((a, b) => a.day < b.day ? -1 : 1).at(-1);
  return photo ? html`<${Photo} photo=${photo} cls="pp-face"/>` : html`<span class="avatar pp-initials" aria-hidden="true">${initials(p.name)}</span>`;
}

/** One corner per person, further out is closer. Tap a corner to pick them. */
function Web({ rows, picked, onPick }) {
  const n = rows.length, at = (i, r) => { const a = i / n * 2 * Math.PI - Math.PI / 2; return [170 + Math.cos(a) * r, 140 + Math.sin(a) * r]; };
  const ring = f => rows.map((_, i) => at(i, f * 100).join()).join(' '), shape = k => rows.map((x, i) => at(i, x.c[k] * 10).join()).join(' ');
  return html`<svg class="pp-web" viewBox="0 0 340 280" role="group" aria-label="Relationship score of each person">
    ${[1, .75, .5, .25].map(f => html`<polygon points=${ring(f)} fill=${f === 1 ? '#ffffff08' : 'none'} stroke="#ffffff1f"/>`)}
    ${rows.map((x, i) => { const [a, b] = at(i, 100); return html`<line x1="170" y1="140" x2=${a} y2=${b} stroke=${picked === x.p.id ? 'var(--c)' : '#ffffff17'}/>`; })}
    ${rows.every(x => x.c.was != null) && html`<polygon points=${shape('was')} fill="none" stroke="var(--ink-3)" stroke-dasharray="3 3"/>`}
    <polygon points=${shape('now')} fill="var(--c)" fill-opacity=".3" stroke="var(--c)" stroke-width="2.5" stroke-linejoin="round"/>
    ${rows.map((x, i) => { const on = picked === x.p.id, [a, b] = at(i, x.c.now * 10), [tx, ty] = at(i, 122), pick = () => { buzz(); onPick(x.p.id); };
      return html`<g key=${x.p.id} role="button" tabindex="0" aria-pressed=${on} aria-label=${`${x.p.name}, ${fixed(x.c.now)}/10`} onClick=${pick} onKeyDown=${e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), pick())}>
        <circle cx=${a} cy=${b} r="22" fill="transparent"/><circle cx=${tx} cy=${ty} r="24" fill="transparent"/><circle cx=${a} cy=${b} r=${on ? 7 : 4} fill=${on ? 'var(--c)' : '#fff'} stroke="#fff" stroke-width=${on ? 2.5 : 0}/>
        <text x=${tx} y=${ty + 4} text-anchor="middle" class=${on ? 'on' : ''}>${first(x.p)}</text></g>`; })}</svg>`;
}
/** The hero: a web for 3 or more scored people, rings for 1 or 2. */
function Scores({ rows, scores, day, onOpen }) {
  const [picked, pick] = useState(null);
  // shortcut: the web holds 10 corners, the rest stay in the list below.
  const rated = rows.map(p => ({ p, c: closeness(scores, p.id, day) })).filter(x => x.c.now != null).sort((a, b) => !!b.p.special - !!a.p.special).slice(0, 10);
  const cur = rated.find(x => x.p.id === picked) || rated[0];
  return html`<${Card} title="Relationship scores" icon="heart" c="pink" cls="wide" info=${ABOUT}>
    ${!cur ? html`<p class="quiet">No ratings yet</p>` : rated.length < 3
      ? html`<div class="pp-few">${rated.map(x => html`<button key=${x.p.id} onClick=${() => onOpen(x.p)}><${Rings} size=${124} rings=${[{ value: x.c.now, max: 10, color: 'var(--pink)', label: x.p.name }]}><b>${fixed(x.c.now)}/10</b></${Rings}><b>${x.p.name}</b><${Tiny} scores=${scores} p=${x.p} day=${day}/></button>`)}</div>`
      : html`<${Web} rows=${rated} picked=${cur.p.id} onPick=${pick}/>
        <button class="pp-who pp-pick" aria-live="polite" onClick=${() => onOpen(cur.p)}><${Face} p=${cur.p}/><div><b>${cur.p.name}</b></div><${Tiny} scores=${scores} p=${cur.p} day=${day}/><${Badge} v=${cur.c.now}/><${Icon} n="caret-right" size=${13}/></button>
        ${picked && html`<${Since} scores=${scores} p=${cur.p} day=${day}/>`}`}</${Card}>`;
}
/** Days each person was named in the night check-in, last 30. */
function TimeTogether({ rows, onOpen }) {
  const { day, counts } = facts(), checks = list('checkin').filter(counts);
  const top = rows.map(p => ({ p, n: timeTogether(checks, p.id, day).days })).filter(x => x.n).sort((a, b) => b.n - a.n);
  return top.length > 0 && html`<${Card} title="Time together, 30 days" icon="clock" c="pink" cls="wide">${top.map(x => html`<button class="pp-time" key=${x.p.id} onClick=${() => onOpen(x.p)}><span>${x.p.name}</span><b>${x.n} ${x.n === 1 ? 'day' : 'days'}</b><${Meter} value=${x.n} max=${top[0].n} label=${x.p.name}/></button>`)}</${Card}>`;
}

function Mine({ people, editing, onOpen, onAdd }) {
  if (!people.length) return html`<div class="wide"><${Empty} icon="users" text="No people yet" action="Add someone" onAction=${onAdd}/></div>`;
  const { day, scores } = facts(), ids = new Set(people.map(p => p.id)), mine = scores.filter(s => ids.has(s.person));
  const rows = [...people].sort((a, b) => a.name.localeCompare(b.name)), others = rows.filter(p => !p.special);
  const work = workOn({ people: rows, scores: mine, moments: list('moment'), today: day });
  const now = p => closeness(mine, p.id, day).now;
  const ratings = trendRows("people", ['outgoing', 'socialEnergy', 'connection', 'support', 'aloneTime', 'heard', 'belong'], "Social life", "pink", 3);
  return html`<${Scores} rows=${rows} scores=${mine} day=${day} onOpen=${onOpen}/>
    ${rows.filter(p => p.special).map(p => html`<${Card} key=${p.id} cls="wide pp-partner" c="pink" to=${'people/' + p.id}>
      <${Face} p=${p}/><h2>${p.name}</h2><div class="pp-head"><${Badge} v=${now(p)}/><${Tiny} scores=${mine} p=${p} day=${day}/></div></${Card}>`)}
    ${ratings[0]}<${TimeTogether} rows=${rows} onOpen=${onOpen}/>
    ${ratings[1]}${others.length > 0 && html`<${Card} title="Your people" icon="users" c="pink" cls="wide">${others.map(p => html`<div class="pp-row" key=${p.id}><button class="pp-who" onClick=${() => onOpen(p)}><${Face} p=${p}/><div><b>${p.name}</b></div><${Tiny} scores=${mine} p=${p} day=${day}/><${Badge} v=${now(p)}/></button>${editing && html`<button class="icon-btn" aria-label=${`Edit ${p.name}`} onClick=${() => onOpen(p, true)}><${Icon} n="pencil-simple"/></button>`}</div>`)}</${Card}>`}
    ${work.length > 0 && html`<${Card} title="Who could use some time" icon="target" c="pink">${work.map(w => html`<button class="pp-work" key=${w.person.id} onClick=${() => onOpen(w.person)}><b>${w.person.name}: ${w.text}</b><small>${w.idea}</small></button>`)}</${Card}>`}
    ${ratings[2]}`;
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
  <${QuoteLine} place="people"/></${Page}>
  ${viewing && html`<${PersonView} p=${viewing} onClose=${() => { setView(null); setLinked(null); }}/>`}${sheet}`;
}
