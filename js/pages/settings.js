import { html, useState, useEffect, Empty, Password, Icon, Card, Field, Page, Donut, Meter, toast, ago, num, money, go, buzz, burst, useEditing } from '../ui.js';
import { useStore, sb, demo, status, sync, feed, conn, setConn, get, list, settings, saveSettings, exportAll, currentUser, notify } from '../store.js';
import { SUPABASE_URL } from '../config.js';
import { cleanConnection } from '../people-logic.js';
import { needsInstall, pushState, enablePush, disablePush, sendTest, saveTimeZone } from '../push.js';
import { GUIDES, PROVIDERS } from '../guides.js';
import { SpotifySetup } from '../music.js';
import { lockAvailable, lockEnabled, enableLock, disableLock } from '../lock.js';

const onPhone = () => /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const copy = async text => { buzz(); try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { toast('Could not copy. Select the text instead.'); } };
const clock = iso => { const d = new Date(iso), t = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? t : `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${t}`; };

/** Runs an async action with a busy flag and keeps its error text. */
function useTask() {
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  return [busy, err, async (fn, quiet) => { if (!quiet) buzz(); setBusy(true); setErr(''); try { await fn(); } catch (e) { setErr(e.message || 'That did not work. Try again.'); } finally { setBusy(false); } }];
}
const Err = ({ text }) => text ? html`<p class="down" role="alert">${text}</p>` : null;

// ---- what is connected, judged from the data that has actually arrived ----
const HEALTH = ['sleep', 'weight', 'workout', 'nutrition'];
const hasHealth = () => list('steps').length > 0 || HEALTH.some(k => list(k).some(d => d.source === 'health'));
const feedOk = (key, name) => !!(feed(name)?.data && !feed(name).error && (demo || conn(key)));
const linkedFrom = source => list('account').some(a => a.linkId && a.source === source);
/** The setup checklist, easiest first. Also used for the number on More. `on` = the only device it can be done on. */
export function connections() {
  return [
    ['sleeper', 'football', 'Sleeper', 'blue', feedOk('sleeper_username', 'fantasy'), 'Your fantasy matchup'],
    ['letterboxd', 'film-slate', 'Letterboxd', 'orange', feedOk('letterboxd_username', 'letterboxd'), 'Films you watched, with your ratings'],
    ['canvas', 'graduation-cap', 'Canvas', 'orange', feedOk('canvas_url', 'canvas'), 'Due dates for class work'],
    ['calendar', 'calendar-blank', 'Google Calendar', 'red', feedOk('calendar_url', 'calendar'), 'Your events on Today', 'laptop'],
    ['banks', 'bank', 'Banks', 'green', linkedFrom('plaid'), 'Balances and spending'],
    ['investing', 'chart-line', 'Investing', 'lime', linkedFrom('snaptrade'), 'Brokerages and Kalshi'],
    ['polymarket', 'coins', 'Polymarket', 'blue', linkedFrom('polymarket'), 'Your balance and positions'],
    ['spotify', 'music-notes', 'Spotify', 'violet', !!feed('spotify')?.data, 'Top songs, song of the week, player'],
    ['laptop', 'sparkle', 'Claude', 'orange', !!feed('claude')?.data, 'Your limits and project time', 'laptop'],
    ['google', 'cloud-check', 'Google Drive and Gmail', 'cyan', !!feed('google')?.data, 'Recent files and mail that matters', 'laptop'],
    ['notes', 'note-pencil', 'Apple Notes', 'gold', list('note').length > 0, 'Your notes in HQ', 'phone'],
    ['photos', 'images', 'Photos', 'violet', list('photo').some(p => p.auto), 'Favorite photos as daily memories', 'phone'],
    ['health', 'heartbeat', 'Apple Health', 'pink', hasHealth(), 'Sleep, weight, steps and workouts', 'phone'],
  ].map(([id, icon, title, c, ok, gives, on]) => ({ id, icon, title, c, ok, gives, on }));
}

const Row = ({ icon, c, title, sub, end, ok, to }) => html`<a class=${'row set c-' + c} href=${'#/settings/' + to} onClick=${buzz}><span class="dot"><${Icon} n=${icon} fill/></span><div><b>${title}</b>${sub && html`<small>${sub}</small>`}</div>${end && html`<span class=${'state' + (ok ? ' ok' : '')}>${end}</span>`}<${Icon} n="caret-right" size=${13}/></a>`;
const Switch = ({ icon, c, title, sub, on, busy, disabled, err, onTap, children }) => html`<div class=${'row set c-' + c}><span class="dot"><${Icon} n=${icon} fill/></span><div><b>${title}</b><small>${sub}</small><${Err} text=${err}/>${children}</div>
  <button class="switch" role="switch" aria-label=${title} aria-checked=${on} aria-busy=${busy} disabled=${disabled || busy} onClick=${onTap}><i></i></button></div>`;

