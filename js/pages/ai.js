// Claude: limits, time per project and spending. Numbers come from his laptop (laptop/hq-laptop.mjs) every 15 minutes.
import { html, useState, Card, Page, Empty, Seg, Bars, LineChart, Donut, Heat, Gauge, Meter, Count, go, buzz, num, money, dayDate, ago } from '../ui.js';
import { useStore, feed, list } from '../store.js';
import { dayKey, addDays, daysBetween, lastDays, weekday, keyOf, toDate, sum } from '../logic.js';
import { merchantOf } from '../finance.js';
import { startInfo } from '../data.js';

const HOUR = 36e5, SPAN = { five: 5 * HOUR, week: 168 * HOUR }, OLD = { five: HOUR / 2, week: 24 * HOUR };
/**
 * What a reading means now. state: none, live, old, or reset (the window it measured is over).
 * Without a saved reset time, a window can still not outlast its own length, so `ends` is the latest it can be.
 */
export function limitState(f, key, now = Date.now()) {
  const w = f?.[key], at = Date.parse(f?.at); if (!w || w.pct == null || !(at > 0)) return { state: 'none' };
  const exact = Date.parse(w.resets), ends = exact > at ? exact : at + SPAN[key], sure = exact > at;
  return now >= ends ? { state: 'reset', pct: 0, was: w.pct, ends, sure, at } : { state: now - at > OLD[key] ? 'old' : 'live', pct: w.pct, ends, sure, at };
}
export const countdown = ms => { const m = Math.max(0, Math.round(ms / 6e4)), h = Math.floor(m / 60); return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : h ? `${h}h ${m % 60}m` : `${m}m`; };
/** Days in a row with a message, today or yesterday included. best = longest ever kept. */
export function aiStreak(days, today) {
  const on = new Set(days.filter(d => d.messages > 0).map(d => d.day)); let d = on.has(today) ? today : addDays(today, -1), run = 0, best = 0, r = 0, prev = null;
  while (on.has(d)) { run++; d = addDays(d, -1); } for (const k of [...on].sort()) { r = prev && daysBetween(prev, k) === 1 ? r + 1 : 1; best = Math.max(best, r); prev = k; } return { run, best, active: on.size };
}
/** Minutes per project over `n` days, most first. Projects open side by side each keep their own time. */
export function byProject(days, today, n) { const m = new Map(), from = addDays(today, 1 - n); for (const d of days) if (d.day >= from && d.day <= today) for (const [k, v] of Object.entries(d.projects || {})) m.set(k, (m.get(k) || 0) + v); return [...m].map(([name, minutes]) => ({ name, minutes })).sort((a, b) => b.minutes - a.minutes); }
const WHO = [['Claude', /anthropic|\bclaude\b/i, 'var(--orange)'], ['OpenAI', /openai|chat ?gpt/i, 'var(--green)']];
/** AI spending by month, oldest first, from purchases. Refunds count against it. */
export function aiSpend(txns, today, n = 6) {
  const rows = txns.filter(t => t.category !== 'Transfer').map(t => ({ ...t, who: WHO.find(([, re]) => re.test(merchantOf(t)))?.[0] })).filter(t => t.who && t.day <= today), [y, m] = today.split('-').map(Number), add = r => Math.max(0, Math.round(sum(r.map(t => t.amount * 100))) / 100);
  const months = Array.from({ length: n }, (_, i) => { const month = keyOf(new Date(y, m - n + i, 1, 12)).slice(0, 7), r = rows.filter(t => t.day.startsWith(month)); return { month, total: add(r), parts: WHO.map(([name]) => ({ name, value: add(r.filter(t => t.who === name)) })) }; });
  return { months, total: add(rows), since: rows.map(t => t.day).sort()[0] || null, last: rows.filter(t => t.amount > 0).sort((a, b) => a.day < b.day ? 1 : -1)[0] || null };
}

const hm = m => m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${Math.round(m % 60)}m` : ''}` : `${Math.round(m)}m`, big = n => n >= 1e6 ? `${num(n / 1e6, 1)}M` : n >= 1e3 ? `${num(n / 1e3)}K` : num(n);
const PALETTE = ['var(--orange)', 'var(--blue)', 'var(--green)', 'var(--violet)', 'var(--pink)', 'var(--cyan)', 'var(--gold)'], tone = p => p >= 90 ? 'red' : p >= 70 ? 'orange' : 'green';
const resetLine = s => s.state === 'none' ? 'No reading yet' : s.state === 'reset' ? `Has reset, was ${s.was}%` : s.sure ? `Resets in ${countdown(s.ends - Date.now())}` : `Resets within ${countdown(s.ends - Date.now())}`;

