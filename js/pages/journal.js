// Days: the whole year in color, and every report he has written.
import { html, useState, useMemo, Icon, Card, Empty, Seg, Page, Sheet, LineChart, Bars, Scatter, Count, go, buzz, shortDate, num } from '../ui.js';
import { useStore, list, get, settings } from '../store.js';
import { dayKey, addDays, lastDays, toDate } from '../logic.js';
import { dayColor, dayWord, mean, byDay, sleepHours } from '../data.js';
import { openLog } from '../log.js'; import { monthBack } from '../people-logic.js';
import { ratingsOf, goodRun, rolling, weekdayAverages, bestWeekday, histogram, yearGrid, feedDays, yearBack, filled } from '../report-logic.js';
import { DayReport, longDay } from './report.js';

const WORDS = [95, 80, 65, 50, 35, 10], DAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
const LEGEND = `linear-gradient(90deg,${[1, 25, 50, 75, 100].map(dayColor).join()})`;
const nightOpen = day => { const h = new Date().getHours(); return day < dayKey() || h >= 18 || h < 4; };

function DaySheet({ day, setDay }) {
  const today = dayKey(), step = n => { buzz(); setDay(addDays(day, n)); }, open = part => { buzz(); setDay(null); go(`report/${part}/${day}/edit`); }, had = part => get(`checkin:${part}:${day}`);
  return html`<${Sheet} title=${longDay(day)} onClose=${() => setDay(null)}><div class="dy-nav"><button class="icon-btn" aria-label="Day before" onClick=${() => step(-1)}><${Icon} n="caret-left"/></button><span>${day === today ? 'Today' : day.slice(0, 4)}</span><button class="icon-btn" aria-label="Day after" disabled=${day >= today} onClick=${() => step(1)}><${Icon} n="caret-right"/></button></div>
    <${DayReport} key=${day} day=${day} part="all"/>
    <div class="split"><button class="btn soft" onClick=${() => open('am')}><${Icon} n="sun-horizon" fill size=${18}/>${had('am') ? 'Edit morning' : 'Add morning'}</button>${nightOpen(day) && html`<button class="btn soft" onClick=${() => open('pm')}><${Icon} n="moon-stars" fill size=${18}/>${had('pm') ? 'Edit night' : 'Add night'}</button>`}</div></${Sheet}>`;
}
function Year({ year, setYear, first, today, all, open }) {
  const last = +today.slice(0, 4), grid = useMemo(() => yearGrid(year), [year]);
  return html`<${Card} cls="wide" c="gold"><div class="dy-pick"><b>${year}</b><button class="icon-btn" aria-label="Year before" disabled=${year <= first} onClick=${() => { buzz(); setYear(year - 1); }}><${Icon} n="caret-left"/></button><button class="icon-btn" aria-label="Year after" disabled=${year >= last} onClick=${() => { buzz(); setYear(year + 1); }}><${Icon} n="caret-right"/></button></div>
    <div class="dy-year" style="margin-top:10px">${grid.map(m => html`<div key=${m.m}><h3>${toDate(m.days[0]).toLocaleDateString('en-US', { month: 'long' })}</h3><div class="dy-m">${m.days.map((d, i) => { const r = all.get(d), soon = d > today; return html`<button key=${d} class=${`${d === today ? 'now' : ''}${soon ? ' soon' : ''}${r == null ? ' none' : ''}`} disabled=${soon} style=${`background:${dayColor(r)}${i ? '' : `;grid-column-start:${m.lead + 1}`}`} aria-label=${`${shortDate(d)}${r == null ? '' : `, ${r}, ${dayWord(r)}`}`} onClick=${() => { buzz(); open(d); }}>${i + 1}</button>`; })}</div></div>`)}</div>
    <div class="dy-legend"><span>Terrible</span><i style=${`background:${LEGEND}`}></i><span>Amazing</span></div></${Card}>`;
}
function Numbers({ rated, year, today, open }) {
  const v = [...rated.values()], best = [...rated].reduce((a, b) => !a || b[1] >= a[1] ? b : a, null), wd = weekdayAverages(rated), top = bestWeekday(rated), run = goodRun(rated), sleep = new Map([...byDay('checkin', c => c.hours), ...sleepHours()]), hist = histogram(v), long = (d, o) => toDate(d).toLocaleDateString('en-US', o);
  const from = [...rated.keys()][0], to = [...rated.keys()].at(-1), days = []; for (let d = from; d <= to; d = addDays(d, 1)) days.push(d); const line = days.map(d => rated.get(d) ?? null), recent = mean(lastDays(today, 7).map(d => rated.get(d) ?? null));
  return html`<${Card} cls="wide" title=${`${v.length} rated ${v.length === 1 ? 'day' : 'days'} in ${year}`} icon="calendar-blank" c="gold"><div class="dy-counts">${WORDS.map(w => { const n = v.filter(r => dayWord(r) === dayWord(w)).length; return html`<div class=${n ? '' : 'zero'} style=${`background:${dayColor(w)}`}><b>${n}</b><span>${dayWord(w)}</span></div>`; })}</div></${Card}>
    <${Card} half title="Average day" icon="star" c="gold"><div class="big"><${Count} value=${mean(v)}/><small> ${dayWord(mean(v)).toLowerCase()}</small></div><p class="quiet">${recent == null ? 'Nothing rated this week' : `Last 7 days: ${num(recent)}`}</p></${Card}>
    <button class="card half press c-green" onClick=${() => { buzz(); open(best[0]); }}><header class="card-h"><${Icon} n="trophy" fill size=${15}/><h2>Best day</h2><${Icon} n="caret-right" size=${13} cls="more"/></header><div class="big">${best[1]}</div><p class="quiet">${long(best[0], { weekday: 'long', month: 'short', day: 'numeric' })}</p></button>
    <${Card} title="Every rating" icon="chart-line" c="gold"><${LineChart} label="Day ratings with their 7-day average" height=${130} points=${days.map((d, i) => ({ x: shortDate(d), y: line[i] }))} compare=${rolling(line)}/>${v.length > 1 && html`<p class="quiet">Dashed line: 7-day average</p>`}</${Card}>
    <${Card} half title="Best weekday" icon="sun" c="orange"><div class="big" style="font-size:20px">${top ? DAYS[top.i] : '--'}</div><${Bars} height=${74} label="Average rating by weekday" rest=${top ? `${num(top.avg)} on average` : 'Clear after a week'} bars=${wd.map((w, i) => ({ label: DAYS[i][0], full: DAYS[i], value: w?.avg ?? null, hi: i === top?.i, color: w ? dayColor(w.avg) : null }))}/></${Card}>
    <${Card} half title="Good days in a row" icon="fire" c="red"><div class="big"><${Count} value=${run.n}/><small> at most</small></div><p class="quiet">${run.n > 1 ? `${shortDate(run.from)} to ${shortDate(run.to)}` : 'A good day is 60 or more'}</p><p class="quiet" style="margin-top:8px">${v.filter(r => r >= 60).length} of ${v.length} days were good</p></${Card}>
    <${Card} title="How your days spread out" icon="chart-bar" c="blue"><${Bars} label="Days by rating" format=${n => `${n} ${n === 1 ? 'day' : 'days'}`} rest="Bad days on the left, great days on the right" bars=${hist.map((n, i) => ({ label: String(i * 10 + 10), full: `rated ${i * 10 + 1} to ${i * 10 + 10}`, value: n, color: dayColor(i * 10 + 5) }))}/></${Card}>
    <${Card} title="Sleep and your day" icon="moon-stars" c="violet"><${Scatter} label="Day rating against hours slept" xLabel="Hours slept" yLabel="Rating" fx=${x => `${num(x, 1)} h`} points=${[...rated].filter(([d]) => sleep.get(d) > 0).map(([d, r]) => ({ x: sleep.get(d), y: r, label: shortDate(d) }))}/></${Card}>`;
}
const Line = (icon, text, cls = '') => filled(text) && html`<p><${Icon} n=${icon} fill size=${14} cls=${cls}/><span>${text}</span></p>`;
function DayRow({ x, tag, open }) {
  const r = x.pm?.rating;
  return html`<button class="card press dy-day" onClick=${() => { buzz(); open(x.day); }}><span class=${`dy-chip${r == null ? ' none' : ''}`} style=${`background:${dayColor(r)}`}>${r ?? '--'}</span><div><header><b>${tag || toDate(x.day).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}</b>${r != null && html`<small>${dayWord(r)}</small>`}</header>
    ${Line('target', x.am?.plan)}${Line('sparkle', x.am?.excited)}${x.moments.map(m => Line(m.good ? 'thumbs-up' : 'thumbs-down', m.text, m.good ? 'up' : 'down'))}${Line('arrow-up', x.pm?.better)}${Line('note-pencil', x.pm?.note)}</div><${Icon} n="caret-right" size=${14}/></button>`;
}

