// Pure stats over plain doc arrays, keyed by kind. No DOM, no store, so node can test it.
// Everything is indexed once into Maps, so per-day loops never scan a list.
import { counted as countedRows, dailySpend, isSpend, monthSpend, netWorthSeries, spentIn } from './finance.js';
import { TAGS, restedScore } from './report-logic.js';
import { exerciseMinutes, addDays, daysBetween, weekday, lastDays, toDate, checkId, habitStats, dayProgress, compare, sum, avg } from './logic.js';

export const KINDS = ['habit', 'check', 'water', 'sleep', 'workout', 'weight', 'checkin', 'nutrition', 'steps', 'readlog'];
export const isRun = w => /\b(run|running|jog|jogging)\b/i.test(w.type || '');
export const runHabit = h => h?.auto==='workout' && (h.id==='habit:run' || isRun({type:h.name}));
export const weekStart = day => addDays(day, -((weekday(day) + 6) % 7)); // Monday

const sumBy = (docs = [], val) => { const m = new Map(); for (const d of docs) { const v = val(d); if (d.day && v != null) m.set(d.day, (m.get(d.day) || 0) + v); } return m; };
const meanBy = (docs, val) => { const t = sumBy(docs, val), n = sumBy(docs, d => val(d) == null ? null : 1); return new Map([...t].map(([k, v]) => [k, v / n.get(k)])); };
const fmt = (n, d = 0) => n.toLocaleString('en-US', { maximumFractionDigits: d });
const signed = n => (n > 0 ? '+' : '') + fmt(n, 2);
const DAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];

/** Minutes between this night's bedtime and the average of the previous 13. null when unknown. */
export function bedOffset(sleep, day) {
  const by = new Map(sleep.map(s => [s.day, s]));
  // Minutes after noon, so 11:50 pm and 12:10 am sit 20 minutes apart.
  const mins = d => { const bed = by.get(d)?.bed; if (!bed) return null; const t = new Date(bed); return (t.getHours() * 60 + t.getMinutes() + 720) % 1440; };
  const now = mins(day), before = lastDays(addDays(day, -1), 13).map(mins).filter(v => v != null);
  return now == null || !before.length ? null : Math.round(Math.abs(now - avg(before)));
}

