import { html, useState, Icon, Card, Sheet, Field, Page, Empty, Meter, toast, buzz, num, shortDate } from '../ui.js';
import { useStore, list, add, patch, remove } from '../store.js';
import { dayKey } from '../logic.js';
import { readingPace, parseTitles } from '../finance.js';
import { openLog } from '../log.js';
import { IconPick } from './goals.js';

const ICONS = ['star', 'palette', 'golf', 'guitar', 'film-slate', 'game-controller', 'basketball', 'tennis-ball', 'bicycle', 'mountains', 'book-open', 'music-notes', 'camera', 'users', 'car'];
const del = (id, what, close) => { toast(`${what} deleted`, remove(id)); close(); };

function Pick({ ideas, unseen }) {
  const [p, set] = useState(null);
  const pool = [...ideas.map(f => ({ id: f.id, title: f.title, icon: f.icon || 'star', sub: 'Fun idea' })), ...unseen.map(m => ({ id: m.id, title: m.title, icon: 'film-slate', sub: 'Movie you have not seen' }))];
  const roll = () => { const other = pool.filter(x => x.id !== p?.id), from = other.length ? other : pool; buzz(); set(from[Math.floor(Math.random() * from.length)]); };
  return html`<${Card} cls="wide fun-pick">${p ? html`<div role="status"><${Icon} n=${p.icon} fill size=${44}/><b>${p.title}</b><small>${p.sub}</small></div>` : html`<h2>Bored?</h2>`}
    ${pool.length ? html`<button class="btn wide" onClick=${roll}><${Icon} n="shuffle" size=${20}/>${p ? 'Pick another' : 'Pick for me'}</button>` : html`<p class="quiet">Add an idea or a movie below, then let this choose.</p>`}</${Card}>`;
}
function IdeaSheet({ f, onClose }) {
  const [title, setTitle] = useState(f?.title || ''), [icon, setIcon] = useState(f?.icon || 'star');
  return html`<${Sheet} title=${f ? 'Edit idea' : 'New idea'} onClose=${onClose}><form class="form" onSubmit=${e => { e.preventDefault(); const t = title.trim(); if (!t) return; f ? patch(f.id, { title: t, icon }) : add('fun', { title: t, icon, order: list('fun').length }); buzz(); onClose(); }}>
    <${Field} label="Idea"><input required value=${title} onInput=${e => setTitle(e.target.value)}/></${Field}><${IconPick} icons=${ICONS} value=${icon} onPick=${setIcon}/><button class="btn">Save</button></form>
    ${f && html`<button class="btn bad" onClick=${() => del(f.id, 'Idea', onClose)}>Delete</button>`}</${Sheet}>`;
}

const hue = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
const Cover = ({ b }) => html`<div class="cover" style=${`--hue:${hue(b.title)}`} aria-hidden="true"><b>${b.title}</b><span>${b.author}</span></div>`;
function BookSheet({ b, onClose }) {
  const [f, set] = useState({ title: b?.title || '', author: b?.author || '', pages: b?.pages || '', page: b?.page || '' });
  const up = k => e => set({ ...f, [k]: e.target.value });
  const save = e => {
    e.preventDefault(); const title = f.title.trim(); if (!title) return;
    const pages = +f.pages, page = Math.min(+f.page || 0, pages), d = { title, author: f.author.trim(), pages, page, doneDay: page >= pages ? b?.doneDay || dayKey() : null };
    b ? patch(b.id, d) : add('book', { ...d, startDay: dayKey() }); buzz(); onClose();
  };
  return html`<${Sheet} title=${b ? 'Edit book' : 'Add book'} onClose=${onClose}><form class="form" onSubmit=${save}>
    <${Field} label="Title"><input required value=${f.title} onInput=${up('title')}/></${Field}><${Field} label="Author"><input value=${f.author} onInput=${up('author')}/></${Field}>
    <div class="split"><${Field} label="Pages"><input type="number" inputmode="numeric" min="1" max="9999" required value=${f.pages} onInput=${up('pages')}/></${Field}><${Field} label="On page"><input type="number" inputmode="numeric" min="0" max=${f.pages || 9999} value=${f.page} onInput=${up('page')}/></${Field}></div><button class="btn">Save book</button></form>
    ${b && html`<button class="btn bad" onClick=${() => del(b.id, 'Book', onClose)}>Delete</button>`}</${Sheet}>`;
}
function Reading({ b, onEdit }) {
  const pct = b.pages ? Math.min(100, Math.round((b.page || 0) / b.pages * 100)) : 0, left = Math.max(0, (b.pages || 0) - (b.page || 0)), pace = readingPace(list('readlog'), b, dayKey());
  return html`<${Card} title="Reading now" icon="book-open" action="Edit" onAction=${() => onEdit(b)}><div class="fun-book"><${Cover} b=${b}/><div><b>${b.title}</b><small>${b.author}</small><div class="big gap">${pct}%</div><p class="quiet">${left} pages left</p></div></div>
    <div class="gap"><${Meter} value=${pct} max=${100} label="Book progress"/></div>
    ${pace && html`<p class="quiet gap">About ${num(pace.perDay, 1)} pages a day.${pace.finish ? ` Estimated finish ${shortDate(pace.finish)}.` : ''}</p>`}
    <button class="btn wide gap" onClick=${() => openLog('read', { book: b.id })}>Log pages</button></${Card}>`;
}

