// Offline-first store. Every change is saved on this device first, then sent to the server.
import { useState, useEffect } from '../vendor/preact.js';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { dayKey, countsFrom, tenScale } from './logic.js';

export const demo = new URLSearchParams(location.search).has('demo');
export const sb = demo ? null : window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let docs = new Map(), byKind = new Map(), feeds = new Map(), conns = new Map();
let user = null, db = null, cursor = null, syncing = null, again = false, loaded = false, timers = false;
// blocked: nothing has ever loaded on this device, so editing would risk overwriting real data with blanks.
export const status = { ready: false, blocked: null, online: navigator.onLine, pending: 0, lastSync: null, error: null, storage: null };

const listeners = new Set();
let queued = false;
export function notify() { if (queued) return; queued = true; queueMicrotask(() => { queued = false; globalThis.dispatchEvent?.(new Event('hq-change')); listeners.forEach(f => f()); }); }
export function useStore() { const [, set] = useState(0); useEffect(() => { const f = () => set(n => n + 1); listeners.add(f); return () => listeners.delete(f); }, []); }

// ---- device storage ----
const openDb = name => new Promise((ok, bad) => {
  const r = indexedDB.open(name, 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('docs', { keyPath: 'id' }); r.result.createObjectStore('meta'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error);
});
const run = (store, mode, fn) => new Promise((ok, bad) => { let t; try { t = db.transaction(store, mode); } catch (e) { return bad(e); } const r = fn(t.objectStore(store)); t.oncomplete = () => ok(r?.result); t.onerror = () => bad(t.error); t.onabort = () => bad(t.error || new Error('Storage stopped')); });
// iPhones can drop the storage connection while the app sleeps, so reopen it once before giving up.
async function tx(store, mode, fn) { if (!db) throw new Error('no storage'); try { return await run(store, mode, fn); } catch { db = await openDb('hq-' + user.id); return run(store, mode, fn); } }
const storageFailed = e => { status.storage = 'This device is not keeping a copy, so stay online until your changes have synced.'; console.error('storage', e); notify(); };
const putRows = rows => tx('docs', 'readwrite', s => { rows.forEach(r => s.put(r)); });
const saveLocal = rows => !db || !rows.length ? Promise.resolve() : putRows(rows).then(() => { status.storage = null; }).catch(storageFailed);
const setMeta = (k, v) => db ? tx('meta', 'readwrite', s => s.put(v, k)).catch(storageFailed) : Promise.resolve();
const getMeta = k => db ? tx('meta', 'readonly', s => s.get(k)).catch(() => undefined) : Promise.resolve(undefined);

const dayCache = new Map(); // kind -> Set of days that have a record
function index(row) {
  const old = docs.get(row.id); if (old) byKind.get(old.kind)?.delete(row.id);
  docs.set(row.id, row); dayCache.clear();
  if (!byKind.has(row.kind)) byKind.set(row.kind, new Map());
  if (!row.deleted) byKind.get(row.kind).set(row.id, row);
}
const countPending = () => { let n = 0; for (const r of docs.values()) if (r.dirty) n++; status.pending = n; };

// ---- reading ----
// Corrections are separate documents so later Health syncs cannot erase them.
const view = r => {
  const data = {id:r.id, ...tenScale(r.kind, r.data)};
  if (r.kind === 'nutrition') Object.assign(data, get('nutritionFix:'+data.day)?.fields);
  if (['steps','weight','sleep'].includes(r.kind)) {
    const fix=get('readingFix:'+data.day)?.fields;
    if (fix) for (const k of Object.keys(fix)) if (data[k]!=null) data[k]=fix[k];
  }
  return data;
};
const shown = (r, today = dayKey()) => !r.deleted && countsFrom(r.kind, r.data, docs.get('settings')?.data.startDay, today);
export function healthReading(kind,day,key) {
  const r=docs.get(kind+':'+day);
  return r && shown(r) && r.data.source!=='manual' ? r.data[key] ?? null : null;
}
export const get = id => {
  const r = docs.get(id);
  if (r && shown(r)) return view(r);
  if (id?.startsWith?.('nutrition:')) {
    const fix = get('nutritionFix:'+id.slice(10));
    if (fix) return {id,day:fix.day,...fix.fields};
  }
  return null;
};
export const has = id => { const r = docs.get(id); return !!r && shown(r); };
export const list = kind => {
  const today = dayKey(), rows = [...(byKind.get(kind)?.values() || [])].filter(r => shown(r, today)).map(view);
  if (kind === 'nutrition') {
    const days = new Set(rows.map(r=>r.day));
    for (const {day,fields} of list('nutritionFix')) if (!days.has(day)) rows.push({id:'nutrition:'+day,day,...fields});
  }
  return rows;
};
export const hasDay = (kind, day) => { const key = kind + dayKey(); if (!dayCache.has(key)) dayCache.set(key, new Set(list(kind).map(d => d.day))); return dayCache.get(key).has(day); };
export const feed = key => feeds.get(key) || null;           // { data, error, fetched_at }
/** When the phone last sent health data or notes. */
export const syncedAt = (...keys) => keys.map(k => feeds.get(k)?.fetched_at).filter(Boolean).sort().pop() || null;
/** The older of several, so one that stopped is not hidden by one that works. */
export const syncedOldest = (...keys) => keys.map(k => feeds.get(k)?.fetched_at).filter(Boolean).sort()[0] || null;
export const conn = key => conns.get(key) || '';
export const settings = () => ({ name: '', waterGoal: 128, stepGoal: 10000, calorieGoal: 2300, weightGoal: 150, scene: 'ridge', reminders: true, ...(get('settings') || {}) });
export const currentUser = () => user;

// ---- writing ----
export const uid = () => crypto.randomUUID();
// Every action can be undone later, in any order, until the app is closed.
const past = []; let batch = null;
const KIND = { check: 'Habit', water: 'Water', waterbtn: 'Water button', weight: 'Weight', sleep: 'Sleep', workout: 'Exercise', nutrition: 'Food', moment: 'Journal entry', checkin: 'Report answer', todo: 'To-do', laundry: 'Laundry', fun: 'Idea', funlog: 'Did for fun', schooldone: 'School work', movie: 'Movie', book: 'Book', readlog: 'Pages read', person: 'Person', contact: 'Contact', relation: 'Relationship answer', stranger: 'New person', goal: 'Goal', account: 'Account', txn: 'Spending', job: 'Work', course: 'Course', photo: 'Photo', habit: 'Habit settings', experiment: 'Experiment', wish: 'Wish list', capsule: 'Note to future you', settings: 'Settings' };
const words = r => { const d = r.data; return r.kind === 'check' ? docs.get(d.habit)?.data.name : r.kind === 'water' ? `${d.oz} oz` : r.kind === 'weight' ? `${d.lb} lb` : r.kind === 'workout' ? `${d.type}, ${d.minutes} min` : r.kind === 'txn' ? `$${Math.abs(d.amount)} ${d.note || d.category || ''}` : d.title || d.name || d.text || ''; };
function remember(rows, before) {
  if (!batch) { batch = []; queueMicrotask(() => { const b = batch; batch = null; const main = b.find(x => !['balance', 'check'].includes(x.after.kind)) || b.find(x => x.after.kind === 'check') || b[0]; if (main.after.kind === 'settings' && b.length === 1 && Object.keys(main.after.data).every(k => eq(main.after.data[k], main.before?.data[k]) || k === 'guide')) return;
    const verb = main.after.deleted ? (main.after.kind === 'check' ? 'unmarked' : 'removed') : !main.before || main.before.deleted ? (main.after.kind === 'check' ? 'done' : 'added') : 'changed'; const ASK = { rating: 'Day rating', feel: 'Sleep answer', energy: 'Energy', mood: 'Mood', stress: 'Stress', plan: 'Plan for the day', excited: 'Excited for', planDone: 'Did the plan happen', better: 'Tomorrow better', hours: 'Hours slept', doneAt: 'Report finished', motivation: 'Ready for the day', outgoing: 'How outgoing', newPeople: 'Someone new', newPeopleNote: 'Someone new', exams: 'Exam answer', journal: 'Writing' }; const w = main.after.kind === 'checkin' ? ASK[Object.keys(main.after.data).find(k => ASK[k] && !eq(main.after.data[k], main.before?.data[k]))] : words(main.after);
    past.unshift({ id: uid(), at: Date.now(), title: w || KIND[main.after.kind] || main.after.kind, detail: `${KIND[main.after.kind] || main.after.kind} ${verb}`, rows: b }); if (past.length > 100) past.pop(); notify(); }); }
  rows.forEach((r, i) => batch.push({ after: r, before: before[i] }));
}
export const actions = () => past;
/** Puts back only what that action changed, so later edits to the same thing stay. */
export function undoAction(id) {
  const i = past.findIndex(p => p.id === id); if (i < 0) return; const [a] = past.splice(i, 1), out = [];
  for (const { after, before } of [...a.rows].reverse()) { const now = docs.get(after.id); if (!now) continue; const data = { ...now.data }, old = before?.data || {};
    if (before) for (const k of new Set([...Object.keys(old), ...Object.keys(after.data)])) if (!eq(old[k], after.data[k])) { if (k in old) data[k] = old[k]; else delete data[k]; }
    // Reports and settings are filled in bit by bit: undoing the first answer must not take the later ones with it.
    const grows = !before && ['checkin', 'settings'].includes(after.kind) && !eq(now.data, after.data);
    if (grows) for (const k of Object.keys(after.data)) if (!['day', 'part', 'scale'].includes(k) && eq(data[k], after.data[k])) delete data[k];
    out.push(row(after.kind, after.id, data, grows ? false : !before ? true : !!before.deleted !== !!after.deleted ? !!before.deleted : !!now.deleted)); }
  write(out, true);
}
/** For data the app fetches itself on this device. */
export const setFeed = (key, data, error = null) => { feeds.set(key, { key, data: data ?? feeds.get(key)?.data ?? null, error, fetched_at: data ? new Date().toISOString() : feeds.get(key)?.fetched_at || new Date().toISOString() }); notify(); };
const LOCAL_FEEDS = ['nfl', 'odds'];
function write(rows, quiet) { if (!quiet) remember(rows, rows.map(r => { const b = docs.get(r.id); return b ? { ...b, data: tenScale(b.kind, b.data) } : null; })); rows.forEach(index); countPending(); saveLocal(rows); notify(); sync(); }
const row = (kind, id, data, deleted = false) => {
  const was = docs.get(id), prev = was?.updated_at; let t = Date.now();
  if (prev && Date.parse(prev) >= t) t = Date.parse(prev) + 1; // an edit always lands after the version it replaces
  const { id: _drop, ...clean } = data;
  // base = the last version the server and this device agreed on. It lets two devices' edits be combined.
  const base = !was ? null : was.dirty ? was.base : { data: was.data, deleted: was.deleted, at: was.updated_at };
  return { id, kind, data: clean, deleted, updated_at: new Date(t).toISOString(), dirty: true, base };
};
const TENS = ['relation', 'stranger', 'checkin'];
export function put(kind, id, data) { write([row(kind, id, TENS.includes(kind) ? { ...data, scale: 10 } : data)]); return id; }
export const add = (kind, data) => put(kind, `${kind}:${uid()}`, { created: new Date().toISOString(), ...data });
export function patch(id, partial, kind) { const r = docs.get(id); return put(r?.kind || kind, id, { ...(r && !r.deleted ? tenScale(r.kind, r.data) : {}), ...partial }); }
export function remove(id) { const r = docs.get(id); if (r) write([row(r.kind, id, r.data, true)]); return () => { const x = docs.get(id); if (x) write([row(x.kind, id, r.data, false)]); }; }
export const saveSettings = p => patch('settings', p, 'settings');
export async function setConn(key, value) {
  if (demo) { conns.set(key, value); return notify(); }
  const { error } = value ? await sb.from('connections').upsert({ key, value, updated_at: new Date().toISOString() }) : await sb.from('connections').delete().eq('key', key);
  if (error) throw error; value ? conns.set(key, value) : conns.delete(key); notify();
}

// ---- syncing: pull newer rows, push local edits, pull again ----
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b), ms = Date.parse;
/** Someone else changed a row that also has an unsent edit here: keep the fields edited here, take the rest from the server. */
export function merge(local, server) {
  // Bring all three versions to the same rating scale first, or every old rating would look like an edit made here.
  const same = r => r && { ...r, data: tenScale(local.kind, r.data) }; local = { ...same(local), base: same(local.base) }; server = same(server);
  const b = local.base?.data || {}, data = { ...server.data };
  for (const k of new Set([...Object.keys(b), ...Object.keys(local.data)])) if (!eq(b[k], local.data[k])) { if (k in local.data) data[k] = local.data[k]; else delete data[k]; }
  // Without a base it was made here, so it stays, even if another device made the same one and removed it.
  const deleted = local.base ? (local.deleted !== !!local.base.deleted ? local.deleted : server.deleted) : local.deleted && server.deleted;
  return { ...local, data, deleted, updated_at: new Date(Math.max(ms(local.updated_at), ms(server.updated_at) + 1)).toISOString(), base: { data: server.data, deleted: server.deleted, at: server.updated_at } };
}
function incoming(r) {
  const l = docs.get(r.id); if (!l) return { ...r, dirty: false, base: null };
  if (!l.dirty) return ms(r.updated_at) === ms(l.updated_at) ? null : { ...r, dirty: false, base: null };
  return l.base && ms(l.base.at) === ms(r.updated_at) ? null : merge(l, r);
}
async function pull() {
  let kept = true; // the bookmark only moves on this device if the rows were really saved here
  let from = cursor ? new Date(Date.parse(cursor) - 60000).toISOString() : '1970-01-01T00:00:00Z', lastId = '';
  for (;;) {
    let q = sb.from('docs').select('id,kind,data,deleted,updated_at,server_at').order('server_at').order('id').limit(1000);
    q = lastId ? q.or(`server_at.gt."${from}",and(server_at.eq."${from}",id.gt."${lastId}")`) : q.gte('server_at', from);
    const { data, error } = await q; if (error) throw error;
    const fresh = data.map(({ server_at, ...r }) => incoming(r)).filter(Boolean);
    fresh.forEach(index); if (fresh.length && db) try { await putRows(fresh); } catch (e) { kept = false; storageFailed(e); }
    if (data.length) { const l = data[data.length - 1]; from = l.server_at; lastId = l.id; if (!cursor || Date.parse(from) > Date.parse(cursor)) cursor = from; }
    if (data.length < 1000) break;
  }
  if (kept) await setMeta('cursor', cursor);
}
async function push() {
  const dirty = [...docs.values()].filter(r => r.dirty);
  for (let i = 0; i < dirty.length; i += 200) {
    const batch = dirty.slice(i, i + 200);
    const { error } = await sb.from('docs').upsert(batch.map(({ dirty: _d, base: _b, ...r }) => ({ ...r, user_id: user.id })), { onConflict: 'user_id,id' });
    if (error) throw error;
    const clean = [];
    for (const r of batch) { const now = docs.get(r.id); const c = now.updated_at === r.updated_at ? { ...now, dirty: false, base: null } : { ...now, base: { data: r.data, deleted: r.deleted, at: r.updated_at } }; index(c); clean.push(c); }
    await saveLocal(clean);
  }
  return dirty.length;
}
export async function sync() {
  if (demo || !user || !navigator.onLine) return;
  if (syncing) { again = true; return syncing; }
  syncing = (async () => {
    try {
      const { data: a, error: ae } = await sb.auth.getSession(); if (!a.session) throw ae || new Error('Sign in again to sync');
      do { again = false; await pull(); if (await push()) await pull(); } while (again);
      if (!loaded) { const { error } = await sb.rpc('claim_starter'); if (error) throw error; await pull(); loaded = true; await setMeta('loaded', true); }
      const [f, c] = await Promise.all([sb.from('feeds').select('key,data,error,fetched_at'), sb.from('connections').select('key,value')]);
      if (f.data) for (const r of f.data) if (!LOCAL_FEEDS.includes(r.key)) feeds.set(r.key, r);
      if (c.data) conns = new Map(c.data.map(r => [r.key, r.value]));
      setMeta('feeds', [...feeds.values()]);
      if (f.error || c.error) throw f.error || c.error;
      status.lastSync = new Date(); status.error = null;
    } catch (e) { status.error = e.message || 'Could not reach the server'; }
    finally { syncing = null; countPending(); status.blocked = loaded ? null : status.error; status.ready = loaded; notify(); }
    if (again && !status.error) return sync(); // edited while the last step was finishing
  })();
  return syncing;
}

