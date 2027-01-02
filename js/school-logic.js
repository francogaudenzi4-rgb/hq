// Pure logic for the school, calendar and team pages. No browser APIs, so node can test it.
import { keyOf, addDays, daysBetween, eventDays, eventTime, cleanTitle } from './logic.js';

/** UMD grade points. Anything else (P, S, W, I, blank) stays out of the GPA. */
export const POINTS = { 'A+': 4, A: 4, 'A-': 3.7, 'B+': 3.3, B: 3, 'B-': 2.7, 'C+': 2.3, C: 2, 'C-': 1.7, 'D+': 1.3, D: 1, 'D-': .7, F: 0 };
export function gpa(courses) {
  let points = 0, credits = 0;
  for (const c of courses) { const p = POINTS[c.grade], n = Number(c.credits); if (p == null || !(n > 0)) continue; points += p * n; credits += n; }
  return { gpa: credits ? points / credits : null, credits };
}
/** A GPA typed in from the school wins over the one worked out from courses. */
export function shownGpa(courses, entered) {
  const n = Number(entered); if (entered != null && entered !== '' && n >= 0 && n <= 4) return { gpa: n, from: 'you' };
  const g = gpa(courses); return { gpa: g.gpa, from: g.gpa == null ? null : 'courses' };
}
/** eventDays that never returns a broken day: a time on an all-day date is cut off, and no start means no days. */
export function safeDays(e) {
  if (!e?.start) return [];
  const ev = e.allDay ? { ...e, start: String(e.start).slice(0, 10), end: e.end && String(e.end).slice(0, 10) } : e;
  return eventDays(ev).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d));
}
/** Three days back and three ahead of today. A day picked further off becomes the middle instead. */
export const stripDays = (sel, today) => { const mid = Math.abs(daysBetween(today, sel)) <= 3 ? today : sel; return Array.from({ length: 7 }, (_, i) => addDays(mid, i - 3)); };
const SEASON = { winter: 0, spring: 1, summer: 2, fall: 3 };
const termRank = t => { const m = String(t).match(/(winter|spring|summer|fall)\D*(\d{4})/i); return m ? Number(m[2]) * 10 + SEASON[m[1].toLowerCase()] : 0; };
/** Newest term first. */
export function byTerm(courses) {
  const m = new Map(); for (const c of courses) m.set(c.term, [...(m.get(c.term) || []), c]);
  return [...m].sort((a, b) => termRank(b[0]) - termRank(a[0]) || String(b[0]).localeCompare(String(a[0]))).map(([term, list]) => ({ term, list, ...gpa(list) }));
}

export const isSchool = title => /\b(exams?|midterms?|finals?|quiz(zes)?|homework|projects?|presentations?|class registration|semester|labs?)\b/i.test(title || '');
export const isExam = title => /\b(exams?|midterms?|finals?)\b/i.test(title || '');

/** Canvas due items plus school-looking calendar events, from today on, soonest first. */
export function schoolItems(canvas, calendar, today) {
  const out = [], seen = new Set();
  const push = x => { const k = `${x.day}|${x.name.toLowerCase()}`; if (x.day < today || seen.has(k)) return; seen.add(k); out.push({ ...x, left: daysBetween(today, x.day), exam: isExam(x.name) }); };
  for (const c of canvas || []) { const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(c.due) ? c.due + 'T23:59:00' : c.due); if (!c.due || Number.isNaN(+d)) continue; push({ id: 'c' + c.id, name: c.title || 'Untitled', course: c.course, url: c.url, day: keyOf(d), t: { h: d.getHours(), m: d.getMinutes() } }); }
  for (const e of calendar || []) { if (!isSchool(e.title)) continue; const day = safeDays(e).find(d => d >= today); if (day) push({ id: 'e' + e.id, name: cleanTitle(e.title), day, t: eventTime(e) }); }
  return out.sort((a, b) => a.day.localeCompare(b.day) || (a.t ? a.t.h * 60 + a.t.m : -1) - (b.t ? b.t.h * 60 + b.t.m : -1));
}

/** Next events more than 2 days out. A title seen more than twice is routine, not notable. */
export function countdowns(events, today, n = 3) {
  const count = new Map(), name = e => cleanTitle(e.title || '').toLowerCase();
  for (const e of events) count.set(name(e), (count.get(name(e)) || 0) + 1);
  const seen = new Set();
  return events.map(e => ({ id: e.id, name: cleanTitle(e.title || ''), key: name(e), day: safeDays(e)[0] }))
    .filter(e => e.day && daysBetween(today, e.day) > 2 && count.get(e.key) <= 2)
    .sort((a, b) => a.day.localeCompare(b.day))
    .filter(e => !seen.has(e.key) && seen.add(e.key)).slice(0, n).map(e => ({ ...e, left: daysBetween(today, e.day) }));
}

