// About you: what his own records say about him, one small experiment at a time, and notes to open later.
import { html, useState, useMemo, Icon, Card, Page, Sheet, Field, Bars, Meter, useEditing, buzz, burst, toast, num, money, dayDate, shortDate } from '../ui.js';
import { useStore, list, add, patch, remove, feed } from '../store.js';
import { dayKey, addDays, weekday } from '../logic.js';
import { startInfo, dayColor } from '../data.js';
import { gather } from '../gather.js'; import { findings } from '../insights.js'; import { movieList } from '../life.js';
import { monthsAfter } from '../people-logic.js'; import { semester } from '../school-logic.js';
import { METRICS, GROUPS, TESTS, dayRows, learned, soFar, unlockDay, bestDays, weekRecap, suggest, beginTest, liveTests, progress, favorites, capsules, canSeal } from '../me-logic.js';

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, longDate = d => `${dayDate(d)}, ${d.slice(0, 4)}`;
const Line = ({ icon, children }) => html`<p class="me-line"><${Icon} n=${icon} fill size=${16}/><span>${children}</span></p>`;
/** One inviting line in place of a part that has too little to go on. */
const Soon = ({ text, need, have, at }) => { const { before, start } = startInfo(); return html`<p class="quiet">${text} ${!before && have > 0 && `${have} of ${need} so far. `}Ready ${unlockDay(need, have, at.done, start, at.day) === at.day ? 'tonight' : `as early as ${dayDate(unlockDay(need, have, at.done, start, at.day))}`}.</p>`; };

function Finding({ f }) {
  const m = METRICS[f.key], top = f.key && (m.max || Math.max(f.a.avg, f.b.avg));
  const side = (label, s) => html`<div class="me-side"><p><span>${label}, ${plural(s.n, 'day')}</span><b>${m.show(s.avg)}</b></p><${Meter} value=${s.avg} max=${top} label=${`${m.label}, ${label.toLowerCase()}`}/></div>`;
  return html`<details class=${`me-find c-${GROUPS[f.group][0]}`}><summary onClick=${buzz}><${Icon} n=${GROUPS[f.group][1]} fill size=${16}/><b>${f.text}</b><${Icon} n="caret-down" size=${13} cls="more"/></summary>
    ${f.detail ? html`<p class="quiet">${f.detail}</p>` : html`${side('With it', f.a)}${side('Without it', f.b)}<p class="quiet">${m.label} on average, from ${f.days} days.</p>`}</details>`;
}
function Learned({ all, have, at }) {
  const [pick, set] = useState(null), groups = Object.keys(GROUPS).filter(g => all.some(f => f.group === g)), cur = groups.includes(pick) ? pick : null, shown = cur ? all.filter(f => f.group === cur) : all.slice(0, 5);
  return html`<${Card} cls="wide" title="What HQ has learned about you" icon="sparkle" c="violet">
    ${all.length ? html`${groups.length > 1 && html`<div class="chips" role="group" aria-label="Choose a subject">${[null, ...groups].map(g => html`<button key=${g} class="chip" aria-pressed=${g === cur} onClick=${() => { buzz(); set(g); }}>${g || 'Strongest'}</button>`)}</div>`}
      <div>${shown.map(f => html`<${Finding} key=${f.id} f=${f}/>`)}</div><p class="quiet">Things that happen together, not proof of why. Tap one for the numbers.</p>`
    : have < 10 ? html`<${Soon} text="Fill in the reports on 10 days and HQ starts to notice what goes with your good sleep, energy and fun." need=${10} have=${have} at=${at}/>`
    : html`<p class="quiet">No clear pattern yet. HQ checks again every day and speaks up once 5 days on each side agree.</p>`}</${Card}>`;
}

