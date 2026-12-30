import { html, useState, Icon, Card, Sheet, Field, Seg, Page, Empty, LineChart, Rings, Bars, Count, toast, buzz, burst, num, shortDate, useEditing, setEditing } from '../ui.js';
import { useStore, list, add, patch, remove } from '../store.js';
import { dayKey, daysBetween } from '../logic.js';
import { startInfo } from '../data.js';
import { goalProgress, goalTrack, counted, isWeightGoal, isStepGoal } from '../finance.js';
import { openLog } from '../log.js';

export const IconPick = ({ icons, value, onPick }) => html`<div class="chips" role="group" aria-label="Icon">${icons.map(i => html`<button type="button" class="chip icon-pick" aria-label=${i.replaceAll('-', ' ')} aria-pressed=${i === value} onClick=${() => onPick(i)}><${Icon} n=${i} fill size=${20}/></button>`)}</div>`;
const ICONS = ['target', 'scales', 'person-simple-run', 'barbell', 'book-open', 'graduation-cap', 'piggy-bank', 'airplane', 'trophy', 'heart', 'guitar', 'flag'];
const weighIns = () => { const s = startInfo(); return counted(list('weight'), s.start, s.before).sort((a, b) => a.day < b.day ? -1 : 1); };

function finish(g, el) { buzz(); burst(el); patch(g.id, { doneDay: dayKey() }); toast('Goal finished', () => patch(g.id, { doneDay: null })); }

