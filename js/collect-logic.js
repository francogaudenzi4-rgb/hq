// Pure rules for the few rotating questions that fill other parts of the app. Tested with node.
import { addDays, daysBetween, pauseHabit } from './logic.js';
import { guessHabit, monthsAfter, nextAnniversary } from './people-logic.js';
import { byTerm } from './school-logic.js';
import { usualGap } from './laundry-logic.js';

// ---- when to ask ----
/** Due questions with how late they are, in days, and how often they were asked before. Entries from `day` on are ignored, so a day keeps its questions. */
export function dueList(questions, history, day, ctx) {
  const past = history.filter(h => h.asked && h.day < day).sort((a, b) => a.day < b.day ? 1 : -1), first = past.at(-1)?.day ?? day, rank = new Map();
  return questions.flatMap(q => {
    // New questions with the same rhythm start on different days, all within two weeks.
    const turn = rank.get(q.every) || 0; rank.set(q.every, turn + 1);
    const mine = past.filter(h => h.asked.includes(q.id)), answered = mine.findIndex(h => !h.skipped?.includes(q.id)), skips = answered < 0 ? mine.length : answered;
    const next = mine.length ? addDays(mine[0].day, q.every * Math.min(4, 2 ** Math.floor(skips / 2))) : addDays(first, turn % Math.min(q.every, 14)), late = daysBetween(next, day);
    return late >= 0 && (!q.when || q.when(ctx)) ? [{ q, late, times: mine.length }] : [];
  });
}
/** history: [{day, asked:[ids], skipped:[ids]}]. Two skips in a row double the gap, up to 4 times it; an answer resets it.
    After a missed day everything with one rhythm is late together, so only that rhythm's daily share is asked and the rest waits a day. */
export function dueToday(questions, history, day, ctx = {}) {
  const due = dueList(questions, history, day, ctx), used = new Map(), keep = new Set();
  for (const x of [...due].sort((a, b) => b.late - a.late)) { const e = x.q.every, share = Math.ceil(questions.filter(q => q.every === e).length / e), n = used.get(e) || 0; if (e < 2 || n < share || x.late >= e) { keep.add(x); used.set(e, n + 1); } }
  return due.filter(x => keep.has(x)).map(x => x.q);
}

// ---- what to ask ----
const open = c => c.todos.filter(t => !t.done), reading = c => c.books.filter(b => !b.doneDay);
const partner = c => c.people.filter(p => p.special), partnerFirst = c => [...c.people].sort((a, b) => !!b.special - !!a.special || a.name.localeCompare(b.name));
export const isCooking = title => /\b(cook|cooking|bake|baking)\b/i.test(title || ''), isGuitar = title => /\bguitar\b/i.test(title || '');
const cooking = c => c.funs.find(f => isCooking(f.title)), guitar = c => c.funs.find(f => isGuitar(f.title)), named = f => ({ ...f, name: f.title });
const untouched = c => reading(c).filter(b => { const last = c.readlogs.filter(l => l.book === b.id).map(l => l.day).sort().at(-1) || b.startDay; return !last || daysBetween(last, c.day) >= 3; });
/** People not marked as seen for two weeks, longest ago first. */
const slipping = c => c.habits.filter(h => !h.archived && h.total >= 14 && h.kept / h.total < .5).sort((a, b) => a.kept / a.total - b.kept / b.total).slice(0, 4);
const washDue = c => { const last = c.washDays.at(-1); return !last || daysBetween(last, c.day) >= (usualGap(c.washDays) ?? 7); };
// Check the latest term once a week.
const gradesOld = c => c.schoolOn && (!c.gradesDay || daysBetween(c.gradesDay, c.day) >= 7);

const Q = (id, section, every, type, text, target, x = {}) => ({ id, section, every, type, text, target, ...x, when: x.when || (x.pool && (c => x.pool(c).length > 0)) });
/**
 * Every question. `every` = days between asks. `pool` = what it can be about, taken in turn; {name} in the text is that thing.
 * `have` = how much that part of the app holds, so empty parts go first. `am` = may also be asked in the morning. `lead` goes before a to-do.
 */
