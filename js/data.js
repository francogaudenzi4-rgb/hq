// Shared numbers for tiles, reports and pages, so every screen agrees.
import { list, hasDay, get, settings } from './store.js';
import { exerciseMinutes, dayKey, addDays, lastDays, dayProgress, checkId, sum, avg, sleepScore, dayScore, daysBetween, habitStats, isEnd } from './logic.js';
import { bedOffset, isRun, runHabit } from './insights.js'; import { dailySpend, netWorth as worthOf } from './finance.js';
/** Weighing in and exercising tick themselves when Apple Health sends them. */
export function autoDone(day,h) {
  if (h?.auto === 'weight') return hasDay('weight',day);
  if (h?.auto !== 'workout' || !hasDay('workout',day)) return false;
  return !runHabit(h) ||
    list('workout').some(w=>w.day===day && isRun(w));
}
export const isDone = (day,id) => {
  const check=get(checkId(day,id));
  const h=get(id);
  return (check && (!check.auto || !runHabit(h))) || autoDone(day,h);
};
/** Map of day -> value. Several entries on one day are added up. */
export const byDay = (kind, val, keep = () => true) => { const m = new Map(); for (const d of list(kind)) { const v = keep(d) ? val(d) : null; if (d.day && v != null) m.set(d.day, (m.get(d.day) || 0) + v); } return m; };
export const lastN = (map, n, today = dayKey()) => lastDays(today, n).map(d => map.get(d) ?? null);
export const mean = a => { const v = a.filter(x => x != null); return v.length ? avg(v) : null; };
export const water = () => byDay('water', w => w.oz), sleepHours = () => byDay('sleep', s => s.hours), minutes = () => exerciseMinutes(list('workout'), list('steps')), steps = () => byDay('steps', s => s.steps), calories = () => byDay('nutrition', n => n.calories);
export const spend = () => dailySpend(list('txn'));
export const weights = () => list('weight').sort((a, b) => a.day < b.day ? -1 : 1);
export const habits = () => list('habit').sort((a, b) => a.order - b.order);
export const startInfo = (day = dayKey()) => { const s = settings().startDay || day, left = daysBetween(day, s); return { start: s, before: left > 0, left, n: Math.max(1, 1 - left) }; };
export const progress = day => dayProgress(habits(), isDone, day, startInfo(day).before);
export function scoreOf(s, all = list('sleep')) { return s?.bed ? sleepScore({ hours: s.hours, awakeMin: s.awakeMin || 0, bedOffsetMin: bedOffset(all, s.day) ?? 0 }) : s?.hours ? sleepScore({ hours: s.hours }) : null; }
/** Everything about one day, for reports and tiles. */
export function dayFacts(day) {
  const set = settings(), p = progress(day), oz = water().get(day) || 0, sl = get('sleep:' + day), am = get('checkin:am:' + day), pm = get('checkin:pm:' + day), mv = minutes().get(day) ?? null, food = get('nutrition:' + day), hours = sl?.hours ?? am?.hours ?? null;
  const facts = { day, p, oz, waterGoal: set.waterGoal, sleep: sl, hours, sleepScore: scoreOf(sl) ?? (hours ? sleepScore({ hours }) : null), am, pm, move: mv, workouts: list('workout').filter(w => w.day === day), food, calorieGoal: set.calorieGoal, spent: spend().get(day) || 0, moments: list('moment').filter(m => m.day === day).sort((a, b) => a.at < b.at ? -1 : 1), weight: get('weight:' + day), steps: steps().get(day) ?? null, pages: sum(list('readlog').filter(r => r.day === day).map(r => Math.max(0, r.to - r.from))) };
  facts.score = dayScore({ habits: p.due.length ? p.done.length / p.due.length : null, water: set.waterGoal ? oz / set.waterGoal : null, sleep: facts.sleepScore == null ? null : facts.sleepScore / 100, move: mv == null ? null : mv / 30, rating: pm?.rating != null ? pm.rating / 100 : null });
  return facts;
}
/** A habit with its numbers starting on the start day, so ticks and misses from the trial run drop out once it arrives. */
export const counting = (h, day = dayKey()) => { const from = settings().startDay; return !from || day < from || h.start > from ? h : { ...h, start: from }; };
export const streakOf = (h, day = dayKey()) => habitStats(counting(h, day), d => isDone(d, h.id), day);
/** Days in a row with every habit done. Today only adds, and a day with nothing due is skipped: neither breaks it. */
export function perfectRun(today = dayKey()) {
  const hs = habits().map(h => counting(h, today)), first = hs.map(h => h.start || today).sort()[0]; let n = 0;
  for (let d = today; d >= first; d = addDays(d, -1)) { const p = dayProgress(hs, isDone, d); if (!p.due.length) continue; if (p.done.length === p.due.length) n++; else if (d !== today) break; }
  return n;
}
export const netWorth = () => worthOf(list('account').filter(a => !a.hidden));
export { isEnd };
/** Red (bad) through yellow to green (great) for a 1 to 100 day rating. */
export const dayColor = r => r == null ? 'var(--surface-2)' : `oklch(${(.6 + r / 100 * .2).toFixed(3)} ${(.2 - Math.abs(r - 50) / 100 * .02).toFixed(3)} ${(22 + r / 100 * 128).toFixed(1)})`;
export const dayWord = r => r >= 90 ? 'Amazing' : r >= 75 ? 'Great' : r >= 60 ? 'Good' : r >= 45 ? 'Okay' : r >= 25 ? 'Rough' : 'Terrible';
