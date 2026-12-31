import { movieList, properTitle, laundryFromPurchases } from '../life.js';
import { html, Ratio, useState, Icon, Card, Page, Spark } from '../ui.js';
import { useStore, list, get, feed } from '../store.js';
import { dayKey, addDays, lastDays, daysBetween, dueDay } from '../logic.js';
import { closeness, overall } from '../people-logic.js';
import { progress, dayFacts } from '../data.js';
import { eventsOn } from './today.js';
import { connections } from './settings.js';

/** [page, icon, title, color, number, what it means, spark values]. Most useful first. Today, Health and Money are always in the bar below, so they are not repeated here. */
function sparkLabel(to, v) {
  if (to.startsWith('people')) return v.toFixed(1) + '/10';
  if (to === 'calendar') return v + (v === 1 ? ' event' : ' events');
  return to === 'todo' || to === 'habits' ? v + ' done' : v + '/100';
}
function tiles(day) {
  const due = (feed('canvas')?.data?.events || []).filter(e => { const d = dueDay(e); return d >= day && d < addDays(day, 7); }).length, days = lastDays(day, 14);
  const score = (id, d) => closeness(list('relation'), id, d).now, closeNow = d => overall(list('person').map(p => closeness(list('relation'), p.id, d))).now, close = closeNow(day), ten = v => v == null ? '--' : `${v.toFixed(1)}/10`;
  const todos = list('todo'), next = feed('nfl')?.data?.next, book = list('book').find(b => !b.doneDay), seen = movieList(list('movie')).filter(m => m.seen).length;
  const ratings = days.map(d => get(`checkin:pm:${d}`)?.rating ?? null), last = [...ratings].reverse().find(v => v != null), scores = days.map(d => dayFacts(d).score);
  const wash = [...list('laundry').map(l => l.day), ...laundryFromPurchases()].sort().pop(), since = wash ? daysBetween(wash, day) : null;
  return [
    ...list('person').filter(p => p.special).map(p => ['people/' + p.id, 'heart', p.name, 'pink', ten(score(p.id, day)), 'relationship', days.map(d => score(p.id, d))]),
    ['todo', 'check-circle', 'To-do', 'blue', todos.filter(t => !t.done).length, 'left', days.map(d => todos.filter(t => t.doneDay === d).length)],
    ['calendar', 'calendar-blank', 'Calendar', 'blue', feed('calendar')?.data ? eventsOn(day).length : '--', 'today', feed('calendar')?.data ? lastDays(addDays(day, 13), 14).map(d => eventsOn(d).length) : null],
    ['school', 'graduation-cap', 'School', 'blue', feed('canvas')?.data ? due : '--', 'due this week'],
    ['journal', 'notebook', 'Day ratings', 'violet', last == null ? '--' : `${last}/100`, 'last day', ratings],
    ['me', 'user', 'About you', 'pink', list('checkin').filter(c => c.part === 'pm').length, 'nights written'],
    ['people', 'users', 'People', 'pink', ten(close), 'average', days.map(closeNow)],
    ['stats', 'chart-line', 'Stats', 'cyan', scores[13] == null ? '--' : `${scores[13]}/100`, 'today', scores],
    ['habits', 'list-checks', 'Habits', 'gold', `${progress(day).done.length}/${progress(day).due.length}`, 'done today', days.map(d => progress(d).done.length)],
    ['fun', 'guitar', 'Fun', 'orange', book ? book.page || 0 : seen, book ? 'page' : 'movies seen'],
    ['laundry', 'washing-machine', 'Laundry', 'cyan', since ?? '--', since === 1 ? 'day ago' : 'days ago'],
    ['morals', 'heart', 'Morals', 'pink', list('moral').length, 'values'],
    ['wishlist', 'gift', 'Wish list', 'pink', list('wish').filter(w => !w.done).length, 'to buy'],
    ['chargers', 'football', 'Chargers', 'gold', next ? `${next.home ? 'vs' : 'at'} ${next.oppAbbr}` : feed('nfl')?.data?.team?.record || '--', next ? 'next game' : 'record'],
    ['music', 'music-notes', 'Music', 'violet', feed('spotify')?.data?.top?.short?.tracks?.length || '--', 'top songs'],
    ['files', 'note-pencil', 'Notes', 'blue', list('note').length + (feed('google')?.data?.drive?.length || 0), 'notes, files'],
    ['ai', 'sparkle', 'Claude', 'orange', feed('claude')?.data?.week ? `${Math.round(feed('claude').data.week.pct)}%` : '--', 'weekly limit'],
  ];
}
/** [kind, icon, label, searched text, link] */
const SEARCH = [
  ['todo', 'list-checks', 'To-do', t => t.title, () => 'todo'],
  ['habit', 'check-circle', 'Habit', h => h.name, h => 'habits/' + h.id],
  ['person', 'user', 'Person', p => [p.name, p.group, p.notes].join(' '), p => 'people/' + p.id],
  ['moment', 'notebook', 'Good or bad thing', m => m.text, () => 'journal'],
  ['movie', 'film-slate', 'Movie', m => properTitle(m.title), () => 'fun'],
  ['note', 'note-pencil', 'Note', n => `${n.title} ${n.text || ''}`, () => 'files'],
  ['book', 'book-open', 'Book', b => `${b.title} ${b.author || ''}`, () => 'fun'],
  ['fun', 'confetti', 'Fun idea', f => f.title, () => 'fun'],
];
const find = q => SEARCH.flatMap(([kind, icon, label, text, to]) => list(kind).filter(x => (text(x) || '').toLowerCase().includes(q)).map(x => ({ id: x.id, icon, label, title: x.title || x.name || x.text, href: '#/' + to(x) })));

export default function More() {
  useStore(); const [q, setQ] = useState(''); const term = q.trim().toLowerCase(), hits = term ? find(term) : [], cs = connections();
  return html`<${Page} title="More">
    <input class="wide" type="search" aria-label="Search" placeholder="Search habits, to-dos, people, books" value=${q} onInput=${e => setQ(e.target.value)}/>
    ${term ? html`<${Card} cls="wide">${hits.slice(0, 40).map(h => html`<a class="row" key=${h.id} href=${h.href}><${Icon} n=${h.icon} fill/><div><b>${h.title}</b><small>${h.label}</small></div></a>`)}${!hits.length && html`<p class="quiet">Nothing matches "${q.trim()}".</p>`}${hits.length > 40 && html`<p class="quiet">Type more to narrow ${hits.length} results.</p>`}</${Card}>`
      : tiles(dayKey()).map(([to, icon, title, c, value, what, spark]) => html`<${Card} key=${to} half cls="third" c=${c} title=${title} icon=${icon} to=${to}><div class="big"><${Ratio} v=${value}/></div><p class="quiet">${what}</p>${spark && html`<${Spark} dates=${lastDays(to === 'calendar' ? addDays(dayKey(), 13) : dayKey(), 14)} format=${v => sparkLabel(to, v)} values=${spark} height=${26}/>`}</${Card}>`)}
    ${!term && html`<nav class="wide more-serious" aria-label="Settings">${[['settings', 'gear', 'Settings', html`<${Ratio} v=${`${cs.filter(c => c.ok).length}/${cs.length} connected`}/>`], ['settings/byhand', 'pencil-simple', 'Add by hand', '']].map(([to, icon, title, sub]) => html`<a class="row" key=${to} href=${'#/' + to}><${Icon} n=${icon}/><div><b>${title}</b>${sub && html`<small>${sub}</small>`}</div><${Icon} n="caret-right" size=${13}/></a>`)}</nav>`}
  </${Page}>`;
}
