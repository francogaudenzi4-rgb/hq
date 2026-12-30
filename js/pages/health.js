import { html, useState, Icon, Card, Sheet, Page, Field, Seg, Bars, LineChart, Spark, Donut, Rings, Heat, Gauge, Count, Meter, useEditing, toast, buzz, burst, num, shortDate, go } from '../ui.js';
import { useStore, list, get, add, put, patch, remove, settings, saveSettings } from '../store.js';
import { dayKey, addDays, lastDays, toDate, sum } from '../logic.js';
import { findings, weekStart, isRun, predict5k, weightTrend, sleepDebt } from '../insights.js';
import { gather } from '../gather.js'; import { openLog, logWater } from '../log.js'; import { Bottle } from '../parts.js';
import { startInfo, scoreOf, mean } from '../data.js';

const letter = d => toDate(d).toLocaleDateString('en-US', { weekday: 'narrow' });
const hm = h => { const m = Math.round(h * 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} hr ${m % 60} min`; };
const clock = min => { const m = ((Math.round(min) % 1440) + 1440) % 1440, h = Math.floor(m / 60); return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
const time = iso => { const t = new Date(iso); return clock(t.getHours() * 60 + t.getMinutes()); };
const dec = v => num(v, 1);
const k = v => v >= 1000 ? `${dec(v / 1000)}k` : num(v);
const pace = s => { const t = Math.round(s); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const byDay = docs => new Map(docs.map(d => [d.day, d]));
const total = (docs, val) => { const m = new Map(); for (const d of docs) { const v = val(d); if (v != null) m.set(d.day, (m.get(d.day) || 0) + v); } return m; };
// Days before the start day are a trial run: they stop counting once it arrives.
const rows = (kind, day) => { const s = startInfo(day); return list(kind).filter(d => d.day <= day && (s.before || d.day >= s.start)); };
const newest = docs => [...docs].sort((a, b) => a.day < b.day ? 1 : a.day > b.day ? -1 : (a.start || '') < (b.start || '') ? 1 : -1);
const del = (id, text) => { const undo = remove(id); buzz(); toast(text, undo); };
const bars = (keys, val, day, color) => keys.map(d => ({ label: letter(d), full: shortDate(d), value: val(d), hi: d === day, color }));
const TYPES = [[/run/i, 'person-simple-run', 'var(--lime)'], [/tennis/i, 'tennis-ball', 'var(--gold)'], [/basket/i, 'basketball', 'var(--orange)'], [/weight|strength/i, 'barbell', 'var(--violet)'], [/golf/i, 'golf', 'var(--green)'], [/walk|hik/i, 'person-simple-walk', 'var(--cyan)'], [/bik|cycl/i, 'bicycle', 'var(--pink)']];
const typeOf = t => TYPES.find(([re]) => re.test(t)) || [null, 'lightning', 'var(--blue)'];
const Stat = ({ v, t }) => html`<div class="hx-stat"><b>${v}</b><small>${t}</small></div>`;
const stepGoal = () => settings().stepGoal || 10000;
/** A goal where it is shown: tap it to change it, no edit mode. */
const Goal = ({ k, onGoal, children, cls = '' }) => html`<button type="button" class=${'hx-goal ' + cls} onClick=${() => { buzz(); onGoal(k); }}>${children}</button>`;

function Summary({ move, oz, goal, hours, onGoal }) {
  const list = [['Move', move, 30, 'var(--lime)', `${num(move)} of 30 min`], ['Water', oz, goal, 'var(--cyan)', html`<${Goal} k="waterGoal" onGoal=${onGoal}>${num(oz)} of ${num(goal)} oz</${Goal}>`], ['Sleep', hours || 0, 8, 'var(--violet)', hours == null ? 'Not logged' : `${dec(hours)} of 8 h`]];
  return html`<section class="card wide hx-sum"><${Rings} size=${116} rings=${list.map(([label, value, max, color]) => ({ label, value, max, color }))}/>
    <div>${list.map(([t, v, max, color, text]) => html`<div><small style=${`color:${color}`}>${t}</small><b>${text}</b><${Meter} value=${v} max=${max} color=${color} label=${t}/></div>`)}</div></section>`;
}

function Water({ day, onGoal }) {
  const [oz, set] = useState(''), goal = settings().waterGoal, btns = list('waterbtn').sort((a, b) => a.order - b.order);
  const today = list('water').filter(w => w.day === day).sort((a, b) => a.at < b.at ? 1 : -1), have = sum(today.map(w => w.oz)), left = goal - have;
  return html`<${Card} title="Water" icon="drop" c="cyan" cls="wide"><div class="hx-water"><${Bottle} pct=${have / (goal || 1)} w=${74} h=${124}/>
      <div><div class="big"><${Count} value=${have}/><small> <${Goal} k="waterGoal" onGoal=${onGoal}>of ${num(goal)} oz</${Goal}></small></div><p class="quiet">${left > 0 ? `${num(left)} oz to go, ${Math.round(have / goal * 100)}%` : 'Goal reached'}</p>
        <div class="hx-quick">${btns.map(b => html`<button key=${b.id} onClick=${e => { logWater(b.oz, b.name); burst(e.currentTarget, 'var(--cyan)'); }}><${Icon} n=${b.icon || 'drop'} fill size=${17}/><span>${b.name}<small>+${b.oz} oz</small></span></button>`)}</div></div></div>
    <form class="hx-add" onSubmit=${e => { e.preventDefault(); if (+oz > 0) { logWater(+oz); set(''); } }}><input type="number" inputmode="decimal" min="1" max="200" step="any" placeholder="Other amount (oz)" aria-label="Other amount in ounces" value=${oz} onInput=${e => set(e.target.value)}/><button class="btn tint" disabled=${!(+oz > 0)}>Add</button></form>
    ${today.length ? html`<div class="chips hx-entries">${today.map(w => html`<button class="chip" key=${w.id} aria-label=${`Remove ${w.oz} oz${w.at ? ` at ${time(w.at)}` : ''}`} onClick=${() => del(w.id, `Removed ${w.oz} oz`)}><b>${num(w.oz)} oz</b>${w.at && html`<small>${time(w.at)}</small>`}<${Icon} n="x" size=${13}/></button>`)}</div>` : html`<p class="quiet">Nothing yet today.</p>`}</${Card}>`;
}

function WaterCharts({ day }) {
  const all = rows('water', day), by = total(all, w => w.oz), goal = settings().waterGoal;
  const recent = all.filter(w => w.at && w.day > addDays(day, -30)), n = new Set(recent.map(w => w.day)).size || 1, hours = Array(24).fill(0);
  for (const w of recent) hours[new Date(w.at).getHours()] += w.oz / n;
  const order = Array.from({ length: 21 }, (_, i) => (i + 6) % 24), peak = order.reduce((a, h) => hours[h] > hours[a] ? h : a, order[0]), hr = h => `${h % 12 || 12}${h < 12 ? 'a' : 'p'}`;
  const keys = lastDays(day, 14), hit = keys.filter(d => by.get(d) >= goal).length, avg = mean(keys.map(d => by.get(d) ?? null));
  return html`<${Card} half title="By hour" icon="clock" c="cyan"><${Bars} label="Average ounces by hour of day, last 30 days" format=${v => `${num(v, 1)} oz`} bars=${order.map(h => ({ label: hr(h), value: hours[h] || null, hi: h === peak && hours[h] > 0 }))}/><p class="quiet">${recent.length ? `You drink most around ${hr(peak)}m` : 'Fills in as you log'}</p></${Card}>
    <${Card} half title="14 days" icon="chart-bar" c="cyan"><${Bars} label="Ounces of water over 14 days" format=${v => `${num(v)} oz`} goal=${goal} bars=${bars(keys, d => by.get(d) ?? null, day)}/><p class="quiet">${avg == null ? 'No days yet' : `${num(avg)} oz average, goal ${hit} of 14`}</p></${Card}>`;
}

const STAGES = [['deep', 'Deep', '#6d5ce0'], ['core', 'Core', '#a48bff'], ['rem', 'REM', '#d9ceff'], ['awake', 'Awake', '#66759c']];
function SleepSheet({ day, old, onClose }) {
  const [h, set] = useState(old?.hours ?? '');
  return html`<${Sheet} title="Last night" onClose=${onClose}><form class="form" onSubmit=${e => { e.preventDefault(); const id = 'sleep:' + day; put('sleep', id, { day, hours: +h, source: 'manual' }); buzz(); toast('Sleep saved', () => old ? put('sleep', id, old) : remove(id)); onClose(); }}>
    <${Field} label="Hours slept"><input autofocus type="number" inputmode="decimal" min="0.5" max="20" step="any" required value=${h} onInput=${e => set(e.target.value)}/></${Field}><button class="btn">Save sleep</button></form></${Sheet}>`;
}
function Sleep({ day, onAdd }) {
  const [stage, setStage] = useState(null), all = rows('sleep', day), by = byDay(all), s = byDay(list('sleep')).get(day);
  const hours = new Map(rows('checkin', day).filter(c => c.part === 'am' && c.hours).map(c => [c.day, c.hours])); for (const x of all) if (x.hours) hours.set(x.day, x.hours);
  const now = s?.hours ?? hours.get(day), score = scoreOf(s), keys = lastDays(day, 14);
  const parts = s && (s.deep || s.rem || s.core) ? STAGES.map(([key, t, color]) => ({ t, color, h: key === 'awake' ? (s.awakeMin || 0) / 60 : s[key] || 0 })) : [];
  const cur = parts.find(p => p.t === stage), inBed = sum(parts.map(p => p.h));
  // Night chart: each bar floats from bedtime to wake time, measured from 8 pm.
  const nights = keys.map(d => { const x = by.get(d); if (!x?.bed || !x?.wake) return { d }; const t = new Date(x.bed); let start = (t.getHours() * 60 + t.getMinutes() - 1200 + 1440) % 1440; if (start > 960) start = 0; return { d, start, len: (new Date(x.wake) - t) / 60000, bed: x.bed, wake: x.wake }; });
  const timed = nights.filter(n => n.len > 0), bedAvg = mean(timed.map(n => n.start)), wakeAvg = mean(timed.map(n => n.start + n.len));
  const steady = timed.length >= 5 ? Math.round(timed.filter(n => Math.abs(n.start - bedAvg) <= 30).length / timed.length * 100) : null, debt = sleepDebt(hours, day), avg = mean(keys.map(d => hours.get(d) ?? null));
  return html`<${Card} title="Sleep" icon="moon-stars" c="violet" cls="wide" action=${!s || s.source === 'manual' ? (s ? 'Edit hours' : 'Add hours') : null} onAction=${onAdd}>
      <div class="hx-head"><div><div class="big">${now != null ? dec(now) : '--'}<small> h last night</small></div><p class="quiet">${avg == null ? 'No nights yet' : `14 night average ${dec(avg)} h${now != null ? `, ${now >= avg ? '+' : ''}${dec(now - avg)} today` : ''}`}</p></div>
        ${score != null && html`<${Gauge} value=${score} size=${96} label="Sleep score, our estimate"><b>${score}</b><span>our estimate</span></${Gauge}>`}</div>
      ${parts.length > 0 && html`<div class="stages">${parts.map(p => html`<button aria-label=${`${p.t} ${hm(p.h)}`} aria-pressed=${p.t === stage} style=${`flex:${p.h};background:${p.color}`} onClick=${() => { buzz(); setStage(p.t === stage ? null : p.t); }}></button>`)}</div>
        <p class="quiet">${cur ? `${cur.t}: ${hm(cur.h)}, ${Math.round(cur.h / inBed * 100)}% of the night` : parts.map(p => `${p.t} ${hm(p.h)}`).join(' · ')}</p>`}
      <${Bars} label="Hours slept over 14 nights, by stage" format=${v => `${dec(v)} h`} goal=${8} height=${110} bars=${keys.map(d => { const x = by.get(d), v = hours.get(d) ?? null, staged = x && (x.deep || x.rem || x.core); return { label: letter(d), full: shortDate(d), value: staged ? (x.deep || 0) + (x.core || 0) + (x.rem || 0) : v, hi: d === day, color: 'var(--c)', parts: staged ? STAGES.slice(0, 3).map(([key, , color]) => ({ value: x[key] || 0, color })) : null }; })}/></${Card}>
    <${Card} half title="Bed to wake" icon="bed" c="violet">${timed.length ? html`<${Bars} label="Bedtime to wake time over 14 nights, taller is later" format=${v => clock(1200 + v)} bars=${nights.map(n => ({ label: letter(n.d), full: n.len > 0 ? `up, bed ${time(n.bed)}` : shortDate(n.d), value: n.len > 0 ? n.start + n.len : null, hi: n.d === day, parts: n.len > 0 ? [{ value: n.start, color: 'transparent' }, { value: n.len, color: 'var(--c)' }] : null }))}/><p class="quiet">Usually ${clock(1200 + bedAvg)} to ${clock(1200 + wakeAvg)}</p>` : html`<p class="quiet">Bed and wake times come from Apple Health.</p>`}</${Card}>
    <${Card} half title="Consistency" icon="target" c="violet">${steady != null ? html`<${Gauge} value=${steady} size=${110} label="Nights within 30 minutes of your usual bedtime"><b>${steady}%</b></${Gauge}><p class="quiet">Nights within 30 min of usual bedtime</p>` : html`<p class="quiet">${5 - timed.length} more timed nights to show.</p>`}
      <div class="hx-line"><b>${debt ? hm(debt.hours) : '--'}</b><small>${debt ? `short of 8 h, ${debt.nights} ${debt.nights === 1 ? 'night' : 'nights'} this week` : 'sleep debt this week'}</small></div></${Card}>`;
}

const RANGES = [[7, 'Week'], [30, 'Month'], [90, '3 mo'], [365, 'Year'], [0, 'All']];
function Weight({ day, onGoal }) {
  const all = newest(rows('weight', day)), [range, setRange] = useState(30), goal = settings().weightGoal, by = byDay(all);
  const log = () => openLog('weight');
  if (!all.length) return html`<${Card} title="Weight" icon="scales" c="orange" cls="wide" action="Log" onAction=${log}><p class="quiet">Save a weigh-in to start your trend line.</p><${Goal} k="weightGoal" onGoal=${onGoal}>${goal ? `Goal ${dec(goal)} lb` : 'Set a goal weight'}</${Goal}></${Card}>`;
  const oldest = all[all.length - 1].day, keys = lastDays(day, range || Math.round((toDate(day) - toDate(oldest)) / 864e5) + 1), inside = all.filter(w => w.day >= keys[0]);
  const smooth = keys.map(d => mean(lastDays(d, 7).map(x => by.get(x)?.lb ?? null))), change = inside.length > 1 ? inside[0].lb - inside[inside.length - 1].lb : null, t = weightTrend(all, goal, day), signed = v => `${v > 0 ? '+' : ''}${dec(v)}`;
  return html`<${Card} title="Weight" icon="scales" c="orange" cls="wide" action="Log" onAction=${log}>
    <div class="hx-stats"><${Stat} v=${dec(all[0].lb)} t=${all[0].day === day ? 'lb today' : `lb, ${shortDate(all[0].day)}`}/><${Stat} v=${change == null ? '--' : signed(change)} t="lb this range"/><${Stat} v=${t ? signed(t.perWeek) : '--'} t="lb a week"/><${Goal} k="weightGoal" onGoal=${onGoal} cls="hx-stat"><b>${goal ? dec(Math.abs(all[0].lb - goal)) : '--'}</b><small>${goal ? `lb to ${goal}` : 'set a goal'}</small></${Goal}></div>
    <${Seg} label="Range" options=${RANGES} value=${range} onChange=${setRange}/>
    <div style="margin-top:8px"><${LineChart} key=${range} label="Weight in pounds, dashed line is the 7 day average" format=${dec} goal=${goal || null} height=${140} points=${keys.map(d => ({ x: shortDate(d), y: by.get(d)?.lb ?? null }))} compare=${smooth}/></div>
    <p class="quiet">${t ? (t.date ? `At this pace you reach ${goal} lb around ${shortDate(t.date)}, ${t.date.slice(0, 4)} (estimate)` : 'Dashed line: 7 day average') : all.length < 10 ? `${10 - all.length} more weigh-ins unlock your weekly rate and goal date` : 'Weigh in across a week to get a rate'}</p></${Card}>`;
}

function Exercise({ day }) {
  const editing = useEditing(), all = newest(rows('workout', day)), today = list('workout').filter(w => w.day <= day), from = weekStart(day), week = all.filter(w => w.day >= from);
  const keys = lastDays(day, 14), types = [...new Set(all.map(w => w.type))], mins = total(all, w => w.minutes || 0), month = all.filter(w => w.day > addDays(day, -30));
  const byType = types.map(t => ({ label: t, color: typeOf(t)[2], value: sum(month.filter(w => w.type === t).map(w => w.minutes || 0)) })).filter(p => p.value > 0);
  const st = startInfo(day), first = addDays(from, -84), cells = []; for (let d = first; d <= day; d = addDays(d, 1)) cells.push({ key: d, level: !st.before && d < st.start ? null : Math.min(1, (mins.get(d) || 0) / 60), text: `${num(mins.get(d) || 0)} min` });
  const last = lastDays(addDays(from, -1), 7), prior = sum(last.map(d => mins.get(d) || 0));
  const shown = editing ? newest(today).slice(0, 30) : all.slice(0, 3);
  return html`<${Card} title="Exercise" icon="person-simple-run" c="lime" cls="wide" action="Log" onAction=${() => openLog('workout')}>
      <div class="hx-stats"><${Stat} v=${num(sum(week.map(w => w.minutes || 0)))} t="min this week"/><${Stat} v=${num(week.length)} t=${week.length === 1 ? 'workout' : 'workouts'}/><${Stat} v=${num(prior)} t="min last week"/>${week.some(w => w.calories) && html`<${Stat} v=${num(sum(week.map(w => w.calories || 0)))} t="cal burned"/>`}</div>
      <div class="hx-strip">${Array.from({ length: 7 }, (_, i) => addDays(from, i)).map(d => { const w = all.filter(x => x.day === d); return html`<div class=${d === day ? 'now' : ''} role="group" aria-label=${`${shortDate(d)}: ${w.map(x => x.type).join(', ') || 'no exercise'}`}><small>${letter(d)}</small><span>${w.length > 0 && html`<${Icon} n=${typeOf(w[0].type)[1]} fill size=${22}/>`}</span><small>${w.length > 1 ? `+${w.length - 1}` : ''}</small></div>`; })}</div>
      <${Bars} label="Exercise minutes by type, 14 days" format=${v => `${num(v)} min`} goal=${30} bars=${keys.map(d => ({ label: letter(d), full: `${shortDate(d)} ${all.filter(w => w.day === d).map(w => w.type).join(', ')}`, value: mins.get(d) ?? null, hi: d === day, parts: mins.get(d) ? all.filter(w => w.day === d).map(w => ({ value: w.minutes || 0, color: typeOf(w.type)[2] })) : null }))}/>
      ${shown.length ? shown.map(w => html`<div class="row" key=${w.id}><span class="dot"><${Icon} n=${typeOf(w.type)[1]} fill/></span><div><b>${w.type}</b><small>${shortDate(w.day)}, ${num(w.minutes)} min${w.miles ? `, ${num(w.miles, 2)} mi` : ''}${w.calories ? `, ${num(w.calories)} cal` : ''}${w.avgHr ? `, ${w.avgHr} bpm` : ''}</small></div>${editing && html`<button class="icon-btn" aria-label=${`Delete ${w.type} on ${shortDate(w.day)}`} onClick=${() => del(w.id, `${w.type} deleted`)}><${Icon} n="trash"/></button>`}</div>`) : html`<p class="quiet">Log your first workout and it lands here.</p>`}</${Card}>
    <${Card} half title="Types, 30 days" icon="chart-donut" c="lime">${byType.length ? html`<${Donut} size=${126} parts=${byType} center=${num(sum(byType.map(p => p.value)))} sub="minutes" format=${v => `${num(v)}`} label="Minutes by exercise type"/><div class="legend hx-center">${byType.map(p => html`<span><i style=${`background:${p.color}`}></i>${p.label}</span>`)}</div>` : html`<p class="quiet">Nothing logged in 30 days.</p>`}</${Card}>
    <${Card} half title="Active days" icon="fire" c="lime"><${Heat} cells=${cells} label="Last 13 weeks"/><p class="quiet">${cells.filter(c => c.level > 0).length} of ${cells.filter(c => c.level != null).length} days active</p></${Card}>`;
}

function Running({ day }) {
  const runs = newest(rows('workout', day).filter(isRun));
  if (!runs.length) return html`<${Card} title="Running" icon="path" c="lime" cls="wide" action="Log" onAction=${() => openLog('workout')}><p class="quiet">Log a run with miles to see weekly distance, pace and records.</p></${Card}>`;
  const by = new Map(); for (const r of runs) by.set(weekStart(r.day), (by.get(weekStart(r.day)) || 0) + (r.miles || 0));
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(weekStart(day), (i - 7) * 7)), measured = runs.filter(r => r.miles > 0), paced = measured.filter(r => r.miles >= .25 && r.minutes > 0), sec = r => r.minutes * 60 / r.miles;
  const recent = paced.slice(0, 20).reverse(), fast = paced.length ? Math.min(...paced.map(sec)) : null, five = predict5k(runs, day), year = sum(measured.filter(r => r.day.startsWith(day.slice(0, 4))).map(r => r.miles));
  return html`<${Card} half title="Weekly miles" icon="path" c="lime"><${Bars} label="Miles per week, last 8 weeks" format=${v => `${dec(v)} mi`} bars=${weeks.map(w => ({ label: String(toDate(w).getDate()), full: `week of ${shortDate(w)}`, value: by.get(w) ?? null, hi: w === weekStart(day) }))}/><p class="quiet">${dec(year)} mi this year</p></${Card}>
    <${Card} half title="Pace" icon="timer" c="lime"><${LineChart} label="Minutes per mile, lower is faster" format=${v => `${pace(v)} /mi`} height=${96} axis=${false} points=${recent.map(r => ({ x: shortDate(r.day), y: sec(r) }))}/><p class="quiet">Lower is faster</p></${Card}>
    <${Card} half title="Run records" icon="trophy" c="lime"><div class="hx-grid"><${Stat} v=${measured.length ? dec(Math.max(...measured.map(r => r.miles))) : '--'} t="longest mi"/><${Stat} v=${fast ? pace(fast) : '--'} t="fastest /mi"/><${Stat} v=${dec(Math.max(0, ...by.values()))} t="best week mi"/><${Stat} v=${num(runs.length)} t="runs"/></div></${Card}>
    <${Card} half title="5K prediction" icon="flag" c="lime">${five ? html`<div class="big">${pace(five * 60)}</div><p class="quiet">Estimate from your best recent run</p><${Spark} values=${recent.map(r => -sec(r))}/>` : html`<p class="quiet">Run a mile or more to get an estimate.</p>`}</${Card}>`;
}

function Food({ day, onGoal }) {
  const by = byDay(rows('nutrition', day)), f = byDay(list('nutrition')).get(day), goal = settings().calorieGoal, keys = lastDays(day, 14), avg = mean(keys.map(d => by.get(d)?.calories ?? null));
  const lb = newest(list('weight').filter(w => w.day <= day))[0]?.lb, perLb = lb ? keys.map(d => by.get(d)?.protein != null ? by.get(d).protein / lb : null) : [], latest = perLb.filter(v => v != null).at(-1);
  const macros = [['protein', 'Protein', 'var(--red)', 4], ['carbs', 'Carbs', 'var(--gold)', 4], ['fat', 'Fat', 'var(--violet)', 9]].map(([key, label, color, cal]) => ({ label, color, g: f?.[key] ?? null, value: (f?.[key] || 0) * cal }));
  return html`<${Card} half title="Calories" icon="bowl-food" c="orange" action=${f ? 'Edit' : 'Log'} onAction=${() => openLog('food')}><div class="big">${f?.calories != null ? num(f.calories) : '--'}<small> <${Goal} k="calorieGoal" onGoal=${onGoal}>of ${num(goal)}</${Goal}></small></div><${Meter} label="Calories today" value=${f?.calories || 0} max=${goal}/><p class="quiet">${f?.calories != null ? `${num(Math.abs(goal - f.calories))} ${f.calories > goal ? 'over' : 'left'}` : 'Nothing logged today'}</p></${Card}>
    <${Card} half title="Macros today" icon="chart-pie-slice" c="orange">${sum(macros.map(m => m.value)) > 0 ? html`<${Donut} size=${96} parts=${macros} center=${`${num(macros[0].g || 0)}g`} sub="protein" format=${v => `${num(v)} cal`} label="Calories from protein, carbs and fat"/><div class="legend hx-center">${macros.map(m => html`<span><i style=${`background:${m.color}`}></i>${m.label[0]} ${num(m.g || 0)}g</span>`)}</div>` : html`<p class="quiet">Add protein, carbs and fat to see the split.</p>`}</${Card}>
    <${Card} half title="14 days" icon="chart-bar" c="orange"><${Bars} label="Calories over 14 days" goal=${goal} bars=${bars(keys, d => by.get(d)?.calories ?? null, day)}/><p class="quiet">${avg == null ? 'No days yet' : `${num(avg)} average`}</p></${Card}>
    <${Card} half title="Protein per lb" icon="barbell" c="orange">${latest != null ? html`<div class="big">${num(latest, 2)}<small> g per lb</small></div><${Spark} values=${perLb}/><p class="quiet">14 day average ${num(mean(perLb), 2)}</p>` : html`<p class="quiet">Needs protein and a weigh-in.</p>`}</${Card}>`;
}

function Heart({ day }) {
  const all = newest(rows('steps', day)), by = byDay(all), keys = lastDays(day, 30);
  const tile = (title, icon, key, unit) => { const x = all.find(s => s[key] != null), v = keys.map(d => by.get(d)?.[key] ?? null); return x && html`<${Card} half title=${title} icon=${icon} c="red"><div class="big">${num(x[key])}<small> ${unit}</small></div><${Spark} values=${v}/><p class="quiet">30 day average ${num(mean(v))}</p></${Card}>`; };
  return html`${tile('Resting heart rate', 'heartbeat', 'restingHr', 'bpm')}${tile('HRV', 'heart', 'hrv', 'ms')}${tile('Active calories', 'fire', 'activeCal', 'cal')}`;
}
function Steps({ day, onGoal }) {
  const all = newest(rows('steps', day)), by = byDay(all), two = lastDays(day, 14), goal = stepGoal(), today = by.get(day)?.steps;
  const st = all.find(s => s.steps != null), avg = mean(two.map(d => by.get(d)?.steps ?? null));
  return html`<${Card} title="Steps" icon="person-simple-walk" c="red" cls="wide"><div class="big">${today != null ? num(today) : '--'}<small> <${Goal} k="stepGoal" onGoal=${onGoal}>of ${num(goal)} today</${Goal}></small></div><${Meter} label="Steps today" value=${today || 0} max=${goal}/>
    ${st ? html`<div class="hx-stats hx-top"><${Stat} v=${num(avg)} t="14 day average"/><${Stat} v=${num(Math.max(...all.map(s => s.steps || 0)))} t="best day"/><${Stat} v=${`${two.filter(d => by.get(d)?.steps >= goal).length} of 14`} t="days at goal"/></div><${Bars} label="Steps over 14 days" format=${k} goal=${goal} bars=${bars(two, d => by.get(d)?.steps ?? null, day)}/>` : html`<p class="quiet">Steps arrive from Apple Health.</p>`}</${Card}>`;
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
function HistorySheet({ onClose }) {
  const all = newest(list('weight')), [edit, set] = useState(null);
  return html`<${Sheet} title="Weight history" onClose=${onClose}><div>${all.length ? all.map(w => edit?.id === w.id
    ? html`<form class="row" key=${w.id} onSubmit=${e => { e.preventDefault(); const { id, ...old } = w; put('weight', id, { ...old, lb: +edit.lb, source: 'manual' }); set(null); toast('Weight saved', () => put('weight', id, old)); }}><div><input autofocus aria-label=${`Pounds on ${shortDate(w.day)}`} type="number" inputmode="decimal" min="50" max="600" step="any" required value=${edit.lb} onInput=${e => set({ id: w.id, lb: e.target.value })}/></div><button class="chip">Save</button><button type="button" class="chip" onClick=${() => set(null)}>Cancel</button></form>`
    : html`<div class="row" key=${w.id}><div><b>${num(w.lb, 1)} lb</b><small>${shortDate(w.day)}, ${w.day.slice(0, 4)}</small></div><button class="icon-btn" aria-label=${`Edit ${shortDate(w.day)}`} onClick=${() => set({ id: w.id, lb: w.lb })}><${Icon} n="pencil-simple"/></button><button class="icon-btn" aria-label=${`Delete ${shortDate(w.day)}`} onClick=${() => del(w.id, 'Weight deleted')}><${Icon} n="trash"/></button></div>`) : html`<p class="quiet">No entries yet.</p>`}</div></${Sheet}>`;
}
function Manage({ onOpen }) {
  if (!useEditing()) return null;
  return html`<section class="card wide"><div class="chips">${[['buttons', 'drop', 'Water buttons'], ['goals', 'target', 'Goals'], ['history', 'scales', 'Weight history']].map(([key, i, t]) => html`<button class="chip" onClick=${() => { buzz(); onOpen(key); }}><${Icon} n=${i} fill size=${16}/>${t}</button>`)}</div></section>`;
}

export default function Health() {
  useStore(); const day = dayKey(), [sheet, setSheet] = useState(null), close = () => setSheet(null);
  const found = findings(gather(), day).find(f => /^(sleep|water|run|workout|steps|weight|bedtime|food)/.test(f.id));
  const move = sum(list('workout').filter(w => w.day === day).map(w => w.minutes || 0)), oz = sum(list('water').filter(w => w.day === day).map(w => w.oz)), hours = get('sleep:' + day)?.hours ?? get('checkin:am:' + day)?.hours ?? null;
  const linked = ['weight', 'sleep', 'workout', 'nutrition', 'steps'].some(kind => list(kind).some(d => d.source === 'health'));
  return html`<${Page} title="Health" editable sub=${found?.text || 'Log water, sleep or a workout to start seeing patterns'}>
    <${Manage} onOpen=${setSheet}/><${Summary} move=${move} oz=${oz} goal=${settings().waterGoal} hours=${hours} onGoal=${setSheet}/>
    ${!linked && html`<button class="card wide hx-link" onClick=${() => go('settings')}><${Icon} n="link" size=${16}/><span>Connect Apple Health for sleep, workouts and steps</span><${Icon} n="caret-right" size=${13}/></button>`}
    <${Water} day=${day} onGoal=${setSheet}/><${WaterCharts} day=${day}/><${Sleep} day=${day} onAdd=${() => setSheet('sleep')}/><${Weight} day=${day} onGoal=${setSheet}/><${Exercise} day=${day}/><${Running} day=${day}/><${Food} day=${day} onGoal=${setSheet}/><${Steps} day=${day} onGoal=${setSheet}/><${Heart} day=${day}/>
  </${Page}>
    ${sheet === 'buttons' && html`<${ButtonsSheet} onClose=${close}/>`}${(sheet === 'goals' || sheet?.endsWith('Goal')) && html`<${GoalsSheet} focus=${sheet} onClose=${close}/>`}${sheet === 'sleep' && html`<${SleepSheet} day=${day} old=${get('sleep:' + day)} onClose=${close}/>`}${sheet === 'history' && html`<${HistorySheet} onClose=${close}/>`}`;
}
