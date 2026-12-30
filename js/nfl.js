// Loads Chargers data straight from this device, because ESPN refuses the server.
import { nfl, polymarket, KALSHI } from './sports.js'; import { feed, setFeed, demo } from './store.js';
let last = 0;
export async function loadNfl(force) {
  // The saved copy comes first, so it also shows offline, with the time it was really loaded.
  if (!demo && !feed('nfl')?.data) try { const c = JSON.parse(localStorage.getItem('hq-nfl')); if (c) { setFeed('nfl', c.nfl); setFeed('odds', c.odds); if (c.at) feed('nfl').fetched_at = feed('odds').fetched_at = c.at; } } catch {}
  if (demo || !navigator.onLine || (!force && Date.now() - last < (feed('nfl')?.data?.live ? 60e3 : 600e3))) return; last = Date.now();
  try { const n = await nfl(); setFeed('nfl', n); const p = await polymarket(n.next).catch(() => null), k = feed('kalshi')?.data; const o = { game: n.next ? (n.next.home ? `${n.next.oppAbbr} at LAC` : `LAC at ${n.next.oppAbbr}`) : null, polymarket: p, kalshi: k?.pct != null && n.next && k.event?.includes(KALSHI[n.next.oppAbbr] || n.next.oppAbbr) ? { pct: k.pct, url: k.url } : null }; setFeed('odds', o); localStorage.setItem('hq-nfl', JSON.stringify({ nfl: n, odds: o, at: feed('nfl').fetched_at })); }
  catch (e) { last -= 540e3; /* try again in a minute, not ten */ setFeed('nfl', null, 'Scores could not be loaded right now.'); console.warn(e); }
}
