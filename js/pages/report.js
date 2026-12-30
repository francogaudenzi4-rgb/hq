// Morning and night reports: one question per screen, saved as he goes, then the day on one page.
import { html, useState, useEffect, useRef, useMemo, Icon, Card, Slider, LineChart, Gauge, Rings, Count, go, buzz, burst, toast, num, money, shortDate, dayDate } from '../ui.js';
import { useStore, list, get, has, hasDay, add, put, patch, remove, feed, settings } from '../store.js';
import { dayKey, addDays, lastDays, toDate, daysBetween, checkId, isEnd, fmtTime } from '../logic.js';
import { movieList } from '../life.js'; import { dayFacts, dayColor, dayWord, isDone, byDay, lastN, mean, water, sleepHours, minutes, steps as stepCounts, calories, spend, streakOf, startInfo } from '../data.js';
import { FEEL, habitColor, toggleHabit, eventsOn, lineOfHour } from '../parts.js';
import { WeatherCard } from '../weather.js'; import { https } from '../school-logic.js';
import { findings } from '../insights.js'; import { gather } from '../gather.js'; import { initials } from '../people-logic.js';
import { parseArg, stepsFor, resumeStep, stepAnswered, filled, QUESTIONS, TITLES, deepFor, lookBack, usual, usualSpend, nudges, betterDays, rateable, followups, peopleFor, lastScores, examsFor, examReply, gradesDue, crumblFor, memories, counts, ratingsOf, rankIn, rankText } from '../report-logic.js';

const CLOSE = [['smiley-sad', 'Distant'], ['smiley-nervous', 'A bit off'], ['smiley-meh', 'Okay'], ['smiley', 'Close'], ['heart', 'Very close']];
const DID = { yes: ['check-circle', 'Yes', 95], partly: ['circle', 'Partly', 55], no: ['x', 'Not today', 25] };
/** Word for a 1 to 10 answer. */
const words = set => set.map(x => x[1]), word = (set, v) => set[Math.round((v - 1) / 9 * (set.length - 1))];
const ABOUT_SCORE = 'Relationship score, 1 to 10: how close you feel to them right now.';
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
    return html`<section class="card c-violet rp-exam" key=${x.title}><b>${x.title}</b><p class="quiet">How did it feel?</p><${Slider} label=${`How ${x.title} felt`} words=${words(FEEL)} value=${mine?.feel} onChange=${v => keep({ feel: v })}/><${Write} rows=${2} label=${`How ${x.title} went`} place="How did it go? (optional)" value=${mine?.note} onSave=${v => keep({ note: v })} onType=${type}/></section>`; });
}
function MetStep({ doc, save, type }) {
  return html`<div class="rp-did rp-two" role="group" aria-label="Met or talked to someone new">${[['yes', 'check-circle', 'Yes'], ['no', 'circle', 'Not today']].map(([k, i, t]) => html`<button key=${k} aria-pressed=${doc?.newPeople === k} style=${`--day:var(--c)`} onClick=${() => { buzz(); save({ newPeople: doc?.newPeople === k ? null : k }); }}><${Icon} n=${i} fill size=${24}/>${t}</button>`)}</div>
    ${doc?.newPeople === 'yes' && html`<${Write} rows=${2} label="How it went" place="How did it go, and how did you feel?" value=${doc?.newPeopleNote} onSave=${v => save({ newPeopleNote: v })} onType=${type}/>`}`;
}
function JournalStep({ day, part, doc, save, type }) {
  return html`<${Write} rows=${4} label="Your own words" place=${part === 'am' ? 'Anything on your mind' : 'Something you want to remember'} value=${doc?.journal} onSave=${v => save({ journal: v })} onType=${type}/><${Memories} day=${day}/>`;
}
function PlanStep({ day, doc, save, type }) {
  const plan = doc?.plan?.trim(), on = plan && list('todo').some(t => t.title === plan), before = get('checkin:pm:' + addDays(day, -1))?.better;
  return html`${filled(before) && html`<p class="rp-said"><small>Last night you said this would make today better</small>${before}</p>`}<${Write} label="What you want to do today" place="One thing is enough" value=${doc?.plan} onSave=${v => save({ plan: v })} onType=${type}/>
    ${plan && html`<button class="chip rp-todo" aria-pressed=${!!on} disabled=${on} onClick=${e => { buzz(); burst(e.currentTarget); const id = add('todo', { title: plan }); toast('Added to your to-dos', () => remove(id)); }}><${Icon} n=${on ? 'check-circle' : 'list-checks'} fill size=${18}/>${on ? 'On your to-do list' : 'Also add it as a to-do'}</button>`}`;
}

