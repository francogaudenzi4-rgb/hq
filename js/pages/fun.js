import { html, useState, useRef, useEffect, Icon, Card, Sheet, Field, Page, Empty, Bars, Donut, Rings, Count, toast, buzz, burst, useEditing, num, shortDate } from '../ui.js';
import { useStore, list, get, add, patch, remove } from '../store.js';
import { dayKey, addDays, lastDays, weekday } from '../logic.js';
import { startInfo } from '../data.js';
import { readingPace, parseTitles } from '../finance.js';
import { dayStreak } from '../people-logic.js';
import { IconPick } from './goals.js';

const ICONS = ['star', 'palette', 'golf', 'guitar', 'film-slate', 'game-controller', 'basketball', 'tennis-ball', 'bicycle', 'mountains', 'book-open', 'music-notes', 'camera', 'users', 'car'];
const PARTS = ['#ff6fae', '#a48bff', '#32d3ff', '#b4f03c', '#ff9f43', '#7f8aa6'];
const hue = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
const del = (id, what, close) => { toast(`${what} deleted`, remove(id)); close(); };
const counted = () => { const { start, before } = startInfo(); return d => before || d.day >= start; };
const times = n => n === 1 ? 'Done once' : `Done ${n} times`;

function doIt(f, el) {
  const day = dayKey(), id = add('funlog', { day, fun: f.id, at: new Date().toISOString() }); buzz(); burst(el); toast(`${f.title}, done today`, () => remove(id));
}

/** Slot machine: names run past and slow down on the winner. Reduced motion jumps straight to it. */
function Picker({ pool, doneToday, onMovie }) {
  const [id, set] = useState(null), [spinning, setSpinning] = useState(false), timer = useRef(), box = useRef();
  useEffect(() => () => clearTimeout(timer.current), []);
  const p = pool.find(x => x.id === id);
  const roll = () => {
    buzz(); clearTimeout(timer.current);
    const from = pool.length > 1 ? pool.filter(x => x.id !== id) : pool, win = from[Math.floor(Math.random() * from.length)].id;
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) return set(win);
    let i = 0; const start = Math.floor(Math.random() * pool.length);
    const step = () => { if (++i >= 18) { set(win); setSpinning(false); buzz(); burst(box.current); return; } set(pool[(start + i) % pool.length].id); timer.current = setTimeout(step, 45 + i * i * .9); };
    setSpinning(true); step();
  };
  return html`<${Card} cls="wide fn-pick" c="violet"><div ref=${box} class=${'fn-reel' + (spinning ? ' spin' : '')} style=${p ? `--hue:${hue(p.title)}` : ''} role="status" aria-live=${spinning ? 'off' : 'polite'}>
      ${p ? html`<div class="fn-slot" key=${p.id}><${Icon} n=${p.icon} fill size=${36}/><b>${p.title}</b><small>${p.sub}</small></div>` : html`<div class="fn-slot"><${Icon} n="shuffle" size=${36}/><b>Bored?</b><small>${pool.length ? `${pool.length} things to pick from` : 'Add an idea below first'}</small></div>`}</div>
    <div class="fn-actions"><button class=${'btn' + (p ? ' soft' : '')} disabled=${!pool.length || spinning} onClick=${roll}><${Icon} n="shuffle" size=${20}/>${p ? 'Spin again' : 'Pick for me'}</button>
      ${p && !spinning && (p.movie ? html`<button class="btn" onClick=${() => onMovie(p.id)}>Watched it</button>` : html`<button class="btn" disabled=${doneToday.has(p.id)} onClick=${e => doIt(p, e.currentTarget)}>${doneToday.has(p.id) ? 'Done today' : 'Do it'}</button>`)}</div></${Card}>`;
}

