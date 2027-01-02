import { QuoteLine } from '../parts.js';
import { html, useState, useRef, useEffect, Icon, Card, Sheet, Field, Page, Empty, Bars, Donut, Rings, Count, Facts, Ratio, toast, buzz, burst, go, useEditing, num, shortDate, dayDate } from '../ui.js';
import { useStore, list, get, add, patch, remove, feed } from '../store.js';
import { dayKey, addDays, lastDays, weekday } from '../logic.js';
import { startInfo } from '../data.js';
import { readingPace, parseTitles } from '../finance.js';
import { dayStreak } from '../people-logic.js';
import { IconPick } from './goals.js';
import { isCooking } from '../collect-logic.js';
import { doIt, funTitle, funRoute, funPage, movieList, sameFilm, watchedCsv, watchedMatches } from '../life.js';
import { PersonPhotos } from '../photos.js';
import { BookTrends, trendRows } from '../trends.js';

const ICONS = ['star', 'palette', 'golf', 'guitar', 'film-slate', 'game-controller', 'basketball', 'tennis-ball', 'bicycle', 'mountains', 'book-open', 'music-notes', 'camera', 'users', 'car'];
const PARTS = ['#ff6fae', '#a48bff', '#32d3ff', '#b4f03c', '#ff9f43', '#7f8aa6'];
const hue = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
const del = (id, what, close) => { toast(`${what} deleted`, remove(id)); close(); };
const counted = () => { const { start, before } = startInfo(); return d => before || d.day >= start; };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
/** Ratings are asked in the night report; this is only for changing one. */
const RatingPick = ({ value, onPick }) => html`<div class="chips" role="group" aria-label="Your rating, 0 to 10">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(i => html`<button type="button" class="chip" key=${i} aria-pressed=${value != null && Math.round(value) === i} onClick=${() => { buzz(); onPick(i); }}>${i}</button>`)}</div>`;
/** Times done, last time and average rating, as facts. */
const doneFacts = logs => { const r = logs.map(l => l.rating).filter(x => x != null), last = logs.map(l => l.day).sort().at(-1); return html`<${Facts} items=${[[String(logs.length), 'times'], last && [dayDate(last), 'last'], r.length && [`${num(r.reduce((a, x) => a + x, 0) / r.length, 1)}/10`, 'rating']].filter(Boolean)}/>`; };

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
      ${p ? html`<div class="fn-slot" key=${p.id}><${Icon} n=${p.icon} fill size=${36}/><b>${p.title}</b><small>${p.sub}</small></div>` : html`<div class="fn-slot"><${Icon} n="shuffle" size=${36}/><b>Bored?</b><small>${pool.length ? `${pool.length} to pick from` : 'Add an idea first'}</small></div>`}</div>
    <div class="fn-actions"><button class=${'btn' + (p ? ' soft' : '')} disabled=${!pool.length || spinning} onClick=${roll}><${Icon} n="shuffle" size=${20}/>${p ? 'Spin again' : 'Pick for me'}</button>
      ${p && !spinning && (p.movie ? html`<button class="btn" onClick=${() => { onMovie(p.id); set(null); }}>Watched it</button>` : html`<button class="btn" aria-pressed=${doneToday.has(p.id)} onClick=${e => doIt(p, e.currentTarget)}>${doneToday.has(p.id) ? 'Done today' : 'I did it'}</button>`)}</div></${Card}>`;
}

function IdeaSheet({ f, onClose }) {
  const [title, setTitle] = useState(f.title), [icon, setIcon] = useState(f.icon || 'star');
  return html`<${Sheet} title="Edit idea" onClose=${onClose}><form class="form" onSubmit=${e => { e.preventDefault(); const t = title.trim(); if (!t) return; patch(f.id, { title: t, icon }); buzz(); onClose(); }}>
    <${Field} label="Idea"><input required value=${title} onInput=${e => setTitle(e.target.value)}/></${Field}><${IconPick} icons=${ICONS} value=${icon} onPick=${setIcon}/><button class="btn">Save</button></form>
    <button class="btn bad" onClick=${() => del(f.id, 'Idea', onClose)}>Delete</button></${Sheet}>`;
}
function AddLine({ label, onAdd, focus }) {
  const input = useRef();
  useEffect(() => { if (focus) input.current?.focus(); }, [focus]);
  const [t, set] = useState('');
  return html`<form class="fn-add" onSubmit=${e => { e.preventDefault(); if (!t.trim()) return; onAdd(t.trim()); set(''); }}><input ref=${input} aria-label=${label} placeholder=${label} value=${t} onInput=${e => set(e.target.value)}/><button class="icon-btn" aria-label=${label}><${Icon} n="plus"/></button></form>`;
}
function Things({ ideas, logs, editing, onOpen, focus }) {
  const today = dayKey();
  return html`<${Card} title="Fun ideas" icon="confetti" c="violet" cls="wide">
    <div class="fn-grid">${ideas.map(f => {
      const mine = logs.filter(l => l.fun === f.id), last = mine.map(l => l.day).sort().pop(), done = last === today;
      const page = funPage(f.title, f.icon);
      return html`<div class=${'fn-tile' + (page ? ' has-page' : '') + (done ? ' done' : '')} key=${f.id} style=${'--hue:' + hue(f.title)}>
        <button class="fn-toggle" aria-pressed=${editing ? undefined : done} onClick=${e => { if (editing) { buzz(); onOpen(f); } else doIt(f, e.currentTarget); }}>
          <${Icon} n=${editing ? 'pencil-simple' : done ? 'check-circle' : page?.place === 'ai' ? 'sparkle' : f.icon || 'star'} fill=${!editing} size=${22}/>
          <b>${f.title}</b><small>${done ? 'Done today' : last ? dayDate(last) : 'Not yet'}</small>
        </button>
        ${page && html`<button class="fn-open" onClick=${() => { buzz(); go(funRoute(f)); }}>${page.label}<${Icon} n="caret-right" size=${14}/></button>`}
      </div>`;
    })}</div>
    <${AddLine} focus=${focus} label="Add an idea" onAdd=${title => { buzz(); add('fun', { title, icon: 'star', order: list('fun').length }); }}/>
  </${Card}>`;
}
function FunStats({ ideas, logs }) {
  const today = dayKey(), sunday = addDays(today, -weekday(today));
  const weeks = Array.from({ length: 8 }, (_, i) => { const from = addDays(sunday, (i - 7) * 7), to = addDays(from, 7); return { label: String(+from.slice(8)), full: `Week of ${dayDate(from)}`, value: logs.filter(l => l.day >= from && l.day < to).length, hi: i === 7, color: 'var(--violet)' }; });
  const top = ideas.map(f => ({ label: f.title, value: logs.filter(l => l.fun === f.id).length })).filter(x => x.value).sort((a, b) => b.value - a.value);
  const parts = top.slice(0, 5).map((x, i) => ({ ...x, color: PARTS[i] })), rest = top.slice(5).reduce((a, x) => a + x.value, 0);
  if (rest) parts.push({ label: 'Others', value: rest, color: PARTS[5] });
  return html`<${Card} title="Done per week" icon="chart-bar" c="violet" half><${Bars} label="Things done per week" bars=${weeks} format=${v => plural(v, 'thing')} rest=${`${weeks[7].value} this week`} height=${108}/></${Card}>
    <${Card} title="What you do most" icon="chart-donut" c="violet" half>${parts.length ? html`<${Donut} label="What you do most" size=${108} center=${logs.length} sub="total" format=${v => plural(v, 'time')} parts=${parts}/>` : html`<p class="quiet">Tap an idea first.</p>`}</${Card}>`;
}

const Cover = ({ b }) => html`<div class="fn-cover" style=${`--hue:${hue(b.title)}`} aria-hidden="true"><b>${b.title}</b><span>${b.author}</span></div>`;
function BookSheet({ b, onClose }) {
  const [f, set] = useState({ title: b?.title || '', author: b?.author || '', pages: b?.pages || '', page: b?.page || '' }), [rating, setRating] = useState(b?.rating ?? null);
  const up = k => e => set({ ...f, [k]: e.target.value });
  const save = e => {
    e.preventDefault(); const title = f.title.trim(); if (!title) return;
    const pages = +f.pages || 0, page = pages ? Math.min(+f.page || 0, pages) : +f.page || 0, d = { title, author: f.author.trim(), pages, page, doneDay: pages && page >= pages ? b?.doneDay || dayKey() : null, ...(rating != null ? { rating } : {}) };
    b ? patch(b.id, d) : add('book', { ...d, startDay: dayKey() }); buzz(); onClose();
  };
  return html`<${Sheet} title=${b ? 'Edit book' : 'Add book'} onClose=${onClose}><form class="form" onSubmit=${save}>
    <${Field} label="Title"><input required value=${f.title} onInput=${up('title')}/></${Field}><${Field} label="Author"><input value=${f.author} onInput=${up('author')}/></${Field}>
    <div class="split"><${Field} label="Pages"><input type="number" inputmode="numeric" min="1" max="9999" value=${f.pages} onInput=${up('pages')}/></${Field}><${Field} label="Page you are on"><input type="number" inputmode="numeric" min="0" max=${f.pages || 9999} value=${f.page} onInput=${up('page')}/></${Field}></div>${b?.doneDay && html`<p class="quiet">Your rating</p><${RatingPick} value=${rating} onPick=${setRating}/>`}<button class="btn">Save book</button></form>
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
    toast(done ? `${b.title} finished. Tonight's report will ask about it` : n > at ? `${n - at} pages read` : 'Page saved', () => { if (logId) remove(logId); patch(b.id, { page: at, doneDay: null }); }); set(null);
  };
  return html`<form class="fn-step" onSubmit=${save}><button type="button" class="icon-btn" aria-label="One page less" onClick=${() => bump(-1)}><${Icon} n="minus"/></button><input type="number" inputmode="numeric" min="0" max=${max} aria-label="I am now on page" value=${to} onInput=${e => set(e.target.value)}/><button type="button" class="icon-btn" aria-label="One page more" onClick=${() => bump(1)}><${Icon} n="plus"/></button><button type="button" class="chip" onClick=${() => bump(10)}>+10</button><button class="btn" disabled=${to === '' || +to === at}>Save</button></form>`;
}
function Reading({ b, logs, editing, onEdit }) {
  const today = dayKey(), pct = b.pages ? Math.min(100, Math.round((b.page || 0) / b.pages * 100)) : null, pace = readingPace(logs, b, today);
  const read = d => logs.filter(l => l.day === d).reduce((a, l) => a + Math.max(0, l.to - l.from), 0);
  const bars = lastDays(today, 14).map(d => ({ label: String(+d.slice(8)), full: dayDate(d), value: read(d), hi: d === today, color: 'var(--orange)' }));
  const streak = dayStreak(logs.filter(l => l.to > l.from).map(l => l.day), today), sum = a => a.reduce((s, x) => s + x.value, 0);
  return html`<${Card} title="Reading now" icon="book-open" c="orange" cls="wide" action=${editing ? 'Edit' : null} onAction=${() => onEdit(b)}>
    <div class="fn-book"><${Cover} b=${b}/><div class="fn-info"><b>${b.title}</b><small>${b.author}</small><p class="quiet">${b.pages ? html`<${Ratio} v=${`${b.page || 0}/${b.pages} pages`}/>` : `Page ${b.page || 0}`}</p></div>
      ${pct != null && html`<${Rings} size=${78} rings=${[{ value: pct, max: 100, color: 'var(--orange)', label: 'Book progress' }]}><b>${pct}%</b></${Rings}>`}</div>
    ${!b.pages && html`<${PageCount} b=${b}/>`}
    <${PageStepper} b=${b}/>
    <div class="fn-nums"><div><b>${streak}</b><small>day streak</small></div><div><b>${pace ? num(pace.perDay, 1) : '--'}</b><small>pages a day</small></div><div><b>${pace?.finish ? shortDate(pace.finish) : '--'}</b><small>finish</small></div></div>
    ${!pace && html`<p class="quiet">Pace after 3 entries</p>`}
    <${Bars} label="Pages read each day" format=${v => plural(v, 'page')} bars=${bars} rest=${`${sum(bars)} pages, 14 days`}/></${Card}>`;
}
function Shelf({ books, reading, editing, onEdit, onAdd }) {
  const [at, set] = useState(null), b = books.find(x => x.id === at);
  return html`<${Card} title=${`Books finished: ${books.length}`} icon="book-bookmark" c="orange" action="Add book" onAction=${onAdd}>
    ${books.length ? html`<div class="fn-shelf">${books.map(x => html`<button key=${x.id} class="fn-spine" style=${`--hue:${hue(x.title)};height:${96 + Math.min(44, (x.pages || 200) / 12)}px`} aria-label=${`${x.title}, finished ${dayDate(x.doneDay)}`} aria-pressed=${at === x.id} onClick=${() => { buzz(); editing ? onEdit(x) : set(at === x.id ? null : x.id); }}><span>${x.title}</span></button>`)}</div>
      <p class="quiet" role="status">${b ? html`${b.title}, ${dayDate(b.doneDay)}${b.rating != null && html`, <${Ratio} v=${`${num(b.rating, 1)}/10`}/>`}` : 'Tap a book'}</p>${b?.thoughts && html`<p class="quiet">${b.thoughts}</p>`}`
      : html`<${Empty} icon="book-bookmark" text=${reading ? 'Finished books stand here.' : 'Add your current book.'}/>`}</${Card}>`;
}