function Best({ best, idea, have, at }) {
  return html`<${Card} title="What your best days have in common" icon="star" c="gold">
    ${!best ? html`<${Soon} text="Rate 10 days in the night report to see what your best ones share." need=${10} have=${have} at=${at}/>`
    : best.flat ? html`<p class="quiet">Your days are rated so alike that no best group stands out yet.</p>`
    : html`<p class="quiet">Your top ${best.n} days average <b>${num(best.avg)} of 100</b>, the other ${best.others} average ${num(best.usual)}.</p>
      ${best.parts.length ? html`<div class="me-recipe">${best.parts.map(p => { const m = METRICS[p.key], [v, ...unit] = m.show(p.a.avg).split(' '); return html`<div key=${p.key}><${Icon} n=${m.icon} fill size=${16}/><b>${v}<small> ${unit.join(' ')}</small></b><span>${m.label}</span><small>other days ${m.show(p.b.avg).replace(/ of .*/, '')}</small></div>`; })}</div>` : html`<p class="quiet">Sleep, steps, people and fun look about the same on both so far.</p>`}`}
    ${best && (best.tip || idea) && html`<${Line} icon="target"><b>Try tomorrow:</b> ${best.tip || idea}</${Line}>`}</${Card}>`;
}

function Week({ week, idea, have, at }) {
  const say = x => `${METRICS[x.key].label}: ${METRICS[x.key].show(x.now)}, was ${METRICS[x.key].show(x.was)}`;
  return html`<${Card} title=${'Your last 7 days'} icon="calendar-blank" c="blue">
    ${!week ? html`<${Soon} text="Rate 3 days in a week for a short recap: the high, the low and what got better." need=${3} have=${have} at=${at}/>` : html`
    <${Bars} label="Day rating" height=${84} rest=${`Day ratings, average ${num(week.avg)} of 100`} format=${v => `${num(v)} of 100`} bars=${week.days.map(d => ({ label: 'SMTWTFS'[weekday(d.day)], full: dayDate(d.day), value: d.rating, color: dayColor(d.rating) }))}/>
    <dl class="me-week"><div><dt>Best day</dt><dd>${dayDate(week.high.day)}, rated ${num(week.high.rating)}</dd></div>
      ${week.low && html`<div><dt>Hardest day</dt><dd>${dayDate(week.low.day)}, rated ${num(week.low.rating)}</dd></div>`}
      ${week.wrote && html`<div><dt>Best thing you wrote</dt><dd>${week.wrote.text}<small>${dayDate(week.wrote.day)}</small></dd></div>`}
      ${week.better && html`<div><dt>Biggest improvement on the week before</dt><dd>${say(week.better)}</dd></div>`}
      ${(week.slip || idea) && html`<div><dt>One idea for next week</dt><dd>${week.slip?.tip || idea}${week.slip && html`<small>${say(week.slip)}</small>`}</dd></div>`}</dl>`}</${Card}>`;
}

