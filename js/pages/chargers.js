import { html, useState, Icon, Card, Empty, Seg, Page, go, num, ago } from '../ui.js';
import { useStore, feed } from '../store.js';
import { https } from '../school-logic.js';
import { updated } from './calendar.js';

const US = 'LAC';
const day = iso => new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const clock = iso => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

function Logo({ src, size = 56 }) {
  const [bad, setBad] = useState(null);
  return https(src) && bad !== src ? html`<img class="nfl-logo" src=${src} width=${size} height=${size} alt="" referrerpolicy="no-referrer" onError=${() => setBad(src)}/>` : null;
}
const Out = ({ url, cls = 'link', children }) => https(url) && html`<a class=${cls} href=${url} target="_blank" rel="noopener">${children}<${Icon} n="arrow-square-out" size=${16}/></a>`;

function countdown(iso) {
  const h = Math.floor((new Date(iso) - Date.now()) / 36e5);
  if (Number.isNaN(h)) return null;
  if (h < 0) return 'Kickoff time passed';
  if (h < 1) return 'Kickoff within the hour';
  const d = Math.floor(h / 24);
  return `${d ? `${d} ${d === 1 ? 'day' : 'days'} ` : ''}${h % 24} ${h % 24 === 1 ? 'hour' : 'hours'} to kickoff`;
}
// Own drawing: field stripes and two slanted bolt shapes.
const Art = () => html`<svg class="nfl-art" viewBox="0 0 360 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="M0 150H360M0 175H360M60 130L20 200M180 130V200M300 130L340 200" stroke="#fff" stroke-opacity=".14" stroke-width="2" fill="none"/><path d="M250 -10L196 86H236L198 168L306 62H262L312 -10Z" fill="var(--gold)" opacity=".2"/><path d="M96 20L56 100H86L60 164L140 78H106L140 20Z" fill="#cfe9ff" opacity=".13"/></svg>`;

