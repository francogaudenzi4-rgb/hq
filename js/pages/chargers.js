import { html, useState, useEffect, Icon, Card, Empty, Seg, Page, Bars, LineChart, Gauge, Count, go, buzz, num, ago } from '../ui.js';
import { useStore, feed, sb, demo, sync, settings, saveSettings } from '../store.js';
import { loadNfl } from '../nfl.js';
import { https, splits } from '../school-logic.js';
import { updated } from './calendar.js';

const US = 'LAC', WEST = ['LAC', 'KC', 'DEN', 'LV'];
const day = iso => new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const clock = iso => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const signed = n => (n > 0 ? '+' : '') + num(n);
const res = g => g.us > g.them ? 'W' : g.us < g.them ? 'L' : 'T';
const tone = r => r === 'W' ? 'var(--good)' : r === 'L' ? 'var(--bad)' : 'var(--ink-3)';
const weekOf = g => g.round || (g.week ? `Week ${g.week}` : day(g.date));
const record = r => `${r.w}-${r.l}${r.t ? '-' + r.t : ''}`;

function Logo({ src, size = 56 }) {
  const [bad, setBad] = useState(null);
  return https(src) && bad !== src ? html`<img class="nfl-logo" src=${src} width=${size} height=${size} alt="" referrerpolicy="no-referrer" loading="lazy" onError=${() => setBad(src)}/>` : null;
}
function Pic({ src, cls }) {
  const [bad, setBad] = useState(null);
  return https(src) && bad !== src ? html`<img class=${cls} src=${src} alt="" referrerpolicy="no-referrer" loading="lazy" onError=${() => setBad(src)}/>` : null;
}
const Out = ({ url, children }) => https(url) && html`<a class="nfl-out" href=${url} target="_blank" rel="noopener" onClick=${buzz}>${children}<${Icon} n="arrow-square-out" size=${14}/></a>`;

function useSecond() { const [, set] = useState(0); useEffect(() => { const t = setInterval(() => set(n => n + 1), 1000); return () => clearInterval(t); }, []); }
function Countdown({ iso, timeKnown }) {
  useSecond(); const ms = new Date(iso) - Date.now(); if (Number.isNaN(ms)) return null;
  if (ms <= 0) return html`<p class="nfl-count">Kickoff time passed</p>`;
  if (timeKnown === false) return html`<p class="nfl-count">${Math.ceil(ms / 864e5)} ${ms <= 864e5 ? 'day' : 'days'}, time not set</p>`;
  const s = Math.floor(ms / 1000), parts = [[Math.floor(s / 86400), 'days'], [Math.floor(s / 3600) % 24, 'hrs'], [Math.floor(s / 60) % 60, 'min'], [s % 60, 'sec']];
  return html`<div class="nfl-clock" role="timer" aria-label=${`Kickoff in ${parts.slice(0, 3).map(p => p.join(' ')).join(' ')}`}>${parts.map(([v, l]) => html`<span key=${l}><b>${String(v).padStart(2, '0')}</b><small>${l}</small></span>`)}</div>`;
}
const Refresh = () => { const [busy, set] = useState(false); return html`<button class="icon-btn nfl-refresh" aria-label="Refresh scores" disabled=${busy} onClick=${async () => { buzz(); set(true); await loadNfl(true); set(false); }}><${Icon} n="arrows-clockwise" cls=${busy ? 'nfl-spin' : ''}/></button>`; };