function LockSwitch() {
  const [can, setCan] = useState(null), [on, setOn] = useState(lockEnabled()), [busy, err, run] = useTask();
  useEffect(() => { lockAvailable().then(setCan); }, []);
  // The switch moves at once and goes back if Face ID is not finished. Nothing may be awaited before enableLock.
  const tap = () => run(async () => { if (on) { disableLock(); return setOn(false); } setOn(true); try { await enableLock(); } catch (e) { setOn(false); throw e; } });
  return html`<${Switch} icon="lock-key" c="cyan" title="Face ID lock" on=${on} busy=${busy} err=${err} disabled=${demo || (!on && !can)} onTap=${tap}
    sub=${demo ? 'Off in the preview' : can === false && !on ? 'This browser has no Face ID' : 'Locks after 5 minutes away'}/>`;
}
/** The switch on this device is not enough: the server must hold this device's row too. */
const registered = async () => { try { const s = await (await navigator.serviceWorker.getRegistration()).pushManager.getSubscription(); const { data, error } = await sb.from('push_subs').select('endpoint').eq('endpoint', s.endpoint); return !!error || data.length > 0; } catch { return true; } };
function Notifications() {
  const [state, setState] = useState(null), [busy, err, run] = useTask(), on = state === 'on', install = needsInstall();
  const check = async () => { let s = await pushState().catch(() => 'unsupported'); if (s === 'on' && !await registered()) s = 'off'; setState(s); };
  useEffect(() => { check(); }, []);
  // enablePush is the first thing awaited: iPhones only ask for permission straight from a tap.
  const turnOn = () => run(async () => { let timer; try { await Promise.race([enablePush(), new Promise((_, no) => { timer = setTimeout(() => no(new Error('It took too long. Close HQ, open it again and retry.')), 30000); })]); saveSettings({ reminders: true }); } catch (e) { throw new Error(`Notifications are still off. ${e.message}`); } finally { clearTimeout(timer); await check(); } });
  const where = onPhone() ? 'phone' : 'computer';
  const why = install ? 'Open HQ from its Home Screen icon first. In Safari tap Share, then "Add to Home Screen", then open the new icon.' : { demo: 'Off in the preview.', denied: onPhone() ? 'They are blocked. Open the iPhone Settings app, tap Notifications, tap HQ, turn on "Allow Notifications".' : 'They are blocked. Allow notifications for this site in the browser.', unsupported: 'This browser cannot show notifications.' }[state];
  return html`<${Card} cls="wide" title="Notifications" icon="bell"><p class="big-state" role="status">${state ? `Notifications are ${on ? 'on' : 'off'} on this ${where}` : 'Checking notifications'}</p>
    <p class="quiet">${why || 'A nudge when a habit is still not checked off, and for water, to-dos and birthdays.'}</p>${!install && onPhone() && html`<p class="quiet">iPhone only allows this when HQ is opened from its Home Screen icon.</p>`}
    <div class="form">${!on && !install && state === 'off' && html`<button class="btn" disabled=${busy} onClick=${turnOn}>${busy ? 'Turning on' : 'Turn on notifications'}</button>`}
      ${on && html`<button class="btn soft" disabled=${busy} onClick=${() => run(async () => { await sendTest(); toast('Test sent'); })}>Send a test</button><button class="btn soft" disabled=${busy} onClick=${() => run(async () => { try { await disablePush(); } finally { await check(); } })}>Turn off</button>`}<${Err} text=${err}/></div></${Card}>`;
}

function Main() {
  const all = connections(), done = all.filter(c => c.ok), todo = all.filter(c => !c.ok), s = settings(), here = onPhone() ? 'phone' : 'laptop';
  const next = todo.find(c => !c.on || c.on === here) || todo[0];
  return html`<${Page} title="Settings" back="more">
    <${Notifications}/>
    <${Card} cls="wide" title=${`${done.length} of ${all.length} connected`} icon="link">${next ? html`<a class="btn soft next" href=${'#/settings/' + next.id} onClick=${buzz}>Next: ${next.title}</a>` : html`<p class="quiet">Everything is set up.</p>`}<${Row} to="byhand" icon="note-pencil" title="Add by hand" sub="What cannot connect"/></${Card}>
    <div class="wide set-cols"><${Card} title="This device" icon="device-mobile"><${LockSwitch}/></${Card}>
    ${todo.length > 0 && html`<${Card} title="To connect, easiest first" icon="link">${todo.map(c => html`<${Row} key=${c.id} to=${c.id} icon=${c.icon} c=${c.c} title=${c.title} sub=${c.gives} end=${c === next ? 'Next' : c.on && c.on !== here ? `On your ${c.on}` : ''}/>`)}</${Card}>`}
    ${done.length > 0 && html`<${Card} title="Connected" icon="check-circle">${done.map(c => html`<${Row} key=${c.id} to=${c.id} icon=${c.icon} c=${c.c} title=${c.title} sub=${c.gives} end="Done" ok/>`)}</${Card}>`}
    <${Card} title="App" icon="gear"><${Row} to="goals" icon="target" c="orange" title="Goals and profile" sub=${`${s.waterGoal} oz water, ${num(s.calorieGoal)} calories`}/><${Row} to="data" icon="cloud-check" c="blue" title="Your data" sub="Backup, password, sign out"/></${Card}></div>
  </${Page}>`;
}