const TRACK = `linear-gradient(90deg,${[1, 20, 40, 60, 80, 100].map(dayColor).join()})`;
function RatingStep({ day, doc, save, setLive }) {
  const all = ratings(), avg = mean([...all].filter(([d]) => d !== day).map(x => x[1])), yesterday = get('checkin:pm:' + addDays(day, -1))?.rating, [r, change, flush] = useDraft(doc?.rating ?? null, v => save({ rating: v })), at = r ?? Math.round(avg ?? 50);
  const to = v => { const n = Math.max(1, Math.min(100, v)); if (r == null || dayWord(n) !== dayWord(r)) buzz(); change(n); setLive(n); };
  return html`<div class="rp-rate" aria-hidden="true"><b class=${r == null ? 'dim' : ''}>${r ?? '--'}</b><span>${r == null ? 'Slide to rate it' : dayWord(r)}</span></div>
    <div class="rp-slide"><div class="rp-track">${avg != null && html`<i style=${`left:calc(18px + (100% - 36px) * ${(avg - 1) / 99})`}><small>your average ${num(avg)}</small></i>`}<input type="range" min="1" max="100" step="1" style=${`--track:${TRACK}`} class=${r == null ? 'unset' : ''} aria-label="How good today was" aria-valuetext=${r == null ? 'Not rated yet' : `${r}, ${dayWord(r)}`} value=${at} onInput=${e => to(+e.target.value)} onChange=${flush} onClick=${e => { if (r == null) { to(+e.target.value); flush(); } }}/></div>
    <div class="rp-fine"><button aria-label="One less" onClick=${() => { to(at - 1); flush(); }}><${Icon} n="minus" size=${20}/></button><span>${yesterday != null ? `Yesterday was ${yesterday}` : 'From 1 to 100'}</span><button aria-label="One more" onClick=${() => { to(at + 1); flush(); }}><${Icon} n="plus" size=${20}/></button></div></div>`;
}
const HabitStep = which => ({ day, ctx }) => { const hs = ctx[which], n = hs.filter(h => isDone(day, h.id)).length;
  return html`<p class="rp-fact"><b>${n}</b> of ${hs.length} done</p><div class="habits rp-habits">${hs.map(h => { const on = isDone(day, h.id); return html`<button key=${h.id} class=${`habit c-${habitColor(h)}${on ? ' done' : ''}`} aria-pressed=${on} onClick=${e => ['weight', 'workout'].includes(h.auto) && hasDay(h.auto, day) && !has(checkId(day, h.id)) ? toast('Marked done by Apple Health') : h.auto === 'weight' && !on ? toast('Ticks itself when your weigh-in arrives from Apple Health') : toggleHabit(h, day, e.currentTarget)}><div class="top"><${Icon} n=${h.icon} fill size=${22}/>${on && html`<${Icon} n="check-circle" fill size=${19} cls="tick"/>`}</div><span>${h.name}</span></button>`; })}</div>`; };
function PeopleStep({ day, ctx }) {
  const last = lastScores(list('relation'), day);
  return html`<p class="quiet">${ABOUT_SCORE}</p>${ctx.people.map(p => { const v = get(`relation:${day}:${p.id}`)?.score, was = last.get(p.id); return html`<section class="card c-pink rp-person" key=${p.id}><header><span class="rp-face" aria-hidden="true">${initials(p.name)}</span><div><b>${p.name}</b><small>${was && was.day < day ? `${num(was.score, 1)} of 10 on ${dayDate(was.day)}` : p.group || ''}</small></div></header><${Slider} label=${`Relationship score for ${p.name}`} words=${words(CLOSE)} value=${v} prefill=${was?.score} onChange=${s => put('relation', `relation:${day}:${p.id}`, { day, person: p.id, score: s })}/></section>`; })}`;
}
const dataFor = () => ({ books: list('book'), movies: movieList(list('movie')), workouts: list('workout'), txns: list('txn'), funlogs: list('funlog'), funs: list('fun'), events: feed('calendar')?.data?.events || [], checkins: list('checkin') });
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
  return ctx.follow.map(f => { const x = now.get(f.key) || f; return html`<section class="card c-violet rp-exam" key=${x.key}><b><${Icon} n=${FOLLOW_ICON[x.kind]} fill size=${16}/> ${x.title}</b><p class="quiet">${x.ask}</p><${Slider} label=${`${x.title}: ${x.ask}`} value=${x.value} onChange=${v => saveRating(x, ctx.fday, { value: v })}/>${(x.kind === 'book' || x.kind === 'movie') && html`<${Write} rows=${2} label=${`Thoughts on ${x.title}`} place="Your thoughts (optional)" value=${x.thoughts} onSave=${v => saveRating(x, ctx.fday, { thoughts: v })} onType=${type}/>`}</section>`; });
}

