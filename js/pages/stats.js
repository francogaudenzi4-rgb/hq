import { QuoteLine } from '../parts.js';
import { LifeCards, Lifts } from '../life.js';
import { duration, phoneUsage } from '../screen-logic.js';
import { html, useState, Icon, Card, Page, Bars, LineChart, Radar, Heat, Meter, Facts, Ratio, buzz, num, shortDate, dayDate } from '../ui.js';
import { get, useStore, list } from '../store.js';
import { bodyHistory } from '../report-logic.js';
import { SkillTrends, BookTrends, trendRows, Predictions } from '../trends.js';
import { dayKey, weekday, addDays, lastDays, daysBetween, toDate, sum, avg } from '../logic.js';
import { counted, findings, dailyCompletion, byWeekday, habitTable, trackedDays, daySeries, goodDays, habitPairs, finishHours, lifeBalance, isRun } from '../insights.js';
import { gather } from '../gather.js';
import { startInfo, mean } from '../data.js'; import { spentIn } from '../finance.js';

const dec = v => num(v, 1);
const usd = v => '$' + num(v);
// key, name, format
const METRICS = [['sleep', 'Sleep', v => `${dec(v)} h`], ['water', 'Water', v => `${num(v)} oz`], ['exercise', 'Exercise', v => `${num(v)} min`], ['calories', 'Calories', v => num(v)], ['rating', 'Day rating', v => num(v)], ['energy', 'Morning rest', dec], ['stress', 'Stress', dec], ['habits', 'Habits done', dec], ['spending', 'Spending', usd], ['steps', 'Steps', v => num(v)]];
const metric = key => METRICS.find(m => m[0] === key);
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const Stat = ({ v, t, s }) => html`<div class="hx-stat"><b>${v}</b><small>${t}</small>${s && html`<small>${s}</small>`}</div>`;

function Balance({ data, day }) {
  const axes = lifeBalance(data, day), [pick, set] = useState(null), cur = axes.find(a => a.label === pick) || axes[0];
  if (!cur) return null;
  const pct = x => Math.round(x * 100);
  return html`<${Card} title="Life balance, 7 days" icon="target" c="blue" cls="wide" info="Areas of your week, each out of 100. Tap one."><${Facts} items=${[[`${pct(avg(axes.map(a => a.value)))}/100`, 'overall']]}/>
    ${axes.length >= 3 && html`<${Radar} axes=${axes.map(a => ({ label: a.label, value: a.value }))} size=${250} label="Life balance, each area out of 100"/>`}
    <div class="chips hx-center" role="group" aria-label="Area">${axes.map(a => html`<button class="chip" aria-pressed=${a === cur} onClick=${() => { buzz(); set(a.label); }}>${a.label} <b>${pct(a.value)}</b></button>`)}</div>
    ${cur.parts.map(p => html`<div class="row" key=${p.label}><div><b>${p.label} ${pct(p.score)}</b><small><${Ratio} v=${p.text}/></small><${Meter} value=${p.score} max=${1} label=${p.label}/></div></div>`)}</${Card}>`;
}

function Findings({ data, day }) {
  const all = findings(data, day).filter(f => !/^(up|down)-/.test(f.id)), [skip, set] = useState(0); if (!all.length) return null;
  const start = (daysBetween('2026-01-01', day) * 3 + skip) % all.length, shown = Array.from({ length: Math.min(3, all.length) }, (_, i) => all[(start + i) % all.length]);
  return html`<${Card} title="Worth knowing" icon="sparkle" c="violet" cls="wide" action=${all.length > 3 ? 'More' : null} onAction=${() => { buzz(); set(skip + 3); }}>${shown.map(f => html`<div class="row" key=${f.id}><span class="dot"><${Icon} n=${f.icon} fill/></span><div><b>${f.text}</b><small>${f.detail}</small></div></div>`)}</${Card}>`;
}

// The yes-or-no report answers, which the trend chart cannot draw.
function Plans({ data }) {
  const am = new Map(), pm = (data.checkin || []).filter(c => c.part === 'pm'), reach = pm.filter(c => c.reached != null), items = []; let done = 0, of = 0;
  for (const c of data.checkin || []) if (c.part === 'am') am.set(c.day, c.top3?.filter(Boolean).length);
  for (const c of pm) if (c.top3Done?.length) { const planned = am.get(c.day) || c.top3Done.length; done += Math.min(planned, c.top3Done.filter(Boolean).length); of += planned; }
  if (of) items.push([`${done}/${of}`, 'plans done']);
  if (reach.length) items.push([`${reach.filter(c => c.reached === 'yes').length}/${reach.length}`, 'reached out']);
  return items.length > 0 && html`<${Card} title=${reach.length ? 'Plans and people' : 'Plans'} icon="check-circle" c="gold" cls="wide"><${Facts} items=${items}/></${Card}>`;
}

