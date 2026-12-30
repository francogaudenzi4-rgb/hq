// Pure rules for the morning and night reports and the Good and bad days page. Tested with node.
import { addDays, avg, compare, daysBetween, eventDays, keyOf, lastDays, toDate, weekday } from './logic.js';
import { monthBack } from './people-logic.js';
import { isExam, schoolItems, semester } from './school-logic.js';

/** 'pm', 'am/2027-01-05' or 'pm/2027-01-05/edit'. Bad or future days fall back to today. */
export function parseArg(arg = '', today) {
  const [p, d, e] = arg.split('/'), real = /^\d{4}-\d{2}-\d{2}$/.test(d || '') && keyOf(toDate(d)) === d && d <= today;
  return { part: p === 'pm' ? 'pm' : 'am', day: real ? d : today, edit: real && e === 'edit' };
}

const SLEPT = ['Terrible', 'Badly', 'Okay', 'Well', 'Great'], LEVEL = ['Very low', 'Low', 'Okay', 'High', 'Very high'], MOOD = ['Rough', 'Low', 'Okay', 'Good', 'Great'], AMOUNT = ['None', 'A little', 'Some', 'A lot', 'Way too much'];
const Q = (part, theme, id, type, label, short, x) => ({ part, theme, id, type, label, short, ...x });
const scale = (part, theme, id, label, short, words, x) => Q(part, theme, id, 'scale', label, short, { words, ...x }), text = (part, theme, id, label, short, place) => Q(part, theme, id, 'text', label, short, { place });
/** Every question, in the order asked. Add a row here to ask more. `worse` means a higher number is worse. */
export const QUESTIONS = [
  Q('am', 'rest', 'hours', 'hours', 'Hours slept (optional)', 'Hours slept'),
  scale('am', 'rest', 'feel', 'How well did you sleep?', 'Sleep quality', SLEPT),
  Q('am', 'rest', 'phoneBed', 'choice', 'Phone in bed last night?', 'Phone in bed', { options: [['none', 'None'], ['some', 'Some'], ['a lot', 'A lot']] }),
  text('am', 'rest', 'dream', 'Any dream you remember?', 'Dream', 'Skip if nothing comes back'),
  scale('am', 'body', 'energy', 'How much energy does your body have?', 'Morning energy', ['Drained', 'Tired', 'Steady', 'Fresh', 'Charged']),
  scale('am', 'body', 'body', 'How does your body feel?', 'Morning body', MOOD),
  scale('am', 'mind', 'mood', 'How happy do you feel this morning?', 'Morning mood', MOOD),
  scale('am', 'mind', 'nerves', 'How worried are you about today?', 'Worry', ['Calm', 'A little', 'Some', 'Worried', 'Very worried'], { worse: true }),
  scale('am', 'mind', 'confidence', 'How confident do you feel?', 'Confidence', LEVEL),
  scale('am', 'mind', 'motivation', 'How ready are you to get things done?', 'Motivation', ['Not at all', 'A little', 'Somewhat', 'Ready', 'Fired up']),
  Q('am', 'today', 'plan', 'plan', 'What do you want to do today?', 'Plan'),
  Q('am', 'today', 'top3', 'top3', 'Top 3 for today', 'Top 3'),
  text('am', 'today', 'great', 'What would make today great?', 'Would make today great', 'One thing'),
  text('am', 'ahead', 'excited', 'What are you excited for?', 'Excited for', 'Big or small, today or later'),
  Q('am', 'ahead', 'reach', 'person', 'Someone to talk to today', 'Wanted to talk to'),
  Q('pm', 'check', 'planDone', 'look', 'Did your plan happen?', 'Plan happened'),
  text('pm', 'check', 'note', 'How was what you were excited for?', 'How it went', 'How was it?'),
  Q('pm', 'check', 'top3Done', 'top3done', 'Mark what happened', 'Top 3 done'),
  Q('pm', 'check', 'reached', 'reached', 'Did you talk to them?', 'Talked to them'),
  scale('pm', 'feel', 'energy', 'How much energy is left?', 'Night energy', ['Drained', 'Tired', 'Steady', 'Fresh', 'Charged']),
  scale('pm', 'feel', 'mood', 'How happy do you feel tonight?', 'Night mood', MOOD),
  scale('pm', 'feel', 'stress', 'How stressed did today feel?', 'Stress', ['Calm', 'A little', 'Some', 'Stressed', 'Overloaded'], { worse: true }),
  scale('pm', 'feel', 'fun', 'How much fun was today?', 'Fun', LEVEL),
  scale('pm', 'feel', 'proud', 'How proud are you of today?', 'Proud', LEVEL),
  scale('pm', 'focus', 'focus', 'How well could you focus?', 'Focus', LEVEL),
  Q('pm', 'focus', 'studyHours', 'number', 'Hours studied', 'Study hours', { min: 0, max: 12, step: .5 }),
  scale('pm', 'focus', 'scroll', 'How much mindless scrolling?', 'Scrolling', AMOUNT, { worse: true }),
  scale('pm', 'health', 'body', 'How does your body feel tonight?', 'Night body', MOOD),
  scale('pm', 'health', 'eating', 'How well did you eat?', 'Eating', ['Badly', 'Not great', 'Okay', 'Well', 'Great']),
  Q('pm', 'health', 'caffeine', 'choice', 'Caffeine drinks today', 'Caffeine drinks', { options: [0, 1, 2, 3, 4, 5, 6].map(n => [n, n === 6 ? '6 or more' : String(n)]), worse: true }),
  Q('pm', 'health', 'outside', 'choice', 'Time outside', 'Time outside', { options: [['none', 'None'], ['a little', 'A little'], ['a lot', 'A lot']] }),
  scale('pm', 'social', 'outgoing', 'How outgoing did you feel?', 'Outgoing', ['Kept to myself', 'A bit quiet', 'In between', 'Outgoing', 'Very outgoing']),
  scale('pm', 'social', 'social', 'How good was your time with people?', 'Time with people', MOOD),
  Q('pm', 'social', 'with', 'people', 'Who did you spend time with?', 'Spent time with'),
  Q('pm', 'social', 'newPeople', 'met', 'Did you meet or talk to someone new?', 'Someone new'),
  text('pm', 'words', 'best', 'The best part, in a line', 'Best part', 'Optional'),
  text('pm', 'words', 'hard', 'The hardest part', 'Hardest part', 'Optional'),
  text('pm', 'words', 'learned', 'Something you learned', 'Learned', 'Optional'),
  text('pm', 'words', 'thanks', 'Something you are thankful for', 'Thankful for', 'Optional'),
  text('pm', 'better', 'better', 'What would make tomorrow better?', 'What would make tomorrow better', 'You will see this in the morning'),
  Q('pm', 'better', 'deep', 'deep', 'One deeper question', 'Deeper question'),
];
export const TITLES = {
  am: { brief: 'Good morning', follow: 'From yesterday', rest: 'Your night', body: 'Your body', mind: 'Your head', people: 'How are things with your people?', today: 'Today', ahead: 'Looking forward', journal: 'Anything you want to write?' },
  pm: { rating: 'How good was today?', exam: 'About your exam', follow: 'Things from today', check: 'Think back to this morning', feel: 'How today felt', focus: 'Focus and screens', health: 'Your body today', social: 'People', habits: 'How did these go today?', more: 'Anything else you did?', good: 'What was the best moment?', bad: 'Anything that went wrong?', words: 'Today in words', better: 'Looking ahead', journal: 'Anything you want to remember?' },
};
/** One per day in turn. More than 31 of them, so none repeats within a month. */
export const DEEP = ['What did you avoid today, and why?', 'When did you feel most like yourself?', 'What are you putting off that would take ten minutes?', 'Who made your day easier?', 'What would you do again tomorrow?', 'What took more energy than it should have?', 'What are you getting better at?', 'What did you want that you did not say?', 'When did time go by fastest?', 'What would you tell a friend who had your day?', 'What surprised you?', 'Who have you been meaning to thank?', 'What felt like a waste of time?', 'What did you do just for you?', 'What is taking up space in your head?', 'When were you patient today?', 'What would you like to be known for?', 'What small thing made you happy?', 'What did you change your mind about?', 'What are you looking forward to this month?', 'Where did you show courage?', 'What habit is helping you most right now?', 'What do you want more of?', 'What do you want less of?', 'Who do you want to see soon?', 'What did you finish that you are glad about?', 'What would make this week feel like a win?', 'What are you curious about lately?', 'When did you feel calm today?', 'What did you do well that nobody saw?', 'What is one thing you would like to try?', 'What did today teach you about yourself?', 'What are you carrying that can wait?', 'Who did you show up for?', 'What would the you of a year ago think of today?', 'What felt easy that used to be hard?'];
const spot = (day, n) => ((daysBetween('2027-01-01', day) % n) + n) % n;
export const deepFor = day => DEEP[spot(day, DEEP.length)];

