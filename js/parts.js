// Pieces shared by several screens.
import { html, useState, useRef, Icon, buzz, burst, toast } from './ui.js';
import { list, has, hasDay, put, remove, feed } from './store.js';
import { dayKey, checkId, eventDays, eventTime, cleanTitle } from './logic.js';
import { isDone, startInfo, streakOf } from './data.js'; import { logWater } from './log.js';
export const eventsOn = day => (feed('calendar')?.data?.events || []).filter(e => eventDays(e).includes(day)).map(e => ({ ...e, t: !e.allDay && eventDays(e)[0] !== day ? null : eventTime(e), name: cleanTitle(e.title) })).sort((a, b) => (a.t ? a.t.h * 60 + a.t.m : -1) - (b.t ? b.t.h * 60 + b.t.m : -1));
export function toggleHabit(h, day, el) {
  const id = checkId(day, h.id); buzz();
  // Done by an Apple Health record: a tap changes nothing. Weight is never ticked by hand.
  if (h.auto && hasDay(h.auto, day)) return toast('Already done, from Apple Health');
  if (has(id)) return remove(id);
  if (h.auto === 'weight') return toast('This marks itself done when your weight arrives from Apple Health');
  put('check', id, { day, habit: h.id, at: new Date().toISOString() }); burst(el, `var(--${habitColor(h)})`);
}
const COLORS = [[/weigh|scale/i, 'orange'], [/bed|sleep|watch|night|retainer/i, 'violet'], [/creatine|exercise|gym|run|walk/i, 'lime'], [/pill|vitamin|hair/i, 'green'], [/skin|selfie|shower/i, 'cyan'], [/couple|friend|snap|call|text/i, 'pink'], [/eat|food|meal/i, 'orange'], [/room|clean/i, 'blue']];
export const habitColor = h => h.color || COLORS.find(([re]) => re.test(h.name))?.[1] || 'gold';
/** Tap ticks it Hold for details. */
export function HabitTile({ h, day, onMore }) {
  const done = isDone(day, h.id), pre = startInfo(day).before, s = pre ? null : streakOf(h, day), t = useRef(), held = useRef(false), el = useRef();
  const down = () => { held.current = false; t.current = setTimeout(() => { held.current = true; buzz(); onMore(h); }, 450); }, up = () => clearTimeout(t.current);
  const tap = () => { if (held.current) { held.current = false; return; } toggleHabit(h, dayKey(), el.current); };
  return html`<button ref=${el} class=${`habit c-${habitColor(h)}${done ? ' done' : ''}`} aria-pressed=${done} onPointerDown=${down} onPointerUp=${up} onPointerLeave=${up} onPointerCancel=${up} onContextMenu=${e => { e.preventDefault(); up(); if (!held.current) { held.current = true; onMore(h); } }} onClick=${tap}>
    <div class="top"><${Icon} n=${h.icon} fill size=${20}/>${done ? html`<${Icon} n="check-circle" fill size=${18} cls="tick"/>` : s?.streak > 1 && html`<small>${s.streak}</small>`}</div><span>${h.name}</span></button>`;
}
export function Bottle({ pct, w = 62, h = 104 }) { return html`<svg class="bottle" viewBox="0 0 62 104" width=${w} height=${h} aria-hidden="true"><defs><clipPath id="btl"><path d="M23 14 H39 V22 Q55 28 55 42 V90 Q55 101 44 101 H18 Q7 101 7 90 V42 Q7 28 23 22Z"/></clipPath><linearGradient id="wtr" x2="0" y2="1"><stop stop-color="#6fe6ff"/><stop offset="1" stop-color="#1382ff"/></linearGradient></defs><g clip-path="url(#btl)"><rect width="62" height="104" fill="#ffffff0d"/><g class="lvl" style=${`transform:translateY(${101 - Math.min(1, pct) * 80}px)`}><path class="wave" d="M-52 4 Q-39 -2 -26 4 T0 4 T26 4 T52 4 T78 4 T104 4 V120 H-52Z" fill="url(#wtr)" opacity=".5"/><path class="wave" style="animation-duration:2.3s" d="M-52 7 Q-39 12 -26 7 T0 7 T26 7 T52 7 T78 7 T104 7 V120 H-52Z" fill="url(#wtr)"/></g></g><rect x="22" y="3" width="18" height="10" rx="3" fill="var(--c)"/><path d="M23 14 H39 V22 Q55 28 55 42 V90 Q55 101 44 101 H18 Q7 101 7 90 V42 Q7 28 23 22Z" fill="none" stroke="#ffffff66" stroke-width="1.6"/><path d="M14 46 V84" stroke="#ffffff55" stroke-width="3" stroke-linecap="round"/></svg>`; }
/** Quick buttons, any one-time amount, and a minus for the last entry. */
export function WaterControls({ day }) {
  const [oz, set] = useState(''), btns = list('waterbtn').sort((a, b) => a.order - b.order), mine = list('water').filter(w => w.day === day).sort((a, b) => a.at < b.at ? 1 : -1), last = mine[0];
  return html`<div class="chips">${btns.map(b => html`<button class="chip wbtn" onClick=${e => { logWater(b.oz, b.name); burst(e.currentTarget, 'var(--cyan)'); }}><${Icon} n=${b.icon || 'drop'} fill size=${15}/><span>${b.name}<small>+${b.oz} oz</small></span></button>`)}</div>
    <form class="wform" onSubmit=${e => { e.preventDefault(); if (+oz > 0) { logWater(+oz); set(''); e.currentTarget.querySelector('input').blur(); } }}><input type="number" inputmode="decimal" min="1" max="200" step="any" placeholder="Any amount" aria-label="Ounces" value=${oz} onInput=${e => set(e.target.value)}/><button class="chip" disabled=${!(+oz > 0)}>Add oz</button><button type="button" class="chip" disabled=${!last} aria-label=${last ? `Remove last, ${last.oz} oz` : 'Nothing to remove'} onClick=${() => { buzz(); toast(`Removed ${last.oz} oz`, remove(last.id)); }}>${last ? `Undo ${last.oz} oz` : 'Undo'}</button></form>`;
}
/** Word lists for 1 to 10 scales, one word per whole number. */
export const FEEL = [['smiley-sad', 'Awful'], ['smiley-sad', 'Rough'], ['smiley-nervous', 'Low'], ['smiley-nervous', 'Meh'], ['smiley-meh', 'Okay'], ['smiley-meh', 'Fine'], ['smiley', 'Good'], ['smiley', 'Very good'], ['smiley-wink', 'Great'], ['smiley-wink', 'Amazing']];
const LINES = ['Small things, every day.', 'Do the next one.', 'A missed day is one day. Keep going.', 'You like being productive. Go be productive.', 'Done beats perfect.', 'Future you is watching this one.', 'Start before you feel ready.', 'Nobody remembers the easy days.', 'Show up again. That is the whole trick.', 'One good hour changes the day.', 'You do not restart. You continue.', 'Be where your feet are.', 'Text them first.', 'Say hi to one new person.', 'Hard now, easy later.', 'Your streak started with one day.', 'Progress is quiet.', 'Do it tired. Do it anyway.', 'Make today easy to be proud of.', 'Less scrolling, more living.', 'Keep promises to yourself.', 'The best time was earlier. The next best is now.', 'You have done harder things.', 'Consistency looks boring until it works.'];
export const lineOfHour = (d = new Date()) => LINES[(Math.floor(d / 36e5) * 7) % LINES.length];
