// Pure rules for wash days and for the order of Home. Tested with node.
import { addDays, daysBetween, weekday, keyOf, toDate } from './logic.js';

/** Days washed, oldest first, one per day, from his taps and from purchases. */
export const washDays = (records, bought, today) => [...new Set([...records.map(r => r.day), ...bought])].filter(d => d && d <= today).sort();
export const gaps = days => days.slice(1).map((d, i) => ({ day: d, n: daysBetween(days[i], d) }));
/** Middle of the last ten gaps, so one long break does not move it. */
export function usualGap(days) {
  const g = gaps(days).slice(-10).map(x => x.n).sort((a, b) => a - b), m = g.length >> 1;
  return g.length ? Math.round(g.length % 2 ? g[m] : (g[m - 1] + g[m]) / 2) : null;
}
export function nextWash(days, today) {
  const usual = usualGap(days); if (!usual) return null;
  const day = addDays(days.at(-1), usual);
  return { day, usual, left: daysBetween(today, day) };
}
/** Washes per weekday, Sunday first. */
export const byWeekday = days => days.reduce((a, d) => { a[weekday(d)]++; return a; }, [0, 0, 0, 0, 0, 0, 0]);
/** month 'YYYY-MM' -> blank cells before the 1st (weeks start Monday) and every day key. */
export function monthCells(month) {
  const first = month + '-01', days = [];
  for (let d = first; d.startsWith(month); d = addDays(d, 1)) days.push(d);
  return { blanks: (weekday(first) + 6) % 7, days };
}
export const shiftMonth = (month, n) => { const d = toDate(month + '-01'); d.setMonth(d.getMonth() + n); return keyOf(d).slice(0, 7); };

/** Home, most important first. A finished report drops below the daily things; school and the game rise when close. */
export const homeOrder = ({ reportDone, schoolSoon, gameDay }) => [
  !reportDone && 'report', 'plans', 'weather', 'todos', schoolSoon && 'school', 'habits', 'water', gameDay && 'game', reportDone && 'report',
  'goals', 'sleep', 'weight', 'move', 'ratings', 'people', 'money', !schoolSoon && 'school', 'packages', 'book', !gameDay && 'game',
  'laundry', 'streaks', 'insight', 'food', 'claude', 'music', 'quote', 'bored', 'memory', 'links',
].filter(Boolean);