// ---- step by step guide ----
// One address works for every shortcut and script. It is remembered on this device, and the server only knows its fingerprint.
// Making another adds one, so shortcuts that already work are never cut off by accident.
let address = '', known = null; // known = fingerprints the server accepts, null until checked
const addressKey = () => 'hq-address:' + currentUser()?.id;
const hex = bytes => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
const print = async url => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(url.split('?t=')[1])));
async function loadAddress() {
  if (demo) return;
  const { data, error } = await sb.from('ingest_tokens').select('token_hash'); if (error) throw new Error('Could not check your address. Look at your connection.');
  known = data.map(r => r.token_hash);
  const saved = localStorage.getItem(addressKey()) || ''; address = saved && known.includes(await print(saved)) ? saved : '';
  if (saved && !address) localStorage.removeItem(addressKey());
  notify();
}
function Address({ manage }) {
  const [busy, err, run] = useTask(), others = known ? known.length - (address ? 1 : 0) : 0;
  const make = () => run(async () => {
    const t = hex(crypto.getRandomValues(new Uint8Array(32))), url = `${SUPABASE_URL}/functions/v1/ingest?t=${t}`, token_hash = await print(url);
    const { error } = await sb.from('ingest_tokens').insert({ token_hash }); // never upsert: that could replace a working address
    if (error) throw new Error(others ? 'Could not add an address. The one you have still works.' : 'Could not save the address. Try again.');
    localStorage.setItem(addressKey(), url); address = url; known = [...(known || []), token_hash]; notify();
    await saveTimeZone().catch(() => {});
  });
  const drop = () => { if (!confirm('Turn off every older address? Shortcuts and scripts that still use one stop working until you paste in the address shown here.')) return; run(async () => {
    const { error } = await sb.from('ingest_tokens').delete().neq('token_hash', await print(address)); if (error) throw new Error('Could not turn off the old addresses. Try again.');
    await loadAddress(); toast('Old addresses are off');
  }); };
  return html`<div class="address">${address ? html`<code class="token">${address}</code><button class="btn soft" onClick=${() => copy(address)}>Copy address</button><p class="quiet">Private. Use this same one everywhere.</p>`
    : html`${others > 0 && html`<p class="quiet">You made one before, and it still works. Adding another does not change it.</p>`}<button class="btn soft" disabled=${demo || busy || !known} onClick=${make}>${others ? 'Add an address' : 'Make my address'}</button>`}
    ${manage && address && others > 0 && html`<button class="btn bad" disabled=${busy} onClick=${drop}>Turn off old addresses (${others})</button>`}
    <${Err} text=${err}/></div>`;
}
function Steps({ id }) {
  const g = GUIDES[id], done = settings().guide || {};
  const parts = g?.parts || (g && [{ steps: g.steps }]);
  useEffect(() => { if (parts?.some(p => p.steps?.some(s => s.address))) loadAddress().catch(e => toast(e.message)); }, [id]);
  if (!g) return html`<div class="wide"><${Empty} icon="list-checks" text="The steps for this are not ready yet."/></div>`;
  const tick = (k, el) => { buzz(); if (!done[k]) burst(el); saveSettings({ guide: { ...done, [k]: !done[k] } }); };
  const list = (steps, key) => html`<ol class="guide">${steps.map((s, i) => { const k = `${key}:${i}`; return html`<li key=${k} class=${done[k] ? 'done' : ''}>
      <button class="num" aria-pressed=${!!done[k]} aria-label=${`Step ${i + 1} done`} onClick=${e => tick(k, e.currentTarget)}>${done[k] ? html`<${Icon} n="check"/>` : i + 1}</button>
      <div><h3>${s.t}</h3>${s.d.map(l => html`<p>${l}</p>`)}${s.address && (id === 'google' && address ? html`<p>The script you copied above already has it.</p>` : html`<${Address}/>`)}${s.copy && html`<div class="chips">${s.copy.map(c => html`<button class="chip mono" aria-label=${c.length > 90 ? null : `Copy ${c}`} onClick=${() => copy(c)}>${c.length > 90 ? 'Copy this text' : c}</button>`)}</div>`}</div></li>`; })}</ol>`;
  const table = rows => html`<table class="lines"><thead><tr><th>Line</th><th>Box</th><th>Pick</th></tr></thead><tbody>${rows.map(([line, box, pick = 'Value']) => html`<tr key=${line}><td>${line}:</td><td>${box}</td><td>${pick}</td></tr>`)}</tbody></table><p class="quiet">A "?" means the name is not checked: pick the closest one.</p>`;
  const count = (steps, key) => `${steps.filter((_, i) => done[`${key}:${i}`]).length} of ${steps.length} done`;
  if (g.parts) return parts.map(p => { const key = `${id}:${p.title}`; return html`<details class="card wide fold" key=${key} open=${p.open}><summary>${p.title}${p.steps && html`<small>${count(p.steps, key)}</small>`}</summary>${p.steps ? list(p.steps, key) : table(p.table)}</details>`; });
  const body = html`<${Meter} value=${g.steps.filter((_, i) => done[`${id}:${i}`]).length} max=${g.steps.length} label="Steps done"/>${list(g.steps, id)}`;
  // A long guide for something already connected stays closed until asked for.
  return g.steps.length > 5 && connections().find(c => c.id === id)?.ok
    ? html`<details class="card wide fold"><summary>Setup steps<small>${count(g.steps, id)}</small></summary>${body}</details>`
    : html`<${Card} cls="wide" title=${`Steps, ${count(g.steps, id)}`} icon="list-checks">${body}</${Card}>`;
}
const Stuck = ({ text }) => text && html`<p class="quiet wide stuck"><b>Stuck?</b> ${text}</p>`;
const Live = ({ at, waiting = 'Waiting for the first data...' }) => html`<div class=${'live wide' + (at ? ' ok' : '')} role="status"><i></i><span>${at ? (at === true ? 'Data has arrived' : `Data received at ${clock(at)}`) : waiting}</span></div>`;

