import { QuoteLine } from '../parts.js';
import { html, useState, Icon, Card, Page, Sheet, Field, Bars, Gauge, LineChart, Meter, Facts, useEditing, go, toast, buzz, burst, num, dayDate } from '../ui.js';
import { useStore, list, has, feed, syncedOldest, add, put, patch, remove, settings, saveSettings } from '../store.js';
import { dayKey, addDays, toDate, fmtTime } from '../logic.js';
import { POINTS, gpa, byTerm, schoolItems, semester, https, shownGpa } from '../school-logic.js';
import { trendRows } from '../trends.js';

const GRADES = [...Object.keys(POINTS), 'P', 'S', 'W', 'I'];
const HUES = ['var(--blue)', 'var(--pink)', 'var(--lime)', 'var(--orange)', 'var(--violet)', 'var(--cyan)', 'var(--green)', 'var(--red)'];
const two = g => g == null ? '--' : g.toFixed(2);
const short = day => toDate(day).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const when = x => `${dayDate(x.day)}${x.t ? ', ' + fmtTime(x.t) : ''}`;
const stamp = () => saveSettings({ gradesDay: dayKey() });
const updatedText = () => { const d = settings().gradesDay; return d ? `Updated ${short(d)}` : null; };
const items = n => `${n} ${n === 1 ? 'thing' : 'things'}`;
const isDone = x => has('schooldone:' + x.id);

function tick(x, el) {
  buzz(); const id = 'schooldone:' + x.id;
  if (has(id)) return toast('Back on the list', remove(id));
  put('schooldone', id, { day: dayKey(), title: x.name }); burst(el); toast(`Done: ${x.name}`, () => remove(id));
}
const Tick = ({ x, done }) => html`<button class=${'sch-tick' + (done ? ' on' : '')} aria-pressed=${done} aria-label=${`${done ? 'Not done' : 'Done'}: ${x.name}`} onClick=${e => tick(x, e.currentTarget)}><${Icon} n=${done ? 'check-circle' : 'circle'} fill=${done} size=${26}/></button>`;

