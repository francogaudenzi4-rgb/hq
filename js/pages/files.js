import { QuoteLine } from '../parts.js';
import { html, useState, Icon, Card, Page, Sheet, Empty, Meter, Synced, buzz, go, dayDate } from '../ui.js';
import { useStore, list, feed, syncedAt } from '../store.js';
import { dayKey, daysBetween } from '../logic.js';
import { startInfo } from '../data.js';

const dayOf = iso => dayKey(new Date(iso));
/** History from before the start day is not shown once that day has arrived. */
const counts = day => { const s = startInfo(); return s.before || day >= s.start; };
const STALE = 3 * 36e5; // it updates every hour, so three missed updates means something stopped

const Out = ({ href, cls = '', children }) => html`<a class=${'row ' + cls} href=${href} target="_blank" rel="noopener noreferrer" onClick=${buzz}>${children}</a>`;
const NoteRow = ({ n, onOpen }) => html`<button class="row fl-open c-gold" onClick=${() => { buzz(); onOpen(n); }}><span class="dot"><${Icon} n="note-pencil" fill/></span><div><b>${n.title || 'Untitled note'}</b><small class="fl-cut">${(n.text || '').slice(0, 160) || 'Empty note'}</small></div>${n.day && html`<span class="end">${dayDate(n.day)}</span>`}</button>`;
const MailRow = ({ m }) => html`<${Out} href=${m.link} cls=${'fl-mail c-cyan' + (m.unread ? ' fl-new' : '')}><div><b>${m.from}</b><small class="fl-cut">${m.subject}</small></div><span class="end" aria-label=${`${dayDate(dayOf(m.date))}${m.unread ? ', unread' : ''}`}>${dayDate(dayOf(m.date))}</span></${Out}>`;
const VideoRow = ({ v }) => html`<${Out} href=${v.link} cls="fl-mail c-red"><div><b>${v.title}</b><small class="fl-cut">${[v.channel, v.seconds && length(v.seconds)].filter(Boolean).join(', ')}</small></div><span class="end">${dayDate(dayOf(v.liked))}</span></${Out}>`;
const length = s => { const p = n => String(n).padStart(2, '0'), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? `${h}:${p(m)}:${p(s % 60)}` : `${m}:${p(s % 60)}`; };

// Stores do not always say a parcel arrived, so "on its way" ends by itself: 2 days after "out for delivery", 10 after "shipped".
const moving = d => d.status !== 'delivered' && daysBetween(d.day, dayKey()) <= (d.status === 'out' ? 2 : 10);
const parcels = () => { const rank = d => !moving(d) ? 2 : d.status === 'out' ? 0 : 1; return (feed('google')?.data?.deliveries || []).filter(d => moving(d) || counts(d.day)).sort((a, b) => rank(a) - rank(b) || b.day.localeCompare(a.day)); };
const parcelWord = d => d.status === 'delivered' ? 'Delivered' : !moving(d) ? 'Shipped, no news' : d.status === 'out' ? 'Out for delivery' : 'On its way';
const ParcelRow = ({ d }) => html`<${Out} href=${d.link} cls=${moving(d) ? 'c-orange' : 'c-green fl-done'}><span class="dot"><${Icon} n=${d.status === 'delivered' ? 'check' : 'shopping-bag'} fill/></span><div><b>${d.store}</b><small>${parcelWord(d)}</small></div><span class="end">${dayDate(d.day)}</span></${Out}>`;
const parcelRows = l => l.map(d => html`<${ParcelRow} key=${d.link + d.store + d.day} d=${d}/>`);
/** For Home: what is on its way, or nothing at all */
export function DeliveriesCard() { useStore(); const l = parcels().filter(moving); return l.length ? html`<${Card} cls="fl" title=${`Packages coming, ${l.length}`} icon="shopping-bag" c="orange" action="All" onAction=${() => go('files')}>${parcelRows(l.slice(0, 3))}</${Card}>` : null; }

/** A card that shows the first few rows, then all of them */
function Rows({ title, icon, c, rows, first, none, cls = '', synced }) {
  const [all, set] = useState(false);
  return html`<${Card} cls=${'fl ' + cls} title=${title} icon=${icon} c=${c}><${Synced} at=${synced}/>${rows.length ? all ? rows : rows.slice(0, first) : none}${rows.length > first && html`<button class="link fl-more" aria-expanded=${all} onClick=${() => { buzz(); set(!all); }}>${all ? 'Show fewer' : `Show all ${rows.length}`}</button>`}</${Card}>`;
}

