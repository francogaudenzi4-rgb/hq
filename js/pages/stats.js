import { LifeCards } from '../life.js';
import { html, useState, Icon, Card, Page, Bars, LineChart, Radar, Scatter, Heat, Meter, buzz, num, shortDate } from '../ui.js';
import { useStore } from '../store.js';
import { dayKey, weekday, addDays, lastDays, daysBetween, toDate, sum, avg } from '../logic.js';
import { counted, findings, dailyCompletion, byWeekday, habitTable, trackedDays, daySeries, goodDays, habitPairs, finishHours, lifeBalance, isRun } from '../insights.js';
import { gather } from '../gather.js';
import { startInfo, mean, dayColor } from '../data.js'; import { spentIn } from '../finance.js';

const dec = v => num(v, 1);
const usd = v => '$' + num(v);
// key, name, format
const METRICS = [['sleep', 'Sleep', v => `${dec(v)} h`], ['water', 'Water', v => `${num(v)} oz`], ['exercise', 'Exercise', v => `${num(v)} min`], ['calories', 'Calories', v => num(v)], ['rating', 'Day rating', v => num(v)], ['energy', 'Energy', dec], ['stress', 'Stress', dec], ['habits', 'Habits done', dec], ['spending', 'Spending', usd], ['steps', 'Steps', v => num(v)]];
const metric = key => METRICS.find(m => m[0] === key);
const Stat = ({ v, t, s }) => html`<div class="hx-stat"><b>${v}</b><small>${t}</small>${s && html`<small>${s}</small>`}</div>`;
const Pick = ({ label, value, onChange, have }) => html`<label class="hx-pick"><small>${label}</small><select value=${value} onChange=${e => { buzz(); onChange(e.target.value); }}>${METRICS.filter(m => have[m[0]].size).map(m => html`<option value=${m[0]} selected=${m[0] === value}>${m[1]}</option>`)}</select></label>`;

function Balance({ data, day }) {
  const axes = lifeBalance(data, day), [pick, set] = useState(null), cur = axes.find(a => a.label === pick) || axes[0];
  if (!cur) return null;
  const score = k => Math.round(avg(axes.map(a => a[k]).filter(v => v != null)) * 100), was = axes.every(a => a.was != null);
  return html`<${Card} title="Life balance" icon="target" c="blue" cls="wide"><div class="hx-stats"><${Stat} v=${score('value')} t="overall, of 100"/><${Stat} v=${was ? score('was') : '--'} t="last week (dashed)"/><${Stat} v=${axes.length} t="areas with data"/></div>
    ${axes.length >= 3 && html`<${Radar} axes=${axes.map(a => ({ label: a.label, value: a.value, was: was ? a.was : null }))} size=${250} label="Life balance, this week against last week"/>`}
    <div class="chips hx-center" role="group" aria-label="Area">${axes.map(a => html`<button class="chip" aria-pressed=${a === cur} onClick=${() => { buzz(); set(a.label); }}>${a.label} <b>${Math.round(a.value * 100)}</b></button>`)}</div>
    ${cur.parts.map(p => html`<div class="row"><div><b>${p.label}</b><small>${p.how}</small><${Meter} value=${p.a || 0} max=${1} label=${p.label}/></div><span class="end">${p.text}${p.a != null && p.b != null && html`<small class=${p.a >= p.b ? 'up' : 'down'}>${p.a >= p.b ? '+' : ''}${Math.round((p.a - p.b) * 100)}</small>`}</span></div>`)}</${Card}>`;
}

function Facts({ data, day }) {
  const all = findings(data, day), [skip, set] = useState(0); if (!all.length) return null;
  const start = (daysBetween('2026-01-01', day) * 3 + skip) % all.length, shown = Array.from({ length: Math.min(3, all.length) }, (_, i) => all[(start + i) % all.length]);
  return html`<${Card} title="Worth knowing today" icon="sparkle" c="violet" cls="wide" action=${all.length > 3 ? 'More' : null} onAction=${() => { buzz(); set(skip + 3); }}>${shown.map(f => html`<div class="row" key=${f.id}><span class="dot"><${Icon} n=${f.icon} fill/></span><div><b>${f.text}</b><small>${f.detail}</small></div></div>`)}</${Card}>`;
}

