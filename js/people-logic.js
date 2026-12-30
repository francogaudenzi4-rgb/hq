// Pure rules for people, anniversaries, habit guesses and feed addresses. Tested with node.
import { keyOf, toDate, daysBetween, addDays, weekday, avg, compare } from './logic.js';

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

export function lastContacts(contacts) {
  const last = new Map();
  for (const c of contacts) if (!last.has(c.person) || c.day > last.get(c.person).day) last.set(c.person, c);
  return last;
}
/** ago is null when nothing was ever logged. Overdue means strictly more days than everyDays. */
export function reachOut(person, lastDay, today) {
  const ago = lastDay ? daysBetween(lastDay, today) : null;
  const over = ago == null || !person.everyDays ? null : ago - person.everyDays;
  return { ago, over, due: over > 0 };
}
/** Most overdue first, then people never logged, then whoever is closest to due. */
export function byOverdue(people, last, today) {
  const score = p => { const r = reachOut(p, last.get(p.id)?.day, today); return r.ago == null ? 0.5 : r.over ?? -1e6; };
  return [...people].sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name));
}
export const initials = (name = '') => name.trim().split(/\s+/).slice(0, 2).map(w => [...w][0] || '').join('').toUpperCase() || '?';

export const PROMPTS = [
  'Ask someone in line how their day is going.',
  'Say good morning to someone you pass.',
  'Learn the name of a person you see often.',
  'Thank a worker and use their name.',
  'Ask a classmate what they thought of the assignment.',
  'Give one honest compliment about something a person chose, like their shoes.',
  'Ask someone at the gym if they are done with a machine, then say thanks.',
  'Ask a coworker what they are doing this weekend.',
  'Hold a door and say hello.',
  'Ask someone what they are reading.',
  'Ask a neighbor how their week has been.',
  'Sit near someone new and say hi before class starts.',
  'Ask a cashier if it has been a busy day.',
  'Ask someone for a food recommendation nearby.',
  'Introduce yourself to one person in a group you already know.',
  'Ask a follow-up question before talking about yourself.',
  'Say goodbye by name to someone when you leave.',
  'Ask someone how they know the host or got into the club.',
  'Mention something you both see, like the weather or the long wait.',
  'Ask an older person at work what they did before this job.',
  'Invite someone to join what you are already doing.',
  'Ask someone with a dog what its name is.',
  'Ask a teammate for one tip on something they do well.',
  'Smile and make eye contact with three people.',
];
export const promptFor = day => PROMPTS[Math.round(toDate(day).getTime() / 864e5) % PROMPTS.length];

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

