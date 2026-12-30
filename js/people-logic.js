// Pure rules for people, anniversaries, habit guesses and feed addresses. Tested with node.
import { keyOf, toDate, daysBetween, addDays, avg } from './logic.js';

/** Month is 0 based and may run past 11; a day the month lacks becomes its last day. */
const clamped = (y, m, d) => keyOf(new Date(y, m, Math.min(d, new Date(y, m + 1, 0).getDate()), 12));
export const monthsAfter = (key, n) => { const d = toDate(key); return clamped(d.getFullYear(), d.getMonth() + n, d.getDate()); };
const monthGap = (a, b) => { const x = toDate(a), y = toDate(b); return (y.getFullYear() - x.getFullYear()) * 12 + y.getMonth() - x.getMonth(); };

/** Next anniversary on or after today, every `step` months (1 or 12). `count` is how many it marks. */
export function nextAnniversary(since, today, step = 1) {
  let n = Math.max(1, Math.floor(monthGap(since, today) / step));
  while (monthsAfter(since, n * step) < today) n++;
  const day = monthsAfter(since, n * step);
  return { day, left: daysBetween(today, day), count: n };
}
export function together(since, today) {
  let m = Math.max(0, monthGap(since, today));
  if (m && monthsAfter(since, m) > today) m--;
  return { days: Math.max(0, daysBetween(since, today)), years: Math.floor(m / 12), months: m % 12 };
}
export const monthBack = day => monthsAfter(day, -1);

export const initials = (name = '') => name.trim().split(/\s+/).slice(0, 2).map(w => [...w][0] || '').join('').toUpperCase() || '?';

const GUESSES = [
  [/retainer/, 'tooth', 'night'], [/brush|floss|teeth|mouth/, 'tooth', 'any'],
  [/skin ?care|face|sunscreen|lotion/, 'sparkle', 'morning'], [/watch|charge/, 'watch', 'night'], [/sleep|bedtime|in bed/, 'moon', 'night'],
  [/weigh|scale/, 'scales', 'morning'], [/make (the |my )?bed|^bed/, 'bed', 'morning'], [/vitamin|pill|med(s|icine)|creatine/, 'pill', 'morning'],
  [/bible|pray|church|devotion/, 'cross', 'any'], [/read|book|page/, 'book-open', 'any'], [/run|jog|exercise|workout/, 'person-simple-run', 'any'],
  [/lift|gym|weights/, 'barbell', 'any'], [/walk|steps/, 'person-simple-walk', 'any'], [/shower/, 'shower', 'any'],
  [/clean|tidy|room/, 'broom', 'any'], [/laundry|wash/, 'washing-machine', 'any'], [/eat|food|cook|meal|protein/, 'bowl-food', 'any'],
  [/water|drink|hydrat/, 'drop', 'any'], [/photo|selfie|picture/, 'camera', 'any'], [/call|phone/, 'phone', 'any'],
  [/text|message|friend/, 'chat-circle', 'any'], [/stud|homework|class|school/, 'graduation-cap', 'any'], [/guitar|music|practice/, 'guitar', 'any'],
  [/journal|write|note|plan/, 'notebook', 'evening'], [/money|budget|spend/, 'piggy-bank', 'any'], [/clean mind|eyes/, 'shield-check', 'any'],
];
export function guessHabit(name = '') {
  const n = name.toLowerCase(), hit = GUESSES.find(([re]) => re.test(n));
  let icon = hit?.[1] || 'star', slot = hit?.[2] || 'any';
  if (/\b(night|pm|before bed)\b/.test(n)) slot = 'night';
  else if (/\bevening\b/.test(n)) slot = 'evening';
  else if (/\b(morning|am)\b/.test(n)) slot = 'morning';
  return { icon, slot };
}

