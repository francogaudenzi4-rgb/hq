// Morning and night reports: one question per screen, saved as he goes, then the day on one page.
import { html, useState, useEffect, useRef, useMemo, Icon, Card, Spark, Gauge, Rings, Count, go, buzz, burst, toast, num, money, shortDate } from '../ui.js';
import { useStore, list, get, has, add, put, patch, remove, feed, settings } from '../store.js';
import { dayKey, addDays, lastDays, toDate, daysBetween, checkId, isDue, isEnd, fmtTime } from '../logic.js';
import { dayFacts, dayColor, dayWord, isDone, byDay, lastN, mean, water, sleepHours, minutes, steps as stepCounts, calories, spend, weights, habits, streakOf } from '../data.js';
import { FEEL, ENERGY, Moods, habitColor, toggleHabit, eventsOn, lineOfHour } from '../parts.js';
import { openLog } from '../log.js'; import { findings } from '../insights.js'; import { gather } from '../gather.js'; import { initials } from '../people-logic.js';
import { parseArg, stepsFor, resumeStep, filled, peopleFor, counts, ratingsOf, rankIn, rankText } from '../report-logic.js';

const SLEPT = [['smiley-sad', 'Terrible'], ['smiley-nervous', 'Badly'], ['smiley-meh', 'Okay'], ['smiley', 'Well'], ['smiley-wink', 'Great']];
const STRESS = [['smiley-wink', 'Calm'], ['smiley', 'A little'], ['smiley-meh', 'Some'], ['smiley-nervous', 'Stressed'], ['smiley-sad', 'Overloaded']];
const CLOSE = [['smiley-sad', 'Distant'], ['smiley-nervous', 'A bit off'], ['smiley-meh', 'Okay'], ['smiley', 'Close'], ['heart', 'Very close']];
const DID = { yes: ['check-circle', 'Yes', 95], partly: ['circle', 'Partly', 55], no: ['x', 'Not today', 25] };
const TINT = [8, 30, 52, 74, 96], word = (set, v) => set[v - 1]?.[1];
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
const Choice = ({ set, value, onPick, label, flip }) => html`<div class="rp-pick" role="group" aria-label=${label}>${[4, 3, 2, 1, 0].map(k => flip ? 4 - k : k).map(k => html`<button key=${k} aria-pressed=${value === k + 1} style=${`--day:${dayColor(TINT[flip ? 4 - k : k])}`} onClick=${() => { buzz(); onPick(k + 1); }}><${Icon} n=${set[k][0]} fill size=${30}/><b>${set[k][1]}</b><span>${k + 1}</span></button>`)}</div>`;
/** The last two weeks of the same answer, so a tap has something to compare with. */
function Trail({ part, field, day }) {
  const v = lastDays(addDays(day, -1), 14).map(d => get(`checkin:${part}:${d}`)?.[field] ?? null), n = v.filter(x => x != null).length; if (n < 3) return null;
  return html`<div class="rp-trail"><span>Last 2 weeks<b>${num(mean(v), 1)} of 5</b></span><${Spark} values=${v} color="var(--day)"/></div>`;
}
const Mood = (part, field, set, label, flip) => ({ day, doc, pick }) => html`<${Choice} set=${set} label=${label} flip=${flip} value=${doc?.[field]} onPick=${v => pick({ [field]: v })}/><${Trail} part=${part} field=${field} day=${day}/>`;

