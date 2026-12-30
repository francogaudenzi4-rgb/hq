import { html, useState, useEffect, Icon, Card, Empty, Field, Page, Sheet, Rings, Bars, Heat, toast, buzz, go, setEditing, useEditing } from '../ui.js';
import { useStore, list, add, patch, get } from '../store.js';
import { dayKey, addDays, lastDays, weekday, daysBetween, isDue, isEnd, pauseHabit, resumeHabit, changeDays, checkId, fmtTime } from '../logic.js';
import { habits, isDone, startInfo, mean, progress, counting, streakOf } from '../data.js';
import { guessHabit, safeLink } from '../people-logic.js';

const ICONS = ['star', 'scales', 'bed', 'pill', 'sparkle', 'tooth', 'shower', 'drop', 'bowl-food', 'fork-knife', 'coffee', 'person-simple-run', 'barbell', 'person-simple-walk', 'bicycle', 'tennis-ball', 'basketball', 'golf', 'book-open', 'cross', 'notebook', 'graduation-cap', 'brain', 'guitar', 'palette', 'camera', 'phone', 'chat-circle', 'users', 'hand-heart', 'heart', 'shield-check', 'eye', 'broom', 'washing-machine', 't-shirt', 'watch', 'moon', 'moon-stars', 'sun', 'piggy-bank', 'target', 'timer', 'fire'];
const WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const EVERY = [0, 1, 2, 3, 4, 5, 6];
const GROUPS = [[false, 'Do any time', 'sun'], [true, 'End of the day', 'moon-stars']];
const pct = (a, b) => b ? Math.round(a / b * 100) : null;

/** 1 done, 0 missed, null when not due (or today and still open). */
const mark = (h, d, today) => { const c = counting(h, today); if (c.start && d < c.start) return null; if (isDone(d, h.id)) return 1; return d !== today && isDue(c, d) ? 0 : null; };

function HabitSheet({ h, onClose }) {
  const [f, set] = useState({ name: '', icon: 'star', slot: 'any', link: '', ...h, times: h.times || [], days: h.days?.length ? h.days : EVERY });
  // Guessing stops as soon as the icon or group is picked by hand.
  const [picked, setPicked] = useState({ icon: !!h.id, slot: !!h.id }), [err, setErr] = useState('');
  const name = v => { const g = guessHabit(v); set({ ...f, name: v, icon: picked.icon ? f.icon : g.icon, slot: picked.slot ? f.slot : g.slot }); };
  const pick = (k, v) => { buzz(); setPicked({ ...picked, [k]: true }); set({ ...f, [k]: v }); };
  const time = (i, v) => set({ ...f, times: f.times.map((t, j) => j === i ? v : t) });
  const save = e => {
    e.preventDefault(); const link = f.link.trim();
    if (!f.name.trim()) return setErr('Give the habit a name.');
    if (!f.days.length) return setErr('Pick at least one day.');
    if (link && !safeLink(link)) return setErr('The app link needs to look like https://example.com or app://.');
    const { id, ...d } = f, data = { ...d, name: f.name.trim(), link, times: [...new Set(f.times.filter(Boolean))].sort(), ...changeDays(h || {}, f.days.length === 7 ? [] : [...f.days].sort(), dayKey()) };
    if (id) patch(id, data); else add('habit', { ...data, start: dayKey(), order: Math.max(-1, ...list('habit').map(x => x.order ?? 0)) + 1 });
    buzz(); toast('Saved'); onClose();
  };
  return html`<${Sheet} title=${h.id ? 'Edit habit' : 'New habit'} onClose=${onClose}><form class="form" onSubmit=${save}>
    <${Field} label="Name"><input required value=${f.name} onInput=${e => name(e.target.value)}/></${Field}>
    <div class="field"><span>Icon</span><div class="icons" role="group" aria-label="Icon">${ICONS.map(i => html`<button type="button" aria-label=${i.replace(/-/g, ' ')} aria-pressed=${i === f.icon} onClick=${() => pick('icon', i)}><${Icon} n=${i} fill/></button>`)}</div></div>
    <div class="field"><span>Group</span><div class="chips" role="group" aria-label="Group">${GROUPS.map(([end, t]) => html`<button type="button" class="chip" aria-pressed=${isEnd(f) === end} onClick=${() => isEnd(f) !== end && pick('slot', end ? 'end' : 'any')}>${t}</button>`)}</div></div>
    <div class="field"><span>Which days</span><div class="chips" role="group" aria-label="Which days">${WEEK.map((w, i) => html`<button type="button" class="chip" aria-label=${w} aria-pressed=${f.days.includes(i)} onClick=${() => set({ ...f, days: f.days.includes(i) ? f.days.filter(d => d !== i) : [...f.days, i] })}>${w.slice(0, 2)}</button>`)}</div></div>
    <div class="field"><span>Reminders</span><div class="times">${f.times.map((t, i) => html`<div><input type="time" aria-label=${`Reminder ${i + 1}`} value=${t} onInput=${e => time(i, e.target.value)}/><button type="button" class="icon-btn" aria-label=${`Remove reminder ${i + 1}`} onClick=${() => set({ ...f, times: f.times.filter((_, j) => j !== i) })}><${Icon} n="x"/></button></div>`)}
      ${f.times.length < 4 && html`<button type="button" class="btn soft" onClick=${() => set({ ...f, times: [...f.times, ''] })}><${Icon} n="bell" size=${18}/>Add a reminder</button>`}</div></div>
    <${Field} label="App link (optional)" hint="Opens from the habit's details on Today."><input type="url" autocapitalize="off" value=${f.link} onInput=${e => set({ ...f, link: e.target.value })}/></${Field}>
    ${err && html`<p class="down" role="alert">${err}</p>`}<button class="btn">Save habit</button></form></${Sheet}>`;
}