const doneFn = data => {
  const runs = new Set((data.habit || []).filter(runHabit).map(h=>h.id));
  const runDays = new Set((data.workout || []).filter(isRun).map(w=>w.day));
  const s = new Set((data.check || []).filter(c=>!c.auto || !runs.has(c.habit) || runDays.has(c.day)).map(c=>checkId(c.day,c.habit)));
  return (day,id)=>s.has(checkId(day,id)) || (runs.has(id) && runDays.has(day));
};
// Before the start day everything is a trial run: it shows until the start day arrives, then stops counting.
const trimmed = new WeakMap();
export function counted(data, today) {
  const from = data.settings?.startDay; if (!from || from > today) return data;
  let hit = trimmed.get(data); if (hit?.from === from) return hit.out;
  const out = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, !Array.isArray(v) ? v : k === 'habit' ? v.map(h => h.start && h.start < from ? { ...h, start: from } : h) : k === 'txn' ? countedRows(v, from, false) : v.filter(d => !d.day || d.day >= from)]));
  trimmed.set(data, { from, out }); return out;
}
const preview = (data, today) => data.settings?.startDay > today;
const firstCheck = (data, today) => (data.check || []).reduce((a, c) => c.day < a ? c.day : a, today);
export function startOf(data, today) {
  if (preview(data, today)) return firstCheck(data, today);
  return data.settings?.startDay || (data.habit || []).map(h => h.start).filter(Boolean).sort()[0] || today;
}
/** [{day, pct|null}] from the start day (at most `max` days), oldest first. */
export function dailyCompletion(raw, today, max = 365) {
  const data = counted(raw, today), trial = preview(data, today), done = doneFn(data), habits = data.habit || [], out = [];
  let d = startOf(data, today); const floor = addDays(today, 1 - max); if (d < floor) d = floor;
  for (; d <= today; d = addDays(d, 1)) { const p = dayProgress(habits, done, d, trial); out.push({ day: d, pct: p.due.length ? p.pct : null }); }
  return out;
}
/** Average completion per weekday, Sunday first. Today is left out because it is not over. */
export function byWeekday(completion, today) {
  const a = DAYS.map(() => []);
  for (const c of completion) if (c.pct != null && c.day < today) a[weekday(c.day)].push(c.pct);
  return a.map(v => v.length ? Math.round(avg(v)) : null);
}
/** Most consistent first. */
export function habitTable(raw, today) {
  const data = counted(raw, today), done = doneFn(data), early = preview(data, today) ? firstCheck(data, today) : null;
  return (data.habit || []).filter(h => !h.archived)
    .map(h => ({ id: h.id, name: h.name, order: h.order ?? 0, ...habitStats(early ? { ...h, start: early } : h, d => done(d, h.id), today) }))
    .sort((a, b) => (b.total ? b.kept / b.total : -1) - (a.total ? a.kept / a.total : -1) || b.total - a.total || b.best - a.best || a.order - b.order);
}
export function trackedDays(raw, today) {
  const data = counted(raw, today), s = new Set();
  for (const k of KINDS) if (k !== 'habit') for (const d of data[k] || []) if (d.day && d.day <= today) s.add(d.day);
  return s;
}
function totals(data, from, to) {
  const inside = k => (data[k] || []).filter(d => d.day >= from && d.day <= to);
  const workouts = inside('workout'), sleep = inside('sleep').map(s => s.hours).filter(h => h > 0);
  return {
    workouts: workouts.length, miles: sum(workouts.filter(isRun).map(w => w.miles || 0)),
    water: sum(inside('water').map(w => w.oz || 0)), slept: sum(sleep), sleepAvg: sleep.length ? avg(sleep) : null,
    pages: sum(inside('readlog').map(r => Math.max(0, (r.to || 0) - (r.from || 0)))),
  };
}
export function yearNumbers(raw, today) {
  const data = counted(raw, today), from = today.slice(0, 4) + '-01-01';
  return { ...totals(data, from, today), days: [...trackedDays(data, today)].filter(d => d >= from).length };
}
/** The last finished month if anything was tracked in it, otherwise this month so far. */
export function monthReview(raw, today) {
  const data = counted(raw, today), tracked = [...trackedDays(data, today)], first = today.slice(0, 7) + '-01', prevEnd = addDays(first, -1);
  const soFar = !tracked.some(d => d.startsWith(prevEnd.slice(0, 7)));
  const from = soFar ? first : prevEnd.slice(0, 7) + '-01', to = soFar ? today : prevEnd;
  const pcts = dailyCompletion(data, today, 400).filter(c => c.day >= from && c.day <= to && c.day < today && c.pct != null).map(c => c.pct);
  const weights = (data.weight || []).filter(w => w.day >= from && w.day <= to).sort((a, b) => a.day < b.day ? -1 : 1);
  return {
    ...totals(data, from, to), soFar, name: toDate(from).toLocaleDateString('en-US', { month: 'long' }),
    days: tracked.filter(d => d >= from && d <= to).length,
    pct: pcts.length ? Math.round(avg(pcts)) : null, perfect: pcts.filter(p => p === 100).length,
    weightChange: weights.length > 1 ? weights[weights.length - 1].lb - weights[0].lb : null,
  };
}

/** A value from today or yesterday that beats every day in at least the last week. Ties are not records. */
function record(map, today, min = 7) {
  if (!map.size) return null;
  const first = [...map.keys()].reduce((a, b) => a < b ? a : b);
  for (const day of [today, addDays(today, -1)]) {
    const v = map.get(day); if (!(v > 0)) continue;
    let n = 1, seen = 0;
    for (let d = addDays(day, -1); d >= first; d = addDays(d, -1), n++) { const x = map.get(d); if (x >= v) break; if (x != null) seen++; }
    if (n >= min && seen >= 5) return { v, n, when: day === today ? 'today' : 'yesterday' };
  }
  return null;
}