function SleepStep({ day, doc, save, pick }) {
  const s = get('sleep:' + day), usual = mean(lastN(hoursMap(), 14, addDays(day, -1))), [h, change, flush] = useDraft(doc?.hours ?? null, v => save({ hours: v })), shown = h ?? Math.round((usual ?? 8) * 4) / 4;
  return html`${s ? html`<p class="rp-fact"><${Icon} n="watch" fill size=${17}/>${num(s.hours, 1)} hours on your watch</p>` : html`<div class="rp-hours"><div><span>Hours asleep</span><b class=${h == null ? 'dim' : ''}>${h == null ? 'Slide' : num(h, 2)}</b></div><input type="range" min="2" max="13" step=".25" aria-label="Hours asleep" value=${shown} style=${`--p:${(shown - 2) / 11 * 100}%;--c:var(--violet)`} onInput=${e => change(+e.target.value)} onChange=${flush} onClick=${e => { if (h == null) { change(+e.target.value); flush(); } }}/></div>`}
    <${Choice} set=${SLEPT} label="How you slept" value=${doc?.feel} onPick=${v => s || h != null ? pick({ feel: v }) : save({ feel: v })}/>`;
}
function WeightStep({ day, next, type }) {
  const own = get('weight:' + day), past = weights().filter(w => w.day < day), last = past.at(-1), goal = settings().weightGoal;
  const [lb, change, flush] = useDraft(own?.lb ?? last?.lb ?? '', v => { if (!(+v >= 50 && +v <= 600) || own?.lb === +v) return; put('weight', 'weight:' + day, { day, lb: +v, source: 'manual' }); for (const h of habits()) if (h.auto === 'weight' && isDue(h, day) && !isDone(day, h.id)) put('check', checkId(day, h.id), { day, habit: h.id, at: nowIso(), auto: true }); });
  const to = v => { change(v); type(v); }, step = d => { buzz(); to(Math.round((+lb + d) * 10) / 10); }, diff = last && +lb ? +lb - last.lb : null;
  return html`<div class="rp-weight"><button aria-label="0.2 less" disabled=${!+lb} onClick=${() => step(-.2)}><${Icon} n="minus" size=${26}/></button><label><input type="number" inputmode="decimal" min="50" max="600" step="any" placeholder="--" aria-label="Weight in pounds" value=${lb} onInput=${e => to(e.target.value)}/><span>pounds</span></label><button aria-label="0.2 more" disabled=${!+lb} onClick=${() => step(.2)}><${Icon} n="plus" size=${26}/></button></div>
    ${last && html`<p class="rp-fact">${Math.abs(diff) < .05 ? 'Same as' : `${num(Math.abs(diff), 1)} ${diff > 0 ? 'more' : 'less'} than`} ${shortDate(last.day)}${goal && +lb ? html`<span>${Math.abs(goal - lb) < .05 ? 'At your goal' : `${num(Math.abs(goal - lb), 1)} from ${goal}`}</span>` : ''}</p>`}
    <button class="btn wide rp-main" disabled=${!(+lb >= 50 && +lb <= 600)} onClick=${() => { buzz(); change(lb); flush(); next(); }}>${own ? 'Saved. Continue' : +lb ? `Log ${num(+lb, 1)} lb` : 'Type your weight'}</button>
    ${past.length > 2 && html`<div class="rp-trail"><span>Last ${Math.min(30, past.length)} weigh-ins<b>${num(past.at(-Math.min(30, past.length)).lb, 1)} to ${num(last.lb, 1)}</b></span><${Spark} values=${past.slice(-30).map(w => w.lb)} color="var(--orange)"/></div>`}`;
}
function PlanStep({ day, doc, save, type }) {
  const plan = doc?.plan?.trim(), on = plan && list('todo').some(t => t.title === plan), before = get('checkin:pm:' + addDays(day, -1))?.better;
  return html`${filled(before) && html`<p class="rp-said"><small>Last night you said this would make today better</small>${before}</p>`}<${Write} label="What you want to do today" place="One thing is enough" value=${doc?.plan} onSave=${v => save({ plan: v })} onType=${type}/>
    ${plan && html`<button class="chip rp-todo" aria-pressed=${!!on} disabled=${on} onClick=${e => { buzz(); burst(e.currentTarget); const id = add('todo', { title: plan, due: day }); toast('Added to your to-dos', () => remove(id)); }}><${Icon} n=${on ? 'check-circle' : 'list-checks'} fill size=${18}/>${on ? 'On your to-do list' : 'Also add it as a to-do'}</button>`}`;
}
const TextStep = (field, label, place) => ({ doc, save, type }) => html`<${Write} label=${label} place=${place} value=${doc?.[field]} onSave=${v => save({ [field]: v })} onType=${type}/>`;

