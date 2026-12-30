import { LifeCards } from '../life.js';
import { html, useState, Icon, Card, Page, Bars, LineChart, Radar, Heat, Meter, buzz, num, shortDate, dayDate } from '../ui.js';
import { useStore, list } from '../store.js';
import { Trends } from '../trends.js';
import { dayKey, weekday, addDays, lastDays, daysBetween, toDate, sum, avg } from '../logic.js';
import { counted, findings, dailyCompletion, byWeekday, habitTable, trackedDays, daySeries, goodDays, habitPairs, finishHours, lifeBalance, isRun } from '../insights.js';
import { gather } from '../gather.js';
import { startInfo, mean } from '../data.js'; import { spentIn } from '../finance.js';

const dec = v => num(v, 1);
const usd = v => '$' + num(v);
// key, name, format
const METRICS = [['sleep', 'Sleep', v => `${dec(v)} h`], ['water', 'Water', v => `${num(v)} oz`], ['exercise', 'Exercise minutes', v => `${num(v)} min`], ['calories', 'Calories eaten', v => num(v)], ['rating', 'Day rating (of 100)', v => num(v)], ['energy', 'Energy (of 10)', dec], ['stress', 'Stress (of 10)', dec], ['habits', 'Habits done', dec], ['spending', 'Money spent', usd], ['steps', 'Steps', v => num(v)]];
const metric = key => METRICS.find(m => m[0] === key);
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const Stat = ({ v, t, s }) => html`<div class="hx-stat"><b>${v}</b><small>${t}</small>${s && html`<small>${s}</small>`}</div>`;

function Balance({ data, day }) {
  const axes = lifeBalance(data, day), [pick, set] = useState(null), cur = axes.find(a => a.label === pick) || axes[0];
  if (!cur) return null;
  const pct = x => Math.round(x * 100);
  return html`<${Card} title="Life balance" icon="target" c="blue" cls="wide"><div class="hx-stats"><${Stat} v=${pct(avg(axes.map(a => a.value)))} t="overall, out of 100"/><${Stat} v="7 days" t="tap an area to see why"/></div>
    ${axes.length >= 3 && html`<${Radar} axes=${axes.map(a => ({ label: a.label, value: a.value }))} size=${250} label="Life balance, each area out of 100"/>`}
    <div class="chips hx-center" role="group" aria-label="Area">${axes.map(a => html`<button class="chip" aria-pressed=${a === cur} onClick=${() => { buzz(); set(a.label); }}>${a.label} <b>${pct(a.value)}</b></button>`)}</div>
    ${cur.parts.map(p => html`<div class="row" key=${p.label}><div><b>${p.label} ${pct(p.score)}</b><small>${p.text}</small><${Meter} value=${p.score} max=${1} label=${p.label}/></div></div>`)}</${Card}>`;
}

function Facts({ data, day }) {
  const all = findings(data, day), [skip, set] = useState(0); if (!all.length) return null;
  const start = (daysBetween('2026-01-01', day) * 3 + skip) % all.length, shown = Array.from({ length: Math.min(3, all.length) }, (_, i) => all[(start + i) % all.length]);
  return html`<${Card} title="Worth knowing today" icon="sparkle" c="violet" cls="wide" action=${all.length > 3 ? 'More' : null} onAction=${() => { buzz(); set(skip + 3); }}>${shown.map(f => html`<div class="row" key=${f.id}><span class="dot"><${Icon} n=${f.icon} fill/></span><div><b>${f.text}</b><small>${f.detail}</small></div></div>`)}</${Card}>`;
}

// The yes-or-no report answers, which the trend chart cannot draw.
function Plans({ data }) {
  const am = new Map(), pm = (data.checkin || []).filter(c => c.part === 'pm'), reach = pm.filter(c => c.reached != null), items = []; let done = 0, of = 0;
  for (const c of data.checkin || []) if (c.part === 'am') am.set(c.day, c.top3?.filter(Boolean).length);
  for (const c of pm) if (c.top3Done?.length) { const planned = am.get(c.day) || c.top3Done.length; done += Math.min(planned, c.top3Done.filter(Boolean).length); of += planned; }
  if (of) items.push([`${done} of ${of}`, 'morning top 3 plans done']);
  if (reach.length) items.push([`${reach.filter(c => c.reached === 'yes').length} of ${reach.length}`, 'days you reached out to someone']);
  return items.length > 0 && html`<${Card} title="Plans and people, so far" icon="check-circle" c="gold" cls="wide"><div class="hx-wall">${items.map(([n, t]) => html`<${Stat} key=${t} v=${n} t=${t}/>`)}</div></${Card}>`;
}