/** Which screens to show. Ones with nothing to ask about are left out. */
export const stepsFor = (part, s = {}) => (part === 'am'
  ? ['brief', s.follow && 'follow', 'rest', 'body', 'mind', s.people && 'people', 'today', 'ahead', 'journal']
  : ['rating', s.exam && 'exam', s.follow && 'follow', (s.plan || s.excited || s.top3 || s.reach) && 'check', 'feel', 'focus', 'health', 'social', s.end && 'habits', s.open && 'more', 'good', 'bad', 'words', 'better', 'journal']).filter(Boolean);

export const filled = v => typeof v === 'string' ? !!v.trim() : Array.isArray(v) ? v.some(filled) : v != null && (typeof v !== 'object' || filled(v.a));
const OWN = { rating: ['rating'], exam: ['exams'], journal: ['journal'] };
/** Whether any question on this screen has an answer in the checkin doc. */
export const stepAnswered = (part, step, doc) => (OWN[step] || QUESTIONS.filter(q => q.part === part && q.theme === step).map(q => q.id)).some(id => filled(doc?.[id]));
/** Index to open at; steps.length is the finished report. `saved` is the step last on screen. */
export function resumeStep(steps, doc, saved, part = doc?.part || 'am') {
  if (doc?.doneAt || saved === 'report') return steps.length;
  const at = steps.indexOf(saved); if (at >= 0) return at;
  return steps.reduce((last, id, i) => stepAnswered(part, id, doc) ? i : last, -1) + 1;
}
/** This morning's top 3 and the person to reach, with tonight's answers. */
export const lookBack = (am, pm) => ({ items: (am?.top3 || []).map((t, i) => ({ i, text: t, done: !!pm?.top3Done?.[i] })).filter(x => filled(x.text)), reach: am?.reach || null, reached: pm?.reached || null });

