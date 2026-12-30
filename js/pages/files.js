import { html, useState, Icon, Card, Page, Sheet, Empty, Bars, Donut, Meter, ago, buzz, go, dayDate } from '../ui.js';
import { useStore, list, feed } from '../store.js';
import { dayKey, lastDays, daysBetween } from '../logic.js';
import { startInfo } from '../data.js';

/** What google.js calls a file: [icon, word, color] */
const TYPES = { doc: ['notebook', 'Doc', 'blue'], sheet: ['chart-bar', 'Sheet', 'green'], slides: ['chart-line', 'Slides', 'gold'], form: ['list-checks', 'Form', 'violet'], pdf: ['newspaper', 'PDF', 'red'], image: ['image', 'Image', 'pink'], video: ['film-slate', 'Video', 'orange'], audio: ['music-notes', 'Audio', 'cyan'], file: ['archive', 'Other', 'lime'] };
const typeOf = f => TYPES[f.type] || TYPES.file, dayOf = iso => dayKey(new Date(iso));
/** History from before the start day is not shown once that day has arrived. */
const counts = day => { const s = startInfo(); return s.before || day >= s.start; };
const STALE = 3 * 36e5; // it updates every hour, so three missed updates means something stopped

const Out = ({ href, cls = '', children }) => html`<a class=${'row ' + cls} href=${href} target="_blank" rel="noopener noreferrer" onClick=${buzz}>${children}</a>`;
const NoteRow = ({ n, onOpen }) => html`<button class="row fl-open c-gold" onClick=${() => { buzz(); onOpen(n); }}><span class="dot"><${Icon} n="note-pencil" fill/></span><div><b>${n.title || 'Untitled note'}</b><small class="fl-cut">${(n.text || '').slice(0, 160) || 'Empty note'}</small></div>${n.day && html`<span class="end">${dayDate(n.day)}</span>`}</button>`;
const FileRow = ({ f }) => { const [icon, word, c] = typeOf(f); return html`<${Out} href=${f.link} cls=${'c-' + c}><span class="dot"><${Icon} n=${icon} fill/></span><div><b>${f.title}</b><small>${word}, changed ${ago(f.modified)}</small></div>${f.starred && html`<span role="img" aria-label="Starred"><${Icon} n="star" fill size=${15} cls="star"/></span>`}</${Out}>`; };
const MailRow = ({ m }) => html`<${Out} href=${m.link} cls=${'fl-mail c-cyan' + (m.unread ? ' fl-new' : '')}><div><b>${m.from}</b><small class="fl-cut">${m.subject}</small></div><span class="end" aria-label=${`${dayDate(dayOf(m.date))}${m.unread ? ', unread' : ''}`}>${dayDate(dayOf(m.date))}</span></${Out}>`;
const VideoRow = ({ v }) => html`<${Out} href=${v.link} cls="fl-mail c-red"><div><b>${v.title}</b><small class="fl-cut">${[v.channel, v.seconds && length(v.seconds)].filter(Boolean).join(', ')}</small></div><span class="end">${dayDate(dayOf(v.liked))}</span></${Out}>`;
const length = s => { const p = n => String(n).padStart(2, '0'), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? `${h}:${p(m)}:${p(s % 60)}` : `${m}:${p(s % 60)}`; };

// Stores do not always say a parcel arrived, so "on its way" ends by itself: 2 days after "out for delivery", 10 after "shipped".
const moving = d => d.status !== 'delivered' && daysBetween(d.day, dayKey()) <= (d.status === 'out' ? 2 : 10);
const parcels = () => { const rank = d => !moving(d) ? 2 : d.status === 'out' ? 0 : 1; return (feed('google')?.data?.deliveries || []).filter(d => moving(d) || counts(d.day)).sort((a, b) => rank(a) - rank(b) || b.day.localeCompare(a.day)); };
const parcelWord = d => d.status === 'delivered' ? 'Delivered' : !moving(d) ? 'Shipped, no news since' : d.status === 'out' ? 'Out for delivery' : 'On its way';
const ParcelRow = ({ d }) => html`<${Out} href=${d.link} cls=${moving(d) ? 'c-orange' : 'c-green fl-done'}><span class="dot"><${Icon} n=${d.status === 'delivered' ? 'check' : 'shopping-bag'} fill/></span><div><b>${d.store}</b><small>${parcelWord(d)}</small></div><span class="end">${dayDate(d.day)}</span></${Out}>`;
const parcelRows = l => l.map(d => html`<${ParcelRow} key=${d.link + d.store + d.day} d=${d}/>`);
/** For Home: what is on its way, or nothing at all */
export function DeliveriesCard() { useStore(); const l = parcels().filter(moving); return l.length ? html`<${Card} cls="fl" title=${`Packages on the way, ${l.length}`} icon="shopping-bag" c="orange" action="All" onAction=${() => go('files')}>${parcelRows(l.slice(0, 3))}</${Card}>` : null; }

