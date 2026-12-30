// Pure rules for the morning and night reports and the Days page. Tested with node.
import { addDays, avg, daysBetween, keyOf, lastDays, toDate, weekday } from './logic.js';
import { monthBack } from './people-logic.js';
import { schoolItems, semester } from './school-logic.js';

/** 'pm', 'am/2027-01-05' or 'pm/2027-01-05/edit'. Bad or future days fall back to today. */
export function parseArg(arg = '', today) {
  const [p, d, e] = arg.split('/'), real = /^\d{4}-\d{2}-\d{2}$/.test(d || '') && keyOf(toDate(d)) === d && d <= today;
  return { part: p === 'pm' ? 'pm' : 'am', day: real ? d : today, edit: real && e === 'edit' };
}

/** Which questions to ask. Things already logged, or with nothing to ask about, are left out. */
export const stepsFor = (part, s = {}) => part === 'am'
  ? ['brief', 'energy', 'mood', 'drive', !s.weight && 'weight', s.people && 'people', 'plan', 'excited', 'journal'].filter(Boolean)
  : ['rating', s.exam && 'exam', (s.plan || s.excited) && 'look', 'stress', 'outgoing', 'met', s.end && 'habits', s.open && 'more', !s.food && 'food', 'good', 'bad', 'better', 'journal'].filter(Boolean);

const FIELD = { energy: 'energy', mood: 'mood', drive: 'motivation', plan: 'plan', excited: 'excited', rating: 'rating', exam: 'exams', stress: 'stress', outgoing: 'outgoing', met: 'newPeople', look: 'planDone', better: 'better', journal: 'journal' };
export const filled = v => typeof v === 'string' ? !!v.trim() : v != null;
/** Index to open at; steps.length is the finished report. `saved` is the step last on screen. */
export function resumeStep(steps, doc, saved) {
  if (doc?.doneAt || saved === 'report') return steps.length;
  const at = steps.indexOf(saved); if (at >= 0) return at;
  return steps.reduce((last, id, i) => FIELD[id] && filled(doc?.[FIELD[id]]) ? i : last, -1) + 1;
}

/** Everyone on one screen, the special person first. */
export const peopleFor = people => [...people].sort((a, b) => !!b.special - !!a.special || String(a.name).localeCompare(String(b.name)));
/** person id -> their newest score up to `day`, to prefill the check-up. */
export const lastScores = (relations, day) => new Map(relations.filter(r => r.day <= day && r.score != null).sort((a, b) => a.day < b.day ? -1 : 1).map(r => [r.person, r]));

/** Exams from today or yesterday that he has not been asked about. A skipped one comes back once. */
export function examsFor(day, canvas, calendar, checkins = []) {
  const told = new Set(checkins.filter(c => c.part === 'pm' && c.day < day && daysBetween(c.day, day) <= 7).flatMap(c => c.exams || []).filter(e => e.feel != null || filled(e.note)).map(e => e.title));
  return schoolItems(canvas, calendar, addDays(day, -1)).filter(x => x.exam && x.day <= day && !told.has(x.name)).map(x => ({ title: x.name, day: x.day }));
}
/** A warm line about an exam for the night recap. */
export const examReply = e => e.feel == null ? `${e.title} is behind you. Good job showing up.` : e.feel >= 3.5 ? `Great work on ${e.title}. Enjoy that feeling.` : e.feel >= 2.5 ? `${e.title} is done. That took real effort.` : `${e.title} was a hard one. It is one test, not the whole story. Be kind to yourself tonight.`;
/** Once a week (Fridays) while school is on: from the calendar's semester, else canvas work due within two weeks. */
export function gradesDue(day, calendar, canvas) {
  if (weekday(day) !== 5) return false;
  const s = semester(calendar, day); if (s && s.start <= day && day <= s.end) return true;
  return (canvas || []).some(c => { const d = new Date(c.due); return !!c.due && !Number.isNaN(+d) && Math.abs(daysBetween(day, keyOf(d))) <= 14; });
}
/** The cookie lineup, on Mondays only. */
export const crumblFor = (day, data) => weekday(day) === 1 && data?.cookies?.length ? data : null;
/** What he wrote a week, a month and a year before `day`. */
export function memories(checkins, moments, day) {
  const all = feedDays(checkins, moments, day);
  return [['A week ago', addDays(day, -7)], ['A month ago', monthBack(day)], ['A year ago', yearBack(day)]].map(([label, d]) => { const x = all.find(y => y.day === d); return { label, day: d, texts: x ? textsOf(x) : [] }; }).filter(m => m.texts.length);
}

