// Morning and night reports: one question per screen, saved as he goes, then the day on one page.
import { ScreenLog } from './screen.js';
import { duration, phoneUsage } from '../screen-logic.js';
import { html, useState, useEffect, useRef, useMemo, Icon, Card, Slider, LineChart, Gauge, Rings, Count, Ratio, Facts, go, buzz, burst, toast, num, money, shortDate, dayDate } from '../ui.js';
import { useStore, list, get, has, uid, add, put, patch, remove, feed, settings } from '../store.js';
import { dayKey, addDays, lastDays, toDate, daysBetween, checkId, isEnd, fmtTime } from '../logic.js';
import { movieList, funTitle } from '../life.js'; import { dayFacts, dayColor, dayWord, isDone, byDay, lastN, mean, water, sleepHours, minutes, steps as stepCounts, calories, spend, streakOf, startInfo } from '../data.js';
import { FEEL, habitColor, toggleHabit, eventsOn } from '../parts.js'; import { quoteFor } from '../quotes.js';
import { WeatherCard } from '../weather.js'; import { https, schoolItems } from '../school-logic.js';
import { findings } from '../insights.js'; import { Predictions } from '../trends.js'; import { reportDue, buys, restedScore, practiceFor, appFor } from '../report-logic.js'; import { PartnerIdea, CollectStep, collectAnswered, collectPicks } from '../collect.js'; import { gather } from '../gather.js'; import { initials } from '../people-logic.js';
import { washes } from './laundry.js';
import { ratingName, changesFor, washReminder, readingFor, bodyRating, bodyFor, moralFor, parseArg, echoFor, stepsFor, resumeStep, stepAnswered, filled, QUESTIONS, TITLES, deepFor, lookBack, usualSpend, nudges, betterDays, rateable, followups, peopleFor, lastScores, examsFor, examReply, schoolOn, crumblFor, memories, counts, ratingsOf, rankIn, rankText, surprises, pickSurprise, TAGS, RETIRED } from '../report-logic.js';

const CLOSE = [['smiley-sad', 'Distant'], ['smiley-nervous', 'A bit off'], ['smiley-meh', 'Okay'], ['smiley', 'Close'], ['heart', 'Tight']];
/** Word for a 0 to 10 answer. */
const words = set => set.map(x => x[1]), word = (set, v) => set[Math.round(v / 10 * (set.length - 1))];
export const longDay = d => toDate(d).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
const nowIso = () => new Date().toISOString();
const ratings = () => ratingsOf(list('checkin'), settings().startDay, dayKey());
const hoursMap = () => new Map([...byDay('checkin', c => c.hours), ...sleepHours()]);

/** Typed things are saved after a pause, and always when the screen closes or the phone locks. */
function useDraft(value, commit) {
  const [v, set] = useState(value), s = useRef({ dirty: false }).current; s.commit = commit;
  const flush = () => { clearTimeout(s.timer); if (s.dirty) { s.dirty = false; s.commit(s.v); } };
  const change = (x, wait) => { s.v = x; s.dirty = true; set(x); clearTimeout(s.timer); if (wait) s.timer = setTimeout(flush, wait); };
  useEffect(() => { const hide = () => document.hidden && flush(); document.addEventListener('visibilitychange', hide); addEventListener('pagehide', flush); return () => { document.removeEventListener('visibilitychange', hide); removeEventListener('pagehide', flush); flush(); }; }, []);
  useEffect(() => { if (!s.dirty) set(value); }, [value]);
  return [v, change, flush, set];
}
function Write({ value, onSave, onType, place, label, rows = 4 }) {
  const [v, change, flush] = useDraft(value || '', onSave);
  return html`<textarea class="rp-write" rows=${rows} aria-label=${label} placeholder=${place} value=${v} onInput=${e => { change(e.target.value, 1500); onType?.(e.target.value); }} onBlur=${flush}></textarea>`;
}
const BriefStep = ({ day }) => html`<${DayReport} day=${day} part="am" brief/>`;
function ExamStep({ day, doc, save, ctx, type }) {
  return ctx.exams.map(x => { const mine = doc?.exams?.find(e => e.title === x.title), keep = p => { const all = get('checkin:pm:' + day)?.exams || [], old = all.find(e => e.title === x.title); save({ exams: [...all.filter(e => e !== old), { ...x, ...old, ...p }] }); };
    return html`<section class="card c-violet rp-exam" key=${x.title}><b>${x.title}</b><${Slider} label=${`How ${x.title} felt`} words=${words(FEEL)} value=${mine?.feel} onChange=${v => keep({ feel: v })}/><${Write} rows=${2} label=${`How ${x.title} went`} place="Notes" value=${mine?.note} onSave=${v => keep({ note: v })} onType=${type}/></section>`; });
}
function MetStep({ doc, save, type }) {
  return html`<div class="rp-did rp-two" role="group" aria-label="Met or talked to someone new">${[['yes', 'check-circle', 'Yes'], ['no', 'circle', 'No']].map(([k, i, t]) => html`<button key=${k} aria-pressed=${doc?.newPeople === k} style=${`--day:var(--c)`} onClick=${() => { buzz(); save({ newPeople: doc?.newPeople === k ? null : k }); }}><${Icon} n=${i} fill size=${24}/>${t}</button>`)}</div>
    ${doc?.newPeople === 'yes' && html`<${Write} rows=${2} label="How it went" place="How did it go?" value=${doc?.newPeopleNote} onSave=${v => save({ newPeopleNote: v })} onType=${type}/>`}`;
}
function JournalStep({ day, doc, save, type }) {
  return html`<${Write} rows=${4} label="Your own words" place="Optional" value=${doc?.journal} onSave=${v => save({ journal: v })} onType=${type}/><${Memories} day=${day}/>`;
}

const TRACK = `linear-gradient(90deg,${[1, 20, 40, 60, 80, 100].map(dayColor).join()})`;
function RatingStep({ day, doc, save, setLive }) {
  const all = ratings(), avg = mean([...all].filter(([d]) => d !== day).map(x => x[1])), yesterday = get('checkin:pm:' + addDays(day, -1))?.rating, [r, change, flush] = useDraft(doc?.rating ?? null, v => save({ rating: v })), at = r ?? Math.round(avg ?? 50);
  const to = v => { const n = Math.max(1, Math.min(100, v)); if (r == null || dayWord(n) !== dayWord(r)) buzz(); change(n); setLive(n); };
  return html`<div class="rp-rate" aria-hidden="true"><b class=${r == null ? 'dim' : ''}>${r ?? '--'}</b><span>${r == null ? 'Slide to rate' : dayWord(r)}</span></div>
    <div class="rp-slide"><div class="rp-track">${avg != null && html`<i style=${`left:calc(18px + (100% - 36px) * ${(avg - 1) / 99})`}><small>avg ${num(avg)}</small></i>`}<input type="range" min="1" max="100" step="1" style=${`--track:${TRACK}`} class=${r == null ? 'unset' : ''} aria-label="How good today was" aria-valuetext=${r == null ? 'Not rated yet' : `${r}, ${dayWord(r)}`} value=${at} onInput=${e => to(+e.target.value)} onChange=${flush} onClick=${e => { if (r == null) { to(+e.target.value); flush(); } }}/></div>
    <div class="rp-fine"><button aria-label="One less" onClick=${() => { to(at - 1); flush(); }}><${Icon} n="minus" size=${20}/></button><span>${yesterday != null ? `Yesterday ${yesterday}` : '1 to 100'}</span><button aria-label="One more" onClick=${() => { to(at + 1); flush(); }}><${Icon} n="plus" size=${20}/></button></div></div>`;
}
function HabitStep({ day, ctx }) { const hs = ctx.habits, n = hs.filter(h => isDone(day, h.id)).length;
  return html`<p class="rp-fact"><b><${Ratio} v=${`${n}/${hs.length}`}/></b> done</p><div class="habits rp-habits">${hs.map(h => { const on = isDone(day, h.id); return html`<button key=${h.id} class=${`habit c-${habitColor(h)}${on ? ' done' : ''}`} aria-pressed=${on} onClick=${e => toggleHabit(h, day, e.currentTarget)}><div class="top"><${Icon} n=${h.icon} fill size=${22}/>${on && html`<${Icon} n="check-circle" fill size=${19} cls="tick"/>`}</div><span>${h.name}</span></button>`; })}</div>`; }
