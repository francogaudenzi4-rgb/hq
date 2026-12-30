// Pure logic for the school, calendar and team pages. No browser APIs, so node can test it.
import { keyOf, addDays, daysBetween, eventDays, eventTime, cleanTitle } from './logic.js';

/** UMD grade points. Anything else (P, S, W, I, blank) stays out of the GPA. */
export const POINTS = { 'A+': 4, A: 4, 'A-': 3.7, 'B+': 3.3, B: 3, 'B-': 2.7, 'C+': 2.3, C: 2, 'C-': 1.7, 'D+': 1.3, D: 1, 'D-': .7, F: 0 };
export function gpa(courses) {
  let points = 0, credits = 0;
  for (const c of courses) { const p = POINTS[c.grade], n = Number(c.credits); if (p == null || !(n > 0)) continue; points += p * n; credits += n; }
  return { gpa: credits ? points / credits : null, credits };
}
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
  for (const c of canvas || []) { const d = new Date(c.due); if (!c.due || Number.isNaN(+d)) continue; push({ id: 'c' + c.id, name: c.title || 'Untitled', course: c.course, url: c.url, day: keyOf(d), t: { h: d.getHours(), m: d.getMinutes() } }); }
  for (const e of calendar || []) { if (!isSchool(e.title)) continue; const day = eventDays(e).find(d => d >= today); if (day) push({ id: 'e' + e.id, name: cleanTitle(e.title), day, t: eventTime(e) }); }
  return out.sort((a, b) => a.day.localeCompare(b.day) || (a.t ? a.t.h * 60 + a.t.m : -1) - (b.t ? b.t.h * 60 + b.t.m : -1));
}

/** Next events more than 2 days out. A title seen more than twice is routine, not notable. */
export function countdowns(events, today, n = 3) {
  const count = new Map(), name = e => cleanTitle(e.title || '').toLowerCase();
  for (const e of events) count.set(name(e), (count.get(name(e)) || 0) + 1);
  const seen = new Set();
  return events.map(e => ({ id: e.id, name: cleanTitle(e.title || ''), key: name(e), day: eventDays(e)[0] }))
    .filter(e => daysBetween(today, e.day) > 2 && count.get(e.key) <= 2)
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

/** Feed URLs are only rendered when they are https. */
export const https = u => typeof u === 'string' && u.startsWith('https://') ? u : null;