function Rating({ v, day, keys }) {
  const values = keys.map(d => v.rating.get(d) ?? null); if (!values.some(x => x != null)) return null;
  const week = mean(lastDays(day, 7).map(d => v.rating.get(d) ?? null)), prior = mean(lastDays(addDays(day, -7), 7).map(d => v.rating.get(d) ?? null)), all = [...v.rating.values()];
  return html`<${Card} title="How your days go" icon="star" c="gold" cls="wide"><div class="hx-stats"><${Stat} v=${week == null ? '--' : num(week)} t="this week"/><${Stat} v=${prior == null ? '--' : num(prior)} t="last week"/><${Stat} v=${num(mean(all))} t="all time"/><${Stat} v=${all.filter(x => x >= 60).length} t=${`good days of ${all.length}`}/></div>
    <${LineChart} label="Day rating, dashed line is the 7 day average" height=${120} points=${keys.map((d, i) => ({ x: shortDate(d), y: values[i] }))} compare=${keys.map(d => mean(lastDays(d, 7).map(x => v.rating.get(x) ?? null)))}/>
    <div class="hx-colors">${keys.slice(-28).map(d => html`<i title=${shortDate(d)} style=${`background:${dayColor(v.rating.get(d))}`}></i>`)}</div></${Card}>`;
}

function GoodDay({ data, day }) {
  const all = goodDays(data, day); if (!all.length) return null;
  const top = Math.max(1, ...all.map(x => Math.abs(x.diff)));
  return html`<${Card} title="What goes with a good day" icon="thumbs-up" c="gold" cls="wide"><p class="quiet">Night rating on days when you did it, against days without.</p>
    ${all.slice(0, 8).map(x => html`<div class="row" key=${x.id}><div><b>${x.label}</b><small>${num(x.withIt)} on days when you did, ${num(x.without)} without, ${x.n} days</small><${Meter} value=${Math.abs(x.diff)} max=${top} color=${x.diff >= 0 ? 'var(--green)' : 'var(--red)'} label=${x.label}/></div><span class=${'end ' + (x.diff >= 0 ? 'up' : 'down')}>${x.diff >= 0 ? '+' : ''}${num(x.diff)}</span></div>`)}</${Card}>`;
}

function Compare({ v }) {
  const have = METRICS.filter(m => v[m[0]].size), [x, setX] = useState('sleep'), [y, setY] = useState('rating'); if (have.length < 2) return null;
  const a = v[x].size ? x : have[0][0], b = v[y].size ? y : have[1][0];
  const points = [...v[a]].filter(([d]) => v[b].has(d)).sort().slice(-180).map(([d, n]) => ({ x: n, y: v[b].get(d), label: shortDate(d) }));
  return html`<${Card} title="Compare two things" icon="chart-line" c="blue" cls="wide"><div class="split"><${Pick} label="Across" value=${a} onChange=${setX} have=${v}/><${Pick} label="Up" value=${b} onChange=${setY} have=${v}/></div>
    <${Scatter} points=${points} xLabel=${metric(a)[1]} yLabel=${metric(b)[1]} fx=${metric(a)[2]} fy=${metric(b)[2]} height=${150} label=${`${metric(b)[1]} against ${metric(a)[1]}`}/><p class="quiet">${points.length} days with both. A pattern is not a cause.</p></${Card}>`;
}

function Weekdays({ v, completion, day }) {
  const [key, set] = useState('done'), done = byWeekday(completion, day);
  const values = key === 'done' ? done : [0, 1, 2, 3, 4, 5, 6].map(i => mean([...v[key]].filter(([d]) => weekday(d) === i && d < day).map(x => x[1])));
  const have = values.filter(x => x != null), best = have.length ? values.indexOf(Math.max(...have)) : -1, f = key === 'done' ? x => `${num(x)}%` : metric(key)[2];
  return html`<${Card} half title="By weekday" icon="calendar-blank" c="blue"><select class="hx-select" aria-label="Measure" value=${key} onChange=${e => { buzz(); set(e.target.value); }}><option value="done">Habits %</option>${METRICS.filter(m => v[m[0]].size && m[0] !== 'habits').map(m => html`<option value=${m[0]}>${m[1]}</option>`)}</select>
    <${Bars} label="Average by weekday" format=${f} bars=${[1, 2, 3, 4, 5, 6, 0].map(i => ({ label: 'SMTWTFS'[i], value: values[i], hi: i === best }))}/><p class="quiet">${best < 0 ? 'No full days yet' : `${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][best]} is highest`}</p></${Card}>`;
}

function Hours({ data, day }) {
  const h = finishHours(data, day), total = sum(h); if (!total) return null;
  const order = Array.from({ length: 24 }, (_, i) => (i + 5) % 24), peak = order.reduce((a, i) => h[i] > h[a] ? i : a, order[0]), name = i => `${i % 12 || 12}${i < 12 ? 'a' : 'p'}`;
  return html`<${Card} half title="When you finish" icon="clock" c="gold"><${Bars} label="Habits ticked by hour of day" format=${x => `${num(x)} ticks`} bars=${order.map(i => ({ label: name(i), value: h[i] || null, hi: i === peak }))}/><p class="quiet">Busiest around ${name(peak)}m</p></${Card}>`;
}