export default function Files() {
  useStore(); const [open, setOpen] = useState(null);
  const g = feed('google'), threads = g?.data?.mail?.threads || [], unread = g?.data?.mail?.unread, notes = list('note').sort((a, b) => (b.day || '').localeCompare(a.day || ''));
  const boxes = parcels(), onWay = boxes.filter(moving).length, tube = g?.data?.youtube, liked = (tube?.liked || []).filter(v => counts(dayOf(v.liked))), subs = tube?.subs || [];
  const channels = Object.entries(liked.reduce((o, v) => { if (v.channel) o[v.channel] = (o[v.channel] || 0) + 1; return o; }, Object.create(null))).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const videoRows = l => l.map(v => html`<${VideoRow} key=${v.link} v=${v}/>`);
  const late = g?.data && (g.error || Date.now() - new Date(g.fetched_at) > STALE);
  const noteRows = l => l.map(n => html`<${NoteRow} key=${n.id} n=${n} onOpen=${setOpen}/>`), mailRows = l => l.map(m => html`<${MailRow} key=${m.link} m=${m}/>`);
  const connect = html`<${Empty} icon="cloud-slash" text=${g?.error || 'Google is not connected yet.'} action="Connect Google" onAction=${() => go('settings/google')}/>`;
  const deliveries = html`<${Rows} key="parcels" cls="third" title=${onWay ? `Deliveries, ${onWay} coming` : 'Deliveries'} icon="shopping-bag" c="orange" first=${4} rows=${parcelRows(boxes)} none=${html`<p class="quiet">None in 21 days</p>`}/>`;
  return html`<${Page} title="Files & notes" synced=${syncedAt('google')} back="more">
    ${late && html`<p class="quiet wide">${g.error || 'Google stopped updating.'} <a href="#/settings/google">Fix</a></p>`}
    ${g?.data && onWay > 0 && deliveries}
    <${Rows} cls=${g?.data ? 'third' : ''} title=${notes.length ? `Notes, ${notes.length}` : 'Notes'} icon="note-pencil" c="gold" first=${4} synced=${syncedAt('notes_sync')} rows=${noteRows(notes)} none=${html`<${Empty} icon="note-pencil" text="No notes yet" action="Set up notes" onAction=${() => go('settings/notes')}/>`}/>
    ${!g?.data ? html`<${Card} title="Mail and YouTube" icon="cloud-check" c="blue">${connect}</${Card}>` : html`<${Rows} cls="third" title="Important mail" icon="chat-circle" c="cyan" first=${4} rows=${mailRows(threads)} none=${html`<p class="quiet">None in 14 days</p>`}/>
    <${Card} cls="third" title="Unread mail" icon="chat-circle" c="cyan">${unread == null ? html`<p class="quiet">No count yet</p>` : html`<div class="big">${unread}</div>`}</${Card}>
    ${!onWay && deliveries}
    <${Rows} cls="third" title="YouTube likes" icon="film-slate" c="red" first=${4} rows=${videoRows(liked)} none=${html`<p class="quiet">${tube?.liked?.length ? `None since ${dayDate(startInfo().start)}` : tube ? 'None on this account' : 'No answer from YouTube'}</p>`}/>
    ${(channels.length > 0 || subs.length > 0) && html`<${Card} cls="third" title=${channels.length ? 'Most liked channels' : 'YouTube channels'} icon="heart" c="red">${channels.map(([name, n]) => html`<div class="fl-chan" key=${name}><span>${name}</span><b>${n}</b><${Meter} value=${n} max=${channels[0][1]} label=${name}/></div>`)}${subs.length > 0 && html`<p class="quiet fl-subs"><b>${tube.subCount ?? subs.length}</b> subscriptions</p>`}</${Card}>`}`}
    <${QuoteLine} place="files"/>
    ${open && html`<${Sheet} title=${open.title || 'Untitled note'} onClose=${() => setOpen(null)}><p class="quiet">${[open.source === 'manual' ? 'Typed in HQ' : 'Apple Notes', open.day && dayDate(open.day)].filter(Boolean).join(', ')}</p><p class="notes fl-note">${open.text || 'This note has no text.'}</p></${Sheet}>`}
  </${Page}>`;
}
