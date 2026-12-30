// Pure money, goal, reading and list helpers. No browser APIs, so node can test them.
import { keyOf, addDays, daysBetween, lastDays } from './logic.js';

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
    const m = new Map(balances.filter(b => b.account === a.id && b.amount != null).map(b => [b.day, cents(b.amount)]));
    if (a.updatedDay && a.amount != null) m.set(a.updatedDay, cents(a.amount));
    return { sign: a.group === 'debt' ? -1 : 1, points: [...m].sort((x, y) => x[0] < y[0] ? -1 : 1) };
  }).filter(h => h.points.length);
}
export const firstDays = (balances, accounts) => histories(balances, accounts).map(h => h.points[0][0]).sort();
/** First day net worth history may show: the start day once it has arrived, before that the first known balance. */
export function historyStart(balances, accounts, start, before) {
  const first = firstDays(balances, accounts)[0];
  return before || !start || first > start ? first : start;
}
/**
 * [{day, value}], each account carried forward from its last known day. value is null before `from`, the first known day.
 * An account that appears later counts at its first balance from the beginning, so linking it never looks like a gain.
 */
export function netWorthSeries(balances, accounts, days, from = firstDays(balances, accounts)[0]) {
  const hs = histories(balances, accounts);
  return days.map(day => {
    if (!hs.length || day < from) return { day, value: null };
    let sum = 0;
    for (const h of hs) sum += h.sign * (h.points.findLast(x => x[0] <= day) || h.points[0])[1];
    return { day, value: sum / 100 };
  });
}
export const byGroup = accounts => Object.fromEntries(Object.keys(GROUPS).map(g => [g, total(accounts.filter(a => a.group === g).map(a => a.amount))]));
export const netWorth = accounts => total(accounts.map(a => (a.group === 'debt' ? -1 : 1) * (+a.amount || 0)));

/** Before the start day everything is a trial and stays visible; after it, trial rows drop out of stats. */
export const counted = (rows, start, before) => before || !start ? rows : rows.filter(r => r.day >= start || ['plaid', 'wallet'].includes(r.source)); // real purchases count however old they are
const NOT_SPEND = ['Transfer', 'Pay'];
export const isSpend = t => t.amount > 0 && !NOT_SPEND.includes(t.category);
export const merchantOf = t => (t.merchant || t.note || t.category || 'Other').trim();
export const daysInMonth = month => new Date(+month.slice(0, 4), +month.slice(5, 7), 0).getDate();

/**
 * What really went out and came in. A refund, or a friend paying him back, comes off its own category.
 * A category never drops below zero: what is left over is money in.
 */
