// Answers from the morning and night reports over time. Shown on the page each one belongs to.
import { PAIRS, NEW, pairedDays, pairStats } from './expectations.js';
import { bookHistory, QUESTIONS, ratingQuestion, ratingName } from './report-logic.js';
import { useEditing, buzz, html, useState, Card, Facts, LineChart, num, dayDate } from './ui.js';
import { list } from './store.js'; import { mean } from './data.js';
import { weekday } from './logic.js';
const current = new Set(QUESTIONS.map(q=>q.id));
const OF10 = ', out of 10', LEVEL = { none: 0, some: 1, 'a little': 1, 'a lot': 2 };
/** key -> [name, what it is, the report it comes from] */
export const ANSWERS = {
  ...Object.fromEntries(NEW.map(q=>[q.id,[q.short,q.short+(q.max===100?', out of 100':OF10),q.part]])),
  dreamRecall: ['Dream recall', 'Dream recall' + OF10, 'am'],
  noise: ['Expected noise', 'Expected noise' + OF10, 'am'],
  taskFriction: ['Starting difficulty', 'Starting difficulty' + OF10, 'am'],
  aloneTime: ['Time alone wanted', 'Time alone wanted' + OF10, 'am'],
  creative: ['Creative drive', 'Creative drive' + OF10, 'am'],
  wakeEase: ['Getting up', 'Getting up' + OF10, 'am'],
  distractions: ['Phone temptation', 'Phone temptation' + OF10, 'am'],
  heard: ['Feeling heard', 'Feeling heard' + OF10, 'pm'],
  belong: ['Belonging', 'Belonging' + OF10, 'pm'],
  learning: ['Learning', 'Learning' + OF10, 'pm'],
  challenge: ['Schoolwork difficulty', 'Schoolwork difficulty' + OF10, 'pm'],
  financialEase: ['Money comfort', 'Money comfort' + OF10, 'pm'],
  room: ['Comfort at home', 'Comfort at home' + OF10, 'pm'],
  play: ['Free time enjoyment', 'Free time enjoyment' + OF10, 'pm'],
  patience: ['Patience with yourself', 'Patience with yourself' + OF10, 'pm'],
  decisions: ['Decision fatigue', 'Decision fatigue' + OF10, 'pm'],
  priorities: ['Clear priorities', 'Clarity of priorities' + OF10, 'am'], realistic: ['Realistic plans', 'How realistic plans felt' + OF10, 'am'],
  quietTime: ['Uninterrupted time', 'Expected uninterrupted time' + OF10, 'am'], control: ['Control over time', 'Schedule flexibility' + OF10, 'am'],
  confidenceToday: ['Confidence in your values', 'Confidence in following your values' + OF10, 'am'],
  livedValues: ['Living your values', 'Choices matching your values' + OF10, 'pm'],
  meaning: ['Time well spent', 'How worthwhile your time felt' + OF10, 'pm'], interruptions: ['Interruptions', 'Frequency of interruptions' + OF10, 'pm'],
  unplug: ['Switching off', 'Ease of switching off' + OF10, 'pm'], readyTomorrow: ['Ready for tomorrow', 'Prepared for tomorrow' + OF10, 'pm'],
  support: ['Feeling supported', 'Feeling supported' + OF10, 'pm'],
  load: ['Day ahead', 'How packed your day felt' + OF10, 'am'], moveReady: ['Exercise readiness', 'Ready to exercise' + OF10, 'am'],
  socialEnergy: ['Social time wanted', 'Time wanted with others' + OF10, 'am'], attention: ['Mental clarity', 'How clear your head felt' + OF10, 'am'],
  downtime: ['Time to unwind', 'Time to unwind' + OF10, 'pm'], connection: ['Connection', 'Feeling connected' + OF10, 'pm'],
  progress: ['Project progress', 'Progress on personal projects' + OF10, 'pm'],
  feel: ['Sleep', 'How well you slept' + OF10, 'am'], energy: ['Energy', 'Your morning energy' + OF10, 'am'],
  body: ['Body', 'How your body felt' + OF10, 'am'], nerves: ['Worry', 'How worried you woke up' + OF10, 'am'], phoneBed: ['Phone in bed', '0 none, 1 some, 2 a lot', 'am'],
  stress: ['Stress', 'Your stress' + OF10, 'pm'], focus: ['Focus', 'How focused you were' + OF10, 'pm'], outgoing: ['Outgoing', 'How outgoing you were' + OF10, 'pm'],
  scroll: ['Scrolling', 'Mindless scrolling, 10 is a lot', 'pm'], studyHours: ['Studying', 'Hours studied', 'pm'], caffeineMg: ['Caffeine', 'Caffeine, mg', 'pm'],
};
for (const [id, spec] of Object.entries(ANSWERS)) spec[0]=ratingName(id,spec[0]);
function Prompt({id,part}) {
  return html`<p class="hq-prompt"><b>${part==='am'?'Morning':'Night'}</b> ${ratingQuestion(id)}</p>`;
}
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
export function BookTrends() {
  const checks = list('checkin');
  const books = list('book').map(b => ({ ...b, history: bookHistory(checks, b.id) })).sort((a,b)=>Number(!!b.history.length)-Number(!!a.history.length));
  const [id, set] = useState(null);
  const b = books.find(b => b.id === id) || books[0];
  if (!b) return null;
  const points = b.history.filter(x => x.score != null).map(x => ({ tick:`p. ${x.page}`, x: `p. ${x.page} · ${dayDate(x.day)}`, y: x.score }));
  const notes = b.history.filter(x => x.note?.trim()).reverse();
  return html`<${Card} title="Enjoyment by page" icon="book-open" c="orange" cls="wide">
    ${books.length > 1 ? html`<div class="chips">${books.map(x => html`<button class="chip" aria-pressed=${b.id === x.id} onClick=${() => { buzz(); set(x.id); }}>${x.title}</button>`)}</div>` : html`<b>${b.title}</b>`}
    <div class="hq-reading"><${LineChart} key=${b.id} points=${points} label="Enjoyment by page" format=${v => num(v,1) + '/10'}/></div>
    ${notes.length > 0 && html`<details><summary>Reading notes (${notes.length})</summary>${notes.map(x => html`<div class="row"><div style="overflow-wrap:anywhere"><small>p. ${x.page} · ${dayDate(x.day)}</small>${x.note}</div></div>`)}</details>`}
  </${Card}>`;
}