const STATE = { kept: ['check', 'kept'], missed: ['minus', 'not this time'], none: ['question', 'no data'], ahead: ['', 'still to come'] };
function Days({ p, t }) {
  const [at, set] = useState(null), d = p.days[at];
  return html`<div class="me-days" role="group" aria-label="The seven days">${p.days.map((x, i) => html`<button key=${x.day} class=${x.state} aria-pressed=${at === i} aria-label=${`${dayDate(x.day)}, ${STATE[x.state][1]}`} onClick=${() => { buzz(); set(at === i ? null : i); }}><i>${STATE[x.state][0] && html`<${Icon} n=${STATE[x.state][0]} size=${15}/>`}</i>${'SMTWTFS'[weekday(x.day)]}</button>`)}</div>
    <p class="quiet" role="status">${d ? `${dayDate(d.day)}: ${STATE[d.state][1]}${d.value != null && !t.yesNo ? `, ${t.show(d.value)}` : ''}` : p.done ? 'Tap a day to see it.' : `${t.source}. Nothing to log.`}</p>`;
}
function Result({ exp, p }) {
  const t = TESTS[exp.metric], c = p.change;
  return html`<h3>${exp.title}, finished ${dayDate(exp.to)}</h3><${Days} p=${p} t=${t}/>
    ${c ? html`<${Line} icon=${c.better ? 'trend-up' : 'info'}><b>${c.better ? 'It moved.' : c.better == null ? 'About the same as before.' : 'It did not move this time, and now you know.'}</b> ${t.label}: ${t.show(c.now)}, against ${t.show(c.was)} in the two weeks before.${c.rating && ` Your days averaged ${num(c.rating.now)} of 100, against ${num(c.rating.was)}.`}</${Line}>`
    : html`<p class="quiet">${p.known ? `Kept on ${p.kept} of the ${plural(p.known, 'day')} with data. ` : ''}A before and after needs 4 days with data on each side.</p>`}`;
}
function Experiment({ tests, rows, idea, at }) {
  const live = tests.find(x => at.day <= x.to), past = tests.filter(x => x !== live), last = !live && past[0], older = last ? past.slice(1) : past, { start, before } = startInfo();
  const p = live && progress(live, rows, at.day), t = live && TESTS[live.metric], pick = idea.pick, need = 5 - idea.left;
  const begin = e => { const x = beginTest(pick, at.day, start), id = add('experiment', x); buzz(); burst(e.currentTarget); toast(`Starts ${x.from !== addDays(at.day, 1) ? dayDate(x.from) : TESTS[x.metric].night ? 'tonight' : 'tomorrow'}`, () => remove(id)); };
  return html`<${Card} title="Try it for a week" icon="timer" c="lime" action=${live && 'End early'} onAction=${() => { buzz(); toast('Experiment ended', remove(live.id)); }}>
    ${live && html`<h3>${live.title}</h3><p class="quiet">${live.rule}</p><${Days} p=${p} t=${t}/><p class="me-count"><b>${p.known ? `${p.kept} of ${p.known}` : 'Ready'}</b> ${p.known ? `${p.known === 1 ? 'day' : 'days'} kept, ${p.left ? `${p.left} to go` : 'results tomorrow'}` : live.from > at.day ? `First day: ${dayDate(live.from)}` : 'Waiting for the first day of data'}</p>`}
    ${last && html`<${Result} key=${last.id} exp=${last} p=${progress(last, rows, at.day)}/>`}
    ${!live && (pick ? html`<div class="me-next"><div><h3>${last ? `Next: ${pick.title}` : pick.title}</h3><p class="quiet">${pick.rule} You did this on ${idea.met} of your last ${idea.of} days with data.</p></div><button class="btn" onClick=${begin}>Start</button></div>`
      : idea.left ? html`<${Soon} text="After 5 days of sleep, steps or report answers, HQ picks one small thing to test for 7 days." need=${5} have=${before ? 0 : need} at=${at}/>` : html`<p class="quiet">You already do everything HQ would suggest here. Nothing to test right now.</p>`)}
    ${older.length > 0 && html`<details class="me-find"><summary><b>Earlier experiments, ${older.length}</b><${Icon} n="caret-down" size=${13} cls="more"/></summary>${older.map(x => { const q = progress(x, rows, at.day); return html`<div class="row" key=${x.id}><div><b>${x.title}</b><small>Ended ${dayDate(x.to)}</small></div><span class="end">${q.known ? `${q.kept} of ${q.known} days` : 'No data'}</span></div>`; })}</details>`}</${Card}>`;
}

const Favorites = ({ groups }) => html`<${Card} title="Your favorites, by your own ratings" icon="heart" c="pink">${groups.length ? html`<div class="me-favs">${groups.map(g => html`<div key=${g.key}><h3>${g.label}</h3><ol>${g.items.map(i => html`<li key=${i.title + i.day}><span>${i.title}<small>${i.amount ? `${money(i.amount)}, ${dayDate(i.day)}` : i.times ? `rated ${plural(i.times, 'time')}` : i.day ? dayDate(i.day) : ''}</small></span><b>${num(i.score, 1)}</b></li>`)}</ol></div>`)}</div><p class="quiet">Out of 10. Only things you rated 7 or more.</p>`
  : html`<p class="quiet">The night report asks about books, movies, fun things and big purchases. Anything you rate 7 or more lands here.</p>`}</${Card}>`;