/** Ranked [{id, icon, text, detail, strength}]. Comparisons describe what happened together, not causes. */
export function findings(raw, today) {
  const data = counted(raw, today), out = [], add = (id, icon, text, detail, strength) => out.push({ id, icon, text, detail, strength });
  const water = sumBy(data.water, w => w.oz), sleep = sumBy(data.sleep, s => s.hours), steps = sumBy(data.steps, s => s.steps), moved = exerciseMinutes(data.workout, data.steps);
  const am = (data.checkin || []).filter(c => c.part === 'am'), night = (data.checkin || []).filter(c => c.part === 'pm');
  const rec = (id, icon, map, text, detail) => { const r = record(map, today); if (r) add(id, icon, text(r.n), detail(r), .5 + Math.min(r.n, 90) / 180); };
  rec('water-record', 'drop', water, n => `Most water in ${n} days`, r => `${fmt(r.v)} oz ${r.when}`);
  rec('sleep-record', 'moon-stars', sleep, n => `Best sleep in ${n} nights`, r => `${fmt(r.v, 1)} h ${r.when === 'today' ? 'last night' : 'the night before'}`);
  rec('steps-record', 'person-simple-walk', steps, n => `Most steps in ${n} days`, r => `${fmt(r.v)} steps ${r.when}`);
  rec('workout-record', 'fire', moved, n => `Most exercise in ${n} days`, r => `${fmt(r.v)} min ${r.when}`);

  const runs = (data.workout || []).filter(w => isRun(w) && w.miles > 0 && w.day <= today).sort((a, b) => a.day < b.day ? -1 : 1), last = runs[runs.length - 1];
  if (runs.length >= 3 && daysBetween(last.day, today) <= 7 && runs.slice(0, -1).every(r => r.miles < last.miles)) add('run-record', 'trophy', 'Longest run yet', `${fmt(last.miles, 2)} miles`, .9);

  const top = habitTable(data, today).filter(h => h.streak >= 7 && h.streak === h.best).sort((a, b) => b.streak - a.streak || a.order - b.order)[0];
  if (top) add('habit-streak', 'trophy', `Longest ${top.name} streak yet: ${top.streak} days`, `${top.kept}/${top.total} days`, .5 + Math.min(top.streak, 90) / 200);

  const days = [...trackedDays(data, today)];
  const compared = (id, icon, c, min, text) => { if (c && Math.abs(c.withIt - c.without) >= min) add(id, icon, text(c), `${c.n} days`, .4 + Math.min(.4, Math.abs(c.withIt - c.without) / min / 10)); };
  const energy = meanBy(data.checkin, c => c.part==='pm' ? null : restedScore(c)), pair = (a, b) => `${a}/10, not ${b}.`;
  compared('sleep-energy', 'lightning', compare(days, d => sleep.get(d) >= 8, d => sleep.has(d) ? energy.get(d) : null), .8,
    c => `8+ h sleep: morning rest ${pair(fmt(c.withIt, 1), fmt(c.without, 1))}`);

  // Ratings from the morning and night reports. Each side needs 5 answered days.
  const paired = (id, icon, rows, key, yes, known, text) => { const m = meanBy(rows, c => c[key]); compared(id, icon, compare([...m.keys()].filter(known), yes, d => m.get(d)), .8, c => text(pair(fmt(c.withIt, 1), fmt(c.without, 1)))); };
  const answers = (rows, key) => new Map(rows.filter(c => c[key] != null).map(c => [c.day, c[key]]));
  const phone = answers(am, 'phoneBed');
  paired('sleep-focus', 'brain', night, 'focus', d => sleep.get(d) >= 8, d => sleep.has(d), v => `8+ h sleep: focus ${v}`);
  paired('phone-sleep', 'moon', am, 'feel', d => phone.get(d) === 'none', d => phone.has(d), v => `No phone in bed: sleep ${v}`);

  // What he tapped as lifting or dragging a day, next to how he rated it. 5 rated days with it and 5 without.
  const scored = new Map(night.filter(c => c.rating != null).map(c => [c.day, c]));
  for (const [key, label] of TAGS) for (const [side, verb] of [['up', 'lifted'], ['down', 'dragged down']])
    compared(`${side}-${key}`, side === 'up' ? 'trend-up' : 'target', compare([...scored.keys()], d => !!scored.get(d)[side]?.includes(key), d => scored.get(d).rating), 4,
      c => `Days ${verb} by ${label.toLowerCase()}: ${fmt(c.withIt)}, others ${fmt(c.without)}.`);

  const goal = data.settings?.calorieGoal, cal = sumBy(data.nutrition, n => n.calories), lb = meanBy(data.weight, w => w.lb);
  if (goal) compared('weight-calories', 'scales', compare(days, d => cal.get(d) >= goal, d => { const next = lb.get(addDays(d, 1)); return cal.has(d) && lb.has(d) && next != null ? next - lb.get(d) : null; }), .2,
    c => `${fmt(goal)}+ calories: ${signed(c.withIt)} lb next day, not ${signed(c.without)}.`);

  const pct = new Map(dailyCompletion(data, today, 730).filter(c => c.day < today && c.pct != null).map(c => [c.day, c.pct])), keys = [...pct.keys()];
  const gap = c => Math.abs(c.withIt - c.without);
  const wd = DAYS.map((name, i) => ({ name, c: compare(keys, d => weekday(d) === i, d => pct.get(d)) })).filter(x => x.c).sort((a, b) => gap(b.c) - gap(a.c))[0];
  if (wd) compared('habit-weekday', 'calendar-blank', wd.c, 10, c => `${wd.name}: ${fmt(c.withIt)}% of habits, not ${fmt(c.without)}%.`);

  // This week so far against the same number of days before it. Needs 4 days on each side.
  const week = lastDays(today, 7), prior = lastDays(addDays(today, -7), 7), mean = (m, ds) => { const v = ds.map(d => m.get(d)).filter(x => x != null); return v.length >= 4 ? avg(v) : null; };
  const versus = (id, icon, map, min, text) => { const a = mean(map, week), b = mean(map, prior); if (a != null && b != null && Math.abs(a - b) >= min) add(id, icon, text(Math.abs(a - b), a > b), `${fmt(a, 1)}, was ${fmt(b, 1)}`, .45); };
  const wholeDays = m => { const c = new Map(m); c.delete(today); return c; }; // today is not over yet
  versus('sleep-week', 'moon-stars', sleep, .25, (g, up) => `${fmt(g * 60)} min ${up ? 'more' : 'less'} sleep a night`);
  versus('water-week', 'drop', wholeDays(water), 6, (g, up) => `${fmt(g)} oz ${up ? 'more' : 'less'} water a day`);
  versus('steps-week', 'person-simple-walk', wholeDays(steps), 500, (g, up) => `${fmt(g)} ${up ? 'more' : 'fewer'} steps a day`);

  // Totals put next to something familiar.
  const miles = sum(runs.map(r => r.miles)), oz = sum([...water.values()]), slept = sum([...sleep.values()]), pages = sum((data.readlog || []).map(r => Math.max(0, (r.to || 0) - (r.from || 0)))), ticks = (data.check || []).length;
  if (miles >= 10) add('run-total', 'path', miles >= 26.2 ? `${fmt(miles / 26.2, 1)} marathons run` : `${fmt(miles, 1)} miles run`, `${fmt(miles, 1)} miles`, .42);
  if (oz >= 1280) add('water-total', 'drop', `${fmt(oz / 128)} gallons of water`, `${fmt(oz)} oz`, .38);
  if (slept >= 72) add('sleep-total', 'bed', `${fmt(slept / 24, 1)} days asleep`, `${fmt(slept)} h`, .36);
  if (pages >= 50) add('read-total', 'book-open', `${fmt(pages)} pages read`, 'In all', .34);
  if (ticks >= 100) add('tick-total', 'check-circle', `${fmt(ticks)} habits done`, 'In all', .33);
  const habitDate=d=>toDate(d).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});
  const perfect = [...pct.values()].filter(p => p === 100).length; if (perfect) add('perfect', 'star', pct.size===1 && keys[0]===addDays(today,-1) ? 'You finished every habit due yesterday' : `All habits completed on ${perfect}/${pct.size} days`, `${pct.size===1?habitDate(keys[0]):habitDate(keys[0])+' – '+habitDate(keys.at(-1))}`, .4);
  const beds = (data.sleep || []).filter(s => s.bed && s.day > addDays(today, -14)).map(s => { const t = new Date(s.bed); return (t.getHours() * 60 + t.getMinutes() + 720) % 1440; });
  if (beds.length >= 5) { const m = (Math.round(avg(beds)) + 720) % 1440, h = Math.floor(m / 60); add('bedtime', 'moon', `Usual bedtime: ${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`, '2-week average', .35); }

  // How the day felt, next to what happened in it.
  const pms = (data.checkin || []).filter(c => c.part === 'pm'), rating = sumBy(pms, c => c.rating), stress = sumBy(pms, c => c.stress);
  const rated = (id, icon, has, when, known = () => true) => compared(id, icon, compare([...rating.keys()].filter(known), has, d => rating.get(d)), 4,
    c => `${when}: days rate ${fmt(c.withIt)}, not ${fmt(c.without)}.`);
  rated('sleep-rating', 'star', d => sleep.get(d) >= 8, '8+ h sleep', d => sleep.has(d));
  rated('workout-rating', 'star', d => moved.get(d) > 0, 'Exercise days');
  const need = data.settings?.waterGoal; if (need) rated('water-rating', 'star', d => water.get(d) >= need, 'Water goal days', d => water.has(d));
  const calm = (id, has, when, known = () => true) => compared(id, 'brain', compare([...stress.keys()].filter(known), has, d => stress.get(d)), .8,
    c => `${when}: stress ${fmt(c.withIt, 1)}/10, not ${fmt(c.without, 1)}.`);
  calm('workout-stress', d => moved.get(d) > 0, 'Exercise days');
  calm('sleep-stress', d => sleep.get(d) >= 8, '8+ h sleep', d => sleep.has(d));
  versus('rating-week', 'star', rating, 4, (g, up) => `Day ratings ${up ? 'up' : 'down'} ${fmt(g)}`);
  versus('energy-week', 'lightning', energy, .8, (g, up) => `Morning rest ${up ? 'up' : 'down'} ${fmt(g, 1)}`);
  versus('stress-week', 'brain', stress, .8, (g, up) => `Stress ${up ? 'up' : 'down'} ${fmt(g, 1)}`);
  versus('food-week', 'bowl-food', wholeDays(cal), 100, (g, up) => `${fmt(g)} ${up ? 'more' : 'fewer'} calories a day`);

  const total = (m, ds) => sum(ds.map(d => m.get(d) || 0));
  const txn = data.txn || [], nowSpent = spentIn(txn.filter(t => week.includes(t.day))), wasSpent = spentIn(txn.filter(t => prior.includes(t.day)));
  if (nowSpent > 0 && wasSpent > 0 && Math.abs(nowSpent - wasSpent) >= 10) add('spend-week', 'credit-card', `$${fmt(Math.abs(nowSpent - wasSpent))} ${nowSpent > wasSpent ? 'more' : 'less'} spent this week`, `$${fmt(nowSpent)}, was $${fmt(wasSpent)}`, .46);
  const big = monthSpend(txn, today).cats.find(c => c.category !== 'Other'); if (big) add('spend-top', 'receipt', `Top spend: ${big.category}`, `$${fmt(big.total)} this month`, .34);

  const read = sumBy(data.readlog, r => Math.max(0, (r.to || 0) - (r.from || 0))), nowRead = total(read, week), wasRead = total(read, prior);
  if (nowRead > 0 && wasRead > 0 && Math.abs(nowRead - wasRead) >= 10) add('read-week', 'book-open', `${fmt(Math.abs(nowRead - wasRead))} ${nowRead > wasRead ? 'more' : 'fewer'} pages this week`, `${fmt(nowRead)} pages`, .43);

  const scale = [...lb].filter(([d]) => d <= today && d >= addDays(today, -30)).sort((a, b) => a[0] < b[0] ? -1 : 1);
  if (scale.length >= 5) { const diff = scale[scale.length - 1][1] - scale[0][1]; if (Math.abs(diff) >= .5) add('weight-month', 'scales', `Weight ${diff > 0 ? 'up' : 'down'} ${fmt(Math.abs(diff), 1)} lb, 30 days`, `Now ${fmt(scale[scale.length - 1][1], 1)} lb`, .44); }

  return out.sort((a, b) => b.strength - a.strength || a.id.localeCompare(b.id));
}