function Rating({ v, day, keys }) {
  if (!keys.some(d => v.rating.has(d))) return null;
  const week = mean(lastDays(day, 7).map(d => v.rating.get(d) ?? null)), all = [...v.rating.values()];
  return html`<${Card} title="Your day ratings, out of 100" icon="star" c="gold" cls="wide"><div class="hx-stats"><${Stat} v=${week == null ? '--' : num(week)} t="average, last 7 days"/><${Stat} v=${num(mean(all))} t="average so far"/><${Stat} v=${`${all.filter(x => x >= 60).length} of ${all.length}`} t="days rated 60 or more"/></div>
    <${LineChart} label="Day rating" height=${120} points=${keys.map(d => ({ x: dayDate(d), y: v.rating.get(d) ?? null }))}/></${Card}>`;
}

function GoodDay({ data, day }) {
  const all = goodDays(data, day).filter(x => Math.abs(x.diff) >= 2); if (!all.length) return null;
  const top = Math.max(1, ...all.map(x => Math.abs(x.diff)));
  return html`<${Card} title="Habits and your day rating" icon="thumbs-up" c="gold" cls="wide"><p class="quiet">Your average night rating with each one and without it.</p>
    ${all.slice(0, 8).map(x => html`<div class="row" key=${x.id}><div><b>${x.label}</b><small>${num(x.withIt)} with it, ${num(x.without)} without</small><${Meter} value=${Math.abs(x.diff)} max=${top} color=${x.diff >= 0 ? 'var(--green)' : 'var(--red)'} label=${x.label}/></div><span class=${'end ' + (x.diff >= 0 ? 'up' : 'down')}>${x.diff >= 0 ? '+' : ''}${num(x.diff)}</span></div>`)}</${Card}>`;
}

function Weekdays({ v, completion, day }) {
  const [key, set] = useState('done'), done = byWeekday(completion, day);
  const values = key === 'done' ? done : [0, 1, 2, 3, 4, 5, 6].map(i => mean([...v[key]].filter(([d]) => weekday(d) === i && d < day).map(x => x[1])));
  const have = values.filter(x => x != null), best = have.length ? values.indexOf(Math.max(...have)) : -1, f = key === 'done' ? x => `${num(x)}%` : metric(key)[2];
  return html`<${Card} half title="Average by day of the week" icon="calendar-blank" c="blue"><select class="hx-select" aria-label="Measure" value=${key} onChange=${e => { buzz(); set(e.target.value); }}><option value="done">Habits done (%)</option>${METRICS.filter(m => v[m[0]].size && m[0] !== 'habits').map(m => html`<option value=${m[0]}>${m[1]}</option>`)}</select>
    <${Bars} label="Average by weekday" format=${f} bars=${[1, 2, 3, 4, 5, 6, 0].map(i => ({ label: 'SMTWTFS'[i], full: WEEKDAYS[i], value: values[i], hi: i === best }))}/><p class="quiet">${best < 0 ? 'No full days yet' : `${WEEKDAYS[best]} is highest`}</p></${Card}>`;
}

function Hours({ data, day }) {
  const h = finishHours(data, day), total = sum(h); if (!total) return null;
  const order = Array.from({ length: 24 }, (_, i) => (i + 5) % 24), peak = order.reduce((a, i) => h[i] > h[a] ? i : a, order[0]), name = i => `${i % 12 || 12}${i < 12 ? 'a' : 'p'}`, clock = i => `${name(i)}m`;
  return html`<${Card} half title="What time you check off habits" icon="clock" c="gold"><${Bars} label="Habits checked off by hour of day" format=${x => `${num(x)} checked off`} bars=${order.map(i => ({ label: name(i), full: clock(i), value: h[i] || null, hi: i === peak }))}/><p class="quiet">Most around ${clock(peak)}</p></${Card}>`;
}

function Habits({ data, day }) {
  const table = habitTable(data, day).filter(h => h.total), pairs = habitPairs(data, day), [all, setAll] = useState(false); if (!table.length) return null;
  const lead = [...table].sort((a, b) => b.streak - a.streak || b.best - a.best);
  return html`<${Card} half title="Streak leaders" icon="fire" c="red" action=${lead.length > 5 ? (all ? 'Less' : 'All') : null} onAction=${() => { buzz(); setAll(!all); }}>${lead.slice(0, all ? 99 : 5).map((h, i) => html`<div class="row" key=${h.id}><div><b>${i + 1}. ${h.name}</b><small>done ${h.kept} of ${h.total} ${h.total === 1 ? 'day' : 'days'}, longest run ${h.best}</small><${Meter} value=${h.kept} max=${h.total} label=${h.name}/></div><span class="end">${h.streak}<small>in a row</small></span></div>`)}</${Card}>
    <${Card} half title="Habits you do on the same day" icon="link" c="gold">${pairs.length ? pairs.map(p => html`<div class="row"><div><b>${p.a} + ${p.b}</b><small>both on ${p.both} of ${p.either} days with either</small></div><span class="end">${Math.round(p.rate * 100)}%</span></div>`) : html`<p class="quiet">Shows after you do two habits on the same day 5 times.</p>`}</${Card}>`;
}