/** Days before the start day are practice: they count only until the start day arrives. */
export const counts = (day, start, today) => !start || today < start || day >= start;
/** Map of day -> rating, oldest first, for the days that count. */
export const ratingsOf = (checkins, start, today) => new Map(checkins.filter(c => c.part === 'pm' && c.rating != null && c.day <= today && counts(c.day, start, today)).map(c => [c.day, c.rating]).sort((a, b) => a[0] < b[0] ? -1 : 1));

const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
/** Place of this day among the rated days of its month, or null until there are three. */
export function rankIn(ratings, day) {
  const mine = ratings.get(day), all = [...ratings].filter(([d]) => d.startsWith(day.slice(0, 7))).map(x => x[1]);
  if (mine == null || all.length < 3) return null;
  return { rank: all.filter(r => r > mine).length + 1, of: all.length, tied: all.filter(r => r === mine).length > 1, last: !all.some(r => r < mine) };
}
export function rankText(r, when = 'this month') {
  if (!r) return null; if (r.last && r.rank === 1) return `Level with every day ${when}`;
  if (r.last) return `The toughest day ${when} so far`;
  if (r.rank > 3 && r.rank > r.of / 2) return `${nth(r.rank)} of ${r.of} rated days ${when}`;
  return `${r.tied ? 'Tied for ' : ''}${r.rank === 1 ? 'best' : nth(r.rank) + ' best'} day ${when}`.replace(/^./, c => c.toUpperCase());
}
/** Longest run of rated days in a row at or above `min`. A day without a rating ends the run. */
export function goodRun(ratings, min = 60) {
  let best = { n: 0 }, n = 0, prev = null, from = null;
  for (const [d, r] of ratings) { if (r >= min) { if (n && addDays(prev, 1) === d) n++; else { n = 1; from = d; } if (n > best.n) best = { n, from, to: d }; } else n = 0; prev = d; }
  return best;
}
/** Average of the last n values at each point, skipping blanks. */
export const rolling = (values, n = 7) => values.map((_, i) => { const v = values.slice(Math.max(0, i - n + 1), i + 1).filter(x => x != null); return v.length ? avg(v) : null; });
/** Sunday first: average or null. */
export const weekdayAverages = ratings => { const w = Array.from({ length: 7 }, () => []); for (const [d, r] of ratings) w[weekday(d)].push(r); return w.map(v => v.length ? { avg: avg(v), n: v.length } : null); };
/** Needs a week of ratings and two of that weekday, so one lucky day is not a pattern. */
export function bestWeekday(ratings) {
  if (ratings.size < 7) return null;
  return weekdayAverages(ratings).map((w, i) => w && { ...w, i }).filter(w => w?.n > 1).sort((a, b) => b.avg - a.avg)[0] || null;
}
/** Ten counts: 1 to 10, 11 to 20, up to 91 to 100. */
export const histogram = values => values.reduce((a, r) => { a[Math.max(0, Math.min(9, Math.ceil(r / 10) - 1))]++; return a; }, Array(10).fill(0));

/** Twelve months of day keys; `lead` is how many blank squares come before the 1st (Sunday first). */
export const yearGrid = year => Array.from({ length: 12 }, (_, m) => {
  const first = `${year}-${String(m + 1).padStart(2, '0')}-01`, end = keyOf(new Date(year, m + 1, 0, 12));
  return { m, lead: weekday(first), days: lastDays(end, Number(end.slice(8))) };
});

export const textsOf = x => [x.am?.journal, x.pm?.journal, x.am?.plan, x.am?.excited, x.am?.note, x.pm?.better, x.pm?.look, x.pm?.note, x.pm?.newPeopleNote, ...(x.pm?.exams || []).map(e => e.note), ...x.moments.map(m => m.text)].filter(filled);
/** Days with something to read, newest first. filter: all, good or bad. */
export function feedDays(checkins, moments, today, { q = '', filter = 'all' } = {}) {
  const by = new Map(), at = d => by.get(d) || by.set(d, { day: d, am: null, pm: null, moments: [] }).get(d), words = q.trim().toLowerCase();
  for (const c of checkins) if (c.day <= today && c.part) at(c.day)[c.part] = c;
  for (const m of [...moments].sort((a, b) => a.at < b.at ? -1 : 1)) if (m.day <= today && (filter === 'all' || !!m.good === (filter === 'good'))) at(m.day).moments.push(m);
  return [...by.values()].filter(x => (filter === 'all' || x.moments.length) && (!words || (filter === 'all' ? textsOf(x) : x.moments.map(m => m.text)).some(t => t.toLowerCase().includes(words)))).sort((a, b) => a.day < b.day ? 1 : -1);
}
export const yearBack = day => `${day.slice(0, 4) - 1}${day.endsWith('02-29') ? '-02-28' : day.slice(4)}`;