/** What more data will add, or null once there is enough. */
export function unlocks(data, today) {
  const n = trackedDays(data, today).size, more = t => `${t - n} more ${t - n === 1 ? 'day' : 'days'}`;
  if (n < 7) return `Records show up after ${more(7)} of tracking.`;
  if (n < 14) return `Comparisons can show up after ${more(14)}. Each side needs 5 days.`;
  if (n < 35) return `Weekday patterns can show up after ${more(35)}.`;
  return null;
}

const TOPICS = { water: /^water/, sleep: /^(sleep|bedtime)/, weight: /^weight/, move: /^(workout|run|steps)/, food: /^(food|weight-calories)/, money: /^spend/, people: /^people/, reading: /^read/, habits: /^(habit|perfect|tick)/ };
/** The strongest finding about one subject, or null. */
export const pageFinding = (data, today, topic) => findings(data, today).find(f => TOPICS[topic]?.test(f.id)) || null;

// ---- numbers for the health and stats pages ----
const clamp = v => Math.max(0, Math.min(1, v));
const some = a => { const v = a.filter(x => x != null); return v.length ? avg(v) : null; };

/** Every comparable thing as day -> number. */
export function daySeries(raw, today) {
  const data = counted(raw, today), pms = (data.checkin || []).filter(c => c.part === 'pm'), tracked = trackedDays(data, today);
  // A tracked day with no workout or purchase is a real zero, once that kind of thing has been logged at all.
  const zeros = m => { if (m.size) for (const d of tracked) if (!m.has(d)) m.set(d, 0); return m; };
  return {
    sleep: sumBy(data.sleep, s => s.hours), water: sumBy(data.water, w => w.oz), exercise: zeros(exerciseMinutes(data.workout, data.steps)),
    calories: sumBy(data.nutrition, n => n.calories), rating: sumBy(pms, c => c.rating), energy: meanBy(data.checkin, c => c.part==='pm' ? null : restedScore(c)),
    stress: sumBy(pms, c => c.stress), habits: sumBy(data.check, () => 1), spending: zeros(dailySpend(data.txn || [])),
    steps: sumBy(data.steps, s => s.steps),
  };
}

