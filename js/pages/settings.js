import { html, useState, useEffect, Icon, Card, Field, Page, toast, ago, num } from '../ui.js';
import { useStore, sb, demo, status, sync, feed, conn, setConn, settings, saveSettings, exportAll, list, currentUser } from '../store.js';
import { SUPABASE_URL } from '../config.js';
import { cleanConnection } from '../people-logic.js';
import { isInstalled, pushState, enablePush, disablePush, sendTest, saveTimeZone } from '../push.js';

const KINDS = ['settings', 'habit', 'check', 'waterbtn', 'water', 'weight', 'sleep', 'workout', 'nutrition', 'steps', 'checkin', 'moment', 'todo', 'laundry', 'fun', 'movie', 'book', 'readlog', 'person', 'contact', 'stranger', 'goal', 'account', 'balance', 'txn', 'job', 'course', 'photo'];
const PROFILE = [['name', 'Name'], ['waterGoal', 'Water goal (oz)'], ['calorieGoal', 'Calorie goal'], ['weightGoal', 'Weight goal (lb)'], ['heightIn', 'Height (inches)']];
const CONNECTIONS = [
  { key: 'calendar_url', feed: 'calendar', title: 'Google Calendar', icon: 'calendar-blank', label: 'Secret address in iCal format', steps: ['Open calendar.google.com on a computer, then Settings.', 'Pick your calendar under "Settings for my calendars".', 'Open "Integrate calendar" and copy "Secret address in iCal format".'] },
  { key: 'canvas_url', feed: 'canvas', title: 'Canvas', icon: 'graduation-cap', label: 'Calendar feed address', steps: ['Sign in to Canvas and open Calendar.', 'Click "Calendar Feed" near the bottom right.', 'Copy the whole address.'] },
  { key: 'sleeper_username', feed: 'fantasy', title: 'Sleeper', icon: 'football', label: 'Username', steps: ['Open the Sleeper app.', 'Tap your profile picture.', 'Copy the username shown with your name.'] },
];
const copy = async text => { try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { toast('Could not copy. Select the text instead.'); } };

/** Runs an async action with a busy flag and keeps its error text. */
function useTask() {
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  return [busy, err, async fn => { setBusy(true); setErr(''); try { await fn(); } catch (e) { setErr(e.message || 'That did not work. Try again.'); } finally { setBusy(false); } }];
}

function Profile() {
  const [f, set] = useState(() => { const s = settings(); return Object.fromEntries(PROFILE.map(([k]) => [k, s[k] ?? ''])); });
  const save = e => { e.preventDefault(); saveSettings(Object.fromEntries(PROFILE.map(([k]) => [k, k === 'name' ? f[k].trim() : f[k] === '' ? null : +f[k]]).filter(([, v]) => v != null))); toast('Profile saved'); };
  return html`<${Card} title="Profile" icon="user"><form class="form" onSubmit=${save}>${PROFILE.map(([k, l]) => html`<${Field} key=${k} label=${l}><input type=${k === 'name' ? 'text' : 'number'} inputmode=${k === 'name' ? 'text' : 'decimal'} min="1" step="any" value=${f[k]} onInput=${e => set({ ...f, [k]: e.target.value })}/></${Field}>`)}<button class="btn">Save profile</button></form></${Card}>`;
}

function Reminders() {
  const [state, setState] = useState(null), [busy, err, run] = useTask();
  const refresh = () => pushState().then(setState, () => setState('unsupported'));
  useEffect(() => { refresh(); }, []);
  const needsInstall = /iPhone|iPad/.test(navigator.userAgent) && !isInstalled();
  const text = { demo: 'Reminders are off in the preview.', on: 'On for this device.', off: 'Off for this device.', denied: 'Blocked. Allow notifications for this app in your device settings.', unsupported: 'This browser cannot show reminders.' }[state] || 'Checking';
  return html`<${Card} title="Reminders" icon="bell"><p style="margin-bottom:12px">${text}</p>
    ${needsInstall && html`<p class="quiet" style="margin-bottom:12px">On iPhone, add this app to your home screen first: tap Share, then "Add to Home Screen". Open it from there and turn reminders on.</p>`}
    <div class="chips">${state === 'on' ? html`<button class="chip" disabled=${busy} onClick=${() => run(async () => { await sendTest(); toast('Test sent'); })}>Send a test</button><button class="chip" disabled=${busy} onClick=${() => run(async () => { await disablePush(); await refresh(); })}>Turn off</button>`
      : html`<button class="btn" disabled=${busy || state !== 'off' || needsInstall} onClick=${() => run(async () => { try { await enablePush(); saveSettings({ reminders: true }); } finally { await refresh(); } })}>${busy ? 'One moment' : 'Turn on reminders'}</button>`}</div>
    ${err && html`<p class="down" role="alert" style="margin-top:10px">${err}</p>`}</${Card}>`;
}

