// Pure stats over plain doc arrays, keyed by kind. No DOM, no store, so node can test it.
// Everything is indexed once into Maps, so per-day loops never scan a list.
import { addDays, daysBetween, weekday, lastDays, toDate, checkId, habitStats, dayProgress, compare, sum, avg } from './logic.js';

export const KINDS = ['habit', 'check', 'water', 'sleep', 'workout', 'weight', 'checkin', 'nutrition', 'steps', 'readlog'];
export const isRun = w => /run/i.test(w.type || '');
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

const doneFn = data => { const s = new Set((data.check || []).map(c => checkId(c.day, c.habit))); return (day, id) => s.has(checkId(day, id)); };
export function startOf(data, today) {
  return data.settings?.startDay || (data.habit || []).map(h => h.start).filter(Boolean).sort()[0] || today;
}
/** [{day, pct|null}] from the start day (at most `max` days), oldest first. */
export function dailyCompletion(data, today, max = 365) {
  const done = doneFn(data), habits = data.habit || [], out = [];
  let d = startOf(data, today); const floor = addDays(today, 1 - max); if (d < floor) d = floor;
  for (; d <= today; d = addDays(d, 1)) { const p = dayProgress(habits, done, d); out.push({ day: d, pct: p.due.length ? p.pct : null }); }
  return out;
}
/** Average completion per weekday, Sunday first. Today is left out because it is not over. */
export function byWeekday(completion, today) {
  const a = DAYS.map(() => []);
  for (const c of completion) if (c.pct != null && c.day < today) a[weekday(c.day)].push(c.pct);
  return a.map(v => v.length ? Math.round(avg(v)) : null);
}
/** Most consistent first. */
export function habitTable(data, today) {
  const done = doneFn(data);
  return (data.habit || []).filter(h => !h.archived)
    .map(h => ({ id: h.id, name: h.name, order: h.order ?? 0, ...habitStats(h, d => done(d, h.id), today) }))
    .sort((a, b) => (b.total ? b.kept / b.total : -1) - (a.total ? a.kept / a.total : -1) || b.total - a.total || b.best - a.best || a.order - b.order);
}
export function trackedDays(data, today) {
  const s = new Set();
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
export function yearNumbers(data, today) {
  const from = today.slice(0, 4) + '-01-01';
  return { ...totals(data, from, today), days: [...trackedDays(data, today)].filter(d => d >= from).length };
}
/** The last finished month if anything was tracked in it, otherwise this month so far. */
export function monthReview(data, today) {
  const tracked = [...trackedDays(data, today)], first = today.slice(0, 7) + '-01', prevEnd = addDays(first, -1);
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
export function findings(data, today) {
  const out = [], add = (id, icon, text, detail, strength) => out.push({ id, icon, text, detail, strength });
  const water = sumBy(data.water, w => w.oz), sleep = sumBy(data.sleep, s => s.hours), steps = sumBy(data.steps, s => s.steps), moved = sumBy(data.workout, w => w.minutes);
  const rec = (id, icon, map, text, detail) => { const r = record(map, today); if (r) add(id, icon, text(r.n), detail(r), .5 + Math.min(r.n, 90) / 180); };
  rec('water-record', 'drop', water, n => `Most water in ${n} days`, r => `${fmt(r.v)} oz ${r.when}`);
  rec('sleep-record', 'moon-stars', sleep, n => `Best sleep in ${n} nights`, r => `${fmt(r.v, 1)} hours ${r.when === 'today' ? 'last night' : 'the night before'}`);
  rec('steps-record', 'person-simple-walk', steps, n => `Most steps in ${n} days`, r => `${fmt(r.v)} steps ${r.when}`);
  rec('workout-record', 'fire', moved, n => `Most exercise in ${n} days`, r => `${fmt(r.v)} minutes ${r.when}`);

  const runs = (data.workout || []).filter(w => isRun(w) && w.miles > 0 && w.day <= today).sort((a, b) => a.day < b.day ? -1 : 1), last = runs[runs.length - 1];
  if (runs.length >= 3 && daysBetween(last.day, today) <= 7 && runs.slice(0, -1).every(r => r.miles < last.miles)) add('run-record', 'trophy', 'Longest run yet', `${fmt(last.miles, 2)} miles`, .9);

  const top = habitTable(data, today).filter(h => h.streak >= 7 && h.streak === h.best).sort((a, b) => b.streak - a.streak || a.order - b.order)[0];
  if (top) add('habit-streak', 'trophy', `Longest ${top.name} streak yet: ${top.streak} days`, `Kept ${top.kept} of ${top.total} days`, .5 + Math.min(top.streak, 90) / 200);

  const days = [...trackedDays(data, today)];
  const compared = (id, icon, c, min, text) => { if (c && Math.abs(c.withIt - c.without) >= min) add(id, icon, text(c), `Across ${c.n} days`, .4 + Math.min(.4, Math.abs(c.withIt - c.without) / min / 10)); };
  const energy = meanBy(data.checkin, c => c.energy), feel = meanBy(data.checkin, c => c.feel);
  compared('sleep-energy', 'lightning', compare(days, d => sleep.get(d) >= 7.5, d => sleep.has(d) ? energy.get(d) : null), .4,
    c => `Energy averages ${fmt(c.withIt, 1)} of 5 on days when you slept 7.5 hours or more, ${fmt(c.without, 1)} on shorter nights`);
  compared('workout-mood', 'smiley', compare(days, d => moved.has(d), d => feel.get(d)), .4,
    c => `Mood averages ${fmt(c.withIt, 1)} of 5 on days when you exercised, ${fmt(c.without, 1)} on other days`);

  const goal = data.settings?.calorieGoal, cal = sumBy(data.nutrition, n => n.calories), lb = meanBy(data.weight, w => w.lb);
  if (goal) compared('weight-calories', 'scales', compare(days, d => cal.get(d) >= goal, d => { const next = lb.get(addDays(d, 1)); return cal.has(d) && lb.has(d) && next != null ? next - lb.get(d) : null; }), .2,
    c => `Next morning weight moves ${signed(c.withIt)} lb on days when you ate ${fmt(goal)} calories or more, ${signed(c.without)} lb on lighter days`);

  const pct = new Map(dailyCompletion(data, today, 730).filter(c => c.day < today && c.pct != null).map(c => [c.day, c.pct])), keys = [...pct.keys()];
  const gap = c => Math.abs(c.withIt - c.without);
  const wd = DAYS.map((name, i) => ({ name, c: compare(keys, d => weekday(d) === i, d => pct.get(d)) })).filter(x => x.c).sort((a, b) => gap(b.c) - gap(a.c))[0];
  if (wd) compared('habit-weekday', 'calendar-blank', wd.c, 10, c => `You finish ${fmt(c.withIt)}% of habits on ${wd.name}, ${fmt(c.without)}% on other days`);

  // This week so far against the same number of days before it. Needs 4 days on each side.
  const week = lastDays(today, 7), prior = lastDays(addDays(today, -7), 7), mean = (m, ds) => { const v = ds.map(d => m.get(d)).filter(x => x != null); return v.length >= 4 ? avg(v) : null; };
  const versus = (id, icon, map, min, text) => { const a = mean(map, week), b = mean(map, prior); if (a != null && b != null && Math.abs(a - b) >= min) add(id, icon, text(Math.abs(a - b), a > b), `Averaging ${fmt(a, 1)}, was ${fmt(b, 1)}`, .45); };
  const wholeDays = m => { const c = new Map(m); c.delete(today); return c; }; // today is not over yet
  versus('sleep-week', 'moon-stars', sleep, .25, (g, up) => `${fmt(g * 60)} minutes ${up ? 'more' : 'less'} sleep a night than last week`);
  versus('water-week', 'drop', wholeDays(water), 6, (g, up) => `${fmt(g)} oz ${up ? 'more' : 'less'} water a day than last week`);
  versus('steps-week', 'person-simple-walk', wholeDays(steps), 500, (g, up) => `${fmt(g)} ${up ? 'more' : 'fewer'} steps a day than last week`);

  // Totals put next to something familiar.
  const miles = sum(runs.map(r => r.miles)), oz = sum([...water.values()]), slept = sum([...sleep.values()]), pages = sum((data.readlog || []).map(r => Math.max(0, (r.to || 0) - (r.from || 0)))), ticks = (data.check || []).length;
  if (miles >= 10) add('run-total', 'path', miles >= 26.2 ? `You have run ${fmt(miles / 26.2, 1)} marathons` : `You have run ${fmt(miles, 1)} miles`, `${fmt(miles, 1)} miles since you started`, .42);
  if (oz >= 1280) add('water-total', 'drop', `You have drunk ${fmt(oz / 128)} gallons of water`, `${fmt(oz)} oz since you started`, .38);
  if (slept >= 72) add('sleep-total', 'bed', `You have slept ${fmt(slept / 24, 1)} full days`, `${fmt(slept)} hours since you started`, .36);
  if (pages >= 50) add('read-total', 'book-open', `You have read ${fmt(pages)} pages`, 'Since you started', .34);
  if (ticks >= 100) add('tick-total', 'check-circle', `${fmt(ticks)} habits ticked off`, 'Since you started', .33);
  const perfect = [...pct.values()].filter(p => p === 100).length; if (perfect) add('perfect', 'star', `${perfect} perfect ${perfect === 1 ? 'day' : 'days'} so far`, `Out of ${pct.size} finished days`, .4);
  const beds = (data.sleep || []).filter(s => s.bed && s.day > addDays(today, -14)).map(s => { const t = new Date(s.bed); return (t.getHours() * 60 + t.getMinutes() + 720) % 1440; });
  if (beds.length >= 5) { const m = (Math.round(avg(beds)) + 720) % 1440, h = Math.floor(m / 60); add('bedtime', 'moon', `You usually fall asleep around ${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`, 'Average of the last 2 weeks', .35); }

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