function PeopleStep({ day, ctx }) {
  const last = lastScores(list('relation'), addDays(day, -1));
  return html`${ctx.people.map(p => { const v = get(`relation:${day}:${p.id}`)?.score, was = last.get(p.id); return html`<section class="card c-pink rp-person" key=${p.id}><header><span class="rp-face" aria-hidden="true">${initials(p.name)}</span><div><b>${p.name}</b><small>${was && was.day < day ? html`<${Ratio} v=${`${num(was.score, 1)}/10`}/> ${dayDate(was.day)}${v == null ? '' : ` · ${v > was.score ? '+' : ''}${num(v - was.score, 1)}`}` : p.group || ''}</small></div></header><${Slider} label=${`Relationship score for ${p.name}`} words=${words(CLOSE)} value=${v} prefill=${was?.score} onChange=${s => put('relation', `relation:${day}:${p.id}`, { day, person: p.id, score: s })}/></section>`; })}`;
}
const dataFor = () => ({ books: list('book'), movies: movieList(list('movie')), workouts: list('workout'), txns: list('txn'), funlogs: list('funlog'), funs: list('fun').map(f => ({ ...f, title: funTitle(f.title) })), events: feed('calendar')?.data?.events || [], checkins: list('checkin') });
const personName = id => get(id)?.name;
function saveRating(x, day, p) {
  if (x.kind === 'event') { const all = get('checkin:pm:' + day)?.events || []; return patch('checkin:pm:' + day, { day, part: 'pm', events: [...all.filter(e => e.title !== x.title), { title: x.title, rating: p.value }] }, 'checkin'); }
  if (!has(x.id)) return;
  if ('thoughts' in p) return patch(x.id, p);
  const [field, v] = { book: ['rating', p.value], movie: ['stars', p.value / 2], workout: ['feel', p.value], txn: ['worth', p.value], fun: ['rating', p.value] }[x.kind];
  patch(x.id, { [field]: v });
}
const FOLLOW_ICON = { book: 'book-open', movie: 'film-slate', event: 'calendar-blank', workout: 'person-simple-run', txn: 'credit-card', fun: 'sparkle' };
function FollowStep({ ctx, type }) {
  const now = new Map(rateable(dataFor(), ctx.fday).map(x => [x.key, x]));
  return ctx.follow.map(f => { const x = now.get(f.key) || f; return html`<section class="card c-violet rp-exam" key=${x.key}><b><${Icon} n=${FOLLOW_ICON[x.kind]} fill size=${16}/> ${x.title}</b><p class="quiet">${x.ask}</p><${Slider} label=${`${x.title}: ${x.ask}`} value=${x.value} onChange=${v => saveRating(x, ctx.fday, { value: v })}/>${(x.kind === 'book' || x.kind === 'movie') && html`<${Write} rows=${2} label=${`Thoughts on ${x.title}`} place="Your thoughts" value=${x.thoughts} onSave=${v => saveRating(x, ctx.fday, { thoughts: v })} onType=${type}/>`}</section>`; });
}

function Chips({ options, on, pick, label }) { return html`<div class="chips" role="group" aria-label=${label}>${options.map(([v, t]) => html`<button type="button" key=${v} class="chip" aria-pressed=${on(v)} onClick=${() => { buzz(); pick(v); }}>${t}</button>`)}</div>`; }
const peopleChips = ctx => ctx.people.map(p => [p.id, p.name]);
function Plans({ doc, type, save, day }) {
  const plans = doc?.top3 || [], [count, setCount] = useState(1);
  const have = new Set(list('todo').filter(t => !t.done).map(t => t.title.trim().toLowerCase()));
  const left = plans.map(t => (t || '').trim()).filter(t => t && !have.has(t.toLowerCase()));
  const keep = (i, v) => {
    const top3 = [...(get('checkin:am:' + day)?.top3 || [])];
    while (top3.length < i) top3.push('');
    const previous = top3[i];
    top3[i] = v.trim();
    const pm = get('checkin:pm:' + day);
    if (previous !== top3[i] && pm?.top3Done?.[i]) {
      const top3Done = [...pm.top3Done]; top3Done[i] = false;
      patch(pm.id, { top3Done }, 'checkin');
    }
    while (top3.length && !top3.at(-1)) top3.pop();
    save({ top3, plan: top3.find(filled) || '', ...(!top3.length ? { startWhen: null } : {}) });
  };
  return html`${Array.from({ length: Math.max(count, plans.length + 1) }, (_, i) => html`
    <${Write} key=${i} rows=${1} label=${'Plan ' + (i + 1)} place=${i ? 'Add another' : 'First thing'} value=${plans[i]}
      onSave=${v => keep(i, v)} onType=${v => { type(v); if (v.trim()) setCount(n => Math.max(n, i + 2)); }}/>`)}
    ${left.length > 0 && html`<button class="chip rp-todo" onClick=${() => { buzz(); const ids = left.map(title => add('todo', { title })); toast('Added to your to-dos', () => ids.forEach(remove)); }}><${Icon} n="list-checks" fill size=${18}/>Add to to-dos</button>`}`;
}
/** The control for one row of QUESTIONS, or nothing when it does not apply today. */
function AppChoice({day,record,doc,save}){
  const choice=doc?.appChoice || appFor(day,record?.apps||[],list('checkin'));
  useEffect(()=>{if(choice && !doc?.appChoice) save({appChoice:{name:choice.name,minutes:choice.minutes}});},[choice?.name]);
  if(!choice) return null;
  const label='How much time would you like to spend on '+choice.name+' tomorrow?';
  return html`<div class="rp-q"><p>${label}</p><small>Today · ${duration(choice.minutes)}</small>
    <${Chips} label=${label} options=${['Less','Same','More'].map(x=>[x,x])} on=${x=>choice.answer===x} pick=${x=>save({appChoice:{...choice,answer:choice.answer===x?null:x}})}/></div>`;
}

function PracticeStep({ctx,doc,day,save,type}){
  useEffect(()=>{
    const asked=new Set(doc?.practiceAsked||[]);
    if(ctx.practice.some(x=>!asked.has(x.activity))) save({practiceAsked:[...new Set([...asked,...ctx.practice.map(x=>x.activity)])]});
  },[]);
  const update=(activity,text)=>{
    const notes=(get('checkin:pm:'+day)?.practiceNotes||[]).filter(x=>x.activity!==activity);
    if(text.trim()) notes.push({activity,text:text.trim()});
    save({practiceNotes:notes});
  };
  return ctx.practice.map(({activity,previous})=>{
    const label='What part of '+activity+' would you work on next?';
    return html`<div key=${activity} class="rp-q"><p>${label}</p>
      ${previous && html`<small>Last time · ${dayDate(previous.day)}</small><div style="overflow-wrap:anywhere">${previous.text}</div>`}
      <${Write} rows=${2} label=${label} place="Optional" value=${doc?.practiceNotes?.find(x=>x.activity===activity)?.text}
        onSave=${text=>update(activity,text)} onType=${type}/></div>`;
  });
}