/** Difference in the night rating with and without each thing, best first. Needs 5 rated days on each side. */
export function goodDays(raw, today) {
  const data = counted(raw, today), v = daySeries(data, today), done = doneFn(data), days = [...v.rating.keys()].filter(d => d <= today), out = [];
  const test = (id, label, has, known = () => true) => { const c = compare(days.filter(known), has, d => v.rating.get(d)); if (c) out.push({ id, label, ...c, diff: c.withIt - c.without }); };
  test('sleep', '8 hours of sleep or more', d => v.sleep.get(d) >= 8, d => v.sleep.has(d));
  const goal = data.settings?.waterGoal; if (goal) test('water', 'Water goal reached', d => v.water.get(d) >= goal, d => v.water.has(d));
  for (const h of data.habit || []) if (!h.archived) test(h.id, h.name, d => done(d, h.id), d => !h.start || d >= h.start || preview(data, today));
  return out.sort((a, b) => b.diff - a.diff);
}

/** Habits that tend to be finished on the same day. rate = days with both / days with either. */
export function habitPairs(raw, today, top = 5) {
  const data = counted(raw, today), done = doneFn(data), hs = (data.habit || []).filter(h => !h.archived), days = [...new Set((data.check || []).map(c => c.day))].filter(d => d < today), out = [];
  for (let i = 0; i < hs.length; i++) for (let j = i + 1; j < hs.length; j++) {
    let both = 0, either = 0;
    for (const d of days) { const a = done(d, hs[i].id), b = done(d, hs[j].id); if (a && b) both++; if (a || b) either++; }
    if (both >= 5 && either >= 7) out.push({ a: hs[i].name, b: hs[j].name, both, either, rate: both / either });
  }
  return out.sort((x, y) => y.rate - x.rate || y.both - x.both).slice(0, top);
}

