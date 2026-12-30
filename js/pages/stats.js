import { html, Icon, Card, Page, Empty, Bars, Heat, num, go } from '../ui.js';
import { useStore, list, settings } from '../store.js';
import { dayKey, weekday, addDays } from '../logic.js';
import { KINDS, findings, unlocks, dailyCompletion, byWeekday, habitTable, yearNumbers, monthReview, trackedDays } from '../insights.js';

export const gather = () => ({ settings: settings(), ...Object.fromEntries(KINDS.map(k => [k, list(k)])) });
const Nums = ({ items }) => html`<dl class="nums">${items.map(([v, t]) => html`<div><dt>${t}</dt><dd>${v}</dd></div>`)}</dl>`;

export default function Stats() {
  useStore(); const day = dayKey(), data = gather();
  if (!trackedDays(data, day).size) return html`<${Page} title="Stats" back="more"><section class="card wide"><${Empty} icon="chart-line" text="Tick a habit or log water today. Records show up after 7 days of tracking." action="Go to today" onAction=${() => go('today')}/></section></${Page}>`;
  const found = findings(data, day).slice(0, 6), next = unlocks(data, day), completion = dailyCompletion(data, day), table = habitTable(data, day);
  const pad = completion.length ? weekday(completion[0].day) : 0;
  const cells = [...Array.from({ length: pad }, (_, i) => ({ key: addDays(completion[0].day, i - pad), level: null })), ...completion.map(c => ({ key: c.day, level: c.pct == null ? null : c.pct / 100 }))];
  const wd = byWeekday(completion, day), y = yearNumbers(data, day), m = monthReview(data, day);
  return html`<${Page} title="Stats" back="more" sub=${found[0]?.text || next}>
    <${Card} title="Worth knowing" icon="star" cls="wide">${found.length ? found.map(f => html`<div class="row"><span class="dot"><${Icon} n=${f.icon} fill/></span><div><b>${f.text}</b><small>${f.detail}</small></div></div>`) : html`<p class="quiet">Nothing stands out yet.</p>`}${next && html`<p class="quiet" style="margin-top:10px">${next}</p>`}</${Card}>
    <${Card} title="Every day so far" icon="squares-four" cls="wide"><${Heat} cells=${cells} label=${`Habit completion for ${completion.length} days`}/><p class="quiet" style="margin-top:10px">Brighter gold means more habits done that day.</p></${Card}>
    ${table.length > 0 && html`<${Card} title="Most consistent" icon="list-checks"><table class="habit-table"><thead><tr><th scope="col">Habit</th><th scope="col">Kept</th><th scope="col">Streak</th><th scope="col">Best</th></tr></thead>
      <tbody>${table.map(h => html`<tr key=${h.id}><th scope="row">${h.name}</th><td>${h.kept}/${h.total}</td><td>${h.streak}</td><td>${h.best}</td></tr>`)}</tbody></table></${Card}>`}
    <${Card} title=${`${day.slice(0, 4)} in numbers`} icon="hash"><${Nums} items=${[[num(y.days), 'days tracked'], [num(y.miles, 1), 'miles run'], [num(y.water), 'oz of water'], [num(y.water / 8), 'glasses of 8 oz'], [num(y.slept), 'hours slept'], [num(y.pages), 'pages read'], [num(y.workouts), 'workouts']]}/></${Card}>
    ${wd.some(v => v != null) && html`<${Card} title="By weekday" icon="chart-bar"><${Bars} label="Average habit completion by weekday, percent" format=${v => `${v}%`} bars=${[1, 2, 3, 4, 5, 6, 0].map(i => ({ label: 'SMTWTFS'[i], value: wd[i], hi: i === weekday(day) }))}/></${Card}>`}
    <${Card} title=${m.soFar ? `${m.name} so far` : `${m.name} in review`} icon="calendar-blank">
      ${m.pct != null && html`<div class="big">${m.pct}%<small> of habits done on average</small></div>`}
      <${Nums} items=${[[num(m.days), 'days tracked'], [num(m.perfect), 'perfect days'], [num(m.workouts), 'workouts'], [num(m.miles, 1), 'miles run'], ...(m.sleepAvg != null ? [[num(m.sleepAvg, 1), 'hours of sleep a night']] : []), ...(m.weightChange != null ? [[(m.weightChange > 0 ? '+' : '') + num(m.weightChange, 1), 'lb change']] : [])]}/></${Card}>
  </${Page}>`;
}