function records(data, v, completion, table) {
  const out = [], best = (label, map, f) => { let top; for (const [d, x] of map) if (x > 0 && (!top || x > top[1])) top = [d, x]; if (top) out.push([f(top[1]), label, shortDate(top[0])]); };
  best('most water in a day', v.water, x => `${num(x)} oz`); best('longest night of sleep', v.sleep, x => `${dec(x)} h`); best('most steps in a day', v.steps, x => num(x)); best('most exercise in a day', v.exercise, x => `${num(x)} min`);
  best('longest run', new Map((data.workout || []).filter(w => isRun(w) && w.miles > 0).sort((a, b) => a.miles - b.miles).map(w => [w.day, w.miles])), x => `${dec(x)} mi`);
  best('best day rating, of 100', v.rating, x => num(x)); best('most habits done in a day', v.habits, x => num(x));
  const pages = new Map(); for (const r of data.readlog || []) pages.set(r.day, (pages.get(r.day) || 0) + Math.max(0, r.to - r.from)); best('most pages read in a day', pages, x => num(x));
  const streak = [...table].sort((a, b) => b.best - a.best)[0]; if (streak?.best) out.push([streak.best, 'days, your longest habit streak', streak.name]);
  let run = 0, top = 0, end; for (const c of completion) { if (c.pct == null) continue; run = c.pct === 100 ? run + 1 : 0; if (run > top) { top = run; end = c.day; } }
  if (top) out.push([top, 'days in a row with every habit done', `ended ${shortDate(end)}`]);
  return out;
}

function Totals({ data, day }) {
  const add = (kind, f) => sum((data[kind] || []).filter(d => d.day <= day).map(f));
  const miles = add('workout', w => isRun(w) ? w.miles || 0 : 0), oz = add('water', w => w.oz || 0), slept = add('sleep', s => s.hours || 0), pages = add('readlog', r => Math.max(0, r.to - r.from)), walked = add('steps', s => s.steps || 0), mins = add('workout', w => w.minutes || 0);
  const items = [[miles / 26.2, dec, 'marathons of running', `${dec(miles)} miles`], [oz / 128, num, 'gallons of water drunk', `${num(oz)} oz`], [oz / 128 / 40, dec, 'bathtubs of water drunk', 'about 40 gallons each'], [slept / 24, dec, 'full days spent asleep', `${num(slept)} hours`], [pages / 300, dec, 'books read, by pages', `${num(pages)} pages, 300 a book`], [walked / 1576, num, 'Empire State climbs', 'your steps as stairs'], [mins / 60, num, 'hours of exercise', `${num(mins)} min`]].filter(x => x[0] >= .1);
  return items.length > 0 && html`<${Card} title="Your totals so far" icon="confetti" c="pink" cls="wide"><div class="hx-wall">${items.map(([n, f, t, s]) => html`<${Stat} v=${f(n)} t=${t} s=${s}/>`)}</div></${Card}>`;
}

function Months({ data, v, completion, day }) {
  const months = [...new Set([...trackedDays(data, day)].map(d => d.slice(0, 7)))].sort().slice(-6).reverse(); if (!months.length) return null;
  const avgIn = (map, m) => mean([...map].filter(([d]) => d.startsWith(m) && d <= day).map(x => x[1])), show = (x, f) => x == null ? '--' : f(x);
  return html`<${Card} title="Month by month" icon="chart-bar" c="blue" cls="wide"><table class="hx-table"><thead><tr>${['Month', 'Habits done', 'Sleep a night', 'Work outs', 'Miles run', 'Day rating', 'Money spent'].map(t => html`<th scope="col">${t}</th>`)}</tr></thead><tbody>${months.map(m => { const w = (data.workout || []).filter(x => x.day.startsWith(m)), pct = mean(completion.filter(c => c.day.startsWith(m) && c.day < day).map(c => c.pct));
    return html`<tr key=${m}><th scope="row">${toDate(m + '-01').toLocaleDateString('en-US', { month: 'short' })}</th><td>${show(pct, x => `${num(x)}%`)}</td><td>${show(avgIn(v.sleep, m), dec)}</td><td>${w.length}</td><td>${dec(sum(w.filter(isRun).map(x => x.miles || 0)))}</td><td>${show(avgIn(v.rating, m), num)}</td><td>${v.spending.size ? usd(spentIn(data.txn.filter(t => t.day.startsWith(m) && t.day <= day))) : '--'}</td></tr>`; })}</tbody></table></${Card}>`;
}