function Rating({ v, day, keys }) {
  if (!keys.some(d => v.rating.has(d))) return html`<${Card} title="Day ratings" icon="star" c="gold" cls="wide"><${LineChart} label="Day ratings" points=${[]}/></${Card}>`;
  const week = mean(lastDays(day, 7).map(d => v.rating.get(d) ?? null)), all = [...v.rating.values()];
  return html`<${Card} title="Day ratings" icon="star" c="gold" cls="wide"><${Facts} items=${[[week == null ? '--' : `${num(week)}/100`, '7-day avg'], [`${num(mean(all))}/100`, 'average'], [`${all.filter(x => x >= 60).length}/${all.length}`, '60 or more']]}/>
    <${LineChart} label="Day rating" height=${120} points=${keys.map(d => ({ x: dayDate(d), y: v.rating.get(d) ?? null }))}/></${Card}>`;
}

function GoodDay({ data, day }) {
  const all = goodDays(data, day).filter(x => Math.abs(x.diff) >= 2); if (!all.length) return null;
  const top = Math.max(1, ...all.map(x => Math.abs(x.diff)));
  return html`<${Card} title="Habits vs day rating" icon="thumbs-up" c="gold" cls="wide" info="Day rating with each one, then without.">
    ${all.slice(0, 8).map(x => html`<div class="row" key=${x.id}><div><b>${x.label}</b><small>${num(x.withIt)} vs ${num(x.without)}</small><${Meter} value=${Math.abs(x.diff)} max=${top} color=${x.diff >= 0 ? 'var(--green)' : 'var(--red)'} label=${x.label}/></div><span class=${'end ' + (x.diff >= 0 ? 'up' : 'down')}>${x.diff >= 0 ? '+' : ''}${num(x.diff)}</span></div>`)}</${Card}>`;
}

function Weekdays({ v, completion, day }) {
  const [key, set] = useState('done'), done = byWeekday(completion, day);
  const values = key === 'done' ? done : [0, 1, 2, 3, 4, 5, 6].map(i => mean([...v[key]].filter(([d]) => weekday(d) === i && d < day).map(x => x[1])));
  const have = values.filter(x => x != null), best = have.length ? values.indexOf(Math.max(...have)) : -1, f = key === 'done' ? x => `${num(x)}%` : metric(key)[2];
  return html`<${Card} half title="By weekday" icon="calendar-blank" c="blue"><div class="chips" aria-label="Measure">${[['done','Habits done (%)'],...METRICS.filter(m=>v[m[0]].size && m[0]!=='habits')].map(([id,name])=>html`<button class="chip" aria-pressed=${key===id} onClick=${()=>{buzz();set(id);}}>${name}</button>`)}</div>
    <${Bars} label="Average by weekday" format=${f} bars=${[1, 2, 3, 4, 5, 6, 0].map(i => ({ label: 'SMTWTFS'[i], full: WEEKDAYS[i], value: values[i], hi: i === best }))}/>${best < 0 && html`<p class="quiet">No full days yet</p>`}</${Card}>`;
}

function Hours({ data, day }) {
  const h = finishHours(data, day), total = sum(h); if (!total) return null;
  const order = Array.from({ length: 24 }, (_, i) => (i + 5) % 24), peak = order.reduce((a, i) => h[i] > h[a] ? i : a, order[0]), name = i => `${i % 12 || 12}${i < 12 ? 'a' : 'p'}`, clock = i => `${name(i)}m`;
  return html`<${Card} half title="Check-off times" icon="clock" c="gold"><${Bars} label="Habits checked off by hour of day" format=${x => `${num(x)} checked off`} bars=${order.map(i => ({ label: name(i), full: clock(i), value: h[i] || null, hi: i === peak }))}/></${Card}>`;
}