export const ideaCatalog = [
  Q('todo', 'todo', 2, 'text', 'Anything for your to-do list?', 'todo', { am: true, place: 'Return the package', have: c => open(c).length }),
  Q('stale', 'todo', 7, 'choice', 'Still need to do “{name}”?', 'stale', { am: true, pool: c => open(c).filter(t => t.created && daysBetween(t.created.slice(0, 10), c.day) >= 14).map(named), options: () => [['keep', 'Keep it'], ['done', 'Did it'], ['drop', 'Drop it']], have: c => open(c).length }),
  Q('wish', 'shopping', 3, 'text', 'Anything for your wish list?', 'wish', { am: true, place: 'Something you want to buy', have: c => (c.wishes || []).length }),
  Q('laundry', 'laundry', 4, 'choice', 'Have you done laundry?', 'laundry', { when: washDue, options: c => [['today', 'Today'], c.day !== c.startDay && ['yesterday', 'Yesterday'], ['no', 'Not yet']].filter(Boolean), have: c => c.washDays.length }),
  Q('recipe', 'cooking', 3, 'text', 'Something to bake or cook?', 'recipe', { am: true, place: 'Banana bread', have: c => cooking(c)?.items?.length || 0 }),
  Q('movie', 'movies', 3, 'text', 'Any movies to add to your list?', 'movie', { am: true, place: 'Title', have: c => c.movies.filter(m => !m.seen).length }),
  Q('page', 'books', 3, 'number', 'What page of {name}?', 'page', { place: 'Page', pool: c => untouched(c).map(named), have: c => c.readlogs.length }),
  Q('pages', 'books', 7, 'number', 'How many pages in {name}?', 'pages', { place: 'Pages', pool: c => reading(c).filter(b => !b.pages).map(named), have: () => 0 }),
  Q('book', 'books', 5, 'text', 'What will you read next?', 'book', { am: true, place: 'Title', when: c => !reading(c).length, have: () => 0 }),
  Q('song', 'guitar', 4, 'text', 'A song to learn on guitar?', 'item', { am: true, place: 'Song', pool: c => [guitar(c)].filter(Boolean).map(named), have: c => guitar(c)?.items?.length || 0 }),
  Q('fun', 'fun', 3, 'text', 'Anything to add to your Fun list?', 'fun', { am: true, icon: 'star', place: 'Go bowling', have: c => c.funs.length }),
  Q('project', 'fun', 14, 'text', 'What is next for “{name}”?', 'item', { place: 'Next part', pool: c => c.funs.filter(f => f.list && !isCooking(f.title) && !isGuitar(f.title)).map(named), have: c => c.funs.length }),
  Q('place', 'places', 5, 'text', 'A place you want to go?', 'fun', { am: true, icon: 'map-pin', place: 'Restaurant, trail, city', have: c => c.funs.filter(f => f.icon === 'map-pin').length }),
  Q('gift', 'partner', 7, 'text', 'A gift idea for {name}?', 'idea', { am: true, place: 'Gift', pool: partner, have: c => partner(c)[0].ideas?.length || 0 }),
  Q('date', 'partner', 6, 'text', 'A date idea with {name}?', 'idea', { am: true, place: 'Mini golf', pool: partner, have: c => partner(c)[0].ideas?.length || 0 }),
  Q('note', 'people', 6, 'text', 'Something {name} likes?', 'note', { place: 'Food, hobby, music', pool: partnerFirst, have: c => c.people.filter(p => p.notes).length }),
  Q('birthday', 'people', 1, 'date', 'When is {name}’s birthday?', 'birthday', { pool: c => partnerFirst(c).filter(p => !p.birthday && !c.askedBirthdays?.has(p.id)), have: c => c.people.filter(p => p.birthday).length }),
  Q('present', 'people', 7, 'text', 'A birthday gift for {name}?', 'note', { lead: 'Gift idea:', place: 'Gift', pool: c => c.people.filter(p => !p.special && p.birthday && p.birthday <= c.day && nextAnniversary(p.birthday, c.day, 12).left <= 21), have: () => 0 }),
  Q('person', 'people', 30, 'text', 'Who else matters to you?', 'person', { place: 'Name', have: c => c.people.length }),
  Q('grade', 'school', 7, 'number', 'Are these grades accurate?', 'grade', { place: '%', pool: c => gradesOld(c) ? byTerm(c.courses)[0]?.list || [] : [], have: c => c.courses.filter(x => x.percent != null).length }),
  Q('professor', 'school', 10, 'text', 'Something to ask a professor?', 'todo', { lead: 'Ask professor:', am: true, place: 'Question', when: c => c.schoolOn, have: c => c.courses.length }),
  Q('habit', 'habits', 7, 'text', 'Want to add a habit?', 'habit', { am: true, place: 'Stretch', have: c => c.habits.length }),
  Q('drop', 'habits', 30, 'choice', 'Pause one of these habits?', 'drop', { when: c => slipping(c).length > 0, options: c => [...slipping(c).map(h => [h.id, h.name]), ['keep', 'Keep all']], have: c => c.habits.length }),
  Q('sub', 'money', 21, 'yesno', 'Still using {name}?', 'sub', { pool: c => c.subs, have: () => 1 }),
  Q('plan', 'plans', 14, 'text', 'Something to plan this month?', 'todo', { lead: 'Plan', place: 'Trip, concert, dinner', have: c => open(c).filter(t => /^plan /i.test(t.title)).length }),
  Q('appointment', 'health', 30, 'text', 'Any appointment to book?', 'todo', { lead: 'Book', am: true, place: 'Dentist, haircut', have: () => 0 }),
  Q('repair', 'home', 10, 'text', 'Anything that needs fixing?', 'todo', { am: true, lead: 'Fix', place: 'Loose cabinet hinge', have: () => 0 }),
  Q('promise', 'commitments', 5, 'text', 'A promise to follow up on?', 'todo', { place: 'Send the photos', have: () => 0 }),
  Q('skill', 'fun', 9, 'text', 'A skill you want to try?', 'fun', { am: true, icon: 'star', place: 'Pottery', have: c => c.funs.length }),
  Q('outing', 'places', 8, 'text', 'An outdoor spot to explore?', 'fun', { am: true, icon: 'mountains', place: 'Trail or park', have: c => c.funs.length }),
  Q('together', 'people', 6, 'text', 'An activity with {name}?', 'note', { am: true, lead: 'Try together:', place: 'An afternoon hike', pool: partnerFirst, have: c => c.people.filter(p => p.notes).length }),
  Q('restock', 'shopping', 7, 'text', 'Anything running low at home?', 'todo', { am: true, lead: 'Restock', place: 'Dish soap', have: () => 0 }),
  Q('practice', 'guitar', 6, 'text', 'A guitar technique to practice?', 'item', { am: true, place: 'Fingerpicking', pool: c => [guitar(c)].filter(Boolean).map(named), have: c => guitar(c)?.items?.length || 0 }),
  Q('topic', 'school', 6, 'text', 'A topic to review?', 'todo', { lead: 'Review', place: 'Class topic', when: c => c.schoolOn && c.studied, have: c => c.courses.length }),
  Q('memory', 'you', 7, 'text', 'What should future you remember?', 'capsule', { place: 'A moment from today', have: c => c.capsules.length }),
  Q('capsule', 'you', 14, 'text', 'A note to you in a month?', 'capsule', { am: true, place: 'Dear me', have: c => c.capsules.length }),
];
export const COLLECT = ideaCatalog.filter(q=>!["page","pages","project","person","professor","drop","sub","plan","appointment","repair","promise","skill","outing"].includes(q.id));
export const askText = (q, about) => q.text.replace('{name}', about?.name || '');
export const optionsOf = (q, ctx) => q.type === 'yesno' ? [['yes', 'Yes'], ['no', 'No']] : q.options?.(ctx) || null;