/** A card that shows the first few rows, then all of them */
function Rows({ title, icon, c, rows, first, none, cls = '' }) {
  const [all, set] = useState(false);
  return html`<${Card} cls=${'fl ' + cls} title=${title} icon=${icon} c=${c}>${rows.length ? all ? rows : rows.slice(0, first) : none}${rows.length > first && html`<button class="link fl-more" aria-expanded=${all} onClick=${() => { buzz(); set(!all); }}>${all ? 'Show fewer' : `Show all ${rows.length}`}</button>`}</${Card}>`;
}

export default function Files() {
  useStore(); const [q, setQ] = useState(''), [open, setOpen] = useState(null);
  const g = feed('google'), drive = g?.data?.drive || [], threads = g?.data?.mail?.threads || [], unread = g?.data?.mail?.unread, notes = list('note').sort((a, b) => (b.day || '').localeCompare(a.day || ''));
  const term = q.trim().toLowerCase(), has = (...s) => s.join(' ').toLowerCase().includes(term);
  const boxes = parcels(), onWay = boxes.filter(moving).length, tube = g?.data?.youtube, liked = (tube?.liked || []).filter(v => counts(dayOf(v.liked))), subs = tube?.subs || [];
  const channels = Object.entries(liked.reduce((o, v) => { if (v.channel) o[v.channel] = (o[v.channel] || 0) + 1; return o; }, Object.create(null))).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const videoRows = l => l.map(v => html`<${VideoRow} key=${v.link} v=${v}/>`);
  const days = lastDays(dayKey(), 7).filter(counts), perDay = keys => days.map(d => keys.filter(k => k === d).length);
  const fileDays = perDay(drive.map(f => dayOf(f.modified))), week = fileDays.reduce((a, b) => a + b, 0);
  const kinds = Object.entries(TYPES).map(([k, [, label, c]]) => ({ label, color: `var(--${c})`, value: drive.filter(f => typeOf(f) === TYPES[k]).length })).filter(p => p.value);
  const late = g?.data && (g.error || Date.now() - new Date(g.fetched_at) > STALE);
  const noteRows = l => l.map(n => html`<${NoteRow} key=${n.id} n=${n} onOpen=${setOpen}/>`), fileRows = l => l.map(f => html`<${FileRow} key=${f.link} f=${f}/>`), mailRows = l => l.map(m => html`<${MailRow} key=${m.link} m=${m}/>`);
  const found = term ? [['Notes', 'note-pencil', 'gold', noteRows(notes.filter(n => has(n.title, n.text)))], ['Drive files', 'cloud-check', 'blue', fileRows(drive.filter(f => has(f.title, typeOf(f)[1])))], ['Mail', 'chat-circle', 'cyan', mailRows(threads.filter(m => has(m.from, m.subject)))], ['Deliveries', 'shopping-bag', 'orange', parcelRows(boxes.filter(d => has(d.store, parcelWord(d))))], ['YouTube likes', 'film-slate', 'red', videoRows(liked.filter(v => has(v.title, v.channel)))]].filter(s => s[3].length) : [];
  const connect = html`<${Empty} icon="cloud-slash" text=${g?.error || 'Google is not connected yet.'} action="Connect Google" onAction=${() => go('settings/google')}/>`;
  const deliveries = html`<${Rows} key="parcels" cls="third" title=${onWay ? `Deliveries, ${onWay} on the way` : 'Deliveries'} icon="shopping-bag" c="orange" first=${4} rows=${parcelRows(boxes)} none=${html`<p class="quiet">No shipping mail in 21 days.</p>`}/>`;
  return html`<${Page} title="Notes and files" sub=${g?.data ? `Google updated ${ago(g.fetched_at)}` : 'Google is not connected'} back="more">
    <input class="wide" type="search" aria-label="Search notes, files, mail and videos" placeholder="Search notes, files, mail, videos" value=${q} onInput=${e => setQ(e.target.value)}/>
    ${late && html`<p class="quiet wide">${g.error || 'Google has stopped updating.'} <a href="#/settings/google">Check the connection</a></p>`}
    ${term ? found.length ? found.map(([t, icon, c, rows]) => html`<${Rows} key=${t + term} title=${`${t}, ${rows.length}`} icon=${icon} c=${c} rows=${rows} first=${12}/>`) : html`<${Card} cls="wide"><p class="quiet">Nothing matches "${q.trim()}".</p></${Card}>` : html`
      ${g?.data && html`<${Card} half cls="third" title="Unread mail" icon="chat-circle" c="cyan">${unread == null ? html`<p class="quiet">Gmail has not sent a count.</p>` : html`<div class="big">${unread}<small> in your Primary inbox</small></div>`}</${Card}>
      <${Card} half cls="third" title="Drive files changed" icon="trend-up" c="blue"><div class="big">${week}<small> in 7 days</small></div><${Bars} height=${54} label="Files changed per day" rest="Per day" bars=${days.map((d, i) => ({ label: +d.slice(8), full: dayDate(d), value: fileDays[i], hi: i === days.length - 1 }))}/></${Card}>
      ${kinds.length > 0 && html`<${Card} cls="third" title="Recent Drive files by kind" icon="chart-donut" c="violet"><div class="fl-kinds"><${Donut} size=${92} parts=${kinds} center=${drive.length} sub="files" label="Files by kind"/><div class="legend">${kinds.map(k => html`<span key=${k.label}><i style=${`background:${k.color}`}></i>${k.label} ${k.value}</span>`)}</div></div></${Card}>`}`}
      ${g?.data && onWay > 0 && deliveries}
      <${Rows} cls=${g?.data ? 'third' : ''} title=${notes.length ? `Notes, ${notes.length}` : 'Notes'} icon="note-pencil" c="gold" first=${4} rows=${noteRows(notes)} none=${html`<${Empty} icon="note-pencil" text="No notes here yet. Your iPhone can send them." action="Set up notes" onAction=${() => go('settings/notes')}/>`}/>
      ${!g?.data ? html`<${Card} title="Drive and mail" icon="cloud-check" c="blue">${connect}</${Card}>` : html`<${Rows} cls="third" title="Recent important mail" icon="chat-circle" c="cyan" first=${4} rows=${mailRows(threads)} none=${html`<p class="quiet">No Primary, important or starred mail in 14 days.</p>`}/>
      <${Rows} cls="third" title="Recent Drive files" icon="cloud-check" c="blue" first=${4} rows=${fileRows(drive)} none=${html`<p class="quiet">No files in this Drive yet.</p>`}/>
      ${!onWay && deliveries}
      <${Rows} cls="third" title="Videos you liked on YouTube" icon="film-slate" c="red" first=${4} rows=${videoRows(liked)} none=${html`<p class="quiet">${tube?.liked?.length ? `No liked videos since ${dayDate(startInfo().start)}.` : tube ? 'No liked videos on this account. They may be under another Google account or a brand channel.' : 'YouTube has not answered yet.'}</p>`}/>
      ${(channels.length > 0 || subs.length > 0) && html`<${Card} cls="third" title=${channels.length ? 'Channels you liked most' : 'Your YouTube channels'} icon="heart" c="red">${channels.map(([name, n]) => html`<div class="fl-chan" key=${name}><span>${name}</span><b>${n}</b><${Meter} value=${n} max=${channels[0][1]} label=${name}/></div>`)}${channels.length > 0 && html`<p class="quiet">Videos liked per channel, out of ${liked.length}</p>`}${subs.length > 0 && html`<p class="quiet fl-subs"><b>${tube.subCount ?? subs.length} subscriptions</b>, like ${subs.slice(0, 5).join(', ')}</p>`}</${Card}>`}`}`}
    ${open && html`<${Sheet} title=${open.title || 'Untitled note'} onClose=${() => setOpen(null)}><p class="quiet">${[open.source === 'manual' ? 'Typed in HQ' : 'Apple Notes', open.day && dayDate(open.day)].filter(Boolean).join(', ')}</p><p class="notes fl-note">${open.text || 'This note has no text.'}</p></${Sheet}>`}
  </${Page}>`;
}