export const usual = (values, min = 3) => { const v = values.filter(x => x != null); return v.length >= min ? avg(v) : null; };
const median = v => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
/** His usual spending day: the middle one, once there are a week of them. */
export const usualSpend = values => { const v = values.filter(x => x != null); return v.length >= 7 ? median(v) : null; };

const fmt = n => (Math.round(n * 10) / 10).toLocaleString('en-US'), cash = n => '$' + Math.round(n).toLocaleString('en-US');
/** What fell short (most important first, at most 4) and what went well. A missing number is never a miss. `facts.soFar` while the day is still going. */
export function nudges(facts, usualDay = {}, goals = {}) {
  const f = facts, so = !!f.soFar, far = so ? ' so far' : '', misses = [], wins = [];
  const miss = (key, t, next) => misses.push({ key, text: t, next }), win = t => wins.push(t), has = v => v != null;
  const sleep = goals.sleepHours || 7, move = goals.exerciseMin || 30;
  if (has(f.hours)) f.hours < sleep ? miss('sleep', `You slept ${fmt(f.hours)} hours, ${fmt(sleep)} or more is the mark.`, 'Try getting to bed a little earlier.') : win(`You slept ${fmt(f.hours)} hours.`);
  if (has(f.steps) && goals.stepGoal) f.steps < goals.stepGoal ? miss('steps', `You ${so ? 'have' : 'got'} ${fmt(f.steps)} steps${far}, your goal is ${fmt(goals.stepGoal)}.`, 'A 15 minute walk adds about 1,500.') : win(`${fmt(f.steps)} steps, goal met.`);
  if (has(f.spent) && has(usualDay.spent)) {
    if (f.spent >= usualDay.spent * 2 && f.spent - usualDay.spent >= 20) miss('spent', `You ${so ? 'have spent' : 'spent'} ${cash(f.spent)}${so ? ' so far' : f.when ? ` ${f.when}` : ''}, your usual day is ${cash(usualDay.spent)}.`, 'Give the next extra buy a day to think.');
    else if (!so && f.spent <= usualDay.spent) win(`Spent ${cash(f.spent)}, at or under your usual day.`);
  }
  if (has(f.oz) && goals.waterGoal) f.oz < goals.waterGoal ? miss('water', `You ${so ? 'have had' : 'drank'} ${fmt(f.oz)} oz of water${far}, your goal is ${fmt(goals.waterGoal)}.`, 'Fill a bottle and keep it in reach.') : win(`Water goal met with ${fmt(f.oz)} oz.`);
  const open = f.missed || [], names = open.slice(0, 2).join(', ') + (open.length > 2 ? ` and ${open.length - 2} more` : '');
  if (open.length) miss('habits', `${so ? 'Still open' : 'Missed'}: ${names}.`, `${so ? 'Do' : 'Next time start with'} ${open[0]}${so ? ' first' : ''}.`);
  if (f.done) win(open.length ? `${f.done} ${f.done === 1 ? 'habit' : 'habits'} done.` : `Every habit done, all ${f.done}.`);
  if (has(f.exercise)) f.exercise < move ? miss('exercise', `You ${so ? 'have' : 'got'} ${fmt(f.exercise)} minutes of exercise${far}, the goal is ${move}.`, 'A short walk still counts.') : win(`${fmt(f.exercise)} minutes of exercise.`);
  if (has(f.calories) && goals.calorieGoal) {
    const r = f.calories / goals.calorieGoal;
    if (r > 1.3) miss('calories', `You ate ${fmt(f.calories)} calories${far}, far over your ${fmt(goals.calorieGoal)}.`, 'Make the next meal a lighter one.');
    else if (!so && r < .6) miss('calories', `You ate ${fmt(f.calories)} calories, far under your ${fmt(goals.calorieGoal)}.`, 'Add one real meal tomorrow.');
    else if (!so && r >= .9 && r <= 1.1) win('Calories right around your goal.');
  }
  if (has(f.protein) && goals.proteinGoal) f.protein < goals.proteinGoal * (so ? 1 : .8) ? miss('protein', `You ${so ? 'have had' : 'had'} ${fmt(f.protein)} g of protein${far}, your goal is ${fmt(goals.proteinGoal)}.`, 'Add eggs, yogurt or chicken to the next meal.') : win(`${fmt(f.protein)} g of protein.`);
  if (f.sugar > 90) miss('sugar', `Sugar was high at ${fmt(f.sugar)} g${far}.`, 'Swap one sweet drink for water.');
  if (f.sodium > 3500) miss('sodium', `Sodium was high at ${fmt(f.sodium)} mg${far}.`, 'Go easier on salty food next.');
  return { misses: misses.slice(0, 4), wins };
}