const TRACK = `linear-gradient(90deg,${[1, 20, 40, 60, 80, 100].map(dayColor).join()})`;
function RatingStep({ day, doc, save, setLive }) {
  const all = ratings(), avg = mean([...all].filter(([d]) => d !== day).map(x => x[1])), yesterday = get('checkin:pm:' + addDays(day, -1))?.rating, [r, change, flush] = useDraft(doc?.rating ?? null, v => save({ rating: v })), at = r ?? Math.round(avg ?? 50);
  const to = v => { const n = Math.max(1, Math.min(100, v)); if (r == null || dayWord(n) !== dayWord(r)) buzz(); change(n); setLive(n); };
  return html`<div class="rp-rate" aria-hidden="true"><b class=${r == null ? 'dim' : ''}>${r ?? '--'}</b><span>${r == null ? 'Slide to rate it' : dayWord(r)}</span></div>
    <div class="rp-slide"><div class="rp-track">${avg != null && html`<i style=${`left:calc(18px + (100% - 36px) * ${(avg - 1) / 99})`}><small>your average ${num(avg)}</small></i>`}<input type="range" min="1" max="100" step="1" style=${`--track:${TRACK}`} class=${r == null ? 'unset' : ''} aria-label="How good today was" aria-valuetext=${r == null ? 'Not rated yet' : `${r}, ${dayWord(r)}`} value=${at} onInput=${e => to(+e.target.value)} onChange=${flush} onClick=${e => { if (r == null) { to(+e.target.value); flush(); } }}/></div>
    <div class="rp-fine"><button aria-label="One less" onClick=${() => { to(at - 1); flush(); }}><${Icon} n="minus" size=${20}/></button><span>${yesterday != null ? `Yesterday was ${yesterday}` : 'From 1 to 100'}</span><button aria-label="One more" onClick=${() => { to(at + 1); flush(); }}><${Icon} n="plus" size=${20}/></button></div></div>`;
}
const HabitStep = which => ({ day, ctx }) => { const hs = ctx[which], n = hs.filter(h => isDone(day, h.id)).length;
  return html`<p class="rp-fact"><b>${n}</b> of ${hs.length} done</p><div class="habits rp-habits">${hs.map(h => { const on = isDone(day, h.id); return html`<button key=${h.id} class=${`habit c-${habitColor(h)}${on ? ' done' : ''}`} aria-pressed=${on} onClick=${e => h.auto === 'weight' && !on && day === dayKey() ? (buzz(), openLog('weight')) : toggleHabit(h, day, e.currentTarget)}><div class="top"><${Icon} n=${h.icon} fill size=${22}/>${on && html`<${Icon} n="check-circle" fill size=${19} cls="tick"/>`}</div><span>${h.name}</span></button>`; })}</div>`; };
function FoodStep({ day, type }) {
  const old = get('nutrition:' + day), goal = settings().calorieGoal, usual = mean(lastN(calories(), 14, addDays(day, -1))), [c, change] = useDraft(old?.calories ?? '', v => { if (+v > 0 && +v <= 20000) put('nutrition', 'nutrition:' + day, { source: 'manual', ...old, day, calories: Math.round(+v) }); }), to = v => { change(v); type(v); };
  return html`<label class="rp-num"><input type="number" inputmode="numeric" min="0" max="20000" placeholder="--" aria-label="Calories today" value=${c} onInput=${e => to(e.target.value)}/><span>${goal ? `calories, goal ${num(goal)}` : 'calories'}</span></label>
    <p class="quiet rp-mid">A rough number is fine${usual ? `. You average ${num(usual)}` : ''}.</p><div class="chips rp-mid">${[1500, 1800, 2000, 2300, 2600, 3000].map(n => html`<button class="chip c-orange" aria-pressed=${+c === n} onClick=${() => { buzz(); to(n); }}>${num(n)}</button>`)}</div>`;
}
function PeopleStep({ day, ctx, next }) {
  const pick = (p, score) => { put('relation', `relation:${day}:${p.id}`, { day, person: p.id, score }); if (ctx.people.every(x => x.id === p.id || has(`relation:${day}:${x.id}`))) next(); };
  return ctx.people.map(p => { const v = get(`relation:${day}:${p.id}`)?.score, was = lastDays(addDays(day, -1), 30).map(d => get(`relation:${d}:${p.id}`)?.score ?? null); return html`<section class="card c-pink rp-person" key=${p.id}><header><span class="rp-face" aria-hidden="true">${initials(p.name)}</span><div><b>${p.name}</b><small>${mean(was) != null ? `Usually ${num(mean(was), 1)} of 5` : p.group || ''}</small></div></header><${Moods} set=${CLOSE} label=${`How close you feel to ${p.name}`} value=${v} onPick=${s => pick(p, s)}/></section>`; });
}
function LookStep({ day, doc, save, pick, type }) {
  const am = get('checkin:am:' + day) || {}, ex = filled(am.excited), put1 = v => ex ? save({ planDone: v }) : pick({ planDone: v });
  return html`${filled(am.plan) && html`<p class="rp-said"><small>This morning you wanted to</small>${am.plan}</p><div class="rp-did" role="group" aria-label="Did it happen">${Object.entries(DID).map(([k, [i, t, c]]) => html`<button aria-pressed=${doc?.planDone === k} style=${`--day:${dayColor(c)}`} onClick=${e => { buzz(); if (k === 'yes') burst(e.currentTarget); put1(k); }}><${Icon} n=${i} fill size=${24}/>${t}</button>`)}</div>`}
    ${ex && html`<p class="rp-said"><small>You were excited for</small>${am.excited}</p><${Write} rows=${2} label="How it went" place="How was it? (optional)" value=${doc?.note} onSave=${v => save({ note: v })} onType=${type}/>`}`;
}
function Logged({ m }) { return html`<div class="rp-moment"><${Icon} n=${m.good ? 'thumbs-up' : 'thumbs-down'} fill size=${18} cls=${m.good ? 'up' : 'down'}/><${Write} rows=${1} label="Edit this" value=${m.text} onSave=${t => t.trim() && has(m.id) && patch(m.id, { text: t }, 'moment')}/><button class="icon-btn" aria-label=${`Remove ${m.text}`} onClick=${() => { buzz(); toast('Removed', remove(m.id)); }}><${Icon} n="x" size=${16}/></button></div>`; }
const MomentStep = good => ({ day, type }) => {
  const mine = list('moment').filter(m => m.day === day && !!m.good === good).sort((a, b) => a.at < b.at ? -1 : 1), [t, change, flush, set] = useDraft('', v => { if (v.trim()) add('moment', { day, good, text: v.trim(), at: nowIso() }); set(''); });
  return html`${mine.map(m => html`<${Logged} key=${m.id} m=${m}/>`)}<form class="rp-add" onSubmit=${e => { e.preventDefault(); if (!t.trim()) return; buzz(); flush(); type(''); }}><textarea class="rp-write" rows=${2} aria-label=${good ? 'A good thing' : 'A bad thing'} placeholder=${mine.length ? 'Another one' : good ? 'Even something small' : 'Write it down and let it go'} value=${t} onInput=${e => { change(e.target.value); type(e.target.value); }}></textarea><button class="btn soft" disabled=${!t.trim()}><${Icon} n="plus" size=${17}/>Add</button></form>`;
};

