import { html, Ratio, useState, Icon, Card, Sheet, Page, Field, Seg, Bars, LineChart, Donut, Rings, Heat, Gauge, Count, Meter, Facts, useEditing, toast, buzz, burst, num, shortDate, dayDate, go } from '../ui.js';
import { useStore, list, get, healthReading, add, put, patch, remove, settings, saveSettings, syncedOldest } from '../store.js';
import { keyOf, dayKey, addDays, lastDays, toDate, sum } from '../logic.js';
import { findings, weekStart, isRun, predict5k, weightTrend, sleepDebt } from '../insights.js';
import { practiceHistory, bodyHistory } from '../report-logic.js';
import { trendRows } from '../trends.js';
import { gather } from '../gather.js'; import { logWater } from '../log.js'; import { QuoteLine, Bottle } from '../parts.js';
import { startInfo, scoreOf, mean, minutes } from '../data.js';

const letter = d => toDate(d).toLocaleDateString('en-US', { weekday: 'narrow' });
const hm = h => { const m = Math.round(h * 60); return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`; };
const clock = min => { const m = ((Math.round(min) % 1440) + 1440) % 1440, h = Math.floor(m / 60); return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
const time = iso => { const t = new Date(iso); return clock(t.getHours() * 60 + t.getMinutes()); };
const dec = v => num(v, 1);
const k = v => v >= 1000 ? `${dec(v / 1000)}k` : num(v);
const pace = s => { const t = Math.round(s); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const byDay = docs => new Map(docs.map(d => [d.day, d]));
const total = (docs, val) => { const m = new Map(); for (const d of docs) { const v = val(d); if (v != null) m.set(d.day, (m.get(d.day) || 0) + v); } return m; };
// The store already hides everything from before the start day once it arrives.
const rows = (kind, day) => list(kind).filter(d => d.day <= day);
const newest = docs => [...docs].sort((a, b) => a.day < b.day ? 1 : a.day > b.day ? -1 : (a.start || '') < (b.start || '') ? 1 : -1);
const del = (id, text) => { const undo = remove(id); buzz(); toast(text, undo); };
const bars = (keys, val, day, color) => keys.map(d => ({ label: letter(d), full: dayDate(d), value: val(d), hi: d === day, color }));
const TYPES = [[/run/i, 'person-simple-run', 'var(--lime)'], [/tennis/i, 'tennis-ball', 'var(--gold)'], [/basket/i, 'basketball', 'var(--orange)'], [/weight|strength/i, 'barbell', 'var(--violet)'], [/golf/i, 'golf', 'var(--green)'], [/walk|hik/i, 'person-simple-walk', 'var(--cyan)'], [/bik|cycl/i, 'bicycle', 'var(--pink)']];
const typeOf = t => TYPES.find(([re]) => re.test(t)) || [null, 'lightning', 'var(--blue)'];
const Stat = ({ v, t }) => html`<div class="hx-stat"><b>${v}</b><small>${t}</small></div>`;
const stepGoal = () => settings().stepGoal || 10000;
/** A goal where it is shown: tap it to change it, no edit mode. */
const Goal = ({ k, onGoal, children, cls = '' }) => html`<button type="button" class=${'hx-goal ' + cls} onClick=${() => { buzz(); onGoal(k); }}>${children}</button>`;

/** Steps, calories, water and sleep against their goals. */
function Summary({ day, oz, hours, onGoal }) {
  const s = settings(), steps = get('steps:' + day)?.steps ?? null, cal = get('nutrition:' + keyOf(new Date()))?.calories ?? null;
  const goals = [['Steps', steps, stepGoal(), 'var(--red)', '', 'stepGoal'], ['Calories', cal, s.calorieGoal, 'var(--orange)', ' cal', 'calorieGoal'], ['Water', oz, s.waterGoal, 'var(--cyan)', ' oz', 'waterGoal'], ['Sleep', hours, 8, 'var(--violet)', ' h', null]].filter(g => g[2]);
  return html`<section class="card wide"><header class="card-h"><${Icon} n="target" fill size=${15}/><h2>Today</h2></header><div class="hx-sum"><${Rings} size=${104} rings=${goals.map(([label, value, max, color]) => ({ label, value: value || 0, max, color }))}/>
    <div>${goals.map(([t, v, max, color, unit, key]) => { const text = `${v == null ? '--' : num(v, 1)}/${num(max)}${unit}`; return html`<div><small style=${`color:${color}`}>${t}</small>${key ? html`<${Goal} k=${key} onGoal=${onGoal}><${Ratio} v=${text}/></${Goal}>` : html`<b><${Ratio} v=${text}/></b>`}</div>`; })}</div></div></section>`;
}

function Water({ day, onGoal }) {
  const [oz, set] = useState(''), goal = settings().waterGoal, btns = list('waterbtn').sort((a, b) => a.order - b.order);
  const today = list('water').filter(w => w.day === day).sort((a, b) => a.at < b.at ? 1 : -1), have = sum(today.map(w => w.oz)), left = goal - have;
  return html`<${Card} title="Water" icon="drop" c="cyan" cls="wide"><div class="hx-water"><${Bottle} pct=${have / (goal || 1)} w=${74} h=${124}/>
      <div><div class="big"><${Count} value=${have}/><small><${Goal} k="waterGoal" onGoal=${onGoal}><i class="slash">/</i>${num(goal)} oz</${Goal}></small></div>
        <div class="hx-quick">${btns.map(b => html`<button key=${b.id} onClick=${e => { logWater(b.oz, b.name); burst(e.currentTarget, 'var(--cyan)'); }}><${Icon} n=${b.icon || 'drop'} fill size=${17}/><span>${b.name}<small>+${b.oz} oz</small></span></button>`)}</div></div></div>
    <form class="hx-add" onSubmit=${e => { e.preventDefault(); if (+oz > 0) { logWater(+oz); set(''); } }}><input type="number" inputmode="decimal" min="1" max="200" step="any" placeholder="Other oz" aria-label="Other amount in ounces" value=${oz} onInput=${e => set(e.target.value)}/><button class="btn tint" disabled=${!(+oz > 0)}>Add</button></form>
    ${today.length > 0 && html`<div class="hx-pills">${today.map(w => html`<button key=${w.id} aria-label=${`Remove ${w.oz} oz${w.at ? ` at ${time(w.at)}` : ''}`} onClick=${() => del(w.id, `Removed ${w.oz} oz`)}><b>${num(w.oz)} oz</b>${w.at && html` <small>${time(w.at).slice(0, -3)}</small>`} <${Icon} n="x" size=${10}/></button>`)}</div>`}</${Card}>`;
}

function WaterCharts({ day }) {
  const all = rows('water', day), by = total(all, w => w.oz), goal = settings().waterGoal;
  const recent = all.filter(w => w.at && w.day > addDays(day, -30)), n = new Set(recent.map(w => w.day)).size || 1, hours = Array(24).fill(0);
  for (const w of recent) hours[new Date(w.at).getHours()] += w.oz / n;
  const order = Array.from({ length: 21 }, (_, i) => (i + 6) % 24), peak = order.reduce((a, h) => hours[h] > hours[a] ? h : a, order[0]), hr = h => `${h % 12 || 12}${h < 12 ? 'a' : 'p'}`;
  const keys = lastDays(day, 14), hit = keys.filter(d => by.get(d) >= goal).length, avg = mean(keys.map(d => by.get(d) ?? null));
  return html`<${Card} half title="Drinking hours" icon="clock" c="cyan"><${Bars} label="Average ounces by hour of day, last 30 days" format=${v => `${num(v, 1)} oz`} bars=${order.map(h => ({ label: hr(h), value: hours[h] || null, hi: h === peak && hours[h] > 0 }))}/>${recent.length > 0 && html`<${Facts} items=${[[`${hr(peak)}m`, 'peak, 30 days']]}/>`}</${Card}>
    <${Card} half title="Water, 14 days" icon="chart-bar" c="cyan"><${Bars} label="Ounces of water over 14 days" format=${v => `${num(v)} oz`} goal=${goal} bars=${bars(keys, d => by.get(d) ?? null, day)}/>${avg != null && html`<${Facts} items=${[[`${num(avg)} oz`, 'avg'], [`${hit}/${keys.filter(d => by.get(d) != null).length}`, 'goals hit']]}/>`}</${Card}>`;
}

const STAGES = [['deep', 'Deep', '#6d5ce0'], ['core', 'Core', '#a48bff'], ['rem', 'REM', '#d9ceff'], ['awake', 'Awake', '#66759c']];
function Sleep({ day }) {
  const [stage, setStage] = useState(null), all = rows('sleep', day), by = byDay(all), s = byDay(list('sleep')).get(day);
  const hours = new Map(rows('checkin', day).filter(c => c.part === 'am' && c.hours).map(c => [c.day, c.hours])); for (const x of all) if (x.hours) hours.set(x.day, x.hours);
  const now = s?.hours ?? hours.get(day), score = scoreOf(s), keys = lastDays(day, 14);
  const parts = s && (s.deep || s.rem || s.core) ? STAGES.map(([key, t, color]) => ({ t, color, h: key === 'awake' ? (s.awakeMin || 0) / 60 : s[key] || 0 })) : [];
  const cur = parts.find(p => p.t === stage), inBed = sum(parts.map(p => p.h));
  // Night chart: each bar floats from bedtime to wake time, measured from 8 pm.
  const nights = keys.map(d => { const x = by.get(d); if (!x?.bed || !x?.wake) return { d }; const t = new Date(x.bed); let start = (t.getHours() * 60 + t.getMinutes() - 1200 + 1440) % 1440; if (start > 960) start = 0; return { d, start, len: (new Date(x.wake) - t) / 60000, bed: x.bed, wake: x.wake }; });
  const timed = nights.filter(n => n.len > 0), bedAvg = mean(timed.map(n => n.start)), wakeAvg = mean(timed.map(n => n.start + n.len));
  const steady = timed.length >= 5 ? Math.round(timed.filter(n => Math.abs(n.start - bedAvg) <= 30).length / timed.length * 100) : null, debt = sleepDebt(hours, day), avg = mean(keys.map(d => hours.get(d) ?? null));
  return html`<${Card} title="Sleep" icon="moon-stars" c="violet" cls="wide" info="The sleep score out of 100 is an estimate from your hours and sleep stages.">
      <div class="hx-head"><div><div class="big">${now != null ? dec(now) : '--'}<small> h last night</small></div>${avg != null && html`<${Facts} items=${[[`${dec(avg)} h`, '14-night avg']]}/>`}</div>
        ${score != null && html`<${Gauge} value=${score} size=${96} label="Sleep score out of 100, our estimate"><b>${score}</b><span>score</span></${Gauge}>`}</div>
      ${parts.length > 0 && html`<div class="stages">${parts.map(p => html`<button aria-label=${`${p.t} ${hm(p.h)}`} aria-pressed=${p.t === stage} style=${`flex:${p.h};background:${p.color}`} onClick=${() => { buzz(); setStage(p.t === stage ? null : p.t); }}></button>`)}</div>
        <${Facts} items=${parts.map(p => [p === cur ? `${Math.round(p.h / inBed * 100)}%` : hm(p.h), p.t])}/>`}
      <${Bars} label="Hours slept over 14 nights, by stage, line at 8 hours" format=${v => `${dec(v)} h`} goal=${8} height=${110} bars=${keys.map(d => { const x = by.get(d), v = hours.get(d) ?? null, staged = x && (x.deep || x.rem || x.core); return { label: letter(d), full: dayDate(d), value: staged ? (x.deep || 0) + (x.core || 0) + (x.rem || 0) : v, hi: d === day, color: 'var(--c)', parts: staged ? STAGES.slice(0, 3).map(([key, , color]) => ({ value: x[key] || 0, color })) : null }; })}/></${Card}>
    <${Card} half title="Bed to wake" icon="bed" c="violet">${timed.length ? html`<${Bars} label="Bedtime to wake time over 14 nights, taller is later" format=${v => clock(1200 + v)} bars=${nights.map(n => ({ label: letter(n.d), full: n.len > 0 ? `up, bed ${time(n.bed)}` : dayDate(n.d), value: n.len > 0 ? n.start + n.len : null, hi: n.d === day, parts: n.len > 0 ? [{ value: n.start, color: 'transparent' }, { value: n.len, color: 'var(--c)' }] : null }))}/><${Facts} items=${[[clock(1200 + bedAvg), 'usual bed'], [clock(1200 + wakeAvg), 'usual wake']]}/>` : html`<p class="quiet">From Apple Health</p>`}</${Card}>
    <${Card} half title="Same bedtime" icon="target" c="violet" info="Nights within 30 minutes of your usual bedtime. Sleep debt is the hours under 8, added up this week.">${steady != null ? html`<${Gauge} value=${steady} size=${110} label="Nights within 30 minutes of your usual bedtime"><b>${steady}%</b></${Gauge}>` : html`<p class="quiet">${5 - timed.length} more nights needed</p>`}
      ${debt && html`<${Facts} items=${[[hm(debt.hours), 'sleep debt']]}/>`}</${Card}>`;
}

const RANGES = [[7, 'Week'], [30, 'Month'], [90, '3 mo'], [365, 'Year'], [0, 'All']];
function Weight({ day, onGoal }) {
  const all = newest(rows('weight', day)), [range, setRange] = useState(30), goal = settings().weightGoal, by = byDay(all);
  if (!all.length) return html`<${Card} title="Weight" icon="scales" c="orange" cls="wide"><${LineChart} label="Weight" points=${[]} height=${80}/><${Goal} k="weightGoal" onGoal=${onGoal}>${goal ? `Goal ${dec(goal)} lb` : 'Set a goal weight'}</${Goal}></${Card}>`;
  const oldest = all[all.length - 1].day, keys = lastDays(day, range || Math.round((toDate(day) - toDate(oldest)) / 864e5) + 1), inside = all.filter(w => w.day >= keys[0]);
  const smooth = keys.map(d => mean(lastDays(d, 7).map(x => by.get(x)?.lb ?? null))), change = inside.length > 1 ? inside[0].lb - inside[inside.length - 1].lb : null, t = weightTrend(all, goal, day), signed = v => `${v > 0 ? '+' : ''}${dec(v)}`;
  return html`<${Card} title="Weight" icon="scales" c="orange" cls="wide">
    <div class="hx-stats"><${Stat} v=${dec(all[0].lb)} t=${all[0].day === day ? 'lb today' : `lb, ${shortDate(all[0].day)}`}/><${Stat} v=${change == null ? '--' : signed(change)} t="lb change"/><${Stat} v=${t ? signed(t.perWeek) : '--'} t="lb a week"/><${Goal} k="weightGoal" onGoal=${onGoal} cls="hx-stat"><b>${goal ? dec(Math.abs(all[0].lb - goal)) : '--'}</b><small>${goal ? `lb to ${goal}` : 'set a goal'}</small></${Goal}></div>
    <${Seg} label="Range" options=${RANGES} value=${range} onChange=${setRange}/>
    <div style="margin-top:8px"><${LineChart} key=${range} label="Weight in pounds, dashed line is the 7 day average" format=${dec} goal=${goal || null} height=${140} points=${keys.map(d => ({ x: dayDate(d), y: by.get(d)?.lb ?? null }))} compare=${smooth}/></div>
    <div class="legend"><span>Dashed: 7-day average</span></div>
    ${t?.date ? html`<${Facts} items=${[[`${shortDate(t.date)}, ${t.date.slice(0, 4)}`, 'goal date, est.']]}/>` : !t && all.length < 10 && html`<p class="quiet">${10 - all.length} more weigh-ins needed</p>`}</${Card}>`;
}

const onFoot = w => /run|walk|hik/i.test(w.type);
const details = w => [`${num(w.minutes)} min`, w.miles > 0 && `${num(w.miles, 2)} mi`, isRun(w) && w.miles > 0 && w.minutes > 0 && `${pace(w.minutes * 60 / w.miles)}/mi`, w.calories > 0 && `${num(w.calories)} cal`, w.avgHr && `${num(w.avgHr)} bpm`, w.feel != null && `${num(w.feel, 1)}/10`].filter(Boolean).join(' · ');

function PracticeNotes({day}){
  const groups=practiceHistory(list('checkin'),day);
  if(!groups.size) return null;
  return html`<${Card} title="Next workout" icon="notebook" c="lime">
    ${[...groups].map(([activity,notes])=>html`<div key=${activity} style="overflow-wrap:anywhere;margin-block:12px">
      <b>${activity[0].toUpperCase()+activity.slice(1)}</b> <small>· ${dayDate(notes[0].day)}</small>
      <p>${notes[0].text}</p>
      ${notes.length>1 && html`<details><summary>Earlier notes (${notes.length-1})</summary>
        ${notes.slice(1).map(n=>html`<p><small>${dayDate(n.day)}</small> · ${n.text}</p>`)}
      </details>`}</div>`)}
    </${Card}>`;
}

function Exercise({ day }) {
  const [every, setEvery] = useState(false), all = newest(rows('workout', day)), from = weekStart(day), week = all.filter(w => w.day >= from);
  const keys = lastDays(day, 14), types = [...new Set(all.map(w => w.type))], mins = minutes(), logged = total(all, w => w.minutes || 0), month = all.filter(w => w.day > addDays(day, -30));
  const extra = d => Math.max(0, (mins.get(d) || 0) - (logged.get(d) || 0));
  const parts = d => {
    const bars = all.filter(w => w.day === d && w.minutes > 0).map(w => ({ value: w.minutes, color: typeOf(w.type)[2] }));
    if (extra(d)) bars.push({ value: extra(d), color: 'var(--lime)' });
    return bars;
  };
  const byType = types.map(t => ({ label: t, color: typeOf(t)[2], value: sum(month.filter(w => w.type === t).map(w => w.minutes || 0)) })).filter(p => p.value > 0);
  const other = sum(lastDays(day, 30).map(extra));
  if (other) byType.push({ label: 'Other exercise', color: 'var(--lime)', value: other });
  const st = startInfo(day), first = addDays(from, -84), cells = []; for (let d = first; d <= day; d = addDays(d, 1)) cells.push({ key: d, level: !st.before && d < st.start ? null : Math.min(1, (mins.get(d) || 0) / 60), text: `${num(mins.get(d) || 0)} min` });
  const last = lastDays(addDays(from, -1), 7), prior = sum(last.map(d => mins.get(d) || 0));
  const shown = every ? all.slice(0, 60) : all.slice(0, 3);
  return html`<${Card} title="Exercise this week" icon="person-simple-run" c="lime" cls="wide">
      <div class="hx-stats"><${Stat} v=${num(sum(keys.filter(d => d >= from).map(d => mins.get(d) || 0)))} t="minutes"/><${Stat} v=${num(week.length)} t=${week.length === 1 ? 'workout' : 'workouts'}/><${Stat} v=${num(prior)} t="min last week"/>${week.some(w => w.calories) && html`<${Stat} v=${num(sum(week.map(w => w.calories || 0)))} t="calories"/>`}</div>
      <div class="hx-strip">${Array.from({ length: 7 }, (_, i) => addDays(from, i)).map(d => { const w = all.filter(x => x.day === d); return html`<div class=${d === day ? 'now' : ''} role="group" aria-label=${`${dayDate(d)}: ${w.map(x => x.type).join(', ') || (mins.get(d) ? num(mins.get(d)) + ' min' : 'no workouts')}`}><small>${letter(d)}</small><span>${(w.length > 0 || mins.get(d) > 0) && html`<${Icon} n=${w.length ? typeOf(w[0].type)[1] : 'person-simple-run'} fill size=${22}/>`}</span><small>${w.length > 1 ? `+${w.length - 1}` : ''}</small></div>`; })}</div>
      ${mins.size > 0 && html`<${Bars} label="Exercise minutes a day by type, last 14 days, line at 30" format=${v => `${num(v)} min`} goal=${30} bars=${keys.map(d => ({ label: letter(d), full: `${dayDate(d)} ${all.filter(w => w.day === d).map(w => w.type).join(', ')}`, value: mins.get(d) ?? null, hi: d === day, parts: parts(d) }))}/><div class="legend"><span>Line: 30 min</span></div>`}
      ${shown.length ? shown.map(w => html`<div class="row" key=${w.id}><span class="dot"><${Icon} n=${typeOf(w.type)[1]} fill/></span><div><b>${w.type}, ${dayDate(w.day)}</b><small>${details(w)}</small></div></div>`) : html`<p class="quiet">From Apple Health</p>`}${all.length > 3 && html`<button class="link" onClick=${() => { buzz(); setEvery(!every); }}>${every ? 'Show fewer' : `Show all ${Math.min(all.length, 60)}`}</button>`}</${Card}>
    <${Card} half title="By type, 30 days" icon="chart-donut" c="lime">${byType.length ? html`<${Donut} size=${126} parts=${byType} center=${num(sum(byType.map(p => p.value)))} sub="minutes" format=${v => `${num(v)}`} label="Minutes by exercise type, last 30 days"/><div class="legend hx-center">${byType.map(p => html`<span><i style=${`background:${p.color}`}></i>${p.label}</span>`)}</div>` : html`<p class="quiet">No workouts yet</p>`}</${Card}>
    <${Card} cls="wide" title="Days with exercise" icon="fire" c="lime"><${Heat} cells=${cells} label="Last 13 weeks"/><${Facts} items=${[[`${cells.filter(c => c.level > 0).length}/${cells.filter(c => c.level != null).length}`, 'days active']]}/></${Card}>`;
}

function Running({ day }) {
  const runs = newest(rows('workout', day).filter(isRun)), measured = runs.filter(r => r.miles > 0);
  if (!measured.length) return html`<${Card} title="Running" icon="path" c="lime" cls="wide"><p class="quiet">${runs.length ? `${num(runs.length)} ${runs.length === 1 ? 'run' : 'runs'}, no distance yet` : 'From Apple Health'}</p></${Card}>`;
  const by = new Map(); for (const r of measured) by.set(weekStart(r.day), (by.get(weekStart(r.day)) || 0) + r.miles);
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(weekStart(day), (i - 7) * 7)), paced = measured.filter(r => r.miles >= .25 && r.minutes > 0), sec = r => r.minutes * 60 / r.miles;
  const recent = paced.slice(0, 20).reverse(), fast = paced.length ? Math.min(...paced.map(sec)) : null, five = predict5k(runs, day), year = sum(measured.filter(r => r.day.startsWith(day.slice(0, 4))).map(r => r.miles));
  return html`<${Card} half title="Miles run, 8 weeks" icon="path" c="lime"><${Bars} label="Miles run per week, last 8 weeks" format=${v => `${dec(v)} mi`} bars=${weeks.map(w => ({ label: String(toDate(w).getDate()), full: `week of ${dayDate(w)}`, value: by.get(w) ?? null, hi: w === weekStart(day) }))}/><${Facts} items=${[[`${dec(year)} mi`, 'this year']]}/></${Card}>
    <${Card} half title="Running pace" icon="timer" c="lime"><${LineChart} label="Minutes per mile, lower is faster" format=${v => `${pace(v)} /mi`} height=${96} axis=${false} points=${recent.map(r => ({ x: dayDate(r.day), y: sec(r) }))}/></${Card}>
    <${Card} title="Running records" icon="trophy" c="lime" cls="wide"><div class="hx-stats"><${Stat} v=${dec(Math.max(...measured.map(r => r.miles)))} t="longest, mi"/><${Stat} v=${fast ? pace(fast) : '--'} t="fastest mile"/><${Stat} v=${dec(Math.max(...by.values()))} t="best week, mi"/><${Stat} v=${num(runs.length)} t="runs"/>${five && html`<${Stat} v=${pace(five * 60)} t="5K estimate"/>`}</div></${Card}>`;
}

function Food({ day, onGoal }) {
  const corrected=Object.keys(get('nutritionFix:'+day)?.fields || {});
  const by = byDay(rows('nutrition', day)), f = byDay(list('nutrition')).get(day), goal = settings().calorieGoal, keys = lastDays(day, 14), avg = mean(keys.map(d => by.get(d)?.calories ?? null));
  const weights = newest(list('weight').filter(w=>w.lb>0));
  const perLb = keys.map(d=>{
    const lb=weights.find(w=>w.day<=d)?.lb, grams=by.get(d)?.protein;
    return lb && grams!=null ? grams/lb : null;
  });
  const protein = v=>v==null?'—':num(v,2)+' g';
  const macros = [['protein', 'Protein', 'var(--red)', 4], ['carbs', 'Carbs', 'var(--gold)', 4], ['fat', 'Fat', 'var(--violet)', 9]].map(([key, label, color, cal]) => ({ label, color, g: f?.[key] ?? null, value: (f?.[key] || 0) * cal }));
  return html`<${Card} title="Calories" icon="bowl-food" c="orange" cls="wide"><div class="big">${f?.calories != null ? num(f.calories) : '--'}<small><${Goal} k="calorieGoal" onGoal=${onGoal}><i class="slash">/</i>${num(goal)} cal</${Goal}></small></div><${Meter} label="Calories today" value=${f?.calories || 0} max=${goal}/>
      <small>${dayDate(day)}${corrected.length?' · Manual: '+corrected.join(', '):''}</small>
      <${Bars} label="Calories a day, last 14 days" goal=${goal} bars=${bars(keys, d => by.get(d)?.calories ?? null, day)}/>${avg != null && html`<${Facts} items=${[[num(avg), '14-day avg']]}/>`}</${Card}>
    <${Card} half title="Macros today" icon="chart-pie-slice" c="orange">${sum(macros.map(m => m.value)) > 0 ? html`<${Donut} size=${96} parts=${macros} center=${`${num(macros[0].g)}g`} sub="protein" format=${v => `${num(v)} cal`} label="Calories from protein, carbs and fat"/><div class="legend hx-center">${macros.map(m => html`<span><i style=${`background:${m.color}`}></i>${m.label} ${num(m.g)}g</span>`)}</div>` : html`<p class="quiet">${macros.some(m=>m.g!=null)?macros.map(m=>m.label+' '+num(m.g)+' g').join(' · '):'From Apple Health'}</p>`}</${Card}>
    <${Card} half title="Protein per lb" icon="barbell" c="orange"><${LineChart} label="Grams of protein per pound of body weight" format=${v => `${num(v, 2)} g`} rest="14-day trend" height=${76} axis=${false} points=${keys.map((d, i) => ({ x: dayDate(d), y: perLb[i] }))}/><${Facts} items=${[[protein(perLb.at(-1)), 'Today'],[protein(mean(perLb)), '14-day avg']]}/></${Card}>`;
}

// [field, short name, unit, decimals, explanation (only for the uncommon)]
const FOOD = [['fiber', 'Fiber', 'g', 0], ['sugar', 'Sugar', 'g', 0], ['sodium', 'Sodium', 'mg', 0]];
const MOVING = [['miles', 'Miles', 'mi', 2], ['flights', 'Stairs', 'flights', 0], ['exerciseMin', 'Exercise', 'min', 0], ['standMin', 'On feet', 'min', 0], ['activeCal', 'Active cal', 'cal', 0]];
const BODY = [['restingHr', 'Resting', 'bpm', 0], ['hrv', 'HRV', 'ms', 0, 'HRV is how uneven the time between heartbeats is. Above your usual means rested.'], ['respRate', 'Breathing', 'breaths/min', 1]];
/** One card per group, one chart at a time: daily totals as bars, readings as lines. */
function Metrics({ day, kind, list: fields, daily, title, icon, c }) {
  const [pick, setPick] = useState(null), by = byDay(rows(kind, day)), month = lastDays(day, 30), keys = daily ? lastDays(day, 14) : month;
  if (fields === MOVING) for (const [d, exerciseMin] of minutes()) if (d <= day) by.set(d, { ...by.get(d), exerciseMin });
  const have = fields === FOOD ? fields : fields.filter(([key]) => month.some(d => by.get(d)?.[key] != null));
  if (!have.length) return null;
  const [key, name, unit, dp, info] = have.find(f => f[0] === pick) || have[0], val = d => by.get(d)?.[key] ?? null, f = v => `${num(v, dp)} ${unit}`, avg = mean(keys.map(val)), label = `${name}, last ${keys.length} days`;
  const ref = key==='fiber'?28:key==='sodium'?2300:key==='sugar'?mean(keys.slice(0,-1).map(val)):null;
  const hint = key==='sugar' ? 'Total sugars have no FDA Daily Value. The line shows your previous 13 days with available readings.' : 'FDA Daily Value for a 2,000 calorie diet. Individual needs vary.';
  return html`<${Card} title=${title} icon=${icon} c=${c} cls="wide" info=${fields===FOOD?hint:info}>
    ${have.length > 1 && html`<div class="chips" role="group" aria-label=${title}>${have.map(([k, n]) => html`<button key=${k} class="chip" aria-pressed=${k === key} onClick=${() => { buzz(); setPick(k); }}>${n}</button>`)}</div>`}
    ${fields===FOOD && html`<div class=${ref?"hq-guide":"quiet"}><span>${key==='fiber'?'Aim for 28 g+':key==='sodium'?'Under 2,300 mg':ref==null?'Total sugar · no FDA Daily Value':'Usual '+f(ref)}</span>
      <b>${val(day)==null?'':key==='sodium' && val(day)>=ref?'At or above limit':key==='fiber' && val(day)>=ref?'Goal met':key==='fiber'?f(ref-val(day))+' to go':''}</b></div>`}
    ${daily ? html`<${Bars} key=${key} label=${label} goal=${ref} format=${f} height=${fields===FOOD?114:70} bars=${bars(keys, val, day)}/>` : html`<${LineChart} key=${key} label=${label} format=${f} height=${70} axis=${false} points=${keys.map(d => ({ x: dayDate(d), y: val(d) }))}/>`}
    <${Facts} items=${[[val(day)==null?'—':f(val(day)),'Today'],[avg==null?'—':f(avg), `${keys.length}-day avg`]]}/></${Card}>`;
}
function Steps({ day, onGoal }) {
  const all = newest(rows('steps', day)), by = byDay(all), two = lastDays(day, 14), goal = stepGoal(), today = by.get(day)?.steps;
  const st = all.find(s => s.steps != null), avg = mean(two.map(d => by.get(d)?.steps ?? null));
  return html`<${Card} title="Steps" icon="person-simple-walk" c="red" cls="wide"><div class="big">${today != null ? num(today) : '--'}<small><${Goal} k="stepGoal" onGoal=${onGoal}><i class="slash">/</i>${num(goal)} steps</${Goal}></small></div><${Meter} label="Steps today" value=${today || 0} max=${goal}/>
    ${st ? html`<div class="hx-stats hx-top"><${Stat} v=${num(avg)} t="14-day avg"/><${Stat} v=${num(Math.max(...all.map(s => s.steps || 0)))} t="best day"/><${Stat} v=${`${two.filter(d => by.get(d)?.steps >= goal).length}/14`} t="goals hit"/></div><${Bars} label="Steps a day, last 14 days" format=${k} goal=${goal} bars=${bars(two, d => by.get(d)?.steps ?? null, day)}/>` : html`<p class="quiet">From Apple Health</p>`}</${Card}>`;
}

const BTN_ICONS = [['drop', 'Drop'], ['coffee', 'Cup'], ['pint-glass', 'Glass']];
function ButtonsSheet({ onClose }) {
  const btns = list('waterbtn').sort((a, b) => a.order - b.order), blank = { name: '', oz: '', icon: 'drop' }, [f, set] = useState(blank);
  const move = (i, by) => { const a = [...btns]; [a[i], a[i + by]] = [a[i + by], a[i]]; a.forEach((b, n) => b.order !== n && patch(b.id, { order: n })); buzz(); };
  const save = e => { e.preventDefault(); if (!f.name.trim() || !(+f.oz > 0)) return; const d = { name: f.name.trim(), oz: +f.oz, icon: f.icon };
    if (f.id) patch(f.id, d); else add('waterbtn', { ...d, order: btns.length ? btns[btns.length - 1].order + 1 : 0 }); buzz(); set(blank); toast('Button saved'); };
  return html`<${Sheet} title="Water buttons" onClose=${onClose}>
    <div>${btns.map((b, i) => html`<div class="row" key=${b.id}><${Icon} n=${b.icon || 'drop'} fill/><div><b>${b.name}</b><small>${b.oz} oz</small></div>
      <button class="icon-btn" aria-label=${`Move ${b.name} up`} disabled=${!i} onClick=${() => move(i, -1)}><${Icon} n="arrow-up"/></button>
      <button class="icon-btn" aria-label=${`Move ${b.name} down`} disabled=${i === btns.length - 1} onClick=${() => move(i, 1)}><${Icon} n="arrow-down"/></button>
      <button class="icon-btn" aria-label=${`Edit ${b.name}`} onClick=${() => set({ ...blank, ...b })}><${Icon} n="pencil-simple"/></button>
      <button class="icon-btn" aria-label=${`Delete ${b.name}`} onClick=${() => { del(b.id, `${b.name} removed`); if (f.id === b.id) set(blank); }}><${Icon} n="trash"/></button></div>`)}</div>
    <form class="form" onSubmit=${save}><h3>${f.id ? 'Edit button' : 'New button'}</h3><div class="split"><${Field} label="Name"><input required maxlength="24" value=${f.name} onInput=${e => set({ ...f, name: e.target.value })}/></${Field}><${Field} label="Ounces"><input type="number" inputmode="decimal" min="1" max="200" step="any" required value=${f.oz} onInput=${e => set({ ...f, oz: e.target.value })}/></${Field}></div>
      <div class="chips" role="group" aria-label="Icon">${BTN_ICONS.map(([i, t]) => html`<button type="button" class="chip" aria-pressed=${f.icon === i} onClick=${() => set({ ...f, icon: i })}><${Icon} n=${i} fill size=${18}/>${t}</button>`)}</div><button class="btn">${f.id ? 'Save button' : 'Add button'}</button></form></${Sheet}>`;
}
const GOALS = [['waterGoal', 'Water a day (oz)', 8, 400], ['calorieGoal', 'Calories a day', 500, 10000], ['weightGoal', 'Goal weight (lb)', 50, 600], ['stepGoal', 'Steps a day', 500, 100000]];
function GoalsSheet({ focus, onClose }) {
  const s = settings(), [f, set] = useState(Object.fromEntries(GOALS.map(([key]) => [key, s[key] ?? (key === 'stepGoal' ? stepGoal() : '')])));
  return html`<${Sheet} title="Health goals" onClose=${onClose}><form class="form" onSubmit=${e => { e.preventDefault(); saveSettings(Object.fromEntries(GOALS.map(([key]) => [key, +f[key] || null]))); buzz(); toast('Goals saved'); onClose(); }}>
    ${GOALS.map(([key, label, min, max]) => html`<${Field} label=${label}><input type="number" inputmode="decimal" step="any" autofocus=${key === focus} min=${min} max=${max} required=${key !== 'weightGoal'} value=${f[key]} onInput=${e => set({ ...f, [key]: e.target.value })}/></${Field}>`)}<button class="btn">Save goals</button></form></${Sheet}>`;
}
const READINGS = [['steps','steps','Steps','count'],['steps','activeCal','Active energy','cal'],['steps','exerciseMin','Exercise','min'],['steps','miles','Distance','mi'],['steps','flights','Stairs','flights'],['steps','standMin','Standing','min'],['steps','restingHr','Resting heart','bpm'],['steps','hrv','HRV','ms'],['steps','respRate','Breathing','per min'],['weight','lb','Weight','lb'],['sleep','hours','Sleep','hours']];
const NUTRIENTS = [['calories','Calories','cal'],['protein','Protein','g'],['carbs','Carbs','g'],['fat','Fat','g'],...FOOD];
function FoodEditor({today,onClose,readings}) {
  const [day,select]=useState(today), yesterday=addDays(today,-1);
  const kind=readings?'readingFix':'nutritionFix', id=kind+':'+day, old=get(id)?.fields || {};
  const shown=READINGS.filter(([source,k])=>get(source+':'+day)?.[k]!=null || old[k]!=null);
  const automatic=k=>healthReading(readings?shown.find(x=>x[1]===k)[0]:'nutrition',day,k);
  const restore=k=>{
    const fields={...get(id)?.fields};
    delete fields[k];
    if(Object.keys(fields).length) put(kind,id,{day,fields});
    else if(get(id)) remove(id);
    buzz(); toast('Using Apple Health');
  };
  const inputs=readings?shown.map(([source,...field])=>field):NUTRIENTS;
  const save=e=>{
    e.preventDefault();
    const now=readings?dayKey():keyOf(new Date());
    if (![now,addDays(now,-1)].includes(day)) return toast('Reopen Health to update the date');
    const fields={...get(id)?.fields};
    for (const el of e.currentTarget.elements) {
      if (!el.name || el.value===el.defaultValue) continue;
      if (el.value==='') delete fields[el.name]; else fields[el.name]=Number(el.value);
    }
    if (Object.keys(fields).length) put(kind,id,{day,fields});
    else if (get(id)) remove(id);
    buzz(); toast(readings?'Readings saved':'Nutrition saved'); onClose();
  };
  return html`<${Sheet} title=${readings?'Correct readings':'Correct nutrition'} onClose=${onClose}>
    <div class="chips">${[today,yesterday].filter(d=>startInfo().before || d>=startInfo().start).map(d=>html`<button class="chip" aria-pressed=${d===day} onClick=${()=>{buzz(); select(d);}}>${d===today?'Today':'Yesterday'} · ${dayDate(d)}</button>`)}</div>
    <form class="form" key=${day} onSubmit=${save}>
      <small>Enter a number to override Apple Health.</small>
      <div class="hq-fields">${inputs.map(([k,title,u])=>html`<div class="health-field" key=${k+':'+(old[k]??'auto')}><${Field} label=${title+' · '+u} hint=${(old[k]!=null?'Manual · ':'')+'Health '+(automatic(k)==null?'—':num(automatic(k),2)+' '+u)}>
        <input name=${k} type="number" min=${k==='lb'?0.1:0} max=${k==='hours'?24:undefined} step=${['steps','flights'].includes(k)?1:'any'} inputmode="decimal" defaultValue=${old[k]??''} placeholder=${String(automatic(k)??'—')}/></${Field}>
        ${old[k]!=null && html`<button class="link" type="button" aria-label=${"Use Health for "+title} onClick=${()=>restore(k)}>Use Health</button>`}</div>`)}</div>
      ${inputs.length?html`<button class="btn">${readings?'Save readings':'Save nutrition'}</button>`:html`<p>No synced readings</p>`}
    </form></${Sheet}>`;
}

function Manage({ onOpen }) {
  if (!useEditing()) return null;
  return html`<section class="card wide"><div class="chips">${[['food','bowl-food','Correct nutrition'], ['readings','heartbeat','Correct readings'], ['buttons', 'drop', 'Water buttons'], ['goals', 'target', 'Goals']].map(([key, i, t]) => html`<button class="chip" onClick=${() => { buzz(); onOpen(key); }}><${Icon} n=${i} fill size=${16}/>${t}</button>`)}</div></section>`;
}

function BodyHistory() {
  const items = bodyHistory(list('checkin'));
  if (!items.length) return null;
  const gone = item => item.points.at(-1).rating == null;
  const when = p => dayDate(p.day) + ' · ' + p.part.toUpperCase();
  const score = p => p.rating == null ? 'Gone' : html`<${Ratio} v=${p.rating.toFixed(1) + '/10'}/>`;
  return html`<${Card} title="Body check-ins" icon="heartbeat" c="lime" cls="wide">
    ${items.sort((a, b) => gone(a) - gone(b)).map(({ id, name, points }) => {
      const last = points.at(-1), ratings = points.filter(p => p.rating != null);
      const summary = html`<div><b>${name}</b><small>${when(last)}</small></div><span class="end">${score(last)}</span>`;
      if (points.length === 1) return html`<div class="row" key=${id}>${summary}</div>`;
      return html`<details key=${id}>
        <summary class="row" style="min-height:44px;cursor:pointer" onClick=${() => buzz()}>${summary}<${Icon} n="caret-down" size=${14}/></summary>
        ${ratings.length > 1 && html`<${LineChart} label=${name + ' intensity'} height=${70} axis=${false} format=${v => v.toFixed(1)} points=${ratings.map(p => ({ x: when(p), y: p.rating }))}/>`}
        ${points.slice(0, -1).reverse().map(p => html`<div class="row" key=${p.day + p.part}><div><small>${when(p)}</small></div><span class="end">${score(p)}</span></div>`)}
      </details>`;
    })}
  </${Card}>`;
}

export default function Health() {
  useStore(); const day = dayKey(), [sheet, setSheet] = useState(null), close = () => setSheet(null);
  const found = findings(gather(), day).find(f => /^(sleep|water|run|workout|steps|weight|bedtime|food)/.test(f.id) && f.text.length <= 45);
  const oz = sum(list('water').filter(w => w.day === day).map(w => w.oz)), hours = get('sleep:' + day)?.hours ?? get('checkin:am:' + day)?.hours ?? null;
  const linked = ['weight', 'sleep', 'workout', 'nutrition', 'steps'].some(kind => list(kind).some(d => d.source === 'health'));
  const foodDay=keyOf(new Date());
  const ratings = trendRows("health", ['rested','exerciseMood','caffeineMg','phoneBed','dreamRecall','wakeEase','stress'], "How you felt", "red", 4);
  return html`<${Page} title="Health" editable synced=${syncedOldest('shortcut_1', 'shortcut_2')} sub=${found?.text}>
    <${Manage} onOpen=${setSheet}/><${Summary} day=${day} oz=${oz} hours=${hours} onGoal=${setSheet}/>
    ${!linked && html`<button class="card wide hx-link" onClick=${() => go('settings/health')}><${Icon} n="link" size=${16}/><span>Connect Apple Health</span><${Icon} n="caret-right" size=${13}/></button>`}
    ${ratings[0]}<${BodyHistory}/>
    <${Water} day=${day} onGoal=${setSheet}/><${Sleep} day=${day}/>${ratings[1]}<${Steps} day=${day} onGoal=${setSheet}/><${Exercise} day=${day}/><${PracticeNotes} day=${day}/><${Weight} day=${day} onGoal=${setSheet}/><${Food} day=${foodDay} onGoal=${setSheet}/>
    <${Running} day=${day}/>${ratings[2]}<${WaterCharts} day=${day}/>
    <${Metrics} day=${foodDay} kind="nutrition" list=${FOOD} daily title="Food" icon="bowl-food" c="orange"/><${Metrics} day=${day} kind="steps" list=${MOVING} daily title="Movement" icon="person-simple-walk" c="lime"/><${Metrics} day=${day} kind="steps" list=${BODY} title="Heart" icon="heartbeat" c="red"/>
    ${ratings[3]}
  <${QuoteLine} place="health"/></${Page}>
    ${(sheet === 'food'||sheet==='readings') && html`<${FoodEditor} readings=${sheet==='readings'} today=${sheet==='food'?foodDay:day} onClose=${close}/>`}
    ${sheet === 'buttons' && html`<${ButtonsSheet} onClose=${close}/>`}${(sheet === 'goals' || sheet?.endsWith('Goal')) && html`<${GoalsSheet} focus=${sheet} onClose=${close}/>`}`;
}
