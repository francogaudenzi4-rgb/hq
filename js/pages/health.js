import { html, useState, Icon, Card, Sheet, Page, Field, Empty, Seg, Bars, LineChart, Meter, toast, buzz, num, shortDate, go } from '../ui.js';
import { useStore, list, get, add, put, patch, remove, settings, saveSettings } from '../store.js';
import { dayKey, addDays, daysBetween, lastDays, toDate, sleepScore, sum } from '../logic.js';
import { findings, bedOffset, weekStart, isRun } from '../insights.js';
import { WaterCard } from './today.js'; import { openLog } from '../log.js'; import { gather } from './stats.js';

const letter = d => toDate(d).toLocaleDateString('en-US', { weekday: 'narrow' });
const hm = h => { const m = Math.round(h * 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} hr ${m % 60} min`; };
const dec = v => num(v, 1);
const byDay = docs => new Map(docs.map(d => [d.day, d]));
const newest = docs => [...docs].sort((a, b) => a.day < b.day ? 1 : a.day > b.day ? -1 : (a.start || '') < (b.start || '') ? 1 : -1);
const del = (id, text) => { const undo = remove(id); buzz(); toast(text, undo); };
const week = (day, val) => lastDays(day, 7).map(d => ({ label: letter(d), value: val(d), hi: d === day }));
const ICONS = [[/run/i, 'person-simple-run'], [/tennis/i, 'tennis-ball'], [/basket/i, 'basketball'], [/weight|strength/i, 'barbell'], [/golf/i, 'golf'], [/walk|hik/i, 'person-simple-walk'], [/bik|cycl/i, 'bicycle']];
const iconFor = type => ICONS.find(([re]) => re.test(type))?.[1] || 'lightning';
const Del = ({ label, onClick }) => html`<button class="icon-btn" aria-label=${label} onClick=${onClick}><${Icon} n="trash" size=${20}/></button>`;

const BTN_ICONS = [['drop', 'Drop'], ['coffee', 'Cup'], ['pint-glass', 'Glass']];
function WaterSheet({ onClose }) {
  const btns = list('waterbtn').sort((a, b) => a.order - b.order), [goal, setGoal] = useState(settings().waterGoal), blank = { name: '', oz: '', icon: 'drop' }, [f, set] = useState(blank);
  const move = (i, by) => { const a = [...btns]; [a[i], a[i + by]] = [a[i + by], a[i]]; a.forEach((b, k) => b.order !== k && patch(b.id, { order: k })); };
  const save = e => { e.preventDefault(); if (!f.name.trim() || !(+f.oz > 0)) return; const d = { name: f.name.trim(), oz: +f.oz, icon: f.icon };
    if (f.id) patch(f.id, d); else add('waterbtn', { ...d, order: btns.length ? btns[btns.length - 1].order + 1 : 0 }); set(blank); toast('Button saved'); };
  return html`<${Sheet} title="Water goal and buttons" onClose=${onClose}>
    <form class="form" onSubmit=${e => { e.preventDefault(); saveSettings({ waterGoal: +goal }); toast('Goal saved'); }}><${Field} label="Daily goal (oz)"><input type="number" inputmode="numeric" min="8" max="400" required value=${goal} onInput=${e => setGoal(e.target.value)}/></${Field}><button class="btn soft">Save goal</button></form>
    <div>${btns.map((b, i) => html`<div class="row" key=${b.id}><${Icon} n=${b.icon || 'drop'} fill/><div><b>${b.name}</b><small>${b.oz} oz</small></div>
      <button class="icon-btn" aria-label=${`Move ${b.name} up`} disabled=${!i} onClick=${() => move(i, -1)}><${Icon} n="arrow-up" size=${20}/></button>
      <button class="icon-btn" aria-label=${`Move ${b.name} down`} disabled=${i === btns.length - 1} onClick=${() => move(i, 1)}><${Icon} n="arrow-down" size=${20}/></button>
      <button class="icon-btn" aria-label=${`Edit ${b.name}`} onClick=${() => set({ ...blank, ...b })}><${Icon} n="pencil-simple" size=${20}/></button>
      <${Del} label=${`Delete ${b.name}`} onClick=${() => { del(b.id, `${b.name} removed`); if (f.id === b.id) set(blank); }}/></div>`)}</div>
    <form class="form" onSubmit=${save}><h3>${f.id ? 'Edit button' : 'New button'}</h3><div class="split"><${Field} label="Name"><input required maxlength="24" value=${f.name} onInput=${e => set({ ...f, name: e.target.value })}/></${Field}><${Field} label="Ounces"><input type="number" inputmode="decimal" min="1" max="200" step="any" required value=${f.oz} onInput=${e => set({ ...f, oz: e.target.value })}/></${Field}></div>
      <div class="chips" role="group" aria-label="Icon">${BTN_ICONS.map(([i, t]) => html`<button type="button" class="chip" aria-pressed=${f.icon === i} onClick=${() => set({ ...f, icon: i })}><${Icon} n=${i} fill size=${18}/>${t}</button>`)}</div><button class="btn">${f.id ? 'Save button' : 'Add button'}</button></form></${Sheet}>`;
}
function WaterWeek({ day, onManage }) {
  const by = new Map(); for (const w of list('water')) by.set(w.day, (by.get(w.day) || 0) + w.oz);
  return html`<${Card} title="Water this week" icon="drop" action="Edit" onAction=${onManage}><${Bars} label="Ounces of water over 7 days" goal=${settings().waterGoal} bars=${week(day, d => by.get(d) ?? null)}/></${Card}>`;
}

const STAGES = [['deep', 'Deep', '#4a7fd6'], ['core', 'Core', '#7fc4ff'], ['rem', 'REM', '#d5ecff'], ['awake', 'Awake', '#66759c']];
function SleepSheet({ day, old, onClose }) {
  const [h, set] = useState(old?.hours ?? '');
  return html`<${Sheet} title="Last night" onClose=${onClose}><form class="form" onSubmit=${e => { e.preventDefault(); const id = 'sleep:' + day; put('sleep', id, { day, hours: +h, source: 'manual' }); buzz(); toast('Sleep saved', () => old ? put('sleep', id, old) : remove(id)); onClose(); }}>
    <${Field} label="Hours slept"><input autofocus type="number" inputmode="decimal" min="0.5" max="20" step="any" required value=${h} onInput=${e => set(e.target.value)}/></${Field}><button class="btn">Save sleep</button></form></${Sheet}>`;
}
function Sleep({ day, onAdd }) {
  const all = list('sleep'), by = byDay(all), s = by.get(day);
  const parts = s ? STAGES.map(([k, t, color]) => ({ t, color, h: k === 'awake' ? (s.awakeMin || 0) / 60 : s[k] || 0 })) : [];
  const staged = !!(s?.deep || s?.rem || s?.core), off = s ? bedOffset(all, day) : null;
  const score = off == null ? null : sleepScore({ hours: s.hours, awakeMin: s.awakeMin, bedOffsetMin: off });
  const bars = week(day, d => by.get(d)?.hours ?? null);
  return html`<${Card} title="Sleep" icon="moon-stars" action=${s?.source === 'manual' ? 'Edit' : null} onAction=${onAdd}>
    ${s ? html`<div class="big">${dec(s.hours)}<small> hours last night</small></div>${score != null && html`<p class="quiet">Score ${score} of 100, our estimate</p>`}`
      : html`<p class="quiet">Nothing for last night yet.</p><button class="btn soft" style="margin-top:10px" onClick=${onAdd}>Add hours</button>`}
    ${staged && html`<div class="stages" role="img" aria-label=${parts.map(p => `${p.t} ${hm(p.h)}`).join(', ')}>${parts.map(p => html`<i style=${`flex:${p.h};background:${p.color}`}></i>`)}</div>
      <ul class="legend">${parts.map(p => html`<li><i style=${`background:${p.color}`}></i>${p.t} <b>${hm(p.h)}</b></li>`)}</ul>`}
    ${bars.some(b => b.value != null) && html`<div style="margin-top:14px"><${Bars} label="Hours slept over 7 nights" format=${dec} bars=${bars}/></div>`}</${Card}>`;
}

function Exercise({ day }) {
  const all = newest(list('workout').filter(w => w.day <= day)), from = weekStart(day), mins = sum(all.filter(w => w.day >= from).map(w => w.minutes || 0));
  const strip = Array.from({ length: 7 }, (_, i) => addDays(day, i - 3));
  return html`<${Card} title="Exercise" icon="person-simple-run" action="Log" onAction=${() => openLog('workout')}>
    <div class="strip">${strip.map(d => { const w = all.filter(x => x.day === d), types = w.map(x => x.type).join(', '); return html`<div class=${d === day ? 'now' : ''} aria-label=${`${shortDate(d)}: ${types || (d === day ? 'Nothing yet' : d > day ? 'Upcoming' : 'No exercise')}`} role="group">
      <small>${letter(d)}</small><span>${w.length ? html`<${Icon} n=${iconFor(w[0].type)} fill size=${24}/>` : ''}</span><small>${w.length > 1 ? `+${w.length - 1}` : ''}</small></div>`; })}</div>
    ${!all.some(w => w.day === day) && html`<p class="quiet" style="margin-top:8px">Nothing yet today.</p>`}
    <div class="big" style="margin:14px 0 4px">${num(mins)}<small> minutes this week</small></div>
    ${all.length ? all.slice(0, 5).map(w => html`<div class="row" key=${w.id}><${Icon} n=${iconFor(w.type)} fill/><div><b>${w.type}</b><small>${shortDate(w.day)}, ${num(w.minutes)} min${w.miles ? `, ${num(w.miles, 2)} mi` : ''}</small></div><${Del} label=${`Delete ${w.type} on ${shortDate(w.day)}`} onClick=${() => del(w.id, `${w.type} deleted`)}/></div>`) : html`<p class="quiet">Log your first workout and it lands here.</p>`}</${Card}>`;
}

const pace = r => { const s = Math.round(r.minutes / r.miles * 60); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
function Running({ day }) {
  const runs = newest(list('workout').filter(w => isRun(w) && w.day <= day));
  if (!runs.length) return html`<${Card} title="Running" icon="path"><${Empty} icon="person-simple-run" text="Log a run with miles to see weekly distance and pace." action="Log a run" onAction=${() => openLog('workout')}/></${Card}>`;
  const by = new Map(); for (const r of runs) by.set(weekStart(r.day), (by.get(weekStart(r.day)) || 0) + (r.miles || 0));
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(weekStart(day), (i - 7) * 7)), measured = runs.filter(r => r.miles > 0);
  const paced = measured.filter(r => r.miles >= .25 && r.minutes > 0), fast = paced.sort((a, b) => a.minutes / a.miles - b.minutes / b.miles)[0];
  const year = sum(measured.filter(r => r.day.startsWith(day.slice(0, 4))).map(r => r.miles));
  return html`<${Card} title="Running" icon="path"><div class="big">${num(year, 1)}<small> miles this year</small></div>
    <div style="margin:14px 0 10px"><${Bars} label="Miles per week, last 8 weeks" format=${dec} bars=${weeks.map(w => ({ label: w.slice(5).split('-').map(Number).join('/'), value: by.get(w) ?? null, hi: w === weekStart(day) }))}/></div>
    ${measured.length > 0 && html`<div class="split"><div><b>${num(Math.max(...measured.map(r => r.miles)), 2)} mi</b><br/><small>longest run</small></div>${fast && html`<div><b>${pace(fast)} /mi</b><br/><small>fastest average pace</small></div>`}</div>`}
    <div style="margin-top:10px">${runs.slice(0, 3).map(r => html`<div class="row" key=${r.id}><div><b>${r.miles ? `${num(r.miles, 2)} mi` : `${num(r.minutes)} min`}</b><small>${shortDate(r.day)}</small></div>${r.miles > 0 && r.minutes > 0 && html`<span class="end">${pace(r)} /mi</span>`}</div>`)}</div></${Card}>`;
}

function HistorySheet({ onClose }) {
  const all = newest(list('weight')), [edit, set] = useState(null);
  return html`<${Sheet} title="Weight history" onClose=${onClose}><div>${all.length ? all.map(w => edit?.id === w.id
    ? html`<form class="row" key=${w.id} onSubmit=${e => { e.preventDefault(); const { id, ...old } = w; put('weight', id, { ...old, lb: +edit.lb, source: 'manual' }); set(null); toast('Weight saved', () => put('weight', id, old)); }}><div><input autofocus aria-label=${`Pounds on ${shortDate(w.day)}`} type="number" inputmode="decimal" min="50" max="600" step="any" required value=${edit.lb} onInput=${e => set({ id: w.id, lb: e.target.value })}/></div><button class="chip">Save</button><button type="button" class="chip" onClick=${() => set(null)}>Cancel</button></form>`
    : html`<div class="row" key=${w.id}><div><b>${num(w.lb, 1)} lb</b><small>${shortDate(w.day)}, ${w.day.slice(0, 4)}</small></div><button class="icon-btn" aria-label=${`Edit ${shortDate(w.day)}`} onClick=${() => set({ id: w.id, lb: w.lb })}><${Icon} n="pencil-simple" size=${20}/></button><${Del} label=${`Delete ${shortDate(w.day)}`} onClick=${() => del(w.id, 'Weight deleted')}/></div>`) : html`<p class="quiet">No entries yet.</p>`}</div></${Sheet}>`;
}
const RANGES = [[7, 'Week'], [30, 'Month'], [90, '3 months'], [365, 'Year'], [0, 'All']];
function Weight({ day, onHistory }) {
  const all = newest(list('weight').filter(w => w.day <= day)), by = byDay(all), [range, setRange] = useState(30), goal = settings().weightGoal;
  if (!all.length) return html`<${Card} title="Weight" icon="scales"><${Empty} icon="scales" text="Save a weigh-in to start your trend line." action="Add weight" onAction=${() => openLog('weight')}/></${Card}>`;
  const first = all[all.length - 1].day, days = range || daysBetween(first, day) + 1, keys = lastDays(day, days), inside = all.filter(w => w.day >= keys[0]);
  const change = inside.length > 1 ? inside[0].lb - inside[inside.length - 1].lb : null;
  return html`<${Card} title="Weight" icon="scales" action="History" onAction=${onHistory}><${Seg} label="Range" options=${RANGES} value=${range} onChange=${setRange}/>
    <div style="margin:12px 0"><${LineChart} key=${range} label="Weight in pounds" format=${dec} goal=${goal || null} points=${keys.map(d => ({ x: shortDate(d), y: by.get(d)?.lb ?? null }))}/></div>
    <p class="quiet">${change == null ? `Latest ${dec(all[0].lb)} lb on ${shortDate(all[0].day)}` : `${change > 0 ? '+' : ''}${dec(change)} lb over this range`}</p>
    <button class="btn soft" style="margin-top:12px" onClick=${() => openLog('weight')}>Add weight</button></${Card}>`;
}

function Food({ day }) {
  const by = byDay(list('nutrition')), f = by.get(day), goal = settings().calorieGoal, bars = week(day, d => by.get(d)?.calories ?? null);
  return html`<${Card} title="Food" icon="bowl-food">
    ${f?.calories != null ? html`<div class="big">${num(f.calories)}<small> of ${num(goal)} cal</small></div><div style="margin:10px 0"><${Meter} label="Calories today" value=${f.calories} max=${goal}/></div>
      <div class="macros">${[['protein', 'Protein'], ['carbs', 'Carbs'], ['fat', 'Fat']].map(([k, t]) => html`<div><b>${f[k] == null ? '--' : `${num(f[k])} g`}</b><small>${t}</small></div>`)}</div>`
      : html`<p class="quiet">Nothing logged today. Add your totals to compare with ${num(goal)} calories.</p>`}
    ${bars.some(b => b.value != null) && html`<div style="margin-top:14px"><${Bars} label="Calories over 7 days" goal=${goal} bars=${bars}/></div>`}
    <button class="btn soft" style="margin-top:12px" onClick=${() => openLog('food')}>${f ? 'Update food' : 'Log food'}</button></${Card}>`;
}

function Heart({ day }) {
  const all = newest(list('steps').filter(s => s.day <= day)); if (!all.length) return null;
  const by = byDay(all), st = all.find(s => s.steps != null), hr = all.find(s => s.restingHr != null), when = d => d === day ? 'today' : shortDate(d);
  return html`<${Card} title="Heart and steps" icon="heartbeat"><div class="split">
    ${st && html`<div><div class="big">${num(st.steps)}</div><small>steps ${when(st.day)}</small></div>`}${hr && html`<div><div class="big">${num(hr.restingHr)}<small> bpm</small></div><small>resting, ${when(hr.day)}</small></div>`}</div>
    <div style="margin-top:14px"><${Bars} label="Steps over 7 days" format=${v => v >= 1000 ? `${dec(v / 1000)}k` : num(v)} bars=${week(day, d => by.get(d)?.steps ?? null)}/></div></${Card}>`;
}

export default function Health() {
  useStore(); const day = dayKey(), [sheet, setSheet] = useState(null), close = () => setSheet(null);
  const found = findings(gather(), day).find(f => /^(sleep|water|run|workout|steps|weight)/.test(f.id));
  const linked = ['weight', 'sleep', 'workout', 'nutrition', 'steps'].some(k => list(k).some(d => d.source === 'health'));
  return html`<${Page} title="Health" sub=${found?.text || 'Log water, sleep or a workout to start seeing patterns'}>
    <${WaterCard} day=${day}/><${WaterWeek} day=${day} onManage=${() => setSheet('water')}/><${Sleep} day=${day} onAdd=${() => setSheet('sleep')}/><${Exercise} day=${day}/><${Running} day=${day}/><${Weight} day=${day} onHistory=${() => setSheet('history')}/><${Food} day=${day}/><${Heart} day=${day}/>
    ${!linked && html`<section class="card wide"><p class="quiet">Sleep, workouts and steps can fill in on their own.</p><button class="link" style="margin:6px 0 0" onClick=${() => go('settings')}>Connect Apple Health</button></section>`}
    ${sheet === 'water' && html`<${WaterSheet} onClose=${close}/>`}${sheet === 'sleep' && html`<${SleepSheet} day=${day} old=${get('sleep:' + day)} onClose=${close}/>`}${sheet === 'history' && html`<${HistorySheet} onClose=${close}/>`}
  </${Page}>`;
}