const STEPS = {
  am: { sleep: ['How did you sleep?', SleepStep], energy: ['How much energy do you have?', Mood('am', 'energy', ENERGY, 'Energy')], mood: ['How do you feel?', Mood('am', 'mood', FEEL, 'Mood')], weight: ['Step on the scale', WeightStep], plan: ['What do you want to do today?', PlanStep], excited: ['What are you excited for?', TextStep('excited', 'What you are excited for', 'Big or small, today or later')] },
  pm: { rating: ['How good was today?', RatingStep], energy: ['How is your energy now?', Mood('pm', 'energy', ENERGY, 'Energy')], stress: ['How stressed were you?', Mood('pm', 'stress', STRESS, 'Stress', true)], habits: ['How did these go today?', HabitStep('end')], more: ['Anything else you did?', HabitStep('open')], food: ['How much did you eat?', FoodStep], people: ['How close do you feel?', PeopleStep], look: ['Think back to this morning', LookStep], good: ['What went well?', MomentStep(true)], bad: ['What went wrong?', MomentStep(false)], better: ['What would make tomorrow better?', TextStep('better', 'What would make tomorrow better', 'You will see this in the morning')] },
};
const answered = (id, { part, day, doc, ctx }) => { const of = good => list('moment').some(m => m.day === day && !!m.good === good), any = hs => hs.some(h => isDone(day, h.id));
  return id === 'weight' ? has('weight:' + day) : id === 'food' ? has('nutrition:' + day) : id === 'habits' ? any(ctx.end) : id === 'more' ? any(ctx.open) : id === 'people' ? ctx.people.some(p => has(`relation:${day}:${p.id}`)) : id === 'good' ? of(true) : id === 'bad' ? of(false) : id === 'look' ? filled(doc?.planDone) || filled(doc?.note) : filled(doc?.[id === 'sleep' ? 'feel' : id]); };

