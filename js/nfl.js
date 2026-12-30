// Loads Chargers data straight from this device, because ESPN refuses the server.
import { nfl, polymarket } from './sports.js'; import { feed, setFeed, demo } from './store.js';
let last = 0;
export async function loadNfl(force) {
  if (demo || !navigator.onLine || (!force && Date.now() - last < (feed('nfl')?.data?.live ? 60e3 : 600e3))) return; last = Date.now();
  if (!feed('nfl')?.data) try { const c = JSON.parse(localStorage.getItem('hq-nfl')); if (c) { setFeed('nfl', c.nfl); setFeed('odds', c.odds); } } catch {}
  try { const n = await nfl(); setFeed('nfl', n); const p = await polymarket(n.next).catch(() => null), k = feed('kalshi')?.data; const o = { game: n.next ? (n.next.home ? `${n.next.oppAbbr} at LAC` : `LAC at ${n.next.oppAbbr}`) : null, polymarket: p, kalshi: k?.pct != null && n.next && k.event?.includes(n.next.oppAbbr) ? { pct: k.pct, url: k.url } : null }; setFeed('odds', o); localStorage.setItem('hq-nfl', JSON.stringify({ nfl: n, odds: o })); }
  catch (e) { setFeed('nfl', null, 'Scores could not be loaded right now.'); console.warn(e); }
}
