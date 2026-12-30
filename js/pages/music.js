import { html, useState, useEffect, Icon, Card, Page, Empty, Seg, Count, Bars, Spark, LineChart, buzz, go, num, ago, shortDate, dayDate } from '../ui.js';
import { useStore, feed, demo } from '../store.js';
import { dayKey, addDays, lastDays, sum } from '../logic.js';
import { SpotifyLogo, SpotifySetup, SongName, Cover, Glyph, NoDevice, listens, between, merge, minutesByDay, songOfWeek, weekPick, pastSongs, hourCounts, usePlayer, useSpotify, look, refresh, playSongs, toggle, next, queue, surpriseMe } from '../music.js';

const mins = m => m >= 60 ? `${Math.floor(m / 60)} hr ${Math.round(m % 60)} min` : `${num(m)} min`, plays = n => `${n} ${n === 1 ? 'play' : 'plays'}`;
const hourName = h => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`, STALE = 15 * 6e4;
const PlayBtn = ({ s, label }) => { const p = usePlayer(); return html`<button class="mu-btn" aria-label=${label || `Play ${s.name}`} disabled=${!!p.busy} onClick=${() => playSongs([s])}><${Glyph} n="play"/></button>`; };

function Player() {
  const p = usePlayer(), n = p.now, no = n?.no || [];
  return html`<${Card} cls="wide" c="violet"><div class="mu-player">${n && html`<div class="mu-row"><${Cover} s=${n} size=${60}/><div class="mu-grow"><${SongName} s=${n}/><small>${n.playing ? 'Playing' : 'Paused'}${n.device ? ` on ${n.device}` : ''}</small></div>
      <button class="mu-btn big-btn" aria-label=${n.playing ? 'Pause' : 'Play'} disabled=${!!p.busy || no.includes(n.playing ? 'pausing' : 'resuming')} onClick=${toggle}><${Glyph} n=${n.playing ? 'pause' : 'play'} size=${24}/></button><button class="mu-btn" aria-label="Next song" disabled=${!!p.busy || no.includes('skipping_next')} onClick=${next}><${Glyph} n="next"/></button></div>`}
    <div class="mu-row mu-start"><button class="btn" disabled=${!!p.busy} onClick=${surpriseMe}><${Icon} n="shuffle" size=${18}/>${p.busy === 'play' ? 'Starting' : 'Surprise me'}</button><small class="mu-grow">Plays a new mix of your favorites</small><${SpotifyLogo}/></div>
    ${p.err && html`<p class="down" role="alert">${p.err}</p>`}</div></${Card}>`;
}
/** 24 hours around a circle, midnight on top. Touch an hour to read it. */
function Clock({ hours }) {
  const [at, set] = useState(null), max = Math.max(...hours), total = sum(hours), top = hours.indexOf(max), h = at ?? top, pt = (a, r) => `${(70 + Math.sin(a) * r).toFixed(1)} ${(70 - Math.cos(a) * r).toFixed(1)}`;
  const wedge = (i, r0, r1) => { const a = (i + .06) / 12 * Math.PI, b = (i + .94) / 12 * Math.PI; return `M${pt(a, r0)}L${pt(a, r1)}A${r1} ${r1} 0 0 1 ${pt(b, r1)}L${pt(b, r0)}A${r0} ${r0} 0 0 0 ${pt(a, r0)}Z`; };
  const parts = [['Morning', 5, 12], ['Afternoon', 12, 17], ['Evening', 17, 22], ['Night', 22, 29]].map(([t, a, b]) => [t, Math.round(sum(Array.from({ length: b - a }, (_, i) => hours[(a + i) % 24])) / total * 100)]);
  return html`<div class="mu-clock"><svg viewBox="0 0 140 140" role="img" aria-label=${`Songs by hour. Most at ${hourName(top)}. ${parts.map(([t, v]) => `${t} ${v}%`).join(', ')}`}>${hours.map((v, i) => html`<g onClick=${() => { buzz(); set(at === i ? null : i); }}><path d=${wedge(i, 32, 58)} fill="#ffffff0d"/>${v > 0 && html`<path d=${wedge(i, 32, 34 + v / max * 24)} fill="var(--c)" opacity=${h === i ? 1 : .55}/>`}</g>`)}
      ${[0, 6, 12, 18].map(i => { const [x, y] = pt(i / 12 * Math.PI, 64.5).split(' '); return html`<text class="axis" x=${x} y=${+y + 3} text-anchor="middle">${i % 12 || 12}${i < 12 ? 'a' : 'p'}</text>`; })}<text class="mu-hour" x="70" y="69" text-anchor="middle">${hourName(h)}</text><text class="axis" x="70" y="81" text-anchor="middle">${plays(hours[h])}</text></svg>
    <div class="mu-parts">${parts.map(([t, v]) => html`<div key=${t}><span>${t}</span><b>${v}%</b><i style=${`width:${v}%`}></i></div>`)}</div></div>`;
}
const RANGE = [['short', '4 weeks'], ['medium', '6 months'], ['long', '1 year']];
function Top({ top }) {
  const [what, setWhat] = useState('tracks'), [range, setRange] = useState('short'), [all, setAll] = useState(false), p = usePlayer(), rows = (top?.[range]?.[what] || []).slice(0, 20), song = what === 'tracks';
  return html`<${Card} title="Your most played on Spotify" icon="trophy" c="cyan"><div class="mu-segs"><${Seg} label="Songs or artists" options=${[['tracks', 'Songs'], ['artists', 'Artists']]} value=${what} onChange=${v => { buzz(); setWhat(v); }}/><${Seg} label="Time" options=${RANGE} value=${range} onChange=${v => { buzz(); setRange(v); }}/></div>
    ${rows.length ? html`<ol class=${song ? 'mu-list' : 'mu-list mu-artists'}>${(all ? rows : rows.slice(0, 5)).map((s, i) => html`<li key=${s.id}><span class="mu-rank">${i + 1}</span><${Cover} s=${s} size=${40}/><${SongName} s=${s} kind=${song ? 'track' : 'artist'}/>${song && html`<button class="mu-btn plain" aria-label=${`Play ${s.name} next`} disabled=${!!p.busy} onClick=${() => queue(s)}><${Icon} n="plus" size=${18}/></button><${PlayBtn} s=${s}/>`}</li>`)}</ol>
      <div class="mu-foot">${rows.length > 5 && html`<button class="link mu-more" aria-expanded=${all} onClick=${() => { buzz(); setAll(!all); }}>${all ? 'Show fewer' : `Show all ${rows.length}`}</button>`}<${SpotifyLogo}/></div>` : html`<p class="quiet">Spotify has no list for this time yet.</p>`}</${Card}>`;
}

function Stats({ days, today }) {
  const last14 = lastDays(today, 14), week = last14.slice(7), before = last14.slice(0, 7), by = minutesByDay(days), of = ds => ds.map(d => by.get(d) || 0), a = of(week), b = of(before), now = sum(a), was = sum(b), diff = Math.round(now - was);
  const inWeek = between(days, week[0], today), song = songOfWeek(days, today), songs = merge(inWeek), artists = merge(inWeek, 'artists'), past = pastSongs(days, today), hours = hourCounts(between(days, addDays(today, -29), today)), run = v => v.map((_, i) => sum(v.slice(0, i + 1))), wasSongs = merge(between(days, before[0], before[6])).length;
  return html`
    <${Card} title="Song of the week" icon="music-notes" c="gold">${song ? html`<div class="mu-week"><${Cover} s=${song} size=${104}/><div class="mu-grow"><${SongName} s=${song}/><div class="big">${song.n}<small> plays in 7 days</small></div><div class="mu-days" role="img" aria-label=${song.days.map(d => `${shortDate(d.day)} ${plays(d.n)}`).join(', ')}>${song.days.map(d => html`<i key=${d.day} style=${`height:${Math.max(8, d.n / Math.max(...song.days.map(x => x.n)) * 100)}%;opacity:${d.n ? 1 : .25}`}></i>`)}</div></div></div>
      <div class="mu-foot"><${SpotifyLogo}/><${PlayBtn} s=${song}/></div>` : html`<${Empty} icon="music-notes" text="No song has played twice in the last 7 days yet."/>`}</${Card}>
    <${Card} half title="Last 7 days" icon="clock" c="violet"><div class="big"><${Count} value=${now}/><small> min</small></div><p class="quiet">${was ? html`<span class=${diff >= 0 ? 'up' : 'down'}>${num(Math.abs(diff))} min ${diff >= 0 ? 'more' : 'less'}</span> than the 7 before` : 'Next week this compares'}</p><${Spark} values=${a} height=${30}/><p class="quiet">Most: <b class="mu-ink">${mins(Math.max(...a))}</b> ${week[a.indexOf(Math.max(...a))] === today ? 'today' : `on ${shortDate(week[a.indexOf(Math.max(...a))])}`}</p></${Card}>
    <${Card} half title="Different songs" icon="shuffle" c="cyan"><div class="big"><${Count} value=${songs.length}/><small> songs</small></div><p class="quiet">by ${num(artists.length)} artists${wasSongs ? `, was ${num(wasSongs)} songs` : ''}</p><div class="mu-arts">${artists.slice(0, 3).map(x => html`<div key=${x.id || x.name}><span>${x.name}</span><b>${x.n}</b><i style=${`width:${x.n / artists[0].n * 100}%`}></i></div>`)}</div></${Card}>
    <${Card} title="Minutes per day" icon="chart-bar" c="violet"><${Bars} label="Minutes per day" height=${104} format=${mins} rest=${`${mins(now / 7)} a day. Counts each song's full length.`} bars=${last14.map((d, i) => ({ label: shortDate(d).split(' ')[1], full: d === today ? 'Today' : dayDate(d), value: by.get(d) ?? null, color: i < 7 ? 'color-mix(in oklab,var(--c) 45%,var(--surface))' : 'var(--c)' }))}/></${Card}>
    ${was > 0 && html`<${Card} title="This week against last" icon="trend-up" c="green"><${LineChart} label="Minutes added up over 7 days" height=${104} format=${mins} points=${run(a).map((y, i) => ({ x: i === 6 ? 'Today' : dayDate(week[i]), y }))} compare=${run(b)} rest=${`${mins(now)} so far, ${mins(was)} the 7 days before (dashed)`}/></${Card}>`}
    <div class="mu-col">${sum(hours) > 0 && html`<${Card} title="When you listen" icon="clock" c="orange"><${Clock} hours=${hours}/><p class="quiet">Songs by hour, last 30 days</p></${Card}>`}
    <${Card} title="Past songs of the week" icon="trophy" c="gold">${past.length ? html`<ul class="mu-list">${past.map(s => html`<li key=${s.start}><${Cover} s=${s} size=${40}/><${SongName} s=${s}/><span class="mu-when"><b>${plays(s.n)}</b><small>${shortDate(s.start)}</small></span><${PlayBtn} s=${s}/></li>`)}</ul><${SpotifyLogo}/>` : html`<p class="quiet">Each finished week, Monday to Sunday, adds its most played song here.</p>`}</${Card}></div>
    <${Top} top=${feed('spotify')?.data?.top}/>`;
}

function Pick({ top, today }) {
  const s = weekPick(top, today), first = top?.short?.artists?.[0]; if (!s) return html`<${Card} title="Song of the week" icon="music-notes" c="gold"><p class="quiet">Shows up once Spotify knows your favorites.</p></${Card}>`;
  return html`<${Card} title="Song of the week" icon="music-notes" c="gold"><div class="mu-week"><${Cover} s=${s} size=${104}/><div class="mu-grow"><${SongName} s=${s}/><p class="quiet">Picked from your favorites of the last 4 weeks. A new one every Monday.</p>${first && html`<p class="quiet">Top artist: <b class="mu-ink">${first.name}</b></p>`}</div></div><div class="mu-foot"><${SpotifyLogo}/><${PlayBtn} s=${s}/></div></${Card}>`;
}

function Music() {
  useStore(); const [st, bad, load] = useSpotify(), [busy, setBusy] = useState(false), [err, setErr] = useState(''), f = feed('spotify'), days = listens(), today = dayKey();
  const on = st ? st.connected : !!f?.data, problem = st?.problem || '', trouble = err || st?.error || f?.error, left = st?.endsAt ? Math.ceil((new Date(st.endsAt) - Date.now()) / 864e5) : null;
  const check = async quiet => { if (!quiet) buzz(); setBusy(true); setErr(''); try { await refresh(); await load(); } catch (e) { setErr(e.message); } finally { setBusy(false); } };
  // Opening the page reads what is playing and picks up new songs. It never starts any sound.
  useEffect(() => { if (demo || !st?.connected || problem === 'premium') return; look(); if (!st.syncedAt || Date.now() - new Date(st.syncedAt) > STALE) check(true); const v = () => look(); document.addEventListener('visibilitychange', v); return () => document.removeEventListener('visibilitychange', v); }, [st?.connected]);
  const again = html`<button class="chip" disabled=${busy} onClick=${() => check()}>${busy ? 'Checking' : 'Try again'}</button>`;
  return html`<${Page} title="Music" sub=${f?.data ? `Spotify, updated ${ago(f.fetched_at)}` : 'From your Spotify'} back="more">
    ${!on && !days.length ? !st && !bad ? html`<p class="quiet wide">Checking Spotify</p>` : html`<${Card} cls="wide" c="violet"><${Empty} icon="music-notes" text=${bad || (problem === 'signin' ? trouble : 'Connect Spotify to see your song of the week, your top songs and artists, and to play music from here.')} action=${bad ? 'Try again' : problem === 'signin' ? 'Connect again' : 'Connect Spotify'} onAction=${() => bad ? load() : go('music/connect')}/></${Card}>` : html`
      ${problem === 'premium' ? html`<${Card} cls="wide" title="Spotify needs Premium" icon="lock-key" c="gold"><p>Spotify only lets apps like HQ read your music and press play with a Premium account.</p><p class="quiet mu-gap">Your saved history stays here.</p>${again}</${Card}>`
        : st && !on ? html`<${Card} cls="wide" c="gold"><${Empty} icon="lock-key" text=${trouble || 'Spotify is not connected anymore.'} action="Connect again" onAction=${() => go('music/connect')}/></${Card}>`
        : html`<${Player}/>${trouble && html`<div class="mu-trouble wide" role="alert"><${Icon} n="warning" fill size=${18}/><p>${trouble}</p>${again}</div>`}`}
      ${bad && html`<p class="quiet wide">Could not check Spotify just now: ${bad}</p>`}${on && left != null && left <= 14 && html`<p class="quiet wide">Spotify asks for a new sign-in in ${left} days. <a href="#/music/connect">Sign in now</a></p>`}
      ${days.length ? html`<${Stats} days=${days} today=${today}/>` : problem !== 'premium' && html`<${Pick} top=${f?.data?.top} today=${today}/>${f?.data?.top?.short && html`<${Top} top=${f.data.top}/>`}`}
      <p class="quiet wide mu-end"><a href="#/music/connect" onClick=${buzz}>Spotify connection</a></p>`}<${NoDevice}/></${Page}>`;
}
export default ({ arg }) => arg === 'connect' ? html`<${Page} title="Spotify" sub="Song of the week, stats and a player" back="music" editable=${!!feed('spotify')?.data}><${SpotifySetup}/></${Page}>` : html`<${Music}/>`;
