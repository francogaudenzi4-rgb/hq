import { html, useState, useEffect, Icon, Card, Field, Page, Rings, Donut, Meter, toast, ago, num, money, go, buzz, burst, useEditing } from '../ui.js';
import { useStore, sb, demo, status, sync, feed, conn, setConn, get, list, settings, saveSettings, exportAll, currentUser } from '../store.js';
import { SUPABASE_URL } from '../config.js';
import { cleanConnection } from '../people-logic.js';
import { isInstalled, pushState, enablePush, disablePush, sendTest, saveTimeZone } from '../push.js';
import { GUIDES, PROVIDERS } from '../guides.js';
import { lockAvailable, lockEnabled, enableLock, disableLock } from '../lock.js';

const onPhone = () => /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const copy = async text => { buzz(); try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { toast('Could not copy. Select the text instead.'); } };
const clock = iso => { const d = new Date(iso), t = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? t : `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${t}`; };

/** Runs an async action with a busy flag and keeps its error text. */
function useTask() {
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  return [busy, err, async fn => { buzz(); setBusy(true); setErr(''); try { await fn(); } catch (e) { setErr(e.message || 'That did not work. Try again.'); } finally { setBusy(false); } }];
}
const Err = ({ text }) => text ? html`<p class="down" role="alert">${text}</p>` : null;

// ---- what is connected, judged from the data that has actually arrived ----
const HEALTH = ['sleep', 'weight', 'workout', 'nutrition'];
const hasHealth = () => list('steps').length > 0 || HEALTH.some(k => list(k).some(d => d.source === 'health'));
const feedOk = (key, name) => !!(feed(name)?.data && !feed(name).error && (demo || conn(key)));
/** The setup checklist. Also used for the number on More. */
export function connections() {
  return [
    ['calendar', 'calendar-blank', 'Google Calendar', 'red', feedOk('calendar_url', 'calendar')],
    ['canvas', 'graduation-cap', 'Canvas', 'orange', feedOk('canvas_url', 'canvas')],
    ['sleeper', 'football', 'Sleeper', 'blue', feedOk('sleeper_username', 'fantasy')],
    ['health', 'heartbeat', 'Apple Health', 'pink', hasHealth()],
    ['card', 'credit-card', 'Apple Pay spending', 'green', list('txn').some(t => t.source === 'wallet')],
    ['photos', 'images', 'Photos', 'violet', list('photo').some(p => p.auto)],
    ['banks', 'bank', 'Banks and investing', 'lime', list('account').some(a => a.linkId)],
    ['reminders', 'bell', 'Reminders', 'gold', globalThis.Notification?.permission === 'granted'],
    ['lock', 'lock-key', 'Face ID lock', 'cyan', lockEnabled()],
  ].map(([id, icon, title, c, ok]) => ({ id, icon, title, c, ok, gives: GUIDES[id]?.gives || 'Keeps your app private' }));
}

const Row = ({ icon, c, title, sub, end, to }) => html`<a class=${'row set c-' + c} href=${'#/settings/' + to} onClick=${buzz}><span class="dot"><${Icon} n=${icon} fill/></span><div><b>${title}</b>${sub && html`<small>${sub}</small>`}</div>${end && html`<span class=${'state' + (end === 'Connected' || end === 'On' ? ' ok' : '')}>${end}</span>`}<${Icon} n="caret-right" size=${13}/></a>`;

function Main() {
  const all = connections(), done = all.filter(c => c.ok).length, s = settings();
  const state = c => c.ok ? (c.id === 'lock' || c.id === 'reminders' ? 'On' : 'Connected') : c.id === 'calendar' && onPhone() ? 'Needs a computer' : 'Set up';
  const rows = ids => all.filter(c => ids.includes(c.id)).map(c => html`<${Row} key=${c.id} to=${c.id} icon=${c.icon} c=${c.c} title=${c.title} sub=${c.gives} end=${state(c)}/>`);
  return html`<${Page} title="Settings" back="more">
    <${Card} cls="wide" c="gold"><div class="setup"><${Rings} size=${92} rings=${[{ value: done, max: all.length, color: 'var(--gold)', label: 'Connected' }]}><b>${done}</b></${Rings}><div><div class="big">${done} of ${all.length}<small> connected</small></div><p class="quiet">${done === all.length ? 'Everything is set up.' : `Next: ${all.find(c => !c.ok).title}.`}</p></div></div></${Card}>
    <${Card} cls="wide" title="Your day">${rows(['calendar', 'canvas', 'sleeper'])}</${Card}>
    <${Card} cls="wide" title="Money">${rows(['banks', 'card'])}</${Card}>
    <${Card} cls="wide" title="iPhone">${rows(['health', 'photos', 'reminders', 'lock'])}</${Card}>
    <${Card} cls="wide" title="App"><${Row} to="goals" icon="target" c="orange" title="Goals and profile" sub=${`${s.waterGoal} oz water, ${num(s.calorieGoal)} calories`}/><${Row} to="data" icon="cloud-check" c="blue" title="Your data" sub="Saved, backed up, yours to download"/></${Card}>
  </${Page}>`;
}