export function Predictions({ day }) {
  const checks = list('checkin');
  const [choice, setChoice] = useState(null);
  const groups = PAIRS.map(pair => ({pair, rows:pairedDays(checks,pair).filter(r=>!day || r.day === day).slice(-30)})).filter(g=>g.rows.length);
  if (!groups.length) return !day
    ? html`<${Card} title="Expected vs. actual" icon="chart-line" c="cyan"><${LineChart} points=${[]} label="Matched days" height=${92}/></${Card}>` : null;
  if (day) return html`<${Card} title="Morning vs. tonight" icon="chart-line" c="cyan">
    <div class="hq-pairs"><small>Rating</small><small>Expected</small><small>Actual</small><small>Gap</small>
    ${groups.map(({pair,rows:[r]})=>html`<span>${pair.label} <small>/${pair.max}</small></span><span>${num(r.am,1)}</span><b>${num(r.pm,1)}</b><span>${r.delta>0?'+':''}${num(r.delta,1)}</span>`)}</div>
  </${Card}>`;
  const {pair,rows} = groups.find(g=>g.pair.id === choice) || groups[0], stats = pairStats(rows);
  const fmt = n => num(n,1) + '/' + pair.max;
  return html`<${Card} title="Expected vs. actual" icon="chart-line" c="cyan" cls="wide">
    ${groups.length > 1 ? html`<select class="hq-metric" aria-label="Compare predictions" onChange=${e=>{buzz();setChoice(e.target.value);}}>
      ${groups.map(g=>html`<option value=${g.pair.id} selected=${g.pair.id === pair.id}>${g.pair.label}</option>`)}
    </select>` : html`<b>${pair.label}</b>`}
    <${Prompt} id=${pair.am} part="am"/><${Prompt} id=${pair.pm} part="pm"/>
    <${Facts} items=${[[fmt(stats.am),'AM avg'],[fmt(stats.pm),'PM avg'],[num(stats.error,1),'Avg miss']]}/>
    <div class="hq-key"><span>AM expected</span><span>PM actual</span><small>${stats.n} matched ${stats.n===1?'day':'days'}</small></div>

      ${html`<${LineChart} key=${pair.id} label=${pair.label} height=${132} points=${rows.map(r=>({x:dayDate(r.day),y:r.pm,caption:dayDate(r.day)+' · AM '+num(r.am,1)}))} compare=${rows.map(r=>r.am)} format=${fmt}/>`}
  </${Card}>`;
}