function PhoneLog({day,doc,save}) {
  const [open,set]=useState(false), record=get('screen:'+day)??phoneUsage(list('phoneEvents'),list('visitFix')).get(day);
  return html`<button class="chip" onClick=${()=>{buzz();set(true);}}>${record?(record.auto?'Tracked est. · ':'Screen Time · ')+duration(record.minutes):'Log screen time'} · ${dayDate(day)}</button>
    <${AppChoice} day=${day} record=${record} doc=${doc} save=${save}/>
    ${open && html`<${ScreenLog} day=${day} close=${()=>set(false)}/>`}`;
}
function Question({ q, day, doc, save, ctx, type }) {
  const am = q.part==='pm' ? get('checkin:am:'+day)||{} : {};
  const v = q.id==='rested' ? restedScore(doc) : doc?.[q.id];
  if (!ctx.due.includes(q.id) && !filled(v)) return null;
  if (q.id==='realistic' && !filled(doc?.top3) && v==null) return null;
  if (q.gate==='company' && !doc?.with?.length) return null;
  if ((q.id==='challenge'||q.gate==='study') && !(doc?.studyHours>0)) return null;
  if (q.id==='livedValues' && !list('moral').length) return null;
  if (q.gate==='spent' && !ctx.orders.length) return null;
  const specific=['worthToday','spendRegret'].includes(q.id);
  const order=specific ? (doc?.purchaseId ? ctx.orders.find(t=>t.id===doc.purchaseId) : ctx.orders[0]) : null;
  if (specific && (!order || !ctx.due.includes(q.id))) return null;
  const set=x=>save({[q.id]:x,...(order?{purchaseId:order.id}:{})});
  const tap=x=>set(v===x?null:x), many=x=>set(v?.includes(x)?v.filter(y=>y!==x):[...(v||[]),x]);
  let label=q.label, body=null;
  if (order) label=q.label.replace('this purchase','your '+money(order.amount,true)+' purchase'+(order.note?' at '+order.note:order.category?' for '+order.category:''));
  if (q.max === 100) label += ' (1–100)';
  if (q.type === 'scale') body = html`<${Slider} label=${q.short} min=${q.max === 100 ? 1 : 0} max=${q.max || 10} step=${q.max === 100 ? 1 : .1} words=${q.words} value=${v} onChange=${set}/>`;
  else if (q.type==='minutes') body=html`<${Slider} label=${q.short} value=${v} min=${0} max=${1440} step=${15} format=${duration} onChange=${set}/>`;
  else if (q.type === 'choice') { body = html`<${Chips} label=${q.label} options=${q.options} on=${x => v === x} pick=${tap}/>`; }
  else if (q.type === 'mg') body = html`<${MgField} v=${v} set=${set} type=${type}/>`;
  else if (q.type === 'tags') body = html`<${Chips} label=${q.label} options=${TAGS} on=${x => !!v?.includes(x)} pick=${many}/>`;
  else if (q.type === 'text') body = html`<${Write} rows=${1} label=${q.short} place=${q.place} value=${v} onSave=${set} onType=${type}/>`;
  else if (q.type === 'top3') body = html`<${Plans} day=${day} doc=${doc} save=${save} type=${type}/>`;
  else if (q.type === 'people') { if (!ctx.people.length) return null; body = html`<${Chips} label=${q.label} options=${peopleChips(ctx)} on=${x => !!v?.includes(x)} pick=${many}/>`; }
  else if (q.type === 'top3done') { const items = lookBack(am, doc).items; if (!items.length) return null; const done = am.top3.map((_, i) => !!v?.[i]);
    body = html`<${Chips} label=${label} options=${items.map(x => [x.i, x.text])} on=${i => done[i]} pick=${i => set(done.map((d, k) => k === i ? !d : d))}/>`; }
  else if (q.type === 'met') body = html`<${MetStep} doc=${doc} save=${save} type=${type}/>`;
  else if (q.type === 'deep') { label = v?.q || deepFor(day,list('checkin')); body = html`<${Write} rows=${2} label=${label} place="Optional" value=${v?.a} onSave=${a => set({ q: label, a })} onType=${type}/>`; }
  return html`<div class="rp-q">${order && html`<small>${dayDate(day)}</small>`}<p>${label}</p>
    ${q.id==='livedValues' && html`<div class="rp-items">${list('moral').map(x=>html`<div key=${x.id}>${x.title}</div>`)}</div>`}
    ${q.id==='rested' && doc?.rested==null && v!=null && html`<small>${doc.feel!=null && doc.energy!=null?'Average of sleep and energy':'From your earlier rating'}</small>`}
    ${q.id==='impulseBuy' && html`<div class="rp-items">${ctx.orders.map(t=>html`<div>${t.note||t.category} · ${money(t.amount,true)}</div>`)}</div>`}
    ${body}${q.id==='scrollMood' && html`<${PhoneLog} day=${day} doc=${doc} save=${save}/>`}</div>
    ${q.id==='with' && html`<${PartnerIdea} person=${ctx.people.find(p=>p.special && v?.includes(p.id))} day=${day} type=${type}/>`}`;
}
const ThemeStep = props => QUESTIONS.filter(q => q.part === props.part && q.theme === props.step).map(q => html`<${Question} key=${q.id} q=${q} ...${props}/>`);

function Logged({ m }) { return html`<div class="rp-moment"><${Icon} n=${m.good ? 'thumbs-up' : 'thumbs-down'} fill size=${18} cls=${m.good ? 'up' : 'down'}/><${Write} rows=${1} label="Edit this" value=${m.text} onSave=${t => t.trim() && has(m.id) && patch(m.id, { text: t }, 'moment')}/><button class="icon-btn" aria-label=${`Remove ${m.text}`} onClick=${() => { buzz(); toast('Removed', remove(m.id)); }}><${Icon} n="x" size=${16}/></button></div>`; }
const MomentStep = good => ({ day, type }) => {
  const mine = list('moment').filter(m => m.day === day && !!m.good === good).sort((a, b) => a.at < b.at ? -1 : 1), [t, change, flush, set] = useDraft('', v => { if (v.trim()) add('moment', { day, good, text: v.trim(), at: nowIso() }); set(''); });
  return html`${mine.map(m => html`<${Logged} key=${m.id} m=${m}/>`)}<form class="rp-add" onSubmit=${e => { e.preventDefault(); if (!t.trim()) return; buzz(); flush(); type(''); }}><textarea class="rp-write" rows=${2} aria-label=${good ? 'A good thing' : 'A bad thing'} placeholder=${mine.length ? 'Another one' : 'In your own words'} value=${t} onInput=${e => { change(e.target.value); type(e.target.value); }}></textarea><button class="btn soft" disabled=${!t.trim()}><${Icon} n="plus" size=${17}/>Add</button></form>`;
};

