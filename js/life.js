// Facts about everyday life worked out from purchases that are already here. Rules are generic: no names, no places.
import { html, useState, Card, Icon, Bars, LineChart, Donut, Heat, Meter, Count, money, num, shortDate, buzz } from './ui.js';
import { list } from './store.js';
import { dayKey, addDays, daysBetween, lastDays, weekday, sum } from './logic.js';
import { startInfo } from './data.js';
import { counted, merchantOf, merchants, recurring } from './finance.js';

const cents = xs => Math.round(xs.reduce((a, x) => a + Math.round(x * 100), 0)) / 100;
/** Bank text -> something readable: "Vendor **CornerShop 0123" -> "Vendor Corner Shop" */
export const tidy = s => String(s || '').replace(/\*+|#/g, ' ').replace(/([a-z])([A-Z][a-z])/g, '$1 $2').replace(/\s+\d{3,}\b.*$/, '').replace(/\s+/g, ' ').trim();
// First match wins, so a laundry machine paid through a vending reader is laundry.
const RULES = [
  ['laundry', /laundr|washin(?!gt)|washateria|speed ?queen|\bcsc ?(service|go)|wash ?(&|and|n) ?(dry|fold)/i, /car ?wash|auto ?(spa|wash)/i],
  ['ride', /\b(uber|lyft|taxi|veo|bird (app|ride)|lime(\*| ride| scooter)|spin (scooter|ride)|scooter|bike ?share|citi ?bike|metro|metrorail|transit|wmata|mta|mbta|septa|bart|amtrak|smartrip|clipper)\b/i, /\beats\b|metro ?pcs|by t-mobile|grocer|diner/i],
  ['movie', /\b(amc|regal|cinemark|cinemas?|cinepolis|imax|movie theat|movies)\b|drafthouse/i, /amc ?(\+|plus|network)/i],
  ['vending', /vend(ing)?\b|vendor machine|\bcanteen\b|nayax|cantaloupe|micro ?market/i],
  ['coffee', /coffee|caf[eé]\b|espresso|starbucks|dunkin|peet'?s|dutch bros|tim hortons|roasters?\b/i],
  ['grocery', /grocer|supermarket|safeway|trader joe|whole foods|\baldi\b|\blidl\b|kroger|wegmans|publix|food lion|giant food|h-?mart/i],
  ['eat', /\bdining\b|restaurant|pizza|grill|burger|taco|sushi|bakery|\beats\b|doordash|grubhub|chipotle|mcdonald/i],
];
/** What a purchase was: laundry, ride, movie, vending, coffee, grocery, eat, or null. */
export function kindOf(t) {
  if (['Transfer', 'Pay', 'Friends', 'Subscriptions'].includes(t.category)) return null; const s = merchantOf(t);
  return RULES.find(([, yes, no]) => yes.test(s) && !no?.test(s))?.[0] || (t.category === 'Food' ? 'eat' : null);
}
export const rideKind = t => { const s = merchantOf(t); return /\b(uber|lyft|taxi)\b/i.test(s) ? 'Car' : /veo|bird|lime|spin|scooter|bike/i.test(s) ? 'Scooter or bike' : 'Train or bus'; };
const only = (txns, kinds) => txns.filter(t => kinds.includes(kindOf(t)));
const inside = (rows, from, to) => rows.filter(t => t.day >= from && t.day <= to);

/** The last `n` days against the `n` before. Refunds come off the total but are not a visit. `per` = one visit per day. */
export function activity(txns, kinds, today, n = 30, per = false) {
  const rows = only(txns, kinds), look = (from, to) => { const r = inside(rows, from, to), paid = r.filter(t => t.amount > 0); return { count: per ? new Set(paid.map(t => t.day)).size : paid.length, spent: Math.max(0, cents(r.map(t => t.amount))) }; };
  const paid = rows.filter(t => t.amount > 0 && t.day <= today).map(t => t.day).sort();
  return { ...look(addDays(today, 1 - n), today), was: look(addDays(today, 1 - 2 * n), addDays(today, -n)), last: paid.at(-1) || null, all: paid.length };
}
/** Days with a laundry purchase, oldest first. Washer and dryer on one day are one run. */
export const laundryFromPurchases = (txns = list('txn')) => [...new Set(only(txns, ['laundry']).filter(t => t.amount > 0).map(t => t.day))].sort();
/** Whole-week totals of `val`, oldest first, ending with the week of `today` (Monday first). */
export function weekly(rows, today, n, val = () => 1) {
  const monday = addDays(today, -((weekday(today) + 6) % 7));
  return Array.from({ length: n }, (_, i) => { const from = addDays(monday, 7 * (i - n + 1)); return { from, rows: inside(rows, from, addDays(from, 6)) }; }).map(w => ({ ...w, value: sum(w.rows.map(val)) }));
}
/** Places by number of visits. Subscriptions are not places. */
export const places = (txns, today, n = 90) => merchants(inside(txns, addDays(today, 1 - n), today).filter(t => t.category !== 'Subscriptions' && kindOf(t) !== 'ride')).map(m => ({ ...m, name: tidy(m.name) || m.name })).filter(m => m.count > 1).sort((a, b) => b.count - a.count || b.total - a.total);
/** Repeating charges with the next one expected. perMonth adds them up. */
export function subscriptions(txns, today) { const items = recurring(txns, today).map(s => ({ ...s, name: tidy(s.name) || s.name })).sort((a, b) => a.next < b.next ? -1 : 1); return { items, perMonth: cents(items.map(s => s.amount)) }; }

/** A payment app note, `Name "what for"`, or a Friends payment without one. Returns {who, what} or null. */
export function friendOf(t) {
  if (['Transfer', 'Pay'].includes(t.category)) return null;
  const s = String(t.note || '').trim(), m = s.match(/^(.{2,60}?)\s+["“](.*)["”]$/); if (m) return { who: m[1].trim(), what: m[2].trim() };
  return t.category === 'Friends' && s && !/^(venmo|zelle|cash app|paypal|payment|friends)\b/i.test(s) ? { who: s, what: '' } : null;
}
/** Everyone he sends to or gets from, most often first. net is above zero when more came back than went out. */
export function settleUps(txns) {
  const by = new Map(); for (const t of txns) { const f = friendOf(t); if (!f || !t.amount) continue; const k = f.who.toLowerCase(), x = by.get(k) || { who: f.who, count: 0, a: [], last: '' }; x.count++; x.a.push(t.amount); if (t.day > x.last) x.last = t.day; by.set(k, x); }
  return [...by.values()].map(({ a, ...x }) => ({ ...x, sent: cents(a.filter(v => v > 0)), got: cents(a.filter(v => v < 0).map(v => -v)), net: 0 - cents(a) || 0 })).sort((p, q) => q.count - p.count || q.last.localeCompare(p.last));
}
const CARDS = /\bpoker\b|hold ?['’]?em\b|\bbuy[- ]?ins?\b|\bcard (night|game)s?\b|♠|🃏/i;
/** Card nights with friends. Payments a day apart belong to one night. net above zero = more came in than went out. */
export function cardNights(txns) {
  const rows = txns.filter(t => CARDS.test(friendOf(t)?.what || '')).sort((a, b) => a.day < b.day ? -1 : 1), nights = [];
  for (const t of rows) { const n = nights.at(-1); if (n && daysBetween(n.end, t.day) <= 1) { n.end = t.day; n.a.push(t.amount); } else nights.push({ day: t.day, end: t.day, a: [t.amount] }); }
  const out = nights.map(n => ({ day: n.day, net: 0 - cents(n.a) || 0 })); let run = 0;
  return { nights: out.map(n => ({ ...n, total: run = cents([run, n.net]) })), net: run, up: out.filter(n => n.net > 0).length };
}

// ---- screens ----
const SRC = 'from your purchases', since = (day, today) => { const n = daysBetween(day, today); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`; }, inDays = (day, today) => { const n = daysBetween(today, day); return n <= 0 ? 'due now' : n === 1 ? 'tomorrow' : `in ${n} days`; };
const signed = n => (n > 0 ? '+' : n < 0 ? '-' : '') + money(Math.abs(n), !Number.isInteger(n)), plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const purchases = () => { const s = startInfo(); return counted(list('txn'), s.start, s.before).filter(t => t.day && Number.isFinite(t.amount)); };
const versus = (now, was) => was ? `${now === was ? 'Same as' : now > was ? `${now - was} more than` : `${was - now} fewer than`} the 30 days before` : 'Last 30 days';
const RIDES = [['Car', 'var(--blue)'], ['Scooter or bike', 'var(--lime)'], ['Train or bus', 'var(--violet)']];
const FOOD = [['eat', 'Meals out', 'var(--orange)'], ['coffee', 'Coffee', 'var(--gold)'], ['vending', 'Vending', 'var(--pink)'], ['grocery', 'Groceries', 'var(--green)']];
const Mini = ({ a, b, cls }) => html`<div class="mini"><b>${a}</b><span class=${cls || ''}>${b}</span></div>`;

function Rides({ txns, today }) { const a = activity(txns, ['ride'], today); if (!a.all) return null; const rows = only(txns, ['ride']).filter(t => t.amount > 0), w = weekly(rows, today, 8), used = RIDES.filter(([k]) => rows.some(t => rideKind(t) === k));
  return html`<${Card} half title="Getting around" icon="path" c="blue"><div class="big"><${Count} value=${a.count}/><small> ${a.count === 1 ? 'ride' : 'rides'}, ${money(a.spent)}</small></div><p class="quiet">${versus(a.count, a.was.count)}</p>
    <${Bars} label="Rides by week" rest="By week" height=${84} format=${v => plural(v, 'ride')} bars=${w.map(x => ({ label: x.from.slice(8).replace(/^0/, ''), full: `Week of ${shortDate(x.from)}`, value: x.value, parts: used.map(([k, color]) => ({ color, value: x.rows.filter(t => rideKind(t) === k).length })).filter(p => p.value) }))}/><div class="legend">${used.map(([k, c]) => html`<span><i style=${`background:${c}`}></i>${k}</span>`)}</div></${Card}>`; }
function Food({ txns, today }) { const parts = FOOD.map(([k, label, color]) => ({ k, label, color, ...activity(txns, [k], today) })), n = sum(parts.map(p => p.count)); if (!n) return null; const total = cents(parts.map(p => p.spent));
  return html`<${Card} title="Food and drink" icon="fork-knife" c="orange"><div class="lf-side"><${Donut} label="Food spending" size=${112} center=${money(total)} sub="30 days" format=${v => money(v)} parts=${parts.map(p => ({ label: p.label, value: p.spent, color: p.color }))}/><div>${parts.filter(p => p.count).map(p => html`<${Mini} a=${html`<i class="lf-dot" style=${`background:${p.color}`}></i>${p.label}`} b=${`${p.count} times, ${money(p.spent / p.count, true)} each`}/>`)}<p class="quiet">Meals out: ${versus(parts[0].count, parts[0].was.count).toLowerCase()}</p></div></div></${Card}>`; }
function EatingHeat({ txns, today }) { const by = new Map(), first = txns.map(t => t.day).sort()[0]; for (const t of only(txns, ['eat', 'coffee', 'vending'])) if (t.amount > 0) by.set(t.day, (by.get(t.day) || 0) + t.amount); if (!by.size) return null;
  const from = addDays(today, -63 - weekday(today)), keys = lastDays(today, daysBetween(from, today) + 1), top = Math.max(...keys.map(k => by.get(k) || 0), 1), free = keys.filter(k => k >= first && !by.has(k)).length;
  return html`<${Card} half title="Days you ate out" icon="calendar-blank" c="orange"><div class="big">${keys.filter(k => by.has(k)).length}<small> days, 10 weeks</small></div><${Heat} label=${`${plural(free, 'day')} without buying food`} format=${c => c.text} cells=${keys.map(k => ({ key: k, level: k < first ? null : (by.get(k) || 0) / top, text: k < first ? 'No records' : by.has(k) ? money(by.get(k), true) : 'Nothing bought' }))}/></${Card}>`; }
function Laundry({ txns, today }) { const days = laundryFromPurchases(txns); if (!days.length) return null; const gaps = days.slice(1).map((d, i) => ({ day: d, n: daysBetween(days[i], d) })).slice(-8), usual = gaps.length ? sum(gaps.map(g => g.n)) / gaps.length : null, n = daysBetween(days.at(-1), today), a = activity(txns, ['laundry'], today, 30, true);
  return html`<${Card} half title="Laundry" icon="washing-machine" c="cyan"><div class="big">${n}<small> ${n === 1 ? 'day' : 'days'} since a wash</small></div><p class="quiet">${usual ? `Usually every ${num(usual)} days` : `${money(a.spent, true)} in 30 days`}</p>
    ${gaps.length > 0 ? html`<${Bars} label="Days between washes" rest="Days between washes" height=${76} format=${v => `${v} days`} bars=${gaps.map(g => ({ label: g.day.slice(8).replace(/^0/, ''), full: `before ${shortDate(g.day)}`, value: g.n }))}/>` : html`<${Meter} value=${n} max=${10} label="Days since laundry"/>`}</${Card}>`; }
function Movies({ txns, today }) { const a = activity(txns, ['movie'], today, 90, true); if (!a.all) return null; const days = [...new Set(only(txns, ['movie']).filter(t => t.amount > 0).map(t => t.day))].sort().reverse(), each = days.length ? Math.max(0, cents(only(txns, ['movie']).map(t => t.amount))) / days.length : 0;
  return html`<${Card} half title="Movies out" icon="film-slate" c="pink"><div class="big">${a.count}<small> in 90 days</small></div><p class="quiet">About ${money(each, true)} a trip</p>${days.slice(0, 3).map(d => html`<${Mini} a=${shortDate(d)} b=${since(d, today)}/>`)}</${Card}>`; }
function Places({ txns, today }) { const [all, set] = useState(false), p = places(txns, today); if (!p.length) return null;
  return html`<${Card} title="Where you go most" icon="map-pin" c="green" action=${p.length > 5 ? (all ? 'Less' : 'More') : null} onAction=${() => { buzz(); set(!all); }}>${p.slice(0, all ? 15 : 5).map((m, i) => html`<div class="lf-bar" key=${m.name}><p><b>${i + 1}. ${m.name}</b><span>${m.count} times, ${money(m.total)}</span></p><${Meter} value=${m.count} max=${p[0].count} label=${m.name}/></div>`)}<p class="quiet">Last 90 days</p></${Card}>`; }
function Subs({ txns, today }) { const { items, perMonth } = subscriptions(txns, today); if (!items.length) return null;
  return html`<${Card} half title="Subscriptions" icon="arrows-clockwise" c="violet" to="money"><div class="big">${money(perMonth)}<small> a month</small></div><p class="quiet">${money(perMonth * 12)} a year at this rate</p>${items.slice(0, 4).map(s => html`<${Mini} key=${s.name} a=${s.name} b=${`${money(s.amount, true)}, ${inDays(s.next, today)}`}/>`)}</${Card}>`; }
function Cards({ txns }) { const c = cardNights(txns); if (!c.nights.length) return null; const last = c.nights.at(-1);
  return html`<${Card} half title="Card nights" icon="users" c="red"><div class="big">${signed(c.net)}<small> overall</small></div><p class="quiet">${plural(c.nights.length, 'night')}, last ${shortDate(last.day)} ${signed(last.net)}</p><${LineChart} label="Running total" height=${72} format=${signed} rest="Running total" points=${c.nights.map(n => ({ x: shortDate(n.day), y: n.total }))}/></${Card}>`; }
function Settle({ txns, today }) { const s = settleUps(txns); if (!s.length) return null; const top = s[0];
  return html`<${Card} half title="Settling up" icon="handshake" c="pink"><div class="big">${sum(s.map(x => x.count))}<small> payments, ${s.length} ${s.length === 1 ? 'person' : 'people'}</small></div><p class="quiet">Most with ${top.who}, ${since(top.last, today)}</p>${s.slice(0, 4).map(x => html`<${Mini} key=${x.who} a=${x.who} b=${`${x.count}, ${signed(x.net)}`} cls=${x.net > 0 ? 'up' : ''}/>`)}</${Card}>`; }

/** Cards for the Stats page. Put it inside <Page> or .stack. Each one hides until there is something to show. */
export function LifeCards() { const txns = purchases(), today = dayKey(), p = { txns, today };
  if (!txns.some(t => kindOf(t) || friendOf(t))) return null;
  return html`<div class="wide lf-h"><h2>Everyday life</h2><small>Worked out ${SRC}</small></div><${Rides} ...${p}/><${Laundry} ...${p}/><${Food} ...${p}/><${Subs} ...${p}/><${Settle} ...${p}/><${Places} ...${p}/><${EatingHeat} ...${p}/><${Movies} ...${p}/><${Cards} ...${p}/>`; }

/** One compact Home card: up to four facts side by side. */
export function LifeStrip() {
  const txns = purchases(), today = dayKey(), r = activity(txns, ['ride'], today, 7), e = activity(txns, ['eat', 'coffee', 'vending'], today, 7), wash = laundryFromPurchases(txns).at(-1), sub = subscriptions(txns, today).items[0], items = [];
  if (r.all) items.push(['path', r.count, r.count === 1 ? 'ride' : 'rides', money(r.spent)]); if (e.all) items.push(['fork-knife', e.count, 'food stops', money(e.spent)]);
  if (wash) items.push(['washing-machine', daysBetween(wash, today), 'days since', 'laundry']); if (sub) items.push(['arrows-clockwise', money(sub.amount), sub.name, inDays(sub.next, today)]);
  return items.length ? html`<${Card} title="Your week" icon="receipt" c="green" to="stats"><div class="lf-strip">${items.map(([i, v, t, s]) => html`<div key=${i}><${Icon} n=${i} size=${15}/><b>${v}</b><small>${t}</small><small>${s}</small></div>`)}</div><p class="quiet lf-src">7 days, ${SRC}</p></${Card}>` : null;
}

// ---- fun ideas that have their own page ----
// Narrow on purpose: an idea he invents stays a simple tap unless it is plainly one of these.
const FUN_PAGES = [
  [/\b(cook|cooking|bake|baking)\b/i, { list: 'Recipes to make', add: 'Add a recipe', photos: true }],
  [/\bguitar\b/i, { list: 'Songs to learn', add: 'Add a song' }],
  [/\bposter\b|\bcolou?r(ing)?\b/i, { list: 'Parts to finish', add: 'Add a part', photos: true }],
  [/\bbible\b/i, { list: 'What to read next', add: 'Add a book or chapter' }],
  [/\b(movies?|films?)\b/i, { movies: true }],
];
export const funPage = title => FUN_PAGES.find(([re]) => re.test(title || ''))?.[1] || null;

// ---- movies: one film, one entry, proper capitals. Stored titles are never rewritten. ----
// The matching rules are the same as in supabase/functions/refresh/letterboxd.js; tests run both.
const TICK = /\s*(?:\u2705|\u2714\uFE0F?|\u2611\uFE0F?|\[x\])\s*$/iu;
const untick = t => String(t || '').replace(TICK, '').trim();
const ROMAN = { ii: 2, iii: 3, iv: 4, vi: 6, vii: 7, viii: 8, ix: 9 }, WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
export function filmKey(title, year) {
  let s = untick(title).toLowerCase(); const y = s.match(/\s*\(((?:19|20)\d\d)\)$/); if (y) s = s.slice(0, y.index);
  const w = s.normalize('NFKD').replace(/\p{M}/gu, '').replace(/&/g, ' and ').replace(/['\u2019]/g, '').replace(/^\s*(the|a|an) /, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean)
    .map((x, i, a) => ROMAN[x] ?? (['part', 'chapter'].includes(a[i - 1]) && WORDS[x] || x));
  return { k: w.filter((x, i) => !(x === 'part' && /^\d+$/.test(w[i + 1]))).join(''), year: Number(year || y?.[1]) || null };
}
const squeeze = s => s.replace(/(\p{L})\1+/gu, '$1'), digits = s => s.replace(/\D/g, '');
function oneEdit(a, b) {
  if (a.length < b.length) [a, b] = [b, a]; let i = 0; while (i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return a.slice(i + 1) === b.slice(i);
}
/** 2 = same words, 1 = a small spelling slip in a long title, 0 = different films. */
export function closeness(a, b) {
  if (!a.k || !b.k || (a.year && b.year && Math.abs(a.year - b.year) > 1)) return 0;
  if (a.k === b.k) return 2;
  if (digits(a.k) !== digits(b.k) || a.k === b.k + 's' || b.k === a.k + 's') return 0;
  const n = Math.min(a.k.length, b.k.length);
  return (n >= 7 && squeeze(a.k) === squeeze(b.k)) || (n >= 10 && oneEdit(a.k, b.k)) ? 1 : 0;
}
export const sameFilm = (a, b) => closeness(filmKey(a.title, a.year), filmKey(b.title, b.year)) > 0;
const MINOR = new Set('a an and as at but by for from in nor of on or the to vs'.split(' '));
/** Capitals for showing a title. A word that already has a capital (Se7en, WALL-E) is left as typed. */
export function properTitle(title) {
  const w = untick(title).split(/\s+/);
  return w.map((x, i) => /\p{Lu}/u.test(x) ? x : ROMAN[x] ? x.toUpperCase() : MINOR.has(x) && i > 0 && i < w.length - 1 && !w[i - 1].endsWith(':') ? x
    : x.replace(/(^[^\p{L}\p{N}]*|-)(\p{Ll})/gu, (_, p, c) => p + c.toUpperCase())).join(' ');
}
const fromFeed = m => String(m.id).startsWith('movie:lb:');
/** Stored movie docs -> one entry per film, each with the `ids` behind it. A tick left in a notes title counts as seen. */
export function movieList(docs) {
  const groups = [];
  for (const m of [...docs].sort((a, b) => fromFeed(b) - fromFeed(a))) {
    const key = filmKey(m.title, m.year), g = groups.find(x => x.keys.some(k => closeness(k, key) === 2)) || groups.find(x => x.keys.some(k => closeness(k, key)));
    g ? (g.rows.push(m), g.keys.push(key)) : groups.push({ rows: [m], keys: [key] });
  }
  return groups.map(({ rows }) => {
    const main = rows[0], spelled = rows.find(m => m.lbTitle)?.lbTitle || (fromFeed(main) ? main.title : rows.find(m => !TICK.test(m.title))?.title || main.title);
    return { ...main, title: properTitle(spelled), seen: rows.some(m => m.seen ?? TICK.test(m.title)), seenDay: rows.map(m => m.seenDay).filter(Boolean).sort().pop() || null, stars: rows.find(m => m.stars)?.stars || null, ids: rows.map(m => m.id) };
  });
}
/** Letterboxd's exported watched.csv -> [{title, year}], or null when it is some other file. */
export function watchedCsv(text) {
  const rows = String(text).replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean).map(line => [...line.matchAll(/(?:^|,)("(?:[^"]|"")*"|[^,]*)/g)].map(m => m[1].startsWith('"') ? m[1].slice(1, -1).replace(/""/g, '"') : m[1]));
  const head = rows[0] || [], n = head.indexOf('Name'), y = head.indexOf('Year');
  return n < 0 || y < 0 ? null : rows.slice(1).filter(r => r[n]).map(r => ({ title: r[n].slice(0, 200), year: Number(r[y]) || null }));
}
/** Films on the watch list that the export says were watched: [{m, title}]. Never adds a film. */
export function watchedMatches(movies, watched) {
  const rows = watched.map(r => ({ r, key: filmKey(r.title, r.year) }));
  return movies.filter(m => !m.seen).flatMap(m => { const key = filmKey(m.title, m.year), hit = rows.find(x => closeness(key, x.key) === 2) || rows.find(x => closeness(key, x.key)); return hit ? [{ m, title: hit.r.title }] : []; });
}