function IdeaSheet({ f, onClose }) {
  const [title, setTitle] = useState(f.title), [icon, setIcon] = useState(f.icon || 'star');
  return html`<${Sheet} title="Edit idea" onClose=${onClose}><form class="form" onSubmit=${e => { e.preventDefault(); const t = title.trim(); if (!t) return; patch(f.id, { title: t, icon }); buzz(); onClose(); }}>
    <${Field} label="Idea"><input required value=${title} onInput=${e => setTitle(e.target.value)}/></${Field}><${IconPick} icons=${ICONS} value=${icon} onPick=${setIcon}/><button class="btn">Save</button></form>
    <button class="btn bad" onClick=${() => del(f.id, 'Idea', onClose)}>Delete</button></${Sheet}>`;
}
function DoSheet({ f, logs, onClose }) {
  const mine = logs.filter(l => l.fun === f.id).map(l => l.day).sort().reverse(), done = mine[0] === dayKey();
  return html`<${Sheet} title=${f.title} onClose=${onClose}><p class="quiet">${mine.length ? `${times(mine.length)}. Last on ${mine.slice(0, 3).map(shortDate).join(', ')}.` : 'Not done yet.'}</p>
    <button class="btn" disabled=${done} onClick=${e => { doIt(f, e.currentTarget); onClose(); }}>${done ? 'Done today' : 'Do it'}</button></${Sheet}>`;
}
function AddLine({ label, onAdd }) {
  const [t, set] = useState('');
  return html`<form class="fn-add" onSubmit=${e => { e.preventDefault(); if (!t.trim()) return; onAdd(t.trim()); set(''); }}><input aria-label=${label} placeholder=${label} value=${t} onInput=${e => set(e.target.value)}/><button class="icon-btn" aria-label=${label}><${Icon} n="plus"/></button></form>`;
}
function Things({ ideas, logs, editing, onOpen }) {
  const today = dayKey();
  return html`<${Card} title=${`Everything you can do, ${ideas.length}`} icon="confetti" c="violet" cls="wide">
    ${ideas.length ? html`<div class="fn-grid">${ideas.map(f => { const mine = logs.filter(l => l.fun === f.id), last = mine.map(l => l.day).sort().pop(), done = last === today;
      return html`<button class=${'fn-tile' + (done ? ' done' : '')} key=${f.id} style=${`--hue:${hue(f.title)}`} onClick=${() => { buzz(); onOpen(f); }}><${Icon} n=${editing ? 'pencil-simple' : done ? 'check-circle' : f.icon || 'star'} fill=${!editing} size=${22}/><b>${f.title}</b><small>${done ? 'Done today' : last ? `${mine.length}x, ${shortDate(last)}` : 'Not yet'}</small></button>`; })}</div>` : html`<p class="quiet">Write down things you like doing. They all show here.</p>`}
    <${AddLine} label="Add an idea" onAdd=${title => { buzz(); add('fun', { title, icon: 'star', order: list('fun').length }); }}/></${Card}>`;
}
function FunStats({ ideas, logs }) {
  const today = dayKey(), sunday = addDays(today, -weekday(today));
  const weeks = Array.from({ length: 8 }, (_, i) => { const from = addDays(sunday, (i - 7) * 7), to = addDays(from, 7); return { label: String(+from.slice(8)), full: `Week of ${shortDate(from)}`, value: logs.filter(l => l.day >= from && l.day < to).length, hi: i === 7, color: 'var(--violet)' }; });
  const top = ideas.map(f => ({ label: f.title, value: logs.filter(l => l.fun === f.id).length })).filter(x => x.value).sort((a, b) => b.value - a.value);
  const parts = top.slice(0, 5).map((x, i) => ({ ...x, color: PARTS[i] })), rest = top.slice(5).reduce((a, x) => a + x.value, 0);
  if (rest) parts.push({ label: 'Others', value: rest, color: PARTS[5] });
  return html`<${Card} title="Fun per week" icon="chart-bar" c="violet" half><${Bars} label="Things done per week" bars=${weeks} rest=${`${weeks[7].value} this week, ${weeks[6].value} last`} height=${108}/></${Card}>
    <${Card} title="Most done" icon="chart-donut" c="violet" half>${parts.length ? html`<${Donut} label="Most done" size=${108} center=${logs.length} sub="times" parts=${parts}/>` : html`<p class="quiet">Tap an idea, then Do it.</p>`}</${Card}>`;
}

