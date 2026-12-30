// Pure rules for the About you page. No browser APIs, so node can test them.
import { addDays, avg, countsFrom, daysBetween, keyOf, lastDays, toDate, weekday } from './logic.js';
import { dailySpend, merchantOf } from './finance.js';

const n0 = v => Math.round(v).toLocaleString('en-US'), n1 = v => (Math.round(v * 10) / 10).toLocaleString('en-US');
const of10 = v => `${n1(v)} of 10`, share = v => `${Math.round(v * 100)}% of days`, hrs = v => `${n1(v)} h`;
/** Minutes after noon, so 11:50 pm and 12:10 am sit 20 minutes apart. */
const afterNoon = iso => { const t = new Date(iso), m = (t.getHours() * 60 + t.getMinutes() + 720) % 1440; return Number.isNaN(m) ? null : m; };
const clock = v => { const m = (Math.round(v) + 720) % 1440, h = Math.floor(m / 60); return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
const known = v => v != null && !Number.isNaN(v);
const mean = v => { const k = v.filter(known); return k.length ? avg(k) : null; };

/** good: 1 when more is better, -1 when less is. min: the smallest gap worth mentioning. tip: one thing to try, for what he can act on. */
export const METRICS = {
  rating: { label: 'Day rating', icon: 'star', good: 1, min: 4, max: 100, show: v => `${n0(v)} of 100`, up: 'a better day', down: 'a lower rated day' },
  hours: { label: 'Sleep', icon: 'moon', good: 1, min: .4, show: hrs, up: 'more sleep', down: 'less sleep', tip: 'Head to bed early enough for 8 hours.' },
  next: { label: 'Sleep that night', icon: 'moon', good: 1, min: .4, show: hrs, up: 'more sleep that night', down: 'less sleep that night' },
  slept: { label: 'How well you slept', icon: 'moon', good: 1, min: .8, max: 10, show: of10, up: 'better sleep', down: 'worse sleep' },
  steps: { label: 'Steps', icon: 'person-simple-walk', good: 1, min: 800, show: n0, up: 'more steps', down: 'fewer steps', tip: 'Take a 15 minute walk after a meal.' },
  exercise: { label: 'Exercise', icon: 'fire', good: 1, min: 8, show: v => `${n0(v)} min`, up: 'more exercise', down: 'less exercise', tip: 'Pick a time for 20 minutes of moving.' },
  energy: { label: 'Energy', icon: 'lightning', good: 1, min: .8, max: 10, show: of10, up: 'more energy', down: 'less energy' },
  mood: { label: 'Mood', icon: 'smiley', good: 1, min: .8, max: 10, show: of10, up: 'a happier mood', down: 'a lower mood' },
  stress: { label: 'Stress', icon: 'brain', good: -1, min: .8, max: 10, show: of10, up: 'more stress', down: 'less stress' },
  focus: { label: 'Focus', icon: 'brain', good: 1, min: .8, max: 10, show: of10, up: 'better focus', down: 'worse focus' },
  study: { label: 'Time studying', icon: 'graduation-cap', good: 1, min: .5, show: hrs, up: 'more time studying', down: 'less time studying' },
  outgoing: { label: 'Outgoing', icon: 'users', good: 1, min: .8, max: 10, show: of10, up: 'feeling more outgoing', down: 'feeling less outgoing' },
  proud: { label: 'Proud', icon: 'trophy', good: 1, min: .8, max: 10, show: of10, up: 'feeling prouder of the day', down: 'feeling less proud of the day' },
  fun: { label: 'Fun', icon: 'confetti', good: 1, min: .8, max: 10, show: of10, up: 'more fun', down: 'less fun', tip: 'Do one thing from your fun list.' },
  scroll: { label: 'Scrolling', icon: 'device-mobile', good: -1, min: .8, max: 10, show: of10, up: 'more scrolling', down: 'less scrolling', tip: 'Leave the phone in another room for the first hour.' },
  people: { label: 'With people', icon: 'users', good: 1, min: .2, max: 1, show: share, up: 'more time with people', down: 'less time with people', tip: 'Make one small plan with someone.' },
  outside: { label: 'Got outside', icon: 'sun', good: 1, min: .2, max: 1, show: share, up: 'getting outside', down: 'staying in', tip: 'Spend ten minutes outside before dinner.' },
  spent: { label: 'Spending', icon: 'wallet', good: -1, min: 5, show: v => '$' + n0(v), up: 'spending more', down: 'spending less', tip: 'Give the next extra buy a day to think.' },
};

/** One row per day with any record, oldest first. An unknown value is null, never 0. */
export function dayRows(raw, today) {
  const start = raw.settings?.startDay, all = k => (raw[k] || []).filter(d => d.day && d.day <= today && countsFrom(k, d, start, today)), by = new Map();
  const at = d => by.get(d) || by.set(d, { day: d, am: {}, pm: {} }).get(d);
  for (const c of all('checkin')) if (c.part) at(c.day)[c.part === 'pm' ? 'pm' : 'am'] = c;
  for (const s of all('sleep')) Object.assign(at(s.day), { hours: s.hours > 0 ? s.hours : null, bed: s.bed ? afterNoon(s.bed) : null });
  for (const s of all('steps')) at(s.day).steps = s.steps;
  const moves = all('workout'), firstMove = moves.map(w => w.day).sort()[0]; for (const w of moves) { const r = at(w.day); r.exercise = (r.exercise || 0) + (w.minutes || 0); }
  const buys = all('txn'), firstBuy = buys.map(t => t.day).sort()[0]; for (const [d, v] of dailySpend(buys)) at(d).spent = v;
  for (const c of all('contact')) if (c.how !== 'text') at(c.day).met = true;
  return [...by.values()].sort((a, b) => a.day < b.day ? -1 : 1).map(r => {
    const { am, pm, day } = r, whole = day < today || pm.rating != null; // today's totals are not final until the night report
    const health = r.steps != null || r.hours != null, total = v => whole && known(v) ? v : null;
    return {
      day, hours: r.hours ?? am.hours ?? null, bed: r.bed ?? null, next: by.get(addDays(day, 1))?.hours ?? null, stepGoal: raw.settings?.stepGoal || null,
      steps: total(r.steps), exercise: total(r.exercise ?? (health && day >= firstMove ? 0 : null)), spent: total(r.spent ?? (day >= firstBuy ? 0 : null)),
      rating: pm.rating ?? null, slept: am.feel ?? null, energy: mean([am.energy, pm.energy]), mood: pm.mood ?? am.mood ?? null, stress: pm.stress ?? null, focus: pm.focus ?? null, study: pm.studyHours ?? null,
      outgoing: pm.outgoing ?? null, proud: pm.proud ?? null, fun: pm.fun ?? null, scroll: pm.scroll ?? null, caffeine: pm.caffeine ?? null,
      phone: am.phoneBed ?? null, outside: pm.outside ? +(pm.outside !== 'none') : null, people: r.met || pm.with?.length ? 1 : pm.with ? 0 : null, best: pm.best?.trim() || null,
    };
  });
}

const spread = v => { const m = avg(v); return v.reduce((a, x) => a + (x - m) ** 2, 0) / (v.length - 1) / v.length; };
/** Averages of both sides, or null unless each has 5 days and the gap is both big enough and more than chance would usually give. */
function gap(a, b, key) {
  const x = a.map(r => r[key]).filter(known), y = b.map(r => r[key]).filter(known); if (x.length < 5 || y.length < 5) return null;
  const d = avg(x) - avg(y), m = METRICS[key]; if (Math.abs(d) < m.min || Math.abs(d) < 2 * Math.sqrt(spread(x) + spread(y))) return null;
  return { key, a: { avg: avg(x), n: x.length }, b: { avg: avg(y), n: y.length }, diff: d, days: x.length + y.length, strength: Math.abs(d) / m.min };
}

// ---- what HQ has learned ----
const on = (key, test) => r => known(r[key]) ? test(r[key], r) : null;
const WHEN = {
  sleep: ['Sleeping 7.5 hours or more', on('hours', v => v >= 7.5)], early: ['Falling asleep by midnight', on('bed', v => v <= 720)], phone: ['Keeping the phone out of bed', on('phone', v => v === 'none')],
  caffeine: ['Having two or more caffeine drinks', on('caffeine', v => v >= 2)], move: ['Exercising', on('exercise', v => v > 0)], steps: ['Reaching your step goal', on('steps', (v, r) => r.stepGoal ? v >= r.stepGoal : null)],
  people: ['Spending time with someone', on('people', v => v > 0)], outside: ['Getting outside', on('outside', v => v > 0)], scroll: ['Scrolling very little', on('scroll', v => v <= 4)],
  fun: ['Having a fun day', on('fun', v => v >= 7)], weekend: ['A weekend day', r => [0, 6].includes(weekday(r.day))],
};
export const GROUPS = {
  Sleep: ['violet', 'moon', [['early', 'slept'], ['phone', 'slept'], ['caffeine', 'next'], ['move', 'next']]],
  Energy: ['gold', 'lightning', [['sleep', 'energy'], ['move', 'energy'], ['early', 'energy'], ['sleep', 'stress'], ['sleep', 'mood']]],
  School: ['blue', 'graduation-cap', [['sleep', 'focus'], ['scroll', 'focus'], ['phone', 'focus'], ['move', 'focus'], ['scroll', 'study']]],
  People: ['pink', 'users', [['people', 'rating'], ['people', 'mood'], ['people', 'stress'], ['sleep', 'outgoing']]],
  Fun: ['orange', 'confetti', [['people', 'fun'], ['outside', 'fun'], ['scroll', 'fun'], ['weekend', 'fun']]],
  Money: ['green', 'wallet', [['weekend', 'spent'], ['people', 'spent'], ['fun', 'spent']]],
  Exercise: ['lime', 'fire', [['move', 'rating'], ['move', 'proud'], ['move', 'mood'], ['move', 'stress'], ['steps', 'rating'], ['sleep', 'exercise']]],
  'Habits and food': ['cyan', 'check-circle', []],
};
/** Findings from insights.js that also rest on 5 days a side and that this page does not work out itself. */
const ALSO = ['habit-weekday', 'weight-calories'];
/** Strongest first. Says what went together, never why. `found` is the result of findings() in insights.js. */
export function learned(rows, found = []) {
  const out = Object.entries(GROUPS).flatMap(([group, [, , pairs]]) => pairs.map(([w, key]) => {
    const [when, test] = WHEN[w], g = gap(rows.filter(r => test(r) === true), rows.filter(r => test(r) === false), key);
    return g && { ...g, id: `${w}-${key}`, group, text: `${when} goes with ${g.diff > 0 ? METRICS[key].up : METRICS[key].down}` };
  }).filter(Boolean)).sort((a, b) => b.strength - a.strength);
  return [...out, ...found.filter(f => ALSO.includes(f.id)).map(f => ({ id: f.id, group: 'Habits and food', text: f.text, detail: f.detail }))];
}
/** How far along each part is. */
export const soFar = (rows, today) => ({ reports: rows.filter(r => r.rating != null || r.energy != null).length, rated: rows.filter(r => r.rating != null).length, week: rows.filter(r => r.rating != null && r.day > addDays(today, -7)).length });
/** First day a part that needs `need` nightly reports can open. Trial days do not carry over the start day. */
export const unlockDay = (need, have, doneToday, start, today) => start > today ? addDays(start, need - 1) : addDays(today, Math.max(0, need - have - (doneToday ? 0 : 1)));

// ---- best days ----
/** The top third by rating (5 or more, equal ratings kept together) against all other days. null until there are 10 rated days. */
export function bestDays(rows) {
  const rated = rows.filter(r => r.rating != null).sort((a, b) => b.rating - a.rating); if (rated.length < 10) return null;
  const cut = rated[Math.max(5, Math.round(rated.length / 3)) - 1].rating, best = rated.filter(r => r.rating >= cut), rest = rated.filter(r => r.rating < cut);
  if (rest.length < 5) return { flat: true, parts: [], tip: null };
  const parts = ['hours', 'steps', 'exercise', 'people', 'outside', 'fun', 'scroll'].map(k => gap(best, rest, k)).filter(Boolean).sort((a, b) => b.strength - a.strength);
  // Only ever suggests more of what is good for him, even if his best days happened to have less of it.
  return { n: best.length, others: rest.length, avg: avg(best.map(r => r.rating)), usual: avg(rest.map(r => r.rating)), parts, tip: parts.map(p => p.diff * METRICS[p.key].good > 0 && METRICS[p.key].tip).find(Boolean) || null };
}

// ---- the week ----
export function weekRecap(rows, today, moments) {
  const by = new Map(rows.map(r => [r.day, r])), week = lastDays(today, 7), prior = lastDays(addDays(today, -7), 7), pick = ds => ds.map(d => by.get(d)).filter(Boolean);
  const mine = pick(week), rated = mine.filter(r => r.rating != null).reverse(); if (rated.length < 3) return null; // newest first, so a tie picks the newest
  const order = [...rated].sort((a, b) => b.rating - a.rating), high = order[0], low = [...rated].sort((a, b) => a.rating - b.rating)[0];
  const good = d => (moments || []).find(m => m.day === d && m.good && m.text?.trim())?.text.trim();
  const wrote = [...order, ...mine.filter(r => r.rating == null).reverse()].map(r => ({ day: r.day, text: r.best || good(r.day) })).find(x => x.text) || null;
  const side = (ds, k) => { const v = pick(ds).map(r => r[k]).filter(known); return v.length >= 4 ? avg(v) : null; };
  const moved = ['rating', 'hours', 'steps', 'exercise', 'energy', 'stress', 'focus', 'fun', 'people', 'outside', 'scroll', 'spent'].map(key => {
    const now = side(week, key), was = side(prior, key), m = METRICS[key]; return now == null || was == null ? null : { key, now, was, tip: m.tip || null, step: (now - was) * m.good / m.min };
  }).filter(x => x && Math.abs(x.step) >= 1).sort((a, b) => b.step - a.step);
  return { days: week.map(day => ({ day, rating: by.get(day)?.rating ?? null })), avg: avg(rated.map(r => r.rating)), high: { day: high.day, rating: high.rating }, low: low.rating < high.rating ? { day: low.day, rating: low.rating } : null, wrote, better: moved.find(x => x.step > 0) || null, slip: moved.filter(x => x.step < 0 && x.tip).at(-1) || null };
}

// ---- seven day experiments ----
const yes = { yesNo: true, good: 1, min: .15, show: share };
/** Judged only from automatic data or report answers. value: what is compared; kept: whether the day met the rule. */
export const TESTS = {
  bed: { title: 'In bed by midnight', rule: 'Falling asleep by 12:15 counts.', source: 'Read from your sleep data', night: true, label: 'Fell asleep', good: -1, min: 15, show: clock, value: r => r.bed, kept: v => v <= 735 },
  phone: { title: 'Phone out of bed', rule: 'Charge it across the room.', source: 'Read from your morning report', night: true, label: 'Nights without the phone', ...yes, show: v => `${Math.round(v * 100)}% of nights`, value: r => r.phone && +(r.phone === 'none'), kept: v => v === 1 },
  scroll: { title: 'Scroll less', rule: 'End the day at 4 or less out of 10 for scrolling.', source: 'Read from your night report', label: 'Scrolling', good: -1, min: .8, show: of10, value: r => r.scroll, kept: v => v <= 4 },
  move: { title: 'Move 20 minutes a day', rule: 'Any workout your watch records counts.', source: 'Read from your workouts', label: 'Exercise a day', good: 1, min: 5, show: v => `${n0(v)} min`, value: r => r.exercise, kept: v => v >= 20 },
  steps: { title: 'Walk a little more', rule: 'A 15 minute walk adds about 1,500 steps.', source: 'Read from your step count', label: 'Steps a day', good: 1, min: 500, show: n0, value: r => r.steps, kept: (v, target) => !!target && v >= target },
  outside: { title: 'Get outside every day', rule: 'Even a little counts.', source: 'Read from your night report', label: 'Days you got outside', ...yes, value: r => r.outside, kept: v => v === 1 },
  people: { title: 'Time with someone every day', rule: 'A meal, a call or a walk all count.', source: 'Read from your night report', label: 'Days with someone', ...yes, value: r => r.people, kept: v => v === 1 },
};
/** The area he met least in the last 14 days. left: days of data still needed before anything can be suggested. */
export function suggest(rows, today, tried = []) {
  const near = rows.filter(r => r.day > addDays(today, -15)), recent = new Set(tried.filter(x => daysBetween(x.to, today) < 28).map(x => x.metric)); let most = 0;
  const weak = Object.entries(TESTS).map(([metric, t]) => {
    const v = near.map(t.value).filter(known), goal = near.at(-1)?.stepGoal; most = Math.max(most, v.length);
    return { metric, v, goal, miss: v.length < 5 || (metric === 'steps' && !goal) ? 0 : v.filter(x => !t.kept(x, goal)).length / v.length };
  }).filter(x => x.miss > 0).sort((a, b) => b.miss - a.miss);
  const w = weak.find(x => !recent.has(x.metric)) || weak[0], left = Math.max(0, 5 - most); if (!w) return { pick: null, left };
  const { title, rule } = TESTS[w.metric], pick = { metric: w.metric, title, rule };
  if (w.metric === 'steps') { pick.target = Math.min(w.goal, Math.ceil(avg(w.v) * 1.2 / 500) * 500); pick.title = `Walk ${n0(pick.target)} steps a day`; }
  return { pick, left, met: w.v.filter(x => TESTS[w.metric].kept(x, pick.target)).length, of: w.v.length };
}
/** From tomorrow: a night belongs to the day he wakes up, so tonight is the first night. During the trial it waits for the start day, or the reset would take it away. */
export function beginTest({ metric, title, rule, target }, today, start) {
  const next = addDays(today, 1), first = start > today ? addDays(start, TESTS[metric].night ? 1 : 0) : next, from = first > next ? first : next;
  return { metric, title, rule, ...(target ? { target } : {}), from, to: addDays(from, 6) };
}
/** Newest first. Ones from the trial are dropped once the start day has arrived. */
export const liveTests = (list, start, today) => list.filter(x => TESTS[x.metric] && x.from && x.to && (!start || today < start || x.from >= start)).sort((a, b) => a.from < b.from ? 1 : -1);
export function progress(exp, rows, today) {
  const t = TESTS[exp.metric], by = new Map(rows.map(r => [r.day, r])), at = d => { const r = by.get(d), v = r && t.value(r); return known(v) ? v : null; }, all = lastDays(exp.to, daysBetween(exp.from, exp.to) + 1);
  const days = all.map(day => { const value = day > today ? null : at(day); return { day, value, state: value != null ? (t.kept(value, exp.target) ? 'kept' : 'missed') : day >= today ? 'ahead' : 'none' }; });
  const before = lastDays(addDays(exp.from, -1), 14), done = today > exp.to, now = days.map(d => d.value).filter(known), was = before.map(at).filter(known), rate = ds => ds.map(d => by.get(d)?.rating).filter(known); let change = null;
  if (done && now.length >= 4 && was.length >= 4) {
    const a = avg(now), b = avg(was), ra = rate(all), rb = rate(before);
    change = { now: a, was: b, better: Math.abs(a - b) < t.min ? null : (a - b) * t.good > 0, rating: ra.length >= 4 && rb.length >= 4 ? { now: avg(ra), was: avg(rb) } : null };
  }
  return { days, kept: days.filter(d => d.state === 'kept').length, known: now.length, left: days.filter(d => d.state === 'ahead').length, done, change };
}

// ---- favorites ----
/** Rated 7 or more, best three of each, newest first when equal. */
export function favorites(data, today) {
  const start = data.settings?.startDay, fresh = d => !d || !start || today < start || d >= start, rated = (data.funlog || []).filter(l => l.rating != null && fresh(l.day));
  const top = (key, label, items) => ({ key, label, items: items.filter(i => i.score >= 7 && fresh(i.day)).sort((a, b) => b.score - a.score || (b.day || '').localeCompare(a.day || '') || a.title.localeCompare(b.title)).slice(0, 3) });
  return [
    top('book', 'Books', (data.book || []).map(b => ({ title: b.title, score: b.rating, day: b.doneDay }))),
    top('movie', 'Movies', (data.movie || []).map(m => ({ title: m.title, score: m.stars ? m.stars * 2 : null, day: m.seenDay }))),
    top('fun', 'Things you do', (data.fun || []).map(f => { const l = rated.filter(x => x.fun === f.id); return { title: f.title, score: mean(l.map(x => x.rating)), day: l.map(x => x.day).sort().at(-1), times: l.length }; })),
    top('txn', 'Purchases worth it', (data.txn || []).map(t => ({ title: merchantOf(t), score: t.worth, day: t.day, amount: t.amount }))),
  ].filter(g => g.items.length);
}

// ---- notes to future you ----
/** The words are only handed out for notes that were opened, so the page cannot show them early. */
export function capsules(list, today) {
  const out = { ready: [], sealed: [], opened: [] };
  for (const { id, day, opens, opened, text } of [...list].sort((a, b) => a.opens < b.opens ? -1 : 1)) today < opens ? out.sealed.push({ id, day, opens, left: daysBetween(today, opens) }) : opened ? out.opened.unshift({ id, day, opens, text }) : out.ready.push({ id, day, opens });
  return out;
}
export const canSeal = (text, opens, today) => !!text.trim() && /^\d{4}-\d{2}-\d{2}$/.test(opens || '') && keyOf(toDate(opens)) === opens && opens > today;
