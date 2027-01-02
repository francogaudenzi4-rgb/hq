// Things he wants to buy.
import { QuoteLine } from '../parts.js';
import { html, useState, useEditing, Icon, Card, Page, toast, buzz, burst, dayDate } from '../ui.js';
import { useStore, list, add, patch, remove } from '../store.js'; import { dayKey } from '../logic.js';
export default function Wishlist() {
  useStore(); const editing=useEditing(); const [t, set] = useState(''), all = list('wish').sort((a, b) => (a.created || '') < (b.created || '') ? 1 : -1), open = all.filter(w => !w.done), got = all.filter(w => w.done).sort((a, b) => a.doneDay < b.doneDay ? 1 : -1);
  const save = e => { e.preventDefault(); const title = t.trim(); if (!title) return; set(''); if (open.some(w => w.title.toLowerCase() === title.toLowerCase())) return toast('Already on your list'); buzz(); const id = add('wish', { title }); toast('Added', () => remove(id)); };
  const flip = (w, el) => { buzz(); if (!w.done) burst(el); patch(w.id, w.done ? { done: false, doneDay: null } : { done: true, doneDay: dayKey() }); };
  const row = w => html`<div class="row" key=${w.id}><button class="icon-btn" aria-label=${w.done ? `Put ${w.title} back` : `Bought ${w.title}`} onClick=${e => flip(w, e.currentTarget)}><${Icon} n=${w.done ? 'check-circle' : 'circle'} fill=${w.done} size=${24}/></button><div style=${w.done ? 'opacity:.55' : ''}>${editing ? html`<input aria-label="Item name" value=${w.title} onChange=${e=>{ const title=e.target.value.trim(); if(title && title!==w.title) patch(w.id,{title}); else e.target.value=w.title; }}/>` : html`<b>${w.title}</b>`}${w.done && html`<small>${dayDate(w.doneDay)}</small>`}</div><button class="icon-btn end" aria-label=${`Remove ${w.title}`} onClick=${() => { buzz(); toast('Removed', remove(w.id)); }}><${Icon} n="x" size=${15}/></button></div>`;
  return html`<${Page} title="Wish list" editable back="more"><${Card} cls="wide" c="pink" title=${`To buy, ${open.length}`} icon="gift"><form style="display:flex;gap:8px;margin-bottom:8px" onSubmit=${save}><input placeholder="Add something" aria-label="Something you want to buy" value=${t} onInput=${e => set(e.target.value)}/><button class="btn soft" style="width:auto" disabled=${!t.trim()}>Add</button></form>${open.map(row)}</${Card}>
    ${got.length > 0 && html`<${Card} cls="wide" c="green" title="Bought" icon="check-circle">${got.map(row)}</${Card}>`}<${QuoteLine} place="wishlist"/></${Page}>`;
}
