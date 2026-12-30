import { html, useState, Icon, Card, Seg, Field, Page, Sheet, LineChart, toast, buzz, shortDate, num } from '../ui.js';
import { useStore, list, put, remove } from '../store.js';
import { dayKey, lastDays, toDate, avg } from '../logic.js';
import { openLog } from '../log.js';
import { monthBack } from '../people-logic.js';
import { Moods } from './today.js';

const FEEL = [['smiley-sad', 'Rough'], ['smiley-nervous', 'Low'], ['smiley-meh', 'Okay'], ['smiley', 'Good'], ['smiley-wink', 'Great']];
const ENERGY = [['battery-low', 'Drained'], ['battery-low', 'Tired'], ['battery-high', 'Steady'], ['lightning', 'Fresh'], ['fire', 'Charged']];
const longDate = key => toDate(key).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });

function EntrySheet({ entry, onClose }) {
  const { id, ...old } = entry, kind = id.split(':')[0]; const [f, set] = useState(old);
  const save = e => { e.preventDefault(); put(kind, id, kind === 'moment' ? { ...f, text: f.text.trim() } : f); buzz(); toast('Saved', () => put(kind, id, old)); onClose(); };
  return html`<${Sheet} title=${kind === 'moment' ? 'Edit entry' : f.part === 'am' ? 'Morning check-in' : 'Night check-in'} onClose=${onClose}><form class="form" onSubmit=${save}>
    ${kind === 'moment' ? html`<${Seg} label="Good or bad" options=${[[true, 'Good'], [false, 'Bad']]} value=${f.good} onChange=${good => set({ ...f, good })}/><${Field} label="What happened"><textarea required value=${f.text} onInput=${e => set({ ...f, text: e.target.value })}></textarea></${Field}>`
      : html`<${Moods} label="How it was" set=${FEEL} value=${f.feel} onPick=${feel => set({ ...f, feel })}/><${Moods} label="Energy" set=${ENERGY} value=${f.energy} onPick=${energy => set({ ...f, energy })}/><${Field} label="Note"><textarea value=${f.note || ''} onInput=${e => set({ ...f, note: e.target.value })}></textarea></${Field}>`}
    <button class="btn" disabled=${kind === 'moment' && !f.text.trim()}>Save</button>
    <button type="button" class="btn bad" onClick=${() => { onClose(); toast('Deleted', remove(id)); }}><${Icon} n="trash" size=${18}/>Delete</button></form></${Sheet}>`;
}

const Entries = ({ moments, checks, onEdit }) => html`${checks.map(c => html`<button class="row" key=${c.id} onClick=${() => onEdit(c)}><${Icon} n=${c.part === 'am' ? 'sun-horizon' : 'moon-stars'} fill/><div><b>${c.part === 'am' ? 'Morning' : 'Night'}: ${[FEEL[c.feel - 1]?.[1], ENERGY[c.energy - 1]?.[1]].filter(Boolean).join(', ') || 'check-in'}</b>${c.note && html`<small>${c.note}</small>`}</div></button>`)}
  ${moments.map(m => html`<button class="row" key=${m.id} onClick=${() => onEdit(m)}><${Icon} n=${m.good ? 'thumbs-up' : 'thumbs-down'} fill cls=${m.good ? 'up' : 'down'}/><div>${m.text}</div></button>`)}`;

export default function Journal() {
  useStore(); const [filter, setFilter] = useState('all'), [shown, setShown] = useState(14), [edit, setEdit] = useState(null);
  const today = dayKey(), moments = list('moment').sort((a, b) => a.at < b.at ? -1 : 1), checks = list('checkin').sort((a, b) => a.part < b.part ? -1 : 1);
  const of = day => ({ moments: moments.filter(m => m.day === day && (filter === 'all' || m.good === (filter === 'good'))), checks: filter === 'all' ? checks.filter(c => c.day === day) : [] });
  const days = [...new Set([...moments, ...checks].map(x => x.day))].filter(d => d < today).sort().reverse().map(d => ({ d, ...of(d) })).filter(x => x.moments.length || x.checks.length);
  const now = of(today), then = monthBack(today), before = of(then);
  const series = k => lastDays(today, 30).map(d => { const v = checks.filter(c => c.day === d && c[k] != null).map(c => c[k]); return { x: shortDate(d), y: v.length ? avg(v) : null }; });
  return html`<${Page} title="Journal" back="more">
    <div class="wide"><${Seg} label="Show" options=${[['all', 'All'], ['good', 'Good'], ['bad', 'Bad']]} value=${filter} onChange=${setFilter}/></div>
    <${Card} title="Today" icon="notebook" cls="wide"><${Entries} ...${now} onEdit=${setEdit}/>${!now.moments.length && !now.checks.length && html`<p class="quiet">Nothing written yet today. Even something small counts.</p>`}
      <div class="split" style="margin-top:12px"><button class="btn soft" onClick=${() => openLog('good')}><${Icon} n="thumbs-up" fill size=${18}/>Good</button><button class="btn soft" onClick=${() => openLog('bad')}><${Icon} n="thumbs-down" fill size=${18}/>Bad</button></div></${Card}>
    <${Card} title="Mood, 30 days" icon="smiley"><${LineChart} label="Mood" points=${series('feel')} format=${v => `${num(v, 1)} of 5`}/></${Card}>
    <${Card} title="Energy, 30 days" icon="lightning"><${LineChart} label="Energy" points=${series('energy')} format=${v => `${num(v, 1)} of 5`}/></${Card}>
    ${(before.moments.length > 0 || before.checks.length > 0) && html`<${Card} title="Last month on this day" icon="clock"><p class="quiet">${longDate(then)}</p><${Entries} ...${before} onEdit=${setEdit}/></${Card}>`}
    ${days.slice(0, shown).map(x => html`<${Card} key=${x.d} title=${longDate(x.d)}><${Entries} moments=${x.moments} checks=${x.checks} onEdit=${setEdit}/></${Card}>`)}
    ${days.length > shown && html`<button class="btn soft wide" onClick=${() => setShown(shown + 30)}>Show older days</button>`}
  </${Page}>${edit && html`<${EntrySheet} key=${edit.id} entry=${edit} onClose=${() => setEdit(null)}/>`}`;
}