function Limit({ title, icon, k }) { const f = feed('claude')?.data, s = limitState(f, k);
  return html`<${Card} half title=${title} icon=${icon} c=${s.state === 'none' ? 'blue' : tone(s.pct)} cls=${s.state === 'old' ? 'lf-old' : ''}><${Gauge} value=${s.pct || 0} size=${132} label=${`${title} used, percent`}><b class="lf-pct">${s.state === 'none' ? '--' : html`<${Count} value=${s.pct}/>%`}</b></${Gauge}><p class="lf-mid"><b>${resetLine(s)}</b><small>${s.state === 'none' ? 'Open Claude on your laptop' : `${s.pct >= 90 ? 'Nearly used up. ' : ''}${s.state === 'old' ? 'Old number, ' : ''}as of ${ago(new Date(s.at))}`}</small></p></${Card}>`; }
/** Compact limits for Home. */
export function ClaudeCard() { const f = feed('claude')?.data, today = list('ai').find(d => d.day === dayKey()); if (!f && !list('ai').length) return null;
  return html`<${Card} half title="Claude" icon="sparkle" c="orange" to="ai">${[['five', 'of 5-hour limit'], ['week', 'of weekly limit']].map(([k, t]) => { const s = limitState(f, k); return html`<div class=${`lf-limit c-${s.state === 'none' ? 'blue' : tone(s.pct)}${s.state === 'old' ? ' lf-old' : ''}`} key=${k}><p><b>${s.state === 'none' ? '--' : `${s.pct}%`}</b><span>${t}</span></p><${Meter} value=${s.pct || 0} max=${100} label=${`Used ${t}`}/><small>${s.state === 'old' ? `Old, ${ago(new Date(s.at))}` : resetLine(s)}</small></div>`; })}<p class="quiet one">${today ? `${hm(today.minutes)} today, ${today.messages} ${today.messages === 1 ? 'message' : 'messages'}` : 'Not used today'}</p></${Card}>`; }

function Projects({ days, today }) { const [n, set] = useState(7), p = byProject(days, today, n), top = p.slice(0, 6), rest = sum(p.slice(6).map(x => x.minutes)), parts = [...top, ...(rest ? [{ name: 'The rest', minutes: rest }] : [])].map((x, i) => ({ label: x.name, value: x.minutes, color: PALETTE[i] })), all = sum(parts.map(x => x.value));
  return html`<${Card} title="Claude time by project" icon="squares-four" c="orange"><${Seg} label="Range" options=${[[7, '7 days'], [30, '30 days'], [60, '60 days']]} value=${n} onChange=${v => { buzz(); set(v); }}/>${all ? html`<div class="lf-side lf-gap"><${Donut} key=${n} label="Time per project" size=${116} center=${hm(all)} sub=${`${p.length} ${p.length === 1 ? 'project' : 'projects'}`} format=${hm} parts=${parts}/><div>${parts.map(x => html`<div class="mini" key=${x.label}><b><i class="lf-dot" style=${`background:${x.color}`}></i>${x.label}</b><span>${hm(x.value)}, ${Math.round(x.value / all * 100)}%</span></div>`)}</div></div>` : html`<p class="quiet lf-gap">Nothing in the last ${n} days.</p>`}</${Card}>`; }
function Spending({ txns, today }) { const s = aiSpend(txns, today); if (!s.since) return null; const now = s.months.at(-1);
  return html`<${Card} title="Money spent on AI" icon="credit-card" c="green"><div class="lf-stats"><div><b>${money(now.total, true)}</b><small>this month</small></div><div><b>${money(s.total)}</b><small>since ${dayDate(s.since)}</small></div></div>
    <${Bars} label="AI spending by month" rest="Per month" height=${92} format=${v => money(v, true)} bars=${s.months.map(m => ({ full: toDate(m.month + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric' }), label: toDate(m.month + '-01').toLocaleDateString('en-US', { month: 'short' }), value: m.total || null, parts: m.parts.filter(p => p.value).map(p => ({ value: p.value, color: WHO.find(w => w[0] === p.name)[2] })) }))}/><div class="legend">${WHO.map(([name, , c]) => html`<span><i style=${`background:${c}`}></i>${name}</span>`)}<span>From your purchases</span></div></${Card}>`; }