const pause = h => { buzz(); patch(h.id, pauseHabit(h, dayKey())); toast(`${h.name} paused. History is kept.`, () => patch(h.id, { archived: false, archivedOn: null })); };

function Tile({ h, today, editing, rows, i, onEdit }) {
  const s = streakOf(h, today), k = pct(s.kept, s.total), done = isDone(today, h.id);
  const swap = b => { buzz(); patch(h.id, { order: b.order }); patch(b.id, { order: h.order }); };
  const body = html`<header class="hab-h"><span class="dot"><${Icon} n=${h.icon} fill/></span><b>${h.name}</b>${done && html`<${Icon} n="check-circle" fill size=${18} cls="kept"/>`}</header>
    <div class="hab-n"><span class="big">${s.streak}<small> ${s.streak === 1 ? 'day' : 'days'} in a row</small></span><small>${k == null ? 'New' : `done ${k}% of days`}</small></div>
    <div class="strip" role="img" aria-label=${`Last 30 days shown. Done ${s.kept} of ${s.total} days overall`}>${lastDays(today, 30).map(d => { const m = mark(h, d, today); return html`<i class=${m === 1 ? 'on' : m === 0 ? 'off' : ''}></i>`; })}</div>`;
  if (!editing) return html`<a class="card half c-gold press" href=${'#/habits/' + h.id} onClick=${buzz}>${body}</a>`;
  return html`<section class="card half c-gold">${body}<div class="hab-e"><button class="chip" onClick=${() => onEdit(h)}>Edit</button><button class="chip" onClick=${() => pause(h)}>Pause</button>
    <button class="icon-btn" aria-label=${`Move ${h.name} earlier`} disabled=${!i} onClick=${() => swap(rows[i - 1])}><${Icon} n="arrow-up" size=${18}/></button><button class="icon-btn" aria-label=${`Move ${h.name} later`} disabled=${i === rows.length - 1} onClick=${() => swap(rows[i + 1])}><${Icon} n="arrow-down" size=${18}/></button></div></section>`;
}

