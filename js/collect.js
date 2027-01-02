// One screen in the reports with a few rotating questions. Each answer is saved where it belongs.
import { html, useState, useEffect, useRef, Icon, toast, buzz } from './ui.js';
import { useStore, list, get, add, put, patch, remove, feed, settings } from './store.js';
import { dayKey, addDays } from './logic.js';
import { habits, streakOf } from './data.js';
import { washDays } from './laundry-logic.js';
import { laundryFromPurchases, subscriptions, sameFilm, funPage } from './life.js';
import { byTerm, POINTS } from './school-logic.js';
import { schoolOn } from './report-logic.js';
import { COLLECT, pickCollect, planSave, askText, optionsOf } from './collect-logic.js';

let cache = null; globalThis.addEventListener?.('hq-change', () => { cache = null; });
/** Everything the questions look at, collected once per change. */
function context(day) {
  if (cache?.day === day) return cache;
  const txns = list('txn'), seen = {};
  for (const c of list('checkin')) for (const p of c.with || []) if (!seen[p] || c.day > seen[p]) seen[p] = c.day;
  return cache = { day, seen, askedBirthdays:new Set(list('checkin').map(c=>c.collectAbout?.birthday?.id).filter(Boolean)), studied:get('checkin:pm:'+day)?.studyHours>0, sameFilm, todos: list('todo'), movies: list('movie'), books: list('book'), readlogs: list('readlog'), people: list('person'), courses: list('course'), capsules: list('capsule'),
    funs: list('fun').map(f => ({ ...f, list: funPage(f.title)?.list })), habits: habits().map(h => { const { kept, total } = streakOf(h, day); return { ...h, kept, total }; }),
    washDays: washDays(list('laundry'), laundryFromPurchases(txns), day), gradesDay: settings().gradesDay, startDay: settings().startDay, wishes: list('wish'), schoolOn: schoolOn(day, feed('calendar')?.data?.events, feed('canvas')?.data?.events,settings().semester),
    subs: subscriptions(txns, day).items.map(s => ({ id: s.name, name: s.name })) };
}
const docId = (day, part) => `checkin:${part}:${day}`;
const history = () => list('checkin').filter(c => c.collectAsked).map(c => ({ day: c.day, part: c.part, asked: c.collectAsked, skipped: c.collectAsked.filter(id => !c.collectDone?.includes(id)) }));
/** Once shown, a day keeps its questions. A past day without any gets none. */
export function collectPicks(day, part, sections) {
  const doc = get(docId(day, part));
  if (doc?.collectAsked) return doc.collectAsked.flatMap(id => { const q = COLLECT.find(x => x.id === id), about = doc.collectAbout?.[id] || null; if(id==='topic' && !(doc.studyHours>0)) return []; return q && (about || !q.pool) ? [{ ...q, about }] : []; });
  return day === dayKey() ? pickCollect(context(day), history(), day, part, sections) : [];
}
const group = (rows, step, part) => part !== 'am' ? rows : step === 'ideas' ? rows.slice(0,2) : rows.slice(2);
export const collectAnswered = (day, part, step, rows) => group(rows, step, part).some(q => get(docId(day, part))?.collectDone?.includes(q.id));

const dropLast = (all, same) => { const i = all.findLastIndex(same); return i < 0 ? all : all.filter((_, j) => j !== i); };
/** Writes one step and returns how to take exactly that back. */
function write({ op, kind, id, data, field, item, line }) {
  if (op === 'add') { const made = add(kind, data); return () => remove(made); }
  if (op === 'put') { put(kind, id, data); return () => remove(id); }
  if (op === 'remove') return remove(id);
  if (op === 'push') { patch(id, { [field]: [...(get(id)?.[field] || []), item] }, kind); return () => get(id) && patch(id, { [field]: dropLast(get(id)[field] || [], x => x.t === item.t) }); }
  if (op === 'line') { patch(id, { [field]: [get(id)?.[field], line].filter(Boolean).join('\n') }, kind); return () => get(id) && patch(id, { [field]: dropLast((get(id)[field] || '').split('\n'), x => x === line).join('\n') }); }
  const was = get(id) || {}, old = Object.fromEntries(Object.keys(data).map(k => [k, was[k] ?? null])); patch(id, data, kind); return () => patch(id, old, kind);
}
function setDone(day, part, id, on) { const had = get(docId(day, part))?.collectDone || []; patch(docId(day, part), { day, part, collectDone: on ? [...new Set([...had, id])] : had.filter(x => x !== id) }, 'checkin'); }

function GradeCheck({day,part}) {
  const [editing,setEditing]=useState(false);
  const courses=byTerm(list('course'))[0]?.list || [];
  if(!courses.length) return null;
  const done=get(docId(day,part))?.collectDone?.includes('grade');
  const confirm=e=>{
    e.preventDefault();
    if(editing) for(const c of courses) {
      const form=e.currentTarget.elements;
      const percent=form.namedItem('pct-'+c.id).value;
      const grade=form.namedItem('letter-'+c.id).value;
      const delta={};
      if(percent!==String(c.percent??'')) delta.percent=percent===''?null:Number(percent);
      if(grade!==(c.grade||'')) delta.grade=grade;
      if(Object.keys(delta).length) patch(c.id,delta,'course');
    }
    patch('settings',{gradesDay:day},'settings');
    setDone(day,part,'grade',true); setEditing(false); buzz();
  };
  return html`<form class="rp-q cl-q" onSubmit=${confirm}>
    <p>${done && !editing?'Grades checked':'Are these grades accurate?'}</p>
    ${courses.map(c=>html`<div key=${c.id} class="grade-check"><b>${c.name}</b>
      ${editing?html`<div class="split"><input name=${'pct-'+c.id} type="number" inputmode="decimal" aria-label=${c.name+' percent'} placeholder="%" min="0" max="150" step="any" defaultValue=${c.percent??''}/>
      <select name=${'letter-'+c.id} aria-label=${c.name+' letter grade'}><option value="">No grade</option>${[...new Set([...Object.keys(POINTS),'P','S','W','I',c.grade].filter(Boolean))].map(g=>html`<option selected=${g===c.grade}>${g}</option>`)}</select></div>`
      :html`<span>${[c.percent!=null?c.percent+'%':'',c.grade].filter(Boolean).join(' · ')||'No grade'}</span>`}
    </div>`)}
    <div class="chips">${(!done||editing) && html`<button class="chip" type="submit">${editing?'Save grades':'Yes'}</button>`}
    <button class="chip" type="button" onClick=${()=>setEditing(!editing)}>${editing?'Cancel':'Edit grades'}</button></div>
  </form>`;
}

