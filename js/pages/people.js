import { html, useState, useRef, Icon, Card, Empty, Seg, Field, Page, Sheet, LineChart, Spark, Bars, Donut, Rings, Radar, Heat, Gauge, Count, go, toast, buzz, burst, useEditing, shortDate, num } from '../ui.js';
import { useStore, list, get, add, put, patch, remove } from '../store.js';
import { dayKey, addDays, lastDays, daysBetween } from '../logic.js';
import { startInfo, dayColor, mean } from '../data.js';
import { PersonPhotos } from '../photos.js';
import { Moods } from '../parts.js';
import { lastContacts, reachOut, byOverdue, nextAnniversary, monthsAfter, together, initials, promptFor, closeness, overall, suggestions, talkedRating, weekStreak } from '../people-logic.js';

const HOW = [['call', 'Called', 'phone', 'var(--pink)'], ['text', 'Texted', 'chat-circle', 'var(--violet)'], ['saw', 'Saw', 'eye', 'var(--cyan)']];
const howOf = k => HOW.find(h => h[0] === k) || HOW[1];
const EVERY = [[2, 'Every 2 days'], [4, 'Twice a week'], [7, 'Weekly'], [14, 'Every 2 weeks'], [30, 'Monthly'], [90, 'Every 3 months']];
const FELT = [['smiley-sad', 'Awkward'], ['smiley-nervous', 'Nervous'], ['smiley-meh', 'Okay'], ['smiley', 'Good'], ['smiley-wink', 'Great']];
const SCORE = ['Distant', 'A bit off', 'Okay', 'Close', 'Very close'];
const scoreColor = v => dayColor(v == null ? null : (v - 1) * 25);
const fixed = v => v == null ? '--' : v.toFixed(1);
const daysAgo = n => n == null ? 'Not logged yet' : n <= 0 ? 'Talked today' : n === 1 ? 'Yesterday' : `${n} days ago`;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const gone = (id, text) => { const undo = remove(id); toast(text, undo); };
const first = p => p.name.split(/\s+/)[0];

function log(p, how, el) {
  const id = add('contact', { day: dayKey(), person: p.id, how }); buzz(); burst(el, 'var(--pink)'); toast(`${howOf(how)[1]} ${p.name}`, () => remove(id));
}
/** Stats ignore the trial run before the start day. */
function facts() {
  const day = dayKey(), { start, before } = startInfo(day), counts = d => before || d.day >= start;
  return { day, counts, contacts: list('contact').filter(counts), scores: list('relation').filter(counts) };
}
/** A figure that says what it means when tapped. */
function Metric({ title, icon, about, half, cls, children }) {
  const [on, set] = useState(false);
  return html`<${Card} title=${title} icon=${icon} c="pink" half=${half} cls=${cls} action=${on ? 'Hide' : 'What is this?'} onAction=${() => { buzz(); set(!on); }}>${children}${on && html`<p class="quiet pp-gap" role="status">${about}</p>`}</${Card}>`;
}
const Badge = ({ v }) => html`<span class="pp-score" style=${v == null ? '' : `background:${scoreColor(v)};color:#071018`} aria-label=${v == null ? 'No score yet' : `Closeness ${fixed(v)} of 5`}>${v == null ? '--' : fixed(v)}</span>`;
const Trend = ({ t }) => t == null ? html`<small>Trend after 2 weeks</small>` : html`<small class=${t > .05 ? 'up' : t < -.05 ? 'down' : ''}>${Math.abs(t) <= .05 ? 'Same as' : `${t > 0 ? 'Up' : 'Down'} ${Math.abs(t).toFixed(1)} on`} the 2 weeks before</small>`;