/** Today's questions, each with what it is `about`. More room in shorter reports, one per section, nothing the other report already asked today. */
export function pickCollect(ctx, history, day, part, sections = 10) {
  const other = new Set(history.filter(h => h.day === day && h.part !== part).flatMap(h => h.asked || []).map(id => COLLECT.find(q => q.id === id)?.section)), c = { ...ctx, day }, used = new Set(), out = [];
  const best = dueList(COLLECT, history, day, c).filter(x => (part === 'pm' || x.q.am) && !other.has(x.q.section)).map(x => ({ ...x, score: (x.q.id==='birthday'?5:x.q.id==='grade'?3:0) + x.late / x.q.every + 1 / (1 + x.q.have(c)) })).sort((a, b) => b.score - a.score);
  for (const { q, times } of best) {
    if (out.length >= Math.max(1, Math.min(4, 13 - sections))) break; if (used.has(q.section)) continue;
    const pool = q.pool?.(c), about = pool && pool[q.id==='birthday'?0:times % pool.length]; used.add(q.section); out.push({ ...q, about: about ? { id: about.id, name: about.name } : null });
  }
  return out;
}

// ---- where an answer goes ----
const norm = s => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase(), among = (names, t) => names.some(n => norm(n) === norm(t));
const led = (lead, t) => !lead || norm(t).startsWith(norm(lead) + ' ') ? t : `${lead} ${t}`;
const DUP = { dup: true, ops: [] }, NONE = { ops: [] }, GONE = { bad: 'That is not there anymore' };
const todo = (title, c) => among(open(c).map(t => t.title), title) ? DUP : { ops: [{ op: 'add', kind: 'todo', data: { title } }], said: 'Added to your to-dos' };
const push = (doc, kind, field, item, said) => !doc ? GONE : among((doc[field] || []).map(x => x.t), item.t) ? DUP : { ops: [{ op: 'push', kind, id: doc.id, field, item }], said };
const change = (doc, kind, data, said) => doc ? { ops: [{ op: 'patch', kind, id: doc.id, data }], said } : GONE;
const whole = (v, min, max) => { const n = Number(v); return Number.isInteger(n) && n >= min && n <= max ? n : null; };
const SAVE = {
  todo: (v, c, q) => todo(led(q.lead, v), c),
  wish: (v, c) => among((c.wishes || []).filter(w => !w.done).map(w => w.title), v) ? DUP : { ops: [{ op: 'add', kind: 'wish', data: { title: v } }], said: 'Added to your wish list' },
  stale: (v, c, q, a) => { const t = c.todos.find(x => x.id === a.id); return v === 'keep' ? NONE : !t ? GONE : v === 'done' ? change(t, 'todo', { done: true, doneDay: c.day }, 'Done') : { ops: [{ op: 'remove', id: t.id }], said: 'To-do removed' }; },
  laundry: (v, c) => { if (v === 'no') return NONE; const day = v === 'today' ? c.day : addDays(c.day, -1); return c.washDays.includes(day) ? DUP : { ops: [{ op: 'put', kind: 'laundry', id: `laundry:${day}`, data: { day } }], said: 'Wash added' }; },
  recipe: (v, c) => cooking(c) ? push(cooking(c), 'fun', 'items', { t: v }, 'Added to your recipes') : { ops: [{ op: 'add', kind: 'fun', data: { title: 'Cooking and baking', icon: 'bowl-food', order: c.funs.length, items: [{ t: v }] } }], said: 'Added to your recipes' },
  item: (v, c, q, a) => push(c.funs.find(f => f.id === a.id), 'fun', 'items', { t: v }, `Added to ${a.name}`),
  movie: (v, c) => c.movies.some(m => c.sameFilm ? c.sameFilm({ title: v }, m) : norm(m.title) === norm(v)) ? DUP : { ops: [{ op: 'add', kind: 'movie', data: { title: v } }], said: 'Added to your movies' },
  book: (v, c) => among(c.books.map(b => b.title), v) ? DUP : { ops: [{ op: 'add', kind: 'book', data: { title: v, author: '', pages: 0, page: 0, doneDay: null, startDay: c.day } }], said: 'Added to your books' },
  page: (v, c, q, a) => {
    const b = c.books.find(x => x.id === a.id), at = b?.page || 0, n = whole(v, 0, b?.pages || 99999); if (!b) return GONE;
    if (n == null) return { bad: b.pages ? `Use a page from 0 to ${b.pages}` : 'Use a page number' }; if (n === at) return NONE;
    return { ops: [...(n > at ? [{ op: 'add', kind: 'readlog', data: { day: c.day, book: b.id, from: at, to: n } }] : []), { op: 'patch', kind: 'book', id: b.id, data: { page: n, ...(b.pages && n >= b.pages ? { doneDay: c.day } : {}) } }], said: n > at ? `${n - at} ${n - at === 1 ? 'page' : 'pages'} read` : 'Page saved' };
  },
  pages: (v, c, q, a) => { const n = whole(v, 1, 9999); return n == null ? { bad: 'Use a number of pages' } : change(c.books.find(b => b.id === a.id), 'book', { pages: n }, 'Pages saved'); },
  fun: (v, c, q) => among(c.funs.map(f => f.title), v) ? DUP : { ops: [{ op: 'add', kind: 'fun', data: { title: v, icon: q.icon, order: c.funs.length } }], said: 'Added to your fun ideas' },
  idea: (v, c, q, a) => push(c.people.find(p => p.id === a.id), 'person', 'ideas', { t: v, done: false }, `Added for ${a.name}`),
  note: (v, c, q, a) => { const p = c.people.find(x => x.id === a.id), line = led(q.lead, v); return !p ? GONE : among((p.notes || '').split('\n'), line) ? DUP : { ops: [{ op: 'line', kind: 'person', id: p.id, field: 'notes', line }], said: `Added to ${a.name}` }; },
  birthday: (v, c, q, a) => /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= '1900' && v <= c.day ? change(c.people.find(p => p.id === a.id), 'person', { birthday: v }, 'Birthday saved') : { bad: 'Use a full date in the past' },
  person: (v, c) => among(c.people.map(p => p.name), v) ? DUP : { ops: [{ op: 'add', kind: 'person', data: { name: v, birthday: '', notes: '', since: '', special: false } }], said: 'Added to your people' },
  grade: (v, c, q, a) => { const n = Number(v), out = !(n >= 0 && n <= 150) ? { bad: 'Percent goes from 0 to 150' } : change(c.courses.find(x => x.id === a.id), 'course', { percent: n }, 'Grade saved'); return out.bad ? out : { ...out, ops: [...out.ops, { op: 'patch', kind: 'settings', id: 'settings', data: { gradesDay: c.day } }] }; },
  habit: (v, c) => among(c.habits.map(h => h.name), v) ? DUP : { ops: [{ op: 'add', kind: 'habit', data: { name: v, ...guessHabit(v), link: '', times: [], days: [], start: c.day, order: Math.max(-1, ...c.habits.map(h => h.order ?? 0)) + 1 } }], said: 'Habit added' },
  drop: (v, c) => v === 'keep' ? NONE : change(c.habits.find(h => h.id === v), 'habit', pauseHabit({}, c.day), 'Habit paused'),
  sub: (v, c, q, a) => v === 'yes' ? NONE : todo(`Cancel ${a.name}`, c),
  capsule: (v, c) => ({ ops: [{ op: 'add', kind: 'capsule', data: { title: 'Sealed note', text: v, day: c.day, opens: monthsAfter(c.day, 1) } }], said: 'Sealed for a month' }),
};
/** What to write for an answer: {ops, said}, {dup} when it is already there, or {bad: why}. Empty ops = an answer with nothing to store. */
export function planSave(q, value, ctx) { const v = String(value ?? '').trim(); return v ? SAVE[q.target](v, ctx, q, q.about) : { bad: 'Nothing typed' }; }