function Item({ x, color }) {
  const url = https(x.url), done = isDone(x);
  return html`<div class=${'row' + (done ? ' sch-done' : '')} style=${`--e:${color}`}><${Tick} x=${x} done=${done}/><div><b>${x.name}</b><small><i class="sch-pip"></i>${[x.course, when(x)].filter(Boolean).join(', ')}</small></div>
    <span class="end">${x.left === 0 ? 'Today' : `${x.left} ${x.left === 1 ? 'day' : 'days'}`}</span>${url && html`<a class="icon-btn" href=${url} target="_blank" rel="noopener" aria-label=${`Open ${x.name}`} onClick=${buzz}><${Icon} n="arrow-square-out" size=${18}/></a>`}</div>`;
}
function Workload({ all, today, color }) {
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i));
  const bars = days.map(d => { const l = all.filter(x => x.day === d && !isDone(x)); return { label: String(+d.slice(8)), full: dayDate(d), value: l.length, parts: l.length ? l.map(x => ({ value: 1, color: color(x.course) })) : null }; });
  const sum = l => l.reduce((n, x) => n + x.value, 0);
  return html`<${Card} title="Due, next 14 days" icon="chart-bar" cls="wide"><${Bars} label="Open items due per day" bars=${bars} format=${items} height=${88} rest=""/><${Facts} items=${[[sum(bars.slice(0, 7)), 'this week'], [sum(bars.slice(7)), 'next week']]}/></${Card}>`;
}
// Exams are shown here only, with nothing to answer: they drop off once their day has passed.
function Exams({ open }) {
  const ex = open.filter(x => x.exam);
  return html`<${Card} title="Exams" icon="exam" c="gold" cls="wide">${ex.length ? ex.map(x => { const url = https(x.url); return html`<div key=${x.id} class="sch-examrow"><b>${x.left === 0 ? 'Today' : x.left === 1 ? 'Tomorrow' : html`${x.left}<small>days</small>`}</b><span>${x.name}<small>${[x.course, when(x)].filter(Boolean).join(', ')}</small></span>${url && html`<a class="icon-btn" href=${url} target="_blank" rel="noopener" aria-label=${`Open ${x.name}`} onClick=${buzz}><${Icon} n="arrow-square-out" size=${18}/></a>`}</div>`; }) : html`<p class="quiet">None scheduled</p>`}</${Card}>`;
}
function Semester({ events, today }) {
  const saved = settings().semester, s = semester(events, today, saved);
  if (useEditing()) return html`<${Card} title="Semester dates" icon="flag" cls="wide">
    <form key=${JSON.stringify(saved)||"calendar"} class="form" onSubmit=${e=>{
      e.preventDefault(); const {start,end}=Object.fromEntries(new FormData(e.currentTarget));
      if (end<=start) return toast('End must be after start');
      buzz(); saveSettings({semester:{start,end}}); toast('Semester saved');
    }}>
      <div class="hq-fields">${[['start','First day'],['end','Last day']].map(([k,name])=>html`<${Field} label=${name}><input required type="date" name=${k} defaultValue=${s?.[k] || ''}/></${Field}>`)}</div>
      <button class="btn">Save dates</button>
      ${saved && html`<button type="button" class="btn soft" onClick=${()=>{ buzz(); saveSettings({semester:null}); toast('Using calendar dates'); }}>Use calendar dates</button>`}
      <a class="chip" href="#/school/grades">Grades and GPA</a>
    </form></${Card}>`;
  if (!s) return null;
  return html`<${Card} title="Semester" icon="flag" cls="wide"><div class="sch-sem"><${Facts} items=${[[`${s.pct}%`, 'done'], s.startsIn ? [s.startsIn, 'days to start'] : [s.left, 'days left']]}/></div>
    <div class="meter" role="progressbar" aria-label="Semester progress" aria-valuenow=${s.pct}><i style=${`width:${s.pct}%;background:var(--c)`}></i></div><div class="sch-ends"><small>${short(s.start)}</small><small>${short(s.end)}</small></div></${Card}>`;
}
function Due({ all, color }) {
  const open = all.filter(x => !isDone(x) && !x.exam);
  const groups = [['Due in 7 days', open.filter(x => x.left < 7)], ['Due later', open.filter(x => x.left >= 7)]].filter(g => g[1].length);
  return html`${groups.map(([t, l]) => html`<${Card} key=${t} title=${`${t}, ${l.length}`} icon="list-checks">${l.map(x => html`<${Item} key=${x.id} x=${x} color=${color(x.course)}/>`)}</${Card}>`)}`;
}
function Done({ all, color }) {
  const finished = all.filter(isDone), ids = new Set(all.map(x => 'schooldone:' + x.id));
  // Ticked things whose date has passed leave the feeds, so they are listed from their own record.
  const older = list('schooldone').filter(d => !ids.has(d.id)).sort((a, b) => a.day < b.day ? 1 : -1);
  return html`${(finished.length > 0 || older.length > 0) && html`<${Card} title=${`Checked off, ${finished.length + older.length}`} icon="check-circle" c="gold">${finished.map(x => html`<${Item} key=${x.id} x=${x} color=${color(x.course)}/>`)}${older.slice(0, 8).map(d => { const x = { id: d.id.slice(11), name: d.title }; return html`<div key=${d.id} class="row sch-done"><${Tick} x=${x} done=${true}/><div><b>${d.title}</b><small>${dayDate(d.day)}</small></div></div>`; })}</${Card}>`}`;
}
function Connect({ canvas }) {
  return !canvas?.data && html`<${Card} title="Canvas" icon="graduation-cap"><p class="quiet">${canvas?.error ? 'Check the Canvas link' : 'Add your Canvas calendar link'}</p><button class="btn soft sch-gap" onClick=${() => { buzz(); go('settings'); }}>Open Settings</button></${Card}>`;
}
function CourseSheet({ c, term, onClose }) {
  const [f, set] = useState({ term: c.term ?? term, name: c.name ?? '', credits: c.credits ?? 3, grade: c.grade ?? '', percent: c.percent ?? '' });
  const on = k => e => set({ ...f, [k]: e.target.value });
  const save = e => { e.preventDefault(); if (!f.name.trim() || !f.term.trim()) return;
    const d = { term: f.term.trim(), name: f.name.trim(), credits: +f.credits, ...(f.grade ? { grade: f.grade } : {}), ...(f.percent !== '' ? { percent: +f.percent } : {}) };
    if (c.id) put('course', c.id, d); else add('course', d); stamp(); buzz(); toast('Course saved'); onClose(); };
  return html`<${Sheet} title=${c.id ? 'Edit course' : 'Add course'} onClose=${onClose}><form class="form" onSubmit=${save}>
    <${Field} label="Course"><input required value=${f.name} onInput=${on('name')}/></${Field}>
    <${Field} label="Term"><input required placeholder="Spring 2027" value=${f.term} onInput=${on('term')}/></${Field}>
    <div class="split"><${Field} label="Credits"><input type="number" inputmode="decimal" min="0" max="12" step="any" required value=${f.credits} onInput=${on('credits')}/></${Field}>
    <${Field} label="Percent (optional)"><input type="number" inputmode="decimal" min="0" max="150" step="any" value=${f.percent} onInput=${on('percent')}/></${Field}></div>
    <${Field} label="Letter grade"><select value=${f.grade} onChange=${on('grade')}><option value="">No grade yet</option>${GRADES.map(g => html`<option value=${g}>${g}</option>`)}</select></${Field}>
    <button class="btn">Save course</button>
    ${c.id && html`<button type="button" class="btn bad" onClick=${() => { buzz(); const undo = remove(c.id); toast('Course deleted', undo); onClose(); }}>Delete course</button>`}</form></${Sheet}>`;
}
// Saved as soon as a box is changed: nothing to press.
function EnterGpa({ courses }) {
  const s = settings(), own = shownGpa(courses, null).gpa;
  const save = e => { const v = e.target.value; if (!e.target.validity.valid) return toast('GPA goes from 0 to 4'); saveSettings({ gpa: v === '' ? null : +v, gradesDay: dayKey() }); buzz(); toast('GPA saved'); };
  return html`<${Card} title="Your GPA" icon="graduation-cap" cls="wide"><div class="form"><${Field} label="School record GPA" hint=${own == null ? 'Like 3.45' : `Courses: ${two(own)}`}><input type="number" inputmode="decimal" min="0" max="4" step="any" value=${s.gpa ?? ''} onChange=${save}/></${Field}></div></${Card}>`;
}
function Grades() {
  useStore(); const editing = useEditing(), [edit, setEdit] = useState(null), [tried, setTried] = useState(null); // tried: id -> grade, never saved
  const saved = list('course'), shown = tried ? saved.map(c => c.id in tried ? { ...c, grade: tried[c.id] } : c) : saved;
  const terms = byTerm(shown), old = [...terms].reverse().filter(t => t.gpa != null);
  const grades = Object.keys(POINTS).map(g => ({ label: g, full: `Grade ${g}`, value: shown.filter(c => c.grade === g).reduce((a, c) => a + (+c.credits || 0), 0) })).filter(b => b.value);
  const set = (c, d, el) => { if (el && !el.validity.valid) return toast('Percent goes from 0 to 150'); patch(c.id, d, 'course'); stamp(); buzz(); toast(`${c.name} saved`); };
  const add = () => { buzz(); setEdit({}); };
  return html`<${Page} title="Grades" back="school" sub=${updatedText()} editable>
    <${EnterGpa} courses=${saved}/>
    <${Card} title="Course grades" icon="book-open" cls="wide" action=${saved.length ? tried ? 'End what if' : 'Try grades' : null} onAction=${() => { buzz(); setTried(tried ? null : {}); }}>
      ${(tried || editing) && html`<p class="quiet">${tried ? `What if: ${two(gpa(shown).gpa)}, not saved` : 'Tap a course to edit'}</p>`}
      ${terms.map(t => html`<div key=${t.term} class="sch-term"><header><h3>${t.term}</h3><b>${two(t.gpa)}</b></header>
        ${t.list.map(c => { const info = html`<div><b>${c.name}</b><small>${num(c.credits, 1)} credits</small></div>`;
          return html`<div key=${c.id} class="row">${editing && !tried ? html`<button class="sch-course" onClick=${() => { buzz(); setEdit(c); }}>${info}<span class="end">${c.grade || '--'}</span><${Icon} n="pencil-simple" size=${16}/></button>`
            : html`${info}${!tried && html`<input class="sch-pct" type="number" inputmode="decimal" min="0" max="150" step="any" placeholder="%" aria-label=${`Percent in ${c.name}`} value=${c.percent ?? ''} onChange=${e => set(c, { percent: e.target.value === '' ? null : +e.target.value }, e.target)}/>`}
              <select class="sch-grade" aria-label=${`${tried ? 'What if grade' : 'Grade'} for ${c.name}`} value=${c.grade ?? ''} onChange=${e => { if (tried) { buzz(); setTried({ ...tried, [c.id]: e.target.value }); } else set(c, { grade: e.target.value }); }}><option value="">No grade</option>${GRADES.map(g => html`<option value=${g}>${g}</option>`)}</select>`}</div>`; })}</div>`)}
      <button class="btn soft sch-gap" onClick=${add}><${Icon} n="plus" size=${18}/>Add course</button></${Card}>
    ${grades.length > 0 && html`<${Card} title="Credits per grade" icon="chart-bar" half><${Bars} label="Credits by grade" bars=${grades} format=${v => `${num(v, 1)} credits`} height=${88}/></${Card}>`}
    ${old.length > 0 && html`<${Card} title="GPA by semester" icon="trend-up" half><${LineChart} rest="Dashed: overall" label="GPA by term, dashed is overall" points=${old.map(t => ({ x: t.term, y: t.gpa }))} compare=${old.map((_, i) => gpa(old.slice(0, i + 1).flatMap(t => t.list)).gpa)} format=${two} height=${96}/></${Card}>`}
    <${QuoteLine} place="grades"/>
  </${Page}>${edit && html`<${CourseSheet} c=${edit} term=${byTerm(saved)[0]?.term || ''} onClose=${() => setEdit(null)}/>`}`;
}
function Gpa() {
  const courses = list('course'), g = shownGpa(courses, settings().gpa);
  return html`<${Card} title="Grades and GPA" icon="chart-line" cls="wide" to="school/grades">
    ${g.gpa == null ? html`<p class="quiet">Add your GPA</p>` : html`<${Gauge} value=${g.gpa} max=${4} size=${180} label="GPA out of 4"><b>${two(g.gpa)}/4.00</b></${Gauge}>`}
    ${updatedText() && html`<p class="quiet">${updatedText()}</p>`}</${Card}>`;
}
function Overview() {
  useStore(); const today = dayKey(), canvas = feed('canvas'), cal = feed('calendar');
  const all = schoolItems(canvas?.data?.events, cal?.data?.events, today), open = all.filter(x => !isDone(x));
  const names = [...new Set([...all.map(x => x.course), ...list('course').map(c => c.name)].filter(Boolean))].sort();
  const color = course => course ? HUES[names.indexOf(course) % HUES.length] : 'var(--ink-2)';
  const ratings = trendRows("school", ['focus', 'studyHours', 'nerves', 'learning', 'challenge'], "Focus and studying", "blue", 3);
  return html`<${Page} title="School" editable back="more" sub=${feed('canvas')?.error ? 'Canvas is not updating' : null} synced=${syncedOldest('canvas', 'calendar')}>
    <${Semester} events=${cal?.data?.events} today=${today}/>
    ${(canvas?.data || cal?.data || all.length > 0) && html`<${Exams} open=${open}/><${Workload} all=${all} today=${today} color=${color}/>`}
    <${Due} all=${all} color=${color}/>
    ${ratings[0]}<${Gpa}/>

    ${ratings[1]}<${Done} all=${all} color=${color}/>
    <${Connect} canvas=${canvas}/>
    ${ratings[2]}<${QuoteLine} place="school"/></${Page}>`;
}
export default function School({ arg }) { return arg === 'grades' ? html`<${Grades}/>` : html`<${Overview}/>`; }