function Rate({ p, day }) {
  const v = get(`relation:${day}:${p.id}`)?.score;
  return html`<div class="pp-rate" role="group" aria-label=${`How close do you feel to ${p.name} today`}><b>${first(p)}</b>${SCORE.map((word, i) => html`<button aria-label=${`${i + 1}, ${word}`} aria-pressed=${v === i + 1} style=${v === i + 1 ? `background:${scoreColor(i + 1)};color:#071018` : ''} onClick=${() => { buzz(); put('relation', `relation:${day}:${p.id}`, { day, person: p.id, score: i + 1 }); }}>${i + 1}</button>`)}</div>`;
}
const ContactChips = ({ p, onPick }) => html`<div class="chips">${HOW.map(([k, t, i]) => html`<button class="chip" aria-label=${`${t} ${p.name}`} onClick=${e => { log(p, k, e.currentTarget); onPick?.(); }}><${Icon} n=${i} fill size=${18}/>${t}</button>`)}</div>`;

/** One tap logs the usual way (the last one used). Hold to choose. */
function Talked({ p, last, today, onChoose }) {
  const t = useRef(), held = useRef(false), done = last?.day === today;
  const hold = () => { held.current = true; buzz(); onChoose(p); };
  const down = () => { held.current = false; t.current = setTimeout(hold, 450); }, up = () => clearTimeout(t.current);
  return html`<button class=${'chip pp-talked' + (done ? ' done' : '')} aria-label=${done ? `Talked to ${p.name} today. Add another` : `Talked to ${p.name}. Hold to choose call, text or saw`} onPointerDown=${down} onPointerUp=${up} onPointerLeave=${up} onPointerCancel=${up} onContextMenu=${e => { e.preventDefault(); up(); if (!held.current) hold(); }}
    onClick=${e => { if (held.current) { held.current = false; return; } done ? onChoose(p) : log(p, last?.how || 'text', e.currentTarget); }}>${done && html`<${Icon} n="check" size=${15}/>`}Talked</button>`;
}

function PersonSheet({ p, groups, onClose, onDelete }) {
  const [f, set] = useState({ name: '', group: '', everyDays: 14, birthday: '', notes: '', since: '', special: false, ...p });
  const on = k => e => set({ ...f, [k]: e.target.value });
  const save = e => {
    e.preventDefault(); if (!f.name.trim()) return;
    const { id, ideas, ...d } = f, data = { ...d, name: f.name.trim(), group: f.group.trim(), everyDays: +f.everyDays };
    if (id) patch(id, data); else add('person', data);
    buzz(); toast('Saved'); onClose();
  };
  const every = EVERY.some(([v]) => v === +f.everyDays) ? EVERY : [...EVERY, [f.everyDays, `Every ${f.everyDays} days`]];
  return html`<${Sheet} title=${p.id ? 'Edit person' : 'Add a person'} onClose=${onClose}><form class="form" onSubmit=${save}>
    <${Field} label="Name"><input required value=${f.name} onInput=${on('name')}/></${Field}>
    <${Field} label="Group"><input list="people-groups" placeholder="Family, school, hometown" value=${f.group} onInput=${on('group')}/></${Field}><datalist id="people-groups">${groups.map(g => html`<option value=${g}/>`)}</datalist>
    <${Field} label="How often to reach out"><select value=${f.everyDays} onChange=${on('everyDays')}>${every.map(([v, t]) => html`<option value=${v}>${t}</option>`)}</select></${Field}>
    <${Field} label="Birthday (optional)"><input type="date" value=${f.birthday} onInput=${on('birthday')}/></${Field}>
    <${Field} label="Notes"><textarea value=${f.notes} onInput=${on('notes')}></textarea></${Field}>
    <label class="check"><input type="checkbox" checked=${f.special} onChange=${e => set({ ...f, special: e.target.checked })}/>Give them their own page</label>
    ${f.special && html`<${Field} label="Together since"><input type="date" max=${dayKey()} value=${f.since} onInput=${on('since')}/></${Field}>`}
    <button class="btn">Save person</button>
    ${p.id && html`<button type="button" class="btn bad" onClick=${() => { onClose(); gone(p.id, `${p.name} removed`); onDelete?.(); }}><${Icon} n="trash" size=${18}/>Delete</button>`}</form></${Sheet}>`;
}