const Laptop = ({ children }) => html`<${Card} cls="wide" c="gold" title="Do this one on your laptop" icon="laptop"><p>${children}</p><button class="btn soft" onClick=${() => copy(location.origin + location.pathname)}>Copy the link to HQ</button></${Card}>`;

// ---- calendar, canvas, sleeper ----
const FEEDS = { calendar: ['calendar_url', 'calendar', 'Secret address in iCal format'], canvas: ['canvas_url', 'canvas', 'Calendar feed address'], sleeper: ['sleeper_username', 'fantasy', 'Sleeper username'], letterboxd: ['letterboxd_username', 'letterboxd', 'Letterboxd username'] };
const refresh = async () => {
  const { error } = await sb.functions.invoke('refresh');
  if (error) throw new Error('Saved, but the first update did not run. It will try again on its own.');
  await sync();
};
function FeedSetup({ id }) {
  const [key, name, label] = FEEDS[id], saved = conn(key), f = feed(name);
  const [v, setV] = useState(saved), [show, setShow] = useState(!key.endsWith('_url')), [busy, err, run] = useTask();
  const save = e => { e.preventDefault(); run(async () => {
    const r = cleanConnection(key, v); if (r.error) throw new Error(r.error);
    try { await setConn(key, r.value); await saveTimeZone(); } catch { throw new Error('Could not save. Check your connection and try again.'); }
    setV(r.value); await refresh(); toast('Saved');
  }); };
  const computer = id === 'calendar' && !saved && onPhone();
  return html`${computer && html`<${Laptop}>Google only shows the secret address in a computer browser. Open HQ there and come back to this screen.</${Laptop}>`}
    ${(saved || (demo && f)) && html`<${Live} at=${f?.data && !f.error ? f.fetched_at : null} waiting=${f?.error || 'Waiting for the first data...'}/>`}
    <${Steps} id=${id}/>
    <${Card} cls="wide" title="Paste it here" icon="link"><form class="form" onSubmit=${save}><${Field} label=${label}><span class="secret"><input type=${show ? 'text' : 'password'} autocomplete="off" autocapitalize="off" spellcheck="false" required value=${v} onInput=${e => setV(e.target.value)}/>${key.endsWith('_url') && html`<button type="button" class="chip" aria-pressed=${show} onClick=${() => setShow(!show)}>${show ? 'Hide' : 'Show'}</button>`}</span></${Field}>
      <${Err} text=${err}/><button class="btn" disabled=${demo || busy || !v.trim()}>${busy ? 'Connecting' : 'Save and connect'}</button>
      ${saved && html`<button type="button" class="btn soft" disabled=${demo || busy} onClick=${() => run(async () => { await refresh(); toast('Checked'); })}>Check now</button>
      <button type="button" class="btn bad" disabled=${demo || busy} onClick=${() => { if (confirm('Disconnect? You would paste it again to reconnect.')) run(async () => { await setConn(key, ''); setV(''); toast('Disconnected'); }); }}>Disconnect</button>`}</form></${Card}>
    <${Stuck} text=${GUIDES[id].stuck}/>`;
}

