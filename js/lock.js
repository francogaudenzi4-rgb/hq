// Optional Face ID lock. A privacy screen over the app: it hides, it does not encrypt.
import { html, useState, useEffect, useRef, Icon, Password } from './ui.js';
import { sb, demo } from './store.js';

const KEY = 'hq-lock', LIMIT = 5 * 60000;
export const toB64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const fromB64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
/** Lock again after 5 minutes or more away. */
export const expired = (hiddenAt, now) => hiddenAt != null && now - hiddenAt >= LIMIT;

export const lockEnabled = () => !!globalThis.localStorage?.getItem(KEY);
export const disableLock = () => localStorage.removeItem(KEY);
export const lockAvailable = async () => { try { return !!await window.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; } };
const random = n => crypto.getRandomValues(new Uint8Array(n));

/** Why turning the lock on failed, in plain words. */
export const lockProblem = e => e?.name === 'NotAllowedError' ? 'Face ID was not finished, so the lock is still off.' : 'Face ID could not be set up here. The lock is still off.';
/** Call straight from a tap: iPhones only show Face ID then. */
export async function enableLock(name = 'HQ') {
  let c; try { c = await navigator.credentials.create({ publicKey: { challenge: random(32), rp: { name: 'HQ' }, user: { id: random(16), name, displayName: name }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' }, timeout: 60000 } }); } catch (e) { throw new Error(lockProblem(e)); }
  localStorage.setItem(KEY, toB64(c.rawId));
}
async function faceId() {
  await navigator.credentials.get({ publicKey: { challenge: random(32), allowCredentials: [{ type: 'public-key', id: fromB64(localStorage.getItem(KEY)), transports: ['internal'] }], userVerification: 'required', timeout: 60000 } });
}

function LockScreen({ onOpen }) {
  const ref = useRef(), [pw, setPw] = useState(''), [email, setEmail] = useState(''), [known, setKnown] = useState(false), [usePw, setUsePw] = useState(false), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { const d = ref.current; d.showModal(); sb.auth.getSession().then(({ data }) => { const e = data.session?.user.email; if (e) { setEmail(e); setKnown(true); } }).catch(() => {}); return () => d.open && d.close(); }, []);
  const unlock = async () => { setErr(''); try { await faceId(); onOpen(); } catch { setErr('Face ID did not pass. Try again or use your password.'); } };
  const submit = async e => { e.preventDefault(); setBusy(true); setErr('');
    const { data, error } = await sb.auth.signInWithPassword({ email, password: pw }).catch(x => ({ error: x })); setBusy(false); setPw('');
    if (error || data.user.id !== localStorage.getItem('hq-user')) return setErr(navigator.onLine ? 'That password did not match.' : 'The password needs a connection. Use Face ID.'); onOpen(); };
  // Escape must not lift the cover, so it is reopened if the browser closes it anyway.
  return html`<dialog ref=${ref} class="lock" aria-label="Locked" onCancel=${e => e.preventDefault()} onClose=${() => ref.current?.isConnected && ref.current.showModal()}>
    <div><${Icon} n="lock-key" fill size=${52}/><h1>HQ is locked</h1>
    <button class="btn wide" onClick=${unlock}>Unlock with Face ID</button>
    ${usePw ? html`<form class="form" onSubmit=${submit}>${!known && html`<input type="email" aria-label="Email" autocomplete="email" placeholder="Email" required value=${email} onInput=${e => setEmail(e.target.value)}/>`}<${Password} aria-label="Password" placeholder="Password" autocomplete="current-password" required value=${pw} onInput=${e => setPw(e.target.value)}/><button class="btn soft" disabled=${busy}>${busy ? 'One moment' : 'Unlock'}</button></form>`
      : html`<button class="btn soft wide" onClick=${() => setUsePw(true)}>Use my password</button>`}
    ${err && html`<p class="down" role="alert">${err}</p>`}</div></dialog>`;
}

export function LockGate({ children }) {
  const on = () => !demo && lockEnabled() && !!localStorage.getItem('hq-user');
  const [locked, set] = useState(on);
  useEffect(() => {
    let hiddenAt = null;
    const f = () => { if (document.hidden) hiddenAt = Date.now(); else { if (expired(hiddenAt, Date.now()) && on()) set(true); hiddenAt = null; } };
    document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f);
  }, []);
  return html`${children}${locked && html`<${LockScreen} onOpen=${() => set(false)}/>`}`;
}