function Habits({ data, day }) {
  const table = habitTable(data, day).filter(h => h.total), pairs = habitPairs(data, day), [all, setAll] = useState(false); if (!table.length) return null;
  const lead = [...table].sort((a, b) => b.streak - a.streak || b.best - a.best);
  return html`<${Card} half title="Streak leaders" icon="fire" c="red" action=${lead.length > 5 ? (all ? 'Less' : 'All') : null} onAction=${() => { buzz(); setAll(!all); }}>${lead.slice(0, all ? 99 : 5).map((h, i) => html`<div class="row" key=${h.id}><div><b>${i + 1}. ${h.name}</b><small>kept ${h.kept} of ${h.total}, best ${h.best}</small><${Meter} value=${h.kept} max=${h.total} label=${h.name}/></div><span class="end">${h.streak}</span></div>`)}</${Card}>
    <${Card} half title="Done together" icon="link" c="gold">${pairs.length ? pairs.map(p => html`<div class="row"><div><b>${p.a} + ${p.b}</b><small>${p.both} of ${p.either} days</small></div><span class="end">${Math.round(p.rate * 100)}%</span></div>`) : html`<p class="quiet">Pairs show after 5 days of doing two habits together.</p>`}</${Card}>`;
}

function records(data, v, completion, table) {
  const out = [], best = (label, map, f) => { let top; for (const [d, x] of map) if (x > 0 && (!top || x > top[1])) top = [d, x]; if (top) out.push([f(top[1]), label, shortDate(top[0])]); };
  best('most water', v.water, x => `${num(x)} oz`); best('longest sleep', v.sleep, x => `${dec(x)} h`); best('most steps', v.steps, x => num(x)); best('most exercise', v.exercise, x => `${num(x)} min`);
  best('longest run', new Map((data.workout || []).filter(w => isRun(w) && w.miles > 0).sort((a, b) => a.miles - b.miles).map(w => [w.day, w.miles])), x => `${dec(x)} mi`);
  best('best day rating', v.rating, x => num(x)); best('most habits', v.habits, x => num(x));
  const pages = new Map(); for (const r of data.readlog || []) pages.set(r.day, (pages.get(r.day) || 0) + Math.max(0, r.to - r.from)); best('most pages', pages, x => num(x));
  const streak = [...table].sort((a, b) => b.best - a.best)[0]; if (streak?.best) out.push([streak.best, 'longest streak', streak.name]);
  let run = 0, top = 0, end; for (const c of completion) { if (c.pct == null) continue; run = c.pct === 100 ? run + 1 : 0; if (run > top) { top = run; end = c.day; } }
  if (top) out.push([top, 'perfect days in a row', `to ${shortDate(end)}`]);
  return out;
}

function Totals({ data, day }) {
  const add = (kind, f) => sum((data[kind] || []).filter(d => d.day <= day).map(f));
  const miles = add('workout', w => isRun(w) ? w.miles || 0 : 0), oz = add('water', w => w.oz || 0), slept = add('sleep', s => s.hours || 0), pages = add('readlog', r => Math.max(0, r.to - r.from)), walked = add('steps', s => s.steps || 0), mins = add('workout', w => w.minutes || 0);
  const items = [[miles / 26.2, dec, 'marathons run', `${dec(miles)} miles`], [oz / 128, num, 'gallons drunk', `${num(oz)} oz`], [oz / 128 / 40, dec, 'bathtubs of water', 'about 40 gallons each'], [slept / 24, dec, 'full days asleep', `${num(slept)} hours`], [pages / 300, dec, 'books of pages', `${num(pages)} pages`], [walked / 1576, num, 'Empire State climbs', 'your steps as stairs'], [mins / 120, num, 'movies of exercise', `${num(mins)} min`]].filter(x => x[0] >= .1);
  return items.length > 0 && html`<${Card} title="Your totals, roughly" icon="confetti" c="pink" cls="wide"><div class="hx-wall">${items.map(([n, f, t, s]) => html`<${Stat} v=${f(n)} t=${t} s=${s}/>`)}</div></${Card}>`;
}

function Months({ data, v, completion, day }) {
  const months = [...new Set([...trackedDays(data, day)].map(d => d.slice(0, 7)))].sort().slice(-6).reverse(); if (!months.length) return null;
  const avgIn = (map, m) => mean([...map].filter(([d]) => d.startsWith(m) && d <= day).map(x => x[1])), show = (x, f) => x == null ? '--' : f(x);
  return html`<${Card} title="Month by month" icon="chart-bar" c="blue" cls="wide"><table class="hx-table"><thead><tr>${['Month', 'Habits', 'Sleep', 'Workouts', 'Miles', 'Rating', 'Spent'].map(t => html`<th scope="col">${t}</th>`)}</tr></thead><tbody>${months.map(m => { const w = (data.workout || []).filter(x => x.day.startsWith(m)), pct = mean(completion.filter(c => c.day.startsWith(m) && c.day < day).map(c => c.pct));
    return html`<tr key=${m}><th scope="row">${toDate(m + '-01').toLocaleDateString('en-US', { month: 'short' })}</th><td>${show(pct, x => `${num(x)}%`)}</td><td>${show(avgIn(v.sleep, m), dec)}</td><td>${w.length}</td><td>${dec(sum(w.filter(isRun).map(x => x.miles || 0)))}</td><td>${show(avgIn(v.rating, m), num)}</td><td>${v.spending.size ? usd(spentIn(data.txn.filter(t => t.day.startsWith(m) && t.day <= day))) : '--'}</td></tr>`; })}</tbody></table></${Card}>`;
}