function Side({ abbr, name, record, logo, score, where }) {
  return html`<div class="nfl-side"><${Logo} src=${logo}/><b class="nfl-abbr">${abbr || '--'}</b>${score != null && html`<strong class="nfl-score">${score}</strong>`}<small>${[name, record].filter(Boolean).join(', ')}</small><small>${where}</small></div>`;
}
function Matchup({ d }) {
  const g = d.next, live = d.live, team = d.team || {};
  if (!g && !live) return html`<section class="nfl-hero wide"><${Art}/><div class="nfl-in"><${Logo} src=${team.logo} size=${72}/><b class="nfl-abbr">Off-season</b><p>${team.record ? `Finished ${team.record}${team.standing ? `, ${team.standing}` : ''}. ` : ''}The next game shows up when the schedule is out.</p></div></section>`;
  // The live feed may give us/them or home/away, so read both.
  const home = g ? g.home : !!live.homeTeam, side = k => live?.[k] ?? live?.[(k === 'us') === home ? 'home' : 'away']?.score ?? null;
  const us = html`<${Side} abbr=${US} record=${team.record} logo=${team.logo} where=${home ? 'Home' : 'Away'} score=${live ? side('us') : null}/>`;
  const them = html`<${Side} abbr=${g?.oppAbbr ?? live?.oppAbbr} record=${g?.oppRecord} logo=${g?.oppLogo} where=${home ? 'Away' : 'Home'} score=${live ? side('them') : null}/>`;
  return html`<section class="nfl-hero wide" aria-label=${`Chargers ${home ? 'home' : 'away'} against ${g?.opponent || 'opponent'}`}><${Art}/><div class="nfl-in">
    <div class="nfl-vs">${home ? them : us}<span>${home ? 'at' : '@'}</span>${home ? us : them}</div>
    <p class="nfl-count">${live ? `Live${(live.clock || live.detail) ? `, ${live.clock || live.detail}` : ''}` : countdown(g.date)}</p>
    ${g && html`<p>${[day(g.date), clock(g.date), g.tv, g.venue].filter(Boolean).join('  ·  ')}</p>`}</div></section>`;
}
function Standing({ d }) {
  if (!d.division?.length && !d.team?.record) return null;
  return html`<${Card} title="Standings" icon="trophy"><div class="big">${d.team?.record || '--'}<small> ${d.team?.standing || ''}</small></div>
    ${d.division?.length > 0 && html`<table class="nfl-table"><thead><tr><th>Team</th><th>W</th><th>L</th><th>T</th></tr></thead><tbody>${d.division.map(t => html`<tr key=${t.abbr} class=${t.abbr === US ? 'me' : ''}><td><${Logo} src=${t.logo} size=${24}/>${t.name || t.abbr}</td><td>${t.w}</td><td>${t.l}</td><td>${t.t}</td></tr>`)}</tbody></table>`}</${Card}>`;
}
function Chance({ d }) {
  const f = feed('odds'), o = f?.data, g = d?.next;
  const markets = [['Kalshi', o?.kalshi], ['Polymarket', o?.polymarket]].filter(m => m[1]?.pct != null);
  if (!markets.length && !g?.line && g?.overUnder == null) return null;
  return html`<${Card} title="Chance to win" icon="chart-bar">
    ${markets.length ? html`<div class="split">${markets.map(([n, m]) => html`<div key=${n}><div class="big">${num(m.pct)}<small>%</small></div><div class="meter" role="img" aria-label=${`${n} market estimate ${num(m.pct)} percent`}><i style=${`width:${Math.max(0, Math.min(100, m.pct))}%;background:var(--powder)`}></i></div><${Out} url=${m.url}>Open ${n}</${Out}></div>`)}</div>
      <p class="quiet">Market estimate that the Chargers win${o.game ? ` (${o.game})` : ''}. ${updated(f) || ''}</p>` : html`<p class="quiet">No market estimate right now.</p>`}
    ${(g?.line || g?.overUnder != null) && html`<p class="quiet" style="margin-top:8px">${[g.line && `Line ${g.line}`, g.overUnder != null && `Total ${g.overUnder}`].filter(Boolean).join('. ')}</p>`}</${Card}>`;
}
function GameRow({ g }) {
  const played = g.us != null && g.them != null && g.won != null, res = g.won ? 'W' : g.us === g.them ? 'T' : 'L';
  return html`<div class="row">${played && html`<span class=${'dot nfl-res ' + (res === 'W' ? 'up' : res === 'L' ? 'down' : '')}>${res}</span>`}<div><b>${g.home ? 'vs' : 'at'} ${g.opponent || g.oppAbbr}</b><small>${[g.week && `Week ${g.week}`, g.date && day(g.date), !played && g.date && clock(g.date), g.tv].filter(Boolean).join(', ')}</small></div>${played && html`<span class="end">${g.us} to ${g.them}</span>`}</div>`;
}
const Games = ({ title, games }) => games?.length > 0 && html`<${Card} title=${title} icon="football">${games.map((g, i) => html`<${GameRow} key=${g.date || i} g=${g}/>`)}</${Card}>`;
function Injuries({ list }) {
  if (!list) return null;
  return html`<${Card} title="Injuries" icon="cross">${list.length ? list.map(p => html`<div key=${p.name} class="row"><div><b>${p.name}</b><small>${[p.pos, p.detail].filter(Boolean).join(', ')}</small></div><span class="end">${p.status}</span></div>`) : html`<p class="quiet">No injuries listed.</p>`}</${Card}>`;
}
function News({ news }) {
  if (!news?.length) return null;
  return html`<${Card} title="News" icon="newspaper">${news.slice(0, 8).map((n, i) => { const body = html`<div><b>${n.title}</b><small>${[n.source, n.date && ago(n.date)].filter(Boolean).join(', ')}</small></div>`, url = https(n.url);
    return url ? html`<a key=${i} class="row nfl-news" href=${url} target="_blank" rel="noopener">${body}<${Icon} n="arrow-square-out" size=${16}/></a>` : html`<div key=${i} class="row">${body}</div>`; })}</${Card}>`;
}
function Scores({ games }) {
  if (!games?.length) return null;
  const team = (t, pre) => html`<span class=${t?.abbr === US ? 'me' : ''}><${Logo} src=${t?.logo} size=${20}/><b>${t?.abbr}</b><small>${t?.record}</small><strong>${pre ? '' : t?.score}</strong></span>`;
  return html`<${Card} title="Around the league" icon="football" cls="wide"><div class="nfl-board">${games.map(g => html`<div key=${g.id}>${team(g.away, g.state === 'pre')}${team(g.home, g.state === 'pre')}<small>${g.state === 'pre' && g.date ? `${day(g.date)}, ${clock(g.date)}` : g.detail}</small></div>`)}</div></${Card}>`;
}
function Playoffs({ p }) {
  const [conf, set] = useState('afc'); if (!p?.afc?.length && !p?.nfc?.length) return null;
  return html`<${Card} title="Playoff picture" icon="flag"><${Seg} label="Conference" options=${[['afc', 'AFC'], ['nfc', 'NFC']]} value=${conf} onChange=${set}/>
    ${p[conf]?.length ? html`<table class="nfl-table"><thead><tr><th>Seed</th><th>Record</th></tr></thead><tbody>${p[conf].map(t => html`<tr key=${t.abbr} class=${t.abbr === US ? 'me' : ''}><td><em>${t.seed}</em><${Logo} src=${t.logo} size=${24}/>${t.name || t.abbr}</td><td>${t.record}</td></tr>`)}</tbody></table>` : html`<p class="quiet">Not set yet.</p>`}</${Card}>`;
}
function Fantasy() {
  const f = feed('fantasy'), x = f?.data;
  if (!x) return html`<${Card} title="Fantasy" icon="users"><p class="quiet">${f?.error ? 'Sleeper could not be read. Check the username in Settings.' : 'Not connected yet. Add your Sleeper username to see your matchup.'}</p><button class="btn soft" style="margin-top:12px" onClick=${() => go('settings')}>Open Settings</button></${Card}>`;
  const side = t => html`<div><div class="big">${t?.points == null ? '--' : num(t.points, 2)}</div><small>${t?.name}</small></div>`;
  return html`<${Card} title="Fantasy" icon="users"><p class="quiet" style="margin-bottom:10px">${[x.league, x.week && `week ${x.week}`, x.record, x.rank && `rank ${x.rank}`].filter(Boolean).join(', ')}</p>
    ${x.us ? html`<div class="split">${side(x.us)}${x.them && side(x.them)}</div>` : html`<p class="quiet">No matchup this week.</p>`}
    ${x.players?.length > 0 && html`<h3 class="nfl-h">Players</h3>${x.players.map((p, i) => html`<div key=${i} class="row"><div><b>${p.name}</b><small>${p.pos}</small></div><span class="end">${p.points == null ? '--' : num(p.points, 2)}</span></div>`)}`}
    ${x.standings?.length > 0 && html`<h3 class="nfl-h">League</h3><table class="nfl-table"><thead><tr><th>Team</th><th>W</th><th>L</th><th>Points</th></tr></thead><tbody>${x.standings.map(s => html`<tr key=${s.name} class=${s.me ? 'me' : ''}><td>${s.name}</td><td>${s.w}</td><td>${s.l}</td><td>${num(s.pts)}</td></tr>`)}</tbody></table>`}
    <p class="quiet" style="margin-top:8px">${updated(f)}</p></${Card}>`;
}
export default function Chargers() {
  useStore(); const f = feed('nfl'), d = f?.data;
  return html`<${Page} title="Chargers" back="more" sub=${updated(f)}>
    ${d ? html`<${Matchup} d=${d}/><${Chance} d=${d}/><${Standing} d=${d}/><${Games} title="Last results" games=${d.last}/><${Games} title="Coming up" games=${d.schedule}/><${Injuries} list=${d.injuries}/><${News} news=${d.news}/><${Playoffs} p=${d.playoffs}/>`
      : html`<div class="wide"><${Empty} icon="football" text=${f?.error ? 'Team data could not be loaded. It retries on the next refresh.' : 'Not connected yet. Team news and scores appear after the first refresh.'} action="Open Settings" onAction=${() => go('settings')}/></div>`}
    <${Fantasy}/>${d && html`<${Scores} games=${d.scoreboard}/>`}</${Page}>`;
}
