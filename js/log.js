// Quick-log sheets, opened from the + button or any page with openLog('water').
import { html, useState, Icon, Sheet, Field, toast, buzz, go } from './ui.js';
import { list, add, patch, remove, useStore } from './store.js';
import { dayKey } from './logic.js';
let open = () => {}; export const openLog = (kind = 'menu', props) => open({ kind, ...props });
const nowIso = () => new Date().toISOString();
export function logWater(oz, name) { const id = add('water', { day: dayKey(), oz, at: nowIso() }); buzz(); toast(`${name || 'Water'}, ${oz} oz`, () => remove(id)); }

// Only what no app or bank can send. Weight, exercise, food and spending arrive by themselves.
const MENU = [['water', 'drop', 'Water'], ['todo', 'list-checks', 'To-do'], ['read', 'book-open', 'Pages read'], ['good', 'thumbs-up', 'Good thing'], ['bad', 'thumbs-down', 'Bad thing'], ['fun', 'confetti', 'Fun idea'], ['wish', 'gift', 'Wish list']];
function Menu({ set }) { return html`<div class="tiles">${MENU.map(([k, i, t]) => html`<button class="tile" onClick=${() => set({ kind: k })}><${Icon} n=${i} fill size=${28}/>${t}</button>`)}</div>`; }
function Water({ close }) {
  const btns = list('waterbtn').sort((a, b) => a.order - b.order); const [oz, setOz] = useState('');
  return html`<div class="chips">${btns.map(b => html`<button class="chip" onClick=${() => { logWater(b.oz, b.name); close(); }}><${Icon} n=${b.icon || 'drop'} fill size=${18}/>${b.name} ${b.oz} oz</button>`)}</div>
    <form class="form" onSubmit=${e => { e.preventDefault(); if (+oz > 0) { logWater(+oz); close(); } }}><${Field} label="Other amount (oz)"><input type="number" inputmode="decimal" min="1" max="200" step="any" value=${oz} onInput=${e => setOz(e.target.value)}/></${Field}><button class="btn" disabled=${!(+oz > 0)}>Add water</button></form>
    <button class="link" onClick=${() => { close(); go('health'); }}>Edit these buttons</button>`;
}
function Text({ close, label, button, place, save }) { const [t, set] = useState(''); return html`<form class="form" onSubmit=${e => { e.preventDefault(); if (!t.trim()) return; const id = save(t.trim()); buzz(); toast('Saved', () => remove(id)); close(); }}><${Field} label=${label}><textarea autofocus placeholder=${place} value=${t} onInput=${e => set(e.target.value)}></textarea></${Field}><button class="btn" disabled=${!t.trim()}>${button}</button></form>`; }
export const CATS = [['Food', 'fork-knife'], ['Transport', 'car'], ['Fun', 'game-controller'], ['Shopping', 'shopping-bag'], ['Friends', 'users'], ['Gifts', 'gift'], ['Home', 'house'], ['School', 'graduation-cap'], ['Subscriptions', 'arrows-clockwise'], ['Other', 'dots-three']];
function Read({ close, book: bookId }) {
  const books = list('book').filter(b => !b.doneDay), book = books.find(b => b.id === bookId) || books[0]; const [p, set] = useState(book?.page ?? '');
  if (!book) return html`<p>No book in progress.</p><button class="btn" onClick=${() => { close(); go('fun'); }}>Add a book</button>`;
  return html`<form class="form" onSubmit=${e => { e.preventDefault(); const to = +p, from = book.page || 0; if (to > from) add('readlog', { day: dayKey(), book: book.id, from, to }); patch(book.id, { page: to, ...(book.pages && to >= book.pages ? { doneDay: dayKey() } : {}) }); buzz(); toast(to > from ? `${to - from} ${to - from === 1 ? 'page' : 'pages'} read` : 'Page saved'); close(); }}><p><b>${book.title}</b><br/><small>You were on page ${book.page || 0}${book.pages ? ` of ${book.pages}` : ''}.</small></p><${Field} label="I'm now on page"><input autofocus type="number" inputmode="numeric" min="0" max=${book.pages || 9999} required value=${p} onInput=${e => set(e.target.value)}/></${Field}><button class="btn">Save page</button></form>`;
}
const TITLES = { menu: 'Add', water: 'Water', good: 'Good thing', bad: 'Bad thing', todo: 'To-do', read: 'Pages read', fun: 'Fun idea', wish: 'Wish list' };
export function LogHost() {
  useStore(); const [s, set] = useState(null); open = set; if (!TITLES[s?.kind]) return null; const close = () => set(null);
  const moment = good => t => add('moment', { day: dayKey(), good, text: t, at: nowIso() });
  const body = { menu: () => html`<${Menu} set=${set}/>`, water: () => html`<${Water} close=${close}/>`, read: () => html`<${Read} close=${close} book=${s.book}/>`,
    good: () => html`<${Text} close=${close} label="What went well?" button="Save" place="Even something small" save=${moment(true)}/>`, bad: () => html`<${Text} close=${close} label="What went wrong?" button="Save" place="Write it down, look at it tonight" save=${moment(false)}/>`, todo: () => html`<${Text} close=${close} label="What needs doing?" button="Add to-do" place="Fix the bed corner" save=${t => add('todo', { title: t })}/>`,
    wish: () => html`<${Text} close=${close} label="What do you want to buy?" button="Add" place="New headphones" save=${t => add('wish', { title: t })}/>`,
    fun: () => html`<${Text} close=${close} label="What sounds fun?" button="Add idea" place="Go bowling" save=${t => add('fun', { title: t, icon: 'confetti', order: list('fun').length })}/>` }[s.kind]();
  return html`<${Sheet} key=${s.kind} title=${TITLES[s.kind]} onClose=${close}>${body}</${Sheet}>`;
}