const GoodThing = MomentStep(true), BadThing = MomentStep(false);
/** Why the day was good or bad, in his own words. */
const LiftStep = props => html`<small>Review both lists. Add anything you missed.</small><div class="rp-q"><p>What went well, even briefly?</p><${GoodThing} ...${props}/></div><div class="rp-q"><p>What was hard?</p><${BadThing} ...${props}/></div>`;
/** Something he wrote days ago, with everything he said about it since. */
function EchoStep({ day, doc, save, ctx, type }) {
  const m = get(ctx.echo.id) || ctx.echo, ups = m.updates || [], n = daysBetween(m.day, day);
  useEffect(() => { if (doc?.echo !== m.id) save({ echo: m.id }); }, []);
  return html`<div class="rp-q"><p>${n} days ago you said</p><figure class="quote"><blockquote><p>${m.text}</p></blockquote></figure>${ups.filter(u => u.day !== day).map(u => html`<p class="quiet" key=${u.day}>${dayDate(u.day)}: ${u.text}</p>`)}<p>How do you feel about it now?</p><${Write} rows=${3} label="How you feel about it now" place="In your own words" value=${ups.find(u => u.day === day)?.text} onSave=${t => patch(m.id, { updates: [...(get(m.id)?.updates || []).filter(u => u.day !== day), ...(t.trim() ? [{ day, text: t.trim() }] : [])] }, 'moment')} onType=${type}/></div>`;
}
/** Caffeine in milligrams, with the usual drinks as shortcuts. */
function MgField({ v, set, type }) {
  const [t, change, flush] = useDraft(v ?? '', x => set(x === '' ? null : Math.max(0, Math.min(2000, Math.round(+x) || 0))));
  return html`<div style="display:flex;align-items:center;gap:8px"><input type="number" inputmode="numeric" min="0" max="2000" step="5" placeholder="0" aria-label="Caffeine in milligrams" value=${t} onInput=${e => { change(e.target.value, 1200); type(e.target.value); }} onBlur=${flush}/><b>mg</b></div><${Chips} label="Usual drinks" options=${[[0, 'None'], [35, 'Soda 35 mg'], [95, 'Coffee 95 mg'], [160, 'Energy drink 160 mg']]} on=${x => v === x} pick=${x => { set(x); type(String(x)); }}/>`;
}
function BodyStep(props) {
  const { ctx, doc, save, part } = props, { ask, open } = ctx.body;
  const entries = doc?.symptoms || [], [name, setName, flush, reset] = useDraft(doc?.bodyDraft || '', bodyDraft => save({ bodyDraft }));
  const items = [...entries.filter(e => !open.some(x => x.id === e.id)), ...open];
  const rate = (item, rating) => {
    const { id, name, newIssue } = item;
    const entry = { id, name, rating: bodyRating(newIssue, rating), newIssue: !!newIssue };
    save({ symptoms: [...entries.filter(e => e.id !== id), entry], ...(ask && newIssue ? { bodyAsked: true, bodyDraft: '' } : {}) });
  };
  const title = name.trim(), duplicate = items.some(x => x.name.toLowerCase() === title.toLowerCase());
  const words = ['None', 'Mild', 'Moderate', 'Strong', 'Severe'];
  const added = entries.some(e => e.newIssue);
  return html`
    ${ask && html`<div class="rp-q">
      <p>${added ? 'Anything else?' : open.length ? 'Does anything new hurt or bother you?' : 'Does anything hurt or bother you?'}</p>
      ${!added && !title && html`<div class="chips"><button class="chip" aria-pressed=${!!doc?.bodyAsked} onClick=${() => { buzz(); save({ bodyAsked: !doc?.bodyAsked }); }}>Nothing</button></div>`}
      ${(!doc?.bodyAsked || added || title) && html`<input aria-label="New body issue" placeholder=${added ? 'Add another' : 'Soreness, congestion…'} value=${name} onInput=${e => setName(e.target.value, 1200)} onBlur=${flush}/>`}
      ${duplicate ? html`<small>Already listed</small>` : title && html`<p>How much does it bother you?</p><small>0–10</small><${Slider} label="Discomfort" words=${words} onChange=${n => {
        flush(); rate({ id: uid(), name: title, newIssue: true }, n); reset('');
      }}/>`}
    </div>`}
    ${items.map(x => {
      const answer = entries.find(e => e.id === x.id), gone = answer?.rating === null;
      return html`<div class="rp-q" key=${x.id}>
        <p>${x.newIssue ? x.name : 'How much does ' + x.name + ' bother you now?'}</p>
        ${gone ? html`<div class="chips"><button class="chip" aria-pressed="true" onClick=${() => {
          buzz(); save({ symptoms: entries.filter(e => e.id !== x.id) });
        }}>Gone · Undo</button></div>` : html`
          <small>${x.newIssue ? '0–10' : '0 = Gone · 10 = Severe'}</small>
          <${Slider} label=${x.name} words=${words} value=${answer?.rating} onChange=${n => rate(x, n)}/>`}
      </div>`;
    })}
    ${part === 'am' && html`<${ThemeStep} ...${props}/>`}`;
}

function AddItem({ kind, label, day, part }) {
  const [text, set] = useState('');
  const field = kind === 'person' ? 'name' : 'title';
  const submit = e => {
    e.preventDefault(); buzz();
    const value = text.trim();
    if (!value) return;
    const norm = s => s.trim().toLowerCase().replace(/\s+/g, ' ');
    if (list(kind).some(x => !x.done && norm(x[field] || '') === norm(value))) return toast('Already on your list');
    add(kind, { [field]: value, fromReport: day + part });
    set(''); toast('Added');
  };
  return html`<form class="rp-capture" onSubmit=${submit}><input class="rp-write" aria-label=${label} placeholder=${label} value=${text} onInput=${e => set(e.target.value)}/><button class="btn" disabled=${!text.trim()}>Add</button></form>`;
}

function Relationships(props) {
  const people = peopleFor(list('person'));
  return html`<div class="rp-q"><p>How close do you feel?</p>
    <${PeopleStep} day=${props.day} ctx=${{ people }}/>
    <${AddItem} ...${props} kind="person" label="Add a person or group"/></div>`;
}

function Values(props) {
  const values = list('moral');
  return html`<div class="rp-q"><p>Anything to add to your morals?</p>
    <${AddItem} ...${props} kind="moral" label="New moral"/>
    <div class="rp-items">${values.map(x => html`<div key=${x.id}>${x.title}</div>`)}</div></div>
    ${values.length > 0 && html`<${ThemeStep} ...${props}/>`}`;
}

function ReadingStep({ ctx, day, part, doc, save, type }) {
  return ctx.reading.map(b => {
    const snap = doc?.bookNotes?.[b.id] || { page: b.page };
    const update = change => {
      const notes = get('checkin:' + part + ':' + day)?.bookNotes || {};
      save({ bookNotes: { ...notes, [b.id]: { ...(notes[b.id] || snap), ...change } } });
    };
    return html`<section key=${b.id} class="rp-q"><p>${b.title} · Page ${snap.page}</p>
      <${Slider} label=${'Enjoying ' + b.title} words=${['Not for me', 'Slow', 'Okay', 'Really good', 'Love it']} value=${snap.score} onChange=${score => update({ score })}/>
      <${Write} rows=${2} label="Reading thoughts" place="What do you think so far?" value=${snap.note} onType=${type} onSave=${note => update({ note })}/></section>`;
  });
}

const SCREEN = { practice: PracticeStep, relationships: Relationships, extraIdeas: CollectStep, values: Values, reading: ReadingStep, body: BodyStep, brief: BriefStep, lift: LiftStep, echo: EchoStep, rating: RatingStep, exam: ExamStep, follow: FollowStep, habits: HabitStep, ideas: CollectStep, journal: JournalStep };
const answered = (id, { part, day, doc, ctx }) => { const of = good => list('moment').some(m => m.day === day && !!m.good === good), any = hs => hs.some(h => isDone(day, h.id));
  if (id === 'practice') return !!doc?.practiceNotes?.length;
  if (id === 'reading') return Object.values(doc?.bookNotes || {}).some(x => x.score != null || x.note?.trim());
  if (id === 'values' && list('moral').some(x => x.fromReport === day + part)) return true;
  return id === 'brief' ? true : id === 'habits' ? any(ctx.habits) : ['ideas','extraIdeas'].includes(id) ? collectAnswered(day, part, id, ctx.ideas) : id === 'relationships' && list('person').some(p => has(`relation:${day}:${p.id}`)) ? true : id === 'lift' ? of(true) || of(false) : id === 'echo' ? !!get(ctx.echo.id)?.updates?.some(u => u.day === day) : id === 'follow' ? rateable(dataFor(), ctx.fday).some(x => x.value != null && ctx.follow.some(f => f.key === x.key)) : stepAnswered(part, id, doc); };

