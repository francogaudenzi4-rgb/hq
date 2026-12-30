import { html, useState, Icon, Card, Empty, Seg, Field, Page, Sheet, LineChart, go, toast, buzz, shortDate, num } from '../ui.js';
import { useStore, list, get, add, patch, remove } from '../store.js';
import { dayKey, addDays } from '../logic.js';
import { PersonPhotos } from '../photos.js';
import { lastContacts, reachOut, byOverdue, nextAnniversary, together, initials, promptFor } from '../people-logic.js';
import { Moods } from './today.js';

const HOW = [['call', 'Called', 'phone'], ['text', 'Texted', 'chat-circle'], ['saw', 'Saw', 'eye']];
const EVERY = [[2, 'Every 2 days'], [4, 'Twice a week'], [7, 'Weekly'], [14, 'Every 2 weeks'], [30, 'Monthly'], [90, 'Every 3 months']];
const FELT = [['smiley-sad', 'Awkward'], ['smiley-nervous', 'Nervous'], ['smiley-meh', 'Okay'], ['smiley', 'Good'], ['smiley-wink', 'Great']];
const daysAgo = n => n == null ? 'No contact logged yet' : n === 0 ? 'Talked today' : n === 1 ? 'Talked yesterday' : `${n} days since you talked`;
const gone = (id, text) => { const undo = remove(id); toast(text, undo); };
function log(p, how, label) {
  const id = add('contact', { day: dayKey(), person: p.id, how }); buzz(); toast(`${label} ${p.name}`, () => remove(id));
}
const ContactButtons = ({ p }) => html`<div class="chips">${HOW.map(([k, t, i]) => html`<button class="chip" aria-label=${`${t} ${p.name}`} onClick=${() => log(p, k, t)}><${Icon} n=${i} fill size=${18}/>${t}</button>`)}</div>`;

