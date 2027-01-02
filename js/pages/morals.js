import { trendRows } from '../trends.js';
import { QuoteLine } from '../parts.js';
import { html, useState, useEffect, Icon, Page, Card, useEditing, buzz, toast } from '../ui.js';
import { useStore, list, add, patch, remove } from '../store.js';

export default function Morals() {
  useStore();
  const editing = useEditing(), [text, set] = useState(''), [id, select] = useState(null);
  const values = list('moral').sort((a, b) => (b.created || '').localeCompare(a.created || ''));
  const reset = () => { set(''); select(null); };
  const stale = id && (!editing || !values.some(m => m.id === id));
  useEffect(() => { if (stale) reset(); }, [stale]);
  const save = e => {
    e.preventDefault();
    const title = text.trim();
    if (!title || stale) return;
    buzz();
    if (values.some(m => m.id !== id && m.title.toLowerCase() === title.toLowerCase())) return toast('Already saved');
    if (id) patch(id, { title });
    else add('moral', { title });
    reset();
  };
  const ratings = trendRows(null, ['confidenceToday', 'livedValues'], "Living your morals", "pink", 1);
  return html`<${Page} title="Morals" editable back="more">
    <${Card} title="My values" icon="heart" c="pink" cls="wide">
      <form onSubmit=${save} style="display:flex;gap:8px">
        <input aria-label="Value" placeholder="What matters to you?" value=${text} onInput=${e => set(e.target.value)}/>
        <button class="btn soft" style="width:auto" disabled=${!text.trim()}>${id ? 'Save' : 'Add'}</button>
        ${id && html`<button class="icon-btn" type="button" aria-label="Cancel" onClick=${reset}><${Icon} n="x"/></button>`}
      </form>
      ${values.map(m => html`<div class="row" key=${m.id}><div style="overflow-wrap:anywhere"><b>${m.title}</b></div>
        ${editing && html`<button class="icon-btn end" aria-label=${'Edit ' + m.title} onClick=${() => { buzz(); select(m.id); set(m.title); }}><${Icon} n="pencil-simple"/></button>
        <button class="icon-btn" aria-label=${'Remove ' + m.title} onClick=${() => { buzz(); if (id === m.id) reset(); toast('Removed', remove(m.id)); }}><${Icon} n="x"/></button>`}
      </div>`)}
    </${Card}>
  ${ratings[0]}<${QuoteLine} place="morals"/></${Page}>`;
}