function Flow({ part, day, edit }) {
  useStore(); const id = `checkin:${part}:${day}`, doc = get(id), key = `${part}/${day}/`, body = useRef(), beat = useRef(), from = useRef(null);
  // Fixed when it opens, so answering something never removes the screen he is on.
  const [ctx] = useState(() => { const f = dayFacts(day), am = f.am || {}, c = { end: f.p.due.filter(isEnd), open: f.p.now, people: peopleFor(list('person'), day) }; return { ...c, steps: stepsFor(part, { weight: !!f.weight, food: !!f.food, end: c.end.length, open: c.open.length, people: c.people.length, plan: am.plan?.trim(), excited: am.excited?.trim() }) }; });
  const [i, setI] = useState(() => { const s = localStorage.getItem('hq-report') || ''; return edit ? 0 : resumeStep(ctx.steps, doc, s.startsWith(key) ? s.slice(key.length) : null); });
  const [dir, setDir] = useState(1), [typed, setTyped] = useState(false), [live, setLive] = useState(null), [view, setView] = useState(null), n = ctx.steps.length, step = ctx.steps[i], end = i >= n;
  const save = p => patch(id, { day, part, ...p }, 'checkin');
  const move = to => { clearTimeout(beat.current); const k = Math.max(0, Math.min(n, to)); if (k === i) return; setDir(k > i ? 1 : -1); setTyped(false); setLive(null); setI(k); localStorage.setItem('hq-report', key + (ctx.steps[k] || 'report')); };
  const next = () => { clearTimeout(beat.current); beat.current = setTimeout(() => move(i + 1), 430); }, pick = p => { save(p); next(); };
  const close = () => { clearTimeout(beat.current); buzz(); go(day === dayKey() ? 'today' : 'journal'); };
  const finish = e => { buzz(); const old = doc?.doneAt; if (!old) save({ doneAt: nowIso() }); localStorage.removeItem('hq-report'); if (old) return close(); burst(e.currentTarget, tone == null ? 'var(--gold)' : dayColor(tone)); beat.current = setTimeout(close, 620); };
  useEffect(() => () => clearTimeout(beat.current), []);
  useEffect(() => { body.current?.scrollTo(0, 0); body.current?.querySelector('h1')?.focus({ preventScroll: true }); }, [i]);
  useEffect(() => { const esc = e => e.key === 'Escape' && !document.querySelector('dialog[open]') && close(); addEventListener('keydown', esc); return () => removeEventListener('keydown', esc); });
  // The keyboard covers fixed screens on iPhones, so shrink to the part that is still visible.
  useEffect(() => { const v = window.visualViewport; if (!v) return; const f = () => setView(innerHeight - v.height > 120 ? `height:${v.height}px;top:${v.offsetTop}px;bottom:auto;` : null); v.addEventListener('resize', f); v.addEventListener('scroll', f); return () => { v.removeEventListener('resize', f); v.removeEventListener('scroll', f); }; }, []);
  const swipe = { onTouchStart: e => { from.current = e.touches.length > 1 || e.target.closest('input,textarea,.chart') ? null : [e.touches[0].clientX, e.touches[0].clientY]; }, onTouchEnd: e => { const a = from.current; from.current = null; if (!a) return; const x = e.changedTouches[0].clientX - a[0], y = e.changedTouches[0].clientY - a[1]; if (Math.abs(x) > 60 && Math.abs(x) > Math.abs(y) * 1.8) move(i + (x < 0 ? 1 : -1)); } };
  const tone = part === 'pm' ? live ?? doc?.rating : null, [ask, Step] = STEPS[part][step] || [], ok = typed || live != null || (!end && answered(step, { part, day, doc, ctx })), type = v => setTyped(filled(v) && v !== '');
  return html`<div class=${`rp c-${part === 'am' ? 'orange' : 'violet'}`} role="dialog" aria-modal="true" aria-label=${part === 'am' ? 'Morning report' : 'Night report'} style=${`${view || ''}--day:${tone == null ? 'var(--c)' : dayColor(tone)}`}>
    <header class="rp-top"><div class="rp-seg" role="progressbar" aria-label="Progress" aria-valuemin="0" aria-valuemax=${n} aria-valuenow=${Math.min(i, n)}>${ctx.steps.map((s, k) => html`<i key=${s} class=${k < i ? 'on' : k === i ? 'at' : ''}></i>`)}</div>
      <div><span><${Icon} n=${part === 'am' ? 'sun-horizon' : 'moon-stars'} fill size=${17}/>${day === dayKey() ? part === 'am' ? 'Morning' : 'Tonight' : shortDate(day)}</span><button class="icon-btn" aria-label="Close and keep answers" onClick=${close}><${Icon} n="x"/></button></div></header>
    <div class="rp-body" ref=${body} ...${swipe}>${end ? html`<div class="rp-step rp-end" key="end"><h1 tabindex="-1">${part === 'am' ? 'Your morning report' : 'Your night report'}</h1><p class="rp-date">${longDay(day)}</p><${DayReport} day=${day} part=${part}/></div>`
      : html`<div class=${`rp-step rp-s-${step}`} key=${step} style=${`--dir:${dir}`}><h1 tabindex="-1">${ask}</h1><${Step} ...${{ day, part, doc, ctx, save, pick, next, type, setLive }}/></div>`}</div>
    <footer class="rp-foot">${end ? html`<button class="btn soft" onClick=${() => { buzz(); move(0); }}>Edit answers</button><button class="btn" onClick=${finish}>${doc?.doneAt ? 'Done' : 'Finish'}</button>`
      : html`<button class="icon-btn" aria-label="Back" disabled=${!i} onClick=${() => { buzz(); move(i - 1); }}><${Icon} n="caret-left"/></button><button class=${ok ? 'btn' : 'btn soft'} onClick=${() => { buzz(); move(i + 1); }}>${ok ? i === n - 1 ? 'See your report' : 'Next' : 'Skip'}</button>`}</footer></div>`;
}

