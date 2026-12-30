// Web push for reminders. In demo mode (sb is null) everything reports 'demo' and does nothing.
import { sb, demo, conn, setConn } from './store.js';

export const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
/** iPhones and iPads only allow notifications when HQ was opened from its home screen icon. */
export const needsInstall = () => (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) && !isInstalled();
const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const subscription = async () => (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()) || null;

/** 'demo' | 'unsupported' | 'denied' | 'on' | 'off' */
export async function pushState() {
  if (demo) return 'demo';
  if (!supported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return Notification.permission === 'granted' && await subscription() ? 'on' : 'off';
}
async function call(action) {
  const { data, error } = await sb.functions.invoke('push', { body: { action } });
  if (error) throw new Error('The reminder server did not answer. Try again in a minute.');
  return data;
}
const bytes = b64 => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
/** The server needs the time zone to send reminders at the right hour. */
export async function saveTimeZone() {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (tz && conn('tz') !== tz) await setConn('tz', tz);
}
/** Call straight from a tap: iOS only shows the permission prompt then. */
export async function enablePush() {
  if (demo || !supported()) throw new Error('Reminders are not available here.');
  if (await Notification.requestPermission() !== 'granted') throw new Error('Notifications were not allowed.');
  const { key } = await call('key');
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
  const { error } = await sb.from('push_subs').upsert({ endpoint: sub.endpoint, sub: sub.toJSON() }, { onConflict: 'endpoint' });
  if (error) { await sub.unsubscribe(); throw new Error('This device could not be saved. Try again.'); }
  await saveTimeZone();
}
export async function sendTest() { if (!demo) await call('test'); }
export async function disablePush() {
  if (demo || !supported()) return;
  const sub = await subscription(); if (!sub) return;
  const { error } = await sb.from('push_subs').delete().eq('endpoint', sub.endpoint);
  if (error) throw new Error('Could not turn reminders off. Check your connection.');
  await sub.unsubscribe();
}