/** Side by side columns for overlapping blocks. Takes {from,to}, returns them with lane and lanes. */
export function lanes(blocks) {
  const out = []; let group = [], ends = [], until = -1;
  const flush = () => { group.forEach(b => { b.lanes = ends.length; }); group = []; ends = []; };
  for (const b of [...blocks].sort((a, b) => a.from - b.from)) {
    if (b.from >= until) flush();
    let i = ends.findIndex(e => e <= b.from); if (i < 0) i = ends.length;
    ends[i] = b.to; until = Math.max(until, b.to);
    const x = { ...b, lane: i }; group.push(x); out.push(x);
  }
  flush(); return out;
}

/** Grade average needed over the next credits to end at the target GPA. need is null without credits to take. */
export function neededGpa(courses, target, next) {
  const { gpa: now, credits } = gpa(courses); if (!(next > 0)) return { need: null, possible: false, best: now };
  const have = (now || 0) * credits, need = (target * (credits + next) - have) / next;
  return { need: Math.max(0, need), possible: need <= 4 + 1e-9, met: need <= 0, best: (have + 4 * next) / (credits + next) };
}

// First match wins, so "work out" is sport before "work" is work, and "golf shift" is work before golf is sport.
const TYPES = [
  ['sport', /\bwork ?out\b/i],
  ['health', /\b(doctor|dentist|dermatologist|orthodontist|therapist|therapy|physical|checkup|check-up|clinic|appointment with dr|dr\.|prescription|pharmacy|vaccine|flu shot)\b/i],
  ['money', /\b(pay ?day|paycheck|pay |rent|bill|bills|tax|taxes|tuition|bank|invoice|due payment|payment)\b/i],
  ['work', /\b(work|shift|job|interview|intern(ship)?|meeting|delivery|deliveries|orientation|training)\b/i],
  ['sport', /\b(gym|lift|run|running|tennis|golf|basketball|soccer|football|volleyball|pickleball|yoga|swim|hike|ski|skiing|practice|match|intramural|chargers)\b/i],
  ['school', /\b(exams?|midterms?|finals?|quiz(zes)?|homework|projects?|presentations?|class(es)?|lecture|discussion|semester|labs?|study|office hours|registration|professor|assignment|essay)\b/i],
  ['people', /\b(dinner|lunch|brunch|breakfast|coffee|party|birthday|bday|wedding|date|call|facetime|hang(out)?|friends?|mom|dad|family|anniversary|visit|movie|concert)\b/i],
];
export const eventType = title => TYPES.find(([, re]) => re.test(title || ''))?.[0] || 'other';

/** Free hours between two clock hours, given {from,to} blocks that may overlap. */
export function freeTime(blocks, from, to) {
  let at = from, free = 0, longest = 0;
  const gap = end => { const g = Math.min(end, to) - at; if (g > 0) { free += g; longest = Math.max(longest, g); } };
  for (const b of [...blocks].sort((a, b) => a.from - b.from)) { gap(b.from); at = Math.max(at, b.to); }
  gap(to); return { free, longest };
}

const BEGIN = /\b(class(es)? (begin|start)s?|first day of (class(es)?|school|the semester|semester)|semester (begins|starts))\b/i;
const END = /\b(last day of (class(es)?|finals?|school|the semester|semester)|finals? (week )?ends?|final exams end|semester ends)\b/i;
/** The semester around today, read from calendar events. null unless a start and an end are both there. */
export function semester(events, today, dates) {
  const marks = re => (events || []).filter(e => re.test(e.title || '')).map(e => safeDays(e).at(-1)).filter(Boolean).sort();
  const starts = marks(BEGIN); let ends = marks(END); if (!ends.length) ends = marks(/\bfinals?\b/i);
  const pairs = starts.map(start => ({ start, end: ends.filter(d => d > start && daysBetween(start, d) <= 200).at(-1) })).filter(p => p.end);
  const p = dates?.start && dates.end > dates.start ? dates : pairs.find(p => p.end >= today) || pairs.at(-1); if (!p) return null;
  const total = daysBetween(p.start, p.end), passed = Math.max(0, Math.min(total, daysBetween(p.start, today)));
  return { ...p, total, passed, left: total - passed, pct: Math.round(passed / total * 100), startsIn: Math.max(0, daysBetween(today, p.start)) };
}

/** Home, road and division records from finished games ({home, oppAbbr, us, them}). */
export function splits(games, division) {
  const count = keep => games.filter(keep).reduce((r, g) => { r[g.us > g.them ? 'w' : g.us < g.them ? 'l' : 't']++; return r; }, { w: 0, l: 0, t: 0 });
  return [['Home', count(g => g.home)], ['Road', count(g => !g.home)], ['Division', count(g => division.includes(g.oppAbbr))]];
}

/** Feed URLs are only rendered when they are https. */
export const https = u => typeof u === 'string' && u.startsWith('https://') ? u : null;
