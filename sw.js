// Written by tests/release.mjs. Each version is downloaded completely, then served as one matching set.
const VERSION = 'a4e2dde723cf', FILES = ["./","css/health.css","css/money.css","css/people.css","css/sports.css","icons/icon-180.png","icons/icon-192.png","icons/icon-512.png","icons/sprite.svg","js/app.js","js/config.js","js/finance.js","js/insights.js","js/log.js","js/logic.js","js/pages/calendar.js","js/pages/chargers.js","js/pages/fun.js","js/pages/goals.js","js/pages/habits.js","js/pages/health.js","js/pages/journal.js","js/pages/money.js","js/pages/more.js","js/pages/people.js","js/pages/school.js","js/pages/settings.js","js/pages/stats.js","js/pages/today.js","js/people-logic.js","js/photos.js","js/push.js","js/scene.js","js/school-logic.js","js/store.js","js/ui.js","manifest.webmanifest","styles.css","vendor/archivo.woff2","vendor/preact.js","vendor/supabase.js"];
const CACHE = 'hq-shell-' + VERSION;
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('message', e => { if (e.data === 'use-new-version') self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('hq-shell-') && k !== CACHE) await caches.delete(k); await clients.claim(); })()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(new URL(registration.scope).pathname)) return;
  e.respondWith((async () => { const c = await caches.open(CACHE); return await c.match(e.request.mode === 'navigate' ? registration.scope : e.request, { ignoreSearch: true }) || fetch(e.request); })());
});
self.addEventListener('push', e => { let d = {}; try { d = e.data.json(); } catch {} e.waitUntil(self.registration.showNotification(d.title || 'HQ', { body: d.body || '', tag: d.tag, icon: 'icons/icon-192.png', data: { path: d.path || 'today' } })); });
self.addEventListener('notificationclick', e => { e.notification.close(); const url = registration.scope + '#/' + e.notification.data.path; e.waitUntil((async () => { const w = (await clients.matchAll({ type: 'window' }))[0]; if (w) { await w.focus(); return w.navigate(url); } return clients.openWindow(url); })()); });