function Chips({ options, on, pick, label }) { return html`<div class="chips" role="group" aria-label=${label}>${options.map(([v, t]) => html`<button type="button" key=${v} class="chip" aria-pressed=${on(v)} onClick=${() => { buzz(); pick(v); }}>${t}</button>`)}</div>`; }
const peopleChips = ctx => ctx.people.map(p => [p.id, p.name]);
function Top3({ doc, type, save, day }) {
  return [0, 1, 2].map(i => html`<${Write} key=${i} rows=${1} label=${`Top thing ${i + 1}`} place=${['First', 'Second', 'Third'][i]} value=${doc?.top3?.[i]} onSave=${v => { const all = get('checkin:am:' + day)?.top3 || []; save({ top3: [0, 1, 2].map(k => k === i ? v.trim() : all[k] || '') }); }} onType=${type}/>`);
}
function HoursField({ day, doc, save, type }) {
  const [h, change, flush] = useDraft(doc?.hours ?? '', v => { if (v === '' || (+v > 0 && +v <= 20)) save({ hours: v === '' ? null : +v }); });
  return html`<input type="number" inputmode="decimal" min="0" max="20" step="0.5" placeholder="Not from your watch yet" aria-label="Hours slept" value=${h} onInput=${e => { change(e.target.value, 1500); type(e.target.value); }} onBlur=${flush}/>`;
}
/** The control for one row of QUESTIONS, or nothing when it does not apply today. */
function Question({ q, day, doc, save, ctx, type }) {
  const am = q.part === 'pm' ? get('checkin:am:' + day) || {} : {}, v = doc?.[q.id], set = x => save({ [q.id]: x }), tap = x => set(v === x ? null : x);
  let label = q.label, body = null;
  if (q.type === 'scale' || q.type === 'number') {
    const before = q.type === 'scale' && usual(lastDays(addDays(day, -1), 30).map(d => get(`checkin:${q.part}:${d}`)?.[q.id]));
    body = html`<${Slider} label=${q.short} words=${q.words} min=${q.min ?? 1} max=${q.max ?? 10} step=${q.step ?? .1} value=${v} onChange=${set}/>${before ? html`<small class="rp-usual">Usually ${num(before, 1)}</small>` : ''}`;
  } else if (q.type === 'choice') body = html`<${Chips} label=${q.label} options=${q.options} on=${x => v === x} pick=${tap}/>`;
  else if (q.type === 'text') { if (q.id === 'note') { if (!filled(am.excited)) return null; label = `How was it: ${am.excited}`; }
    body = html`<${Write} rows=${1} label=${q.short} place=${q.place} value=${v} onSave=${set} onType=${type}/>`; }
  else if (q.type === 'hours') { if (has('sleep:' + day) || day === settings().startDay) return null; body = html`<${HoursField} day=${day} doc=${doc} save=${save} type=${type}/>`; }
  else if (q.type === 'plan') body = html`<${PlanStep} day=${day} doc=${doc} save=${save} type=${type}/>`;
  else if (q.type === 'top3') body = html`<${Top3} day=${day} doc=${doc} save=${save} type=${type}/>`;
  else if (q.type === 'person') { if (!ctx.people.length) return null; body = html`<${Chips} label=${q.label} options=${peopleChips(ctx)} on=${x => v === x} pick=${tap}/>`; }
  else if (q.type === 'people') { if (!ctx.people.length) return null; body = html`<${Chips} label=${q.label} options=${peopleChips(ctx)} on=${x => !!v?.includes(x)} pick=${x => set(v?.includes(x) ? v.filter(y => y !== x) : [...(v || []), x])}/>`; }
  else if (q.type === 'look') { if (!filled(am.plan)) return null; label = `This morning you wanted to: ${am.plan}`;
    body = html`<div class="rp-did" role="group" aria-label="Did it happen">${Object.entries(DID).map(([k, [i, t, c]]) => html`<button aria-pressed=${v === k} style=${`--day:${dayColor(c)}`} onClick=${e => { if (k === 'yes' && v !== k) burst(e.currentTarget); buzz(); tap(k); }}><${Icon} n=${i} fill size=${24}/>${t}</button>`)}</div>`; }
  else if (q.type === 'top3done') { const items = lookBack(am, doc).items; if (!items.length) return null; const done = am.top3.map((_, i) => !!v?.[i]);
    label = 'Your top 3 this morning. Mark what happened.'; body = html`<${Chips} label=${label} options=${items.map(x => [x.i, x.text])} on=${i => done[i]} pick=${i => set(done.map((d, k) => k === i ? !d : d))}/>`; }
  else if (q.type === 'reached') { const name = am.reach && personName(am.reach); if (!name) return null; label = `Did you talk to ${name}?`; body = html`<${Chips} label=${label} options=${[['yes', 'Yes'], ['no', 'Not today']]} on=${x => v === x} pick=${tap}/>`; }
  else if (q.type === 'met') body = html`<${MetStep} doc=${doc} save=${save} type=${type}/>`;
  else if (q.type === 'deep') { label = v?.q || deepFor(day); body = html`<${Write} rows=${2} label=${label} place="Optional" value=${v?.a} onSave=${a => set({ q: label, a })} onType=${type}/>`; }
  return html`<div class="rp-q"><p>${label}</p>${body}</div>`;
}
const ThemeStep = props => QUESTIONS.filter(q => q.part === props.part && q.theme === props.step).map(q => html`<${Question} key=${q.id} q=${q} ...${props}/>`);

function Logged({ m }) { return html`<div class="rp-moment"><${Icon} n=${m.good ? 'thumbs-up' : 'thumbs-down'} fill size=${18} cls=${m.good ? 'up' : 'down'}/><${Write} rows=${1} label="Edit this" value=${m.text} onSave=${t => t.trim() && has(m.id) && patch(m.id, { text: t }, 'moment')}/><button class="icon-btn" aria-label=${`Remove ${m.text}`} onClick=${() => { buzz(); toast('Removed', remove(m.id)); }}><${Icon} n="x" size=${16}/></button></div>`; }
const MomentStep = good => ({ day, type }) => {
  const mine = list('moment').filter(m => m.day === day && !!m.good === good).sort((a, b) => a.at < b.at ? -1 : 1), [t, change, flush, set] = useDraft('', v => { if (v.trim()) add('moment', { day, good, text: v.trim(), at: nowIso() }); set(''); });
  return html`${mine.map(m => html`<${Logged} key=${m.id} m=${m}/>`)}<form class="rp-add" onSubmit=${e => { e.preventDefault(); if (!t.trim()) return; buzz(); flush(); type(''); }}><textarea class="rp-write" rows=${2} aria-label=${good ? 'A good thing' : 'A bad thing'} placeholder=${mine.length ? 'Another one' : good ? 'Even something small' : 'Write it down and let it go'} value=${t} onInput=${e => { change(e.target.value); type(e.target.value); }}></textarea><button class="btn soft" disabled=${!t.trim()}><${Icon} n="plus" size=${17}/>Add</button></form>`;
};

