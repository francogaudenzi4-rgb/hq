import { html, useState, Icon, Card, Empty, Field, Page, Sheet, toast, buzz } from '../ui.js';
import { useStore, list, add, patch } from '../store.js';
import { dayKey, pauseHabit, resumeHabit, changeDays } from '../logic.js';
import { guessHabit, safeLink } from '../people-logic.js';

const SLOTS = [['morning', 'Morning'], ['any', 'Any time'], ['evening', 'Evening'], ['night', 'Before bed']];
const ICONS = ['star', 'scales', 'bed', 'pill', 'sparkle', 'tooth', 'shower', 'drop', 'bowl-food', 'fork-knife', 'coffee', 'person-simple-run', 'barbell', 'person-simple-walk', 'bicycle', 'tennis-ball', 'basketball', 'golf', 'book-open', 'cross', 'notebook', 'graduation-cap', 'brain', 'guitar', 'palette', 'camera', 'phone', 'chat-circle', 'users', 'hand-heart', 'heart', 'shield-check', 'eye', 'broom', 'washing-machine', 't-shirt', 'watch', 'moon', 'moon-stars', 'sun', 'piggy-bank', 'target', 'timer', 'fire'];
const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const EVERY = [0, 1, 2, 3, 4, 5, 6];

function HabitSheet({ h, onClose }) {
  const [f, set] = useState({ name: '', icon: 'star', slot: 'any', link: '', ...h, times: h.times || [], days: h.days?.length ? h.days : EVERY });
  // Guessing stops as soon as the icon or slot is picked by hand.
  const [picked, setPicked] = useState({ icon: !!h.id, slot: !!h.id }), [err, setErr] = useState('');
  const name = v => { const g = guessHabit(v); set({ ...f, name: v, icon: picked.icon ? f.icon : g.icon, slot: picked.slot ? f.slot : g.slot }); };
  const pick = (k, v) => { setPicked({ ...picked, [k]: true }); set({ ...f, [k]: v }); };
  const time = (i, v) => set({ ...f, times: f.times.map((t, j) => j === i ? v : t) });
  const save = e => {
    e.preventDefault(); const link = f.link.trim();
    if (!f.name.trim()) return setErr('Give the habit a name.');
    if (!f.days.length) return setErr('Pick at least one day.');
    if (link && !safeLink(link)) return setErr('The app link needs to look like https://example.com or app://.');
    const { id, ...d } = f, data = { ...d, name: f.name.trim(), link, times: [...new Set(f.times.filter(Boolean))].sort(), ...changeDays(h || {}, f.days.length === 7 ? [] : [...f.days].sort(), dayKey()) };
    if (id) patch(id, data); else add('habit', { ...data, start: dayKey(), order: Math.max(-1, ...list('habit').map(x => x.order ?? 0)) + 1 });
    buzz(); toast('Saved'); onClose();
  };
  const archive = () => { patch(h.id, pauseHabit(h, dayKey())); toast('Archived. History is kept.', () => patch(h.id, { archived: false, archivedOn: null })); onClose(); };
  return html`<${Sheet} title=${h.id ? 'Edit habit' : 'New habit'} onClose=${onClose}><form class="form" onSubmit=${save}>
    <${Field} label="Name"><input required value=${f.name} onInput=${e => name(e.target.value)}/></${Field}>
    <div class="field"><span>Icon</span><div class="icons" role="group" aria-label="Icon">${ICONS.map(i => html`<button type="button" aria-label=${i.replace(/-/g, ' ')} aria-pressed=${i === f.icon} onClick=${() => pick('icon', i)}><${Icon} n=${i} fill/></button>`)}</div></div>
    <div class="field"><span>When</span><div class="chips" role="group" aria-label="When">${SLOTS.map(([v, t]) => html`<button type="button" class="chip" aria-pressed=${v === f.slot} onClick=${() => pick('slot', v)}>${t}</button>`)}</div></div>
    <div class="field"><span>Days</span><div class="chips" role="group" aria-label="Days">${WEEK.map((w, i) => html`<button type="button" class="chip" aria-label=${w} aria-pressed=${f.days.includes(i)} onClick=${() => set({ ...f, days: f.days.includes(i) ? f.days.filter(d => d !== i) : [...f.days, i] })}>${w.slice(0, 2)}</button>`)}</div></div>
    <div class="field"><span>Reminders</span><div class="times">${f.times.map((t, i) => html`<div><input type="time" aria-label=${`Reminder ${i + 1}`} value=${t} onInput=${e => time(i, e.target.value)}/><button type="button" class="icon-btn" aria-label=${`Remove reminder ${i + 1}`} onClick=${() => set({ ...f, times: f.times.filter((_, j) => j !== i) })}><${Icon} n="x"/></button></div>`)}
      ${f.times.length < 4 && html`<button type="button" class="btn soft" onClick=${() => set({ ...f, times: [...f.times, ''] })}><${Icon} n="bell" size=${18}/>Add a reminder</button>`}</div></div>
    <${Field} label="App link (optional)" hint="Opens from the habit's details on Today."><input type="url" autocapitalize="off" value=${f.link} onInput=${e => set({ ...f, link: e.target.value })}/></${Field}>
    ${err && html`<p class="down" role="alert">${err}</p>`}<button class="btn">Save habit</button>
    ${h.id && html`<button type="button" class="btn soft" onClick=${archive}><${Icon} n="archive" size=${18}/>Archive</button><p class="quiet">Archiving hides it from Today. Every day you kept stays saved.</p>`}</form></${Sheet}>`;
}