function Pace({ data, day, first, days }) {
  if (days < 14) return null;
  const st = startInfo(day), year = st.before ? st.start.slice(0, 4) : String(+day.slice(0, 4) + (day.slice(5) >= '12-01' ? 1 : 0)), per = n => n / (daysBetween(first, day) + 1) * 365;
  const w = (data.workout || []).filter(x => x.day <= day), sumOf = (kind, f) => sum((data[kind] || []).filter(d => d.day <= day).map(f));
  const items = [[per(w.length), 'workouts done'], [per(sum(w.filter(isRun).map(x => x.miles || 0))), 'miles run'], [per(sumOf('water', x => x.oz || 0)) / 128, 'gallons of water'], [per(sumOf('readlog', r => Math.max(0, r.to - r.from))), 'pages read'], [per((data.check || []).length), 'habits checked off']].filter(x => x[0] >= 1);
  return items.length > 0 && html`<${Card} title=${`A whole year at this pace, ${year}`} icon="trend-up" c="green" cls="wide"><div class="hx-wall">${items.map(([n, t]) => html`<${Stat} v=${num(n)} t=${t}/>`)}</div></${Card}>`;
}

function Unlocks({ v, days }) {
  const items = [['Full-year forecast', days, 14], ['Habits and your day rating', v.rating.size, 10]].filter(x => x[1] < x[2]);
  return items.length > 0 && html`<${Card} title="More stats coming" icon="lock-key" c="blue" cls="wide"><div class="hx-grid">${items.map(([t, have, need]) => html`<div><b>${t}</b><${Meter} value=${have} max=${need} label=${t}/><small>${have} of ${need} days recorded</small></div>`)}</div></${Card}>`;
}

export default function Stats() {
  useStore(); const day = dayKey(), raw = gather(), data = counted(raw, day), tracked = [...trackedDays(data, day)].sort(), days = tracked.length;
  const v = daySeries(data, day), completion = dailyCompletion(data, day, 730), table = habitTable(data, day), first = tracked[0] || day;
  const from = first > addDays(day, -59) ? first : addDays(day, -59), keys = lastDays(day, daysBetween(from, day) + 1);
  const shown = completion.slice(-365), pad = shown.length ? weekday(shown[0].day) : 0;
  const cells = [...Array.from({ length: pad }, (_, i) => ({ key: addDays(shown[0].day, i - pad), level: null })), ...shown.map(c => ({ key: c.day, level: c.pct == null ? null : c.pct / 100 }))];
  const wall = records(data, v, completion, table), st = startInfo(day);
  return html`<${Page} title="Stats" back="more" sub=${st.before ? `Practice run. Stats fully reset ${shortDate(st.start)}` : `${days} ${days === 1 ? 'day' : 'days'} of records so far`}>
    <${Balance} data=${{ ...raw, balance: list('balance') }} day=${day}/><${Facts} data=${data} day=${day}/><${Rating} v=${v} day=${day} keys=${keys}/><${GoodDay} data=${data} day=${day}/><${Trends} title="How you've been feeling"/><${Plans} data=${data}/>
    ${days > 0 && html`<${Weekdays} v=${v} completion=${completion} day=${day}/>`}<${Hours} data=${data} day=${day}/>
    ${days > 0 && cells.length > 0 && html`<${Card} title="Habits done, every day" icon="squares-four" c="gold" cls="wide"><${Heat} cells=${cells} label="Tap a square. Brighter means more done" format=${c => c.level == null ? 'No habits due' : `${Math.round(c.level * 100)}% of habits done`}/></${Card}>`}
    <${Habits} data=${data} day=${day}/>
    ${wall.length > 0 && html`<${Card} title="Records" icon="trophy" c="gold" cls="wide"><div class="hx-wall">${wall.map(([n, t, s]) => html`<${Stat} v=${n} t=${t} s=${s}/>`)}</div></${Card}>`}
    <${LifeCards}/><${Totals} data=${data} day=${day}/><${Months} data=${data} v=${v} completion=${completion} day=${day}/><${Pace} data=${data} day=${day} first=${first} days=${days}/><${Unlocks} v=${v} days=${days}/>
  </${Page}>`;
}