const SCREEN = { brief: BriefStep, rating: RatingStep, exam: ExamStep, follow: FollowStep, people: PeopleStep, habits: HabitStep('end'), more: HabitStep('open'), good: MomentStep(true), bad: MomentStep(false), journal: JournalStep };
const answered = (id, { part, day, doc, ctx }) => { const of = good => list('moment').some(m => m.day === day && !!m.good === good), any = hs => hs.some(h => isDone(day, h.id));
  return id === 'brief' ? true : id === 'habits' ? any(ctx.end) : id === 'more' ? any(ctx.open) : id === 'people' ? ctx.people.some(p => has(`relation:${day}:${p.id}`)) : id === 'good' ? of(true) : id === 'bad' ? of(false) : id === 'follow' ? rateable(dataFor(), ctx.fday).some(x => x.value != null && ctx.follow.some(f => f.key === x.key)) : stepAnswered(part, id, doc); };

function Flow({ part, day, edit }) {
  useStore(); const id = `checkin:${part}:${day}`, doc = get(id), key = `${part}/${day}/`, body = useRef(), beat = useRef(), from = useRef(null);
  // Fixed when it opens, so answering something never removes the screen he is on.
  const [ctx] = useState(() => { const f = dayFacts(day), am = f.am || {}, prev = addDays(day, -1), si = startInfo(), fday = part === 'pm' ? day : prev;
    // A skipped night report hands its questions to the next morning, once.
    const carry = part === 'pm' || (!get('checkin:pm:' + prev)?.doneAt && (si.before || prev >= si.start));
    const c = { fday, follow: !carry ? [] : edit ? rateable(dataFor(), fday).slice(0, 5) : followups(dataFor(), fday), end: f.p.due.filter(isEnd), open: f.p.now, people: peopleFor(list('person')), exams: examsFor(day, feed('canvas')?.data?.events, feed('calendar')?.data?.events, list('checkin')) };
    return { ...c, steps: stepsFor(part, { follow: c.follow.length, end: c.end.length, open: c.open.length, people: c.people.length, exam: c.exams.length, plan: am.plan?.trim(), excited: am.excited?.trim(), top3: filled(am.top3), reach: am.reach }) }; });
  const [i, setI] = useState(() => { const s = localStorage.getItem('hq-report') || ''; return edit ? 0 : resumeStep(ctx.steps, doc, s.startsWith(key) ? s.slice(key.length) : null, part); });
  const [dir, setDir] = useState(1), [typed, setTyped] = useState(false), [live, setLive] = useState(null), [view, setView] = useState(null), n = ctx.steps.length, step = ctx.steps[i], end = i >= n;
  const save = p => patch(id, { day, part, ...p }, 'checkin');
  const move = to => { clearTimeout(beat.current); const k = Math.max(0, Math.min(n, to)); if (k === i) return; setDir(k > i ? 1 : -1); setTyped(false); setLive(null); setI(k); localStorage.setItem('hq-report', key + (ctx.steps[k] || 'report')); };
  const close = () => { clearTimeout(beat.current); buzz(); go(day === dayKey() ? 'today' : 'journal'); };
  const finish = e => { buzz(); const old = doc?.doneAt; if (!old) save({ doneAt: nowIso() }); localStorage.removeItem('hq-report'); if (old) return close(); burst(e.currentTarget, tone == null ? 'var(--gold)' : dayColor(tone)); beat.current = setTimeout(close, 620); };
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
    <div class="rp-body" ref=${body} ...${swipe}>${end ? html`<div class="rp-step rp-end" key="end"><h1 tabindex="-1">${part === 'am' ? 'Your morning report' : 'Your night report'}</h1><p class="rp-date">${longDay(day)}</p><${DayReport} day=${day} part=${part}/></div>`
      : html`<div class=${`rp-step rp-s-${step}`} key=${step} style=${`--dir:${dir}`}><h1 tabindex="-1">${ask}</h1><${Step} ...${{ day, part, step, doc, ctx, save, type, setLive }}/></div>`}</div>
    <footer class="rp-foot">${end ? html`<button class="btn soft" onClick=${() => { buzz(); move(0); }}>Edit answers</button><button class="btn" onClick=${finish}>${doc?.doneAt ? 'Done' : 'Finish'}</button>`
      : html`<button class="icon-btn" aria-label="Back" disabled=${!i} onClick=${() => { buzz(); move(i - 1); }}><${Icon} n="caret-left"/></button><button class=${ok ? 'btn' : 'btn soft'} onClick=${() => { buzz(); move(i + 1); }}>${ok ? i === n - 1 ? 'See your report' : 'Next' : 'Skip'}</button>`}</footer></div>`;
}

// ---- the report itself, also shown on the Good and bad days page ----
const prior = day => { const s = settings().startDay; return lastDays(addDays(day, -1), 7).filter(d => counts(d, s, day)); };
/** Difference from the 7 days before. dir: 1 more is better, -1 less is better, 0 neither. */
function Vs({ v, avg, format = num, dir = 1, long }) {
  if (v == null || avg == null) return long ? html`<small class="rp-vs">No average yet</small>` : null; const d = v - avg, t = format(Math.abs(d)), flat = !/[1-9]/.test(t);
  return html`<small aria-label=${flat ? null : `${t} ${d > 0 ? "above" : "below"} the 7-day average`} class=${`rp-vs ${flat || !dir ? '' : d * dir > 0 ? 'up' : 'down'}`}>${flat ? 'Same as average' : html`<${Icon} n=${d > 0 ? 'arrow-up' : 'arrow-down'} size=${11}/>${t} ${long ? 'vs 7-day average' : 'vs avg'}`}</small>`;
}
const one = v => num(v, 1);
function tilesOf(f) {
  return [['Sleep', 'moon-stars', 'violet', hoursMap, f.hours, one, 'hr', 1], ['Water', 'drop', 'cyan', water, f.oz || null, num, 'oz', 1], ['Exercise', 'person-simple-run', 'lime', minutes, f.move || null, num, 'min', 1], ['Food', 'bowl-food', 'orange', calories, f.food?.calories, num, 'cal', 0], ['Protein', 'bowl-food', 'orange', () => byDay('nutrition', n => n.protein), f.food?.protein, num, 'g', 1], ['Spent', 'credit-card', 'pink', spend, f.spent || null, v => money(v), '', 0], ['Steps', 'person-simple-walk', 'green', stepCounts, f.steps, num, '', 1], ['Pages', 'book-open', 'orange', () => byDay('readlog', r => Math.max(0, r.to - r.from)), f.pages || null, num, '', 1], ['Weight', 'scales', 'orange', () => byDay('weight', w => w.lb), f.weight?.lb, one, 'lb', 0]].filter(t => t[4] != null);
}
const Tiles = ({ f, only, skip = [] }) => { const ts = tilesOf(f).filter(t => only ? only.includes(t[0]) : !skip.includes(t[0])); if (!ts.length) return null;
  return html`<div class="rp-tiles">${ts.map(([t, icon, c, get1, v, fm, unit, dir]) => { const map = get1(); return html`<section class=${`card c-${c}`} key=${t}><header><${Icon} n=${icon} fill size=${13}/><h3>${t}</h3></header><div class="rp-v"><${Count} value=${v} format=${fm}/>${unit && html`<small> ${unit}</small>`}</div><${Vs} v=${v} avg=${mean(prior(f.day).map(d => map.get(d) ?? null))} format=${fm} dir=${dir}/>${lastN(map, 7, f.day).filter(x => x != null).length > 1 && html`<${LineChart} label=${`${t}, last 7 days`} height=${28} axis=${false} rest="Last 7 days" format=${fm} points=${lastDays(f.day, 7).map(d => ({ x: dayDate(d), y: map.get(d) ?? null }))}/>`}</section>`; })}</div>`; };
function Score({ f, title }) {
  const avg = useMemo(() => mean(prior(f.day).map(dayFacts).filter(x => x.p.done.length || x.oz || x.am || x.pm).map(x => x.score)), [f.day]);
  return html`<${Card} half title=${title} icon="target" c="gold"><${Rings} size=${116} rings=${[{ value: f.p.done.length, max: f.p.due.length, color: 'var(--gold)', label: 'Habits' }, { value: f.oz, max: f.waterGoal, color: 'var(--cyan)', label: 'Water' }, { value: f.move, max: 30, color: 'var(--lime)', label: 'Exercise' }]}><b>${f.score == null ? '--' : html`<${Count} value=${f.score}/>`}</b></${Rings}><${Vs} v=${f.score} avg=${avg} long/></${Card}>`;
}
function Rated({ f }) { const r = f.pm?.rating; if (r == null) return null; const all = ratings();
  return html`<${Card} half title="Your rating" icon="star" cls="rp-rated"><div style=${`--c:${dayColor(r)}`}><${Gauge} value=${r} size=${148} label="Your rating"><b class="rp-huge"><${Count} value=${r}/></b></${Gauge}><p class="rp-word">${dayWord(r)}</p></div><${Vs} v=${r} avg=${mean(prior(f.day).map(d => all.get(d) ?? null))} long/></${Card}>`; }
const STAGES = [['deep', '#6d5ce0', 'Deep'], ['core', '#a48bff', 'Core'], ['rem', '#d9ceff', 'REM']];
function Night({ f }) { if (f.hours == null) return f.day === dayKey() ? html`<${Card} half title="Last night" icon="moon-stars" c="violet"><p class="quiet">${f.day === settings().startDay ? 'Day one. Tonight is the first night that counts.' : 'No sleep yet. It comes from Apple Health.'}</p></${Card}>` : null; const s = f.sleep, staged = s && STAGES.some(([k]) => s[k]), map = hoursMap();
  return html`<${Card} half title="Last night" icon="moon-stars" c="violet"><${Gauge} value=${f.sleepScore ?? 0} size=${134} label="Sleep score, our estimate"><b class="rp-huge"><${Count} value=${f.hours} format=${one}/></b></${Gauge}><p class="rp-word">hours${f.sleepScore != null ? html`<small>Score ${f.sleepScore}, our estimate</small>` : ''}</p>${staged && html`<div class="rp-stages" role="img" aria-label=${STAGES.map(([k, , t]) => `${t} ${one(s[k] || 0)} hours`).join(', ')}>${STAGES.map(([k, c]) => html`<i style=${`flex:${s[k] || 0};background:${c}`}></i>`)}</div>`}${s?.bed && s.wake && html`<p class="quiet rp-mid">${clock(s.bed)} to ${clock(s.wake)}</p>`}${staged && html`<p class="quiet rp-mid">${STAGES.map(([k, , t]) => `${t} ${one(s[k] || 0)}`).join(', ')} hr${s.awakeMin ? `, awake ${num(s.awakeMin)} min` : ''}</p>`}<${Vs} v=${f.hours} avg=${mean(prior(f.day).map(d => map.get(d) ?? null))} format=${one} long/></${Card}>`; }
const clock = iso => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
function Ticks({ f }) { const [at, set] = useState(null), { due, done } = f.p, left = due.filter(h => !isDone(f.day, h.id)); if (!due.length) return null;
  const Row = (hs, cls) => hs.map(h => html`<button key=${h.id} class=${`c-${habitColor(h)} ${cls}`} aria-label=${`${h.name}, ${cls === 'got' ? 'done' : 'not done'}`} aria-pressed=${at === h.id} onClick=${() => { buzz(); set(at === h.id ? null : h.id); }}><${Icon} n=${h.icon} fill size=${18}/></button>`), cur = due.find(h => h.id === at);
  return html`<${Card} title=${cur ? cur.name : `${done.length} of ${due.length} habits done`} icon="check-circle" c="gold"><div class="rp-ticks">${Row(done, 'got')}</div>${left.length > 0 && html`<p class="quiet rp-gap">${f.day === dayKey() ? 'Not done yet' : 'Missed'}</p><div class="rp-ticks">${Row(left, 'left')}</div>`}</${Card}>`; }
function Moments({ f }) { const g = f.moments.filter(m => m.good), b = f.moments.filter(m => !m.good), Side = (ms, title, icon, c, half) => ms.length > 0 && html`<${Card} half=${half} title=${title} icon=${icon} c=${c}><ul class="rp-list">${ms.map(m => html`<li key=${m.id}>${m.text}</li>`)}</ul></${Card}>`; const both = g.length > 0 && b.length > 0;
  return html`${Side(g, 'Good', 'thumbs-up', 'green', both)}${Side(b, 'Not so good', 'thumbs-down', 'red', both)}`; }
const Said = ({ rows }) => { const on = rows.filter(r => filled(r[2])); return on.length > 0 && html`<${Card} c="blue"><div class="rp-rows">${on.map(([icon, label, text]) => html`<div key=${label}><${Icon} n=${icon} fill size=${18}/><p><small>${label}</small>${text}</p></div>`)}</div></${Card}>`; };
function Events({ day, title }) { const on = feed('calendar')?.data, ev = on ? eventsOn(day) : []; if (day < dayKey() && !ev.length) return null;
  return html`<${Card} half title=${title} icon="calendar-blank" c="blue">${!on ? html`<p class="quiet">Calendar not connected yet. <a href="#/settings/calendar">Connect</a></p>` : ev.length ? html`<div class="rp-ev">${ev.slice(0, 4).map(e => html`<p key=${e.id}><b>${e.name}</b><span>${fmtTime(e.t)}</span></p>`)}${ev.length > 4 && html`<small>${ev.length - 4} more</small>`}</div>` : html`<p class="quiet">Nothing planned. The day is yours.</p>`}</${Card}>`; }
function Streaks({ f }) { const s = f.p.done.map(h => ({ h, s: streakOf(h, f.day) })).filter(x => x.s.streak > 1).sort((a, b) => b.s.streak - a.s.streak).slice(0, 4);
  return html`<${Card} half title="Streaks grew" icon="fire" c="red">${s.length ? html`<div class="rp-ev">${s.map(({ h, s }) => html`<p key=${h.id}><b>${h.name}</b><span class=${s.streak === s.best ? 'gold' : ''}>${s.streak}${s.streak === s.best ? ' best' : ' days'}</span></p>`)}</div>` : html`<p class="quiet">Two days in a row starts one.</p>`}</${Card}>`; }
function Insight({ day }) { const all = findings(gather(), day).slice(0, 5), x = all[((daysBetween('2027-01-01', day) % all.length) + all.length) % all.length]; return x ? html`<${Card} half title="About you" icon=${x.icon} c="violet"><p class="rp-insight">${x.text}</p><small>${x.detail}</small></${Card}>` : null; }
const Quote = ({ day, part }) => html`<p class="rp-quote">${lineOfHour(toDate(day) / 24 + (part === 'pm' ? 432e5 : 0))}</p>`;
const Rank = ({ day }) => { const t = rankText(rankIn(ratings(), day), day.slice(0, 7) === dayKey().slice(0, 7) ? 'this month' : 'in ' + toDate(day).toLocaleDateString('en-US', { month: 'long' })); return t && html`<p class="rp-rank"><${Icon} n="trophy" fill size=${17}/>${t}</p>`; };
const WANTED = { yes: 'You wanted to, and you did', partly: 'You wanted to, and partly did', no: 'You wanted to, not this time' };

function Todos({ day }) { const open = list('todo').filter(t => !t.done);
  return html`<${Card} half title="To-dos" icon="list-checks" c="gold" to="todo">${open.length ? html`<div class="rp-ev">${open.slice(0, 4).map(t => html`<p key=${t.id}><b>${t.title}</b></p>`)}${open.length > 4 && html`<small>${open.length - 4} more</small>`}</div>` : html`<p class="quiet">Nothing waiting.</p>`}</${Card}>`; }
/** Timed things to read, nothing to answer. */
function Extras({ day }) { const cal = feed('calendar')?.data?.events, box = crumblFor(day, feed('crumbl')?.data);
  return html`${gradesDue(day, cal, feed('canvas')?.data?.events) && html`<${Card} title="Grades" icon="graduation-cap" c="blue" to="school/grades"><p class="rp-insight">Got any new grades this week? Add them when you have a minute.</p></${Card}>`}
    ${box && html`<${Card} title=${box.week ? `Crumbl, week of ${shortDate(box.week)}` : 'Crumbl this week'} icon="bowl-food" c="pink"><ul class="rp-cookies">${box.cookies.map(c => html`<li key=${c.name}>${https(c.image) && html`<img src=${c.image} alt="" width="44" height="44" loading="lazy"/>`}<div><b>${c.name}</b>${c.note && html`<small>${c.note}</small>`}</div></li>`)}</ul>${https(box.url) && html`<a class="link" href=${box.url} target="_blank" rel="noopener">See the lineup</a>`}</${Card}>`}`; }
function Memories({ day }) { const old = memories(list('checkin'), list('moment'), day);
  return old.length > 0 && html`${old.map(m => html`<${Card} key=${m.label} title=${`${m.label}, ${dayDate(m.day)}`} icon="notebook" c="violet"><ul class="rp-list">${m.texts.slice(0, 4).map((t, i) => html`<li key=${i}>${t}</li>`)}</ul></${Card}>`)}`; }
const Replies = ({ exams }) => exams?.length > 0 && html`<${Card} title="Your exam" icon="exam" c="gold">${exams.map(e => html`<p key=${e.title} class="rp-insight">${examReply(e)}</p>${filled(e.note) && html`<p class="quiet">${e.note}</p>`}`)}</${Card}>`;

/** The day's numbers for `nudges`; anything not recorded stays null. */
function factsFor(day) {
  const f = dayFacts(day), st = get('steps:' + day), si = startInfo();
  const missed = f.p.due.filter(h => !isDone(day, h.id) && !h.auto).map(h => h.name);
  return { steps: f.steps, oz: f.oz || null, hours: f.hours, calories: f.food?.calories, protein: f.food?.protein, sugar: f.food?.sugar, sodium: f.food?.sodium, exercise: f.move ? Math.max(f.move, st?.exerciseMin || 0) : st?.exerciseMin ?? null, spent: spend().get(day) ?? null, missed, done: f.p.done.length, soFar: day === dayKey() && new Date().getHours() < 22, when: day === dayKey() ? 'today' : '', before: si.before };
}
const pointed = day => nudges(factsFor(day), { spent: usualSpend(lastN(spend(), 30, addDays(day, -1))) }, settings());
function Nudges({ day }) { const { misses, wins } = pointed(day), far = factsFor(day).soFar;
  return html`${misses.length > 0 && html`<${Card} title=${far ? 'Still short so far' : 'What fell short'} icon="target" c="orange"><div class="rp-nudge">${misses.map(m => html`<p key=${m.key}>${m.text}<small>${m.next}</small></p>`)}</div></${Card}>`}
    ${wins.length > 0 && html`<${Card} title="What went well" icon="thumbs-up" c="green"><ul class="rp-list">${wins.map(w => html`<li key=${w}>${w}</li>`)}</ul></${Card}>`}`; }
/** Each answer of the day against his usual, with two weeks to touch. */
function Trends({ day, part }) {
  const rows = QUESTIONS.filter(q => q.part === part && (q.type === 'scale' || q.type === 'number' || q.id === 'caffeine') && get(`checkin:${part}:${day}`)?.[q.id] != null);
  const at = (q, d) => get(`checkin:${part}:${d}`)?.[q.id] ?? null;
  return rows.length > 0 && html`<h2 class="rp-h">${part === 'am' ? 'This morning' : 'Tonight'} against your usual</h2>${rows.map(q => { const v = at(q, day), avg = usual(lastDays(addDays(day, -1), 30).map(d => at(q, d))), d = avg == null ? 0 : v - avg, same = Math.abs(d) < .05;
    return html`<section class="card half rp-trend c-violet" key=${part + q.id}><h3>${q.short}</h3><div class="rp-v">${one(v)}<small>${q.type === 'scale' ? ' of 10' : ''}</small></div><small class=${`rp-vs ${avg == null || same ? '' : d * (q.worse ? -1 : 1) > 0 ? 'up' : 'down'}`}>${avg == null ? 'Usual shows after 3 days' : same ? `Same as your usual` : `${one(Math.abs(d))} ${d > 0 ? 'above' : 'below'} your usual ${one(avg)}`}</small><${LineChart} label=${`${q.short}, last 14 days`} height=${40} axis=${false} rest="Last 14 days" format=${one} points=${lastDays(day, 14).map(x => ({ x: dayDate(x), y: at(q, x) }))}/></section>`; })}`;
}
function Better({ day }) {
  const all = ratings(), hours = hoursMap(), st = stepCounts(), mv = minutes(), wa = water(), s = settings();
  if (all.size < 10) return null;
  const found = betterDays([...all].filter(([d]) => d <= day).map(([d, rating]) => { const am = get('checkin:am:' + d) || {}, pm = get('checkin:pm:' + d) || {}; return { rating, hours: hours.get(d), steps: st.get(d), stepGoal: s.stepGoal, exercise: mv.get(d), oz: wa.get(d), waterGoal: s.waterGoal, outside: pm.outside, phoneBed: am.phoneBed, scroll: pm.scroll, with: pm.with, studyHours: pm.studyHours }; }));
  return found.length > 0 && html`<${Card} title="What went with your better days" icon="star" c="gold"><div class="rp-ev">${found.map(x => html`<p key=${x.text}><b>${x.text}</b><span>${num(x.withIt)} vs ${num(x.without)}</span></p>`)}</div><p class="quiet">Average day rating with it, then without.</p></${Card}>`;
}
function Rates({ day, title }) { const done = rateable(dataFor(), day).filter(x => x.value != null);
  return done.length > 0 && html`<${Card} title=${title} icon="star" c="violet"><div class="rp-ev">${done.map(x => html`<p key=${x.key}><b>${x.title}</b><span>${one(x.value)} of 10</span></p>${filled(x.thoughts) && html`<p class="quiet">${x.thoughts}</p>`}`)}</div></${Card}>`; }
const top3Text = (am, pm) => lookBack(am, pm).items.map(x => pm ? `${x.text} (${x.done ? 'done' : 'not done'})` : x.text).join(', ');

/** part: 'am' (last night, today, yesterday), 'pm' (today and tomorrow) or 'all' (a past day with every answer). brief: the first morning screen. */
export function DayReport({ day, part, brief }) {
  const si = startInfo(), early = d => !si.before && d < si.start;
  if (early(day)) return html`<p class="quiet rp-none">Your days count from ${dayDate(si.start)}.</p>`;
  const f = dayFacts(day), am = f.am || {}, pm = f.pm || {};
  if (part === 'am') { const prev = addDays(day, -1), y = dayFacts(prev), had = !early(prev) && (y.p.done.length || y.oz || y.am || y.pm || y.moments.length), now = day === dayKey(), top = had && pointed(prev).misses[0];
    return html`<div class="rp-rep">${top && html`<p class="rp-carry"><b>Yesterday:</b> ${top.text} ${top.next}</p>`}<${Night} f=${f}/>${now && html`<${WeatherCard}/>`}<${Events} day=${day} title="Today"/>${now && html`<${Todos} day=${day}/>`}<${Extras} day=${day}/><${Said} rows=${[['target', 'Today you want to', am.plan], ['list-checks', 'Your top 3', top3Text(am)], ['sparkle', 'Would make today great', am.great], ['sparkle', 'Excited for', am.excited], ['arrow-up', 'You said this would make today better', y.pm?.better], ['cloud-check', 'Dream', am.dream], ['notebook', 'You wrote this morning', am.journal], ['note-pencil', 'You wrote last night', y.pm?.journal]]}/>${!brief && html`<${Trends} day=${day} part="am"/><${Answers} f=${f} parts=${['am']}/><${Insight} day=${day}/><${Tiles} f=${f} only=${['Weight']}/>`}
      ${had ? html`<h2 class="rp-h">Yesterday${y.pm?.rating != null && html`<span style=${`background:${dayColor(y.pm.rating)}`}>${y.pm.rating} ${dayWord(y.pm.rating)}</span>`}</h2><${Score} f=${y} title="Day score"/>${!brief && html`<${Tiles} f=${y} skip=${['Sleep', 'Weight']}/><${Ticks} f=${y}/><${Rates} day=${prev} title="What you rated"/>`}<${Moments} f=${y}/>` : ''}${!brief && html`<${Better} day=${day}/>`}<${Memories} day=${day}/>${!brief && html`<${Quote} day=${day}/>`}</div>`; }
  const deep = pm.deep, back = [['target', WANTED[pm.planDone] || 'You wanted to', am.plan], ['list-checks', 'Your top 3', top3Text(am, f.pm)], ['sparkle', 'Would make today great', am.great], ['sparkle', 'Excited for', am.excited], ['note-pencil', 'How it went', pm.note], ['thumbs-up', 'Best part', pm.best], ['mountains', 'Hardest part', pm.hard], ['book-open', 'Learned', pm.learned], ['heart', 'Thankful for', pm.thanks], ['chat-circle', deep?.q || 'Deeper question', deep?.a], ['chat-circle', 'Someone new', pm.newPeopleNote], ['arrow-up', 'What would make tomorrow better', pm.better], ['mountains', 'Thinking ahead', pm.look], ['cloud-check', 'Dream', am.dream], ['notebook', 'Morning writing', am.journal], ['notebook', 'Night writing', pm.journal]];
  const empty = part === 'all' && !f.p.done.length && !f.am && !f.pm && !f.moments.length && !tilesOf(f).length;
  if (empty) return html`<p class="quiet rp-none">Nothing recorded on this day.</p>`;
  return html`<div class="rp-rep"><${Rated} f=${f}/><${Score} f=${f} title="Day score"/><${Rank} day=${day}/><${Nudges} day=${day}/><${Replies} exams=${pm.exams}/><${Tiles} f=${f}/><${Trends} day=${day} part="pm"/>${part === 'all' && html`<${Trends} day=${day} part="am"/>`}<${Moments} f=${f}/><${Said} rows=${back}/><${Rates} day=${day} title="What you rated"/><${Answers} f=${f} parts=${['am', 'pm']}/><${Ticks} f=${f}/><${Better} day=${day}/>
    ${part === 'pm' ? html`<${Extras} day=${day}/><${Streaks} f=${f}/>${day === dayKey() && html`<${Events} day=${addDays(day, 1)} title="Tomorrow"/>`}<${Memories} day=${day}/><${Quote} day=${day} part="pm"/>` : ''}</div>`;
}
/** Every tapped or slid answer. Typed ones are in the quotes above. */
function Answers({ f, parts }) {
  const show = (q, v) => q.type === 'scale' ? `${word(q.words, v)}, ${one(v)} of 10` : q.type === 'number' || q.type === 'hours' ? `${one(v)} hr` : q.type === 'choice' ? q.options.find(o => o[0] === v)?.[1] : q.type === 'person' ? personName(v) : q.type === 'people' ? v.map(personName).filter(Boolean).join(', ') : q.type === 'met' || q.type === 'reached' ? v === 'yes' ? 'Yes' : 'No' : null;
  const rows = QUESTIONS.filter(q => parts.includes(q.part)).map(q => { const v = f[q.part]?.[q.id]; return [q.part + q.id, q.short, filled(v) ? show(q, v) : null]; });
  for (const r of list('relation').filter(r => r.day === f.day && r.score != null)) if (personName(r.person)) rows.push([r.id, `${personName(r.person)}, relationship score`, `${word(words(CLOSE), r.score)}, ${one(r.score)} of 10`]);
  const on = rows.filter(r => filled(r[2]));
  return on.length > 0 && html`<${Card} title="Your answers" icon="notebook" c="violet"><div class="rp-ev">${on.map(([k, t, v]) => html`<p key=${k}><b>${t}</b><span>${v}</span></p>`)}</div></${Card}>`;
}
export default function Report({ arg }) { const r = useMemo(() => parseArg(arg, dayKey()), [arg]); return html`<${Flow} key=${`${r.part}${r.day}${r.edit}`} ...${r}/>`; }
