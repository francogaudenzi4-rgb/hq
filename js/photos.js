// Memory photos: shrunk on this device, stored privately, shown through links that expire.
import { html, useState, useEffect, useRef, Icon, Card, toast } from './ui.js';
import { sb, demo, list, add, remove, currentUser, uid, useStore } from './store.js';
import { dayKey } from './logic.js';
const urls = new Map(); // path -> {url, until}
async function urlFor(path) {
  const c = urls.get(path); if (c && c.until > Date.now()) return c.url;
  const { data, error } = await sb.storage.from('photos').createSignedUrl(path, 86400); if (error) throw error;
  urls.set(path, { url: data.signedUrl, until: Date.now() + 23 * 36e5 }); return data.signedUrl;
}
async function shrink(file) {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, 1500 / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); img.close();
  return new Promise((ok, bad) => c.toBlob(b => b ? ok(b) : bad(new Error('Could not read that photo')), 'image/jpeg', .82)); // redrawing also drops the location saved in the file
}
export function AddPhotos({ person, label = 'Add photos', soft = true }) {
  const input = useRef(), [busy, setBusy] = useState('');
  const pick = async e => {
    const files = [...e.target.files]; e.target.value = ''; let done = 0, failed = 0;
    for (const f of files) { setBusy(`Saving ${done + failed + 1} of ${files.length}`);
      try { const blob = await shrink(f), path = `${currentUser().id}/${uid()}.jpg`; const { error } = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg' }); if (error) throw error; add('photo', { path, day: dayKey(new Date(f.lastModified || Date.now())), ...(person ? { person } : {}) }); done++; }
      catch (err) { console.error(err); failed++; } }
    setBusy(''); if (files.length) toast(failed ? `${done} added, ${failed} could not be saved` : `${done} ${done === 1 ? 'photo' : 'photos'} added`); };
  return html`<input ref=${input} type="file" accept="image/*" multiple hidden onChange=${pick}/><button class=${'btn' + (soft ? ' soft' : '')} disabled=${!!busy || demo} onClick=${() => input.current.click()}><${Icon} n="images" fill size=${20}/>${busy || label}</button>`;
}
export function Photo({ photo, cls = '' }) {
  const [src, set] = useState(null), [bad, setBad] = useState(false), [tries, again] = useState(0);
  useEffect(() => { let on = true; set(null); setBad(false); if (demo) return; urlFor(photo.path).then(u => on && set(u)).catch(() => on && setBad(true)); return () => { on = false; }; }, [photo.path, tries]);
  // A link can expire while the app stays open, so ask for a fresh one once, and again when the connection is back.
  useEffect(() => { if (!bad) return; const retry = () => again(n => n + 1); if (!tries) retry(); addEventListener('online', retry); return () => removeEventListener('online', retry); }, [bad]);
  return html`<div class=${'photo ' + cls}>${src && !bad ? html`<img src=${src} alt="One of your memories" loading="lazy" onError=${() => { urls.delete(photo.path); setBad(true); }}/>` : bad ? html`<p class="quiet">Photo needs a connection</p>` : ''}</div>`;
}
/** Same photo for a whole hour, and every photo appears once before any repeats. */
export const photoOfHour = (photos, now = new Date()) => { if (!photos.length) return null; const n = photos.length, h = Math.floor(now / 36e5), step = [7, 11, 13, 17, 19, 23].find(s => n % s) || 1; return photos[(h * step + Math.floor(h / n)) % n]; };
export function Memory() {
  useStore(); const all = list('photo').sort((a, b) => a.id < b.id ? -1 : 1), p = photoOfHour(all);
  if (!p) return html`<${Card} title="Memories" icon="images"><p class="quiet" style="margin-bottom:12px">Pick favorites from your camera roll. A different one shows up here every hour.</p><${AddPhotos}/></${Card}>`;
  return html`<section class="card memory"><${Photo} photo=${p}/><div class="memory-b"><button class="link" onClick=${() => toast('Hidden from memories', remove(p.id))}>Hide this one</button><${AddPhotos} label="Add"/></div></section>`;
}
export function PersonPhotos({ person }) { const all = list('photo').filter(p => p.person === person); return html`<${Card} title="Photos" icon="images">${all.length > 0 && html`<div class="photo-grid">${all.map(p => html`<${Photo} key=${p.id} photo=${p}/>`)}</div>`}<${AddPhotos} person=${person}/></${Card}>`; }