const Cover = ({ b }) => html`<div class="fn-cover" style=${`--hue:${hue(b.title)}`} aria-hidden="true"><b>${b.title}</b><span>${b.author}</span></div>`;
function BookSheet({ b, onClose }) {
  const [f, set] = useState({ title: b?.title || '', author: b?.author || '', pages: b?.pages || '', page: b?.page || '' });
  const up = k => e => set({ ...f, [k]: e.target.value });
  const save = e => {
    e.preventDefault(); const title = f.title.trim(); if (!title) return;
    const pages = +f.pages || 0, page = pages ? Math.min(+f.page || 0, pages) : +f.page || 0, d = { title, author: f.author.trim(), pages, page, doneDay: pages && page >= pages ? b?.doneDay || dayKey() : null };
    b ? patch(b.id, d) : add('book', { ...d, startDay: dayKey() }); buzz(); onClose();
  };
  return html`<${Sheet} title=${b ? 'Edit book' : 'Add book'} onClose=${onClose}><form class="form" onSubmit=${save}>
    <${Field} label="Title"><input required value=${f.title} onInput=${up('title')}/></${Field}><${Field} label="Author"><input value=${f.author} onInput=${up('author')}/></${Field}>
    <div class="split"><${Field} label="Pages"><input type="number" inputmode="numeric" min="1" max="9999" value=${f.pages} onInput=${up('pages')}/></${Field}><${Field} label="On page"><input type="number" inputmode="numeric" min="0" max=${f.pages || 9999} value=${f.page} onInput=${up('page')}/></${Field}></div><button class="btn">Save book</button></form>
    ${b && html`<button class="btn bad" onClick=${() => del(b.id, 'Book', onClose)}>Delete</button>`}</${Sheet}>`;
}
function PageCount({ b }) {
  const [n, set] = useState('');
  return html`<form class="fn-add" onSubmit=${e => { e.preventDefault(); if (+n >= 1) { buzz(); patch(b.id, { pages: Math.round(+n) }); } }}><input type="number" inputmode="numeric" min="1" max="9999" aria-label="How many pages does it have?" placeholder="How many pages does it have?" value=${n} onInput=${e => set(e.target.value)}/><button class="chip" disabled=${!(+n >= 1)}>Save</button></form>`;
}
function PageStepper({ b }) {
  const at = b.page || 0, [draft, set] = useState(null), to = draft ?? String(at), max = b.pages || 99999;
  const bump = d => { buzz(); set(String(Math.max(0, Math.min(max, (+to || 0) + d)))); };
  const save = e => {
    e.preventDefault(); const n = Math.max(0, Math.min(max, Math.round(+to))); if (to === '' || n === at) return;
    const logId = n > at ? add('readlog', { day: dayKey(), book: b.id, from: at, to: n }) : null, done = !!b.pages && n >= b.pages;
    patch(b.id, { page: n, ...(done ? { doneDay: dayKey() } : {}) }); buzz(); if (done) burst(e.submitter);
    toast(done ? `${b.title} finished` : n > at ? `${n - at} pages read` : 'Page saved', () => { if (logId) remove(logId); patch(b.id, { page: at, doneDay: null }); }); set(null);
  };
  return html`<form class="fn-step" onSubmit=${save}><button type="button" class="icon-btn" aria-label="One page less" onClick=${() => bump(-1)}><${Icon} n="minus"/></button><input type="number" inputmode="numeric" min="0" max=${max} aria-label="I am now on page" value=${to} onInput=${e => set(e.target.value)}/><button type="button" class="icon-btn" aria-label="One page more" onClick=${() => bump(1)}><${Icon} n="plus"/></button><button type="button" class="chip" onClick=${() => bump(10)}>+10</button><button class="btn" disabled=${to === '' || +to === at}>Save</button></form>`;
}
function Reading({ b, logs, editing, onEdit }) {
  const today = dayKey(), pct = b.pages ? Math.min(100, Math.round((b.page || 0) / b.pages * 100)) : null, pace = readingPace(logs, b, today);
  const read = d => logs.filter(l => l.day === d).reduce((a, l) => a + Math.max(0, l.to - l.from), 0);
  const bars = lastDays(today, 14).map(d => ({ label: String(+d.slice(8)), full: shortDate(d), value: read(d), hi: d === today, color: 'var(--orange)' }));
  const streak = dayStreak(logs.filter(l => l.to > l.from).map(l => l.day), today), sum = a => a.reduce((s, x) => s + x.value, 0);
  return html`<${Card} title="Reading now" icon="book-open" c="orange" cls="wide" action=${editing ? 'Edit' : null} onAction=${() => onEdit(b)}>
    <div class="fn-book"><${Cover} b=${b}/><div class="fn-info"><b>${b.title}</b><small>${b.author}</small><p class="quiet">${b.pages ? `Page ${b.page || 0} of ${b.pages}, ${Math.max(0, b.pages - (b.page || 0))} left` : `On page ${b.page || 0}`}</p></div>
      ${pct != null && html`<${Rings} size=${78} rings=${[{ value: pct, max: 100, color: 'var(--orange)', label: 'Book progress' }]}><b>${pct}%</b></${Rings}>`}</div>
    ${!b.pages && html`<${PageCount} b=${b}/>`}
    <${PageStepper} b=${b}/>
    <div class="fn-nums"><div><b>${streak}</b><small>day streak</small></div><div><b>${pace ? num(pace.perDay, 1) : '--'}</b><small>pages a day</small></div><div><b>${pace?.finish ? shortDate(pace.finish) : '--'}</b><small>finish (estimate)</small></div></div>
    ${!pace && html`<p class="quiet">Pace shows after 3 reading entries.</p>`}
    <${Bars} label="Pages per day" bars=${bars} rest=${`${sum(bars.slice(7))} pages this week, ${sum(bars.slice(0, 7))} last`}/></${Card}>`;
}
function Shelf({ books, reading, editing, onEdit, onAdd }) {
  const [at, set] = useState(null), b = books.find(x => x.id === at);
  return html`<${Card} title=${`Finished, ${books.length}`} icon="book-bookmark" c="orange" action="Add book" onAction=${onAdd}>
    ${books.length ? html`<div class="fn-shelf">${books.map(x => html`<button key=${x.id} class="fn-spine" style=${`--hue:${hue(x.title)};height:${96 + Math.min(44, (x.pages || 200) / 12)}px`} aria-label=${`${x.title}, finished ${shortDate(x.doneDay)}`} aria-pressed=${at === x.id} onClick=${() => { buzz(); editing ? onEdit(x) : set(at === x.id ? null : x.id); }}><span>${x.title}</span></button>`)}</div>
      <p class="quiet" role="status">${b ? `${b.title}${b.author ? ` by ${b.author}` : ''}, finished ${shortDate(b.doneDay)}${b.pages ? `, ${b.pages} pages` : ''}` : 'Tap a spine'}</p>`
      : html`<${Empty} icon="book-bookmark" text=${reading ? 'Finished books stand here.' : 'Add the book you are reading now.'}/>`}</${Card}>`;
}

