// Music: the sums behind the page, calls to the `spotify` server function, and the player shared by Home and the Music page.
import { html, useState, useEffect, Icon, Card, Empty, Sheet, Field, toast, ago, buzz, num, shortDate, useEditing } from './ui.js';
import { sb, demo, sync, list, feed } from './store.js';
import { addDays, dayKey, lastDays, sum } from './logic.js';
import { startInfo } from './data.js'; import { weekStart } from './insights.js'; import { SUPABASE_URL } from './config.js';
// Spotify's own white logo, unchanged. Their rules want it wherever their songs and covers are shown.
const LOGO = 'M125.52,3.31C65.14.91,14.26,47.91,11.86,108.29c-2.4,60.38,44.61,111.26,104.98,113.66,60.38,2.4,111.26-44.6,113.66-104.98C232.89,56.59,185.89,5.7,125.52,3.31Zm46.18,160.28c-1.36,2.4-4.01,3.6-6.59,3.24-.79-.11-1.58-.37-2.32-.79-14.46-8.23-30.22-13.59-46.84-15.93-16.62-2.34-33.25-1.53-49.42,2.4-3.51.85-7.04-1.3-7.89-4.81-.85-3.51,1.3-7.04,4.81-7.89,17.78-4.32,36.06-5.21,54.32-2.64,18.26,2.57,35.58,8.46,51.49,17.51,3.13,1.79,4.23,5.77,2.45,8.91Zm14.38-28.72c-2.23,4.12-7.39,5.66-11.51,3.43-16.92-9.15-35.24-15.16-54.45-17.86-19.21-2.7-38.47-1.97-57.26,2.16-1.02.22-2.03.26-3.01.12-3.41-.48-6.33-3.02-7.11-6.59-1.01-4.58,1.89-9.11,6.47-10.12,20.77-4.57,42.06-5.38,63.28-2.4,21.21,2.98,41.46,9.62,60.16,19.74,4.13,2.23,5.66,7.38,3.43,11.51Zm15.94-32.38c-2.1,4.04-6.47,6.13-10.73,5.53-1.15-.16-2.28-.52-3.37-1.08-19.7-10.25-40.92-17.02-63.07-20.13-22.15-3.11-44.42-2.45-66.18,1.97-5.66,1.15-11.17-2.51-12.32-8.16-1.15-5.66,2.51-11.17,8.16-12.32,24.1-4.89,48.74-5.62,73.25-2.18,24.51,3.44,47.99,10.94,69.81,22.29,5.12,2.66,7.11,8.97,4.45,14.09ZM318.54,169.81c-18.87,0-35.07-6.53-41.84-13.95-.64-.73-.73-1.13-.73-2.02v-22.09c0-1.05.89-1.45,1.61-.56,8.14,10.16,25.48,18.46,39.67,18.46,11.29,0,18.87-3.06,18.87-13.06,0-5.97-2.82-9.84-18.22-14.19l-8.87-2.5c-20.56-5.8-33.06-12.66-33.06-32.33,0-17.41,16.12-32.73,43.05-32.73,13.22,0,26.36,4.11,33.94,9.76.64.48.89.97.89,1.85v20.08c0,1.37-1.13,1.77-2.18.89-6.13-5.08-17.98-11.93-32.01-11.93s-20.64,6.29-20.64,12.09c0,6.13,4.27,7.82,19.51,12.34l7.58,2.26c23.46,7.01,33.06,16.85,33.06,33.14,0,20.96-17.41,34.51-40.63,34.51Zm164.39-42.09c0-12.82,8.87-22.33,21.37-22.33s21.28,9.51,21.28,22.33-8.87,22.33-21.28,22.33-21.37-9.51-21.37-22.33Zm21.28,42.09c26.04,0,44.18-18.62,44.18-42.09s-18.14-42.09-44.18-42.09-44.1,18.46-44.1,42.09,17.98,42.09,44.1,42.09Zm157.22-89.01v6.77h-13.71c-.73,0-1.13.4-1.13,1.13v16.12c0,.73.4,1.13,1.13,1.13h13.71v60.79c0,.73.4,1.13,1.13,1.13h20.64c.73,0,1.13-.4,1.13-1.13v-60.79h17.66l25.64,55.71-13.79,30.31c-.4.89.08,1.29.89,1.29h22.01c.73,0,1.05-.16,1.37-.89l45.55-103.52c.32-.73-.08-1.29-.89-1.29h-20.64c-.73,0-1.05.16-1.37.89l-20.8,49.99-20.88-49.99c-.32-.73-.64-.89-1.37-.89h-33.38v-5.32c0-8.71,5.89-12.74,13.46-12.74,4.51,0,9.43,2.34,12.9,4.43.81.48,1.37-.08,1.05-.81l-7.26-17.33c-.24-.56-.56-.89-1.13-1.21-3.55-1.85-9.35-3.47-15-3.47-17.09,0-26.93,13.06-26.93,29.67Zm-243,88.52c20.64,0,35.47-17.82,35.47-41.76s-15-41.44-35.64-41.44c-15.32,0-24.19,9.35-29.35,18.7v-16.12c0-.73-.4-1.13-1.13-1.13h-20.24c-.73,0-1.13.4-1.13,1.13v103.44c0,.73.4,1.13,1.13,1.13h20.24c.73,0,1.13-.4,1.13-1.13v-41.36c5.16,9.35,13.87,18.54,29.51,18.54Zm172.21-.32c6.77,0,13.3-1.77,17.17-4.03.56-.32.64-.64.64-1.21v-15.32c0-.81-.4-1.05-1.13-.64-2.34,1.29-5.4,2.34-9.59,2.34-6.61,0-10.8-3.87-10.8-12.42v-31.77h20.16c.73,0,1.13-.4,1.13-1.13v-16.12c0-.73-.4-1.13-1.13-1.13h-20.16v-21.04c0-.89-.56-1.37-1.37-.73l-36.04,28.38c-.48.4-.64.81-.64,1.45v9.19c0,.73.4,1.13,1.13,1.13h14.03v35.15c0,19.03,10.96,27.9,26.61,27.9Zm23.3-105.29c0,7.26,5.64,12.74,13.38,12.74s13.54-5.48,13.54-12.74-5.64-12.74-13.54-12.74-13.38,5.48-13.38,12.74Zm3.14,104.17h20.64c.73,0,1.13-.4,1.13-1.13v-78.04c0-.73-.4-1.13-1.13-1.13h-20.64c-.73,0-1.13.4-1.13,1.13v78.04c0,.73.4,1.13,1.13,1.13Zm-228.65-40.47c3.71-12.42,12.25-21.93,23.86-21.93s18.7,8.38,18.7,22.09-7.66,22.25-18.7,22.25-20.16-10.64-23.86-22.41ZM810.1,92.31c-1.06-1.83-2.53-3.26-4.41-4.3-1.88-1.03-3.98-1.55-6.32-1.55s-4.44.52-6.32,1.55c-1.88,1.04-3.35,2.47-4.41,4.3-1.06,1.83-1.59,3.9-1.59,6.21s.53,4.34,1.59,6.17c1.06,1.83,2.53,3.26,4.41,4.3,1.88,1.04,3.98,1.55,6.32,1.55s4.44-.52,6.32-1.55,3.35-2.47,4.41-4.3c1.06-1.83,1.59-3.88,1.59-6.17s-.53-4.38-1.59-6.21Zm-1.93,11.36c-.86,1.52-2.06,2.7-3.59,3.56-1.53.85-3.27,1.28-5.2,1.28s-3.72-.43-5.25-1.28c-1.53-.85-2.72-2.04-3.57-3.56-.85-1.51-1.27-3.23-1.27-5.15s.42-3.63,1.27-5.13c.85-1.5,2.04-2.68,3.57-3.53,1.53-.85,3.28-1.28,5.25-1.28s3.67.43,5.2,1.28c1.53.85,2.73,2.04,3.59,3.56.86,1.52,1.29,3.23,1.29,5.15s-.43,3.59-1.29,5.11ZM803.56,98.29c.82-.6,1.23-1.4,1.23-2.39s-.4-1.83-1.2-2.43c-.8-.6-1.96-.9-3.48-.9h-5.36v11.2h2.59v-4.45h1.41l3.41,4.45h3.18l-3.73-4.72c.79-.15,1.46-.4,1.96-.77Zm-3.86-.99h-2.36v-2.74h2.45c.73,0,1.29.11,1.68.34.39.23.59.58.59,1.06,0,.45-.21.79-.61,1.01-.41.23-.99.34-1.75.34Z';
export const SpotifyLogo = () => html`<a class="mu-logo" href="https://open.spotify.com" target="_blank" rel="noopener" aria-label="Open Spotify" onClick=${buzz}><svg viewBox="0 0 823.46 225.25" width="84" height="23" aria-hidden="true"><path fill="#fff" d=${LOGO}/></svg></a>`;
const PATHS = { play: 'M8 5.2v13.6a1 1 0 0 0 1.5.86l11.3-6.8a1 1 0 0 0 0-1.72L9.5 4.34A1 1 0 0 0 8 5.2Z', pause: 'M6 4.5h4v15H6zM14 4.5h4v15h-4z', next: 'M5 5.2v13.6a1 1 0 0 0 1.5.86L16 13.9V19h3V5h-3v5.1L6.5 4.34A1 1 0 0 0 5 5.2Z' };
export const Glyph = ({ n, size = 20 }) => html`<svg class="ic" viewBox="0 0 24 24" width=${size} height=${size} aria-hidden="true"><path d=${PATHS[n]}/></svg>`;
export const linkTo = (kind, id) => `https://open.spotify.com/${kind}/${id}`;