function tally(rows) {
  const m = new Map(); let income = 0;
  for (const t of rows) {
    if (t.category === 'Transfer') continue;
    if (t.category === 'Pay') { if (t.amount < 0) income -= cents(t.amount); continue; }
    const k = t.category || 'Other'; m.set(k, (m.get(k) || 0) + cents(t.amount));
  }
  const cats = [...m].filter(([, c]) => c > 0).map(([category, c]) => ({ category, total: c / 100 })).sort((a, b) => b.total - a.total);
  for (const c of m.values()) if (c < 0) income -= c;
  return { spent: total(cats.map(c => c.total)), income: income / 100, cats };
}
export const spentIn = rows => tally(rows).spent;
/** Map of day -> spent, for days with any. */
export function dailySpend(txns) {
  const by = new Map(); for (const t of txns) by.set(t.day, [...(by.get(t.day) || []), t]);
  return new Map([...by].map(([d, rows]) => [d, spentIn(rows)]).filter(x => x[1] > 0));
}
/** Payments between him and friends, both ways. */
export function friendsTotal(txns) {
  const rows = txns.filter(t => t.category === 'Friends');
  return { paid: total(rows.filter(t => t.amount > 0).map(t => t.amount)), back: total(rows.filter(t => t.amount < 0).map(t => -t.amount)), count: rows.length };
}
/** The month of `day`, up to and including `day`. */
export function monthSpend(txns, day) {
  const rows = txns.filter(t => t.day.startsWith(day.slice(0, 7)) && t.day <= day);
  return { ...tally(rows), count: rows.length };
}
/** Running spending for each day of 'YYYY-MM'. null after `upTo`. */
export function cumulativeMonth(txns, month, upTo) {
  const rows = txns.filter(t => t.day.startsWith(month));
  return Array.from({ length: daysInMonth(month) }, (_, i) => {
    const day = `${month}-${String(i + 1).padStart(2, '0')}`;
    return upTo && day > upTo ? null : spentIn(rows.filter(t => t.day <= day));
  });
}
/** Estimated month total: what is spent, plus the daily average for the days left. */
export const projection = (spent, daysCounted, daysLeft) => daysCounted > 0 ? Math.round((spent + spent / daysCounted * daysLeft) * 100) / 100 : null;
export function merchants(txns) {
  const m = new Map();
  for (const t of txns.filter(t => ![...NOT_SPEND, 'Friends'].includes(t.category))) { const name = merchantOf(t), k = name.toLowerCase(), x = m.get(k) || { name, c: 0, count: 0 }; x.c += cents(t.amount); if (t.amount > 0) x.count++; m.set(k, x); }
  return [...m.values()].filter(x => x.c > 0).map(x => ({ name: x.name, total: x.c / 100, count: x.count })).sort((a, b) => b.total - a.total);
}
/** Purchases rated 1 to 10 at night, split into the best and the worst, at most 3 each. null under 3 ratings. */
export function worthIt(txns) {
  const rated = txns.filter(t => t.worth != null).sort((a, b) => b.worth - a.worth || b.amount - a.amount);
  if (rated.length < 3) return null;
  const n = Math.min(3, Math.floor(rated.length / 2));
  return { best: rated.slice(0, n), worst: rated.slice(-n).reverse(), count: rated.length };
}
/** Same merchant, similar amount, about a month apart, three times or more. One skipped month is allowed. */
export function recurring(txns, today) {
  const by = new Map();
  for (const t of txns.filter(t => isSpend(t) && t.category !== 'Friends')) { const k = merchantOf(t).toLowerCase(); by.set(k, [...(by.get(k) || []), t]); }
  const similar = (a, b) => Math.abs(a - b) <= Math.max(1, b * .25), out = [];
  for (const rows of by.values()) {
    const chains = [];
    for (const t of rows.sort((a, b) => a.day < b.day ? -1 : 1)) {
      const c = chains.find(c => { const p = c[c.length - 1], gap = daysBetween(p.day, t.day); return similar(t.amount, p.amount) && (gap >= 26 && gap <= 35 || gap >= 55 && gap <= 66); });
      c ? c.push(t) : chains.push([t]);
    }
    for (const c of chains) {
      const last = c[c.length - 1];
      // Many other charges of that size means a habit (coffee), not a subscription.
      if (c.length < 3 || daysBetween(last.day, today) > 66 || rows.filter(t => similar(t.amount, last.amount) && t.day >= c[0].day).length > c.length + 1) continue;
      out.push({ name: merchantOf(last), amount: last.amount, was: c[0].amount, last: last.day, next: addDays(last.day, 30 * Math.max(1, Math.ceil(daysBetween(last.day, today) / 30))), times: c.length });
    }
  }
  return out.sort((a, b) => b.amount - a.amount);
}
/** The last `n` months ending with today's, oldest first. */
export function byMonth(txns, today, n = 6) {
  const [y, m] = today.split('-').map(Number);
  return Array.from({ length: n }, (_, i) => {
    const month = keyOf(new Date(y, m - n + i, 1, 12)).slice(0, 7), rows = txns.filter(t => t.day.startsWith(month) && t.day <= today);
    const { spent, income } = tally(rows); return { month, spent, income, count: rows.length };
  });
}
/** Holdings added up by symbol. Money in an account that no holding explains is "Not itemized". */
export function allocation(accounts) {
  const m = new Map(); let rest = 0;
  for (const a of accounts) {
    let left = cents(a.amount);
    for (const h of a.holdings || []) {
      const k = h.symbol || h.name || 'Other', x = m.get(k) || { symbol: k, name: h.name || '', qty: 0, c: 0 };
      x.qty += +h.qty || 0; x.c += cents(h.value); left -= cents(h.value); m.set(k, x);
    }
    if (left > 0) rest += left;
  }
  if (rest) m.set('Not itemized', { symbol: 'Not itemized', name: '', qty: 0, c: rest });
  const sum = [...m.values()].reduce((a, x) => a + x.c, 0);
  return { total: sum / 100, rows: [...m.values()].map(x => ({ symbol: x.symbol, name: x.name, qty: x.qty, value: x.c / 100, share: sum ? x.c / sum : 0 })).sort((a, b) => b.value - a.value) };
}
/**
 * Pace needed against what happened. points: [{day, v}] oldest first, in the goal's own unit.
 * Null without a point to start from.
 */
export function goalTrack({ points, target, by, today, start = points[0]?.day, from = points[0]?.v }) {
  if (from == null || target == null || !start) return null;
  if (points[0] && points[0].day < start) start = points[0].day;
  const end = by && by > today ? by : today, n = daysBetween(start, end) + 1;
  if (!(n >= 1)) return null;
  const step = Math.max(1, Math.ceil(n / 60)), days = lastDays(end, n).filter((d, i) => i % step === 0 || d === today || d === end);
  const at = d => points.findLast(p => p.day <= d)?.v ?? (d >= start ? from : null);
  const need = d => !by ? null : from + (target - from) * Math.max(0, Math.min(1, daysBetween(start, d) / Math.max(1, daysBetween(start, by))));
  const current = at(today) ?? from, left = by ? daysBetween(today, by) : null, dir = Math.sign(target - from) || 1;
  return { days, actual: days.map(d => d > today ? null : at(d)), needed: days.map(need), current,
    perWeek: left > 0 ? (target - current) / Math.max(1, left / 7) : null, ahead: by ? (current - need(today)) * dir : null };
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