const scoreLine = (scores, p, day) => {
  const mine = new Map(scores.filter(s => s.person === p.id).map(s => [s.day, s.score]));
  return lastDays(day, 30).map(d => ({ x: shortDate(d), y: mine.get(d) ?? null }));
};
const Closeness = ({ points }) => html`<${LineChart} label="Closeness, last 30 days" points=${points} format=${v => `${num(v, 1)} of 5`}/>`;

function PersonView({ p, onClose }) {
  const { day, contacts, scores } = facts(), c = lastContacts(list('contact')).get(p.id);
  return html`<${Sheet} title=${p.name} onClose=${onClose}>
    <p class="quiet">${daysAgo(reachOut(p, c?.day, day).ago)}${c ? `, ${howOf(c.how)[1].toLowerCase()} on ${shortDate(c.day)}` : ''}. ${plural(contacts.filter(x => x.person === p.id && x.day > addDays(day, -30)).length, 'contact')} in 30 days.</p>
    <${Rate} p=${p} day=${day}/><${Closeness} points=${scoreLine(scores, p, day)}/><${ContactChips} p=${p}/>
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
function Special({ p, onEdit }) {
  const editing = useEditing(), { day, contacts, scores, counts } = facts(), t = p.since ? together(p.since, day) : null, c = lastContacts(list('contact')).get(p.id), close = closeness(scores, p.id, day);
  const ratings = new Map(list('checkin').filter(x => x.part === 'pm' && x.rating != null && counts(x)).map(x => [x.day, x.rating])), tv = talkedRating(contacts, p.id, ratings);
  return html`<${Page} title=${p.name} back="people" editable sub=${p.since ? `Since ${new Date(p.since + 'T12:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}` : null}>
    ${t ? html`<${Card} cls="wide pp-hero" c="pink"><div class="pp-days"><${Count} value=${t.days} format=${v => num(Math.round(v))}/></div><p>${t.days === 1 ? 'day' : 'days'} together. ${plural(t.years, 'year')}, ${plural(t.months, 'month')}.</p></${Card}><${Countdown} since=${p.since} today=${day} step=${1} title="Next monthly"/><${Countdown} since=${p.since} today=${day} step=${12} title="Next yearly"/>`
      : html`<${Card} cls="wide" c="pink"><${Field} label="Together since"><input type="date" max=${day} onChange=${e => e.target.value && patch(p.id, { since: e.target.value })}/></${Field}></${Card}>`}
    <${Card} title="Today" icon="heart" c="pink"><${Rate} p=${p} day=${day}/><p class="quiet pp-gap">${daysAgo(reachOut(p, c?.day, day).ago)}${c ? `, ${howOf(c.how)[1].toLowerCase()} on ${shortDate(c.day)}` : ''}</p><div class="pp-gap"><${ContactChips} p=${p}/></div></${Card}>
    <${Metric} title="Closeness" icon="chart-line" about="Your 1 to 5 answers. The big number averages the last 14 days."><div class="pp-head"><${Badge} v=${close.now}/><${Trend} t=${close.trend}/></div><${Closeness} points=${scoreLine(scores, p, day)}/></${Metric}>
    <${Metric} title="Your day rating" icon="chart-bar" about="Your night report rating of 1 to 100, split by days you logged contact with them.">${tv.result ? html`<${Bars} label="Day rating" rest=${`On days when you were in touch: ${num(tv.result.withIt)}. Other days: ${num(tv.result.without)}.`} bars=${[{ label: 'In touch', value: Math.round(tv.result.withIt), color: 'var(--pink)' }, { label: 'Not', value: Math.round(tv.result.without), color: 'var(--violet)' }]}/>`
      : html`<p class="quiet">Unlocks with 5 rated days of each. On days when you were in touch: ${tv.withN} of 5. Other days: ${tv.withoutN} of 5.</p>`}</${Metric}>
    <${Ideas} p=${p} editing=${editing}/>
    <${PersonPhotos} person=${p.id}/>
    ${p.notes && html`<${Card} title="Notes" icon="notebook" c="pink"><p class="notes">${p.notes}</p></${Card}>`}
    ${editing && html`<button class="btn soft wide" onClick=${onEdit}><${Icon} n="pencil-simple" size=${18}/>Edit details</button>`}</${Page}>`;
}

function Strangers({ editing }) {
  const day = dayKey(), { start, before } = startInfo(day), everyone = list('stranger').sort((a, b) => (a.day + (a.created || '')) < (b.day + (b.created || '')) ? -1 : 1);
  const all = everyone.filter(s => before || s.day >= start);
  const [text, setText] = useState(''), [feel, setFeel] = useState(null);
  const per = new Map(); for (const s of all) per.set(s.day, (per.get(s.day) || 0) + 1);
  const inLast = (n, back = 0) => all.filter(s => s.day > addDays(day, -n - back) && s.day <= addDays(day, -back)).length;
  const week = inLast(7), prior = inLast(7, 7), streak = weekStreak(all.map(s => s.day), day);
  const bestDay = Math.max(0, ...per.values()), bestWeek = Math.max(0, ...[...per.keys()].map(d => all.filter(s => s.day >= d && s.day < addDays(d, 7)).length));
  const save = e => {
    e.preventDefault(); if (!text.trim() || !feel) return;
    const id = add('stranger', { day, text: text.trim(), feel }); buzz(); burst(e.submitter); toast('Nice work', () => remove(id)); setText(''); setFeel(null);
  };
  return html`<${Card} title="Today's small step" icon="hand-heart" cls="wide" c="pink"><p class="prompt">${promptFor(day)}</p></${Card}>
    <${Card} title="Talked to someone new" icon="user-plus" c="pink"><form class="form" onSubmit=${save}><input aria-label="What happened" placeholder="What happened" value=${text} onInput=${e => setText(e.target.value)}/>
      <${Moods} label="How it felt" set=${FELT} value=${feel} onPick=${setFeel}/><button class="btn" disabled=${!text.trim() || !feel}>Save</button></form></${Card}>
    <${Metric} title="New people" icon="users" half about="Each entry you save counts once."><div class="big"><${Count} value=${all.length} format=${v => num(Math.round(v))}/></div><small>${week} in 7 days, ${prior} the week before</small></${Metric}>
    <${Metric} title="Week streak" icon="fire" half about="Weeks in a row with at least one new person."><div class="big">${streak.now}<small> ${streak.now === 1 ? 'week' : 'weeks'}</small></div><small>${week ? 'This week counts' : 'One hello adds this week'}</small></${Metric}>
    <${Card} title="Last 12 weeks" icon="calendar-blank" c="pink" half><${Heat} label="Tap a day" cells=${lastDays(day, 84).map(d => ({ key: d, level: per.has(d) ? Math.min(1, .4 + per.get(d) * .3) : null, text: plural(per.get(d) || 0, 'person').replace('persons', 'people') }))} format=${c => c.text}/></${Card}>
    <${Card} title="Records" icon="trophy" c="pink" half><div class="row"><div>Most in a day</div><span class="end">${bestDay}</span></div><div class="row"><div>Most in 7 days</div><span class="end">${bestWeek}</span></div><div class="row"><div>Longest streak</div><span class="end">${streak.best} wk</span></div><div class="row"><div>Felt great</div><span class="end">${all.filter(s => s.feel === 5).length}</span></div></${Card}>
    <${Metric} title="Comfort" icon="chart-line" about="How each talk felt, from 1 awkward to 5 great."><${LineChart} label="Comfort with new people" points=${all.slice(-30).map(s => ({ x: shortDate(s.day), y: s.feel }))} format=${v => FELT[Math.round(v) - 1]?.[1] || num(v, 1)}/></${Metric}>
    ${everyone.length > 0 && html`<${Card} title="Recent" icon="notebook" c="pink">${everyone.slice(-8).reverse().map(s => html`<div class="row" key=${s.id}><${Icon} n=${FELT[s.feel - 1]?.[0] || 'smiley'} fill/><div><b>${s.text}</b><small>${shortDate(s.day)}</small></div>${editing && html`<button class="icon-btn" aria-label="Delete entry" onClick=${() => gone(s.id, 'Entry deleted')}><${Icon} n="trash" size=${18}/></button>`}</div>`)}</${Card}>`}`;
}

function Mine({ people, groups, editing, onOpen, onChoose, onAdd }) {
  const { day, contacts, scores } = facts(), last = lastContacts(list('contact')), [by, setBy] = useState('people');
  if (!people.length) return html`<div class="wide"><${Empty} icon="users" text="Add the people you want to keep close, and how often you want to reach out." action="Add a person" onAction=${onAdd}/></div>`;
  const close = new Map(people.map(p => [p.id, closeness(scores, p.id, day)])), all = overall([...close.values()]);
  const rated = people.filter(p => get(`relation:${day}:${p.id}`)).length;
  const onTime = people.filter(p => { const r = reachOut(p, last.get(p.id)?.day, day); return r.ago != null && !r.due; }).length;
  const ids = new Set(people.map(p => p.id)), mine = contacts.filter(c => ids.has(c.person));
  const days30 = lastDays(day, 30), daily = days30.map(d => mean(scores.filter(s => s.day === d && ids.has(s.person)).map(s => s.score)));
  const month = mine.filter(c => c.day >= days30[0]), bars = lastDays(day, 14).map(d => ({ label: String(+d.slice(8)), full: shortDate(d), value: mine.filter(c => c.day === d).length, hi: d === day, color: 'var(--pink)' }));
  const thisWeek = bars.slice(7).reduce((a, b) => a + b.value, 0), lastWeek = bars.slice(0, 7).reduce((a, b) => a + b.value, 0);
  const grouped = by === 'groups' && groups.length > 2;
  const axis = (label, c) => ({ label: label.slice(0, 9), value: c.now / 5, was: c.was == null ? null : c.was / 5 });
  let axes = (grouped ? groups.map(g => axis(g, overall(people.filter(p => p.group === g).map(p => close.get(p.id))))) : people.map(p => axis(first(p), close.get(p.id)))).filter(a => a.value > 0);
  if (axes.some(a => a.was == null)) axes = axes.map(({ was, ...a }) => a); // a partial outline would draw missing people as zero
  const work = suggestions({ people, contacts, scores, moments: list('moment'), today: day });
  const rows = byOverdue(people, last, day);
  return html`<${Card} title="Rate today" icon="heart" c="pink" cls="wide"><p class="quiet">How close do you feel? 1 distant, 5 very close. ${rated} of ${people.length} rated.</p>${rows.slice().sort((a, b) => a.name.localeCompare(b.name)).map(p => html`<${Rate} key=${p.id} p=${p} day=${day}/>`)}</${Card}>
    <${Metric} title="Closeness" icon="heart" half about="Average of your 1 to 5 answers over 14 days, everyone counted once."><div class="big">${fixed(all.now)}<small> of 5</small></div><${Trend} t=${all.trend}/><${Spark} values=${daily}/></${Metric}>
    <${Metric} title="On time" icon="timer" half about="People you talked to within the number of days you set."><${Gauge} label="On time" value=${onTime} max=${people.length} size=${112}><b>${onTime} of ${people.length}</b></${Gauge}></${Metric}>
    <${Card} title="Work on" icon="target" c="pink">${work.length ? work.map(s => html`<div class=${'pp-work' + (s.done ? ' done' : '')} key=${s.person.id}><div><b>${s.person.name}: ${s.why.charAt(0).toLowerCase() + s.why.slice(1)}</b><small>${s.step}</small></div>${s.done ? html`<span class="pp-ok"><${Icon} n="check-circle" fill size=${18}/>Done</span>` : html`<button class="chip" onClick=${e => log(s.person, s.how, e.currentTarget)}>Did it</button>`}</div>`) : html`<p class="quiet">Nothing needs work today. Keep rating.</p>`}</${Card}>
    <${Metric} title="Closeness map" icon="users" about="Further out means closer. The dotted line is the 2 weeks before.">${groups.length > 2 && html`<${Seg} label="Map by" options=${[['people', 'People'], ['groups', 'Groups']]} value=${by} onChange=${setBy}/>`}${axes.length >= 3 ? html`<${Radar} label="Closeness" size=${250} axes=${axes}/>` : html`<p class="quiet">Rate 3 ${grouped ? 'groups' : 'people'} to draw the map. ${axes.length} so far.</p>`}</${Metric}>
    <${Card} title="Contacts, 14 days" icon="chart-bar" c="pink" half><${Bars} label="Contacts per day" bars=${bars} rest=${`${thisWeek} this week, ${lastWeek} last`} height=${108}/></${Card}>
    <${Card} title="How, 30 days" icon="chart-donut" c="pink" half>${month.length ? html`<${Donut} label="How you were in touch" size=${108} center=${month.length} sub="contacts" parts=${HOW.map(([k, t, , color]) => ({ label: t, value: month.filter(c => c.how === k).length, color }))}/>` : html`<p class="quiet">Tap Talked to start.</p>`}</${Card}>
    <${Card} title="Everyone" icon="users" c="pink">${rows.map(p => { const c = last.get(p.id), r = reachOut(p, c?.day, day), mine30 = new Map(scores.filter(s => s.person === p.id).map(s => [s.day, s.score]));
      return html`<div class="pp-row" key=${p.id}><button class="pp-who" onClick=${() => onOpen(p)}><span class="avatar" aria-hidden="true">${initials(p.name)}</span><div><b>${p.name}</b><small class=${r.due ? 'due' : ''}>${daysAgo(r.ago)}${p.group ? `, ${p.group}` : ''}</small></div><div class="pp-spark"><${Spark} values=${days30.map(d => mine30.get(d) ?? null)} height=${26}/></div><${Badge} v=${close.get(p.id).now}/></button>${editing ? html`<button class="icon-btn" aria-label=${`Edit ${p.name}`} onClick=${() => onOpen(p, true)}><${Icon} n="pencil-simple"/></button>` : html`<${Talked} p=${p} last=${c} today=${day} onChoose=${onChoose}/>`}</div>`; })}</${Card}>`;
}

export default function People({ arg }) {
  useStore(); const editing = useEditing();
  const [edit, setEdit] = useState(null), [view, setView] = useState(null), [choose, setChoose] = useState(null), [tab, setTab] = useState(arg === 'strangers' ? 'new' : 'mine'), [linked, setLinked] = useState(arg);
  const people = list('person'), groups = [...new Set(people.map(p => p.group).filter(Boolean))].sort();
  const target = arg && arg !== 'strangers' ? get(arg) : null;
  // A link to an ordinary person (from search) opens their detail.
  const viewing = people.find(p => p.id === (view || (!target?.special && linked)));
  const sheet = edit && html`<${PersonSheet} key=${edit.id || 'new'} p=${edit} groups=${groups} onClose=${() => setEdit(null)} onDelete=${target?.special ? () => go('people') : null}/>`;
  if (target?.special) return html`<${Special} p=${target} onEdit=${() => setEdit(target)}/>${sheet}`;
  const open = (p, forEdit) => { buzz(); if (forEdit) setEdit(p); else if (p.special) go('people/' + p.id); else setView(p.id); };
  return html`<${Page} title="People" back="more" editable action="Add a person" onAction=${() => setEdit({})}>
    <div class="wide"><${Seg} label="View" options=${[['mine', 'My people'], ['new', 'Strangers']]} value=${tab} onChange=${setTab}/></div>
    ${tab === 'new' ? html`<${Strangers} editing=${editing}/>` : html`<${Mine} people=${people} groups=${groups} editing=${editing} onOpen=${open} onChoose=${p => setChoose(p)} onAdd=${() => setEdit({})}/>`}
  </${Page}>
  ${viewing && html`<${PersonView} p=${viewing} onClose=${() => { setView(null); setLinked(null); }}/>`}
  ${choose && html`<${Sheet} title=${`Talked to ${choose.name}`} onClose=${() => setChoose(null)}><${ContactChips} p=${choose} onPick=${() => setChoose(null)}/></${Sheet}>`}${sheet}`;
}