/** What went with his better days: only with 5 rated days both with and without it, and a gap worth mentioning. */
export function betterDays(rows, min = 5) {
  const F = [['Slept 7 hours or more', r => r.hours != null ? r.hours >= 7 : null], ['Got your step goal', r => r.steps != null ? r.steps >= r.stepGoal : null], ['Exercised 30 minutes or more', r => r.exercise != null ? r.exercise >= 30 : null], ['Met your water goal', r => r.oz != null ? r.oz >= r.waterGoal : null], ['Spent a lot of time outside', r => r.outside ? r.outside === 'a lot' : null], ['Kept the phone out of bed', r => r.phoneBed ? r.phoneBed === 'none' : null], ['Scrolled very little', r => r.scroll != null ? r.scroll <= 4 : null], ['Spent time with someone', r => r.with ? r.with.length > 0 : null], ['Studied an hour or more', r => r.studyHours != null ? r.studyHours >= 1 : null]];
  return F.map(([t, has]) => { const c = compare(rows.filter(r => r.rating != null && has(r) != null), has, r => r.rating, min); return c && { text: t, withIt: c.withIt, without: c.without }; }).filter(c => c && c.withIt - c.without >= 4).sort((a, b) => (b.withIt - b.without) - (a.withIt - a.without)).slice(0, 4);
}

