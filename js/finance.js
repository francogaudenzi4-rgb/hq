// Pure money, goal, reading and list helpers. No browser APIs, so node can test them.
import { keyOf, addDays, daysBetween } from './logic.js';

export const GROUPS = {
  cash: { label: 'Cash', icon: 'bank', color: '#7fc4ff' },
  invest: { label: 'Investments', icon: 'trend-up', color: '#7ee2b0' },
  crypto: { label: 'Crypto', icon: 'coins', color: '#c4a7ff' },
  bets: { label: 'Bets', icon: 'ticket', color: '#ff9fce' },
  debt: { label: 'Debt', icon: 'credit-card', color: '#ff9d8c' },
};
const cents = n => Math.round((+n || 0) * 100); // add in cents so 0.1 + 0.2 stays 0.3
const total = list => list.reduce((a, x) => a + cents(x), 0) / 100;

/** Known [day, cents] points of each living account, oldest first. Balances of deleted accounts are ignored. */
function histories(balances, accounts) {
  return accounts.map(a => {
    const m = new Map(balances.filter(b => b.account === a.id).map(b => [b.day, cents(b.amount)]));
    if (a.updatedDay && a.amount != null) m.set(a.updatedDay, cents(a.amount));
    return { sign: a.group === 'debt' ? -1 : 1, points: [...m].sort((x, y) => x[0] < y[0] ? -1 : 1) };
  }).filter(h => h.points.length);
}
export const firstDays = (balances, accounts) => histories(balances, accounts).map(h => h.points[0][0]).sort();
/** [{day, value}] with each account carried forward from its first known day. value is null before any. */
export function netWorthSeries(balances, accounts, days) {
  const hs = histories(balances, accounts);
  return days.map(day => {
    let sum = 0, known = false;
    for (const h of hs) { const p = h.points.findLast(x => x[0] <= day); if (p) { known = true; sum += h.sign * p[1]; } }
    return { day, value: known ? sum / 100 : null };
  });
}
export const byGroup = accounts => Object.fromEntries(Object.keys(GROUPS).map(g => [g, total(accounts.filter(a => a.group === g).map(a => a.amount))]));
export const netWorth = accounts => total(accounts.map(a => (a.group === 'debt' ? -1 : 1) * (+a.amount || 0)));

/** The month of `day`, up to and including `day`. Negative amounts are income, never spending. */
export function monthSpend(txns, day) {
  const rows = txns.filter(t => t.day.startsWith(day.slice(0, 7)) && t.day <= day);
  const out = rows.filter(t => t.amount > 0);
  const cats = [...new Set(out.map(t => t.category || 'Other'))].map(c => ({ category: c, total: total(out.filter(t => (t.category || 'Other') === c).map(t => t.amount)) })).sort((a, b) => b.total - a.total);
  return { spent: total(out.map(t => t.amount)), income: -total(rows.filter(t => t.amount < 0).map(t => t.amount)) || 0, cats, count: rows.length };
}
export function sameDayLastMonth(day) {
  const [y, m, d] = day.split('-').map(Number);
  return keyOf(new Date(y, m - 2, Math.min(d, new Date(y, m - 1, 0).getDate()), 12));
}

export const isWeightGoal = g => g.unit === 'lb' || g.icon === 'scales';
export const isStepGoal = g => g.target == null;
/** 0..1, or null when there is not enough to say. `lb` is the latest weigh-in. */
export function goalProgress(g, lb) {
  if (isStepGoal(g)) return g.steps?.length ? g.steps.filter(s => s.done).length / g.steps.length : null;
  const weight = isWeightGoal(g), v = weight ? lb ?? g.value : g.value, t = g.target;
  if (v == null) return null;
  const clamp = n => Math.max(0, Math.min(1, n));
  const from = weight ? g.from ?? g.value : g.from;
  if (weight) {
    if (from == null) return null;
    if (Math.abs(from - t) < .5) return clamp(1 - Math.max(0, Math.abs(v - t) - 2) / 10); // maintain: 2 lb either side counts
    return clamp((v - from) / (t - from));
  }
  if (from != null && from > t) return clamp((from - v) / (from - t));
  return t ? clamp(v / t) : null;
}

/** Reading pace. Needs 3 logs for this book, otherwise null. */
export function readingPace(logs, book, today) {
  const mine = logs.filter(l => l.book === book.id);
  if (mine.length < 3) return null;
  const pages = mine.reduce((a, l) => a + Math.max(0, l.to - l.from), 0);
  const first = mine.map(l => l.day).sort()[0];
  const perDay = pages / Math.max(1, daysBetween(first, today) + 1);
  if (!(perDay > 0)) return null;
  const left = (book.pages || 0) - (book.page || 0);
  return { perDay, finish: left > 0 ? addDays(today, Math.ceil(left / perDay)) : null };
}

/** One title per line, list marks stripped, duplicates skipped ignoring case. */
export function parseTitles(text, existing = []) {
  const seen = new Set(existing.map(t => t.trim().toLowerCase())), out = [];
  for (const line of text.split(/\r?\n/)) {
    let t = line.trim(), prev;
    do { prev = t; t = t.replace(/^(?:[-*+•◦▪‣·–—☐☑☒✅✓✔□■○●]️?(?:\s+|$)|\[[ xX✓]?\]\s*|\d{1,3}[.)](?:\s+|$)|[☐☑☒✅✓✔□■○●•]️?)/u, '').trim(); } while (t !== prev);
    if (t && !seen.has(t.toLowerCase())) { seen.add(t.toLowerCase()); out.push(t); }
  }
  return out;
}

/** The link to open, or '' if it is not safe. A bare address gets https://. */
export function safeLink(link = '') {
  const s = link.trim(), bare = s.replace(/[\u0000-\u0020]/g, '');
  if (!bare || /^(javascript|data|vbscript|file|blob):/i.test(bare)) return '';
  return /^[a-z][a-z0-9+.-]*:/i.test(bare) ? s : 'https://' + s;
}