const Stars = ({ n }) => html`<span class="fn-stars" role="img" aria-label=${`${n} of 5 stars`}>${[1, 2, 3, 4, 5].map(i => html`<${Icon} n="star" fill=${i <= n} size=${12}/>`)}</span>`;
function MovieSheet({ m, editing, onClose }) {
  const [title, setTitle] = useState(m.title);
  const before = { seen: !!m.seen, seenDay: m.seenDay || null, stars: m.stars || null };
  const rate = stars => { patch(m.id, { seen: true, seenDay: m.seenDay || dayKey(), stars }); buzz(); toast(`${m.title}, ${stars} of 5`, () => patch(m.id, before)); onClose(); };
  return html`<${Sheet} title=${m.title} onClose=${onClose}><p class="quiet">${m.seen ? `Seen${m.seenDay ? ` ${shortDate(m.seenDay)}` : ''}. Tap to change the rating.` : 'Seen it? Tap a rating.'}</p>
    <div class="fn-rate" role="group" aria-label="Stars">${[1, 2, 3, 4, 5].map(i => html`<button aria-label=${`${i} of 5 stars`} aria-pressed=${m.stars === i} onClick=${() => rate(i)}><${Icon} n="star" fill=${i <= (m.stars || 0)} size=${32}/></button>`)}</div>
    ${m.seen && html`<button class="btn soft" onClick=${() => { buzz(); patch(m.id, { seen: false, seenDay: null, stars: null }); toast('Back on the watch list', () => patch(m.id, before)); onClose(); }}>Move back to watch list</button>`}
    ${editing && html`<form class="form" onSubmit=${e => { e.preventDefault(); if (!title.trim()) return; patch(m.id, { title: title.trim() }); onClose(); }}><${Field} label="Title"><input required value=${title} onInput=${e => setTitle(e.target.value)}/></${Field}><button class="btn soft">Save title</button></form><button class="btn bad" onClick=${() => del(m.id, 'Movie', onClose)}>Delete</button>`}</${Sheet}>`;
}
function addMovies(text) {
  const titles = parseTitles(text, list('movie').map(m => m.title));
  const ids = titles.map(title => add('movie', { title }));
  if (ids.length) buzz();
  toast(ids.length ? `${ids.length} ${ids.length === 1 ? 'movie' : 'movies'} added` : 'Already on your list', ids.length ? () => ids.forEach(remove) : undefined);
}
function PasteSheet({ onClose }) {
  const [t, set] = useState('');
  return html`<${Sheet} title="Paste a list" onClose=${onClose}><form class="form" onSubmit=${e => { e.preventDefault(); addMovies(t); onClose(); }}><${Field} label="One movie per line" hint="Bullets, numbers and checkboxes are removed. Repeats are skipped."><textarea rows="9" value=${t} onInput=${e => set(e.target.value)}></textarea></${Field}><button class="btn" disabled=${!t.trim()}>Add movies</button></form></${Sheet}>`;
}
function Movies({ movies, onOpen, onPaste }) {
  const [tab, setTab] = useState('watch'), [all, setAll] = useState(false), counts = counted();
  const unseen = movies.filter(m => !m.seen), seen = movies.filter(m => m.seen).sort((a, b) => (a.seenDay || '') < (b.seenDay || '') ? 1 : -1);
  const shown = tab === 'watch' ? unseen : seen, [y, mo] = dayKey().split('-').map(Number);
  const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(y, mo - 6 + i, 1), key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; return { label: d.toLocaleDateString('en-US', { month: 'short' }), value: seen.filter(m => m.seenDay?.startsWith(key) && counts({ day: m.seenDay })).length, hi: i === 5, color: 'var(--pink)' }; });
  const rated = seen.filter(m => m.stars), avgStars = rated.length ? rated.reduce((a, m) => a + m.stars, 0) / rated.length : null;
  return html`<${Card} title="Movies" icon="film-slate" c="pink" cls="wide" action="Paste a list" onAction=${onPaste}>
    <${AddLine} label="Add a movie" onAdd=${addMovies}/>
    <div class="fn-bar"><div class="chips" role="group" aria-label="Which movies"><button class="chip" aria-pressed=${tab === 'watch'} onClick=${() => { buzz(); setTab('watch'); setAll(false); }}>To watch ${unseen.length}</button><button class="chip" aria-pressed=${tab === 'seen'} onClick=${() => { buzz(); setTab('seen'); setAll(false); }}>Seen ${seen.length}</button></div>
      <button class="chip" disabled=${!unseen.length} onClick=${() => { buzz(); onOpen(unseen[Math.floor(Math.random() * unseen.length)]); }}><${Icon} n="shuffle" size=${16}/>Random</button></div>
    ${shown.length ? html`<div class="fn-posters">${(all ? shown : shown.slice(0, 8)).map(m => html`<button class="fn-poster" key=${m.id} style=${`--hue:${hue(m.title)}`} onClick=${() => { buzz(); onOpen(m); }}><b>${m.title}</b>${m.seen && html`<${Stars} n=${m.stars || 0}/>`}</button>`)}</div>` : html`<p class="quiet">${tab === 'watch' ? 'Nothing waiting. Add one, or paste your whole list.' : 'Rate a movie and it moves here.'}</p>`}
    ${shown.length > 8 && html`<button class="btn soft wide" onClick=${() => setAll(!all)}>${all ? 'Show fewer' : `Show all ${shown.length}`}</button>`}
    <${Bars} label="Movies watched per month" bars=${months} rest=${`${months[5].value} this month, ${months[4].value} last${avgStars ? `. Average ${num(avgStars, 1)} stars` : ''}`} height=${80}/></${Card}>`;
}