// ---- sums ----
/** Songs (or artists) over several days, most played first. A tie goes to the one played last. */
export function merge(days, key = 'tracks') {
  const m = new Map(); for (const l of [...days].sort((a, b) => a.day.localeCompare(b.day))) for (const t of l[key] || []) { const k = t.id || t.name; m.set(k, { ...t, n: (m.get(k)?.n || 0) + t.n, last: l.day }); }
  return [...m.values()].sort((a, b) => b.n - a.n || b.last.localeCompare(a.last));
}
export const between = (days, from, to) => days.filter(l => l.day >= from && l.day <= to);
/** One play is not a favorite, so a song needs two. */
const favorite = days => { const t = merge(days)[0]; return t?.n > 1 ? t : null; };
/** One of his ten favorites of the last 4 weeks, a different one every Monday. Spotify's rules do not allow counting plays. */
export function weekPick(top, today) { const t = (top?.short?.tracks || []).slice(0, 10); return t.length ? t[Math.round(Date.parse(weekStart(today)) / 6048e5) % t.length] : null; }
export function songOfWeek(all, today) {
  const week = lastDays(today, 7), t = favorite(between(all, week[0], today));
  return t && { ...t, days: week.map(day => ({ day, n: all.find(l => l.day === day)?.tracks?.find(x => x.id === t.id)?.n || 0 })) };
}
/** Finished weeks, Monday to Sunday, newest first */
export function pastSongs(all, today, weeks = 12) {
  const now = weekStart(today); return Array.from({ length: weeks }, (_, i) => addDays(now, -7 * (i + 1))).map(start => { const t = favorite(between(all, start, addDays(start, 6))); return t && { ...t, start }; }).filter(Boolean);
}
export const hourCounts = days => { const h = Array(24).fill(0); for (const l of days) for (const ms of l.at || []) h[new Date(ms).getHours()]++; return h; };
/** Varied songs from his own top lists and recent days. Leaves out what was picked before and what already played today. */
export function surprise(top, all, today, skip = [], n = 20, rnd = Math.random) {
  const pool = new Map(), put = (t, w) => pool.set(t.id, { t, w: (pool.get(t.id)?.w || 0) + w });
  for (const [k, w] of [['short', 1], ['medium', 2], ['long', 3]]) for (const t of top?.[k]?.tracks || []) put(t, w); // older favorites are the better surprise
  for (const t of merge(between(all, addDays(today, -30), today)).slice(0, 80)) put(t, 1);
  const played = new Set((all.find(l => l.day === today)?.tracks || []).map(t => t.id)), old = new Set(skip), mixed = [...pool.values()].map(x => ({ t: x.t, k: rnd() ** (1 / x.w) + (old.has(x.t.id) || played.has(x.t.id) ? 0 : 2) })).sort((a, b) => b.k - a.k).slice(0, n).map(x => x.t), out = [];
  while (mixed.length) { const i = mixed.findIndex(t => t.artist !== out.at(-1)?.artist); out.push(...mixed.splice(Math.max(0, i), 1)); } // not two in a row by one artist
  return out;
}
/** Listening days that count. Days before his start day are a trial run, like everywhere else. */
export const listens = () => { const s = startInfo(); return list('listen').filter(l => l.day && (s.before || l.day >= s.start)); };
export const minutesByDay = days => new Map(days.map(l => [l.day, l.minutes]));

