// Quick-log sheets, opened from the + button or any page with openLog('water').
import { html, useState, Icon, Sheet, Field, toast, buzz, num, go } from './ui.js';
import { list, get, add, put, patch, remove, settings, useStore } from './store.js';
import { dayKey, checkId } from './logic.js'; import { progress } from './data.js';
let open = () => {}; export const openLog = (kind = 'menu', props) => open({ kind, ...props });
// A habit linked to weight or exercise ticks itself.
const autoTick = kind => { const day = dayKey(), p = progress(day); return p.due.filter(h => h.auto === kind && !p.done.includes(h)).map(h => put('check', checkId(day, h.id), { day, habit: h.id, at: nowIso(), auto: true })); };
const nowIso = () => new Date().toISOString();
export function logWater(oz, name) { const id = add('water', { day: dayKey(), oz, at: nowIso() }); buzz(); toast(`${name || 'Water'}, ${oz} oz`, () => remove(id)); }

const MENU = [['water', 'drop', 'Water'], ['workout', 'person-simple-run', 'Exercise'], ['weight', 'scales', 'Weight'], ['good', 'thumbs-up', 'Good thing'], ['bad', 'thumbs-down', 'Bad thing'], ['todo', 'list-checks', 'To-do'], ['spend', 'receipt', 'Spent'], ['read', 'book-open', 'Pages read'], ['food', 'bowl-food', 'Food']];
function Menu({ set }) { return html`<div class="tiles">${MENU.map(([k, i, t]) => html`<button class="tile" onClick=${() => set({ kind: k })}><${Icon} n=${i} fill size=${28}/>${t}</button>`)}</div>`; }
function Water({ close }) {
  const btns = list('waterbtn').sort((a, b) => a.order - b.order); const [oz, setOz] = useState('');
  return html`<div class="chips">${btns.map(b => html`<button class="chip" onClick=${() => { logWater(b.oz, b.name); close(); }}><${Icon} n=${b.icon || 'drop'} fill size=${18}/>${b.name} ${b.oz} oz</button>`)}</div>
    <form class="form" onSubmit=${e => { e.preventDefault(); if (+oz > 0) { logWater(+oz); close(); } }}><${Field} label="Other amount (oz)"><input type="number" inputmode="decimal" min="1" max="200" step="any" value=${oz} onInput=${e => setOz(e.target.value)}/></${Field}><button class="btn" disabled=${!(+oz > 0)}>Add water</button></form>
    <button class="link" onClick=${() => { close(); go('health'); }}>Edit these buttons</button>`;
}
function Workout({ close }) {
  const [type, setType] = useState('Run'), [min, setMin] = useState('30'), [mi, setMi] = useState('');
  const T = [['Run', 'person-simple-run'], ['Tennis', 'tennis-ball'], ['Basketball', 'basketball'], ['Weights', 'barbell'], ['Golf', 'golf'], ['Walk', 'person-simple-walk'], ['Bike', 'bicycle'], ['Other', 'lightning']];
  return html`<div class="chips" role="group" aria-label="Exercise">${T.map(([t, i]) => html`<button class="chip" aria-pressed=${t === type} onClick=${() => setType(t)}><${Icon} n=${i} fill size=${18}/>${t}</button>`)}</div>
    <form class="form" onSubmit=${e => { e.preventDefault(); const id = add('workout', { day: dayKey(), type, minutes: +min, ...(+mi > 0 ? { miles: +mi } : {}), source: 'manual', start: nowIso() }); const ticked = autoTick('workout'); buzz(); toast(`${type} logged`, () => [id, ...ticked].forEach(remove)); close(); }}>
      <div class="split"><${Field} label="Minutes"><input type="number" inputmode="numeric" min="1" max="900" required value=${min} onInput=${e => setMin(e.target.value)}/></${Field}>${['Run', 'Walk', 'Bike'].includes(type) && html`<${Field} label="Miles"><input type="number" inputmode="decimal" min="0" step="any" value=${mi} onInput=${e => setMi(e.target.value)}/></${Field}>`}</div><button class="btn">Log ${type.toLowerCase()}</button></form>`;
}
function Weight({ close }) {
  const last = list('weight').sort((a, b) => a.day < b.day ? 1 : -1)[0]; const [lb, setLb] = useState(last?.lb ?? '');
  const step = d => setLb(v => Math.round((+v + d) * 10) / 10);
  return html`<form class="form" onSubmit=${e => { e.preventDefault(); const day = dayKey(), id = 'weight:' + day, old = get(id); put('weight', id, { day, lb: +lb, source: 'manual' }); const ticked = autoTick('weight'); buzz(); toast(`${num(+lb, 1)} lb saved`, () => { old ? put('weight', id, old) : remove(id); ticked.forEach(remove); }); close(); }}>
    <div style="display:flex;gap:10px;align-items:center"><button type="button" class="icon-btn" aria-label="Less" onClick=${() => step(-.2)}><${Icon} n="minus"/></button><input aria-label="Weight in pounds" style="text-align:center;font-size:30px;font-weight:680" type="number" inputmode="decimal" min="50" max="600" step="any" required value=${lb} onInput=${e => setLb(e.target.value)}/><button type="button" class="icon-btn" aria-label="More" onClick=${() => step(.2)}><${Icon} n="plus"/></button></div><button class="btn">Save weight</button></form>`;
}
function Text({ close, label, button, place, save }) { const [t, set] = useState(''); return html`<form class="form" onSubmit=${e => { e.preventDefault(); if (!t.trim()) return; const id = save(t.trim()); buzz(); toast('Saved', () => remove(id)); close(); }}><${Field} label=${label}><textarea autofocus placeholder=${place} value=${t} onInput=${e => set(e.target.value)}></textarea></${Field}><button class="btn" disabled=${!t.trim()}>${button}</button></form>`; }
export const CATS = [['Food', 'fork-knife'], ['Transport', 'car'], ['Fun', 'game-controller'], ['Shopping', 'shopping-bag'], ['Friends', 'users'], ['Gifts', 'gift'], ['Home', 'house'], ['School', 'graduation-cap'], ['Subscriptions', 'arrows-clockwise'], ['Other', 'dots-three']];
function Spend({ close }) {
  const [amt, setAmt] = useState(''), [cat, setCat] = useState('Food'), [note, setNote] = useState('');
  return html`<form class="form" onSubmit=${e => { e.preventDefault(); const id = add('txn', { day: dayKey(), amount: +amt, category: cat, note: note.trim(), source: 'manual' }); buzz(); toast('Spending saved', () => remove(id)); close(); }}><${Field} label="Amount"><input autofocus type="number" inputmode="decimal" min="0.01" step="0.01" required placeholder="0.00" value=${amt} onInput=${e => setAmt(e.target.value)}/></${Field}>
    <div class="chips" role="group" aria-label="Category">${CATS.map(([c, i]) => html`<button type="button" class="chip" aria-pressed=${c === cat} onClick=${() => setCat(c)}><${Icon} n=${i} fill size=${18}/>${c}</button>`)}</div><${Field} label="Note (optional)"><input value=${note} onInput=${e => setNote(e.target.value)}/></${Field}><button class="btn" disabled=${!(+amt > 0)}>Save</button></form>`;
}
function Read({ close, book: bookId }) {
  const books = list('book').filter(b => !b.doneDay), book = books.find(b => b.id === bookId) || books[0]; const [p, set] = useState(book?.page ?? '');
  if (!book) return html`<p>No book in progress.</p><button class="btn" onClick=${() => { close(); go('fun'); }}>Add a book</button>`;
  return html`<form class="form" onSubmit=${e => { e.preventDefault(); const to = +p, from = book.page || 0; if (to > from) add('readlog', { day: dayKey(), book: book.id, from, to }); patch(book.id, { page: to, ...(book.pages && to >= book.pages ? { doneDay: dayKey() } : {}) }); buzz(); toast(to > from ? `${to - from} ${to - from === 1 ? 'page' : 'pages'} read` : 'Page saved'); close(); }}><p><b>${book.title}</b><br/><small>You were on page ${book.page || 0}${book.pages ? ` of ${book.pages}` : ''}.</small></p><${Field} label="I'm now on page"><input autofocus type="number" inputmode="numeric" min="0" max=${book.pages || 9999} required value=${p} onInput=${e => set(e.target.value)}/></${Field}><button class="btn">Save page</button></form>`;
}
function Food({ close }) {
  const id = 'nutrition:' + dayKey(), old = get(id) || {}; const [f, set] = useState({ calories: old.calories ?? '', protein: old.protein ?? '', carbs: old.carbs ?? '', fat: old.fat ?? '' });
  const I = (k, l, req) => html`<${Field} label=${l}><input type="number" inputmode="numeric" min="0" max="20000" required=${req} value=${f[k]} onInput=${e => set({ ...f, [k]: e.target.value })}/></${Field}>`;
  return html`<form class="form" onSubmit=${e => { e.preventDefault(); const d = { day: dayKey(), source: 'manual' }; for (const k in f) if (f[k] !== '') d[k] = +f[k]; put('nutrition', id, d); buzz(); toast('Food saved'); close(); }}><p class="quiet">Today's totals so far.</p>${I('calories', 'Calories', true)}<div class="split">${I('protein', 'Protein (g)')}${I('carbs', 'Carbs (g)')}</div>${I('fat', 'Fat (g)')}<button class="btn">Save food</button></form>`;
}
const TITLES = { menu: 'Log something', water: 'Water', workout: 'Exercise', weight: 'Weight', good: 'Good thing', bad: 'Bad thing', todo: 'To-do', spend: 'Spent', read: 'Pages read', food: 'Food today' };
export function LogHost() {
  useStore(); const [s, set] = useState(null); open = set; if (!s) return null; const close = () => set(null);
  const moment = good => t => add('moment', { day: dayKey(), good, text: t, at: nowIso() });
  const body = { menu: () => html`<${Menu} set=${set}/>`, water: () => html`<${Water} close=${close}/>`, workout: () => html`<${Workout} close=${close}/>`, weight: () => html`<${Weight} close=${close}/>`, spend: () => html`<${Spend} close=${close}/>`, read: () => html`<${Read} close=${close} book=${s.book}/>`, food: () => html`<${Food} close=${close}/>`,
    good: () => html`<${Text} close=${close} label="What went well?" button="Save" place="Even something small" save=${moment(true)}/>`, bad: () => html`<${Text} close=${close} label="What went wrong?" button="Save" place="Write it down, look at it tonight" save=${moment(false)}/>`, todo: () => html`<${Text} close=${close} label="What needs doing?" button="Add to-do" place="Fix the bed corner" save=${t => add('todo', { title: t })}/>` }[s.kind]();
  return html`<${Sheet} key=${s.kind} title=${TITLES[s.kind]} onClose=${close}>${body}</${Sheet}>`;
}