function Flow({ part, day, edit }) {
  useStore(); const id = `checkin:${part}:${day}`, doc = get(id), key = `${part}/${day}/`, body = useRef(), beat = useRef(), from = useRef(null);
  // Fixed when it opens, so answering something never removes the screen he is on.
  const [ctx] = useState(() => { const f = dayFacts(day), am = f.am || {}, prev = addDays(day, -1), fday = part === 'pm' ? day : prev;
    // Set on the first save and kept, so reopening asks the same things.
    const events = feed('calendar')?.data?.events, canvas = feed('canvas')?.data?.events;
    const check = bodyFor(list('checkin'), day, part);
    const start = startInfo();
    const missed = part === 'am' && !get('checkin:pm:' + prev)?.doneAt && (start.before || prev >= start.start);
    const reading = readingFor(list('book'), list('checkin'), day, part, dayKey());
    const school = schoolOn(day, events, canvas, settings().semester);
    const orders=list('txn').filter(t=>t.day===day && buys(t)).sort((a,b)=>b.amount-a.amount);
    const practice=part==='pm'?practiceFor(day,list('workout'),list('checkin')):[];
    const due = reportDue(part,day,list('checkin'),{
      term:school, study:true, company:!!list('person').length, workout:!!f.workouts.length,
      spent:!!orders.length, values:!!list('moral').length
    });
    const c = { orders, practice, reading, body: check, fday, due, school, follow: part === 'am' ? followups(dataFor(), fday).filter(x => x.kind === 'book' || (missed && x.kind !== 'fun')) : edit ? rateable(dataFor(), fday).slice(0, 5) : followups(dataFor(), fday), habits: [...new Set([...f.p.due.filter(isEnd), ...f.p.now])], people: peopleFor(list('person')), exams: examsFor(day, canvas, events, list('checkin')) };
    if (due.some(id=>['worthToday','spendRegret'].includes(id))) c.follow=c.follow.filter(x=>x.kind!=='txn');
    const echo = part === 'pm' ? echoFor(list('moment'), list('checkin').filter(x => x.part === 'pm'), day) : null;
    const options = { practice:practice.length, reading: reading.length, body: check.ask || check.open.length || doc?.symptoms?.length, due, follow: c.follow.length, end: c.habits.length, exam: c.exams.length, echo: !!echo, top3: filled(am.top3), };
    const base = stepsFor(part, options);
    const ideas = collectPicks(day, part, base.length).filter(q=>part==='am'||q.id!=='date');
    return { ...c, echo, ideas, steps: stepsFor(part, { ...options, ideas: ideas.length }) };
  });
  const [i, setI] = useState(() => { const s = localStorage.getItem('hq-report') || ''; const index = resumeStep(ctx.steps, doc, s.startsWith(key) ? s.slice(key.length) : null, part);
    if (edit) return 0;
    if (part === 'pm' && !doc?.doneAt && !doc?.reviewedMoments && index > ctx.steps.indexOf('lift')) return ctx.steps.indexOf('lift');
    return index; });
  const [dir, setDir] = useState(1), [typed, setTyped] = useState(false), [live, setLive] = useState(null), [view, setView] = useState(null), n = ctx.steps.length, step = ctx.steps[i], end = i >= n;
  const save = p => patch(id, { day, part, asked: ctx.due, ...p }, 'checkin');
  const move = to => { clearTimeout(beat.current); const k = Math.max(0, Math.min(n, to)); if (k === i) return;
    if (k > i && [...body.current.querySelectorAll('.rp-capture input')].some(x => x.value.trim())) return toast('Tap Add or clear the text');
    if (step === 'body' && k > i && body.current.querySelector('input[aria-label="New body issue"]')?.value.trim()) return toast('Rate it or clear the name');
    if (step === 'lift' && k > i) save({ reviewedMoments:true });
    if (step === 'body' && k > i && ctx.body.ask && !doc?.bodyAsked) save({ bodyAsked: true });
    setDir(k > i ? 1 : -1); setTyped(false); setLive(null); setI(k); localStorage.setItem('hq-report', key + (ctx.steps[k] || 'report')); };
  const close = () => { clearTimeout(beat.current); buzz(); go(day === dayKey() ? 'today' : 'journal'); };
  const finish = e => { buzz(); const old = doc?.doneAt; if (!old) save({ doneAt: nowIso(), surprise: surpriseFor(day, part)?.id || null }); localStorage.removeItem('hq-report'); if (old) return close(); burst(e.currentTarget, tone == null ? 'var(--gold)' : dayColor(tone)); beat.current = setTimeout(close, 620); };
  useEffect(() => () => clearTimeout(beat.current), []);
  useEffect(() => { body.current?.scrollTo(0, 0); body.current?.querySelector('h1')?.focus({ preventScroll: true }); }, [i]);
  useEffect(() => { const esc = e => e.key === 'Escape' && !document.querySelector('dialog[open]') && close(); addEventListener('keydown', esc); return () => removeEventListener('keydown', esc); });
  // The keyboard covers fixed screens on iPhones, so shrink to the part that is still visible.
  useEffect(() => { const v = window.visualViewport; if (!v) return; const f = () => setView(innerHeight - v.height > 120 ? `height:${v.height}px;top:${v.offsetTop}px;bottom:auto;` : null); v.addEventListener('resize', f); v.addEventListener('scroll', f); return () => { v.removeEventListener('resize', f); v.removeEventListener('scroll', f); }; }, []);
  const swipe = { onTouchStart: e => { from.current = e.touches.length > 1 || e.target.closest('input,textarea,.chart') ? null : [e.touches[0].clientX, e.touches[0].clientY]; }, onTouchEnd: e => { const a = from.current; from.current = null; if (!a) return; const x = e.changedTouches[0].clientX - a[0], y = e.changedTouches[0].clientY - a[1]; if (Math.abs(x) > 60 && Math.abs(x) > Math.abs(y) * 1.8) move(i + (x < 0 ? 1 : -1)); } };
  const tone = part === 'pm' ? live ?? doc?.rating : null, ask = TITLES[part][step], Step = SCREEN[step] || ThemeStep, ok = typed || live != null || (!end && answered(step, { part, day, doc, ctx })), type = v => setTyped(filled(v) && v !== '');
  return html`<div class=${`rp c-${part === 'am' ? 'orange' : 'violet'}`} role="dialog" aria-modal="true" aria-label=${part === 'am' ? 'Morning report' : 'Night report'} style=${`${view || ''}--day:${tone == null ? 'var(--c)' : dayColor(tone)}`}>
    <header class="rp-top"><div class="rp-seg" role="progressbar" aria-label="Progress" aria-valuemin="0" aria-valuemax=${n} aria-valuenow=${Math.min(i, n)}>${ctx.steps.map((s, k) => html`<i key=${s} class=${k < i ? 'on' : k === i ? 'at' : ''}></i>`)}</div>
      <div><span><${Icon} n=${part === 'am' ? 'sun-horizon' : 'moon-stars'} fill size=${17}/>${day === dayKey() ? part === 'am' ? 'Morning' : 'Tonight' : dayDate(day)}${end ? '' : `, ${i + 1} of ${n}`}</span><button class="icon-btn" aria-label="Close and keep answers" onClick=${close}><${Icon} n="x"/></button></div></header>
    <div class="rp-body" ref=${body} ...${swipe}>${end ? html`<div class="rp-step rp-end" key="end"><h1 tabindex="-1">${part === 'am' ? 'Your morning' : 'Your day'}</h1><p class="rp-date">${longDay(day)}</p><${DayReport} day=${day} part=${part}/></div>`
      : html`<div class=${`rp-step rp-s-${step}`} key=${step} style=${`--dir:${dir}`}><h1 tabindex="-1">${ask}</h1><${Step} ...${{ day, part, step, doc, ctx, save, type, setLive }}/></div>`}</div>
    <footer class="rp-foot">${end ? html`<button class="btn soft" onClick=${() => { buzz(); move(0); }}>Edit answers</button><button class="btn" onClick=${finish}>${doc?.doneAt ? 'Done' : 'Finish'}</button>`
      : html`<button class="icon-btn" aria-label="Back" disabled=${!i} onClick=${() => { buzz(); move(i - 1); }}><${Icon} n="caret-left"/></button><button class=${ok ? 'btn' : 'btn soft'} onClick=${() => { buzz(); move(i + 1); }}>${ok ? i === n - 1 ? 'See your report' : 'Next' : 'Skip'}</button>`}</footer></div>`;
}