// ---- step by step guide ----
let secret = ''; // the private address, kept only while the app is open; all three shortcuts share it
const hex = bytes => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
function Address() {
  const [url, setUrl] = useState(secret), [had, setHad] = useState(false), [busy, err, run] = useTask();
  useEffect(() => { if (!demo && !secret) sb.from('ingest_tokens').select('token_hash').limit(1).then(({ data }) => setHad(!!data?.length)); }, []);
  const make = () => { if ((had || url) && !confirm('Make a new address? The old one stops working, so every HQ shortcut needs the new one pasted in.')) return; run(async () => {
    const t = hex(crypto.getRandomValues(new Uint8Array(32)));
    const token_hash = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
    const { error } = await sb.from('ingest_tokens').upsert({ token_hash });
    if (error) throw new Error('Could not save the new address. The old one still works.');
    secret = `${SUPABASE_URL}/functions/v1/ingest?t=${t}`; setUrl(secret);
    await saveTimeZone().catch(() => {});
    // In case the table keeps one row per token, drop every other one.
    const gone = await sb.from('ingest_tokens').delete().neq('token_hash', token_hash);
    if (gone.error) throw new Error('New address saved, but the old one may still work. Make a new one again.');
  }); };
  return html`<div class="address">${url ? html`<code class="token">${url}</code><button class="btn" onClick=${() => copy(url)}>Copy address</button><p class="quiet">Keep it private. It is shown only until you close the app.</p>`
    : had ? html`<p class="quiet">You already have an address. It cannot be shown again: copy it from the URL box of a shortcut you built.</p>` : ''}
    <${Err} text=${err}/><button class="btn soft" disabled=${demo || busy} onClick=${make}>${url || had ? 'Make a new address' : 'Make my address'}</button></div>`;
}
function Steps({ id }) {
  const g = GUIDES[id], done = settings().guide || {};
  const tick = (k, el) => { buzz(); if (!done[k]) burst(el); saveSettings({ guide: { ...done, [k]: !done[k] } }); };
  const n = g.steps.filter((_, i) => done[`${id}:${i}`]).length;
  return html`<${Card} cls="wide" title=${`Steps, ${n} of ${g.steps.length} done`} icon="list-checks"><${Meter} value=${n} max=${g.steps.length} label="Steps done"/>
    <ol class="guide">${g.steps.map((s, i) => { const k = `${id}:${i}`; return html`<li key=${k} class=${done[k] ? 'done' : ''}>
      <button class="num" aria-pressed=${!!done[k]} aria-label=${`Step ${i + 1} done`} onClick=${e => tick(k, e.currentTarget)}>${done[k] ? html`<${Icon} n="check"/>` : i + 1}</button>
      <div><h3>${s.t}</h3>${s.d.map(l => html`<p>${l}</p>`)}${s.address && html`<${Address}/>`}${s.copy && html`<div class="chips">${s.copy.map(c => html`<button class="chip mono" aria-label=${`Copy ${c}`} onClick=${() => copy(c)}>${c}</button>`)}</div>`}</div></li>`; })}</ol></${Card}>`;
}
const Stuck = ({ text }) => html`<p class="quiet wide stuck"><b>Stuck?</b> ${text}</p>`;
const Live = ({ at, waiting = 'Waiting for the first data...' }) => html`<div class=${'live wide' + (at ? ' ok' : '')} role="status"><i></i><span>${at ? (at === true ? 'Data has arrived' : `Data received at ${clock(at)}`) : waiting}</span></div>`;