function ListPreview({id,day}) {
  const c=context(day);
  const items=({wish:c.wishes.filter(w=>!w.done).map(w=>w.title),movie:c.movies.filter(m=>!m.seen).map(m=>m.title),
    habit:c.habits.filter(h=>!h.archived).map(h=>h.name),fun:c.funs.map(f=>f.title),todo:c.todos.filter(t=>!t.done).map(t=>t.title)})[id];
  if(!items?.length) return null;
  const names=items.slice(0,4).join(' · ');
  return items.length<=4?html`<small>${names}</small>`:html`<details><summary>${names} · +${items.length-4}</summary><small>${items.slice(4).join(' · ')}</small></details>`;
}

export function PartnerIdea({person,day,type}){
  if(!person || get(docId(day,'am'))?.collectAsked?.includes('date')) return null;
  const q={...COLLECT.find(x=>x.id==='date'),id:'nextDate',text:'What would you like to do next time you see {name}?',about:{id:person.id,name:person.name}};
  return html`<${Ask} q=${q} day=${day} part="pm" type=${type}/>`;
}

function Ask({ q, day, part, type }) {
  const [text, setText] = useState(''), [added, setAdded] = useState([]), s = useRef({ v: '', mine: [] }).current;
  const label = askText(q, q.about), done = !!get(docId(day, part))?.collectDone?.includes(q.id), many = q.type === 'text', options = optionsOf(q, context(day));
  const show = () => setAdded([...s.mine]), typed = v => { s.v = v; setText(v); type?.(v); };
  const answer = (value, name = value) => {
    const plan = planSave(q, value, context(day)); if (plan.bad) { toast(plan.bad); return false; }
    const before = done && !s.mine.length, undo = plan.ops.map(write), one = { t: name }; setDone(day, part, q.id, true); s.mine.push(one); show(); buzz();
    const back = () => { undo.reverse().forEach(f => f()); s.mine = s.mine.filter(x => x !== one); if (!s.mine.length && !before) setDone(day, part, q.id, false); show(); };
    if (plan.dup) toast('Already there'); else if (plan.said) toast(plan.said, back); return true;
  };
  const commit = () => { const v = s.v.trim(); if (v && answer(v)) typed(''); };
  s.commit = commit;
  // Typed words are kept when he moves on or the phone locks without pressing Enter.
  useEffect(() => { const keep = () => s.commit(), hide = () => document.hidden && keep(); document.addEventListener('visibilitychange', hide); addEventListener('pagehide', keep); return () => { document.removeEventListener('visibilitychange', hide); removeEventListener('pagehide', keep); keep(); }; }, []);
  return html`<div class="rp-q cl-q"><p>${label}</p><${ListPreview} id=${q.id} day=${day}/>
    ${(added.length > 0 || done) && html`<ul class="cl-added">${(added.length ? added : [{ t: 'Saved' }]).map((x, i) => html`<li key=${i}><${Icon} n="check-circle" fill size=${16}/>${x.t}</li>`)}</ul>`}
    ${done && !many ? null : options ? html`<div class="chips" role="group" aria-label=${label}>${options.map(([v, t]) => html`<button type="button" class="chip" key=${v} onClick=${() => answer(v, t)}>${t}</button>`)}</div>`
      : html`<form class="cl-add" onSubmit=${e => { e.preventDefault(); commit(); }}><input type=${many ? 'text' : q.type} inputmode=${q.type === 'number' ? 'decimal' : null} step=${q.type === 'number' ? 'any' : null} max=${q.type === 'date' ? day : null} maxlength=${many ? 200 : null} enterkeyhint="done" aria-label=${label} placeholder=${done ? '+ another' : q.place} value=${text} onInput=${e => typed(e.target.value)} onBlur=${commit}/><button class="icon-btn" aria-label="Add" disabled=${!text.trim()}><${Icon} n="plus"/></button></form>`}</div>`;
}
/** `type` tells the report that something is being typed, so its button says Next. */
export function CollectStep({ day, part, type, ctx, step }) {
  useStore(); const rows = ctx.ideas.filter(q=>q.id!=='topic'||get(docId(day,part))?.studyHours>0);
  useEffect(() => { if (rows.length && !get(docId(day, part))?.collectAsked) patch(docId(day, part), { day, part, collectAsked: rows.map(q => q.id), collectAbout: Object.fromEntries(rows.filter(q => q.about).map(q => [q.id, q.about])) }, 'checkin'); }, []);
  return group(rows, step, part).map(q => q.id==='grade' ? html`<${GradeCheck} key="grade" day=${day} part=${part}/>` : html`<${Ask} key=${q.id} q=${q} day=${day} part=${part} type=${type}/>`);
}
