import { html, useState, Icon, Card, Page } from '../ui.js';
import { useStore, list, feed } from '../store.js';
import { dayKey, addDays } from '../logic.js';
import { lastContacts, reachOut } from '../people-logic.js';
import { eventsOn } from './today.js';

function tiles(day) {
  const due = (feed('canvas')?.data?.events || []).filter(e => { const d = dayKey(new Date(e.due)); return d >= day && d < addDays(day, 7); }).length;
  const last = lastContacts(list('contact')), reach = list('person').filter(p => reachOut(p, last.get(p.id)?.day, day).due).length;
  const next = feed('nfl')?.data?.next, goals = list('goal').filter(g => !g.doneDay).length, book = list('book').find(b => !b.doneDay);
  const events = eventsOn(day).length, habits = list('habit').filter(h => !h.archived).length, notes = list('moment').filter(m => m.day === day).length;
  return [
    ['calendar', 'calendar-blank', 'Calendar', events && `${events} today`],
    ['school', 'graduation-cap', 'School', due && `${due} due this week`],
    ['chargers', 'lightning', 'Chargers', next && `${next.home ? 'vs' : 'at'} ${next.oppAbbr}`],
    ['people', 'users', 'People', reach && `${reach} to reach out`],
    ['goals', 'target', 'Goals', goals && `${goals} open`],
    ['fun', 'confetti', 'Fun', book && `Page ${book.page || 0}`],
    ['journal', 'notebook', 'Journal', notes && `${notes} today`],
    ['stats', 'chart-line', 'Stats'],
    ['habits', 'list-checks', 'Habits', habits && `${habits} active`],
    ['settings', 'gear', 'Settings'],
  ];
}
/** [kind, icon, label, searched text, link] */
const SEARCH = [
  ['todo', 'list-checks', 'To-do', t => t.title, () => 'today'],
  ['person', 'user', 'Person', p => [p.name, p.group, p.notes].join(' '), p => 'people/' + p.id],
  ['goal', 'target', 'Goal', g => [g.title, ...(g.steps || []).map(s => s.t)].join(' '), () => 'goals'],
  ['moment', 'notebook', 'Journal', m => m.text, () => 'journal'],
  ['movie', 'film-slate', 'Movie', m => m.title, () => 'fun'],
  ['book', 'book-open', 'Book', b => `${b.title} ${b.author || ''}`, () => 'fun'],
  ['fun', 'confetti', 'Fun idea', f => f.title, () => 'fun'],
];
const find = q => SEARCH.flatMap(([kind, icon, label, text, to]) => list(kind).filter(x => (text(x) || '').toLowerCase().includes(q)).map(x => ({ id: x.id, icon, label, title: x.title || x.name || x.text, href: '#/' + to(x) })));

export default function More() {
  useStore(); const [q, setQ] = useState(''); const term = q.trim().toLowerCase(), hits = term ? find(term) : [];
  return html`<${Page} title="More">
    <input class="wide" type="search" aria-label="Search" placeholder="Search to-dos, people, books" value=${q} onInput=${e => setQ(e.target.value)}/>
    ${term ? html`<${Card} cls="wide">${hits.slice(0, 40).map(h => html`<a class="row" key=${h.id} href=${h.href}><${Icon} n=${h.icon} fill/><div><b>${h.title}</b><small>${h.label}</small></div></a>`)}${!hits.length && html`<p class="quiet">Nothing matches "${q.trim()}".</p>`}${hits.length > 40 && html`<p class="quiet">Type more to narrow ${hits.length} results.</p>`}</${Card}>`
      : html`<div class="tiles wide">${tiles(dayKey()).map(([to, icon, title, line]) => html`<a class="tile" href=${'#/' + to}><${Icon} n=${icon} fill size=${28}/>${title}${line ? html`<small>${line}</small>` : ''}</a>`)}</div>`}
  </${Page}>`;
}