const undoable = (m, change, text) => {
  const before = m.ids.map(id => { const x = get(id); return [id, { seen: x.seen, seenDay: x.seenDay || null, stars: x.stars ?? null }]; });
  m.ids.forEach(id => patch(id, change)); buzz(); toast(text, () => before.forEach(([id, was]) => patch(id, was)));
};
const markSeen = m => undoable(m, { seen: true, seenDay: m.seenDay || dayKey() }, `${m.title}, seen. Tonight's report will ask about it`);
function MovieSheet({ m, editing, onClose }) {
  const [title, setTitle] = useState(m.title);
  const rate = v => { undoable(m, { seen: true, seenDay: m.seenDay || dayKey(), stars: v / 2 }, `${m.title}, ${v}/10`); onClose(); };
  return html`<${Sheet} title=${m.title} onClose=${onClose}><p class="quiet">${m.seen ? html`Seen${m.seenDay ? ` ${dayDate(m.seenDay)}` : ''}${m.stars != null && html`, <${Ratio} v=${`${num(m.stars * 2, 1)}/10`}/>`}` : 'Not seen yet'}</p>
    ${m.thoughts && html`<p>${m.thoughts}</p>`}
    ${m.seen && (editing || m.stars != null) && html`<p class="quiet">Change your rating</p><${RatingPick} value=${m.stars != null ? m.stars * 2 : null} onPick=${rate}/>`}
    ${!m.seen && html`<button class="btn" onClick=${() => { markSeen(m); onClose(); }}>Mark seen</button>`}
    ${m.seen && html`<button class="btn soft" onClick=${() => { undoable(m, { seen: false, seenDay: null, stars: null }, 'Back on the watch list'); onClose(); }}>Move back to watch list</button>`}
    ${editing && html`<form class="form" onSubmit=${e => { e.preventDefault(); if (!title.trim()) return; m.ids.forEach(id => patch(id, { title: title.trim(), lbTitle: null })); onClose(); }}><${Field} label="Title"><input required value=${title} onInput=${e => setTitle(e.target.value)}/></${Field}><button class="btn soft">Save title</button></form><button class="btn bad" onClick=${() => { const undo = m.ids.map(remove); toast('Movie deleted', () => undo.forEach(u => u())); onClose(); }}>Delete</button>`}</${Sheet}>`;
}
function addMovies(text) {
  const have = list('movie'), titles = parseTitles(text).filter((title, i, all) => !have.some(m => sameFilm({ title }, m)) && all.findIndex(t => sameFilm({ title }, { title: t })) === i);
  const ids = titles.map(title => add('movie', { title }));
  if (ids.length) buzz();
  toast(ids.length ? `${ids.length} ${ids.length === 1 ? 'movie' : 'movies'} added` : 'Already on your list', ids.length ? () => ids.forEach(remove) : undefined);
}
function PasteSheet({ onClose }) {
  const [t, set] = useState('');
  return html`<${Sheet} title="Paste a list" onClose=${onClose}><form class="form" onSubmit=${e => { e.preventDefault(); addMovies(t); onClose(); }}><${Field} label="One movie per line"><textarea rows="9" value=${t} onInput=${e => set(e.target.value)}></textarea></${Field}><button class="btn" disabled=${!t.trim()}>Add movies</button></form></${Sheet}>`;
}
/** watched.csv from Letterboxd's data export, read here in the browser. */
async function importWatched(e) {
  const file = e.target.files[0]; e.target.value = ''; if (!file) return;
  const rows = watchedCsv(await file.text().catch(() => ''));
  if (!rows) return toast('That is not watched.csv. Unzip the export first.');
  const hits = watchedMatches(movieList(list('movie')), rows);
  if (!hits.length) return toast('No films on your watch list are in that file');
  const before = [];
  for (const { m, title } of hits) for (const id of m.ids) { const x = get(id); before.push([id, { seen: x.seen, lbTitle: x.lbTitle || null }]); patch(id, { seen: true, lbTitle: title }); }
  buzz(); toast(`${hits.length} ${hits.length === 1 ? 'film' : 'films'} moved to Seen`, () => before.forEach(([id, was]) => patch(id, was)));
}
function Movies({ movies, onOpen, onPaste }) {
  const [tab, setTab] = useState('watch'), [all, setAll] = useState(false), counts = counted(), file = useRef();
  const unseen = movies.filter(m => !m.seen), seen = movies.filter(m => m.seen).sort((a, b) => (a.seenDay || '') < (b.seenDay || '') ? 1 : -1);
  const shown = tab === 'watch' ? unseen : seen, [y, mo] = dayKey().split('-').map(Number);
  const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(y, mo - 6 + i, 1), key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; return { label: d.toLocaleDateString('en-US', { month: 'short' }), value: seen.filter(m => m.seenDay?.startsWith(key) && counts({ day: m.seenDay })).length, hi: i === 5, color: 'var(--pink)' }; });
  const rated = seen.filter(m => m.stars != null && counts({ day: m.seenDay || '' })), avgStars = rated.length ? rated.reduce((a, m) => a + m.stars, 0) / rated.length : null;
  return html`<${Card} title="Movies" icon="film-slate" c="pink" cls="wide" action="Paste a list" onAction=${onPaste}>
    <${AddLine} label="Add a movie" onAdd=${addMovies}/>
    <div class="fn-bar"><div class="chips" role="group" aria-label="Which movies"><button class="chip" aria-pressed=${tab === 'watch'} onClick=${() => { buzz(); setTab('watch'); setAll(false); }}>To watch ${unseen.length}</button><button class="chip" aria-pressed=${tab === 'seen'} onClick=${() => { buzz(); setTab('seen'); setAll(false); }}>Seen ${seen.length}</button></div>
      <button class="chip" disabled=${!unseen.length} onClick=${() => { buzz(); onOpen(unseen[Math.floor(Math.random() * unseen.length)]); }}><${Icon} n="shuffle" size=${16}/>Pick one</button></div>
    ${feed('letterboxd')?.data?.films === 0 && html`<p class="quiet">Letterboxd connected. No dated films.</p>`}
    ${shown.length ? html`<div class="fn-posters">${(all ? shown : shown.slice(0, 8)).map(m => html`<div class="fn-wrap" key=${m.id}><button class="fn-poster" style=${`--hue:${hue(m.title)}`} onClick=${() => { buzz(); onOpen(m); }}><b>${m.title}</b>${m.seen && m.stars != null && html`<small><${Ratio} v=${`${num(m.stars * 2, 1)}/10`}/></small>`}</button>${!m.seen && html`<button class="fn-tick" aria-label=${`Mark ${m.title} seen`} onClick=${() => markSeen(m)}><${Icon} n="circle" size=${22}/></button>`}</div>`)}</div>` : html`<p class="quiet">${tab === 'watch' ? 'Add one or paste a list.' : 'Nothing seen yet.'}</p>`}
    ${shown.length > 8 && html`<button class="btn soft wide" onClick=${() => setAll(!all)}>${all ? 'Show fewer' : `Show all ${shown.length}`}</button>`}
    <${Bars} label="Movies watched per month" format=${v => plural(v, 'movie')} bars=${months} rest=${`${months[5].value} this month${avgStars != null ? `, ${num(avgStars * 2, 1)}/10 average` : ''}`} height=${80}/>
    <input ref=${file} type="file" accept=".csv,text/csv" hidden onChange=${importWatched}/><button class="btn soft wide" onClick=${() => file.current.click()}>Import watched.csv</button></${Card}>`;
}
function IdeaList({ f, field = 'items', title, icon, addLabel, editing, completed, known, color = 'violet' }) {
  const items = f[field] || [], save = next => patch(f.id, { [field]: next });
  const row = (x, i) => {
    const text = html`<div class="todo-text"><b>${x.t}</b></div>`;
    return html`<div class="fn-item" key=${i}>
      ${completed ? html`<button class="row todo" aria-pressed=${!!x.done} onClick=${e => {
        buzz(); if (!x.done) burst(e.currentTarget);
        save(items.map((y, j) => i === j ? { ...y, done: !y.done } : y));
      }}><${Icon} n=${x.done ? 'check-circle' : 'circle'} fill=${!!x.done} size=${22}/>${text}</button>` : html`<div class="row">${text}</div>`}
      ${editing && html`<button class="icon-btn" aria-label=${'Remove ' + x.t} onClick=${() => { buzz(); save(items.filter((_, j) => j !== i)); toast('Removed', () => save(items)); }}><${Icon} n="x"/></button>`}
    </div>`;
  };
  const group = done => items.map((x, i) => (!completed || !!x.done === done) && row(x, i));
  return html`<${Card} title=${title} icon=${icon} c=${color} cls="wide">
    <${AddLine} label=${addLabel} onAdd=${t => { buzz(); save([...items, { t }]); }}/>
    ${group(false)}
  </${Card}>
  ${completed && (known || items.some(x => x.done)) && html`<${Card} title=${completed} icon="check-circle" c="green" cls="wide">
    ${known && html`<${AddLine} label="Add a song I know" onAdd=${t => { buzz(); save([...items, { t, done: true }]); }}/>`}
    ${group(true)}</${Card}>`}`;
}

