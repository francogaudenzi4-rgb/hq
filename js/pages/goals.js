import { html, useState, Icon, Card, Sheet, Field, Seg, Page, Empty, Meter, toast, buzz, num, shortDate } from '../ui.js';
import { useStore, list, add, patch, remove } from '../store.js';
import { dayKey, daysBetween } from '../logic.js';
import { goalProgress, isWeightGoal, isStepGoal } from '../finance.js';
import { openLog } from '../log.js';

export const IconPick = ({ icons, value, onPick }) => html`<div class="chips" role="group" aria-label="Icon">${icons.map(i => html`<button type="button" class="chip icon-pick" aria-label=${i.replaceAll('-', ' ')} aria-pressed=${i === value} onClick=${() => onPick(i)}><${Icon} n=${i} fill size=${20}/></button>`)}</div>`;
const ICONS = ['target', 'scales', 'person-simple-run', 'barbell', 'book-open', 'graduation-cap', 'piggy-bank', 'airplane', 'trophy', 'heart', 'guitar', 'flag'];
const latestLb = () => list('weight').sort((a, b) => a.day < b.day ? 1 : -1)[0]?.lb;
const due = (g, today) => { if (!g.by) return null; const n = daysBetween(today, g.by); return n > 1 ? `${n} days left` : n === 1 ? '1 day left' : n === 0 ? 'Due today' : `${shortDate(g.by)} has passed. Pick a new date when ready.`; };

function finish(g) { buzz(); patch(g.id, { doneDay: dayKey() }); toast('Goal finished', () => patch(g.id, { doneDay: null })); }

function Edit({ g, onClose }) {
  const lb = latestLb();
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
      d.steps = f.steps.split('\n').map(s => s.trim()).filter(Boolean).map(t => { const i = old.findIndex(s => s.t === t); return { t, done: i >= 0 && old.splice(i, 1)[0].done }; });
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
    ${g && html`<div class="split">${g.doneDay ? html`<button class="btn soft" onClick=${() => { patch(g.id, { doneDay: null }); onClose(); }}>Move back to goals</button>` : html`<button class="btn soft" onClick=${() => { finish(g); onClose(); }}>Mark finished</button>`}
      <button class="btn bad" onClick=${() => { toast('Goal deleted', remove(g.id)); onClose(); }}>Delete</button></div>`}</${Sheet}>`;
}
function Update({ g, onClose }) {
  const [v, set] = useState(g.value ?? '');
  return html`<${Sheet} title=${g.title} onClose=${onClose}><form class="form" onSubmit=${e => { e.preventDefault(); const old = g.value; patch(g.id, { value: +v }); buzz(); toast('Progress saved', () => patch(g.id, { value: old })); onClose(); }}>
    <${Field} label=${`Where you are now${g.unit ? ` (${g.unit})` : ''}`}><input autofocus type="number" inputmode="decimal" step="any" required value=${v} onInput=${e => set(e.target.value)}/></${Field}><button class="btn">Save</button></form></${Sheet}>`;
}
function Goal({ g, lb, today, onEdit, onUpdate }) {
  const p = goalProgress(g, lb), weight = !isStepGoal(g) && isWeightGoal(g), v = weight ? lb ?? g.value : g.value;
  const toggle = i => { buzz(); patch(g.id, { steps: g.steps.map((s, k) => k === i ? { ...s, done: !s.done } : s) }); };
  return html`<${Card} title=${g.title} icon=${g.icon || 'target'} action="Edit" onAction=${() => onEdit(g)}>
    ${!isStepGoal(g) ? html`<div class="big">${num(v, 1)}<small> of ${num(g.target, 1)} ${g.unit}</small></div>` : g.steps?.length ? g.steps.map((s, i) => html`<button class="row" aria-pressed=${s.done} onClick=${() => toggle(i)}><${Icon} n=${s.done ? 'check-circle' : 'circle'} fill=${s.done} size=${26} cls=${s.done ? 'tick' : ''}/><div>${s.t}</div></button>`) : html`<p class="quiet">Add the first step with Edit.</p>`}
    ${p != null && html`<div class="gap"><${Meter} value=${Math.round(p * 100)} max=${100} label=${`${g.title} progress`} color=${p >= 1 ? 'var(--gold)' : undefined}/></div>`}
    <p class="quiet gap">${[p != null && `${Math.round(p * 100)}%`, due(g, today)].filter(Boolean).join(', ')}</p>
    ${p >= 1 ? html`<button class="btn wide gap" onClick=${() => finish(g)}>Mark finished</button>` : !isStepGoal(g) && html`<button class="btn soft wide gap" onClick=${() => weight && lb != null ? openLog('weight') : onUpdate(g)}>${weight && lb != null ? 'Log weight' : 'Update'}</button>`}</${Card}>`;
}
export default function Goals() {
  useStore(); const [edit, setEdit] = useState(undefined), [upd, setUpd] = useState(null);
  const all = list('goal'), today = dayKey(), lb = latestLb();
  const open = all.filter(g => !g.doneDay).sort((a, b) => (a.by || '9') < (b.by || '9') ? -1 : 1), done = all.filter(g => g.doneDay).sort((a, b) => a.doneDay < b.doneDay ? 1 : -1);
  return html`<${Page} title="Goals" back="more" action="Add goal" onAction=${() => setEdit(null)}>
    ${!open.length && html`<${Card} cls="wide"><${Empty} icon="target" text=${done.length ? 'Every goal is finished. Pick the next one.' : 'Pick one thing you want to reach. Break it into steps or track a number.'} action="Add goal" onAction=${() => setEdit(null)}/></${Card}>`}
    ${open.map(g => html`<${Goal} key=${g.id} g=${g} lb=${lb} today=${today} onEdit=${setEdit} onUpdate=${setUpd}/>`)}
    ${done.length > 0 && html`<${Card} title="Finished" icon="trophy" cls="wide">${done.map(g => html`<button class="row" key=${g.id} onClick=${() => setEdit(g)}><${Icon} n=${g.icon || 'target'} fill cls="tick"/><div><b>${g.title}</b></div><span class="end">${shortDate(g.doneDay)}</span></button>`)}</${Card}>`}
    ${edit !== undefined && html`<${Edit} g=${edit} onClose=${() => setEdit(undefined)}/>`}
    ${upd && html`<${Update} g=${upd} onClose=${() => setUpd(null)}/>`}</${Page}>`;
}