/** How many habits were ticked in each hour of the clock. */
export function finishHours(raw, today) {
  const out = Array(24).fill(0);
  for (const c of counted(raw, today).check || []) if (c.at && !c.auto) out[new Date(c.at).getHours()]++;
  return out;
}

/**
 * Areas of life over the last 7 days, each part scored 0 to 1 with the basis in plain words.
 * A part or area without enough data is left out, never shown as 0.
 */
export function lifeBalance(raw, today) {
  const data = counted(raw, today), v = daySeries(data, today), set = data.settings || {};
  const start = set.startDay <= today ? set.startDay : [...trackedDays(data, today)].sort()[0];
  const week = lastDays(today, 7).filter(d => !start || d >= start), span = week.length === 1 ? 'today' : `${week.length} days`;
  const meanOf = (m, ds = week) => some(ds.map(d => m.get(d) ?? null)), sumOf = m => sum(week.map(d => m.get(d) || 0));
  const part = (label, score, text) => ({ label, score: clamp(score), text });
  const average = (label, m, full, text) => { const a = meanOf(m); return a == null ? null : part(label, a / full, text(a)); };
  const rating = (label, key, checks = data.checkin) => average(label, meanBy(checks, c => c[key]), 10, a => `${fmt(a, 1)}/10`);
  // A running count only scores once that kind of thing has ever been written down.
  const count = (label, m, perWeek, what) => { if (!m.size) return null; const n = sumOf(m); return part(label, n / (perWeek * week.length / 7), `${fmt(n)} ${what}, goal ${perWeek}/week`); };
  // Today's water and steps are not finished, so they only count when there is nothing else.
  const goalPart = (label, m, goal, unit) => { const a = goal ? meanOf(m, week.filter(d => d !== today)) ?? meanOf(m) : null; return a == null ? null : part(label, a / goal, `${fmt(a)}/${fmt(goal)} ${unit} a day`); };
  const stress = meanOf(v.stress);
  const withPeople = new Map([...(data.contact || []).filter(c => c.how !== 'text'), ...(data.checkin || []).filter(c => c.with?.length)].map(c => [c.day, 1]));
  const together = count('Time with people', withPeople, 4, 'days');

  const buys = (data.txn || []).filter(t => t.day <= today), money = n => '$' + fmt(n);
  const spending = () => {
    const first = buys.filter(isSpend).map(t => t.day).sort()[0], from = addDays(today, -34), to = addDays(today, -7);
    if (!first || first > addDays(today, -20)) return null;
    const usual = spentIn(buys.filter(t => t.day >= from && t.day <= to)) / (daysBetween(first > from ? first : from, to) + 1) * 7, now = spentIn(buys.filter(t => t.day > to));
    // At or under the usual week is full marks, twice the usual is half.
    return usual ? part('Spending', Math.max(.1, 1.5 - now / usual / 2), `${money(now)}, usual ${money(usual)}`) : null;
  };
  const saving = () => {
    const rows = buys.filter(t => t.day >= addDays(today, -29)), paid = -sum(rows.filter(t => t.category === 'Pay' && t.amount < 0).map(t => t.amount)), spent = spentIn(rows);
    return paid > 0 ? part('Saving', spent ? Math.max(.1, paid / spent) : 1, `in ${money(paid)}, out ${money(spent)}`) : null;
  };
  const worth = () => {
    const days = lastDays(today, 30).filter(d => !start || d >= start), known = netWorthSeries(data.balance || [], (data.account || []).filter(a => !a.hidden), days).filter(x => x.value != null);
    if (known.length < 8) return null;
    const was = known[0].value, change = known.at(-1).value - was;
    return part('Net worth', change >= 0 ? 1 : Math.max(.2, 1 + change / Math.max(1, Math.abs(was)) * 5), `${change >= 0 ? 'up' : 'down'} ${money(Math.abs(change))}, ${known.length} days`);
  };

  const pages = sumBy(data.readlog, r => Math.max(0, (r.to || 0) - (r.from || 0))), good = sumBy((data.moment || []).filter(m => m.good), () => 1);
  const movies = sumBy((data.movie || []).filter(m => m.seen && m.seenDay && (!start || m.seenDay >= start)).map(m => ({ day: m.seenDay })), () => 1);
  const grades = some((data.course || []).map(c => c.percent ?? null));
  const areas = [
    ['Body', [
      average('Sleep', v.sleep, 8, a => `${fmt(a, 1)}/8 h`),
      goalPart('Water', v.water, set.waterGoal, 'oz'),
      goalPart('Steps', v.steps, set.stepGoal, 'steps'),
      v.exercise.size ? part('Exercise', sumOf(v.exercise) / (30 * week.length), `${fmt(sumOf(v.exercise))}/${30 * week.length} min, ${span}`) : null,
      rating('Body feel', 'body', (data.checkin || []).filter(c => c.part === 'am'))]],
    ['Mind', [
      average('Day rating', v.rating, 100, a => `${fmt(a)}/100`),
      rating('Morning rest','rested',(data.checkin||[]).filter(c=>c.part==='am').map(c=>({...c,rested:restedScore(c)}))),
      stress == null ? null : part('Calm', (11 - stress) / 10, `stress ${fmt(stress, 1)}/10`)]],
    ['Money', [spending(), saving(), worth()]],
    ['People', [
      average('Relationship score', meanBy(data.relation, r => r.score), 10, a => `${fmt(a, 1)}/10`),
      together,
      rating('Outgoing', 'outgoing')]],
    ['School', [
      grades == null ? null : part('Grades', grades / 100, `${fmt(grades)}%`),
      rating('Focus', 'focus'),
      average('Study', meanBy(data.checkin, c => c.studyHours), 2, a => `${fmt(a, 1)}/2 h a day`)]],
    ['Fun', [
      count('Lifted by fun', new Map((data.checkin || []).filter(c => c.up?.includes('fun')).map(c => [c.day, 1])), 3, 'days'),
      count('Fun activities', sumBy(data.funlog, () => 1), 3, 'done'),
      count('Reading', pages, 70, 'pages'),
      count('Movies', movies, 1, 'movies'),
      count('Good moments', good, 7, 'written'),
      together]],
  ];
  return areas.map(([label, list]) => { const parts = list.filter(Boolean); return { label, parts, value: some(parts.map(p => p.score)) }; }).filter(a => Math.round(a.value * 100) > 0);
}