export default function Days() {
  useStore(); const today = dayKey(), [picked, setYear] = useState(null), year = picked ?? +today.slice(0, 4), [day, setDay] = useState(null), [q, setQ] = useState(''), [filter, setFilter] = useState('all'), [shown, setShown] = useState(14);
  const checks = list('checkin'), moments = list('moment'), start = settings().startDay, all = ratingsOf(checks, null, today), rated = new Map([...ratingsOf(checks, start, today)].filter(([d]) => +d.slice(0, 4) === year));
  const every = feedDays(checks, moments, today), feed = q || filter !== 'all' ? feedDays(checks, moments, today, { q, filter }) : every, first = +(every.at(-1)?.day || today).slice(0, 4), practice = [...all.keys()].some(d => +d.slice(0, 4) === year && !rated.has(d));
  const then = [['A year ago', yearBack(today)], ['A month ago', monthBack(today)]].map(([t, d]) => [t, every.find(x => x.day === d)]).filter(x => x[1]);
  return html`<${Page} title="Days" sub="Tap any day to read it" back="more">
    <${Year} year=${year} setYear=${setYear} first=${first} today=${today} all=${all} open=${setDay}/>
    ${practice && html`<p class="quiet wide">Practice days before ${shortDate(start)} keep their color but do not count below.</p>`}
    ${then.map(([t, x]) => html`<${DayRow} key=${t} x=${x} tag=${`${t}, ${shortDate(x.day)}`} open=${setDay}/>`)}
    ${rated.size ? html`<${Numbers} rated=${rated} year=${year} today=${today} open=${setDay}/>` : html`<${Card} cls="wide" c="gold"><${Empty} icon="moon-stars" text=${year < +today.slice(0, 4) ? `No rated days count in ${year}.` : 'Rate a day in the night report and it gets its color here.'} action=${nightOpen(today) && year === +today.slice(0, 4) ? 'Rate today' : null} onAction=${() => go('report/pm')}/></${Card}>`}
    <section class="dy-find wide"><h2 class="rp-h">Look back</h2><input type="search" placeholder="Search your days" aria-label="Search your days" value=${q} onInput=${e => { setQ(e.target.value); setShown(14); }}/><${Seg} label="Show" options=${[['all', 'Everything'], ['good', 'Good things'], ['bad', 'Bad things']]} value=${filter} onChange=${v => { buzz(); setFilter(v); setShown(14); }}/>
      <div class="chips"><button class="chip c-green" onClick=${() => { buzz(); openLog('good'); }}><${Icon} n="thumbs-up" fill size=${16}/>Add good</button><button class="chip c-red" onClick=${() => { buzz(); openLog('bad'); }}><${Icon} n="thumbs-down" fill size=${16}/>Add bad</button></div></section>
    ${feed.slice(0, shown).map(x => html`<${DayRow} key=${x.day} x=${x} open=${setDay}/>`)}
    ${!feed.length && html`<p class="quiet wide">${q ? `Nothing found for "${q}".` : 'Your reports and moments will show up here.'}</p>`}
    ${feed.length > shown && html`<button class="btn soft wide" onClick=${() => { buzz(); setShown(shown + 30); }}>Show older days</button>`}
  </${Page}>${day && html`<${DaySheet} day=${day} setDay=${setDay}/>`}`;
}