// ---- server calls ----
async function call(action, body = {}) {
  if (demo) { if (action === 'status') return { hasApp: true, connected: true, error: '', problem: '' }; throw new Error('Spotify is off in the sample version.'); }
  const { data, error } = await sb.functions.invoke('spotify', { body: { ...body, action } }); if (!error) return data;
  const said = await error.context?.json?.().catch(() => null); throw Object.assign(new Error(said?.error || 'Could not reach the server. Try again.'), { problem: said?.problem });
}
/** Asks Spotify for new songs, then loads them onto this device. */
export const refresh = async () => { const r = await call('sync'); await sync(); return r; };

// ---- one player for the whole app ----
let P = { now: null, busy: '', err: '', ask: null }, timer; const fns = new Set(), setP = x => { P = { ...P, ...x }; fns.forEach(f => f()); };
const DEVICE = /iPhone|Android/.test(globalThis.navigator?.userAgent || '') ? 'Smartphone' : 'Computer';
export function usePlayer() { const [, set] = useState(0); useEffect(() => { const f = () => set(n => n + 1); fns.add(f); return () => { fns.delete(f); if (!fns.size) clearTimeout(timer); }; }, []); return P; }
/** Looks once, then again only when the song should be over, to stay far below Spotify's limits. */
export async function look() {
  clearTimeout(timer); if (demo || document.hidden || !fns.size) return;
  try { const { now } = await call('player'); setP({ now, err: '' }); if (now?.playing && fns.size) timer = setTimeout(look, Math.max(5000, now.ms - now.at + 1500)); } catch (e) { setP({ err: e.message }); }
}
/** Returns true when Spotify took the command. With no Spotify app open it offers other ways to play instead. */
async function act(name, body, song, done) {
  buzz(); setP({ busy: name, err: '' });
  try { const r = await call(name, body); if (r.needsDevice) { setP({ ask: song || {} }); return false; } done?.(r); clearTimeout(timer); timer = setTimeout(look, 1200); return true; } // Spotify needs a moment before it reports the change
  catch (e) { setP({ err: e.message }); return false; } finally { setP({ busy: '' }); }
}
export const playSongs = songs => act('play', { uris: songs.map(s => `spotify:track:${s.id}`), on: DEVICE }, songs[0], r => { setP({ now: { ...songs[0], kind: 'track', playing: true, device: r.device || '', ms: 0, at: 0, no: [] } }); toast(`Playing ${songs[0].name}`); });
export const toggle = () => P.now?.playing ? act('pause', {}, P.now, () => setP({ now: { ...P.now, playing: false } })) : act('play', { on: DEVICE }, P.now, () => setP({ now: { ...P.now, playing: true } }));
export const next = () => act('next', {}, P.now);
export const queue = song => act('queue', { uri: `spotify:track:${song.id}` }, song, () => toast(`${song.name} plays next`));
export async function surpriseMe() {
  let old = []; try { old = JSON.parse(localStorage.getItem('hq-surprise')) || []; } catch {}
  const songs = surprise(feed('spotify')?.data?.top, listens(), dayKey(), old); if (!songs.length) return setP({ err: 'Play a few songs in Spotify first, so HQ knows what you like.' });
  localStorage.setItem('hq-surprise', JSON.stringify([...songs.map(s => s.id), ...old].slice(0, 45))); return playSongs(songs);
}