export default function Habits() {
  useStore(); const [edit, setEdit] = useState(null);
  const all = list('habit').sort((a, b) => a.order - b.order), active = all.filter(h => !h.archived), old = all.filter(h => h.archived);
  const swap = (a, b) => { buzz(); patch(a.id, { order: b.order }); patch(b.id, { order: a.order }); };
  const sub = h => [h.days?.length ? h.days.map(d => WEEK[d].slice(0, 3)).join(', ') : 'Every day', h.times?.length ? h.times.join(', ') : ''].filter(Boolean).join(' · ');
  return html`<${Page} title="Habits" back="more" action="Add a habit" onAction=${() => setEdit({})}>
    ${!active.length && html`<div class="wide"><${Empty} icon="list-checks" text="Add one thing you want to do most days." action="Add a habit" onAction=${() => setEdit({})}/></div>`}
    ${SLOTS.map(([slot, title]) => { const rows = active.filter(h => (h.slot || 'any') === slot); return rows.length > 0 && html`<${Card} key=${slot} title=${title}>${rows.map((h, i) => html`<div class="row" key=${h.id}>
      <button class="grow" onClick=${() => setEdit(h)}><span class="dot"><${Icon} n=${h.icon} fill/></span><div><b>${h.name}</b><small>${sub(h)}</small></div></button>
      <span class="order"><button class="icon-btn" aria-label=${`Move ${h.name} up`} disabled=${!i} onClick=${() => swap(h, rows[i - 1])}><${Icon} n="arrow-up" size=${18}/></button><button class="icon-btn" aria-label=${`Move ${h.name} down`} disabled=${i === rows.length - 1} onClick=${() => swap(h, rows[i + 1])}><${Icon} n="arrow-down" size=${18}/></button></span></div>`)}</${Card}>`; })}
    ${old.length > 0 && html`<${Card} title="Archived" icon="archive"><p class="quiet">Their history is kept.</p>${old.map(h => html`<div class="row" key=${h.id}><span class="dot"><${Icon} n=${h.icon} fill/></span><div><b>${h.name}</b></div><button class="chip" onClick=${() => { patch(h.id, resumeHabit(h, dayKey())); toast(`${h.name} restored`, () => patch(h.id, { archived: true, archivedOn: h.archivedOn ?? null, pauses: h.pauses || [] })); }}><${Icon} n="arrow-counter-clockwise" size=${18}/>Restore</button></div>`)}</${Card}>`}
  </${Page}>${edit && html`<${HabitSheet} key=${edit.id || 'new'} h=${edit} onClose=${() => setEdit(null)}/>`}`;
}