// ---- the report itself, also shown on the Good and bad days page ----
const prior = day => { const s = settings().startDay; return lastDays(addDays(day, -1), 7).filter(d => counts(d, s, day)); };
/** Difference from the 7 days before. dir: 1 more is better, -1 less is better, 0 neither. */
function Vs({ v, avg, format = num, dir = 1, long }) {
  if (v == null || avg == null) return null; const d = v - avg, t = format(Math.abs(d)), flat = !/[1-9]/.test(t);
  return html`<small aria-label=${flat ? null : `${t} ${d > 0 ? "above" : "below"} the 7-day average`} class=${`rp-vs ${flat || !dir ? '' : d * dir > 0 ? 'up' : 'down'}`}>${flat ? 'Average' : html`<${Icon} n=${d > 0 ? 'arrow-up' : 'arrow-down'} size=${11}/>${t} ${long ? 'vs week' : 'vs avg'}`}</small>`;
}
const one = v => num(v, 1);
function tilesOf(f) {
  return [['Sleep', 'moon-stars', 'violet', hoursMap, f.hours, one, 'hr', 1], ['Water', 'drop', 'cyan', water, f.oz || null, num, 'oz', 1], ['Exercise', 'person-simple-run', 'lime', minutes, f.move, num, 'min', 1], ['Food', 'bowl-food', 'orange', calories, f.food?.calories, num, 'cal', 0], ['Protein', 'bowl-food', 'orange', () => byDay('nutrition', n => n.protein), f.food?.protein, num, 'g', 1], ['Spent', 'credit-card', 'pink', spend, f.spent || null, v => money(v), '', 0], ['Steps', 'person-simple-walk', 'green', stepCounts, f.steps, num, '', 1], ['Pages', 'book-open', 'orange', () => byDay('readlog', r => Math.max(0, r.to - r.from)), f.pages || null, num, '', 1], ['Weight', 'scales', 'orange', () => byDay('weight', w => w.lb), f.weight?.lb, one, 'lb', 0]].filter(t => t[4] != null);
}
const Tiles = ({ f, only, skip = [] }) => { const ts = tilesOf(f).filter(t => only ? only.includes(t[0]) : !skip.includes(t[0])); if (!ts.length) return null;
  return html`<div class="rp-tiles">${ts.map(([t, icon, c, get1, v, fm, unit, dir]) => { const map = get1(); return html`<section class=${`card c-${c}`} key=${t}><header><${Icon} n=${icon} fill size=${13}/><h3>${t}</h3></header><div class="rp-v"><${Count} value=${v} format=${fm}/>${unit && html`<small> ${unit}</small>`}</div><${Vs} v=${v} avg=${mean(prior(f.day).map(d => map.get(d) ?? null))} format=${fm} dir=${dir}/>${lastN(map, 7, f.day).filter(x => x != null).length > 1 && html`<${LineChart} label=${`${t}, last 7 days`} height=${28} axis=${false} rest="Last 7 days" format=${fm} points=${lastDays(f.day, 7).map(d => ({ x: dayDate(d), y: map.get(d) ?? null }))}/>`}</section>`; })}</div>`; };
const SCORE_INFO = 'Habits, water, sleep, exercise and your rating, out of 100.';
function Score({ f, title }) {
  const avg = useMemo(() => mean(prior(f.day).map(dayFacts).filter(x => x.p.done.length || x.oz || x.am || x.pm).map(x => x.score)), [f.day]);
  return html`<${Card} half title=${title} icon="target" c="gold" info=${SCORE_INFO}><${Rings} size=${116} rings=${[{ value: f.p.done.length, max: f.p.due.length, color: 'var(--gold)', label: 'Habits' }, { value: f.oz, max: f.waterGoal, color: 'var(--cyan)', label: 'Water' }, { value: f.move, max: 30, color: 'var(--lime)', label: 'Exercise' }]}><b>${f.score == null ? '--' : html`<${Count} value=${f.score}/>`}</b></${Rings}><${Vs} v=${f.score} avg=${avg} long/></${Card}>`;
}
function Rated({ f }) { const r = f.pm?.rating; if (r == null) return null; const all = ratings();
  return html`<${Card} half title="Your rating" icon="star" cls="rp-rated"><div style=${`--c:${dayColor(r)}`}><${Gauge} value=${r} size=${148} label="Your rating"><b class="rp-huge"><${Count} value=${r}/></b></${Gauge}><p class="rp-word">${dayWord(r)}</p></div><${Vs} v=${r} avg=${mean(prior(f.day).map(d => all.get(d) ?? null))} long/></${Card}>`; }
const STAGES = [['deep', '#6d5ce0', 'Deep'], ['core', '#a48bff', 'Core'], ['rem', '#d9ceff', 'REM']];
function Night({ f }) { if (f.hours == null) return f.day === dayKey() ? html`<${Card} title="Last night" icon="moon-stars" c="violet"><p class="quiet">${f.day === settings().startDay ? 'Tonight counts first.' : 'No sleep yet.'}</p></${Card}>` : null; const s = f.sleep, staged = s && STAGES.some(([k]) => s[k]);
  return html`<${Card} title="Last night" icon="moon-stars" c="violet" cls="rp-hero" info=${f.sleepScore != null ? 'Sleep score is our estimate.' : null}><${Gauge} value=${f.sleepScore ?? 0} size=${170} label="Sleep score"><b class="rp-huge"><${Count} value=${f.hours} format=${one}/></b></${Gauge}><p class="rp-word">hours${f.sleepScore != null ? `, score ${f.sleepScore}` : ''}</p>${staged && html`<div class="rp-stages" role="img" aria-label=${STAGES.map(([k, , t]) => `${t} ${one(s[k] || 0)} hours`).join(', ')}>${STAGES.map(([k, c]) => html`<i style=${`flex:${s[k] || 0};background:${c}`}></i>`)}</div><${Facts} items=${STAGES.map(([k, , t]) => [`${one(s[k] || 0)} h`, t])}/>`}${s?.bed && s.wake && html`<p class="quiet rp-mid">${clock(s.bed)} to ${clock(s.wake)}</p>`}</${Card}>`; }
const clock = iso => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
function Ticks({ f }) { const [at, set] = useState(null), { due, done } = f.p, left = due.filter(h => !isDone(f.day, h.id)); if (!due.length) return null;
  const Row = (hs, cls) => hs.map(h => html`<button key=${h.id} class=${`c-${habitColor(h)} ${cls}`} aria-label=${`${h.name}, ${cls === 'got' ? 'done' : 'not done'}`} aria-pressed=${at === h.id} onClick=${() => { buzz(); set(at === h.id ? null : h.id); }}><${Icon} n=${h.icon} fill size=${18}/></button>`), cur = due.find(h => h.id === at);
  return html`<${Card} title=${cur ? cur.name : `${done.length}/${due.length} habits`} icon="check-circle" c="gold"><div class="rp-ticks">${Row(done, 'got')}</div>${left.length > 0 && html`<p class="quiet rp-gap">${f.day === dayKey() ? 'Not done yet' : 'Missed'}</p><div class="rp-ticks">${Row(left, 'left')}</div>`}</${Card}>`; }
function Moments({ f }) { const g = f.moments.filter(m => m.good), b = f.moments.filter(m => !m.good), Side = (ms, title, icon, c, half) => ms.length > 0 && html`<${Card} half=${half} title=${title} icon=${icon} c=${c}><ul class="rp-list">${ms.map(m => html`<li key=${m.id}>${m.text}${m.updates?.map(u => html`<p key=${u.day} class="quiet"><b>${dayDate(u.day)}</b> · ${u.text}</p>`)}</li>`)}</ul></${Card}>`; const both = g.length > 0 && b.length > 0;
  return html`${Side(g, 'Good', 'thumbs-up', 'green', both)}${Side(b, 'Not so good', 'thumbs-down', 'red', both)}`; }
const Said = ({ rows }) => { const on = rows.filter(r => filled(r[2])); return on.length > 0 && html`<${Card} c="blue"><div class="rp-rows">${on.map(([icon, label, text]) => html`<div key=${label}><${Icon} n=${icon} fill size=${18}/><p><small>${label}</small>${text}</p></div>`)}</div></${Card}>`; };
const Quote = ({ day, part = 'am' }) => {
  const value = moralFor(list('moral'), day, part);
  return html`${value && html`<p class="rp-insight" style="overflow-wrap:anywhere"><${Icon} n="heart" size=${15} fill/> My values · ${value}</p>`}<p class="rp-quote">${quoteFor(part, toDate(day))}</p>`;
};
const WANTED = { yes: 'Wanted, did it', partly: 'Wanted, partly did', no: 'Wanted, not yet' };

/** Timed things to read, nothing to answer. */
function Extras({ day }) { const cal = feed('calendar')?.data?.events, box = crumblFor(day, feed('crumbl')?.data);
  return html`
    ${box && html`<${Card} title=${box.week ? `Crumbl, week of ${shortDate(box.week)}` : 'Crumbl this week'} icon="bowl-food" c="pink"><ul class="rp-cookies">${box.cookies.map(c => html`<li key=${c.name}>${https(c.image) && html`<img src=${c.image} alt="" width="44" height="44" loading="lazy"/>`}<div><b>${c.name}</b>${c.note && html`<small>${c.note}</small>`}</div></li>`)}</ul>${https(box.url) && html`<a class="link" href=${box.url} target="_blank" rel="noopener">Lineup</a>`}</${Card}>`}`; }