function PersonSheet({ p, groups, onClose, onDelete }) {
  const [f, set] = useState({ name: '', group: '', everyDays: 14, birthday: '', notes: '', since: '', special: false, ...p });
  const on = k => e => set({ ...f, [k]: e.target.value });
  const save = e => {
    e.preventDefault(); if (!f.name.trim()) return;
    const { id, ...d } = f, data = { ...d, name: f.name.trim(), group: f.group.trim(), everyDays: +f.everyDays };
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

function Special({ p, last, today, onEdit }) {
  const t = p.since ? together(p.since, today) : null, c = last.get(p.id), r = reachOut(p, c?.day, today);
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const Next = ({ step, title }) => { const a = nextAnniversary(p.since, today, step); return html`<${Card}><div class="big">${a.left === 0 ? 'Today' : a.left}${a.left > 0 && html`<small> ${a.left === 1 ? 'day' : 'days'}</small>`}</div><p class="quiet" style="margin-top:6px">${title}: ${plural(a.count, step === 1 ? 'month' : 'year')}, ${shortDate(a.day)}</p></${Card}>`; };
  return html`<${Page} title=${p.name} back="people" sub=${p.since ? `Since ${new Date(p.since + 'T12:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}` : null}>
    ${t ? html`<${Card} cls="wide"><div class="big">${num(t.days)}<small> ${t.days === 1 ? 'day' : 'days'} together</small></div><p class="quiet" style="margin-top:8px">${plural(t.years, 'year')}, ${plural(t.months, 'month')}</p></${Card}><${Next} step=${1} title="Next monthly"/><${Next} step=${12} title="Next yearly"/>`
      : html`<${Card} cls="wide"><p class="quiet">Add the date you got together to count the days.</p><button class="btn soft" style="margin-top:12px" onClick=${onEdit}>Add the date</button></${Card}>`}
    <${Card} title="Keep in touch" icon="heart"><p class=${r.due ? 'due' : 'quiet'} style="margin-bottom:12px">${daysAgo(r.ago)}${c ? ` (${HOW.find(h => h[0] === c.how)?.[1].toLowerCase()}, ${shortDate(c.day)})` : ''}</p><${ContactButtons} p=${p}/></${Card}>
    <${Card} title="Gift and date ideas" icon="gift" action="Edit" onAction=${onEdit}>${p.notes ? html`<p class="notes">${p.notes}</p>` : html`<p class="quiet">Write down things they mention wanting, and places to go.</p>`}</${Card}>
    <${PersonPhotos} person=${p.id}/>
    <button class="btn soft wide" onClick=${onEdit}><${Icon} n="pencil-simple" size=${18}/>Edit details</button></${Page}>`;
}

function Strangers({ day }) {
  const all = list('stranger').sort((a, b) => (a.day + (a.created || '')) < (b.day + (b.created || '')) ? -1 : 1);
  const [text, setText] = useState(''), [feel, setFeel] = useState(null);
  const week = all.filter(s => s.day > addDays(day, -7)).length;
  const save = e => {
    e.preventDefault(); if (!text.trim() || !feel) return;
    const id = add('stranger', { day, text: text.trim(), feel }); buzz(); toast('Nice work', () => remove(id)); setText(''); setFeel(null);
  };
  return html`<${Card} title="Today's small step" icon="hand-heart" cls="wide"><p class="prompt">${promptFor(day)}</p></${Card}>
    <${Card} title="Talked to someone new" icon="user-plus"><form class="form" onSubmit=${save}><${Field} label="What happened"><textarea value=${text} onInput=${e => setText(e.target.value)}></textarea></${Field}>
      <div><p class="quiet" style="margin-bottom:4px">How did it feel?</p><${Moods} label="How it felt" set=${FELT} value=${feel} onPick=${setFeel}/></div><button class="btn" disabled=${!text.trim() || !feel}>Save</button></form></${Card}>
    <${Card}><div class="split"><div><div class="big">${all.length}</div><small>new people in total</small></div><div><div class="big">${week}</div><small>in the last 7 days</small></div></div></${Card}>
    <${Card} title="How it felt over time" icon="chart-line"><${LineChart} label="How talking to new people felt" points=${all.slice(-30).map(s => ({ x: shortDate(s.day), y: s.feel }))} format=${v => FELT[Math.round(v) - 1]?.[1] || num(v, 1)}/></${Card}>
    ${all.length > 0 && html`<${Card} title="Recent" icon="notebook">${all.slice(-8).reverse().map(s => html`<div class="row" key=${s.id}><${Icon} n=${FELT[s.feel - 1]?.[0] || 'smiley'} fill/><div><b>${s.text}</b><small>${shortDate(s.day)}</small></div><button class="icon-btn" aria-label="Delete entry" onClick=${() => gone(s.id, 'Entry deleted')}><${Icon} n="trash" size=${18}/></button></div>`)}</${Card}>`}`;
}

export default function People({ arg }) {
  useStore(); const [group, setGroup] = useState('All'), [edit, setEdit] = useState(null), [tab, setTab] = useState(arg === 'strangers' ? 'new' : 'mine'), [linked, setLinked] = useState(arg);
  const day = dayKey(), people = list('person'), last = lastContacts(list('contact'));
  const groups = [...new Set(people.map(p => p.group).filter(Boolean))].sort();
  const target = arg && arg !== 'strangers' ? get(arg) : null;
  // A link to an ordinary person (from search) opens their sheet.
  const sheetFor = edit || (linked && target && !target.special ? target : null);
  const sheet = sheetFor && html`<${PersonSheet} key=${sheetFor.id || 'new'} p=${sheetFor} groups=${groups} onClose=${() => { setEdit(null); setLinked(null); }} onDelete=${target?.special ? () => go('people') : null}/>`;
  if (target?.special) return html`<${Special} p=${target} last=${last} today=${day} onEdit=${() => setEdit(target)}/>${sheet}`;
  const shown = byOverdue(people.filter(p => group === 'All' || !groups.includes(group) || p.group === group), last, day);
  return html`<${Page} title="People" back="more" action="Add a person" onAction=${() => setEdit({})}>
    <div class="wide"><${Seg} label="View" options=${[['mine', 'My people'], ['new', 'Strangers']]} value=${tab} onChange=${setTab}/></div>
    ${tab === 'new' ? html`<${Strangers} day=${day}/>` : !people.length ? html`<div class="wide"><${Empty} icon="users" text="Add the people you want to keep close, and how often you want to reach out." action="Add a person" onAction=${() => setEdit({})}/></div>`
      : html`${groups.length > 0 && html`<div class="chips wide" role="group" aria-label="Group">${['All', ...groups].map(g => html`<button class="chip" aria-pressed=${g === (groups.includes(group) ? group : 'All')} onClick=${() => setGroup(g)}>${g}</button>`)}</div>`}
        ${shown.map(p => { const r = reachOut(p, last.get(p.id)?.day, day); return html`<section class="card person" key=${p.id}>
          <button class="row" onClick=${() => p.special ? go('people/' + p.id) : setEdit(p)}><span class="avatar" aria-hidden="true">${initials(p.name)}</span><div><b>${p.name}</b><small>${daysAgo(r.ago)}</small>${r.due && html`<small class="due">Time to reach out</small>`}</div><${Icon} n=${p.special ? 'caret-right' : 'pencil-simple'} size=${18}/></button>
          <${ContactButtons} p=${p}/></section>`; })}`}
  </${Page}>${sheet}`;
}