// ---- shared pieces ----
export const Cover = ({ s, size = 44 }) => s?.img ? html`<img class="mu-art" src=${s.img} width=${size} height=${size} alt="" loading="lazy" decoding="async" style=${`border-radius:${size > 90 ? 8 : 4}px`}/>` : html`<span class="mu-art mu-none" style=${`width:${size}px;height:${size}px`}><${Icon} n="music-notes" fill size=${size / 2.4}/></span>`;
export const SongName = ({ s, kind = 'track' }) => html`<a class="mu-name" href=${linkTo(s.kind || kind, s.id)} target="_blank" rel="noopener" title=${s.artist ? `${s.name}, ${s.artist}` : s.name} onClick=${buzz}><b>${s.name}</b>${s.artist && html`<small>${s.artist}</small>`}</a>`;
/** Shown when his Spotify app is asleep. Nothing plays until he taps play in the frame. */
export function NoDevice() {
  const p = usePlayer(), s = p.ask; if (!s) return null; const where = DEVICE === 'Smartphone' ? 'phone' : 'computer';
  return html`<${Sheet} title="Open Spotify first" onClose=${() => setP({ ask: null })}><p>HQ plays through your Spotify app, and it is not open on this ${where}.</p>
    <a class="btn wide mu-out" href=${s.id ? linkTo(s.kind || 'track', s.id) : 'https://open.spotify.com'} target="_blank" rel="noopener" onClick=${() => { buzz(); setP({ ask: null }); }}><${Icon} n="arrow-square-out" size=${18}/>${s.id ? 'Play on Spotify' : 'Open Spotify'}</a>
    <p class="quiet">Start any song there, then come back. After that HQ can play, pause and skip.</p>
    ${s.id && html`<iframe class="mu-embed" title=${`Spotify player: ${s.name}`} src=${`https://open.spotify.com/embed/${s.kind || 'track'}/${s.id}`} height="152" loading="lazy" allow="encrypted-media; clipboard-write; fullscreen; picture-in-picture"></iframe><p class="quiet">Or press play above. It may be a short preview if this browser is not signed in to Spotify.</p>`}</${Sheet}>`;
}
/** Small card for Home. Shows nothing until Spotify is connected. */
export function MusicCard() {
  const p = usePlayer(), f = feed('spotify'), today = dayKey(); if (!f?.data) return null;
  const s = weekPick(f.data.top, today);
  return html`<${Card} half title="Song of the week" icon="music-notes" c="violet">${s ? html`<div class="mu-row"><${Cover} s=${s} size=${48}/><${SongName} s=${s}/></div>` : html`<p class="quiet">Shows up once Spotify knows your favorites.</p>`}
    <a class="mu-open" href="#/music" onClick=${buzz}><b>Music</b><small>From your favorites</small><${Icon} n="caret-right" size=${13}/></a><div class="mu-foot"><${SpotifyLogo}/>${s && html`<button class="mu-btn" aria-label=${`Play ${s.name}`} disabled=${!!p.busy} onClick=${() => playSongs([s])}><${Glyph} n="play"/></button>`}</div>
    ${(p.err || f.error) && html`<p class="down mu-err" role="alert">${p.err || f.error}</p>`}<${NoDevice}/></${Card}>`;
}