function Detail({ h }) {
  const [edit, setEdit] = useState(false), today = dayKey(), s = streakOf(h, today), k = pct(s.kept, s.total), from = counting(h, today).start || today;
  const span = Math.max(28, Math.min(182, daysBetween(from, today) + 1)), days = lastDays(today, span);
  const byWeekday = EVERY.map(w => { const m = []; for (let d = from; d <= today; d = addDays(d, 1)) if (weekday(d) === w) { const v = mark(h, d, today); if (v != null) m.push(v); } return { label: WEEK[w].slice(0, 2), full: WEEK[w], value: m.length ? Math.round(mean(m) * 100) : null, n: m.length }; });
  const best = byWeekday.filter(b => b.n >= 2).sort((a, b) => b.value - a.value)[0];
  // Minutes since the 4 am rollover, so just after midnight sorts as late.
  const times = lastDays(today, 182).map(d => get(checkId(d, h.id))).filter(c => c?.at && !c.auto).map(c => { const t = new Date(c.at); return (t.getHours() * 60 + t.getMinutes() + 1200) % 1440; }).sort((a, b) => a - b);
  const mid = times.length ? (times[Math.floor(times.length / 2)] + 240) % 1440 : null;
  return html`<${Page} title=${h.name} sub=${isEnd(h) ? 'End of the day' : 'Do any time'} back="habits" editable>
    <${Body} onEdit=${() => setEdit(true)} h=${h}/>
    <${Card} half c="gold" title="Days in a row" icon="fire"><div class="big">${s.streak}<small> now</small></div><p class="quiet">Best ${s.best}</p></${Card}>
    <${Card} half c="gold" title="Days done" icon="check-circle"><div class="ring-row"><${Rings} size=${62} rings=${[{ value: s.kept, max: s.total || 1, color: 'var(--gold)', label: 'Days done' }]}/><div><div class="big">${k == null ? '--' : k + '%'}</div><p class="quiet">${s.kept} of ${s.total}</p></div></div></${Card}>
    <${Card} half c="gold" title="Best weekday" icon="calendar-blank"><div class="big">${best ? best.full.slice(0, 3) : '--'}</div><p class="quiet">${best ? `Done ${best.value}% of the time` : 'Needs two weeks'}</p></${Card}>
    <${Card} half c="gold" title="Usual time you do it" icon="clock"><div class="big">${mid == null ? '--' : fmtTime({ h: Math.floor(mid / 60), m: mid % 60 })}</div><p class="quiet">${mid == null ? h.auto ? 'Marks itself done from Apple Health' : 'Mark it done to find out' : 'When you usually mark it done'}</p></${Card}>
    <${Card} cls="wide" c="gold" title="Each day, done or missed" icon="list-checks"><${Heat} label=${`Last ${span} days`} cells=${days.map(d => { const m = mark(h, d, today); return { key: d, level: m, text: m === 1 ? 'Done' : m === 0 ? 'Missed' : 'Not counted' }; })} format=${c => c.text}/></${Card}>
    <${Card} cls="wide" c="gold" title="How often done, by weekday" icon="chart-bar"><${Bars} bars=${byWeekday} format=${v => v + '%'} goal=${100} label="Done by weekday"/></${Card}>
    ${edit && html`<${HabitSheet} h=${h} onClose=${() => setEdit(false)}/>`}
  </${Page}>`;
}
// Read inside Page so it follows the Edit button.
function Body({ h, onEdit }) {
  if (!useEditing()) return null;
  return html`<div class="chips wide"><button class="chip" onClick=${onEdit}>Edit habit</button>${!h.archived && html`<button class="chip" onClick=${() => pause(h)}>Pause</button>`}</div>`;
}

