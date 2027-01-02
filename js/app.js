import { html, render, useState, useEffect, Icon, Toaster, Page, Empty, Password, buzz } from './ui.js';
import { loadNfl } from './nfl.js'; import { LockGate } from './lock.js';
import { sb, demo, start, startDemo, useStore, status, sync, list } from './store.js';
import { LogHost, openLog } from './log.js'; import Today from './pages/today.js'; import { APP_NAME } from './config.js';
const PAGES = ['report', 'health', 'money', 'more', 'calendar', 'school', 'chargers', 'people', 'todo', 'fun', 'journal', 'stats', 'habits', 'settings', 'files', 'music', 'ai', 'me', 'laundry', 'wishlist', 'morals', 'screen'];
const loaded = { today: Today };
const NAV = [['today', 'house', 'Today'], ['health', 'heartbeat', 'Health'], null, ['money', 'wallet', 'Money'], ['more', 'squares-four', 'More']];
const SIDE = [['todo', 'check-circle', 'To-do'], ['calendar', 'calendar-blank', 'Calendar'], ['school', 'graduation-cap', 'School'], ['journal', 'notebook', 'Day ratings'], ['me', 'user', 'About you'], ['people', 'users', 'People'], ['stats', 'chart-line', 'Stats'], ['habits', 'list-checks', 'Habits'], ['fun', 'guitar', 'Fun'], ['screen','device-mobile','Screen Time'], ['laundry', 'washing-machine', 'Laundry'], ['wishlist', 'gift', 'Wish list'], ['morals', 'heart', 'Morals'], ['chargers', 'football', 'Chargers'], ['music', 'music-notes', 'Music'], ['files', 'note-pencil', 'Files & notes'], ['ai', 'sparkle', 'Claude'], ['settings', 'gear', 'Settings']];
const route = () => { const [p, ...a] = location.hash.replace(/^#\/?/, '').split('/'); return { page: PAGES.includes(p) ? p : 'today', arg: a.join('/') }; };
function App() {
  useStore(); const [r, setR] = useState(route()), [, tick] = useState(0), [bad, setBad] = useState(null);
  useEffect(() => { const f = () => { setR(route()); scrollTo(0, 0); }; addEventListener('hashchange', f); const i = setInterval(() => { tick(n => n + 1); loadNfl(); }, 60000); loadNfl(); return () => { removeEventListener('hashchange', f); clearInterval(i); }; }, []);
  useEffect(() => { setBad(null); if (!loaded[r.page]) import(`./pages/${r.page}.js`).then(m => { loaded[r.page] = m.default; tick(n => n + 1); }).catch(e => { console.error(e); setBad(r.page); }); }, [r.page]);
  const P = loaded[r.page], here = r.page === 'people' && list('person').some(p => p.special && p.id === r.arg) ? `people/${r.arg}` : r.page, tab = NAV.some(n => n?.[0] === r.page) ? r.page : 'more';
  return html`<nav class="nav" aria-label="Main">${NAV.map(n => n ? html`<a class=${n[0] === 'more' ? 'tab-more' : ''} onClick=${buzz} href=${`#/${n[0]}`} aria-current=${tab === n[0] ? 'page' : null}><${Icon} n=${n[1]} fill=${tab === n[0]} size=${25}/>${n[2]}</a>` : html`<button aria-label="Log something" onClick=${() => { buzz(); openLog(); }}><${Icon} n="plus" size=${26}/></button>`)}${[...list('person').filter(p => p.special).map(p => ['people/' + p.id, 'heart', p.name]), ...SIDE].map(n => html`<a class="side" onClick=${buzz} href=${`#/${n[0]}`} aria-current=${here === n[0] ? 'page' : null}><${Icon} n=${n[1]} fill=${here === n[0]} size=${25}/>${n[2]}</a>`)}</nav>
    <main>${status.blocked ? html`<${Page} title="Could not load your data"><${Empty} icon="cloud-slash" text=${status.blocked} action="Try again" onAction=${() => sync()}/></${Page}>` : !status.ready ? html`<div class="page" aria-busy="true"><p class="quiet">Loading your day</p></div>` : bad ? html`<${Page} title="This page did not load"><${Empty} icon="cloud-slash" text="Check your connection, then try again." action="Try again" onAction=${() => location.reload()}/></${Page}>` : P ? html`<${P} key=${r.page} arg=${r.arg}/>` : ''}</main><${LogHost}/><${Toaster}/>`;
}
// Read before the sign-in library clears it: a password email leads back here with the result after the #.
const fromMail = new URLSearchParams(location.hash.slice(1)), oldLink = fromMail.has('error_code') || fromMail.has('error_description');
function NewPassword({ onDone }) {
  const [pw, setPw] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const save = async e => { e.preventDefault(); setBusy(true); setErr(''); const { error } = await sb.auth.updateUser({ password: pw }).catch(x => ({ error: x })); setBusy(false); if (error) return setErr(error.message); onDone(); };
  return html`<form class="login" onSubmit=${save}><img src="icons/icon-192.png" width="84" height="84" alt=""/><h1>Set a new password</h1>
    <label class="field"><span>New password</span><${Password} autocomplete="new-password" minlength="10" required value=${pw} onInput=${e => setPw(e.target.value)}/><small>At least 10 characters. Save it in your password manager.</small></label>
    ${err && html`<p class="down" role="alert">${err}</p>`}<button class="btn" disabled=${busy}>${busy ? 'One moment' : 'Save and open HQ'}</button></form>`;
}
function Forgot({ email, onBack }) {
  const [to, setTo] = useState(email), [sent, setSent] = useState(false), [err, setErr] = useState(oldLink ? 'That link is too old or was already used. Send a new one.' : ''), [busy, setBusy] = useState(false);
  const send = async e => { e.preventDefault(); setBusy(true); setErr(''); const { error } = await sb.auth.resetPasswordForEmail(to.trim(), { redirectTo: location.origin + location.pathname }).catch(x => ({ error: x })); setBusy(false); if (error) return setErr(error.message); setSent(true); };
  return html`<form class="login" onSubmit=${send}><img src="icons/icon-192.png" width="84" height="84" alt=""/><h1>Reset your password</h1>
    ${sent ? html`<p role="status">Check your email and open the link. No email after a few minutes? Look in spam.</p>` : html`<label class="field"><span>Email</span><input type="email" autocomplete="email" required value=${to} onInput=${e => setTo(e.target.value)}/></label>${err && html`<p class="down" role="alert">${err}</p>`}<button class="btn" disabled=${busy}>${busy ? 'One moment' : 'Email me a link'}</button>`}
    <button type="button" class="link" style="margin:0" onClick=${onBack}>Back to sign in</button></form>`;
}
function Login({ onIn }) {
  const [f, set] = useState({ email: '', password: '' }), [mode, setMode] = useState(oldLink ? 'forgot' : 'in'), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const submit = async e => { e.preventDefault(); setBusy(true); setErr('');
    if (mode === 'up') { const { error } = await sb.auth.signUp(f); if (error) { setErr(/private|database/i.test(error.message) ? 'This app already has its owner. Sign in instead.' : error.message); return setBusy(false); } }
    const { data, error } = await sb.auth.signInWithPassword(f); setBusy(false); if (error) return setErr(error.message === 'Invalid login credentials' ? 'That email and password do not match.' : error.message); onIn(data.user); };
  if (mode === 'forgot') return html`<${Forgot} email=${f.email} onBack=${() => setMode('in')}/>`;
  return html`<form class="login" onSubmit=${submit}><img src="icons/icon-192.png" width="84" height="84" alt=""/><h1>${mode === 'up' ? 'Create your account' : 'Welcome back'}</h1>
    <label class="field"><span>Email</span><input type="email" autocomplete="email" required value=${f.email} onInput=${e => set({ ...f, email: e.target.value })}/></label><label class="field"><span>Password</span><${Password} autocomplete=${mode === 'up' ? 'new-password' : 'current-password'} minlength=${mode === 'up' ? 10 : 1} required value=${f.password} onInput=${e => set({ ...f, password: e.target.value })}/>${mode === 'up' && html`<small>At least 10 characters. Save it in your password manager.</small>`}</label>
    ${err && html`<p class="down" role="alert">${err}</p>`}<button class="btn" disabled=${busy}>${busy ? 'One moment' : mode === 'up' ? 'Create account' : 'Sign in'}</button>${mode === 'in' && html`<button type="button" class="link" style="margin:0" onClick=${() => { setMode('forgot'); setErr(''); }}>Forgot password?</button>`}<button type="button" class="link" style="margin:0" onClick=${() => { setMode(mode === 'up' ? 'in' : 'up'); setErr(''); }}>${mode === 'up' ? 'I already have an account' : 'First time here'}</button></form>`;
}
function Root() {
  const [u, setU] = useState(undefined), [reset, setReset] = useState(!demo && fromMail.get('type') === 'recovery');
  useEffect(() => { if (demo) { import('./demo.js').then(m => { startDemo(m.rows(), m.feeds()); setU({ id: 'demo' }); }); return; }
    // Open from this device's copy at once, even offline. Only a real sign-out or a missing login shows the login page.
    const saved = localStorage.getItem('hq-user'), out = () => { localStorage.removeItem('hq-user'); setU(null); };
    if (saved) { setU({ id: saved }); start({ id: saved }); }
    sb.auth.onAuthStateChange((ev, ses) => { if (ev === 'PASSWORD_RECOVERY') setReset(true); if (ev === 'SIGNED_OUT') { if (localStorage.getItem('hq-user')) { out(); location.reload(); } } else if (ev === 'SIGNED_IN' && ses) setTimeout(() => { setU(ses.user); start(ses.user); }, 0); });
    sb.auth.getSession().then(({ data, error }) => { if (!data.session) setReset(false); if (data.session) { setU(data.session.user); start(data.session.user); } else if (!saved || (!error && navigator.onLine)) out(); }).catch(() => { if (!saved) out(); }); }, []);
  if (u === undefined) return null; if (u && reset) return html`<${NewPassword} onDone=${() => setReset(false)}/>`; return u ? html`<${LockGate}><${App}/></${LockGate}>` : html`<${Login} onIn=${x => { setU(x); start(x); }}/>`;
}
document.title = APP_NAME; render(html`<${Root}/>`, document.getElementById('app'));
// A new version downloads in full in the background, then takes over the next time the app is opened or hidden.
if ('serviceWorker' in navigator && !demo) {
  let had = !!navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) location.reload(); had = true; });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    const swap = () => { if (reg.waiting && !document.querySelector('dialog[open]')) reg.waiting.postMessage('use-new-version'); };
    swap(); document.addEventListener('visibilitychange', () => { if (document.hidden) swap(); else reg.update().catch(() => {}); });
  }).catch(e => console.error(e));
}