// ---- the report itself, also shown on the Days page ----
const prior = day => { const s = settings().startDay; return lastDays(addDays(day, -1), 7).filter(d => counts(d, s, day)); };
/** Difference from the 7 days before. dir: 1 more is better, -1 less is better, 0 neither. */
function Vs({ v, avg, format = num, dir = 1, long }) {
  if (v == null || avg == null) return long ? html`<small class="rp-vs">No average yet</small>` : null; const d = v - avg, t = format(Math.abs(d)), flat = !/[1-9]/.test(t);
  return html`<small aria-label=${flat ? null : `${t} ${d > 0 ? "above" : "below"} the 7-day average`} class=${`rp-vs ${flat || !dir ? '' : d * dir > 0 ? 'up' : 'down'}`}>${flat ? 'Same as average' : html`<${Icon} n=${d > 0 ? 'arrow-up' : 'arrow-down'} size=${11}/>${t} ${long ? 'vs 7-day average' : 'vs avg'}`}</small>`;
}
const one = v => num(v, 1);
function tilesOf(f, part = 'pm') {
  const c = (f[part] || {}), from = k => byDay('checkin', x => x[k], x => x.part === part);
  return [['Sleep', 'moon-stars', 'violet', hoursMap, f.hours, one, 'hr', 1], ['Water', 'drop', 'cyan', water, f.oz || null, num, 'oz', 1], ['Exercise', 'person-simple-run', 'lime', minutes, f.move || null, num, 'min', 1], ['Food', 'bowl-food', 'orange', calories, f.food?.calories, num, 'cal', 0], ['Spent', 'credit-card', 'pink', spend, f.spent || null, v => money(v), '', 0], ['Steps', 'person-simple-walk', 'green', stepCounts, f.steps, num, '', 1], ['Pages', 'book-open', 'orange', () => byDay('readlog', r => Math.max(0, r.to - r.from)), f.pages || null, num, '', 1], ['Weight', 'scales', 'orange', () => byDay('weight', w => w.lb), f.weight?.lb, one, 'lb', 0], ['Energy', 'lightning', 'gold', () => from('energy'), c.energy, one, 'of 5', 1], ['Mood', 'smiley', 'pink', () => from('mood'), c.mood, one, 'of 5', 1], ['Stress', 'brain', 'red', () => from('stress'), c.stress, one, 'of 5', -1]].filter(t => t[4] != null);
}
const Tiles = ({ f, part, only, skip = [] }) => { const ts = tilesOf(f, part).filter(t => only ? only.includes(t[0]) : !skip.includes(t[0])); if (!ts.length) return null;
  return html`<div class="rp-tiles">${ts.map(([t, icon, c, get1, v, fm, unit, dir]) => { const map = get1(); return html`<section class=${`card c-${c}`} key=${t}><header><${Icon} n=${icon} fill size=${13}/><h3>${t}</h3></header><div class="rp-v"><${Count} value=${v} format=${fm}/>${unit && html`<small> ${unit}</small>`}</div><${Vs} v=${v} avg=${mean(prior(f.day).map(d => map.get(d) ?? null))} format=${fm} dir=${dir}/><${Spark} height=${22} values=${lastN(map, 7, f.day)}/></section>`; })}</div>`; };
function Score({ f, title }) {
  const avg = useMemo(() => mean(prior(f.day).map(dayFacts).filter(x => x.p.done.length || x.oz || x.am || x.pm).map(x => x.score)), [f.day]);
  return html`<${Card} half title=${title} icon="target" c="gold"><${Rings} size=${116} rings=${[{ value: f.p.done.length, max: f.p.due.length, color: 'var(--gold)', label: 'Habits' }, { value: f.oz, max: f.waterGoal, color: 'var(--cyan)', label: 'Water' }, { value: f.move, max: 30, color: 'var(--lime)', label: 'Exercise' }]}><b>${f.score == null ? '--' : html`<${Count} value=${f.score}/>`}</b></${Rings}><${Vs} v=${f.score} avg=${avg} long/></${Card}>`;
}
function Rated({ f }) { const r = f.pm?.rating; if (r == null) return null; const all = ratings();
  return html`<${Card} half title="Your rating" icon="star" cls="rp-rated"><div style=${`--c:${dayColor(r)}`}><${Gauge} value=${r} size=${148} label="Your rating"><b class="rp-huge"><${Count} value=${r}/></b></${Gauge}><p class="rp-word">${dayWord(r)}</p></div><${Vs} v=${r} avg=${mean(prior(f.day).map(d => all.get(d) ?? null))} long/></${Card}>`; }