function Edit({ g, onClose }) {
  const lb = weighIns().at(-1)?.lb;
  const [f, set] = useState({ title: g?.title || '', icon: g?.icon || 'target', type: g && !isStepGoal(g) ? 'number' : 'steps', target: g?.target ?? '', value: g?.value ?? '', unit: g?.unit || '', by: g?.by || '', steps: (g?.steps || []).map(s => s.t).join('\n') });
  const up = k => e => set({ ...f, [k]: e.target.value });
  const weight = f.type === 'number' && isWeightGoal(f), fromScale = weight && lb != null;
  const save = e => {
    e.preventDefault(); if (!f.title.trim()) return;
    const d = { title: f.title.trim(), icon: f.icon, by: f.by || null };
    if (f.type === 'number') {
      const value = fromScale ? lb : +f.value;
      Object.assign(d, { target: +f.target, value, unit: f.unit.trim(), steps: [], from: g?.from ?? g?.value ?? value });
    } else {
      const old = [...(g?.steps || [])];
      d.steps = f.steps.split('\n').map(s => s.trim()).filter(Boolean).map(t => { const i = old.findIndex(s => s.t === t); return i >= 0 ? old.splice(i, 1)[0] : { t, done: false }; });
      Object.assign(d, { target: null, value: null, unit: '', from: null });
    }
    g ? patch(g.id, d) : add('goal', d); buzz(); onClose();
  };
  return html`<${Sheet} title=${g ? 'Edit goal' : 'New goal'} onClose=${onClose}><form class="form" onSubmit=${save}>
    <${Field} label="Goal"><input required value=${f.title} onInput=${up('title')}/></${Field}>
    <${IconPick} icons=${ICONS} value=${f.icon} onPick=${icon => set({ ...f, icon })}/>
    <${Seg} label="Type" options=${[['steps', 'Steps'], ['number', 'Number']]} value=${f.type} onChange=${type => set({ ...f, type })}/>
    ${f.type === 'number' ? html`<div class="split"><${Field} label="Target"><input type="number" inputmode="decimal" step="any" required value=${f.target} onInput=${up('target')}/></${Field}><${Field} label="Unit"><input value=${f.unit} placeholder="lb, miles" onInput=${up('unit')}/></${Field}></div>
      ${fromScale ? html`<p class="quiet">Uses your latest weigh-in, ${num(lb, 1)} lb.</p>` : html`<${Field} label="Where you are now"><input type="number" inputmode="decimal" step="any" required value=${f.value} onInput=${up('value')}/></${Field}>`}`
      : html`<${Field} label="Steps, one per line"><textarea value=${f.steps} onInput=${up('steps')}></textarea></${Field}>`}
    <${Field} label="Date (optional)"><input type="date" value=${f.by} onInput=${up('by')}/></${Field}>
    <button class="btn">Save goal</button></form>
    ${g && html`<div class="split">${g.doneDay ? html`<button class="btn soft" onClick=${() => { patch(g.id, { doneDay: null }); onClose(); }}>Move back to goals</button>` : html`<button class="btn soft" onClick=${e => { finish(g, e.currentTarget); onClose(); }}>Mark finished</button>`}
      <button class="btn bad" onClick=${() => { toast('Goal deleted', remove(g.id)); onClose(); }}>Delete</button></div>`}</${Sheet}>`;
}
function Update({ g, onClose }) {
  const [v, set] = useState(g.value ?? '');
  const save = e => {
    e.preventDefault(); if (v === '') return; const day = dayKey(), old = { value: g.value, log: g.log || [] };
    patch(g.id, { value: +v, log: [...old.log.filter(p => p.day !== day), { day, v: +v }] }); buzz(); toast('Progress saved', () => patch(g.id, old)); onClose();
  };
  return html`<${Sheet} title=${g.title} onClose=${onClose}><form class="form" onSubmit=${save}>
    <${Field} label=${`Where you are now${g.unit ? ` (${g.unit})` : ''}`}><input autofocus type="number" inputmode="decimal" step="any" required value=${v} onInput=${e => set(e.target.value)}/></${Field}><button class="btn">Save</button></form></${Sheet}>`;
}
/** What happened so far, in the goal's own unit. */
function track(g, today) {
  const created = g.created ? dayKey(new Date(g.created)) : null;
  if (isStepGoal(g)) {
    if (!g.steps?.length) return null;
    const days = g.steps.filter(s => s.done).map(s => s.day || today).sort(), points = days.map((day, i) => ({ day, v: i + 1 }));
    return goalTrack({ points, target: g.steps.length, by: g.by, today, start: created || points[0]?.day || today, from: 0 });
  }
  const points = isWeightGoal(g) ? weighIns().filter(w => !created || w.day >= created).map(w => ({ day: w.day, v: w.lb })) : [...(g.log || [])].sort((a, b) => a.day < b.day ? -1 : 1);
  return goalTrack({ points, target: g.target, by: g.by, today, start: created || points[0]?.day || today, from: g.from ?? points[0]?.v ?? g.value });
}
const value = (g, lb) => !isStepGoal(g) && isWeightGoal(g) ? lb ?? g.value : g.value;
function Goal({ g, lb, today, onEdit, onUpdate }) {
  const editing = useEditing(), p = goalProgress(g, lb), steps = isStepGoal(g), weight = !steps && isWeightGoal(g), v = value(g, lb), t = track(g, today);
  const unit = steps ? 'steps' : g.unit || '', done = g.steps?.filter(s => s.done).length || 0, left = g.by ? daysBetween(today, g.by) : null, pct = p == null ? 0 : Math.round(p * 100);
  const toggle = i => { buzz(); patch(g.id, { steps: g.steps.map((s, k) => k === i ? { ...s, done: !s.done, day: s.done ? null : today } : s) }); };
  const from = g.from ?? g.value;
  return html`<${Card} title=${g.title} icon=${g.icon || 'target'} c="gold" action=${editing ? 'Edit' : null} onAction=${() => onEdit(g)}>
    <div class="goal-top"><${Rings} size=${84} rings=${[{ value: pct, max: 100, color: 'var(--gold)', label: g.title }]}><b>${pct}%</b></${Rings}>
      <div><div class="big">${steps ? html`${done}<small> of ${g.steps?.length || 0} steps</small>` : html`${num(v, 1)}<small> of ${num(g.target, 1)} ${g.unit}</small>`}</div>
        <p class="quiet">${left == null ? 'No date set' : left > 0 ? `${left} ${left === 1 ? 'day' : 'days'} left, ${shortDate(g.by)}` : left === 0 ? 'Due today' : `${shortDate(g.by)} has passed. Pick a new date in Edit.`}</p>
        ${t?.perWeek != null && p < 1 && html`<p class="quiet">Need ${num(Math.abs(t.perWeek), 1)} ${unit} a week</p>`}
        ${t?.ahead != null && left > 0 && p < 1 && html`<p class=${'quiet ' + (t.ahead >= 0 ? 'up' : '')}>${t.ahead >= 0 ? 'On pace' : `${num(-t.ahead, 1)} ${unit} to catch the pace`}</p>`}</div></div>
    ${t && t.days.length > 1 && html`<${LineChart} label=${`${g.title}: actual against the pace needed`} height=${84} format=${n => num(n, 1)} rest=${g.by ? 'Dashed line is the pace needed' : 'So far'} points=${t.days.map((d, i) => ({ x: shortDate(d), y: t.actual[i] }))} compare=${g.by ? t.needed : null} goal=${steps ? g.steps.length : g.target}/>`}
    ${steps ? (g.steps?.length ? g.steps.map((s, i) => html`<button class="row" aria-pressed=${s.done} onClick=${e => { if (!s.done) burst(e.currentTarget.querySelector('.ic')); toggle(i); }}><${Icon} n=${s.done ? 'check-circle' : 'circle'} fill=${s.done} size=${22} cls=${s.done ? 'tick' : ''}/><div class=${s.done ? 'goal-done' : ''}>${s.t}</div>${s.done && s.day && html`<small>${shortDate(s.day)}</small>`}</button>`) : html`<p class="quiet">Add the first step in Edit.</p>`)
      : from != null && from !== g.target && html`<div class="goal-miles">${[.25, .5, .75, 1].map(f => html`<span class=${p >= f ? 'hit' : ''}>${num(from + (g.target - from) * f, 1)}</span>`)}</div>`}
    ${p >= 1 ? html`<button class="btn wide gap" onClick=${e => finish(g, e.currentTarget)}>Mark finished</button>` : !steps && html`<button class="btn soft wide gap" onClick=${() => { buzz(); weight && lb != null ? openLog('weight') : onUpdate(g); }}>${weight && lb != null ? 'Log weight' : 'Log progress'}</button>`}</${Card}>`;
}
export default function Goals() {
  useStore(); const [edit, setEdit] = useState(undefined), [upd, setUpd] = useState(null), editing = useEditing();
  const all = list('goal'), today = dayKey(), lb = weighIns().at(-1)?.lb;
  const open = all.filter(g => !g.doneDay).sort((a, b) => (a.by || '9') < (b.by || '9') ? -1 : 1), done = all.filter(g => g.doneDay).sort((a, b) => a.doneDay < b.doneDay ? 1 : -1);
  const next = open.find(g => g.by && g.by >= today), add1 = () => { setEditing(true); setEdit(null); };
  return html`<${Page} title="Goals" back="more" editable action="Add goal" onAction=${() => setEdit(null)}>
    ${!open.length && html`<${Card} cls="wide" c="gold"><${Empty} icon="target" text=${done.length ? 'Every goal is finished. Pick the next one.' : 'Pick one thing you want to reach. Break it into steps or track a number.'} action="Add goal" onAction=${add1}/></${Card}>`}
    ${open.length > 0 && html`<${Card} title="All goals" icon="flag" c="gold" cls="wide">
      <div class="fin-stats"><div><small>In progress</small><b><${Count} value=${open.length}/></b></div><div><small>Finished</small><b><${Count} value=${done.length}/></b></div><div><small>Next date</small><b>${next ? next.by === today ? 'Today' : `${daysBetween(today, next.by)} ${daysBetween(today, next.by) === 1 ? 'day' : 'days'}` : '--'}</b></div></div>
      ${open.length > 1 && html`<${Bars} label="Progress by goal, percent" height=${70} goal=${100} format=${v => `${v}%`} bars=${open.map(g => ({ label: g.title.slice(0, 6), full: g.title, value: Math.round((goalProgress(g, lb) || 0) * 100), color: 'var(--gold)' }))}/>`}</${Card}>`}
    ${open.map(g => html`<${Goal} key=${g.id} g=${g} lb=${lb} today=${today} onEdit=${setEdit} onUpdate=${setUpd}/>`)}
    ${done.length > 0 && html`<${Card} title="Finished" icon="trophy" c="gold" cls="wide"><div class="goal-wall">${done.map(g => html`<button key=${g.id} disabled=${!editing} onClick=${() => setEdit(g)}><${Icon} n=${g.icon || 'target'} fill size=${22}/><b>${g.title}</b><small>${shortDate(g.doneDay)}</small></button>`)}</div></${Card}>`}
    ${edit !== undefined && html`<${Edit} g=${edit} onClose=${() => setEdit(undefined)}/>`}
    ${upd && html`<${Update} g=${upd} onClose=${() => setUpd(null)}/>`}</${Page}>`;
}