function DailyPick({ items, today, guitar }) {
  const [offset, setOffset] = useState(0);
  if (items.length < 2) return null;
  const index = (Date.parse(today) / 86400000 + offset) % items.length;
  return html`<${Card} title=${guitar ? 'Play again' : 'Verse of the day'} icon=${guitar ? 'guitar' : 'book-open'} c=${guitar ? 'cyan' : 'gold'} cls="wide" action="Another" onAction=${() => { buzz(); setOffset(offset + 1); }}>
    <b style="overflow-wrap:anywhere">${items[index].t}</b>
  </${Card}>`;
}
function IdeaPage({ f, spec, logs, editing, children }) {
  const mine = logs.filter(l => l.fun === f.id), days = mine.map(l => l.day), today = dayKey(), done = days.includes(today);
  const guitar = spec.place === 'guitar', bible = spec.place === 'bible';
  return html`<${Page} title=${spec.place === 'movies' ? 'Movies' : spec.place === 'books' ? 'Books' : f.title} back="fun" editable>
    ${children}
    ${(guitar || bible) && html`<${DailyPick} today=${today} guitar=${guitar} items=${guitar ? (f.items || []).filter(x => x.done) : f.verses || []}/>`}
    ${guitar && html`<${IdeaList} f=${f} editing=${editing} title="Songs to learn" completed="Songs I know" known addLabel="Add a song" icon="guitar"/>`}
    ${bible && html`<${IdeaList} f=${f} field="verses" editing=${editing} title="Favorite verses" addLabel="Add a verse or reference" icon="heart" color="pink"/>
      <${IdeaList} f=${f} editing=${editing} title="Read next" completed="Read" addLabel="Add a book or chapter" icon="book-open"/>`}
    <${Card} title=${guitar ? 'Practice' : 'Activity'} icon="chart-bar" c="violet" cls="wide">
      <button class="btn soft" aria-pressed=${done} onClick=${e => doIt(f, e.currentTarget)}>${done ? 'Done today' : 'Did it today'}</button>
      ${mine.length > 0 && doneFacts(spec.place === 'books' ? mine.map(({ day }) => ({ day })) : mine)}
      <${Bars} label="Times in the last two weeks" height=${60} rest="Last 14 days" format=${v => plural(v, 'time')} bars=${lastDays(today, 14).map(d => ({ label: String(+d.slice(8)), full: dayDate(d), value: days.filter(x => x === d).length, hi: d === today }))}/>
    </${Card}>
    <${QuoteLine} place=${spec.place}/>
  </${Page}>`;
}
export default function Fun({ arg }) {
  useStore(); const editing = useEditing(), [sheet, setSheet] = useState(null), close = () => setSheet(null), counts = counted(), today = dayKey();
  const ideas = list('fun').map(f => ({ ...f, title: funTitle(f.title) })).sort((a, b) => a.order - b.order), movies = movieList(list('movie')), books = list('book'), everyLog = list('funlog'), logs = everyLog.filter(counts), readlogs = list('readlog').filter(counts);
  const reading = books.filter(b => !b.doneDay), shelf = books.filter(b => b.doneDay).sort((a, b) => a.doneDay < b.doneDay ? -1 : 1);
  const pool = [...ideas.map(f => ({ id: f.id, title: f.title, icon: f.icon || 'star', sub: 'Your idea' })), ...movies.filter(m => !m.seen).map(m => ({ id: m.id, title: m.title, icon: 'film-slate', sub: 'Movie to watch', movie: true }))];
  const doneToday = new Set(everyLog.filter(l => l.day === today).map(l => l.fun));
  const movie = sheet?.type === 'movie' && movies.find(m => m.ids.includes(sheet.id)), month = logs.filter(l => l.day.slice(0, 7) === today.slice(0, 7)).length;
  const movieCard = () => html`<${Movies} movies=${movies} onOpen=${m => setSheet({ type: 'movie', id: m.id })} onPaste=${() => setSheet({ type: 'paste' })}/>`;
  const movieSheets = () => html`${movie && html`<${MovieSheet} key=${movie.id} m=${movie} editing=${editing} onClose=${close}/>`}${sheet?.type === 'paste' && html`<${PasteSheet} onClose=${close}/>`}`;
  const bookCards = html`${reading.map(b => html`<${Reading} key=${b.id} b=${b} logs=${readlogs} editing=${editing} onEdit=${x => setSheet({ type: 'book', b: x })}/>`)}
    <${BookTrends}/><${Shelf} books=${shelf} reading=${reading.length} editing=${editing} onEdit=${x => setSheet({ type: 'book', b: x })} onAdd=${() => setSheet({ type: 'book' })}/>
    ${sheet?.type === 'book' && html`<${BookSheet} b=${sheet.b} onClose=${close}/>`}`;
  const own = arg && ideas.find(f => f.id === arg), spec = own && funPage(own.title, own.icon);
  const place = spec?.place || arg;
  if (place === 'books' || place === 'movies') {
    const content = place === 'books' ? bookCards : html`${movieCard()}${movieSheets()}`;
    const idea = own || ideas.find(f => funPage(f.title, f.icon)?.place === place);
    if (idea) return html`<${IdeaPage} f=${idea} spec=${{ place }} logs=${logs} editing=${editing}>${content}</${IdeaPage}>`;
    return html`<${Page} title=${place === 'books' ? 'Books' : 'Movies'} back="fun" editable>${content}<${QuoteLine} place=${place}/></${Page}>`;
  }
  if (spec && place !== 'ai') return html`<${IdeaPage} key=${own.id} f=${own} spec=${spec} logs=${logs} editing=${editing}/>`;
  const ratings = trendRows("fun", ['scroll', 'downtime', 'progress', 'meaning', 'interruptions', 'creative', 'play'], "Free time", "violet", 3);
  return html`<${Page} title="Fun" back="more" editable sub=${html`<${Count} value=${month} format=${v => num(Math.round(v))}/> this month`}>
    <${Things} ideas=${ideas} logs=${logs} editing=${editing} focus=${arg === 'add'} onOpen=${f => setSheet({ type: 'idea', f })}/>
    ${ratings[0]}<${Picker} pool=${pool} doneToday=${doneToday} onMovie=${id => { const m = movies.find(x => x.ids.includes(id)); if (m) markSeen(m); }}/>
    ${ratings[1]}<${FunStats} ideas=${ideas} logs=${logs}/>${ratings[2]}
    ${ideas.filter(f => isCooking(f.title)).map(f => html`<details key=${f.id} class="wide fn-archive"><summary onClick=${buzz}>Recipes & photos</summary>
      <${IdeaList} f=${f} editing=${editing} title="Recipes to make" completed="Made" addLabel="Add a recipe" icon="bowl-food"/>
      <${PersonPhotos} person=${f.id}/>
    </details>`)}
    ${bookCards}
    ${movieCard()}${movieSheets()}
    ${sheet?.type === 'idea' && html`<${IdeaSheet} f=${sheet.f} onClose=${close}/>`}
    <${QuoteLine} place="fun"/>
  </${Page}>`;
}