const Stars = ({ n }) => html`<span class="stars" role="img" aria-label=${`${n} of 5 stars`}>${[1, 2, 3, 4, 5].map(i => html`<${Icon} n="star" fill=${i <= n} size=${16}/>`)}</span>`;
function MovieSheet({ m, onClose }) {
  const [title, setTitle] = useState(m.title);
  const rate = stars => { patch(m.id, { seen: true, seenDay: m.seenDay || dayKey(), stars }); buzz(); toast('Marked seen', () => patch(m.id, { seen: !!m.seen, seenDay: m.seenDay || null, stars: m.stars || null })); onClose(); };
  return html`<${Sheet} title=${m.title} onClose=${onClose}><p class="quiet">${m.seen ? 'Change your rating' : 'Seen it? Tap a rating'}</p>
    <div class="rate" role="group" aria-label="Stars">${[1, 2, 3, 4, 5].map(i => html`<button aria-label=${`${i} of 5 stars`} aria-pressed=${m.stars === i} onClick=${() => rate(i)}><${Icon} n="star" fill=${i <= (m.stars || 0)} size=${32}/></button>`)}</div>
    <form class="form" onSubmit=${e => { e.preventDefault(); if (!title.trim()) return; patch(m.id, { title: title.trim() }); onClose(); }}><${Field} label="Title"><input required value=${title} onInput=${e => setTitle(e.target.value)}/></${Field}><button class="btn soft">Save title</button></form>
    ${m.seen && html`<button class="btn soft" onClick=${() => { patch(m.id, { seen: false, seenDay: null, stars: null }); onClose(); }}>Move back to watch list</button>`}
    <button class="btn bad" onClick=${() => del(m.id, 'Movie', onClose)}>Delete</button></${Sheet}>`;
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
  const [t, set] = useState(''), [all, setAll] = useState(false);
  const unseen = movies.filter(m => !m.seen), seen = movies.filter(m => m.seen).sort((a, b) => (a.seenDay || '') < (b.seenDay || '') ? 1 : -1);
  const row = m => html`<button class="row" key=${m.id} onClick=${() => onOpen(m)}><${Icon} n=${m.seen ? 'check-circle' : 'circle'} fill=${m.seen} size=${24} cls=${m.seen ? 'tick' : ''}/><div>${m.title}</div>${m.seen && html`<${Stars} n=${m.stars || 0}/>`}</button>`;
  return html`<${Card} title="Movies to watch" icon="film-slate" action="Paste a list" onAction=${onPaste}>
    <form class="fun-add" onSubmit=${e => { e.preventDefault(); if (!t.trim()) return; addMovies(t); set(''); }}><input aria-label="Movie title" placeholder="Add a movie" value=${t} onInput=${e => set(e.target.value)}/><button class="icon-btn" aria-label="Add movie"><${Icon} n="plus"/></button></form>
    ${!unseen.length && html`<p class="quiet gap">Nothing waiting. Add one, or paste your whole list.</p>`}
    ${(all ? unseen : unseen.slice(0, 8)).map(row)}
    ${unseen.length > 8 && html`<button class="btn soft wide gap" onClick=${() => setAll(!all)}>${all ? 'Show fewer' : `Show all ${unseen.length}`}</button>`}
    ${seen.length > 0 && html`<h3 class="fin-h">Seen, ${seen.length}</h3>${seen.map(row)}`}</${Card}>`;
}

export default function Fun() {
  useStore(); const [sheet, setSheet] = useState(null), close = () => setSheet(null);
  const ideas = list('fun').sort((a, b) => a.order - b.order), movies = list('movie'), books = list('book');
  const reading = books.filter(b => !b.doneDay), shelf = books.filter(b => b.doneDay).sort((a, b) => a.doneDay < b.doneDay ? -1 : 1);
  return html`<${Page} title="Fun" back="more">
    <${Pick} ideas=${ideas} unseen=${movies.filter(m => !m.seen)}/>
    <section class="wide"><header class="card-h"><h2>Ideas</h2></header><div class="tiles fun-tiles">${ideas.map(f => html`<button class="tile" key=${f.id} onClick=${() => setSheet({ type: 'idea', f })}><${Icon} n=${f.icon || 'star'} fill size=${28}/>${f.title}</button>`)}<button class="tile fun-new" onClick=${() => setSheet({ type: 'idea' })}><${Icon} n="plus" size=${28}/>Add idea</button></div></section>
    ${reading.map(b => html`<${Reading} key=${b.id} b=${b} onEdit=${x => setSheet({ type: 'book', b: x })}/>`)}
    <${Movies} movies=${movies} onOpen=${m => setSheet({ type: 'movie', m })} onPaste=${() => setSheet({ type: 'paste' })}/>
    <${Card} title="Bookshelf" icon="book-bookmark" action="Add book" onAction=${() => setSheet({ type: 'book' })}>
      ${shelf.length ? html`<div class="shelf">${shelf.map(b => html`<button key=${b.id} aria-label=${`${b.title}, finished ${shortDate(b.doneDay)}`} onClick=${() => setSheet({ type: 'book', b })}><${Cover} b=${b}/></button>`)}</div>` : html`<${Empty} icon="book-bookmark" text=${reading.length ? 'Finished books land here.' : 'Add the book you are reading now.'} action=${reading.length ? null : 'Add book'} onAction=${() => setSheet({ type: 'book' })}/>`}</${Card}>
    ${sheet?.type === 'idea' && html`<${IdeaSheet} f=${sheet.f} onClose=${close}/>`}
    ${sheet?.type === 'book' && html`<${BookSheet} b=${sheet.b} onClose=${close}/>`}
    ${sheet?.type === 'movie' && html`<${MovieSheet} m=${sheet.m} onClose=${close}/>`}
    ${sheet?.type === 'paste' && html`<${PasteSheet} onClose=${close}/>`}</${Page}>`;
}