function Matchup({ d }) {
  const g = d.live || d.next, live = d.live, team = d.team || {};
  if (!g) return html`<section class="nfl-hero wide"><${Refresh}/><div class="nfl-in"><${Logo} src=${team.logo} size=${72}/><b class="nfl-abbr">${team.eliminated ? 'Off-season' : 'No game set'}</b><p>${team.record ? `Finished ${team.record}${team.standing ? `, ${team.standing}` : ''}.` : ''} The next game shows up when the schedule is out.</p></div></section>`;
  const side = (abbr, rec, logo, score, where) => html`<div class="nfl-side"><${Logo} src=${logo} size=${64}/><b class="nfl-abbr">${abbr || '--'}</b><small>${[rec, where].filter(Boolean).join(', ')}</small>${score != null && html`<strong class="nfl-score"><${Count} value=${score}/></strong>`}</div>`;
  const us = side(US, team.record, team.logo, live ? live.us : null, g.home ? 'home' : 'away');
  const them = side(g.oppAbbr, g.oppRecord, g.oppLogo, live ? live.them : null, g.home ? 'away' : 'home');
  const ours = g.color || '#0080c6', theirs = g.oppColor || '#4b5574';
  return html`<section class="nfl-hero wide" style=${`--a:${g.home ? theirs : ours};--b:${g.home ? ours : theirs}`} aria-label=${`Chargers ${g.home ? 'home' : 'away'} against ${g.opponent || 'opponent'}`}><${Refresh}/><div class="nfl-in">
    <span class=${'nfl-tag' + (live ? ' live' : '')}>${live ? `Live, ${live.detail || 'in progress'}` : [(g.round || g.week) && weekOf(g), g.tv].filter(Boolean).join(', ') || 'Next game'}</span>
    <div class="nfl-vs">${g.home ? them : us}<span>at</span>${g.home ? us : them}</div>
    ${live ? live.winPct != null && html`<div class="nfl-wp"><${SplitBar} name="Win probability" pct=${live.winPct} opp=${g.oppAbbr}/></div>` : html`<${Countdown} iso=${g.date} timeKnown=${g.timeKnown}/>`}
    <p>${[day(g.date), g.timeKnown !== false && clock(g.date), g.venue].filter(Boolean).join('  ·  ')}</p>
    ${(g.line || g.overUnder != null) && html`<p class="nfl-dim">${[g.line && `Line ${g.line}`, g.overUnder != null && `Total points ${g.overUnder}`].filter(Boolean).join('  ·  ')}</p>`}</div></section>`;
}
function SplitBar({ name, pct, opp, url }) {
  const p = Math.max(0, Math.min(100, Math.round(pct)));
  return html`<div class="nfl-split"><div><span>${name}</span><${Out} url=${url}>Open</${Out}></div>
    <div class="nfl-splitbar" role="img" aria-label=${`${name}: Chargers ${p} percent, ${opp || 'opponent'} ${100 - p} percent`}><i style=${`flex:${p}`}></i><i style=${`flex:${100 - p}`}></i></div>
    <div><b>${US} ${p}%</b><b>${100 - p}% ${opp || ''}</b></div></div>`;
}
function Chance({ d }) {
  const f = feed('odds'), o = f?.data, g = d.live || d.next; if (!g) return null;
  // During a game the loaded market prices belong to the following one, so they are matched by opponent.
  const m = o?.game?.includes(g.oppAbbr) ? o : null;
  const rows = [['Kalshi', m?.kalshi?.pct, m?.kalshi?.url], ['Polymarket', m?.polymarket?.pct, m?.polymarket?.url], ['ESPN model', g.model, null]].filter(r => r[1] != null);
  if (!rows.length) return null;
  return html`<${Card} title="Chance to win the next game" icon="chart-bar">${rows.map(([n, p, u]) => html`<${SplitBar} key=${n} name=${n} pct=${p} opp=${g.oppAbbr} url=${u}/>`)}<p class="quiet">Market and model estimates, for information only.</p></${Card}>`;
}
const gameBar = (g, value) => ({ label: g.round ? `P${g.week ?? ''}` : String(g.week ?? ''), full: `${weekOf(g)} ${g.home ? 'vs' : 'at'} ${g.oppAbbr}, ${res(g)} ${g.us}-${g.them}`, value, color: tone(res(g)) });
function Season({ d, games }) {
  if (!games.length) return d.team?.record ? html`<${Card} title="Season" icon="football" cls="wide"><div class="big">${d.team.record}<small> ${d.team.standing || ''}</small></div></${Card}>` : null;
  let run = 0; const running = games.map(g => ({ x: weekOf(g), y: run += g.us - g.them }));
  return html`<${Card} title="Point difference by game" icon="chart-bar" cls="wide"><div class="nfl-head"><div class="big">${d.team?.record || '--'}<small> ${d.team?.standing || ''}</small></div><div class=${'big ' + (run >= 0 ? 'up' : 'down')}>${signed(run)}<small> points on the season</small></div></div>
    <${Bars} label="Point difference by game, green wins, red losses" bars=${games.map(g => gameBar(g, Math.abs(g.us - g.them)))} format=${v => `by ${num(v)}`} height=${84}/>
    <${LineChart} label="Running point difference" points=${running} goal=${0} goalLabel="even" format=${signed} height=${80}/>
    <div class="legend"><span><i style="background:var(--good)"></i>Won</span><span><i style="background:var(--bad)"></i>Lost</span>${d.bye != null && html`<span>Bye week ${d.bye}</span>`}</div></${Card}>`;
}
function Scoring({ d, games }) {
  if (!games.length) return null;
  return [['Points scored per game', 'us', d.ranks?.pf, 'var(--c)'], ['Points allowed per game', 'them', d.ranks?.pa, 'var(--orange)']].map(([t, k, r, c]) => {
    const per = r?.per ?? games.reduce((a, g) => a + g[k], 0) / games.length;
    return html`<${Card} key=${k} title=${t} icon="target" half><div class="big">${num(per, 1)}<small> a game</small></div>
      <p class="quiet">${r ? `${nth(r.rank)} of ${r.of}. League ${num(r.avg, 1)}` : `${games.length} games`}</p>
      ${r && html`<div class="nfl-rank" role="img" aria-label=${`Rank ${r.rank} of ${r.of}`}><i style=${`left:${(r.of - r.rank) / Math.max(1, r.of - 1) * 100}%`}></i></div><div class="nfl-ends"><small>${nth(r.of)}</small><small>1st in league</small></div>`}
      <${Bars} label=${`${t}, one bar for each game`} height=${64} format=${v => `${num(v)} points`} bars=${games.map(g => ({ ...gameBar(g, g[k]), color: c }))}/><p class="quiet">One bar a game, by week. Tap one.</p></${Card}>`; });
}
function Splits({ games }) {
  if (!games.length) return null;
  return html`<${Card} title="Wins and losses by place" icon="chart-donut" half>${splits(games, WEST.filter(a => a !== US)).map(([n, r]) => { const all = r.w + r.l + r.t; return html`<div key=${n} class="nfl-stat"><span>${n}</span><b>${all ? record(r) : '--'}</b><div class="nfl-wl" role="img" aria-label=${`${n}: ${r.w} wins, ${r.l} losses`}><i style=${`flex:${r.w};background:var(--good)`}></i><i style=${`flex:${r.l};background:var(--bad)`}></i></div></div>`; })}</${Card}>`;
}
function Form({ games }) {
  const last = games.slice(-5); if (!last.length) return null; const wins = last.filter(g => res(g) === 'W').length;
  return html`<${Card} title="Last five games" icon="fire" half><div class="big">${wins}<small> of ${last.length} won</small></div>
    <div class="nfl-form">${last.map((g, i) => html`<span key=${g.id || i} style=${`--t:${tone(res(g))}`} aria-label=${`${res(g)} ${g.oppAbbr} ${g.us} to ${g.them}`}><b>${res(g)}</b><small>${g.oppAbbr}</small><small>${g.us}-${g.them}</small></span>`)}</div></${Card}>`;
}
function Leaders({ list }) {
  if (!list?.length) return null;
  return html`<${Card} title="Chargers stat leaders" icon="star">${list.map(p => html`<div key=${p.stat} class="row"><${Pic} src=${p.photo} cls="nfl-face"/><div><b>${p.name}</b><small>${p.value}</small></div><span class="end nfl-dim">${String(p.stat).replace(/ Yards$/, '')}</span></div>`)}</${Card}>`;
}
function Division({ d }) {
  if (!d.division?.length) return null; const lead = d.division[0], gb = t => ((lead.w - t.w) + (t.l - lead.l)) / 2, max = Math.max(1, ...d.division.map(gb));
  return html`<${Card} title="AFC West division standings" icon="trophy"><table class="nfl-table"><thead><tr><th>Team</th><th>W-L</th><th>Division</th><th>Points +/-</th><th>Games behind</th></tr></thead><tbody>${d.division.map(t => html`<tr key=${t.abbr} class=${t.abbr === US ? 'me' : ''}><td><${Logo} src=${t.logo} size=${20}/>${t.abbr}</td><td>${record(t)}</td><td>${t.div || '--'}</td><td>${t.pf == null || t.pa == null ? '--' : signed(t.pf - t.pa)}</td><td><div class="nfl-gb"><i style=${`width:${(1 - gb(t) / max) * 100}%`}></i></div><em>${gb(t) ? num(gb(t), 1) : '0'}</em></td></tr>`)}</tbody></table></${Card}>`;
}
function Eliminated({ d }) {
  if (!d.team?.eliminated) return null; const p = d.draft;
  return html`<${Card} title="Draft position" icon="flag" c="gold"><p class="nfl-out-of">Out of the playoff race. Next up is the draft.</p>
    ${p && html`<${Gauge} value=${33 - p.from} max=${32} size=${150} label="Draft position, earlier is fuller"><b>${p.from === p.to ? nth(p.from) : `${p.from}-${p.to}`}</b><span>pick</span></${Gauge}>
    <p class="quiet">Estimate from records today. Tiebreakers are not included.</p>`}</${Card}>`;
}
function Playoffs({ p }) {
  const [conf, set] = useState('afc'); if (!p?.afc?.length && !p?.nfc?.length) return null;
  return html`<${Card} title="Playoff seeds right now" icon="flag"><${Seg} label="Conference" options=${[['afc', 'AFC'], ['nfc', 'NFC']]} value=${conf} onChange=${v => { buzz(); set(v); }}/>
    ${p[conf]?.length ? html`<table class="nfl-table"><tbody>${p[conf].map(t => html`<tr key=${t.abbr} class=${t.abbr === US ? 'me' : ''}><td><em>${t.seed}</em><${Logo} src=${t.logo} size=${20}/>${t.name || t.abbr}</td><td>${t.streak || ''}</td><td>${t.record}</td></tr>`)}</tbody></table>` : html`<p class="quiet">Not set yet.</p>`}</${Card}>`;
}
function Coming({ games }) {
  if (!games?.length) return null;
  return html`<${Card} title="Upcoming games" icon="calendar-blank">${games.map((g, i) => html`<div key=${g.id || i} class="row"><${Logo} src=${g.oppLogo} size=${28}/><div><b>${g.home ? 'vs' : 'at'} ${g.opponent || g.oppAbbr}</b><small>${[(g.round || g.week) && weekOf(g), day(g.date), g.timeKnown !== false && clock(g.date), g.tv].filter(Boolean).join(', ')}</small></div></div>`)}</${Card}>`;
}
function Injuries({ list }) {
  if (!list) return null;
  return html`<${Card} title="Chargers injury list" icon="cross" c="red">${list.length ? list.map(p => html`<div key=${p.name} class="row"><div><b>${p.name}</b><small>${[p.pos, p.detail].filter(Boolean).join(', ')}</small></div><span class=${'end ' + (/out|reserve|doubtful/i.test(p.status) ? 'down' : '')}>${p.status}</span></div>`) : html`<p class="quiet">No injuries listed for the next game.</p>`}</${Card}>`;
}
function News({ news }) {
  if (!news?.length) return null;
  return html`<${Card} title="Chargers news" icon="newspaper" cls="wide"><div class="nfl-news">${news.slice(0, 9).map((n, i) => { const url = https(n.url), body = html`<${Pic} src=${n.image} cls="nfl-thumb"/><div><b>${n.title}</b><small>${[n.source, n.date && ago(n.date)].filter(Boolean).join(', ')}</small></div>`;
    return url ? html`<a key=${i} class="press" href=${url} target="_blank" rel="noopener" onClick=${buzz}>${body}</a>` : html`<div key=${i}>${body}</div>`; })}</div></${Card}>`;
}
function Scores({ games, week }) {
  if (!games?.length) return null;
  const team = (t, pre) => html`<span class=${t?.abbr === US ? 'me' : ''}><${Logo} src=${t?.logo} size=${18}/><b>${t?.abbr}</b><small>${t?.record}</small><strong>${pre ? '' : t?.score}</strong></span>`;
  return html`<${Card} title=${week ? `Scores around the NFL, week ${week}` : 'Scores around the NFL'} icon="football" cls="wide"><div class="nfl-board">${games.map(g => html`<div key=${g.id} class=${g.state === 'in' ? 'live' : ''}>${team(g.away, g.state === 'pre')}${team(g.home, g.state === 'pre')}<small>${g.state === 'pre' && g.date ? `${day(g.date)}, ${clock(g.date)}` : g.detail}</small></div>`)}</div></${Card}>`;
}
function LeaguePick({ x }) {
  const [busy, setBusy] = useState(false), [note, setNote] = useState('');
  if (!(x.leagues?.length > 1)) return null;
  const pick = async id => { buzz(); saveSettings({ sleeperLeague: id }); if (demo) return; setBusy(true); setNote('');
    try { await sync(); const { error } = await sb.functions.invoke('refresh'); if (error) throw error; await sync(); } catch { setNote('Saved. The matchup changes at the next update.'); } finally { setBusy(false); } };
  const chosen = settings().sleeperLeague || x.leagues.find(l => l.name === x.league)?.id;
  return html`<label class="field"><span>Which team</span><select value=${chosen} disabled=${busy} onChange=${e => pick(e.target.value)}>${x.leagues.map(l => html`<option key=${l.id} value=${l.id} selected=${l.id === chosen}>${l.team ? `${l.team}, ${l.name}` : l.name}</option>`)}</select></label>
    ${(busy || note) && html`<p class="quiet" role="status">${busy ? 'Loading that team' : note}</p>`}`;
}
function Fantasy() {
  const f = feed('fantasy'), x = f?.data;
  if (!x?.league) return html`<${Card} title="Fantasy" icon="users" c="pink"><p class="quiet">${x ? 'No Sleeper league found for this season.' : f?.error ? 'Sleeper could not be read. Check the username in Settings.' : 'Not connected yet. Add your Sleeper username to see your matchup.'}</p><button class="btn soft sch-gap" onClick=${() => { buzz(); go('settings'); }}>Open Settings</button></${Card}>`;
  const max = Math.max(1, x.us?.points || 0, x.them?.points || 0);
  const side = (t, c) => t && html`<div class="nfl-stat"><span>${t.name}</span><b>${t.points == null ? '--' : num(t.points, 1)}</b><div class="meter"><i style=${`width:${(t.points || 0) / max * 100}%;background:${c}`}></i></div></div>`;
  return html`<${Card} title="Fantasy matchup" icon="users" c="pink"><${LeaguePick} x=${x}/><p class="quiet">${[x.league, x.week && `${x.final ? 'final, ' : ''}week ${x.week}`, x.record, x.rank && `${nth(x.rank)} place`].filter(Boolean).join(', ')}</p>
      ${x.us ? html`${side(x.us, 'var(--c)')}${side(x.them, 'var(--ink-3)')}${x.them && x.us.points != null && x.them.points != null && html`<p class=${x.us.points >= x.them.points ? 'up' : 'down'}>${x.us.points === x.them.points ? 'Tied' : `${x.us.points > x.them.points ? x.final ? 'Won' : 'Ahead' : x.final ? 'Lost' : 'Behind'} by ${num(Math.abs(x.us.points - x.them.points), 1)}`}</p>`}` : html`<p class="quiet">No matchup this week.</p>`}
      <p class="quiet">${updated(f)}</p></${Card}>
    ${x.players?.length > 0 && html`<${Card} title="Your fantasy starters, points this week" icon="user" c="pink"><${Bars} label="Points by starter" bars=${x.players.map(p => ({ label: p.pos, full: p.name, value: p.points == null ? null : Math.max(0, p.points) }))} format=${v => `${num(v, 1)} pts`}/>${x.players.map((p, i) => html`<div key=${i} class="row nfl-tight"><div><b>${p.name}</b></div><small>${p.pos}</small><span class="end">${p.points == null ? '--' : num(p.points, 1)}</span></div>`)}</${Card}>`}
    ${x.standings?.length > 0 && html`<${Card} title="Fantasy standings" icon="trophy" c="pink"><table class="nfl-table"><thead><tr><th>Team</th><th>W-L</th><th>Points</th></tr></thead><tbody>${x.standings.map((s, i) => html`<tr key=${i} class=${s.me ? 'me' : ''}><td><em>${i + 1}</em>${s.name}</td><td>${s.w}-${s.l}</td><td>${num(s.pts)}</td></tr>`)}</tbody></table></${Card}>`}`;
}
export default function Chargers() {
  useStore(); const f = feed('nfl'), d = f?.data;
  // loadNfl throttles itself: every minute while a game is live, else every ten.
  useEffect(() => { loadNfl(); const t = setInterval(() => loadNfl(), 30000); return () => clearInterval(t); }, []);
  const games = (d?.results || [...(d?.last || [])].reverse()).filter(g => g.us != null && g.them != null);
  return html`<${Page} title="Chargers" back="more" sub=${updated(f)}>
    ${d ? html`<${Matchup} d=${d}/><${Chance} d=${d}/><${Eliminated} d=${d}/><${Season} d=${d} games=${games}/><${Scoring} d=${d} games=${games}/><${Splits} games=${games}/><${Form} games=${games}/><${Leaders} list=${d.leaders}/><${Division} d=${d}/><${Playoffs} p=${d.playoffs}/><${Coming} games=${d.schedule}/><${Injuries} list=${d.injuries}/><${News} news=${d.news}/><${Scores} games=${d.scoreboard} week=${d.week}/>`
      : html`<div class="wide"><${Empty} icon="football" text=${f?.error ? 'Scores could not be loaded. Check your connection, then try again.' : 'Loading scores. They appear here once your phone is online.'} action="Try again" onAction=${() => { buzz(); loadNfl(true); }}/></div>`}
    <${Fantasy}/></${Page}>`;
}