export default function Habits({ arg }) {
  useStore(); const [edit, setEdit] = useState(null), editing = useEditing(), today = dayKey();
  const all = habits(), active = all.filter(h => !h.archived), paused = all.filter(h => h.archived), one = arg && all.find(h => h.id === arg);
  useEffect(() => { if (arg && !one) go('habits'); }, [arg, !!one]);
  if (one) return html`<${Detail} key=${one.id} h=${one}/>`;
  const rateOn = d => { const m = active.map(h => mark(h, d, today)).filter(v => v != null); return m.length ? mean(m) : null; };
  const month = lastDays(today, 30).map(rateOn), rate = mean(month), before = mean(lastDays(addDays(today, -30), 30).map(rateOn));
  const p = progress(today), doneNow = p.done.length, dueNow = p.due.length;
  const weekdays = EVERY.map(w => { const v = mean(lastDays(today, 84).filter(d => weekday(d) === w).map(rateOn)); return { label: WEEK[w].slice(0, 2), full: WEEK[w], value: v == null ? null : Math.round(v * 100) }; });
  const create = () => { setEditing(true); setEdit({}); };
  return html`<${Page} title="Habits" sub=${startInfo().before ? 'Practice only. Everything resets on your start day.' : null} back="more" editable action="Add a habit" onAction=${() => setEdit({})}>
    ${!active.length && html`<div class="wide"><${Empty} icon="list-checks" text="Add one thing you want to do most days." action="Add a habit" onAction=${create}/></div>`}
    ${active.length > 0 && html`<${Card} half c="gold" title="Done today" icon="target"><div class="ring-row"><${Rings} size=${62} rings=${[{ value: doneNow, max: dueNow || 1, color: 'var(--gold)', label: 'Done today' }]}/><div class="big">${doneNow}<small> of ${dueNow}</small></div></div></${Card}>
    <${Card} half c="gold" title="Last 30 days" icon="chart-line"><div class="big">${rate == null ? '--' : Math.round(rate * 100) + '%'}</div><p class="quiet">${rate == null ? 'Mark one done to start' : before == null ? 'of habits done' : `of habits done, ${rate >= before ? 'up' : 'down'} ${Math.abs(Math.round((rate - before) * 100))} points from the 30 days before`}</p></${Card}>`}
    ${GROUPS.map(([end, title, icon]) => { const rows = active.filter(h => isEnd(h) === end); return rows.length > 0 && html`<h2 class="group wide"><${Icon} n=${icon} fill size=${16}/>${title}</h2>${rows.map((h, i) => html`<${Tile} key=${h.id} h=${h} today=${today} editing=${editing} rows=${rows} i=${i} onEdit=${setEdit}/>`)}`; })}
    ${active.length > 0 && html`<${Card} cls="wide" c="gold" title="All habits, last 13 weeks" icon="list-checks"><${Heat} label="Tap a day to see the share done" cells=${lastDays(today, 91).map(d => ({ key: d, level: rateOn(d) }))}/></${Card}>
    <${Card} cls="wide" c="gold" title="Best weekdays, last 12 weeks" icon="chart-bar"><${Bars} bars=${weekdays} format=${v => v + '%'} goal=${100} label="Habits done by weekday"/></${Card}>`}
    ${paused.length > 0 && html`<${Card} cls="wide" title="Paused" icon="archive">${paused.map(h => html`<div class="row" key=${h.id}><span class="dot"><${Icon} n=${h.icon} fill/></span><a class="grow-link" href=${'#/habits/' + h.id}>${h.name}</a>${editing && html`<button class="chip" onClick=${() => { buzz(); patch(h.id, resumeHabit(h, dayKey())); toast(`${h.name} resumed`, () => patch(h.id, { archived: true, archivedOn: h.archivedOn ?? null, pauses: h.pauses || [] })); }}>Resume</button>`}</div>`)}</${Card}>`}
    ${edit && html`<${HabitSheet} key=${edit.id || 'new'} h=${edit} onClose=${() => setEdit(null)}/>`}
  </${Page}>`;
}
