// Answers from the morning and night reports over time. Shown on the page each one belongs to.
import { html, useState, Card, Facts, LineChart, num, dayDate } from './ui.js';
import { list } from './store.js'; import { mean } from './data.js';
import { dayKey, lastDays, weekday } from './logic.js';
const OF10 = ', out of 10', LEVEL = { none: 0, some: 1, 'a little': 1, 'a lot': 2 };
/** key -> [name, what it is, the report it comes from] */
export const ANSWERS = {
  load: ['Day ahead', 'How packed your day felt' + OF10, 'am'], moveReady: ['Exercise readiness', 'Ready to exercise' + OF10, 'am'],
  socialEnergy: ['Social time wanted', 'Time wanted with others' + OF10, 'am'], attention: ['Mental clarity', 'How clear your head felt' + OF10, 'am'],
  downtime: ['Time to unwind', 'Time to unwind' + OF10, 'pm'], connection: ['Connection', 'Feeling connected' + OF10, 'pm'],
  progress: ['Project progress', 'Progress on personal projects' + OF10, 'pm'],
  feel: ['Sleep', 'How well you slept' + OF10, 'am'], energy: ['Energy', 'Your morning energy' + OF10, 'am'],
  body: ['Body', 'How your body felt' + OF10, 'am'], nerves: ['Worry', 'How worried you woke up' + OF10, 'am'], phoneBed: ['Phone in bed', '0 none, 1 some, 2 a lot', 'am'],
  stress: ['Stress', 'Your stress' + OF10, 'pm'], focus: ['Focus', 'How focused you were' + OF10, 'pm'], outgoing: ['Outgoing', 'How outgoing you were' + OF10, 'pm'],
  scroll: ['Scrolling', 'Mindless scrolling, 10 is a lot', 'pm'], studyHours: ['Studying', 'Hours studied', 'pm'], caffeineMg: ['Caffeine', 'Caffeine, mg', 'pm'],
};
const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** Map of day -> number. The other report's answer fills in when the main one is missing. */
export function answers(checkins, key) {
  const part = ANSWERS[key][2], m = new Map();
  for (const c of [...checkins].sort((a, b) => (a.part === part) - (b.part === part))) { const v = LEVEL[c[key]] ?? c[key]; if (c.day && Number.isFinite(v)) m.set(c.day, v); }
  return m;
}
/** The weekday with the highest average, once two weekdays have at least two answers each. */
export function topWeekday(map) {
  const by = new Map(); for (const [d, v] of map) by.set(weekday(d), [...(by.get(weekday(d)) || []), v]);
  const all = [...by].filter(([, v]) => v.length > 1).map(([w, v]) => [NAMES[w], mean(v)]).sort((a, b) => b[1] - a[1]);
  return all.length > 1 && all[0][1] > all[1][1] ? { name: all[0][0], avg: all[0][1] } : null;
}
export function Trends({ keys = Object.keys(ANSWERS), title = 'How you have been feeling', c = 'violet' }) {
  const checks = list('checkin'), has = keys.filter(k => ANSWERS[k]).map(k => [k, answers(checks, k)]).filter(([, m]) => m.size), [pick, set] = useState(null); if (!has.length) return null;
  const [key, map] = has.find(([k]) => k === pick) || has[0], [, what] = ANSWERS[key], first = [...map.keys()].sort()[0], days = lastDays(dayKey(), 30).filter(d => d >= first), top = topWeekday(map);
  const of10 = what.endsWith(OF10) || key === 'scroll', fmt = v => `${num(v, 1)}${of10 ? '/10' : key === 'caffeineMg' ? ' mg' : key === 'studyHours' ? ' h' : ''}`, more = ['stress', 'nerves', 'scroll', 'phoneBed', 'caffeineMg'].includes(key);
  return html`<${Card} cls="wide" title=${title} icon="chart-line" c=${c} info=${key === 'scroll' || key === 'phoneBed' ? `${what}.` : undefined}>
    ${has.length > 1 && html`<div class="chips" role="group" aria-label="Choose an answer">${has.map(([k]) => html`<button key=${k} class="chip" aria-pressed=${k === key} onClick=${() => set(k)}>${ANSWERS[k][0]}</button>`)}</div>`}
    <${Facts} items=${[[fmt(mean([...map.values()])), 'avg'], top && [top.name.slice(0, 3), more ? 'highest day' : 'best day']]}/>
    ${map.size > 1 ? html`<${LineChart} key=${key} points=${days.map(d => ({ x: dayDate(d), y: map.get(d) ?? null }))} format=${fmt} height=${110}/>` : html`<p class="quiet">Needs one more answer</p>`}</${Card}>`;
}