// ---- calendar, canvas, sleeper ----
const FEEDS = { calendar: ['calendar_url', 'calendar', 'Secret address in iCal format'], canvas: ['canvas_url', 'canvas', 'Calendar feed address'], sleeper: ['sleeper_username', 'fantasy', 'Sleeper username'] };
const refresh = async () => {
  const { error } = await sb.functions.invoke('refresh');
  if (error) throw new Error('Saved, but the first update did not run. It will try again on its own.');
  await sync();
};
function FeedSetup({ id }) {
  const [key, name, label] = FEEDS[id], saved = conn(key), f = feed(name);
  const [v, setV] = useState(saved), [show, setShow] = useState(id === 'sleeper'), [busy, err, run] = useTask();
  const save = e => { e.preventDefault(); run(async () => {
    const r = cleanConnection(key, v); if (r.error) throw new Error(r.error);
    try { await setConn(key, r.value); await saveTimeZone(); } catch { throw new Error('Could not save. Check your connection and try again.'); }
    setV(r.value); await refresh(); toast('Saved');
  }); };
  const computer = id === 'calendar' && !saved && onPhone();
  return html`${computer && html`<${Card} cls="wide" c="gold" title="Do this one on your laptop" icon="laptop"><p>Google only shows the secret address in a computer browser. Open HQ on the laptop, sign in with the same email, and come back to this screen.</p><button class="btn soft" onClick=${() => copy(location.origin + location.pathname)}>Copy the HQ address</button></${Card}>`}
    ${(saved || (demo && f)) && html`<${Live} at=${f?.data && !f.error ? f.fetched_at : null} waiting=${f?.error || 'Waiting for the first data...'}/>`}
    <${Steps} id=${id}/>
    <${Card} cls="wide" title="Paste it here" icon="link"><form class="form" onSubmit=${save}><${Field} label=${label}><span class="secret"><input type=${show ? 'text' : 'password'} autocomplete="off" autocapitalize="off" spellcheck="false" required value=${v} onInput=${e => setV(e.target.value)}/>${id !== 'sleeper' && html`<button type="button" class="chip" aria-pressed=${show} onClick=${() => setShow(!show)}>${show ? 'Hide' : 'Show'}</button>`}</span></${Field}>
      <${Err} text=${err}/><button class="btn" disabled=${demo || busy || !v.trim()}>${busy ? 'Connecting' : 'Save and connect'}</button>
      ${saved && html`<button type="button" class="btn soft" disabled=${demo || busy} onClick=${() => run(async () => { await refresh(); toast('Checked'); })}>Check now</button>
      <button type="button" class="btn bad" disabled=${demo || busy} onClick=${() => { if (confirm('Disconnect? You would paste it again to reconnect.')) run(async () => { await setConn(key, ''); setV(''); toast('Disconnected'); }); }}>Disconnect</button>`}</form></${Card}>
    <${Stuck} text=${GUIDES[id].stuck}/>`;
}

// ---- iPhone shortcuts: health, card, photos ----
const FILTER = {
  health: q => q.or('data->>source.eq.health,kind.eq.steps'),
  card: q => q.eq('kind', 'txn').eq('data->>source', 'wallet'),
  photos: q => q.eq('kind', 'photo').eq('data->>auto', 'true'),
};
function PhoneSetup({ id }) {
  const [at, setAt] = useState(null), [busy, err, run] = useTask(), here = connections().find(c => c.id === id).ok;
  const check = async () => {
    if (demo) return; await sync();
    const { data, error } = await FILTER[id](sb.from('docs').select('server_at').eq('deleted', false)).order('server_at', { ascending: false }).limit(1);
    if (error) throw new Error('Could not check. Look at your connection.'); if (data[0]) setAt(data[0].server_at);
  };
  useEffect(() => { const f = () => !document.hidden && check().catch(() => {}); f(); const i = setInterval(f, 10000); return () => clearInterval(i); }, [id]);
  const g = GUIDES[id];
  return html`${!onPhone() && html`<p class="quiet wide">This one is built on the iPhone. Open HQ there and follow along.</p>`}
    <${Live} at=${at || here}/>
    <${Steps} id=${id}/>
    <${Card} cls="wide" title="Test it" icon="arrows-clockwise"><div class="form">${onPhone() && html`<a class="btn" href=${`shortcuts://run-shortcut?name=${encodeURIComponent(g.shortcut)}`} onClick=${buzz}>Run ${g.shortcut} now</a>`}
      <button class="btn soft" disabled=${demo || busy} onClick=${() => run(check)}>${busy ? 'Checking' : 'Check for data'}</button><${Err} text=${err}/></div></${Card}>
    <${Stuck} text=${g.stuck}/>`;
}