function Pace({ data, day, first, days }) {
  if (days < 14) return null;
  const st = startInfo(day), year = st.before ? st.start.slice(0, 4) : String(+day.slice(0, 4) + (day.slice(5) >= '12-01' ? 1 : 0)), per = n => n / (daysBetween(first, day) + 1) * 365;
  const w = (data.workout || []).filter(x => x.day <= day), sumOf = (kind, f) => sum((data[kind] || []).filter(d => d.day <= day).map(f));
  const items = [[per(w.length), 'workouts'], [per(sum(w.filter(isRun).map(x => x.miles || 0))), 'miles run'], [per(sumOf('water', x => x.oz || 0)) / 128, 'gallons of water'], [per(sumOf('readlog', r => Math.max(0, r.to - r.from))), 'pages read'], [per((data.check || []).length), 'habits ticked'], [per((data.contact || []).length), 'check-ins with people']].filter(x => x[0] >= 1);
  return items.length > 0 && html`<${Card} title=${`At this pace, in ${year}`} icon="trend-up" c="green" cls="wide"><div class="hx-wall">${items.map(([n, t]) => html`<${Stat} v=${num(n)} t=${t}/>`)}</div></${Card}>`;
}

function Unlocks({ v, days }) {
  const items = [['Records', days, 7], ['Comparisons', days, 14], ['Year projections', days, 14], ['Weekday patterns', days, 35], ['What makes a good day', v.rating.size, 10], ['Two-thing charts', Math.max(v.sleep.size, v.water.size), 5]].filter(x => x[1] < x[2]);
  return items.length > 0 && html`<${Card} title="Unlocks next" icon="lock-key" c="blue" cls="wide"><div class="hx-grid">${items.map(([t, have, need]) => html`<div><b>${t}</b><${Meter} value=${have} max=${need} label=${t}/><small>${have} of ${need} days</small></div>`)}</div></${Card}>`;
}

export default function Stats() {
  useStore(); const day = dayKey(), raw = gather(), data = counted(raw, day), tracked = [...trackedDays(data, day)].sort(), days = tracked.length;
  const v = daySeries(data, day), completion = dailyCompletion(data, day, 730), table = habitTable(data, day), first = tracked[0] || day;
  const from = first > addDays(day, -59) ? first : addDays(day, -59), keys = lastDays(day, daysBetween(from, day) + 1);
  const shown = completion.slice(-365), pad = shown.length ? weekday(shown[0].day) : 0;
  const cells = [...Array.from({ length: pad }, (_, i) => ({ key: addDays(shown[0].day, i - pad), level: null })), ...shown.map(c => ({ key: c.day, level: c.pct == null ? null : c.pct / 100 }))];
  const wall = records(data, v, completion, table), st = startInfo(day);
  return html`<${Page} title="Stats" back="more" sub=${st.before ? `Trial run: counting starts ${shortDate(st.start)}` : `${days} ${days === 1 ? 'day' : 'days'} tracked`}>
    <${Balance} data=${data} day=${day}/><${Facts} data=${data} day=${day}/><${Rating} v=${v} day=${day} keys=${keys}/><${GoodDay} data=${data} day=${day}/><${Compare} v=${v}/>
    ${days > 0 && html`<${Weekdays} v=${v} completion=${completion} day=${day}/>`}<${Hours} data=${data} day=${day}/>
    ${days > 0 && cells.length > 0 && html`<${Card} title="Every day so far" icon="squares-four" c="gold" cls="wide"><${Heat} cells=${cells} label="Habit completion, brighter means more done"/></${Card}>`}
    <${Habits} data=${data} day=${day}/>
    ${wall.length > 0 && html`<${Card} title="Records" icon="trophy" c="gold" cls="wide"><div class="hx-wall">${wall.map(([n, t, s]) => html`<${Stat} v=${n} t=${t} s=${s}/>`)}</div></${Card}>`}
    <${LifeCards}/><${Totals} data=${data} day=${day}/><${Months} data=${data} v=${v} completion=${completion} day=${day}/><${Pace} data=${data} day=${day} first=${first} days=${days}/><${Unlocks} v=${v} days=${days}/>
  </${Page}>`;
}
