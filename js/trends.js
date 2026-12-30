// Answers from the morning and night reports over time. Shown on the page each one belongs to.
import { html, useState, Card, LineChart, num, dayDate } from './ui.js';
import { list } from './store.js'; import { mean } from './data.js';
import { dayKey, lastDays, weekday } from './logic.js';
const OF10 = ', out of 10', LEVEL = { none: 0, some: 1, 'a little': 1, 'a lot': 2 };
/** key -> [name, what it is, the report it comes from] */
export const ANSWERS = {
  feel: ['Sleep', 'How well you slept' + OF10, 'am'], energy: ['Energy', 'Your energy' + OF10, 'pm'], mood: ['Mood', 'Your morning mood' + OF10, 'am'], motivation: ['Motivation', 'How ready you felt' + OF10, 'am'],
  body: ['Body', 'How your body felt' + OF10, 'pm'], nerves: ['Worry', 'How worried you woke up' + OF10, 'am'], confidence: ['Confidence', 'Your confidence' + OF10, 'am'], phoneBed: ['Phone in bed', '0 none, 1 some, 2 a lot', 'am'],
  stress: ['Stress', 'Your stress' + OF10, 'pm'], focus: ['Focus', 'How focused you were' + OF10, 'pm'], fun: ['Fun', 'How fun the day was' + OF10, 'pm'], social: ['Social', 'How social the day was' + OF10, 'pm'], outgoing: ['Outgoing', 'How outgoing you were' + OF10, 'pm'],
  proud: ['Proud', 'How proud you were' + OF10, 'pm'], eating: ['Eating', 'How well you ate' + OF10, 'pm'], scroll: ['Scrolling', 'Mindless scrolling, 10 is a lot', 'pm'], studyHours: ['Studying', 'Hours studied', 'pm'], outside: ['Outside', '0 none, 1 a little, 2 a lot', 'pm'], caffeine: ['Caffeine', 'Drinks with caffeine', 'pm'],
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
  const checks = list('checkin'), has = keys.map(k => [k, answers(checks, k)]).filter(([, m]) => m.size), [pick, set] = useState(null); if (!has.length) return null;
  const [key, map] = has.find(([k]) => k === pick) || has[0], [, what] = ANSWERS[key], first = [...map.keys()].sort()[0], days = lastDays(dayKey(), 30).filter(d => d >= first), top = topWeekday(map);
  return html`<${Card} cls="wide" title=${title} icon="chart-line" c=${c}>
    ${has.length > 1 && html`<div class="chips" role="group" aria-label="Choose an answer">${has.map(([k]) => html`<button key=${k} class="chip" aria-pressed=${k === key} onClick=${() => set(k)}>${ANSWERS[k][0]}</button>`)}</div>`}
    <p class="quiet">${what}. Average ${num(mean([...map.values()]), 1)}${top ? `, highest on ${top.name}s (${num(top.avg, 1)})` : ''}.</p>
    ${map.size > 1 ? html`<${LineChart} key=${key} points=${days.map(d => ({ x: dayDate(d), y: map.get(d) ?? null }))} height=${110}/>` : html`<p class="quiet">The chart starts with your second answer.</p>`}</${Card}>`;
}