export function Trends({ page, keys = Object.keys(ANSWERS), title = 'How you have been feeling', c = 'violet' }) {
  if (page) keys = [...new Set([...keys, ...NEW.filter(q=>q.page===page).map(q=>q.id)])];
  const editing = useEditing();
  const checks = list('checkin'), has = keys.filter(k => ANSWERS[k]).map(k => [k, answers(checks, k)]).filter(([k,m]) => m.size || (current.has(k) && (!!page || keys.length<=4))).sort((a,b)=>Number(!!b[1].size)-Number(!!a[1].size)), [pick, set] = useState(null); if (!has.length) return null;
  const [key, map] = has.find(([k]) => k === pick) || has[0], [, what] = ANSWERS[key], days = [...map.keys()].sort().slice(-30), top = topWeekday(map);
  const latest = map.get(days.at(-1)), previous = map.get(days.at(-2));
  const of10 = what.endsWith(OF10) || key === 'scroll', fmt = v => v == null ? "—" : key === "phoneBed" ? ["None","Some","A lot"][v] : `${num(v, 1)}${key === 'dayGuess' ? '/100' : of10 ? '/10' : key === 'caffeineMg' ? ' mg' : key === 'studyHours' ? ' h' : ''}`;
  return html`<${Card} cls="wide" title=${title} icon="chart-line" c=${c} info=${key === 'scroll' || key === 'phoneBed' ? `${what}.` : undefined}>
    ${has.length === 1 && html`<p class="quiet">${ANSWERS[key][0]}</p>`}
    ${has.length > 4 ? html`<select aria-label="Choose an answer" style="width:100%;min-width:0;max-width:100%;min-height:44px;font-size:16px" onChange=${e => { buzz(); set(e.target.value); }}>
      ${has.map(([k]) => html`<option value=${k} selected=${key === k}>${ANSWERS[k][0]}</option>`)}
    </select>` : has.length > 1 && html`<div class="chips" role="group" aria-label="Choose an answer">${has.map(([k]) => html`<button key=${k} class="chip" aria-pressed=${k === key} onClick=${() => { buzz(); set(k); }}>${ANSWERS[k][0]}</button>`)}</div>`}
    <${Prompt} id=${key} part=${ANSWERS[key][2]}/>
    <div class="hq-reading"><${LineChart} key=${key} label=${ANSWERS[key][0]} points=${days.map(d => ({x:dayDate(d), y:map.get(d)}))} format=${fmt} height=${112}/></div>
    ${editing && days.length>0 && html`<a class="chip" href=${'#/report/'+ANSWERS[key][2]+'/'+days.at(-1)+'/edit'}>Edit latest report · ${dayDate(days.at(-1))}</a>`}
    ${map.size > 1 && html`<${Facts} items=${[[key === 'phoneBed' ? num(mean([...map.values()]),1)+'/2' : fmt(mean([...map.values()])), 'All-time avg'], [(latest > previous ? '+' : '') + num(latest-previous,1), 'vs. last'], top && [top.name, 'Highest avg']]}/>`}
  </${Card}>`;
}