// Dates and money chores are not things to rate, even when timed.
const REMINDER = /\b(pay ?day|paycheck|due|bills?|rent|payments?|autopay|birthday|bday)\b/i;
const buys = t => t.amount > 0 && !['Transfer', 'Pay', 'Friends'].includes(t.category);
/** Everything from `day` worth a 1 to 10, most meaningful first. `value` is null until rated. */
export function rateable({ books = [], movies = [], events = [], workouts = [], txns = [], funlogs = [], funs = [], checkins = [] } = {}, day, now = new Date()) {
  const item = (kind, id, title, ask, value, thoughts) => ({ key: `${kind}:${id}`, kind, id, title, ask, value: value ?? null, thoughts: thoughts || '' }), out = [];
  for (const b of books) if (b.doneDay === day) out.push(item('book', b.id, b.title, 'You finished it. How good was it?', b.rating, b.thoughts));
  for (const m of movies) if (m.seenDay === day) out.push(item('movie', m.id, m.title, 'How good was the movie?', m.stars ? m.stars * 2 : null, m.thoughts));
  const told = checkins.find(c => c.part === 'pm' && c.day === day)?.events || [], times = new Map(); for (const e of events) times.set(e.title, (times.get(e.title) || 0) + 1);
  // Notable: timed, already over, ends that day and is in the calendar only once, so not a class or a weekly thing. Exams have their own question.
  for (const e of events.filter(e => e.title && times.get(e.title) === 1 && !isExam(e.title) && !REMINDER.test(e.title) && !e.allDay && new Date(e.end) <= now && eventDays(e).at(-1) === day).slice(0, 2)) out.push(item('event', e.title, e.title, 'How was it?', told.find(x => x.title === e.title)?.rating));
  for (const w of workouts) if (w.day === day) out.push(item('workout', w.id, `${w.type || 'Workout'}${w.minutes ? `, ${Math.round(w.minutes)} min` : ''}`, 'How did it feel?', w.feel));
  const past = txns.filter(t => buys(t) && t.day < day && daysBetween(t.day, day) <= 30).map(t => t.amount);
  if (past.length >= 7) { const big = txns.filter(t => t.day === day && buys(t) && t.amount >= Math.max(50, 3 * median(past))).sort((a, b) => b.amount - a.amount)[0]; if (big) out.push(item('txn', big.id, `${cash(big.amount)} ${big.note || big.category || 'purchase'}`, 'Was it worth it?', big.worth)); }
  for (const l of funlogs) if (l.day === day) out.push(item('fun', l.id, funs.find(x => x.id === l.fun)?.title || 'Something fun', 'How fun was it?', l.rating));
  return out;
}
/** Tonight's questions about what happened: the unrated ones, at most 5. */
export const followups = (data, day, now) => rateable(data, day, now).filter(x => x.value == null).slice(0, 5);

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
export const examReply = e => e.feel == null ? `${e.title} is behind you. Good job showing up.` : e.feel >= 6.5 ? `Great work on ${e.title}. Enjoy that feeling.` : e.feel >= 4.5 ? `${e.title} is done. That took real effort.` : `${e.title} was a hard one. It is one test, not the whole story. Be kind to yourself tonight.`;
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

export const textsOf = x => [x.am?.journal, x.pm?.journal, x.am?.plan, x.am?.excited, x.am?.note, x.pm?.better, x.pm?.look, x.pm?.note, x.pm?.newPeopleNote, x.am?.dream, x.am?.great, ...(x.am?.top3 || []), x.pm?.best, x.pm?.hard, x.pm?.learned, x.pm?.thanks, x.pm?.deep?.a, ...(x.pm?.exams || []).map(e => e.note), ...x.moments.map(m => m.text)].filter(filled);
/** Days with something to read, newest first. filter: all, good or bad. */
export function feedDays(checkins, moments, today, { q = '', filter = 'all' } = {}) {
  const by = new Map(), at = d => by.get(d) || by.set(d, { day: d, am: null, pm: null, moments: [] }).get(d), words = q.trim().toLowerCase();
  for (const c of checkins) if (c.day <= today && c.part) at(c.day)[c.part] = c;
  for (const m of [...moments].sort((a, b) => a.at < b.at ? -1 : 1)) if (m.day <= today && (filter === 'all' || !!m.good === (filter === 'good'))) at(m.day).moments.push(m);
  return [...by.values()].filter(x => (filter === 'all' || x.moments.length) && (!words || (filter === 'all' ? textsOf(x) : x.moments.map(m => m.text)).some(t => t.toLowerCase().includes(words)))).sort((a, b) => a.day < b.day ? 1 : -1);
}
export const yearBack = day => `${day.slice(0, 4) - 1}${day.endsWith('02-29') ? '-02-28' : day.slice(4)}`;
