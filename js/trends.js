// Answers from the morning and night reports over time. Shown on the page each one belongs to.
import { PAIRS, pastPairs, pastTopics, NEW, pairedDays, pairStats } from './expectations.js';
import { duration } from './screen-logic.js';
import { restedScore, bookHistory, QUESTIONS, ratingQuestion, ratingName } from './report-logic.js';
import { useEditing, buzz, html, useState, Sheet, Spark, Ratio, shortDate, Card, Facts, LineChart, num, dayDate } from './ui.js';
import { list } from './store.js'; import { mean } from './data.js';
import { weekday, dayKey } from './logic.js';
const current = new Set(QUESTIONS.map(q=>q.id));
const OF10 = ', out of 10', LEVEL = { none: 0, some: 1, 'a little': 1, 'a lot': 2 };
/** key -> [name, what it is, the report it comes from] */
export const ANSWERS = {
  rested:['Morning rest','Rested'+OF10,'am'],
  soloMinutes:['Time wanted alone','Minutes','am'],
  exerciseMood:['Desire to exercise','Exercise'+OF10,'am'],
  scrollMood:['Scrolling satisfaction','Satisfaction'+OF10,'pm'],
  ...Object.fromEntries([...NEW,...pastTopics].map(q=>[q.id,[q.short,q.short+(q.max===100?', out of 100':OF10),q.part]])),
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
export function SkillTrends() {
  const groups=new Map();
  for(const c of list('checkin')) if(c.skillName && Number.isFinite(c.skillProgress)){
    if(!groups.has(c.skillName)) groups.set(c.skillName,[]);
    groups.get(c.skillName).push({x:dayDate(c.day),day:c.day,y:c.skillProgress});
  }
  return [...groups].map(([skill,points])=>html`<${Card} key=${skill} title=${'Progress in '+skill} c="violet" icon="chart-line">
    <small>Compared with a month earlier · 5 is unchanged</small>
    <${LineChart} label=${skill} points=${points.sort((a,b)=>a.day.localeCompare(b.day)).slice(-30)} format=${v=>num(v,1)+'/10'} height=${80}/>
  </${Card}>`);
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
    ${notes.length > 0 && html`<section class="reading-notes"><h3>Reading notes · ${notes.length}</h3>${notes.map(x=>html`<article><header><b>Page ${x.page}</b><small>${dayDate(x.day)}</small></header><p>${x.note}</p></article>`)}</section>`}
  </${Card}>`;
}

export function Predictions({ day }) {
  const checks = list('checkin');
  const [choice, setChoice] = useState(null);
  const groups = (day?[...PAIRS,...pastPairs]:PAIRS).map(pair => ({pair, rows:pairedDays(checks,pair).filter(r=>!day || r.day === day).slice(-30)})).filter(g=>g.rows.length);
  if (!groups.length) return !day
    ? html`<${Card} title="Expected vs. actual" icon="chart-line" c="cyan"><${LineChart} points=${[]} label="Matched days" height=${92}/></${Card}>` : null;
  if (day) return html`<${Card} title="Morning vs. tonight" icon="chart-line" c="cyan">
    <div class="hq-pairs"><small>Rating</small><small>Expected</small><small>Actual</small><small>Gap</small>
    ${groups.map(({pair,rows:[r]})=>html`<span>${pair.label} <small>/${pair.max}</small></span><span>${num(r.am,1)}</span><b>${num(r.pm,1)}</b><span>${r.delta>0?'+':''}${num(r.delta,1)}</span>`)}</div>
  </${Card}>`;
  const {pair,rows} = groups.find(g=>g.pair.id === choice) || groups[0], stats = pairStats(rows);
  const fmt = n => num(n,1) + '/' + pair.max;
  return html`<${Card} title="Expected vs. actual" icon="chart-line" c="cyan" cls="wide">
    ${groups.length > 1 ? html`<div class="chips" aria-label="Compare predictions">${groups.map(g=>html`<button class="chip" aria-pressed=${g.pair===pair} onClick=${()=>{buzz();setChoice(g.pair.id);}}>${g.pair.label}</button>`)}</div>` : html`<b>${pair.label}</b>`}
    <${Prompt} id=${pair.am} part="am"/><${Prompt} id=${pair.pm} part="pm"/>
    <${Facts} items=${[[fmt(stats.am),'AM avg'],[fmt(stats.pm),'PM avg'],[num(stats.error,1),'Avg miss']]}/>
    <div class="hq-key"><span>AM expected</span><span>PM actual</span><small>${stats.n} matched ${stats.n===1?'day':'days'}</small></div>

      ${html`<${LineChart} key=${pair.id} label=${pair.label} height=${132} points=${rows.map(r=>({x:dayDate(r.day),y:r.pm,caption:dayDate(r.day)+' · AM '+num(r.am,1)}))} compare=${rows.map(r=>r.am)} format=${fmt}/>`}
  </${Card}>`;
}

// Rotate within a planning day, keeping each measure in exactly one group.
export function trendGroups(keys, checks, day, count) {
  const recorded = new Set();
  for (const row of checks) for (const [k,v] of Object.entries(row))
    if (row.day && Number.isFinite(LEVEL[v] ?? v)) recorded.add(k);
  const available = [...new Set(keys)].filter(k=>ANSWERS[k]);
  const answered = available.filter(k=>recorded.has(k));
  // Leave just one preview row on pages with little history.
  const visible = answered.concat(available.filter(k=>current.has(k) && !recorded.has(k)).slice(0,Math.max(0,2-answered.length)));
  count=Math.min(count,Math.max(1,Math.floor(visible.length/2)));
  const start = Math.floor(Date.parse(day)/86400000) % (visible.length || 1);
  const ordered = visible.slice(start).concat(visible.slice(0,start));
  return Array.from({length:count},(_,i)=>ordered.slice(Math.round(i*ordered.length/count),Math.round((i+1)*ordered.length/count)));
}

export function trendRows(page, keys, title, c, count) {
  const checks = list('checkin').map(c=>c.part==='am'?{...c,rested:restedScore(c)}:c);
  const all = (page ? [...keys,...NEW.filter(q=>q.page===page).map(q=>q.id)] : keys.length ? keys : Object.keys(ANSWERS)).filter(k=>current.has(k));
  return trendGroups(all,checks,dayKey(),count).map((group,i)=>group.length
    ? html`<${TrendGrid} key=${title+i} keys=${group} checks=${checks} title=${title} c=${c}/>` : null);
}

function formatAnswer(key, v) {
  if (v == null) return '—';
  if (key==='soloMinutes') return duration(v);
  if (key === 'phoneBed') return ['None','Some','A lot'][v];
  return num(v,1)+(key==='dayGuess'?'/100':key==='caffeineMg'?' mg':key==='studyHours'?' h':'/10');
}

function TrendGrid({ keys, checks, title, c }) {
  const [pick,set] = useState(null);
  const editing = useEditing();
  const items = keys.map(key=>{
    const map=answers(checks,key), days=[...map.keys()].sort().slice(-30);
    return {key,map,days,values:days.map(d=>map.get(d))};
  });
  const chosen=items.find(x=>x.key===pick);
  return html`<section class="wide trend-grid" aria-label=${title}>
    ${items.map(({key,days,values})=>html`<button key=${key} class=${'card trend c-'+c} onClick=${()=>{buzz();set(key);}} aria-haspopup="dialog">
      <span>${ANSWERS[key][0]}</span>
      ${days.length ? html`<div><b><${Ratio} v=${formatAnswer(key,values.at(-1))}/></b><small>${shortDate(days.at(-1))}</small></div>
        <div class="trend-plot" aria-hidden="true"><${Spark} values=${values} dates=${days} height=${25}/></div>` : html`<small>No ratings yet</small>`}
    </button>`)}
  </section>
  ${chosen && html`<${Sheet} title=${ANSWERS[pick][0]} onClose=${()=>set(null)}>
    <${TrendDetail} item=${chosen} editing=${editing}/>
  </${Sheet}>`}`;
}

function TrendDetail({item:{key,map,days},editing}) {
  const top = topWeekday(map), fmt = v=>formatAnswer(key,v);
  const latest = map.get(days.at(-1)), previous = map.get(days.at(-2));
  return html`<div class="c-blue">
    <${Prompt} id=${key} part=${ANSWERS[key][2]}/>
    ${key==='rested' && html`<small>Earlier days use the average of sleep and energy, or the one rating recorded.</small>`}
    <div class="hq-reading"><${LineChart} key=${key} label=${ANSWERS[key][0]} points=${days.map(d => ({x:dayDate(d), y:map.get(d)}))} format=${fmt} height=${112}/></div>
    ${editing && days.length>0 && html`<a class="chip" href=${'#/report/'+ANSWERS[key][2]+'/'+days.at(-1)+'/edit'}>Edit latest report · ${dayDate(days.at(-1))}</a>`}
    ${map.size > 1 && html`<${Facts} items=${[[key === 'phoneBed' ? num(mean([...map.values()]),1)+'/2' : fmt(mean([...map.values()])), 'All-time avg'], [(latest>previous?'+':latest<previous?'−':'')+(key==='soloMinutes'?duration(Math.abs(latest-previous)):num(Math.abs(latest-previous),1)), 'vs. last'], top && [top.name, 'Highest avg']]}/>`}
  </div>`;
}