function Memories({ day }) { const old = memories(list('checkin'), list('moment'), day);
  return old.length > 0 && html`${old.map(m => html`<${Card} key=${m.label} title=${`${m.label}, ${dayDate(m.day)}`} icon="notebook" c="violet"><ul class="rp-list">${m.texts.slice(0, 4).map((t, i) => html`<li key=${i}>${t}</li>`)}</ul></${Card}>`)}`; }
const Replies = ({ exams }) => exams?.length > 0 && html`<${Card} title="Your exam" icon="exam" c="gold">${exams.map(e => html`<p key=${e.title} class="rp-insight">${examReply(e)}</p>`)}</${Card}>`;

const streaksOf = f => f.p.done.map(h => ({ name: h.name, streak: streakOf(h, f.day).streak }));
/** The day's numbers for `nudges`; anything not recorded stays null. */
function factsFor(day) {
  const f = dayFacts(day), si = startInfo();
  return { steps: f.steps, oz: f.oz || null, hours: f.hours, calories: f.food?.calories, protein: f.food?.protein, sugar: f.food?.sugar, sodium: f.food?.sodium, exercise: f.move, spent: spend().get(day) ?? null, streak: Math.max(0, ...streaksOf(f).map(x => x.streak)), soFar: day === dayKey() && new Date().getHours() < 22, before: si.before };
}
const pointed = day => nudges(factsFor(day), { spent: usualSpend(lastN(spend(), 30, addDays(day, -1))) }, settings());
function betterFound(day) {
  const all = ratings(), hours = hoursMap(), st = stepCounts(), mv = minutes(), wa = water(), s = settings();
  if (all.size < 10) return [];
  return betterDays([...all].filter(([d]) => d <= day).map(([d, rating]) => { const am = get('checkin:am:' + d) || {}, pm = get('checkin:pm:' + d) || {}; return { rating, hours: hours.get(d), steps: st.get(d), stepGoal: s.stepGoal, exercise: mv.get(d), oz: wa.get(d), waterGoal: s.waterGoal, phoneBed: am.phoneBed, scroll: pm.scroll, with: pm.with, studyHours: pm.studyHours }; }));
}
/** One thing the questions did not tell him. The one shown is saved on the report, so it rests for a week. */
function surpriseFor(day, part) {
  const all = ratings(), id = `checkin:${part}:${day}`, month = day.slice(0, 7) === dayKey().slice(0, 7) ? 'this month' : 'in ' + toDate(day).toLocaleDateString('en-US', { month: 'long' });
  // Tonight's own rating is something he just said, so its rank only counts on other days' screens.
  const found = surprises({ day, found: findings(gather(), day), better: betterFound(day), rank: part === 'am' ? rankText(rankIn(all, addDays(day, -1)), month) : null, ratings: all, steps: [...stepCounts()].reduce((a, [d, v]) => d <= day ? a + v : a, 0), streaks: streaksOf(dayFacts(day)) });
  const saved = get(id)?.surprise; if (saved) return found.find(x => x.id === saved) || null;
  return pickSurprise(found, list('checkin').filter(c => c.surprise && c.id !== id).map(c => ({ day: c.day, id: c.surprise })), day);
}
const Tile = ({ t }) => html`<div class="rp-tile"><${Icon} n=${t.icon} fill size=${18}/><b><${Ratio} v=${t.n}/></b><small>${t.label}</small>${t.next && html`<em>${t.next}</em>`}</div>`;
const Three = ({ title, icon, c, items, to }) => items.length > 0 && html`<${Card} title=${title} icon=${icon} c=${c} to=${to}><div class="rp-three">${items.map(t => html`<${Tile} key=${t.key || t.label} t=${t}/>`)}</div></${Card}>`;
function Surprise({ day, part }) { const x = surpriseFor(day, part); return x ? html`<${Card} c="violet" cls="rp-surprise"><${Icon} n=${x.icon} fill size=${24}/>${x.text ? html`<p>${x.text}</p>` : html`<b><${Ratio} v=${x.n}/></b><small>${x.label}</small>`}</${Card}>` : null; }
/** What is on a day: first event and what is due. */
function ahead(day) {
  const ev = feed('calendar')?.data ? eventsOn(day) : [], due = schoolItems(feed('canvas')?.data?.events, feed('calendar')?.data?.events, day).filter(x => x.day === day);
  return [ev[0] && { key: 'event', icon: 'calendar-blank', n: fmtTime(ev[0].t), label: ev[0].name }, due.length > 0 && { key: 'due', icon: 'graduation-cap', n: String(due.length), label: 'due' }].filter(Boolean);
}
/** The morning list with what got done, and what he looked forward to. */
function Wanted({ am, pm }) {
  const box = useRef(), list3 = lookBack(am, pm).items, items = list3.length ? list3 : filled(am.plan) ? [{ i: 0, text: am.plan, done: pm.planDone === 'yes' }] : [], all = items.length > 0 && items.every(x => x.done);
  useEffect(() => { if (all) burst(box.current); }, [all]);
  return (items.length > 0 || filled(am.excited)) && html`<${Card} title="This morning" icon="target" c="gold"><ul class="rp-done" ref=${box}>${items.map(x => html`<li key=${x.i} class=${x.done ? 'on' : ''} aria-label=${`${x.text}, ${x.done ? 'done' : 'not done'}`}><${Icon} n=${x.done ? 'check-circle' : 'circle'} fill=${x.done} size=${22}/>${x.text}</li>`)}${filled(am.excited) && html`<li><${Icon} n="sparkle" fill size=${22}/>${am.excited}</li>`}</ul></${Card}>`;
}
function Highlights({ f, part }) {
  const am = part === 'am', now = f.day === dayKey(), checks = list('checkin');
  const days = lastDays(f.day, 8);
  const trend = changesFor(checks, days, part)[0];
  const laundry = now && washReminder(washes(f.day), f.day);
  const due = now && list('todo').filter(t => !t.done && t.due && t.due <= (am ? f.day : addDays(f.day, 1))).sort((a,b) => a.due.localeCompare(b.due))[0];
  const book = now && list('book').find(b => !b.doneDay && b.page > 0 && b.pages > b.page);
  return html`
    ${now && html`<${Card} title=${am ? 'Have a good day' : 'Sleep well'} icon=${am ? 'sun-horizon' : 'moon-stars'} c="cyan">
      <div class="rp-h"><${Icon} n="drop" fill/>${f.waterGoal && f.oz >= f.waterGoal ? 'Water goal reached!' : am ? 'Keep water within reach today.' : 'Fill your bottle for tomorrow.'}</div>
      ${f.waterGoal > 0 && html`<div class="quiet"><${Ratio} v=${num(f.oz) + '/' + num(f.waterGoal)}/> oz logged</div>`}
    </${Card}>`}
    ${laundry && html`<${Card} half title="Laundry soon" icon="washing-machine" c="orange" to="laundry"><div class="big">${laundry} days</div><small>Since your last wash</small></${Card}>`}
    ${due && html`<${Card} half title=${'Due ' + dayDate(due.due)} icon="list-checks" c="gold" to="todo"><b style="overflow-wrap:anywhere">${due.title}</b></${Card}>`}
    ${book && html`<${Card} half title="Pages left" icon="book-open" c="orange" to="fun/books"><div class="big">${book.pages - book.page}</div><small style="overflow-wrap:anywhere">${book.title}</small></${Card}>`}
    ${trend && html`<${Card} title=${trend.label} icon="chart-line" c="violet" to="stats">
      <p class="hq-prompt">${trend.question}</p>
      <div class="big">${trend.delta > 0 ? '+' : ''}${num(trend.delta,1)}</div><small>vs. prior 7 days · ${trend.count} ratings</small>
      <${LineChart} label=${trend.label} points=${days.map((d,i) => ({ x: dayDate(d), y: trend.values[i] }))} height=${84} format=${v => num(v,1) + '/10'}/>
    </${Card}>`}`;
}