export async function start(u) {
  if (user?.id === u.id) return sync(); user = u; localStorage.setItem('hq-user', u.id);
  try { db = await openDb('hq-' + u.id); for (const r of await tx('docs', 'readonly', s => s.getAll())) index(r); } catch (e) { db = null; storageFailed(e); }
  cursor = docs.size ? await getMeta('cursor') || null : null; loaded = !!(await getMeta('loaded')) && docs.size > 0;
  feeds = new Map((await getMeta('feeds') || []).map(r => [r.key, r]));
  navigator.storage?.persist?.().catch(() => {});
  countPending(); status.ready = loaded; status.blocked = !loaded && !navigator.onLine ? 'You need a connection the first time you open HQ on this device.' : null; notify();
  if (!timers) { timers = true;
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { notify(); sync(); } });
    addEventListener('online', () => { status.online = true; notify(); sync(); }); addEventListener('offline', () => { status.online = false; notify(); });
    setInterval(() => { if (!document.hidden) sync(); }, 60000); }
  await sync();
}
export function startDemo(rows, demoFeeds) {
  user = { id: 'demo' }; rows.forEach(r => index({ deleted: false, dirty: false, updated_at: new Date(0).toISOString(), ...r }));
  Object.entries(demoFeeds).forEach(([key, data]) => feeds.set(key, { key, data, error: null, fetched_at: new Date().toISOString() }));
  status.ready = true; status.lastSync = new Date(); notify();
}
export function exportAll() {
  const blob = new Blob([JSON.stringify({ app: 'HQ', exported: new Date().toISOString(), docs: [...docs.values()].map(({ dirty, base, ...r }) => r) }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `hq-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