function Habits({ data, day }) {
  const table = habitTable(data, day).filter(h => h.total), pairs = habitPairs(data, day), [all, setAll] = useState(false); if (!table.length) return null;
  const lead = [...table].sort((a, b) => b.streak - a.streak || b.best - a.best);
  return html`<${Card} half title="Streaks" icon="fire" c="red" action=${lead.length > 5 ? (all ? 'Less' : 'All') : null} onAction=${() => { buzz(); setAll(!all); }}>${lead.slice(0, all ? 99 : 5).map((h, i) => html`<div class="row" key=${h.id}><div><b>${i + 1}. ${h.name}</b><small><${Ratio} v=${`${h.kept}/${h.total} days`}/>, best ${h.best}</small><${Meter} value=${h.kept} max=${h.total} label=${h.name}/></div><span class="end">${h.streak}<small>streak</small></span></div>`)}</${Card}>
    <${Card} half title="Done together" icon="link" c="gold">${pairs.length ? pairs.map(p => html`<div class="row"><div><b>${p.a} + ${p.b}</b><small><${Ratio} v=${`${p.both}/${p.either} days`}/></small></div><span class="end">${Math.round(p.rate * 100)}%</span></div>`) : html`<p class="quiet">After 5 shared days.</p>`}</${Card}>`;
}

function records(data, v, completion, table) {
  const out = [], best = (label, map, f) => { let top; for (const [d, x] of map) if (x > 0 && (!top || x > top[1])) top = [d, x]; if (top) out.push([f(top[1]), label, shortDate(top[0])]); };
  best('most water', v.water, x => `${num(x)} oz`); best('longest sleep', v.sleep, x => `${dec(x)} h`); best('most steps', v.steps, x => num(x)); best('most exercise', v.exercise, x => `${num(x)} min`);
  best('longest run', new Map((data.workout || []).filter(w => isRun(w) && w.miles > 0).sort((a, b) => a.miles - b.miles).map(w => [w.day, w.miles])), x => `${dec(x)} mi`);
  best('best day', v.rating, x => num(x)); best('most habits', v.habits, x => num(x));
  const pages = new Map(); for (const r of data.readlog || []) pages.set(r.day, (pages.get(r.day) || 0) + Math.max(0, r.to - r.from)); best('most pages', pages, x => num(x));
  const streak = [...table].sort((a, b) => b.best - a.best)[0]; if (streak?.best) out.push([streak.best, 'day streak', streak.name]);
  let run = 0, top = 0, end; for (const c of completion) { if (c.pct == null) continue; run = c.pct === 100 ? run + 1 : 0; if (run > top) { top = run; end = c.day; } }
  if (top) out.push([top, 'days in a row with all habits done', shortDate(end)]);
  return out;
}

function Totals({ data, day }) {
  const add = (kind, f) => sum((data[kind] || []).filter(d => d.day <= day).map(f));
  const miles = add('workout', w => isRun(w) ? w.miles || 0 : 0), oz = add('water', w => w.oz || 0), slept = add('sleep', s => s.hours || 0), pages = add('readlog', r => Math.max(0, r.to - r.from)), walked = add('steps', s => s.steps || 0), mins = add('workout', w => w.minutes || 0);
  const items = [[miles / 26.2, dec, 'marathons', `${dec(miles)} mi`], [oz / 128, num, 'gallons of water', `${num(oz)} oz`], [slept / 24, dec, 'days asleep', `${num(slept)} h`], [pages / 300, dec, 'books of pages', `${num(pages)} pages`], [walked / 1576, num, 'Empire State climbs'], [mins / 60, num, 'exercise hours', `${num(mins)} min`]].filter(x => x[0] >= .1);
  return items.length > 0 && html`<${Card} title="Totals" icon="confetti" c="pink" cls="wide"><div class="hx-wall">${items.map(([n, f, t, s]) => html`<${Stat} v=${f(n)} t=${t} s=${s}/>`)}</div></${Card}>`;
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
  const items = [[per(w.length), 'workouts'], [per(sum(w.filter(isRun).map(x => x.miles || 0))), 'miles'], [per(sumOf('water', x => x.oz || 0)) / 128, 'gallons'], [per(sumOf('readlog', r => Math.max(0, r.to - r.from))), 'pages'], [per((data.check || []).length), 'habits']].filter(x => x[0] >= 1);
  return items.length > 0 && html`<${Card} title=${`Pace for ${year}`} icon="trend-up" c="green" cls="wide"><div class="hx-wall">${items.map(([n, t]) => html`<${Stat} v=${num(n)} t=${t}/>`)}</div></${Card}>`;
}

