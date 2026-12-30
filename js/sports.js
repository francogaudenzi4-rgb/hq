const TEAM = '24', ABBR = 'LAC', S = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl';
const AFC_WEST = ['LAC', 'KC', 'DEN', 'LV'];
const get = async u => { const r = await fetch(u, { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error(`${new URL(u).hostname} answered ${r.status}`); return r.json(); };
const soft = p => p.catch(e => { console.warn(e.message); return null; });
const score = s => s == null ? null : Number(typeof s === 'object' ? s.value ?? s.displayValue : s);
const rec = c => (c.record || c.records || [])[0]?.displayValue || (c.records || [])[0]?.summary || '';
const logo = t => t.logo || t.logos?.[0]?.href || '';
export function game(e) {
  const c = e.competitions[0], us = c.competitors.find(x => x.team.abbreviation === ABBR), them = c.competitors.find(x => x !== us); if (!us || !them) return null;
  const st = c.status?.type || {}, a = score(us.score), b = score(them.score);
  return { id: e.id, week: e.week?.number ?? null, round: e.seasonType?.type === 3 ? e.week?.text || 'Playoffs' : null, date: e.date, timeKnown: e.timeValid !== false, home: us.homeAway === 'home', opponent: them.team.displayName, oppAbbr: them.team.abbreviation, oppLogo: logo(them.team), oppRecord: rec(them), tv: (c.broadcasts || []).map(b => b.media?.shortName || b.names?.[0]).filter(Boolean).join(', '), state: st.state || 'pre', detail: st.shortDetail || '', us: a, them: b, won: st.completed ? a > b : null, tied: st.completed ? a === b : null };
}
const all = stand => (stand?.children || []).flatMap(c => c.standings?.entries || []);
/** League rank of points scored and allowed per game, and where an eliminated team would draft. */
export function league(rows, abbr = ABBR) {
  const played = rows.filter(t => t.w + t.l + t.t > 0), me = played.find(t => t.abbr === abbr); if (!me) return { ranks: null, draft: null };
  const games = t => t.w + t.l + t.t, pct = t => (t.w + t.t / 2) / games(t);
  const rank = (k, dir) => { if (me[k] == null) return null; const v = played.filter(t => t[k] != null).map(t => t[k] / games(t)), mine = me[k] / games(me); return { per: mine, rank: 1 + v.filter(x => (x - mine) * dir > 1e-9).length, of: v.length, avg: v.reduce((a, b) => a + b, 0) / v.length }; };
  // shortcut: ties share a range, because the real tiebreaker (strength of schedule) is not in this feed.
  const worse = played.filter(t => pct(t) < pct(me) - 1e-9).length, same = played.filter(t => Math.abs(pct(t) - pct(me)) < 1e-9).length;
  return { ranks: { pf: rank('pf', 1), pa: rank('pa', -1) }, draft: me.clinched === 'e' ? { from: worse + 1, to: worse + same } : null };
}
const leadersOf = sum => (sum?.leaders || []).find(t => t.team?.abbreviation === ABBR)?.leaders?.map(l => { const top = l.leaders?.[0]; return top?.athlete && { stat: l.displayName || l.name, name: top.athlete.displayName, pos: top.athlete.position?.abbreviation || '', value: top.displayValue || '', photo: top.athlete.headshot?.href || '' }; }).filter(Boolean) || [];
const hex = c => /^[0-9a-f]{6}$/i.test(c || '') ? '#' + c : '';
export async function nfl() {
  const [team, sched, stand, news] = await Promise.all([soft(get(`${S}/teams/${TEAM}`)), get(`${S}/teams/${TEAM}/schedule?seasontype=2`), soft(get('https://site.api.espn.com/apis/v2/sports/football/nfl/standings')), soft(get(`${S}/news?team=${TEAM}&limit=12`))]);
  let games = (sched.events || []).map(game).filter(Boolean);
  if (!games.some(g => g.state !== 'post')) { const post = await soft(get(`${S}/teams/${TEAM}/schedule?seasontype=3`)); games = games.concat((post?.events || []).map(game).filter(Boolean)); }
  const next = games.find(g => g.state === 'pre') || null, live = games.find(g => g.state === 'in') || null, focus = live || next;
  // Off-season there is no next game, so the last one still supplies the season leaders.
  const done = games.filter(g => g.state === 'post'), ref = focus || done[done.length - 1];
  const [sum, sbNow] = await Promise.all([ref ? soft(get(`${S}/summary?event=${ref.id}`)) : null, soft(get(`${S}/scoreboard`))]);
  const head = sum?.header?.competitions?.[0], mine = head?.competitors?.find(c => c.team?.abbreviation === ABBR), other = head?.competitors?.find(c => c !== mine);
  if (focus && mine) { focus.color = hex(mine.team.color); focus.oppColor = hex(other?.team?.color); }
  if (live) {
    live.us = score(mine?.score) ?? live.us; live.them = score(other?.score) ?? live.them; live.detail = head?.status?.type?.shortDetail || live.detail;
    const p = sum?.winprobability?.at(-1)?.homeWinPercentage; live.winPct = p == null ? null : Math.round((live.home ? p : 1 - p) * 100);
  }
  // Playoff weeks start again at 1, so the season type has to match too.
  let sb = sbNow; const wk = sbNow?.week?.number, type = next?.round ? 3 : 2;
  if (sbNow?.events?.length && sbNow.events.every(e => e.status.type.completed) && next?.week && (next.week !== wk || sbNow.season?.type !== type)) sb = await soft(get(`${S}/scoreboard?seasontype=${type}&week=${next.week}`)) || sbNow;
  if (next && !live) { const p = +(next.home ? sum?.predictor?.homeTeam : sum?.predictor?.awayTeam)?.gameProjection; next.model = p > 0 ? Math.round(p) : null; }
  if (focus) { focus.line = sum?.pickcenter?.[0]?.details || ''; focus.overUnder = sum?.pickcenter?.[0]?.overUnder ?? null; focus.venue = sum?.gameInfo?.venue?.fullName || ''; focus.tv ||= (sum?.header?.competitions?.[0]?.broadcasts || []).map(b => b.media?.shortName).filter(Boolean).join(', '); }
  const row = e => { const s = Object.fromEntries(e.stats.map(x => [x.name, x.displayValue])); return { abbr: e.team.abbreviation, name: e.team.shortDisplayName, logo: logo(e.team), w: +s.wins || 0, l: +s.losses || 0, t: +s.ties || 0, record: s.overall || '', seed: +s.playoffSeed || 99, clinched: s.clincher || '', pf: s.pointsFor == null ? null : +s.pointsFor, pa: s.pointsAgainst == null ? null : +s.pointsAgainst, streak: s.streak || '', div: s['vs. Div.'] || s.divisionRecord || '', conf: s['vs. Conf.'] || '' }; };
  const conf = i => (stand?.children?.[i]?.standings?.entries || []).map(row).sort((a, b) => a.seed - b.seed), afc = conf(0), nfc = conf(1), me = afc.find(t => t.abbr === ABBR);
  const side = (e, h) => { const c = e.competitions[0].competitors.find(x => x.homeAway === h); return { abbr: c.team.abbreviation, color: hex(c.team.color), logo: logo(c.team), score: e.status.type.state === 'pre' ? null : score(c.score), record: rec(c) }; };
  const { ranks, draft } = league(all(stand).map(row));
  if (focus) focus.oppRecord ||= all(stand).map(row).find(t => t.abbr === focus.oppAbbr)?.record || '';
  return {
    results: done, bye: sched.byeWeek ?? null, ranks, draft, leaders: leadersOf(sum),
    team: { record: me?.record || '', standing: team?.team?.standingSummary || '', logo: logo(team?.team || {}), eliminated: me?.clinched === 'e' }, next, live, last: games.filter(g => g.state === 'post').slice(-5).reverse(), schedule: games.filter(g => g.state === 'pre'),
    division: afc.filter(t => AFC_WEST.includes(t.abbr)).sort((a, b) => (b.w + b.t / 2) - (a.w + a.t / 2) || a.seed - b.seed), playoffs: { afc: afc.slice(0, 7), nfc: nfc.slice(0, 7) }, week: sb?.season?.type === 2 ? sb.week?.number ?? null : null,
    scoreboard: (sb?.events || []).map(e => ({ id: e.id, date: e.date, state: e.status.type.state, detail: e.status.type.shortDetail, away: side(e, 'away'), home: side(e, 'home') })),
    injuries: (focus && sum?.injuries || []).filter(t => t.team.abbreviation === ABBR).flatMap(t => t.injuries.map(i => ({ name: i.athlete.displayName, pos: i.athlete.position?.abbreviation || '', status: i.status, detail: i.details?.type || '' }))),
    news: (news?.articles || []).map(a => ({ title: a.headline, url: a.links?.web?.href || '', source: 'ESPN', date: a.published, image: a.images?.[0]?.url || '' })).filter(a => a.url.startsWith('https://')),
  };
}
/** The betting sites name some teams differently from ESPN. */
export const KALSHI = { WSH: 'WAS', JAX: 'JAC' }, POLY = { LAR: 'la' };
/** Chance the Chargers win, from Polymarket's public prices. */
export async function polymarket(next) {
  if (!next) return null; const opp = (POLY[next.oppAbbr] || next.oppAbbr).toLowerCase(), slug = `nfl-${next.home ? opp : 'lac'}-${next.home ? 'lac' : opp}-${next.date.slice(0, 10)}`, p = await get(`https://gamma-api.polymarket.com/markets/slug/${slug}`); if (!p?.outcomes) return null;
  const i = JSON.parse(p.outcomes).findIndex(o => /chargers/i.test(o)); return i < 0 ? null : { pct: Math.round(+JSON.parse(p.outcomePrices)[i] * 100), url: `https://polymarket.com/event/${p.events?.[0]?.slug || slug}` };
}