/** Per chip: days it lifted, days it dragged, and the average day rating on the days it was tapped. Most tapped first. */
export function liftStats(checkins = []) {
  const night = checkins.filter(c => c.part === 'pm');
  return TAGS.map(([key, label]) => {
    const has = side => night.filter(c => c[side]?.includes(key)), up = has('up'), down = has('down'), rated = [...new Set([...up, ...down])].map(c => c.rating).filter(r => r != null);
    return { key, label, up: up.length, down: down.length, rating: rated.length ? avg(rated) : null };
  }).filter(x => x.up || x.down).sort((a, b) => b.up + b.down - a.up - a.down || b.up - a.up);
}

/** Riegel's formula on the best run of a mile or more in the last 90 days. Minutes, or null. */
export function predict5k(workouts, today) {
  const t = workouts.filter(w => isRun(w) && w.miles >= 1 && w.minutes > 0 && w.day <= today && w.day > addDays(today, -90)).map(w => w.minutes * (3.10686 / w.miles) ** 1.06);
  return t.length ? Math.min(...t) : null;
}

/** Straight line through the last six weeks of weigh-ins. Needs 10 entries. A date only if the line heads to the goal within two years. */
export function weightTrend(weights, goal, today) {
  const all = weights.filter(w => w.day <= today).sort((a, b) => a.day < b.day ? -1 : 1), near = all.filter(w => w.day > addDays(today, -42));
  if (all.length < 10 || near.length < 2) return null;
  const x = near.map(w => daysBetween(near[0].day, w.day)), mx = avg(x), my = avg(near.map(w => w.lb)), sxx = sum(x.map(v => (v - mx) ** 2));
  if (x[x.length - 1] < 7 || !sxx) return null;
  const slope = sum(near.map((w, i) => (x[i] - mx) * (w.lb - my))) / sxx, gap = goal ? goal - near[near.length - 1].lb : 0;
  const days = gap && Math.abs(slope) > .005 && gap / slope > 0 ? Math.ceil(gap / slope) : null;
  return { perWeek: slope * 7, date: days != null && days <= 730 ? addDays(today, days) : null };
}

/** Hours short of 8 a night, Monday to today, over nights with data. */
export function sleepDebt(hours, today) {
  const nights = []; for (let d = weekStart(today); d <= today; d = addDays(d, 1)) if (hours.get(d) != null) nights.push(hours.get(d));
  return nights.length ? { hours: Math.max(0, sum(nights.map(h => 8 - h))), nights: nights.length } : null;
}