const STAGES = [['deep', '#6d5ce0', 'Deep'], ['core', '#a48bff', 'Core'], ['rem', '#d9ceff', 'REM']];
function Night({ f }) { if (f.hours == null) return null; const s = f.sleep, staged = s && STAGES.some(([k]) => s[k]), map = hoursMap();
  return html`<${Card} half title="Last night" icon="moon-stars" c="violet"><${Gauge} value=${f.sleepScore ?? 0} size=${134} label="Sleep score, our estimate"><b class="rp-huge"><${Count} value=${f.hours} format=${one}/></b></${Gauge}><p class="rp-word">hours${f.sleepScore != null ? html`<small>Score ${f.sleepScore}, our estimate</small>` : ''}</p>${staged && html`<div class="rp-stages" role="img" aria-label=${STAGES.map(([k, , t]) => `${t} ${one(s[k] || 0)} hours`).join(', ')}>${STAGES.map(([k, c]) => html`<i style=${`flex:${s[k] || 0};background:${c}`}></i>`)}</div>`}<${Vs} v=${f.hours} avg=${mean(prior(f.day).map(d => map.get(d) ?? null))} format=${one} long/></${Card}>`; }
function Ticks({ f }) { const [at, set] = useState(null), { due, done } = f.p, left = due.filter(h => !isDone(f.day, h.id)); if (!due.length) return null;
  const Row = (hs, cls) => hs.map(h => html`<button key=${h.id} class=${`c-${habitColor(h)} ${cls}`} aria-label=${`${h.name}, ${cls === 'got' ? 'done' : 'not done'}`} aria-pressed=${at === h.id} onClick=${() => { buzz(); set(at === h.id ? null : h.id); }}><${Icon} n=${h.icon} fill size=${18}/></button>`), cur = due.find(h => h.id === at);
  return html`<${Card} title=${cur ? cur.name : `${done.length} of ${due.length} habits done`} icon="check-circle" c="gold"><div class="rp-ticks">${Row(done, 'got')}</div>${left.length > 0 && html`<p class="quiet rp-gap">${f.day === dayKey() ? 'Not ticked' : 'Missed'}</p><div class="rp-ticks">${Row(left, 'left')}</div>`}</${Card}>`; }
function Moments({ f }) { const g = f.moments.filter(m => m.good), b = f.moments.filter(m => !m.good), Side = (ms, title, icon, c, half) => ms.length > 0 && html`<${Card} half=${half} title=${title} icon=${icon} c=${c}><ul class="rp-list">${ms.map(m => html`<li key=${m.id}>${m.text}</li>`)}</ul></${Card}>`; const both = g.length > 0 && b.length > 0;
  return html`${Side(g, 'Good', 'thumbs-up', 'green', both)}${Side(b, 'Not so good', 'thumbs-down', 'red', both)}`; }
const Said = ({ rows }) => { const on = rows.filter(r => filled(r[2])); return on.length > 0 && html`<${Card} c="blue"><div class="rp-rows">${on.map(([icon, label, text]) => html`<div key=${label}><${Icon} n=${icon} fill size=${18}/><p><small>${label}</small>${text}</p></div>`)}</div></${Card}>`; };
function Events({ day, title }) { const on = feed('calendar')?.data, ev = on ? eventsOn(day) : []; if (day < dayKey() && !ev.length) return null;
  return html`<${Card} half title=${title} icon="calendar-blank" c="blue">${!on ? html`<p class="quiet">Calendar not connected yet. <a href="#/settings/calendar">Connect</a></p>` : ev.length ? html`<div class="rp-ev">${ev.slice(0, 4).map(e => html`<p key=${e.id}><b>${e.name}</b><span>${fmtTime(e.t)}</span></p>`)}${ev.length > 4 && html`<small>${ev.length - 4} more</small>`}</div>` : html`<p class="quiet">Nothing planned. The day is yours.</p>`}</${Card}>`; }
function Streaks({ f }) { const s = f.p.done.map(h => ({ h, s: streakOf(h, f.day) })).filter(x => x.s.streak > 1).sort((a, b) => b.s.streak - a.s.streak).slice(0, 4);
  return html`<${Card} half title="Streaks grew" icon="fire" c="red">${s.length ? html`<div class="rp-ev">${s.map(({ h, s }) => html`<p key=${h.id}><b>${h.name}</b><span class=${s.streak === s.best ? 'gold' : ''}>${s.streak}${s.streak === s.best ? ' best' : ' days'}</span></p>`)}</div>` : html`<p class="quiet">Two days in a row starts one. Tomorrow is day two.</p>`}</${Card}>`; }