const HOSTS = {
  calendar_url: [h => h === 'calendar.google.com', 'calendar.google.com'],
  canvas_url: [h => h.endsWith('.instructure.com'), 'a school address ending in .instructure.com'],
};
/** Returns {value} or {error}. The value is secret: never log it. */
export function cleanConnection(key, raw) {
  let v = raw.trim();
  if (key === 'sleeper_username') { v = v.replace(/^@/, ''); return /^\w{1,40}$/.test(v) ? { value: v } : { error: 'Use letters, numbers and underscores only.' }; }
  if (key === 'letterboxd_username') { v = v.replace(/^(https?:\/\/)?(www\.)?letterboxd\.com\//i, '').replace(/^@/, '').split(/[/?#]/)[0]; return /^\w{2,15}$/.test(v) ? { value: v.toLowerCase() } : { error: 'Use the username from your profile link.' }; }
  const [ok, want] = HOSTS[key];
  try { const u = new URL(v.replace(/^webcal:/i, 'https:')); if (u.protocol === 'https:' && !u.username && !u.password && ok(u.hostname)) return { value: u.href }; } catch { /* not an address */ }
  return { error: `Paste the https address from ${want}.` };
}
/** App links may use custom schemes, but never ones that run code. */
export function safeLink(raw) {
  try { return !['javascript:', 'data:', 'vbscript:'].includes(new URL(raw).protocol); } catch { return false; }
}

// ---- relationship analytics, from daily `relation` scores of 1 to 10 ----
const meanOf = a => { const v = a.filter(x => x != null); return v.length ? avg(v) : null; };
const within = (day, today, n, back = 0) => { const a = daysBetween(day, today); return a >= back && a < back + n; };
/** `now` is the newest score on or before today and `was` the newest one `back` days ago. History belongs in the graph, never in `now`. */
export function closeness(scores, person, today, back = 14) {
  const mine = scores.filter(s => s.person === person && s.score >= 1).sort((a, b) => a.day < b.day ? -1 : 1);
  const at = day => mine.findLast(s => s.day <= day)?.score ?? null;
  const now = at(today), was = at(addDays(today, -back));
  return { now, was, trend: now == null || was == null ? null : now - was };
}
/** Everyone counts once. The trend only uses people scored in both periods. */
export function overall(list) {
  return { now: meanOf(list.map(c => c.now)), was: meanOf(list.map(c => c.was)), trend: meanOf(list.map(c => c.trend)) };
}
/** Days with them, from the night check-in's `with` list: `days` in the last `n`, `last` the newest ever. */
export function timeTogether(checkins, person, today, n = 30) {
  const days = [...new Set(checkins.filter(c => c.part === 'pm' && c.with?.includes(person) && c.day <= today).map(c => c.day))].sort();
  return { days: days.filter(d => within(d, today, n)).length, last: days.at(-1) ?? null };
}
export function mentions(moments, name, today, n = 30) {
  const first = String(name).trim().split(/\s+/)[0];
  if (!first) return { good: 0, bad: 0 };
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu');
  const hit = moments.filter(m => within(m.day, today, n) && re.test(m.text || ''));
  return { good: hit.filter(m => m.good).length, bad: hit.filter(m => !m.good).length };
}
export const IDEAS = [
  'Invite them to one thing this week.',
  'Play a board game with them.',
  'Cook or order a meal together.',
  'Send a photo that made you think of them.',
  'Ask what they are looking forward to.',
  'Go for a walk together.',
  'Call them while you are on the way somewhere.',
  'Watch a game or a movie together.',
  'Bring up a memory you both share.',
  'Tell them one thing you appreciate about them.',
];
/** Who to put some time into, with ideas to read. Nothing here is ticked off. */
export function workOn({ people, scores, moments, today, limit = 3 }) {
  const out = [], turn = Math.round(toDate(today).getTime() / 864e5);
  people.forEach((p, i) => {
    const why = [], add = (priority, text) => why.push({ priority, text });
    for (const [date, label] of [[p.birthday, 'Birthday'], [p.since, 'Anniversary']]) {
      if (!date || date > today) continue;
      const { left } = nextAnniversary(date, today, 12);
      if (left <= 14) add(100 - left, left ? `${label} in ${left} ${left === 1 ? 'day' : 'days'}` : `${label} is today`);
    }
    const c = closeness(scores, p.id, today);
    if (c.trend != null && c.trend <= -1) add(60 - c.trend * 5, `Relationship score went from ${c.was.toFixed(1)} to ${c.now.toFixed(1)}`);
    if (c.now != null && c.now < 7) add(40 + (7 - c.now) * 5, `Relationship score is ${c.now.toFixed(1)} of 10`);
    const m = mentions(moments, p.name, today);
    if (m.bad > m.good) add(45, 'More bad than good journal entries name them, last 30 days');
    if (why.length) out.push({ person: p, ...why.sort((a, b) => b.priority - a.priority)[0], ideas: [0, 1].map(k => IDEAS[(turn + i * 3 + k) % IDEAS.length]) });
  });
  return out.sort((a, b) => b.priority - a.priority || a.person.name.localeCompare(b.person.name)).slice(0, limit);
}
/** Days in a row up to today; an empty today does not break it. */
export function dayStreak(days, today) {
  const s = new Set(days); let d = s.has(today) ? today : addDays(today, -1), n = 0;
  while (s.has(d)) { n++; d = addDays(d, -1); }
  return n;
}
