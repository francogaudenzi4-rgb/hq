// Pure day, habit and stats logic. No browser APIs, so it can be tested with node.
export const ROLLOVER_HOUR = 4; // he sleeps around 1 am, so 12:30 am still belongs to "yesterday"
const pad = n => String(n).padStart(2, '0');
export const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const dayKey = (d = new Date()) => { const x = new Date(d); x.setHours(x.getHours() - ROLLOVER_HOUR); return keyOf(x); };
// Noon avoids daylight-saving edges when stepping by days.
export const toDate = key => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (key, n) => { const d = toDate(key); d.setDate(d.getDate() + n); return keyOf(d); };
export const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
export const weekday = key => toDate(key).getDay();
export const lastDays = (today, n) => Array.from({ length: n }, (_, i) => addDays(today, i - n + 1));

export const phaseOf = h => h >= 5 && h < 9 ? 'dawn' : h >= 9 && h < 17 ? 'day' : h >= 17 && h < 20 ? 'dusk' : 'night';
export const greeting = h => h >= 4 && h < 12 ? 'Good morning' : h >= 12 && h < 17 ? 'Good afternoon' : h >= 17 && h < 22 ? 'Good evening' : 'Good night';

// Two groups: things you can do and tick right now, and things you judge once the day is ending.
export const isEnd = h => ['end', 'evening', 'night'].includes(h.slot);

export const checkId = (day, habitId) => `check:${day}:${habitId}`;
// Pausing a habit or changing its weekdays never rewrites the past.
const pausedOn = (h, day) => (h.archived && (!h.archivedOn || day >= h.archivedOn)) || !!h.pauses?.some(p => day >= p.from && day < p.to);
const daysOn = (h, day) => (h.dayRules?.find(r => day < r.until) || h).days;
export const isDue = (habit, day) => { if (pausedOn(habit, day) || (habit.start && day < habit.start)) return false; const d = daysOn(habit, day); return !d?.length || d.includes(weekday(day)); };
export const pauseHabit = (h, today) => ({ archived: true, archivedOn: today });
export const resumeHabit = (h, today) => ({ archived: false, archivedOn: null, pauses: [...(h.pauses || []), ...(h.archivedOn && h.archivedOn < today ? [{ from: h.archivedOn, to: today }] : [])] });
export const changeDays = (h, days, today) => String(h.days || []) === String(days) || !h.start || h.start >= today ? { days } : { days, dayRules: [...(h.dayRules || []).filter(r => r.until < today), { until: today, days: h.dayRules?.find(r => r.until === today)?.days ?? h.days ?? [] }] };

/** isDone(day) -> boolean. Today only counts once done, so an unfinished day never looks like a miss. */
export function habitStats(habit, isDone, today) {
  const start = habit.start || today;
  let run = 0, best = 0, kept = 0, total = 0;
  for (let d = start; d <= today; d = addDays(d, 1)) {
    if (!isDue(habit, d)) continue;
    const done = isDone(d);
    if (d === today && !done) continue;
    total++;
    if (done) { kept++; run++; best = Math.max(best, run); } else run = 0;
  }
  return { streak: run, best, kept, total };
}

/** Before the start day the list still shows, so it can be tried out without counting. */
export function dayProgress(habits, isDone, day, preview = false) {
  const due = habits.filter(h => isDue(preview ? { ...h, start: null } : h, day));
  const done = due.filter(h => isDone(day, h.id));
  const left = due.filter(h => !isDone(day, h.id));
  return {
    due, done,
    now: left.filter(h => !isEnd(h)), end: left.filter(isEnd),
    pct: due.length ? Math.round(done.length / due.length * 100) : 0,
  };
}