let draft = ''; // survives an accidental close of the sheet
function NoteSheet({ day, onClose }) {
  const term = semester(feed('calendar')?.data?.events, day), end = term?.end > day ? term.end : '', [text, setText] = useState(draft), [when, setWhen] = useState('month'), [date, setDate] = useState(end);
  const opens = when === 'month' ? monthsAfter(day, 1) : when === 'year' ? monthsAfter(day, 12) : date, ok = canSeal(text, opens, day);
  const seal = e => { e.preventDefault(); if (!ok) return; const id = add('capsule', { title: 'Sealed note', text: text.trim(), day, opens }); draft = ''; buzz(); toast(`Sealed until ${longDate(opens)}`, () => remove(id)); onClose(); }; // the title keeps the words out of the Undo list
  return html`<${Sheet} title="Note to future you" onClose=${onClose}><form class="form" onSubmit=${seal}>
    <${Field} label="Your note"><textarea rows="6" placeholder="What do you hope is true by then?" value=${text} onInput=${e => { draft = e.target.value; setText(draft); }}></textarea></${Field}>
    <div class="chips c-gold" role="group" aria-label="When it opens">${[['month', 'In a month'], ['term', 'End of semester'], ['year', 'In a year']].map(([k, t]) => html`<button type="button" class="chip" key=${k} aria-pressed=${when === k} onClick=${() => { buzz(); setWhen(k); }}>${t}</button>`)}</div>
    ${when === 'term' && html`<${Field} label="The day it opens"><input type="date" min=${addDays(day, 1)} value=${date} onInput=${e => setDate(e.target.value)}/></${Field}>`}
    <button class="btn" disabled=${!ok}>${ok ? `Seal until ${longDate(opens)}` : 'Seal it'}</button></form></${Sheet}>`;
}
function Notes({ day }) {
  const { ready, sealed, opened } = capsules(list('capsule'), day), [writing, set] = useState(false), editing = useEditing();
  const del = c => editing && html`<button class="icon-btn" aria-label=${`Delete the note from ${dayDate(c.day)}`} onClick=${() => { buzz(); toast('Note deleted', remove(c.id)); }}><${Icon} n="trash"/></button>`;
  const read = c => html`<div class="me-note" key=${c.id}><p>${c.text}</p><small>You wrote this on ${longDate(c.day)}</small>${del(c)}</div>`;
  return html`<${Card} title="Notes to future you" icon="lock-key" c="gold" action="Write" onAction=${() => { buzz(); set(true); }}>
    ${!ready.length && !sealed.length && !opened.length && html`<p class="quiet">Write yourself a note and pick the day it opens. It stays sealed until then.</p>`}
    ${ready.map(c => html`<div class="row" key=${c.id}><div><b>A note from you is ready</b><small>Written ${longDate(c.day)}</small></div><button class="btn" onClick=${e => { buzz(); burst(e.currentTarget); patch(c.id, { opened: day }); }}>Open</button>${del(c)}</div>`)}
    ${opened.slice(0, 1).map(read)}
    ${sealed.map(c => html`<div class="row" key=${c.id}><span class="dot"><${Icon} n="lock-key" fill/></span><div><b>Opens ${longDate(c.opens)}</b><small>Written ${dayDate(c.day)}, ${plural(c.left, 'day')} to go</small></div>${del(c)}</div>`)}
    ${opened.length > 1 && html`<details class="me-find"><summary><b>Notes you opened before, ${opened.length - 1}</b><${Icon} n="caret-down" size=${13} cls="more"/></summary>${opened.slice(1).map(read)}</details>`}
    ${writing && html`<${NoteSheet} day=${day} onClose=${() => set(false)}/>`}</${Card}>`;
}

export default function Me() {
  useStore(); const day = dayKey(), data = gather(); // gather() hands back the same object until something changes
  const v = useMemo(() => {
    const rows = dayRows(data, day), tests = liveTests(list('experiment'), data.settings.startDay, day);
    return { rows, tests, have: soFar(rows, day), all: learned(rows, findings(data, day)), best: bestDays(rows), week: weekRecap(rows, day, data.moment), idea: suggest(rows, day, tests), favs: favorites({ ...data, movie: movieList(data.movie), fun: list('fun') }, day) };
  }, [data, day]);
  const at = { day, done: v.rows.at(-1)?.day === day && v.rows.at(-1).rating != null }, live = v.tests.find(x => day <= x.to), plan = live || v.idea.pick, hint = plan && `${live ? 'Keep going with your experiment: ' : ''}${plan.title}. ${plan.rule}`;
  return html`<${Page} title="About you" sub="Worked out from your own days, on this device" editable=${list('capsule').length > 0}>
    <${Learned} all=${v.all} have=${v.have.reports} at=${at}/><${Best} best=${v.best} idea=${hint} have=${v.have.rated} at=${at}/><${Week} week=${v.week} idea=${hint} have=${v.have.week} at=${at}/>
    <${Experiment} tests=${v.tests} rows=${v.rows} idea=${v.idea} at=${at}/><${Favorites} groups=${v.favs}/><${Notes} day=${day}/></${Page}>`;
}
