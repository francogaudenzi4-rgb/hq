// Weather from Open-Meteo (free, no key). Asked from this device; the rounded spot never goes to HQ's server.
import { html, useState, useEffect, Icon, buzz, toast, ago } from './ui.js';
const SPOT = 'hq-spot', SAVED = 'hq-weather', FRESH = 30 * 6e4;
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode: works without a copy */ } };
export const round2 = n => Math.round(n * 100) / 100;
export const address = s => `https://api.open-meteo.com/v1/forecast?latitude=${s.lat}&longitude=${s.lon}&current=temperature_2m,apparent_temperature,weather_code,is_day&hourly=temperature_2m,precipitation_probability,weather_code&daily=temperature_2m_max,temperature_2m_min&temperature_unit=fahrenheit&timeformat=unixtime&timezone=auto&forecast_days=2`;
/** World Meteorological Organization weather codes -> a plain word */
export const skyOf = c => c == null ? '' : c <= 1 ? 'Clear' : c === 2 ? 'Partly cloudy' : c === 3 ? 'Cloudy' : c <= 48 ? 'Fog' : c >= 95 ? 'Storms' : c >= 71 && c <= 77 || c === 85 || c === 86 ? 'Snow' : c === 66 || c === 67 || c === 56 || c === 57 ? 'Freezing rain' : 'Rain';
const WET = ['Rain', 'Snow', 'Storms', 'Freezing rain'], hour = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric' });
/** Open-Meteo's answer -> only what the card needs, or null if it is not usable. */
export function clean(j) {
  const n = x => typeof x === 'number' && Number.isFinite(x) ? x : null, c = j?.current, d = j?.daily, h = j?.hourly; if (n(c?.temperature_2m) == null || !Array.isArray(h?.time)) return null;
  return { now: n(c.temperature_2m), feels: n(c.apparent_temperature), code: n(c.weather_code), day: c.is_day !== 0, hi: n(d?.temperature_2m_max?.[0]), lo: n(d?.temperature_2m_min?.[0]), hours: h.time.slice(0, 48).map((t, i) => ({ t: t * 1000, temp: n(h.temperature_2m?.[i]), rain: n(h.precipitation_probability?.[i]) || 0, code: n(h.weather_code?.[i]) })) };
}
/** One plain line about the next 14 hours. */
export function lineFor(w, now = Date.now()) {
  const next = w.hours.filter(h => h.t > now - 36e5 && h.t <= now + 14 * 36e5), wet = h => h.rain >= 50 && WET.includes(skyOf(h.code)), sky = skyOf(w.code);
  if (WET.includes(sky)) { const dry = next.find(h => h.t > now && !wet(h)); return dry ? `${sky} until ${hour(dry.t)}` : `${sky} for the rest of the day`; }
  const first = next.find(h => h.t > now && wet(h)); if (first) return `${skyOf(first.code)} at ${hour(first.t)}`;
  if (w.feels != null && w.now - w.feels >= 6) return `Feels like ${Math.round(w.feels)} degrees`;
  const temps = next.filter(h => h.temp != null), low = temps.reduce((a, h) => !a || h.temp < a.temp ? h : a, null);
  return low && w.now - low.temp >= 12 ? `Down to ${Math.round(low.temp)} degrees by ${hour(low.t)}` : next.some(h => h.rain >= 30) ? 'Small chance of rain' : 'Staying dry';
}
let asking = null;
const load = spot => asking ||= fetch(address(spot), { signal: AbortSignal.timeout(12000), referrerPolicy: 'no-referrer' }).then(r => { if (!r.ok) throw new Error('weather ' + r.status); return r.json(); }).then(j => { const w = clean(j); if (!w) throw new Error('weather answer'); const x = { ...w, at: Date.now(), spot }; save(SAVED, x); return x; }).finally(() => { asking = null; });
const find = () => new Promise((ok, bad) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => ok({ lat: round2(p.coords.latitude), lon: round2(p.coords.longitude) }), bad, { maximumAge: 6e5, timeout: 15000 }) : bad({}));
const same = (a, b) => !!a && !!b && a.lat === b.lat && a.lon === b.lon;

/** Half card for Home. Location is asked for only when this card is tapped, which also moves it to where he is now. */
export function WeatherCard() {
  const [spot, setSpot] = useState(() => read(SPOT)), [w, set] = useState(() => { const x = read(SAVED); return x?.hours && same(x.spot, read(SPOT)) ? x : null; }), [busy, setBusy] = useState(false);
  const refresh = s => load(s).then(set).catch(() => {});
  useEffect(() => { if (!spot) return; const go = () => { if (!document.hidden && Date.now() - (read(SAVED)?.at || 0) > FRESH) refresh(spot); }; if (!w) refresh(spot); else go(); const i = setInterval(go, 6e4); document.addEventListener('visibilitychange', go); return () => { clearInterval(i); document.removeEventListener('visibilitychange', go); }; }, [spot]);
  const tap = async () => { if (busy) return; buzz(); setBusy(true); try { const s = await find(); save(SPOT, s); await refresh(s); setSpot(s); } catch (e) { toast(e?.code === 1 ? 'Location is off for HQ. Turn it on in your phone settings.' : 'Could not find where you are. Try again.'); } setBusy(false); };
  const old = w && Date.now() - w.at > 3 * 36e5, sky = w && skyOf(w.code), icon = !w ? 'sun-horizon' : WET.includes(sky) ? (sky === 'Storms' ? 'lightning' : 'drop') : w.code > 2 ? 'sun-horizon' : w.day ? 'sun' : 'moon-stars', next = w ? w.hours.filter(h => h.t > Date.now()).slice(0, 12) : [], top = Math.max(...next.map(h => h.temp ?? -99)), low = Math.min(...next.map(h => h.temp ?? 199));
  return html`<button class=${`card half press c-cyan lf-weather${old ? ' lf-old' : ''}`} onClick=${tap} aria-busy=${busy} aria-label=${w ? `Weather: ${Math.round(w.now)} degrees, ${lineFor(w)}. Tap to update for where you are.` : 'Show the weather where you are'}><span class="card-h"><${Icon} n=${icon} fill size=${15}/><b>Weather</b>${w && html`<small>${sky}</small>`}</span>
    ${w ? html`<span class="big">${Math.round(w.now)}°<small> ${w.hi == null ? '' : `H ${Math.round(w.hi)}`} ${w.lo == null ? '' : `L ${Math.round(w.lo)}`}</small></span><span class="quiet lf-line">${busy ? 'Checking' : old ? `From ${ago(new Date(w.at))}` : lineFor(w).replace(' for the rest of the day', ' all day').replace(' degrees', '°')}</span>
      <span class="lf-hours" aria-hidden="true">${next.map(h => html`<i class=${h.rain >= 50 ? 'wet' : ''} style=${`height:${h.temp == null ? 10 : 18 + (h.temp - low) / (top - low || 1) * 82}%`}></i>`)}</span><span class="lf-foot"><small>12 h</small><small>${`Rain ${Math.max(0, ...next.map(h => h.rain))}%`}</small></span>`
    : html`<span class="quiet lf-line">${busy ? 'Finding you' : spot ? 'No answer yet' : ''}</span><span class="chip c-cyan"><${Icon} n="map-pin" size=${15}/>${spot ? 'Try again' : 'Use my location'}</span>`}</button>`;
}