export default function Claude() {
  useStore(); const f = feed('claude')?.data, days = list('ai').sort((a, b) => a.day < b.day ? -1 : 1), today = dayKey(), txns = list('txn').filter(t => t.day && Number.isFinite(t.amount)), by = new Map(days.map(d => [d.day, d]));
  if (!f && !days.length) return html`<${Page} title="Claude" back="more"><${Card} c="orange" cls="wide"><${Empty} icon="laptop" text="Not connected yet. Connect your laptop once to see your limits, your projects and your streak." action="How to connect" onAction=${() => go('settings/laptop')}/></${Card}><${Spending} txns=${txns} today=${today}/></${Page}>`;
  if (!days.length) return html`<${Page} title="Claude" sub=${f?.sent ? `Laptop checked ${ago(f.sent)}` : ''} back="more"><${Limit} title="5-hour limit" icon="timer" k="five"/><${Limit} title="Weekly limit" icon="calendar-blank" k="week"/><p class="quiet wide">Your time with Claude shows here after your laptop reports a day of use.</p><${Spending} txns=${txns} today=${today}/></${Page}>`;
  const get = (d, k) => by.get(d)?.[k] || 0, total = (from, n, k) => sum(lastDays(from, n).map(d => get(d, k))), t = by.get(today), st = aiStreak(days, today), w = total(today, 7, 'minutes');
  // The laptop sends hours as one 30-day total, so it waits until all 30 days are after the start day.
  const start = startInfo(today), hoursOk = start.before || start.n >= 30;
  const month = lastDays(today, 30), hours = hoursOk ? f?.hours : null, order = Array.from({ length: 24 }, (_, i) => (i + 4) % 24), peak = hours?.some(Boolean) ? order.reduce((a, h) => hours[h] > hours[a] ? h : a, 4) : null, name = h => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;
  const first = days[0]?.day, seen = lastDays(today, 56).filter(d => first && d >= first), wd = [1, 2, 3, 4, 5, 6, 0].map(i => { const ds = seen.filter(d => weekday(d) === i); return { label: 'SMTWTFS'[i], full: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][i], value: ds.length ? sum(ds.map(d => get(d, 'minutes'))) / ds.length : null }; }), topDay = wd.reduce((a, b) => (b.value || 0) > (a.value || 0) ? b : a), max = Math.max(1, ...days.map(d => d.minutes));
  const codex = sum(month.map(d => by.get(d)?.codex?.minutes || 0)), heat = lastDays(today, 57 + weekday(today));
  return html`<${Page} title="Claude" sub=${f?.sent ? `Laptop checked ${ago(f.sent)}` : ''} back="more"><${Limit} title="5-hour limit" icon="timer" k="five"/><${Limit} title="Weekly limit" icon="calendar-blank" k="week"/>
    <${Card} cls="wide" c="orange"><div class="lf-stats lf-4"><div><b>${hm(t?.minutes || 0)}</b><small>with Claude today</small></div><div><b>${t?.messages || 0}</b><small>messages today</small></div><div><b>${st.run}</b><small>${st.run === 1 ? 'day' : 'days'} in a row using it, best ${st.best}</small></div><div><b>${st.active}<small> of ${daysBetween(first, today) + 1}</small></b><small>days used since ${dayDate(first)}</small></div></div></${Card}>
    <${Projects} days=${days} today=${today}/>
    <${Card} title="Time with Claude each day" icon="clock" c="blue"><div class="big">${hm(w)}<small> in the last 7 days</small></div><${LineChart} label="Minutes per day" height=${104} format=${hm} rest="Per day, last 30 days" points=${month.map(d => ({ x: dayDate(d), y: first && d >= first ? get(d, 'minutes') : null }))}/></${Card}>
    <${Card} half title="Chats, last 14 days" icon="chat-circle" c="violet"><${Bars} label="Chats per day" height=${92} format=${v => `${v} ${v === 1 ? 'chat' : 'chats'}`} bars=${lastDays(today, 14).map(d => ({ label: +d.slice(8), full: dayDate(d), value: get(d, 'sessions') || null, hi: d === today && !!t }))}/><p class="quiet">${num(total(today, 30, 'sessions'))} chats, ${num(total(today, 30, 'messages'))} messages in 30 days</p></${Card}>
    <${Card} half title="Average by weekday" icon="calendar-blank" c="cyan"><${Bars} label="Average minutes by weekday, last 8 weeks" height=${92} format=${hm} bars=${wd.map(b => ({ ...b, hi: b === topDay && b.value > 0 }))}/><p class="quiet">${topDay.value ? `Most on ${topDay.full}s, last 8 weeks` : 'Shows after a few days'}</p></${Card}>
    ${peak != null && html`<${Card} title="Time of day you use Claude" icon="moon-stars" c="violet"><${Bars} label="Time by hour of day" height=${88} format=${hm} bars=${order.map(h => ({ label: h % 6 !== 3 ? '' : name(h).replace(' ', '').replace('m', ''), full: `${name(h)}, last 30 days`, value: hours[h] || null, hi: h === peak }))}/></${Card}>`}
    <${Card} half title="Days you used Claude" icon="fire" c="orange"><${Heat} label="Last 8 weeks" format=${c => c.text} cells=${heat.map(d => ({ key: d, level: !first || d < first ? null : get(d, 'minutes') / max, text: get(d, 'minutes') ? hm(get(d, 'minutes')) : 'Not used' }))}/></${Card}>
    <${Card} half title="Words read and written" icon="lightning" c="gold"><div class="big">${big(total(today, 30, 'tokens') * .75)}<small> words</small></div><p class="quiet">By Claude, last 30 days. An estimate.</p>${codex > 0 && html`<div class="mini"><b>Codex time</b><span>${hm(codex)}</span></div>`}</${Card}>
    <${Spending} txns=${txns} today=${today}/></${Page}>`;
}