function Unlocks({ v, days }) {
  const items = [['Year pace', days, 14], ['Habits vs rating', v.rating.size, 10]].filter(x => x[1] < x[2]);
  return items.length > 0 && html`<${Card} title="Coming soon" icon="lock-key" c="blue" cls="wide"><div class="hx-grid">${items.map(([t, have, need]) => html`<div><b>${t}</b><${Meter} value=${have} max=${need} label=${t}/><small><${Ratio} v=${`${have}/${need} days`}/></small></div>`)}</div></${Card}>`;
}

export default function Stats() {
  useStore(); const day = dayKey(), raw = gather(), data = counted(raw, day), tracked = [...trackedDays(data, day)].sort(), days = tracked.length;
  const v = daySeries(data, day), completion = dailyCompletion(data, day, 730), table = habitTable(data, day), first = tracked[0] || day;
  const from = first > addDays(day, -59) ? first : addDays(day, -59), keys = lastDays(day, daysBetween(from, day) + 1);
  const shown = completion.slice(-365), pad = shown.length ? weekday(shown[0].day) : 0;
  const cells = [...Array.from({ length: pad }, (_, i) => ({ key: addDays(shown[0].day, i - pad), level: null })), ...shown.map(c => ({ key: c.day, level: c.pct == null ? null : c.pct / 100 }))];
  const issues = bodyHistory(data.checkin), active = issues.filter(x => x.points.at(-1).rating != null).length;
  const auto=phoneUsage(list('phoneEvents'),list('visitFix'));
  const wall = records(data, v, completion, table), st = startInfo(day);
  const ratings = trendRows(null, [], "Report answers", "violet", 10);
  return html`<${Page} title="Stats" back="more" sub=${st.before ? `Resets ${shortDate(st.start)}` : `${days} ${days === 1 ? 'day' : 'days'} recorded`}>
    <${Balance} data=${{ ...raw, balance: list('balance') }} day=${day}/><${Predictions}/>${ratings[0]}<${Findings} data=${data} day=${day}/><${Rating} v=${v} day=${day} keys=${keys}/><${Lifts} checkins=${data.checkin}/>${ratings[1]}<${GoodDay} data=${data} day=${day}/>
    ${days > 0 && cells.length > 0 && html`<${Card} title="Habits, daily" icon="squares-four" c="gold" cls="wide"><${Heat} cells=${cells} label="Brighter: more done" format=${c => c.level == null ? 'No habits due' : `${Math.round(c.level * 100)}% of habits done`}/></${Card}>`}
    ${ratings[2]}<${Card} title=${auto.size?'Screen Time · 7 days incl. estimates':'Screen Time · 7 days'} icon="device-mobile" c="cyan" to="screen" action="Details">
      <${Bars} label="Daily phone use" format=${duration} bars=${lastDays(day,7).map(d=>({label:dayDate(d).slice(0,3),full:dayDate(d),value:get('screen:'+d)?.minutes??auto.get(d)?.minutes??null,hi:d===day}))}/>
    </${Card}>
    ${ratings[3]}<${Habits} data=${data} day=${day}/><${BookTrends}/><${SkillTrends}/>${ratings[4]}
    ${issues.length > 0 && html`<${Card} title="Body check-ins" icon="heartbeat" c="lime" to="health"><${Facts} items=${[[active, "Active"], [issues.length - active, "Gone"]]}/></${Card}>`}
    ${days > 0 && html`<${Weekdays} v=${v} completion=${completion} day=${day}/>`}${ratings[5]}<${Hours} data=${data} day=${day}/><${Plans} data=${data}/>
    ${wall.length > 0 && html`<${Card} title="Records" icon="trophy" c="gold" cls="wide"><div class="hx-wall">${wall.map(([n, t, s]) => html`<${Stat} v=${n} t=${t} s=${s}/>`)}</div></${Card}>`}
    ${ratings[6]}<${LifeCards}/><${Totals} data=${data} day=${day}/>${ratings[7]}<${Months} data=${data} v=${v} completion=${completion} day=${day}/><${Pace} data=${data} day=${day} first=${first} days=${days}/>${ratings[8]}<${Unlocks} v=${v} days=${days}/>
  ${ratings[9]}<${QuoteLine} place="stats"/></${Page}>`;
}
