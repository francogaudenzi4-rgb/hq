import { html, useState, Icon, Card, Empty, Page, Sheet, Field, go, toast, buzz, num } from '../ui.js';
import { useStore, list, feed, add, put, remove } from '../store.js';
import { dayKey, toDate, fmtTime } from '../logic.js';
import { POINTS, gpa, byTerm, schoolItems, https } from '../school-logic.js';
import { updated } from './calendar.js';

const GRADES = [...Object.keys(POINTS), 'P', 'S', 'W', 'I'];
const two = g => g == null ? '--' : g.toFixed(2);
const when = x => `${toDate(x.day).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}${x.t ? ', ' + fmtTime(x.t) : ''}`;

function Item({ x }) {
  const url = https(x.url);
  return html`<div class=${'row' + (x.exam ? ' sch-exam' : '')}>${x.exam && html`<span class="dot"><${Icon} n="exam" fill/></span>`}<div><b>${x.name}</b><small>${[x.course, when(x)].filter(Boolean).join('. ')}</small></div>
    ${x.exam && html`<span class="end sch-left">${x.left === 0 ? 'Today' : html`${x.left}<small>${x.left === 1 ? 'day left' : 'days left'}</small>`}</span>`}
    ${url && html`<a class="icon-btn" href=${url} target="_blank" rel="noopener" aria-label=${`Open ${x.name}`}><${Icon} n="arrow-square-out" size=${18}/></a>`}</div>`;
}
function Due({ today }) {
  const canvas = feed('canvas'), cal = feed('calendar'), items = schoolItems(canvas?.data?.events, cal?.data?.events, today);
  const groups = [['Today', items.filter(x => x.left === 0)], ['This week', items.filter(x => x.left > 0 && x.left < 7)], ['Later', items.filter(x => x.left >= 7)]].filter(g => g[1].length);
  return html`<div class="sch-col">
    ${!canvas?.data && html`<${Card} title="Canvas" icon="graduation-cap"><p class="quiet">Not connected yet. Add your Canvas calendar link to see due dates.</p><button class="btn soft" style="margin-top:12px" onClick=${() => go('settings')}>Open Settings</button></${Card}>`}
    ${groups.map(([t, l]) => html`<${Card} key=${t} title=${t}>${l.map(x => html`<${Item} key=${x.id} x=${x}/>`)}</${Card}>`)}
    ${!groups.length && (canvas?.data || cal?.data) && html`<${Card} title="Upcoming"><p class="quiet">Nothing due. New assignments and exams show up here.</p></${Card}>`}
    ${canvas && updated(canvas) && html`<p class="quiet">Canvas: ${updated(canvas)}</p>`}</div>`;
}
function CourseSheet({ c, term, onClose }) {
  const [f, set] = useState({ term: c.term ?? term, name: c.name ?? '', credits: c.credits ?? 3, grade: c.grade ?? '', percent: c.percent ?? '' });
  const on = k => e => set({ ...f, [k]: e.target.value });
  const save = e => { e.preventDefault(); if (!f.name.trim() || !f.term.trim()) return;
    const d = { term: f.term.trim(), name: f.name.trim(), credits: +f.credits, ...(f.grade ? { grade: f.grade } : {}), ...(f.percent !== '' ? { percent: +f.percent } : {}) };
    if (c.id) put('course', c.id, d); else add('course', d); buzz(); toast('Course saved'); onClose(); };
  return html`<${Sheet} title=${c.id ? 'Edit course' : 'Add course'} onClose=${onClose}><form class="form" onSubmit=${save}>
    <${Field} label="Course"><input required value=${f.name} onInput=${on('name')}/></${Field}>
    <${Field} label="Term"><input required placeholder="Spring 2027" value=${f.term} onInput=${on('term')}/></${Field}>
    <div class="split"><${Field} label="Credits"><input type="number" inputmode="decimal" min="0" max="12" step="any" required value=${f.credits} onInput=${on('credits')}/></${Field}>
    <${Field} label="Percent (optional)"><input type="number" inputmode="decimal" min="0" max="150" step="any" value=${f.percent} onInput=${on('percent')}/></${Field}></div>
    <${Field} label="Letter grade"><select value=${f.grade} onChange=${on('grade')}><option value="">No grade yet</option>${GRADES.map(g => html`<option value=${g}>${g}</option>`)}</select></${Field}>
    <button class="btn">Save course</button>
    ${c.id && html`<button type="button" class="btn bad" onClick=${() => { const undo = remove(c.id); toast('Course deleted', undo); onClose(); }}>Delete course</button>`}</form></${Sheet}>`;
}
function Gpa() {
  const [edit, setEdit] = useState(null), [tried, setTried] = useState(null); // tried: id -> grade, never saved
  const saved = list('course'), shown = tried ? saved.map(c => c.id in tried ? { ...c, grade: tried[c.id] } : c) : saved;
  const all = gpa(shown), terms = byTerm(shown);
  return html`<div class="sch-col"><${Card} title="GPA" icon="chart-line" action=${saved.length ? 'Add course' : null} onAction=${() => setEdit({})}>
    ${!saved.length ? html`<${Empty} icon="graduation-cap" text="Add your courses to see term and overall GPA." action="Add course" onAction=${() => setEdit({})}/>` : html`
      <div class="big">${two(all.gpa)}<small> ${tried ? 'what if' : 'overall'}</small></div>
      <p class="quiet">${tried ? `Saved GPA is ${two(gpa(saved).gpa)}` : all.credits ? `${num(all.credits, 1)} graded credits` : 'No graded courses yet'}</p>
      <button class="chip sch-if" aria-pressed=${!!tried} onClick=${() => setTried(tried ? null : {})}>${tried ? 'End what if' : 'What if'}</button>
      ${terms.map(t => html`<div key=${t.term} class="sch-term"><header><h3>${t.term}</h3><b>${two(t.gpa)}</b></header>
        ${t.list.map(c => html`<div key=${c.id} class="row">${tried ? html`<div><b>${c.name}</b><small>${num(c.credits, 1)} credits</small></div>
          <select class="sch-grade" aria-label=${`What if grade for ${c.name}`} value=${c.grade ?? ''} onChange=${e => setTried({ ...tried, [c.id]: e.target.value })}><option value="">None</option>${GRADES.map(g => html`<option value=${g}>${g}</option>`)}</select>`
          : html`<button class="sch-course" onClick=${() => setEdit(c)}><div><b>${c.name}</b><small>${num(c.credits, 1)} credits${c.percent != null ? `, ${num(c.percent, 1)}%` : ''}</small></div><span class="end">${c.grade || '--'}</span><${Icon} n="pencil-simple" size=${16}/></button>`}</div>`)}</div>`)}`}
    </${Card}>${edit && html`<${CourseSheet} c=${edit} term=${byTerm(saved)[0]?.term || ''} onClose=${() => setEdit(null)}/>`}</div>`;
}
export default function School() {
  useStore();
  return html`<${Page} title="School" back="more"><${Due} today=${dayKey()}/><${Gpa}/></${Page}>`;
}