// ---- banks ----
function KeyForm({ p, onSaved }) {
  const [f, set] = useState({}), [busy, err, run] = useTask();
  const save = e => { e.preventDefault(); run(async () => {
    try { const { saveKeys } = await import('../banks.js'); const r = await saveKeys(p.id, f); toast(r?.message || 'Keys saved'); await onSaved(); } finally { set({}); }
  }); };
  return html`<form class="form" onSubmit=${save}><ol class="steps">${p.steps.map(s => html`<li>${s}</li>`)}</ol>
    ${p.fields.map(([k, l]) => html`<${Field} key=${k} label=${l}><input type="password" autocomplete="off" autocapitalize="off" spellcheck="false" required value=${f[k] || ''} onInput=${e => set({ ...f, [k]: e.target.value })}/></${Field}>`)}
    <${Err} text=${err}/><button class="btn" disabled=${demo || busy}>${busy ? 'Checking the keys' : `Save ${p.name} keys`}</button></form>`;
}
function Provider({ p, s, reload, editing }) {
  const [url, setUrl] = useState(''), [keys, setKeys] = useState(false), [busy, err, run] = useTask(), links = s?.links || [], waiting = !!url || s?.waiting;
  const bank = () => import('../banks.js');
  const open = linkId => run(async () => setUrl(await (await bank()).connect(p.id, linkId)));
  const finish = () => run(async () => { const r = await (await bank()).finish(p.id); if (r?.message) toast(r.message); setUrl(''); await reload(); });
  // Coming back from the sign-in page picks the result up without another tap.
  useEffect(() => { if (!waiting) return; const f = () => !document.hidden && finish(); document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, [waiting]);
  const full = p.id === 'plaid' && s && s.used >= s.max;
  return html`<${Card} cls="wide" title=${p.title} icon=${p.icon} c="green">
    ${p.id === 'plaid' && s?.hasKeys && html`<p class="quiet">${s.used} of ${s.max} free bank links used. Removing one does not give it back.</p><${Meter} value=${s.used} max=${s.max} label="Bank links used"/>`}
    ${links.map(l => html`<div class="linked" key=${l.id}><div class="row"><div><b>${l.name}</b><small>${l.updatedAt ? `Updated ${ago(l.updatedAt)}` : 'Not updated yet'}</small></div>${l.error && p.id !== 'kalshi' && html`<button class="chip c-gold" disabled=${busy} onClick=${() => open(l.id)}>Repair</button>`}${editing && html`<button class="chip" disabled=${busy} onClick=${() => { if (confirm(`Disconnect ${l.name}? History stays.${p.id === 'plaid' ? ' The free link is not given back.' : ''}`)) run(async () => { const r = await (await bank()).disconnect(l.id); toast(r?.message || 'Disconnected'); await reload(); }); }}>Disconnect</button>`}</div>
      ${l.error && html`<p class="down">${l.error}</p>`}${l.note && html`<p class="quiet">${l.note}</p>`}
      ${(l.accounts || []).map(a => html`<div class="row acct" key=${a.id}><div><small>${a.name}${a.mask ? ` ••${a.mask}` : ''}</small></div><span class="end">${money(a.amount)}</span></div>`)}</div>`)}
    ${s?.hasKeys && p.button && html`<div class="form">${url ? html`<a class="btn" href=${url} onClick=${buzz}>Open the secure sign-in page</a>` : html`<button class="btn" disabled=${busy || full} onClick=${() => open()}>${busy ? 'One moment' : full ? 'All free links used' : p.button}</button>`}
      ${waiting && html`<button class="btn soft" disabled=${busy} onClick=${finish}>I finished signing in</button>`}</div>`}
    <${Err} text=${err}/>
    ${!s?.hasKeys || keys ? html`<${KeyForm} p=${p} onSaved=${async () => { setKeys(false); await reload(); }}/>` : html`<button class="btn soft" onClick=${() => setKeys(true)}>${links.length && p.id === 'kalshi' ? 'Enter a new key' : 'Change keys'}</button>`}
  </${Card}>`;
}
function Banks() {
  const [s, set] = useState(null), [busy, err, run] = useTask(), editing = useEditing();
  const load = async () => { const { bankStatus } = await import('../banks.js'); set(await bankStatus()); };
  useEffect(() => { run(load); }, []);
  const linked = PROVIDERS.reduce((n, p) => n + (s?.[p.id]?.links.length || 0), 0);
  return html`<p class="quiet wide">${busy && !s ? 'Checking your links' : `${linked} linked. Do each part you have an account for.`}</p>
    ${onPhone() && !linked && html`<${Card} cls="wide" c="gold" title="Easier on your laptop" icon="laptop"><p>Bank sign-in pages are less reliable from the iPhone home screen. Open HQ on the laptop for this one.</p></${Card}>`}
    <p class="quiet wide">Everything here is free. If a page asks for a card or an upgrade, stop and close it.</p>
    ${err && html`<div class="wide"><${Err} text=${err}/><button class="chip" onClick=${() => run(load)}>Try again</button></div>`}
    ${PROVIDERS.map(p => html`<${Provider} key=${p.id} p=${p} s=${s?.[p.id]} reload=${load} editing=${editing}/>`)}
    ${linked > 0 && html`<button class="btn soft wide" disabled=${busy} onClick=${() => run(async () => { const { syncNow } = await import('../banks.js'); await syncNow(); await load(); toast('Updated'); })}>Update balances now</button>`}
    <${Stuck} text=${GUIDES.banks.stuck}/>`;
}

// ---- reminders ----
function Reminders() {
  const [state, setState] = useState(null), [busy, err, run] = useTask();
  const refreshState = () => pushState().then(setState, () => setState('unsupported'));
  useEffect(() => { refreshState(); }, []);
  const needsInstall = /iPhone|iPad/.test(navigator.userAgent) && !isInstalled();
  const text = { demo: 'Reminders are off in the preview.', on: 'On for this device.', off: 'Off for this device.', denied: 'Blocked. Allow notifications for this app in your device settings.', unsupported: 'This browser cannot show reminders.' }[state] || 'Checking';
  return html`<${Card} cls="wide" title="This device" icon="bell" c="gold"><div class="form"><p>${text}</p>
    ${needsInstall && html`<p class="quiet">Add HQ to your home screen first, then open it from the icon.</p>`}
    ${state === 'on' ? html`<button class="btn" disabled=${busy} onClick=${() => run(async () => { await sendTest(); toast('Test sent'); })}>Send a test</button><button class="btn soft" disabled=${busy} onClick=${() => run(async () => { await disablePush(); await refreshState(); })}>Turn off</button>`
      : html`<button class="btn" disabled=${busy || state !== 'off' || needsInstall} onClick=${() => run(async () => { try { await enablePush(); saveSettings({ reminders: true }); } finally { await refreshState(); } })}>${busy ? 'One moment' : 'Turn on reminders'}</button>`}
    <${Err} text=${err}/></div></${Card}>
    <${Steps} id="reminders"/><${Stuck} text=${GUIDES.reminders.stuck}/>`;
}

// ---- Face ID lock ----
function Lock() {
  const [can, setCan] = useState(null), [on, setOn] = useState(lockEnabled()), [busy, err, run] = useTask();
  useEffect(() => { lockAvailable().then(setCan); }, []);
  if (can === null) return null;
  if (!can && !on) return html`<p class="quiet wide">This browser cannot use Face ID, so the lock is not offered here. Try it on your iPhone.</p>`;
  return html`<${Card} cls="wide" title=${on ? 'Lock is on' : 'Lock is off'} icon="lock-key" c="cyan"><div class="form">
    <p>Asks for Face ID when you open HQ, and after 5 minutes away. You stay signed in.</p>
    <p class="quiet">It is a privacy screen: it hides the app from someone holding your phone, and does not encrypt what is stored.</p>
    ${on ? html`<button class="btn soft" onClick=${() => { disableLock(); setOn(false); toast('Lock turned off'); }}>Turn off</button>`
      : html`<button class="btn" disabled=${demo || busy} onClick=${() => run(async () => { try { await enableLock(currentUser()?.email); } catch { throw new Error('Face ID was not set up. Try again.'); } setOn(true); toast('Lock is on'); })}>Turn on Face ID lock</button>`}
    <${Err} text=${err}/></div></${Card}>`;
}

// ---- goals and profile ----
const PROFILE = [['name', 'Name'], ['waterGoal', 'Water goal (oz)'], ['calorieGoal', 'Calorie goal'], ['weightGoal', 'Weight goal (lb)'], ['heightIn', 'Height (inches)']];
function Goals() {
  const [f, set] = useState(() => { const s = settings(); return Object.fromEntries(PROFILE.map(([k]) => [k, s[k] ?? ''])); });
  const save = e => { e.preventDefault(); buzz(); saveSettings(Object.fromEntries(PROFILE.map(([k]) => [k, k === 'name' ? f[k].trim() : f[k] === '' ? null : +f[k]]).filter(([, v]) => v != null))); toast('Saved'); };
  return html`<${Card} cls="wide" title="Goals and profile" icon="target" c="orange"><form class="form" onSubmit=${save}>${PROFILE.map(([k, l]) => html`<${Field} key=${k} label=${l}><input type=${k === 'name' ? 'text' : 'number'} inputmode=${k === 'name' ? 'text' : 'decimal'} min="1" step="any" value=${f[k]} onInput=${e => set({ ...f, [k]: e.target.value })}/></${Field}>`)}<button class="btn">Save</button></form></${Card}>`;
}

// ---- your data ----
const AREAS = [['Habits', ['habit', 'check'], 'gold'], ['Water', ['water', 'waterbtn'], 'cyan'], ['Body', ['weight', 'sleep', 'workout', 'nutrition', 'steps'], 'lime'], ['Journal', ['checkin', 'moment'], 'violet'], ['Money', ['account', 'balance', 'txn', 'job'], 'green'], ['People', ['person', 'contact', 'stranger', 'relation', 'photo'], 'pink'], ['Plans and school', ['todo', 'goal', 'course', 'laundry'], 'blue'], ['Fun', ['fun', 'movie', 'book', 'readlog'], 'orange']];
function Data() {
  const [busy, err, run] = useTask();
  const parts = AREAS.map(([label, kinds, c]) => ({ label, color: `var(--${c})`, value: kinds.reduce((n, k) => n + list(k).length, 0) })), total = parts.reduce((n, p) => n + p.value, 0);
  const out = () => {
    const warn = status.pending ? `${status.pending} changes are not saved online yet. They stay on this device and are sent the next time you sign in here. ` : '';
    if (confirm(warn + 'Sign out? You will need your email and password to get back in.')) run(async () => { await disablePush().catch(() => {}); const { error } = await sb.auth.signOut({ scope: 'local' }); if (error) throw error; disableLock(); location.reload(); });
  };
  const saved = demo ? 'This is sample data, so nothing is sent.' : status.error ? `Not saved online yet: ${status.error}` : !status.online ? 'You are offline. Changes wait on this device.' : status.pending ? `${status.pending} changes waiting to be sent.` : `Everything you log is saved online and backed up every night.${status.lastSync ? ` Last saved ${ago(status.lastSync)}.` : ''}`;
  return html`<${Card} cls="wide" title="Saved" icon="cloud-check"><p>${saved}</p></${Card}>
    <${Card} cls="wide" title="What you have logged" icon="chart-donut"><div class="logged"><${Donut} parts=${parts} center=${num(total)} sub="entries" label="Entries by area"/><div>${parts.map(p => html`<div class="mini" key=${p.label}><span><i style=${`background:${p.color}`}></i>${p.label}</span><b>${num(p.value)}</b></div>`)}</div></div></${Card}>
    <div class="form wide"><button class="btn soft" onClick=${() => { buzz(); exportAll(); }}><${Icon} n="download-simple" size=${18}/>Download a copy</button>
      <button class="btn soft" disabled=${demo || busy} onClick=${() => run(sync)}><${Icon} n="arrows-clockwise" size=${18}/>Save now</button>
      <p class="quiet">Signed in as ${currentUser()?.email || 'preview'}</p><button class="btn bad" disabled=${demo || busy} onClick=${out}><${Icon} n="sign-out" size=${18}/>Sign out</button><${Err} text=${err}/></div>`;
}

const SCREENS = { calendar: ['Google Calendar', FeedSetup], canvas: ['Canvas', FeedSetup], sleeper: ['Sleeper', FeedSetup], health: ['Apple Health', PhoneSetup], card: ['Apple Pay spending', PhoneSetup], photos: ['Photos', PhoneSetup], banks: ['Banks and investing', Banks], reminders: ['Reminders', Reminders], lock: ['Face ID lock', Lock], goals: ['Goals and profile', Goals], data: ['Your data', Data] };
export default function Settings({ arg }) {
  useStore();
  const s = SCREENS[arg];
  useEffect(() => { if (!s && arg) go('settings'); }, [arg]);
  if (!s) return html`<${Main}/>`;
  const [title, Screen] = s;
  return html`<${Page} key=${arg} title=${title} sub=${GUIDES[arg]?.gives} back="settings" editable=${arg === 'banks'}><${Screen} key=${arg} id=${arg}/></${Page}>`;
}