function Connection({ c }) {
  const [v, setV] = useState(() => conn(c.key)), [show, setShow] = useState(false), [busy, err, run] = useTask();
  const saved = conn(c.key), f = feed(c.feed);
  const state = !saved && !(demo && f) ? 'Not connected' : f?.error ? f.error : f?.data ? `Connected, updated ${ago(f.fetched_at)}` : 'Saved. Waiting for the first update.';
  const refresh = async () => {
    const { error } = await sb.functions.invoke('refresh');
    if (error) throw new Error('Saved, but the first update did not run. It will try again on its own.');
    await sync();
  };
  const save = e => { e.preventDefault(); run(async () => {
    const r = cleanConnection(c.key, v); if (r.error) throw new Error(r.error);
    try { await setConn(c.key, r.value); await saveTimeZone(); } catch { throw new Error('Could not save. Check your connection and try again.'); }
    setV(r.value); await refresh(); toast(`${c.title} saved`);
  }); };
  return html`<${Card} title=${c.title} icon=${c.icon}><p class=${f?.error && saved ? 'down' : 'quiet'} style="margin-bottom:12px">${state}</p>
    <form class="form" onSubmit=${save}><${Field} label=${c.label}><span class="secret"><input type=${show ? 'text' : 'password'} autocomplete="off" autocapitalize="off" spellcheck="false" required value=${v} onInput=${e => setV(e.target.value)}/><button type="button" class="chip" aria-pressed=${show} onClick=${() => setShow(!show)}>${show ? 'Hide' : 'Show'}</button></span></${Field}>
      <ol class="steps">${c.steps.map(s => html`<li>${s}</li>`)}</ol>${err && html`<p class="down" role="alert">${err}</p>`}
      <button class="btn" disabled=${demo || busy || !v.trim()}>${busy ? 'Connecting' : 'Save and connect'}</button>
      ${saved && html`<button type="button" class="btn bad" disabled=${demo || busy} onClick=${() => run(async () => { await setConn(c.key, ''); setV(''); toast(`${c.title} disconnected`); })}>Disconnect</button>`}</form></${Card}>`;
}

const hex = bytes => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
function Health() {
  const [token, setToken] = useState(''), [busy, err, run] = useTask();
  const url = `${SUPABASE_URL}/functions/v1/ingest`;
  const make = () => { if (!confirm('Make a new token? Any earlier token stops working.')) return; run(async () => {
    const t = hex(crypto.getRandomValues(new Uint8Array(32)));
    const token_hash = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
    const { error } = await sb.from('ingest_tokens').upsert({ token_hash });
    if (error) throw new Error('Could not save the new token. The old one still works.');
    setToken(t);
    // In case the table keeps one row per token, drop every other one.
    const gone = await sb.from('ingest_tokens').delete().neq('token_hash', token_hash);
    if (gone.error) throw new Error('New token saved, but the old one may still work. Make a new one again.');
  }); };
  const Line = ({ label, value }) => html`<div class="field"><span>${label}</span><code class="token">${value}</code><button class="chip" onClick=${() => copy(value)}>Copy ${label.toLowerCase()}</button></div>`;
  return html`<${Card} title="Apple Health" icon="heartbeat"><div class="form"><p class="quiet">Your iPhone sends sleep, weight and exercise here with a private token.</p>
    ${token && html`<p class="down">Keep this private. Anyone who has it can add health data to your app. It is shown only once.</p><${Line} label="Address" value=${url}/><${Line} label="Token" value=${token}/><p class="quiet">Send the token in a request header named x-hq-token.</p>`}
    ${err && html`<p class="down" role="alert">${err}</p>`}<button class="btn soft" disabled=${demo || busy} onClick=${make}>${token ? 'Make a new one' : 'Make a token'}</button></div></${Card}>`;
}

function Data() {
  const count = KINDS.reduce((n, k) => n + list(k).length, 0), [busy, err, run] = useTask();
  const out = () => {
    const warn = status.pending ? `${status.pending} changes have not been sent yet. They stay on this device and send the next time you sign in here. ` : '';
    if (confirm(warn + 'Sign out?')) run(async () => { await disablePush().catch(() => {}); const { error } = await sb.auth.signOut({ scope: 'local' }); if (error) throw error; location.reload(); });
  };
  return html`<${Card} title="Your data" icon="cloud-check"><div class="big">${num(count)}<small> records</small></div>
    <p class="quiet" style="margin:8px 0 12px">${demo ? 'Preview data, nothing is sent.' : status.error ? `Not synced: ${status.error}` : !status.online ? 'Offline. Changes are saved on this device.' : status.pending ? `${status.pending} waiting to send` : status.lastSync ? `Synced ${ago(status.lastSync)}` : 'Not synced yet'}</p>
    <div class="chips"><button class="chip" disabled=${demo || busy} onClick=${() => run(sync)}><${Icon} n="arrows-clockwise" size=${18}/>Sync now</button><button class="chip" onClick=${exportAll}><${Icon} n="download-simple" size=${18}/>Back up</button></div></${Card}>
    <${Card}><p class="quiet" style="margin-bottom:12px">${currentUser()?.email || 'Preview'}</p><button class="btn soft wide" disabled=${demo || busy} onClick=${out}><${Icon} n="sign-out" size=${18}/>Sign out</button>${err && html`<p class="down" role="alert" style="margin-top:10px">${err}</p>`}</${Card}>`;
}

export default function Settings() {
  useStore();
  return html`<${Page} title="Settings" back="more"><${Profile}/><${Reminders}/>${CONNECTIONS.map(c => html`<${Connection} key=${c.key} c=${c}/>`)}<${Health}/><${Data}/></${Page}>`;
}