// ---- Google Drive and Gmail: a small script in his own Google account ----
const BLANK = 'PASTE_YOUR_HQ_ADDRESS_HERE';
function GoogleSetup({ id }) {
  const f = feed('google'), [script, setScript] = useState(''), [busy, err, run] = useTask();
  // Loaded ahead of the tap, because iPhones refuse to copy after a wait.
  const load = async () => { const r = await fetch('./google-script.txt'), t = r.ok ? await r.text() : ''; if (!t.includes(BLANK)) throw new Error('The script could not be loaded. Try again.'); setScript(t); };
  useEffect(() => { run(load, true); if (demo) return; const i = setInterval(() => !document.hidden && sync(), 15000); return () => clearInterval(i); }, []);
  return html`${onPhone() && html`<${Laptop}>Google's script page needs a computer. Open HQ there and come back to this screen.</${Laptop}>`}
    <${Live} at=${f?.data && !f.error ? f.fetched_at : null} waiting=${f?.error || 'Waiting for the first data...'}/>
    <${Card} cls="wide" title="Your script" icon="cloud-check" c="cyan"><p class="quiet">${address ? 'Your private address is already filled in.' : 'Make your address first and it is filled in for you.'}</p><${Address}/>
      <button class="btn wide" disabled=${busy} onClick=${() => script ? copy(script.replace(BLANK, () => address || BLANK)) : run(load)}>${script || busy ? 'Copy the script' : 'Load the script'}</button><${Err} text=${err}/></${Card}>
    <${Steps} id=${id}/><${Stuck} text=${GUIDES[id]?.stuck}/>`;
}

// ---- Claude limits and project time, sent by a small script on the laptop ----
function LaptopSetup({ id }) {
  const f = feed('claude'); useEffect(() => { if (demo) return; const i = setInterval(() => !document.hidden && sync(), 15000); return () => clearInterval(i); }, []);
  return html`<${Live} at=${f?.data && !f.error ? f.fetched_at : null} waiting=${f?.error || 'Waiting for the first data...'}/><${Steps} id=${id}/><${Stuck} text=${GUIDES[id].stuck}/>`;
}

// ---- iPhone shortcuts: health, photos, notes ----
const FILTER = {
  health: q => q.or('data->>source.eq.health,kind.eq.steps'),
  photos: q => q.eq('kind', 'photo').eq('data->>auto', 'true'),
  notes: q => q.eq('kind', 'note'),
};
function PhoneSetup({ id }) {
  const [at, setAt] = useState(null), [busy, err, run] = useTask(), here = connections().find(c => c.id === id).ok, [res, setRes] = useState('');
  const check = async () => {
    if (demo) return; await sync();
    const { data, error } = await FILTER[id](sb.from('docs').select('server_at').eq('deleted', false)).order('server_at', { ascending: false }).limit(1);
    if (error) throw new Error('Could not check. Look at your connection.'); if (data[0]) setAt(data[0].server_at); return data[0]?.server_at;
  };
  const ask = () => run(async () => { setRes('checking'); try { setRes(await check() || 'none'); } catch (e) { setRes(''); throw e; } });
  useEffect(() => { const f = () => !document.hidden && check().catch(() => {}); f(); const i = setInterval(f, 10000); return () => clearInterval(i); }, [id]);
  const g = GUIDES[id];
  return html`${!onPhone() && html`<p class="quiet wide">This one is built on the iPhone. Open HQ there and follow along.</p>`}
    <${Live} at=${at || here}/>
    ${id === 'health' && html`<${LastSent}/>`}
    <${Steps} id=${id}/>
    <${Card} cls="wide" title="Test it" icon="arrows-clockwise"><div class="form">${onPhone() && [g?.shortcut, g?.shortcut2].filter(Boolean).map(n => html`<a class="btn" key=${n} href=${`shortcuts://run-shortcut?name=${encodeURIComponent(n)}`} onClick=${buzz}>Run ${n} now</a>`)}
      <button class="btn soft" disabled=${demo || busy} onClick=${ask}>${busy ? 'Checking' : 'Check for data'}</button>
      ${res && html`<p role="status">${res === 'checking' ? 'Checking' : res === 'none' ? 'Nothing yet. Run the shortcut, then check again.' : `Received. Last data at ${clock(res)}.`}</p>`}<${Err} text=${err}/></div></${Card}>
    <${Stuck} text=${g?.stuck}/>`;
}
/** What each health shortcut last sent and what HQ answered. The server keeps one row per shortcut. */
function LastSent() {
  const sent = ['shortcut_1', 'shortcut_2'].map((k, i) => [i + 1, feed(k)]).filter(([, f]) => f?.data);
  return html`<${Card} cls="wide" title="Last message from your shortcuts" icon="list-checks">${!sent.length && html`<p class="quiet">Nothing kept yet. Run a shortcut, then tap Check for data.</p>`}${sent.map(([n, f]) => html`<div class="sent" key=${n}><b>Shortcut ${n}, ${clock(f.fetched_at)}</b><p>${f.data.reply}</p>
    <details><summary>Show what it sent</summary><pre>${f.data.text}</pre></details></div>`)}</${Card}>`;
}

// ---- banks, brokerages, prediction markets ----
/** What really arrived for one provider. An error or an empty answer is never called a success. */
function outcome(r) {
  const links = r?.links || [], accounts = links.reduce((n, l) => n + (l.accounts?.length || 0), 0);
  return { accounts, error: [r?.error, ...links.map(l => l.error && `${l.name}: ${l.error}`)].filter(Boolean).join(' ') };
}
const counted = n => `${n} ${n === 1 ? 'account' : 'accounts'}`;
function KeyForm({ p, onSaved }) {
  const [f, set] = useState({}), [busy, err, run] = useTask();
  const save = e => { e.preventDefault(); run(async () => { let r; r = await (await import('../banks.js')).saveKeys(p.id, f); set({}); await onSaved(r); }); };
  return html`<form class="form" onSubmit=${save}><ol class="steps">${p.steps.map(s => html`<li>${s}</li>`)}</ol>${p.warn && html`<p class="quiet">${p.warn}</p>`}
    ${p.fields.map(([k, l]) => html`<${Field} key=${k} label=${l}><input type=${/Id$/.test(k) ? 'text' : 'password'} autocomplete=${/Id$/.test(k) ? 'off' : 'new-password'} autocapitalize="off" spellcheck="false" required value=${f[k] || ''} onInput=${e => set({ ...f, [k]: e.target.value })}/></${Field}>`)}
    <${Err} text=${err}/><button class="btn" disabled=${demo || busy}>${busy ? 'Checking the keys' : `Save ${p.name} keys`}</button></form>`;
}
function Provider({ p, s, reload, editing }) {
  const [url, setUrl] = useState(''), [sent, setSent] = useState(false), [keys, setKeys] = useState(false), [busy, err, run] = useTask(), links = s?.links || [], waiting = sent || s?.waiting;
  const bank = () => import('../banks.js');
  const open = linkId => run(async () => { setUrl(await (await bank()).connect(p.id, linkId)); setSent(true); });
  const pull = async () => {
    const before = outcome(s).accounts, r = await (await bank()).finish(p.id); setUrl(''); const now = outcome((await reload())?.[p.id]);
    if (now.error) return; // shown in its own box
    if (r?.done?.[p.id] && r.done[p.id] !== 'ok') throw new Error(r.done[p.id]);
    if (!now.accounts) throw new Error('No accounts came back yet. Finish the sign-in page to the end, then press "Check for accounts".');
    setSent(false); toast(now.accounts > before ? `${counted(now.accounts)} linked` : `No new accounts. ${counted(now.accounts)} linked.`);
  };
  const finish = () => run(pull);
  // Coming back from the sign-in page picks the result up without another tap.
  useEffect(() => { if (!waiting) return; const f = () => !document.hidden && finish(); document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, [waiting]);
  // A key alone shows nothing in the app, so say what is left to do. Brokerages already joined on SnapTrade's site are picked up here.
  const saved = r => run(async () => {
    let now = outcome((await reload())?.[p.id]);
    if (p.id === 'snaptrade' && !now.error) { await (await bank()).finish(p.id); now = outcome((await reload())?.[p.id]); }
    setKeys(false); if (now.error) throw new Error(`The key was saved, but: ${now.error}`);
    if (now.accounts) return toast(`${counted(now.accounts)} linked`);
    if (!p.button) throw new Error('The key was saved, but no account came back. Press "Check for accounts".');
    toast(`${r?.message || 'Keys saved'}. Now press "${p.button}".`);
  });
  const full = p.id === 'plaid' && s && s.used >= s.max;
  return html`<${Card} cls="wide" title=${p.title} icon=${p.icon} c="green">
    ${s?.error && html`<p class="trouble" role="alert"><${Icon} n="warning" fill size=${18}/>${s.error}</p>`}
    ${p.id === 'plaid' && s?.hasKeys && html`<p class="quiet">${s.used} of ${s.max} free bank links used. Removing one does not give it back.</p><${Meter} value=${s.used} max=${s.max} label="Bank links used"/>`}
    ${links.map(l => html`<div class="linked" key=${l.id}><div class="row"><div><b>${l.name}</b><small>${l.updatedAt ? `Updated ${ago(l.updatedAt)}` : 'Not updated yet'}</small></div>${l.error && p.button && html`<button class="chip c-gold" disabled=${busy} onClick=${() => open(l.id)}>Repair</button>`}${editing && html`<button class="chip" disabled=${busy} onClick=${() => { if (confirm(`Disconnect ${l.name}? History stays.${p.id === 'plaid' ? ' The free link is not given back.' : ''}`)) run(async () => { const r = await (await bank()).disconnect(l.id); toast(r?.message || 'Disconnected'); await reload(); }); }}>Disconnect</button>`}</div>
      ${l.error ? html`<p class="trouble" role="alert"><${Icon} n="warning" fill size=${18}/>${l.error}</p>` : !l.accounts?.length && html`<p class="trouble">Linked, but no accounts have come back.</p>`}${l.note && html`<p class="quiet">${l.note}</p>`}
      ${(l.accounts || []).map(a => html`<div class="row acct" key=${a.id}><div><small>${a.name}${a.mask ? ` ••${a.mask}` : ''}</small></div><span class="end">${money(a.amount)}</span></div>`)}</div>`)}
    ${s?.hasKeys && html`<div class="form">${p.button && (url ? html`<a class="btn" href=${url} onClick=${buzz}>Open the secure sign-in page</a>` : html`<button class="btn" disabled=${busy || full} onClick=${() => open()}>${busy ? 'One moment' : full ? 'All free links used' : p.button}</button>`)}
      ${p.hint && html`<p class="quiet">${p.hint}</p>`}<button class="btn soft" disabled=${busy} onClick=${finish}>${busy ? 'Checking' : 'Check for accounts'}</button></div>`}
    <${Err} text=${err}/>
    ${!s?.hasKeys || keys ? html`<${KeyForm} p=${p} onSaved=${saved}/>` : html`<button class="btn soft" onClick=${() => setKeys(true)}>${p.button ? 'Change keys' : 'Enter a new key'}</button>`}
  </${Card}>`;
}
const SHOWS = { banks: ['plaid'], investing: ['snaptrade', 'kalshi'], polymarket: ['polymarket'] };
function Banks({ id }) {
  const [s, set] = useState(null), [busy, err, run] = useTask(), editing = useEditing(), shown = PROVIDERS.filter(p => SHOWS[id].includes(p.id));
  const load = async () => { const { bankStatus } = await import('../banks.js'), now = await bankStatus(); set(now); return now; };
  useEffect(() => { run(load, true); }, []);
  const total = shown.reduce((n, p) => n + outcome(s?.[p.id]).accounts, 0), linked = shown.some(p => s?.[p.id]?.links?.length);
  const update = () => run(async () => {
    await (await import('../banks.js')).syncNow(); const now = await load(), all = shown.map(p => outcome(now[p.id]));
    if (all.some(o => o.error)) throw new Error('Some accounts did not update. The reason is shown above.'); if (!all.some(o => o.accounts)) throw new Error('No accounts came back.'); toast('Updated');
  });
  return html`<p class="quiet wide">${busy && !s ? 'Checking your links' : `${counted(total)} linked. All of this is free: if a page asks for a card, close it.`}</p>
    ${onPhone() && !linked && id !== 'polymarket' && html`<${Laptop}>Sign-in pages are less reliable from the iPhone home screen.</${Laptop}>`}
    ${shown.map(p => html`<${Provider} key=${p.id} p=${p} s=${s?.[p.id]} reload=${load} editing=${editing}/>`)}
    ${linked && html`<button class="btn soft wide" disabled=${busy} onClick=${update}>Update balances now</button>`}
    ${err && html`<div class="wide"><${Err} text=${err}/><button class="chip" onClick=${() => run(load)}>Try again</button></div>`}
    <nav class="chips wide" aria-label="Other money links">${[['banks', 'Banks'], ['investing', 'Investing and Kalshi'], ['polymarket', 'Polymarket']].filter(([k]) => k !== id).map(([k, t]) => html`<a class="chip" key=${k} href=${'#/settings/' + k} onClick=${buzz}>${t}</a>`)}</nav>
    ${id === 'banks' && html`<${Stuck} text=${GUIDES.banks.stuck}/>`}`;
}

// ---- goals and profile ----
const PROFILE = [['name', 'Name'], ['waterGoal', 'Water goal (oz)'], ['calorieGoal', 'Calorie goal'], ['stepGoal', 'Step goal'], ['weightGoal', 'Weight goal (lb)'], ['heightIn', 'Height (inches)']];
function Goals() {
  const [f, set] = useState(() => { const s = settings(); return Object.fromEntries(PROFILE.map(([k]) => [k, s[k] ?? ''])); });
  const save = e => { e.preventDefault(); buzz(); saveSettings(Object.fromEntries(PROFILE.map(([k]) => [k, k === 'name' ? f[k].trim() : f[k] === '' ? null : +f[k]]).filter(([, v]) => v != null))); toast('Saved'); };
  return html`<${Card} cls="wide" title="Goals and profile" icon="target" c="orange"><form class="form" onSubmit=${save}>${PROFILE.map(([k, l]) => html`<${Field} key=${k} label=${l}><input type=${k === 'name' ? 'text' : 'number'} inputmode=${k === 'name' ? 'text' : 'decimal'} min="1" step="any" value=${f[k]} onInput=${e => set({ ...f, [k]: e.target.value })}/></${Field}>`)}<button class="btn">Save</button></form></${Card}>`;
}

// ---- what nothing can send ----
const BY_HAND = [['school/grades', 'graduation-cap', 'Grades and GPA', 'Canvas sends due dates only'], ['today', 'drop', 'Water and habits', 'One tap each day'], ['money', 'wallet', 'Cash and accounts that cannot link', 'Balances you type'], ['fun', 'guitar', 'Books and pages read', 'Films can come from Letterboxd'], ['report', 'note-pencil', 'Morning and night', 'How you feel and how the day went']];
const ByHand = () => html`<${Card} cls="wide" title="Nothing sends these, so enter them here" icon="note-pencil">${BY_HAND.map(([to, icon, title, why]) => html`<a class="row set" key=${title} href=${'#/' + to} onClick=${buzz}><span class="dot"><${Icon} n=${icon} fill/></span><div><b>${title}</b><small>${why}</small></div><${Icon} n="caret-right" size=${13}/></a>`)}</${Card}>`;

// ---- your data ----
const AREAS = [['Habits', ['habit', 'check'], 'gold'], ['Water', ['water', 'waterbtn'], 'cyan'], ['Body', ['weight', 'sleep', 'workout', 'nutrition', 'steps'], 'lime'], ['Journal', ['checkin', 'moment'], 'violet'], ['Money', ['account', 'balance', 'txn', 'job'], 'green'], ['People', ['person', 'contact', 'stranger', 'relation', 'photo'], 'pink'], ['Plans and school', ['todo', 'goal', 'course', 'laundry'], 'blue'], ['Fun', ['fun', 'movie', 'book', 'readlog'], 'orange']];
function ChangePassword({ email }) {
  const [f, set] = useState({ now: '', next: '' }), [open, setOpen] = useState(false), [busy, err, run] = useTask();
  const save = e => { e.preventDefault(); run(async () => {
    const { data, error } = await sb.auth.signInWithPassword({ email, password: f.now }); if (error || data.user.id !== currentUser().id) throw new Error(error && error.message !== 'Invalid login credentials' ? error.message : 'The current password did not match.');
    const r = await sb.auth.updateUser({ password: f.next }); if (r.error) throw r.error; set({ now: '', next: '' }); setOpen(false); toast('Password changed');
  }); };
  if (!open) return html`<button class="btn soft" onClick=${() => { buzz(); setOpen(true); }}><${Icon} n="password" size=${18}/>Change password</button>`;
  return html`<form class="form" onSubmit=${save}><input type="email" autocomplete="username" value=${email} readonly hidden/><${Field} label="Current password"><${Password} autocomplete="current-password" required value=${f.now} onInput=${e => set({ ...f, now: e.target.value })}/></${Field}>
    <${Field} label="New password" hint="At least 10 characters"><${Password} autocomplete="new-password" minlength="10" required value=${f.next} onInput=${e => set({ ...f, next: e.target.value })}/></${Field}><${Err} text=${err}/><button class="btn" disabled=${demo || busy || !email}>${busy ? 'One moment' : 'Save new password'}</button></form>`;
}
function Data() {
  const [busy, err, run] = useTask(), [email, setEmail] = useState('');
  useEffect(() => { run(loadAddress, true); sb?.auth.getSession().then(({ data }) => setEmail(data.session?.user.email || '')).catch(() => {}); }, []);
  const parts = AREAS.map(([label, kinds, c]) => ({ label, color: `var(--${c})`, value: kinds.reduce((n, k) => n + list(k).length, 0) })), total = parts.reduce((n, p) => n + p.value, 0);
  const out = () => {
    const warn = status.pending ? `${status.pending} changes are not saved online yet. They stay on this device and are sent the next time you sign in here. ` : '';
    if (confirm(warn + 'Sign out? You will need your email and password to get back in.')) run(async () => { await disablePush().catch(() => {}); const { error } = await sb.auth.signOut({ scope: 'local' }); if (error) throw error; localStorage.removeItem(addressKey()); disableLock(); location.reload(); });
  };
  const saved = demo ? 'This is sample data, so nothing is sent.' : status.error ? `Not saved online yet: ${status.error}` : !status.online ? 'You are offline. Changes wait on this device.' : status.pending ? `${status.pending} changes waiting to be sent.` : `Everything you log is saved online and backed up every night.${status.lastSync ? ` Last saved ${ago(status.lastSync)}.` : ''}`;
  return html`<${Card} cls="wide" title="Saved" icon="cloud-check"><p>${saved}</p></${Card}>
    <${Card} cls="wide" title="What you have logged" icon="chart-donut"><div class="logged"><${Donut} parts=${parts} center=${num(total)} sub="entries" label="Entries by area"/><div>${parts.map(p => html`<div class="mini" key=${p.label}><span><i style=${`background:${p.color}`}></i>${p.label}</span><b>${num(p.value)}</b></div>`)}</div></div></${Card}>
    <${Card} cls="wide" title="Private address for shortcuts" icon="link"><${Address} manage/></${Card}>
    <div class="form wide"><button class="btn soft" onClick=${() => { buzz(); exportAll(); }}><${Icon} n="download-simple" size=${18}/>Download a copy</button>
      <button class="btn soft" disabled=${demo || busy} onClick=${() => run(sync)}><${Icon} n="arrows-clockwise" size=${18}/>Save now</button>
      <p class="quiet">Signed in as ${demo ? 'preview' : email}</p><${ChangePassword} email=${email}/><button class="btn bad" disabled=${demo || busy} onClick=${out}><${Icon} n="sign-out" size=${18}/>Sign out</button><${Err} text=${err}/></div>`;
}

const SCREENS = { calendar: ['Google Calendar', FeedSetup], canvas: ['Canvas', FeedSetup], sleeper: ['Sleeper', FeedSetup], letterboxd: ['Letterboxd', FeedSetup], health: ['Apple Health', PhoneSetup], photos: ['Photos', PhoneSetup], notes: ['Apple Notes', PhoneSetup], byhand: ['Add by hand', ByHand], google: ['Google Drive and Gmail', GoogleSetup], spotify: ['Spotify', SpotifySetup], laptop: ['Claude', LaptopSetup], banks: ['Banks', Banks], investing: ['Investing', Banks], polymarket: ['Polymarket', Banks], goals: ['Goals and profile', Goals], data: ['Your data', Data] };
export default function Settings({ arg }) {
  useStore();
  const s = SCREENS[arg];
  useEffect(() => { if (!s && arg) go('settings'); }, [arg]);
  if (!s) return html`<${Main}/>`;
  const [title, Screen] = s;
  return html`<${Page} key=${arg} title=${title} sub=${GUIDES[arg]?.gives} back="settings" editable=${arg === 'spotify' || arg in SHOWS}><${Screen} key=${arg} id=${arg}/></${Page}>`;
}