// ---- connecting ----
/** Status from the server, asked again whenever he comes back from Spotify's page */
export function useSpotify() {
  const [st, set] = useState(null), [err, setErr] = useState('');
  const load = async () => { try { const s = await call('status'); set(s); setErr(''); return s; } catch (e) { setErr(e.message); } };
  useEffect(() => { load(); const f = () => { if (!document.hidden) load(); }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, []);
  return [st, err, load];
}
const STEPS = [
  { t: 'Open the Spotify developer page', d: ['Sign in with your own Spotify account. It needs Premium.'], link: 'https://developer.spotify.com/dashboard' },
  { t: 'Press "Create app"', d: ['App name: HQ. Description: My planner. If it asks which API, choose Web API.'] },
  { t: 'Paste this as the Redirect URI', d: ['Copy it with the button, it has to match exactly.'], copy: `${SUPABASE_URL}/functions/v1/spotify` },
  { t: 'Accept the terms and press Save', d: [] },
  { t: 'Copy the Client ID', d: ['Paste it below. HQ never needs the client secret.'] },
];
export function SpotifySetup() {
  const [st, bad, load] = useSpotify(), [id, setId] = useState(''), [url, setUrl] = useState(''), [change, setChange] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState(''), editing = useEditing();
  const run = async fn => { buzz(); setBusy(true); setErr(''); try { await fn(); } catch (e) { setErr(e.message); } finally { setBusy(false); } };
  const copy = async t => { buzz(); try { await navigator.clipboard.writeText(t); toast('Copied'); } catch { toast('Could not copy. Select the text instead.'); } };
  const fresh = st?.connected && !st.problem; useEffect(() => { if (fresh && url) { setUrl(''); toast('Spotify is connected'); sync(); } }, [fresh]);
  if (!st) return html`<${Card} cls="wide" c="violet">${bad ? html`<${Empty} icon="cloud-slash" text=${bad} action="Try again" onAction=${load}/>` : html`<p class="quiet">Checking Spotify</p>`}</${Card}>`;
  const save = e => { e.preventDefault(); run(async () => { await call('saveApp', { clientId: id }); setId(''); setChange(false); await load(); toast('Client ID saved. Now sign in.'); }); };
  return html`<${Card} cls="wide" title=${st.connected ? 'Spotify is connected' : st.hasApp ? 'Now sign in to Spotify' : 'Connect Spotify'} icon="music-notes" c="violet"><div class="form">
    ${st.error && html`<p class="down" role="alert">${st.error}</p>`}
    ${st.connected && html`<p class="quiet">${st.syncedAt ? `New songs checked ${ago(st.syncedAt)}.` : 'No songs checked yet.'}${st.endsAt ? ` Spotify asks for a new sign-in on ${shortDate(st.endsAt.slice(0, 10))}.` : ''}</p>`}
    ${(!st.hasApp || change) && html`<ol class="mu-steps">${STEPS.map(s => html`<li><b>${s.t}</b>${s.d.map(d => html`<small>${d}</small>`)}${s.link && html`<a class="mu-copy" href=${s.link} target="_blank" rel="noopener" onClick=${buzz}><span>${s.link}</span><i>Open</i></a>`}${s.copy && html`<button class="mu-copy" type="button" onClick=${() => copy(s.copy)}><span>${s.copy}</span><i>Copy</i></button>`}</li>`)}</ol>
      <form class="form" onSubmit=${save}><${Field} label="Client ID"><input required autocomplete="off" autocapitalize="off" spellcheck="false" value=${id} onInput=${e => setId(e.target.value)}/></${Field}><button class="btn" disabled=${demo || busy}>${busy ? 'One moment' : 'Save client ID'}</button></form>`}
    ${st.hasApp && !change && html`${url ? html`<a class="btn mu-out" href=${url} target="_blank" rel="noopener" onClick=${buzz}>Open Spotify's sign-in page</a><p class="quiet">Press Agree there. When it says Done, come back to HQ.</p>` : html`<button class=${'btn' + (fresh ? ' soft' : '')} disabled=${demo || busy} onClick=${() => run(async () => setUrl((await call('connect')).url))}>${busy ? 'One moment' : st.connected || st.problem ? 'Sign in again' : 'Connect'}</button>`}
      ${st.connected && html`<button class="btn soft" disabled=${demo || busy} onClick=${() => run(async () => { const r = await refresh(); await load(); toast(r.ok ? 'Up to date' : 'Spotify did not update'); })}>Check for new songs</button>`}
      ${(editing || !st.connected) && html`<button class="btn soft" onClick=${() => { buzz(); setChange(true); }}>Change client ID</button>`}
      ${editing && st.connected && html`<button class="btn bad" disabled=${busy} onClick=${() => { if (confirm('Disconnect Spotify? Your Spotify lists in HQ are removed too.')) run(async () => { await call('disconnect'); await sync(); await load(); toast('Spotify is disconnected'); }); }}>Disconnect</button>`}`}
    ${err && html`<p class="down" role="alert">${err}</p>`}<${SpotifyLogo}/></div></${Card}>`;
}