function Insight({ day }) { const all = findings(gather(), day).slice(0, 5), x = all[((daysBetween('2027-01-01', day) % all.length) + all.length) % all.length]; return x ? html`<${Card} half title="About you" icon=${x.icon} c="violet"><p class="rp-insight">${x.text}</p><small>${x.detail}</small></${Card}>` : null; }
const Quote = ({ day, part }) => html`<p class="rp-quote">${lineOfHour(toDate(day) / 24 + (part === 'pm' ? 432e5 : 0))}</p>`;
const Rank = ({ day }) => { const t = rankText(rankIn(ratings(), day), day.slice(0, 7) === dayKey().slice(0, 7) ? 'this month' : 'in ' + toDate(day).toLocaleDateString('en-US', { month: 'long' })); return t && html`<p class="rp-rank"><${Icon} n="trophy" fill size=${17}/>${t}</p>`; };
const WANTED = { yes: 'You wanted to, and you did', partly: 'You wanted to, and partly did', no: 'You wanted to, not this time' };

/** part: 'am' (last night, yesterday, today), 'pm' (today and tomorrow) or 'all' (a past day with every answer). */
export function DayReport({ day, part }) {
  const f = dayFacts(day), am = f.am || {}, pm = f.pm || {};
  if (part === 'am') { const y = dayFacts(addDays(day, -1)), had = y.p.done.length || y.oz || y.am || y.pm || y.moments.length;
    return html`<div class="rp-rep"><${Night} f=${f}/>${had ? html`<${Score} f=${y} title="Yesterday"/>` : ''}<${Said} rows=${[['target', 'Today you want to', am.plan], ['sparkle', 'Excited for', am.excited], ['arrow-up', 'You said this would make today better', y.pm?.better]]}/><${Events} day=${day} title="Today"/><${Insight} day=${day}/><${Tiles} f=${f} part="am" only=${['Weight', 'Energy', 'Mood']}/>
      ${had ? html`<h2 class="rp-h">Yesterday${y.pm?.rating != null && html`<span style=${`background:${dayColor(y.pm.rating)}`}>${y.pm.rating} ${dayWord(y.pm.rating)}</span>`}</h2><${Tiles} f=${y} skip=${['Sleep', 'Weight']}/><${Ticks} f=${y}/><${Moments} f=${y}/>` : ''}<${Quote} day=${day}/></div>`; }
  const back = [['target', WANTED[pm.planDone] || 'You wanted to', am.plan], ['sparkle', 'Excited for', am.excited], ['note-pencil', 'How it went', pm.note], ['arrow-up', 'What would make tomorrow better', pm.better], ['mountains', 'Thinking ahead', pm.look]];
  const empty = part === 'all' && !f.p.done.length && !f.am && !f.pm && !f.moments.length && !tilesOf(f).length;
  if (empty) return html`<p class="quiet rp-none">Nothing was logged on this day.</p>`;
  return html`<div class="rp-rep"><${Rated} f=${f}/><${Score} f=${f} title="Day score"/><${Rank} day=${day}/><${Tiles} f=${f}/><${Moments} f=${f}/><${Said} rows=${back}/><${Ticks} f=${f}/>
    ${part === 'pm' ? html`<${Streaks} f=${f}/>${day === dayKey() && html`<${Events} day=${addDays(day, 1)} title="Tomorrow"/>`}<${Quote} day=${day} part="pm"/>` : html`<${Answers} f=${f}/>`}</div>`;
}
function Answers({ f }) {
  const a = f.am || {}, p = f.pm || {}, of = (set, v) => v ? `${word(set, v)}, ${v} of 5` : null, near = list('relation').filter(r => r.day === f.day).map(r => [get(r.person)?.name, word(CLOSE, r.score)]).filter(x => x[0]);
  const rows = [['Slept', of(SLEPT, a.feel)], ['Morning energy', of(ENERGY, a.energy)], ['Morning mood', of(FEEL, a.mood)], ['Morning note', a.note], ['Night energy', of(ENERGY, p.energy)], ['Stress', of(STRESS, p.stress)], ...near].filter(r => filled(r[1]));
  return rows.length > 0 && html`<${Card} title="Your answers" icon="notebook" c="violet"><div class="rp-ev">${rows.map(([t, v]) => html`<p key=${t}><b>${t}</b><span>${v}</span></p>`)}</div></${Card}>`;
}
export default function Report({ arg }) { const r = useMemo(() => parseArg(arg, dayKey()), [arg]); return html`<${Flow} key=${`${r.part}${r.day}${r.edit}`} ...${r}/>`; }
