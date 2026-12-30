import { html, useState, Icon, Card, Page, Sheet, Field, Bars, Gauge, LineChart, useEditing, go, toast, buzz, burst, num, dayDate } from '../ui.js';
import { useStore, list, has, feed, add, put, patch, remove, settings, saveSettings } from '../store.js';
import { dayKey, addDays, toDate, fmtTime } from '../logic.js';
import { POINTS, gpa, byTerm, schoolItems, neededGpa, semester, https, shownGpa } from '../school-logic.js';
import { updated } from './calendar.js';
import { Trends } from '../trends.js';

const GRADES = [...Object.keys(POINTS), 'P', 'S', 'W', 'I'];
const HUES = ['var(--blue)', 'var(--pink)', 'var(--lime)', 'var(--orange)', 'var(--violet)', 'var(--cyan)', 'var(--green)', 'var(--red)'];
const two = g => g == null ? '--' : g.toFixed(2);
const short = day => toDate(day).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const when = x => `${dayDate(x.day)}${x.t ? ', ' + fmtTime(x.t) : ''}`;
const stamp = () => saveSettings({ gradesDay: dayKey() });
const updatedText = () => { const d = settings().gradesDay; return d ? `Grades last updated ${short(d)}` : 'Grades not updated yet'; };
const away = n => n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`;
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
  return html`<${Card} title="Work due, next 14 days" icon="chart-bar" cls="wide"><${Bars} label="Open items due per day" bars=${bars} format=${items} height=${88} rest=${`${sum(bars.slice(0, 7))} due in 7 days, ${sum(bars.slice(7))} the week after`}/></${Card}>`;
}
// Exams are shown here only, with nothing to answer: they drop off once their day has passed.
function Exams({ open }) {
  const ex = open.filter(x => x.exam);
  return html`<${Card} title="Exams coming up" icon="exam" c="gold" cls="wide">${ex.length ? ex.map(x => { const url = https(x.url); return html`<div key=${x.id} class="sch-examrow"><b>${x.left === 0 ? 'Today' : x.left === 1 ? 'Tomorrow' : html`${x.left}<small>days</small>`}</b><span>${x.name}<small>${[x.course, when(x)].filter(Boolean).join(', ')}</small></span>${url && html`<a class="icon-btn" href=${url} target="_blank" rel="noopener" aria-label=${`Open ${x.name}`} onClick=${buzz}><${Icon} n="arrow-square-out" size=${18}/></a>`}</div>`; }) : html`<p class="quiet">No exams on your calendar or Canvas yet.</p>`}</${Card}>`;
}
function Semester({ events, today }) {
  const s = semester(events, today); if (!s) return null;
  return html`<${Card} title="Semester progress" icon="flag" cls="wide"><div class="sch-sem"><div class="big">${s.pct}<small>% done</small></div><p class="quiet">${s.startsIn ? `Starts ${away(s.startsIn)}` : s.left ? `${s.left} days left, about ${Math.ceil(s.left / 7)} weeks` : 'Finished'}</p></div>
    <div class="meter" role="progressbar" aria-label="Semester progress" aria-valuenow=${s.pct}><i style=${`width:${s.pct}%;background:var(--c)`}></i></div><div class="sch-ends"><small>${short(s.start)}</small><small>${short(s.end)}</small></div></${Card}>`;
}
function Due({ all, color, canvas, cal }) {
  const open = all.filter(x => !isDone(x) && !x.exam), finished = all.filter(isDone), ids = new Set(all.map(x => 'schooldone:' + x.id));
  // Ticked things whose date has passed leave the feeds, so they are listed from their own record.
  const older = list('schooldone').filter(d => !ids.has(d.id)).sort((a, b) => a.day < b.day ? 1 : -1);
  const groups = [['Due in the next 7 days', open.filter(x => x.left < 7)], ['Due after that', open.filter(x => x.left >= 7)]].filter(g => g[1].length);
  return html`${groups.map(([t, l]) => html`<${Card} key=${t} title=${`${t}, ${l.length}`} icon="list-checks">${l.map(x => html`<${Item} key=${x.id} x=${x} color=${color(x.course)}/>`)}</${Card}>`)}
    ${(finished.length > 0 || older.length > 0) && html`<${Card} title=${`Checked off, ${finished.length + older.length}`} icon="check-circle" c="gold">${finished.map(x => html`<${Item} key=${x.id} x=${x} color=${color(x.course)}/>`)}${older.slice(0, 8).map(d => { const x = { id: d.id.slice(11), name: d.title }; return html`<div key=${d.id} class="row sch-done"><${Tick} x=${x} done=${true}/><div><b>${d.title}</b><small>Checked off ${dayDate(d.day)}</small></div></div>`; })}</${Card}>`}
    ${!canvas?.data && html`<${Card} title="Canvas" icon="graduation-cap"><p class="quiet">${canvas?.error ? 'Canvas could not be read. Check the link in Settings.' : 'Not connected yet. Add your Canvas calendar link to see due dates.'}</p><button class="btn soft sch-gap" onClick=${() => { buzz(); go('settings'); }}>Open Settings</button></${Card}>`}
    ${(canvas?.data || cal?.data) && html`<p class="quiet wide">${[canvas && updated(canvas) && `Canvas: ${updated(canvas)}`, cal && updated(cal) && `Calendar: ${updated(cal)}`].filter(Boolean).join('. ')}</p>`}`;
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
function Slide({ label, value, min, max, step, show, onInput }) {
  return html`<label class="sch-slide"><span>${label}</span><b>${show}</b><input type="range" min=${min} max=${max} step=${step} value=${value} style=${`--p:${(value - min) / (max - min) * 100}%`} onInput=${e => onInput(+e.target.value)}/></label>`;
}
function Target({ courses }) {
  const [target, setTarget] = useState(3.5), [next, setNext] = useState(18), r = neededGpa(courses, target, next);
  return html`<${Card} title="Grades needed for your target GPA" icon="target" c="gold"><div class="big">${r.met ? 'Secured' : r.possible ? two(r.need) : 'Out of reach'}${!r.met && r.possible && html`<small> average needed</small>`}</div>
    <p class="quiet">${r.met ? `You stay at ${two(target)} or above whatever you get in the next ${next} credits.` : r.possible ? `You need a ${two(r.need)} average in the next ${next} credits.` : `Straight A grades in ${next} credits reach ${two(r.best)}. Try more credits.`}</p>
    <${Slide} label="Target" value=${target} min=${2} max=${4} step=${.05} show=${two(target)} onInput=${setTarget}/>
    <${Slide} label="Credits still to take" value=${next} min=${3} max=${60} step=${1} show=${next} onInput=${setNext}/></${Card}>`;
}
// Saved as soon as a box is changed: nothing to press.
function EnterGpa({ courses }) {
  const s = settings(), own = shownGpa(courses, null).gpa;
  const save = e => { const v = e.target.value; if (!e.target.validity.valid) return toast('GPA goes from 0 to 4'); saveSettings({ gpa: v === '' ? null : +v, gradesDay: dayKey() }); buzz(); toast('GPA saved'); };
  return html`<${Card} title="Your GPA" icon="graduation-cap" cls="wide"><div class="form"><${Field} label="GPA on your school record" hint=${own == null ? 'Type it in, like 3.45' : `Your courses below work out to ${two(own)}`}><input type="number" inputmode="decimal" min="0" max="4" step="any" value=${s.gpa ?? ''} onChange=${save}/></${Field}></div></${Card}>`;
}
function Grades() {
  useStore(); const editing = useEditing(), [edit, setEdit] = useState(null), [tried, setTried] = useState(null); // tried: id -> grade, never saved
  const saved = list('course'), shown = tried ? saved.map(c => c.id in tried ? { ...c, grade: tried[c.id] } : c) : saved;
  const terms = byTerm(shown), old = [...terms].reverse().filter(t => t.gpa != null);
  const grades = Object.keys(POINTS).map(g => ({ label: g, full: `Grade ${g}`, value: shown.filter(c => c.grade === g).reduce((a, c) => a + (+c.credits || 0), 0) })).filter(b => b.value);
  const set = (c, d, el) => { if (el && !el.validity.valid) return toast('Percent goes from 0 to 150'); patch(c.id, d, 'course'); stamp(); buzz(); toast(`${c.name} saved`); };
  const add = () => { buzz(); setEdit({}); };
  return html`<${Page} title="Grades" back="school" sub=${updatedText()} editable=${saved.length > 0}>
    <${EnterGpa} courses=${saved}/>
    <${Card} title="Course grades" icon="book-open" cls="wide" action=${saved.length ? tried ? 'End what if' : 'Try grades' : null} onAction=${() => { buzz(); setTried(tried ? null : {}); }}>
      <p class="quiet">${!saved.length ? 'Add each course once, then pick its grade here.' : tried ? `What if: these picks are not saved. They work out to ${two(gpa(shown).gpa)}.` : editing ? 'Tap a course to rename or delete it.' : 'Pick a letter or type a percent. It saves by itself.'}</p>
      ${terms.map(t => html`<div key=${t.term} class="sch-term"><header><h3>${t.term}</h3><b>${two(t.gpa)}</b></header>
        ${t.list.map(c => { const info = html`<div><b>${c.name}</b><small>${num(c.credits, 1)} credits</small></div>`;
          return html`<div key=${c.id} class="row">${editing && !tried ? html`<button class="sch-course" onClick=${() => { buzz(); setEdit(c); }}>${info}<span class="end">${c.grade || '--'}</span><${Icon} n="pencil-simple" size=${16}/></button>`
            : html`${info}${!tried && html`<input class="sch-pct" type="number" inputmode="decimal" min="0" max="150" step="any" placeholder="%" aria-label=${`Percent in ${c.name}`} value=${c.percent ?? ''} onChange=${e => set(c, { percent: e.target.value === '' ? null : +e.target.value }, e.target)}/>`}
              <select class="sch-grade" aria-label=${`${tried ? 'What if grade' : 'Grade'} for ${c.name}`} value=${c.grade ?? ''} onChange=${e => { if (tried) { buzz(); setTried({ ...tried, [c.id]: e.target.value }); } else set(c, { grade: e.target.value }); }}><option value="">No grade</option>${GRADES.map(g => html`<option value=${g}>${g}</option>`)}</select>`}</div>`; })}</div>`)}
      <button class="btn soft sch-gap" onClick=${add}><${Icon} n="plus" size=${18}/>Add course</button></${Card}>
    ${grades.length > 0 && html`<${Card} title="Credits at each letter grade" icon="chart-bar" half><${Bars} label="Credits by grade" bars=${grades} format=${v => `${num(v, 1)} credits`} height=${88}/></${Card}>`}
    ${old.length > 0 && html`<${Card} title="GPA each semester, dashed is overall" icon="trend-up" half><${LineChart} label="GPA by term, dashed is overall" points=${old.map(t => ({ x: t.term, y: t.gpa }))} compare=${old.map((_, i) => gpa(old.slice(0, i + 1).flatMap(t => t.list)).gpa)} format=${two} height=${96}/></${Card}>`}
    ${saved.length > 0 && html`<${Target} courses=${shown}/>`}
  </${Page}>${edit && html`<${CourseSheet} c=${edit} term=${byTerm(saved)[0]?.term || ''} onClose=${() => setEdit(null)}/>`}`;
}
function Gpa() {
  const courses = list('course'), g = shownGpa(courses, settings().gpa);
  return html`<${Card} title="Grades and GPA" icon="chart-line" cls="wide" to="school/grades">
    ${g.gpa == null ? html`<p class="quiet">Tap to put in your GPA and grades.</p>` : html`<${Gauge} value=${g.gpa} max=${4} size=${132} label="GPA out of 4"><b>${two(g.gpa)}</b><span>of 4.00</span></${Gauge}>`}
    <p class="quiet">${updatedText()}. Tap to update.</p></${Card}>`;
}
function Overview() {
  useStore(); const today = dayKey(), canvas = feed('canvas'), cal = feed('calendar');
  const all = schoolItems(canvas?.data?.events, cal?.data?.events, today), open = all.filter(x => !isDone(x));
  const names = [...new Set([...all.map(x => x.course), ...list('course').map(c => c.name)].filter(Boolean))].sort();
  const color = course => course ? HUES[names.indexOf(course) % HUES.length] : 'var(--ink-2)';
  return html`<${Page} title="School" back="more">
    ${(canvas?.data || cal?.data || all.length > 0) && html`<${Exams} open=${open}/><${Workload} all=${all} today=${today} color=${color}/>`}
    <${Semester} events=${cal?.data?.events} today=${today}/>
    <${Due} all=${all} color=${color} canvas=${canvas} cal=${cal}/>
    <${Gpa}/>
    <${Trends} title="Focus and studying" c="blue" keys=${['focus', 'studyHours', 'nerves']}/></${Page}>`;
}
export default function School({ arg }) { return arg === 'grades' ? html`<${Grades}/>` : html`<${Overview}/>`; }