// ---- relationship analytics, from daily `relation` scores of 1 to 5 ----
const meanOf = a => { const v = a.filter(x => x != null); return v.length ? avg(v) : null; };
const within = (day, today, n, back = 0) => { const a = daysBetween(day, today); return a >= back && a < back + n; };
/** Average of the last n days, and of the n days before that. null when nothing was scored. */
export function closeness(scores, person, today, n = 14) {
  const mine = scores.filter(s => s.person === person && s.score >= 1);
  const at = back => meanOf(mine.filter(s => within(s.day, today, n, back)).map(s => s.score));
  const now = at(0), was = at(n);
  return { now, was, trend: now == null || was == null ? null : now - was };
}
/** Everyone counts once. The trend only uses people scored in both periods. */
export function overall(list) {
  return { now: meanOf(list.map(c => c.now)), was: meanOf(list.map(c => c.was)), trend: meanOf(list.map(c => c.trend)) };
}
export function mentions(moments, name, today, n = 30) {
  const first = String(name).trim().split(/\s+/)[0];
  if (!first) return { good: 0, bad: 0 };
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu');
  const hit = moments.filter(m => within(m.day, today, n) && re.test(m.text || ''));
  return { good: hit.filter(m => m.good).length, bad: hit.filter(m => !m.good).length };
}
/** The top things to work on. Today's contacts only mark a suggestion done, so it stays in the list. */
export function suggestions({ people, contacts, scores, moments, today, limit = 3 }) {
  const before = lastContacts(contacts.filter(c => c.day < today)), touched = new Set(contacts.filter(c => c.day === today).map(c => c.person));
  const out = [];
  for (const p of people) {
    const why = [], add = (priority, kind, text, step, how) => why.push({ priority, kind, why: text, step, how });
    const days = n => `${n} ${n === 1 ? 'day' : 'days'}`;
    for (const [date, step, max, label, base] of [[p.birthday, 12, 14, 'Birthday', 100], [p.since, 12, 14, 'Anniversary', 100], [p.since, 1, 3, 'Monthly anniversary', 70]]) {
      if (!date || date > today) continue;
      const a = nextAnniversary(date, today, step);
      if (a.left <= max) add(base - a.left * 3, 'date', a.left ? `${label} in ${days(a.left)}` : `${label} is today`, a.left ? 'Plan one small thing for it now.' : 'Call and say something kind.', 'call');
    }
    const c = closeness(scores, p.id, today);
    if (c.trend != null && c.trend <= -.5) add(50 - c.trend * 10, 'falling', `Closeness fell from ${c.was.toFixed(1)} to ${c.now.toFixed(1)}`, 'Call and ask about their week.', 'call');
    if (c.now != null && c.now < 3) add(50 + (3 - c.now) * 15, 'low', `Closeness is ${c.now.toFixed(1)} of 5`, 'Invite them to one thing this week.', 'saw');
    const m = mentions(moments, p.name, today);
    if (m.bad > m.good) add(45 + Math.min(m.bad - m.good, 5) * 3, 'moments', `${m.bad} bad and ${m.good} good moments mention them`, 'Talk it through face to face.', 'saw');
    const r = reachOut(p, before.get(p.id)?.day, today);
    if (r.due) add(35 + Math.min(r.over / p.everyDays, 2) * 15, 'overdue', `${days(r.ago)} since you talked, goal is ${days(p.everyDays)}`, 'Send one text today.', 'text');
    else if (r.ago == null) add(30, 'never', 'No contact logged yet', 'Send a hello and log it.', 'text');
    if (!why.length) continue;
    why.sort((a, b) => b.priority - a.priority);
    out.push({ person: p, ...why[0], priority: why[0].priority + (why.length - 1) * 5, done: touched.has(p.id) });
  }
  return out.sort((a, b) => b.priority - a.priority || a.person.name.localeCompare(b.person.name)).slice(0, limit);
}
/** Night ratings (Map day -> 1..100) on days in contact with someone versus not. `result` needs 5 of each. */
export function talkedRating(contacts, person, ratings) {
  const days = [...ratings.keys()], met = new Set(contacts.filter(c => c.person === person).map(c => c.day)), withN = days.filter(d => met.has(d)).length;
  return { result: compare(days, d => met.has(d), d => ratings.get(d)), withN, withoutN: days.length - withN };
}
const weekOf = d => addDays(d, -weekday(d));
/** Days in a row up to today; an empty today does not break it. */
export function dayStreak(days, today) {
  const s = new Set(days); let d = s.has(today) ? today : addDays(today, -1), n = 0;
  while (s.has(d)) { n++; d = addDays(d, -1); }
  return n;
}
/** Sunday-based weeks in a row, now and the best ever. An empty current week does not break it. */
export function weekStreak(days, today) {
  const s = new Set(days.map(weekOf)); let d = weekOf(today), now = 0, best = 0;
  if (!s.has(d)) d = addDays(d, -7);
  while (s.has(d)) { now++; d = addDays(d, -7); }
  for (const w of s) { if (s.has(addDays(w, -7))) continue; let n = 0; for (let x = w; s.has(x); x = addDays(x, 7)) n++; best = Math.max(best, n); }
  return { now, best };
}