export default function Fun() {
  useStore(); const editing = useEditing(), [sheet, setSheet] = useState(null), close = () => setSheet(null), counts = counted(), today = dayKey();
  const ideas = list('fun').sort((a, b) => a.order - b.order), movies = list('movie'), books = list('book'), everyLog = list('funlog'), logs = everyLog.filter(counts), readlogs = list('readlog').filter(counts);
  const reading = books.filter(b => !b.doneDay), shelf = books.filter(b => b.doneDay).sort((a, b) => a.doneDay < b.doneDay ? -1 : 1);
  const pool = [...ideas.map(f => ({ id: f.id, title: f.title, icon: f.icon || 'star', sub: 'Your idea' })), ...movies.filter(m => !m.seen).map(m => ({ id: m.id, title: m.title, icon: 'film-slate', sub: 'Movie to watch', movie: true }))];
  const doneToday = new Set(everyLog.filter(l => l.day === today).map(l => l.fun));
  const movie = sheet?.type === 'movie' && get(sheet.id), month = logs.filter(l => l.day.slice(0, 7) === today.slice(0, 7)).length;
  return html`<${Page} title="Fun" back="more" editable sub=${html`<${Count} value=${month} format=${v => num(Math.round(v))}/> fun things done this month`}>
    <${Picker} pool=${pool} doneToday=${doneToday} onMovie=${id => setSheet({ type: 'movie', id })}/>
    <${Things} ideas=${ideas} logs=${everyLog} editing=${editing} onOpen=${f => setSheet({ type: editing ? 'idea' : 'do', f })}/>
    <${FunStats} ideas=${ideas} logs=${logs}/>
    ${reading.map(b => html`<${Reading} key=${b.id} b=${b} logs=${readlogs} editing=${editing} onEdit=${x => setSheet({ type: 'book', b: x })}/>`)}
    <${Shelf} books=${shelf} reading=${reading.length} editing=${editing} onEdit=${x => setSheet({ type: 'book', b: x })} onAdd=${() => setSheet({ type: 'book' })}/>
    <${Movies} movies=${movies} onOpen=${m => setSheet({ type: 'movie', id: m.id })} onPaste=${() => setSheet({ type: 'paste' })}/>
    ${sheet?.type === 'do' && html`<${DoSheet} f=${sheet.f} logs=${everyLog} onClose=${close}/>`}
    ${sheet?.type === 'idea' && html`<${IdeaSheet} f=${sheet.f} onClose=${close}/>`}
    ${sheet?.type === 'book' && html`<${BookSheet} b=${sheet.b} onClose=${close}/>`}
    ${movie && html`<${MovieSheet} m=${movie} editing=${editing} onClose=${close}/>`}
    ${sheet?.type === 'paste' && html`<${PasteSheet} onClose=${close}/>`}</${Page}>`;
}