function NightEnd({ day }) {
  const f = dayFacts(day), am = f.am || {}, pm = f.pm || {}, { wins, misses } = pointed(day), score = f.score, next = addDays(day, 1);
  return html`<div class="rp-rep"><${Card} title="Day score" icon="target" c="gold" cls="rp-hero" info=${SCORE_INFO}><${Rings} size=${170} rings=${[{ value: f.p.done.length, max: f.p.due.length, color: 'var(--gold)', label: 'Habits' }, { value: f.oz, max: f.waterGoal, color: 'var(--cyan)', label: 'Water' }, { value: f.move, max: 30, color: 'var(--lime)', label: 'Exercise' }]}><b class="rp-huge">${score == null ? '--' : html`<${Count} value=${score}/>`}</b></${Rings}>${score != null && html`<p class="rp-word">${dayWord(score)}</p>`}</${Card}>
    <${Predictions} day=${day}/><${Highlights} f=${f} part="pm"/><${Wanted} am=${am} pm=${pm}/><${Replies} exams=${pm.exams}/><${Three} title="Wins" icon="trophy" c="green" items=${wins}/><${Three} title="Next steps" icon="target" c="orange" items=${misses}/><${Surprise} day=${day} part="pm"/>
    ${day === dayKey() && html`<${Three} title="Tomorrow" icon="calendar-blank" c="blue" items=${ahead(next)}/>`}<${Quote} day=${day} part="pm"/></div>`;
}
function MorningEnd({ day, brief }) {
  const f = dayFacts(day), prev = addDays(day, -1), si = startInfo(), now = day === dayKey(), todos = now ? list('todo').filter(t => !t.done).length : 0;
  const carry = si.before || prev >= si.start ? pointed(prev).misses : [];
  const plan = [...ahead(day), todos > 0 && { key: 'todo', icon: 'list-checks', n: String(todos), label: 'to-dos' }].filter(Boolean);
  return html`<div class="rp-rep"><${Night} f=${f}/>${brief && filled(get('checkin:pm:' + prev)?.better) && html`<${Card} title="You wanted for today" icon="arrow-up" c="gold"><p>${get('checkin:pm:' + prev).better}</p></${Card}>`}${brief ? html`<${Three} title="From yesterday" icon="target" c="orange" items=${carry}/><${Extras} day=${day}/><${Memories} day=${day}/>` : html`<${Highlights} f=${f} part="am"/><${Three} title="Today" icon="calendar-blank" c="blue" items=${plan}/>${now && html`<${WeatherCard}/>`}<${Three} title="From yesterday" icon="target" c="orange" items=${carry}/><${Surprise} day=${day} part="am"/><${Quote} day=${day}/>`}</div>`;
}
function Rates({ day, title }) { const done = rateable(dataFor(), day, new Date(), true).filter(x => x.value != null);
  return done.length > 0 && html`<${Card} title=${title} icon="star" c="violet"><div class="rp-ev">${done.map(x => html`<p key=${x.key}><b>${x.title}</b><span><${Ratio} v=${`${one(x.value)}/10`}/></span></p>${filled(x.thoughts) && html`<p class="quiet">${x.thoughts}</p>`}`)}</div></${Card}>`; }
const top3Text = (am, pm) => lookBack(am, pm).items.map(x => pm ? `${x.text} (${x.done ? 'done' : 'not done'})` : x.text).join(', ');

/** part: 'am' (last night and today), 'pm' (the day) or 'all' (a past day with its answers). brief: the first morning screen. */
export function DayReport({ day, part, brief }) {
  const si = startInfo(), early = !si.before && day < si.start;
  if (early) return html`<p class="quiet rp-none">Days count from ${dayDate(si.start)}.</p>`;
  if (part === 'am') return html`<${MorningEnd} day=${day} brief=${brief}/>`;
  if (part === 'pm') return html`<${NightEnd} day=${day}/>`;
  const f = dayFacts(day), am = f.am || {}, pm = f.pm || {}, deep = pm.deep, top = top3Text(am, f.pm);
  const back = [['target', WANTED[pm.planDone] || 'Wanted to', (am.top3 || []).some(t => t?.trim() === am.plan?.trim()) ? '' : am.plan], ['list-checks', 'Plans', top], ['target', 'Distraction', am.distraction], ['sparkle', 'Great day', am.great], ['sparkle', 'Excited for', am.excited], ['note-pencil', 'How it went', pm.note], ['thumbs-up', 'Best part', pm.best], ['mountains', 'Hardest part', pm.hard], ['book-open', 'Learned', pm.learned], ['heart', 'Thankful for', pm.thanks], ['chat-circle', deep?.q || 'Deeper question', deep?.a], ['chat-circle', 'Someone new', pm.newPeopleNote], ['arrow-up', 'Better tomorrow', pm.better], ...(pm.exams || []).map(e => ['graduation-cap', e.title, e.note]), ['mountains', 'Thinking ahead', pm.look], ['cloud-check', 'Dream', am.dream], ['notebook', 'Morning note', am.journal], ['notebook', 'Night note', pm.journal]];
  if (!f.p.done.length && !f.am && !f.pm && !f.moments.length && !tilesOf(f).length) return html`<p class="quiet rp-none">Nothing recorded.</p>`;
  return html`<div class="rp-rep"><${Rated} f=${f}/><${Predictions} day=${day}/><${Score} f=${f} title="Day score"/><${Tiles} f=${f}/><${Moments} f=${f}/><${Said} rows=${back}/><${Rates} day=${day} title="Rated"/><${Answers} f=${f}/><${Ticks} f=${f}/></div>`;
}
/** Every tapped or slid answer. Typed ones are in the quotes above. */
function Answers({ f }) {
  const tag = k => TAGS.find(t => t[0] === k)?.[1] || k, ten = v => `${one(v)}/10`;
  const show = (q, v) => q.type==='minutes'?duration(v):q.type === 'mg' ? `${num(v)} mg` : q.max === 100 ? v + '/100' : q.type === 'scale' || q.type === 'ten' ? ten(v) : q.type === 'hours' ? `${one(v)} h` : q.type === 'choice' ? q.options.find(o => o[0] === v)?.[1] || `${one(v)} h` : q.type === 'word' ? v : q.type === 'tags' ? v.map(tag).join(', ') : q.type === 'person' ? personName(v) : q.type === 'people' ? v.map(personName).filter(Boolean).join(', ') : q.type === 'met' || q.type === 'reached' ? v === 'yes' ? 'Yes' : 'No' : null;
  const rows = [...QUESTIONS, ...RETIRED].map(q => {
    const v=f[q.part]?.[q.id];
    let title=ratingName(q.id,q.short);
    if(q.id==='skillProgress' && f.am?.skillName) title='Progress in '+f.am.skillName;
    if(['worthToday','spendRegret'].includes(q.id) && f.pm?.purchaseId) {
      const item=get(f.pm.purchaseId);
      if(item) title+=' · '+(item.note||item.category||'Purchase')+' '+money(item.amount,true);
    }
    return [q.part+q.id,title,filled(v)?show(q,v):null];
  });
  for (const r of list('relation').filter(r => r.day === f.day && r.score != null)) if (personName(r.person)) rows.push([r.id, personName(r.person), ten(r.score)]);
  for (const c of [f.am, f.pm]) for (const x of c?.symptoms || []) rows.push([c.part + x.id, x.name + ' · ' + c.part.toUpperCase(), x.rating == null ? 'Gone' : ten(x.rating)]);
  for(const note of f.pm?.practiceNotes||[]) rows.push(['practice:'+note.activity,'Next time · '+note.activity,note.text]);
  const app=f.pm?.appChoice;
  if(app?.answer) rows.push(['appChoice',app.name+' tomorrow',app.answer+' compared with '+duration(app.minutes)]);
  const on = rows.filter(r => filled(r[2]));
  return on.length > 0 && html`<${Card} title="Answers" icon="notebook" c="violet"><div class="rp-ev">${on.map(([k, t, v]) => html`<p key=${k}><b>${t}</b><span><${Ratio} v=${v}/></span></p>`)}</div></${Card}>`;
}
export default function Report({ arg }) { const r = useMemo(() => parseArg(arg, dayKey()), [arg]); return html`<${Flow} key=${`${r.part}${r.day}${r.edit}`} ...${r}/>`; }