/** Finds a time written in an event title: "12:30 dermatologist", "9am bronson", "dentist tue 4pm". */
const RANGE = /\b(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*([ap]\.?m\.?)?\s*(?:-|\u2013|to)\s*(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*([ap])\.?m\b\.?/i;
export function titleTime(title = '') {
  const r = title.match(RANGE);
  if (r) { // "5-9pm shift": the start is the latest hour before the end. `len` is in hours.
    const at = (h, m, half) => Number(h) % 12 + (half.toLowerCase() === 'p' ? 12 : 0) + Number(m || 0) / 60, a = Number(r[1]) % 12 + Number(r[2] || 0) / 60; let end = at(r[4], r[5], r[6]);
    let from = r[3] ? at(r[1], r[2], r[3][0]) : a + 12 < end || a >= end ? a + 12 : a; if (!r[3] && end === 0) from = a + 12; if (end <= from) end += 24;
    return { h: Math.floor(from), m: Number(r[2] || 0), len: end - from };
  }
  let m = title.match(/\b(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(a|p)\.?m\b\.?/i);
  if (m) return { h: Number(m[1]) % 12 + (m[3].toLowerCase() === 'p' ? 12 : 0), m: Number(m[2] || 0) };
  m = title.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (!m) return null;
  let h = Number(m[1]);
  // No am/pm: 1:00 to 6:59 means the afternoon for daytime plans.
  if (h >= 1 && h < 7 && m[1].length === 1) h += 12;
  return { h, m: Number(m[2]) };
}
export const cleanTitle = (t = '') => t.replace(RANGE, '').replace(/\b(1[0-2]|0?[1-9])(:[0-5]\d)?\s*[ap]\.?m\b\.?|\b([01]?\d|2[0-3]):[0-5]\d\b/gi, '').replace(/\s{2,}/g, ' ').replace(/^[\s\-,@]+|[\s\-,@]+$/g, '') || t;

/** Calendar rule from the owner: a time in the title always beats the time set on the event. */
export function eventTime(ev) {
  const t = titleTime(ev.title);
  if (t) return { ...t, fromTitle: true };
  if (ev.allDay) return null;
  const d = new Date(ev.start);
  return { h: d.getHours(), m: d.getMinutes(), fromTitle: false };
}
export const eventDays = ev => { // end date of an all-day event is exclusive
  if (!ev.allDay) { // a trip with set times covers every day, a late night only its first
    const from = keyOf(new Date(ev.start)), long = new Date(ev.end) - new Date(ev.start) >= 864e5, last = long ? keyOf(new Date(new Date(ev.end) - 1)) : from, days = [];
    for (let d = from; d <= last && days.length < 60; d = addDays(d, 1)) days.push(d); return days;
  }
  const out = []; const end = ev.end && ev.end > ev.start ? ev.end : addDays(ev.start, 1);
  for (let d = ev.start; d < end && out.length < 60; d = addDays(d, 1)) out.push(d);
  return out;
};
export const fmtTime = t => t ? `${t.h % 12 || 12}${t.m ? ':' + pad(t.m) : ''} ${t.h < 12 ? 'am' : 'pm'}` : 'All day';

/** The day school work is due. Canvas sends some dates with a time and some without. */
export const dueDay = e => { if (e.allDay) return String(e.due).slice(0, 10); const d = new Date(e.due); return Number.isNaN(+d) ? null : keyOf(d); };

// ---- the clean start ----
const DATED = new Set(['screen', 'openCounts', 'visitFix', 'phoneEvents', 'readingFix', 'nutritionFix', 'check', 'water', 'weight', 'sleep', 'workout', 'nutrition', 'steps', 'checkin', 'moment', 'laundry', 'readlog', 'contact', 'relation', 'stranger', 'balance', 'txn', 'funlog', 'listen', 'ai']);
/** From the start day on, nothing dated before it is shown or counted. The first night is the one that begins on the start day. */
export function countsFrom(kind, d, start, today) {
  if (!start || today < start) return true;
  if (kind === 'todo') return !d.doneDay || d.doneDay >= start;
  return !DATED.has(kind) || !d.day || (kind === 'sleep' ? d.day > start : d.day >= start);
}
const TEN = { relation: ['score'], stranger: ['feel'], checkin: ['feel', 'energy', 'mood', 'stress', 'motivation', 'outgoing'] };
const ten = v => typeof v === 'number' ? Math.round((1 + (v - 1) * 2.25) * 10) / 10 : v;
/** Ratings are 0 to 10. Records from when they were 1 to 5 are converted; `scale` marks the ones already done. */
export function tenScale(kind, d) {
  if (!TEN[kind] || d.scale === 10) return d;
  const out = { ...d, scale: 10 }; for (const k of TEN[kind]) if (k in out) out[k] = ten(out[k]);
  if (Array.isArray(out.exams)) out.exams = out.exams.map(e => ({ ...e, feel: ten(e.feel) }));
  return out;
}

/** Watch exercise includes workouts. Use the higher total each day, never add the two. */
export function exerciseMinutes(workouts = [], steps = []) {
  const totals = new Map();
  for (const { day, minutes } of workouts) if (day && minutes != null) totals.set(day, (totals.get(day) || 0) + minutes);
  for (const { day, exerciseMin } of steps) if (day && exerciseMin != null) totals.set(day, Math.max(totals.get(day) || 0, exerciseMin));
  return totals;
}

export const sum = a => a.reduce((x, y) => x + y, 0);
export const avg = a => a.length ? sum(a) / a.length : 0;
/** Our own estimate using Apple's published weights: duration 50, bedtime 30, interruptions 20. */
export function sleepScore({ hours, awakeMin = 0, bedOffsetMin = 0 }) {
  const dur = Math.max(0, Math.min(1, (hours - 3) / 5)) * 50;
  const bed = Math.max(0, 1 - Math.max(0, bedOffsetMin - 20) / 130) * 30;
  const wake = Math.max(0, 1 - Math.max(0, awakeMin - 10) / 80) * 20;
  return Math.round(dur + bed + wake);
}
/** 0 to 100 from whatever was tracked that day. Parts with no data are left out instead of counting as zero. */
export function dayScore({ habits, water, sleep, move, rating }) {
  const p = [[habits, 50], [water, 15], [sleep, 15], [move, 10], [rating, 10]].filter(([v]) => v != null); const w = sum(p.map(x => x[1]));
  return w >= 50 ? Math.round(sum(p.map(([v, k]) => Math.max(0, Math.min(1, v)) * k)) / w * 100) : null;
}
/** Difference in an outcome on days with and without something. Needs 5 of each, or it says nothing. */
export function compare(days, has, value, min = 5) {
  const a = [], b = [];
  for (const d of days) { const v = value(d); if (v == null || Number.isNaN(v)) continue; (has(d) ? a : b).push(v); }
  return a.length >= min && b.length >= min ? { withIt: avg(a), without: avg(b), n: a.length + b.length } : null;
}
