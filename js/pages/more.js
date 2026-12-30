import { movieList, properTitle } from '../life.js';
import { html, useState, Icon, Card, Page, Spark, money } from '../ui.js';
import { useStore, list, get, feed } from '../store.js';
import { dayKey, addDays, lastDays, dueDay } from '../logic.js';
import { closeness, overall } from '../people-logic.js';
import { byDay, lastN, progress, dayFacts, sleepHours, netWorth } from '../data.js';
import { eventsOn } from './today.js';
import { connections } from './settings.js';

/** [page, icon, title, color, number, what it means, spark values] */
function tiles(day) {
  const due = (feed('canvas')?.data?.events || []).filter(e => { const d = dueDay(e); return d >= day && d < addDays(day, 7); }).length;
  const closeNow = d => overall(list('person').map(p => closeness(list('relation'), p.id, d))).now, close = closeNow(day);
  const todos = list('todo'), toDo = todos.filter(t => !t.done).length;
  const next = feed('nfl')?.data?.next, books = list('book'), book = books.find(b => !b.doneDay), seen = movieList(list('movie')).filter(m => m.seen).length;
  const p = progress(day), days = lastDays(day, 14), sleep = lastN(sleepHours(), 14, day), slept = [...sleep].reverse().find(v => v != null);
  const balances = byDay('balance', b => { const a = list('account').find(x => x.id === b.account); return !a || a.hidden ? null : a.group === 'debt' ? -Math.abs(b.amount) : b.amount; });
  const ratings = days.map(d => get(`checkin:pm:${d}`)?.rating ?? null), lastRating = [...ratings].reverse().find(v => v != null);
  const scores = days.map(d => dayFacts(d).score), accounts = list('account').length;
  return [
    ...list('person').filter(p => p.special).map(p => { const r = closeness(list('relation'), p.id, day).now; return ['people/' + p.id, 'heart', p.name, 'pink', r == null ? '--' : r.toFixed(1), 'relationship score, out of 10', days.map(d => closeness(list('relation'), p.id, d).now)]; }),
    ['today', 'house', 'Today', 'gold', `${p.done.length}/${p.due.length}`, 'habits done', days.map(d => { const x = progress(d); return x.due.length ? x.pct : null; })],
    ['todo', 'check-circle', 'To-do', 'blue', toDo, 'left to do', days.map(d => todos.filter(t => t.doneDay === d).length)],
    ['health', 'heartbeat', 'Health', 'red', slept == null ? '--' : slept.toFixed(1), 'hours slept', sleep],
    ['money', 'wallet', 'Money', 'green', accounts ? money(netWorth()) : '--', 'net worth', lastN(balances, 14, day)],
    ['calendar', 'calendar-blank', 'Calendar', 'blue', feed('calendar')?.data ? eventsOn(day).length : '--', 'events today', feed('calendar')?.data ? lastDays(addDays(day, 13), 14).map(d => eventsOn(d).length) : null],
    ['school', 'graduation-cap', 'School', 'blue', feed('canvas')?.data ? due : '--', 'due this week'],
    ['chargers', 'football', 'Chargers', 'gold', next ? `${next.home ? 'vs' : 'at'} ${next.oppAbbr}` : feed('nfl')?.data?.team?.record || '--', next ? 'next game' : 'record'],
    ['people', 'users', 'People', 'pink', close == null ? '--' : close.toFixed(1), 'relationship score, out of 10', days.map(closeNow)],
    ['fun', 'guitar', 'Fun', 'orange', book ? book.page || 0 : seen, book ? 'page of your book' : 'movies seen'],
    ['journal', 'notebook', 'Day ratings', 'violet', lastRating ?? '--', 'your last day, out of 100', ratings],
    ['me', 'user', 'About you', 'pink', list('checkin').filter(c => c.part === 'pm').length, 'nights you wrote about'],
    ['stats', 'chart-line', 'Stats', 'cyan', scores[13] ?? '--', 'your day so far, out of 100', scores],
    ['habits', 'list-checks', 'Habits', 'gold', list('habit').filter(h => !h.archived).length, 'habits you keep, done per day', days.map(d => progress(d).done.length)],
    ['files', 'note-pencil', 'Notes and files', 'blue', list('note').length + (feed('google')?.data?.drive?.length || 0), 'notes and recent files'],
    ['music', 'music-notes', 'Music', 'violet', feed('spotify')?.data?.top?.short?.tracks?.length || '--', 'favorite songs lately'],
    ['ai', 'sparkle', 'Claude', 'orange', feed('claude')?.data?.week ? `${Math.round(feed('claude').data.week.pct)}%` : '--', 'of your weekly limit'],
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
      : tiles(dayKey()).map(([to, icon, title, c, value, what, spark]) => html`<${Card} key=${to} half cls="third" c=${c} title=${title} icon=${icon} to=${to}><div class="big">${value}</div><p class="quiet">${what}</p>${spark && html`<${Spark} values=${spark} height=${26}/>`}</${Card}>`)}
    ${!term && html`<nav class="wide more-serious" aria-label="Settings">${[['settings', 'gear', 'Settings', `${cs.filter(c => c.ok).length} of ${cs.length} connected`], ['settings/byhand', 'pencil-simple', 'By hand', 'Things only you can add']].map(([to, icon, title, sub]) => html`<a class="row" key=${to} href=${'#/' + to}><${Icon} n=${icon}/><div><b>${title}</b><small>${sub}</small></div><${Icon} n="caret-right" size=${13}/></a>`)}</nav>`}
  </${Page}>`;
}
