import { html, useState, Icon, Card, Sheet, Field, Seg, Page, Empty, Meter, LineChart, Bars, Donut, toast, buzz, money, shortDate, ago, go } from '../ui.js';
import { useStore, list, add, put, patch, remove, feed, settings, saveSettings } from '../store.js';
import { dayKey, addDays, daysBetween, lastDays, toDate, eventDays, cleanTitle, sum } from '../logic.js';
import { GROUPS, netWorth, netWorthSeries, firstDays, byGroup, monthSpend, sameDayLastMonth, safeLink } from '../finance.js';
import { openLog, CATS } from '../log.js';
import { IconPick } from './goals.js';

const exact = n => money(n, !Number.isInteger(n));
const signed = n => (n > 0 ? '+' : '') + exact(Math.round(n * 100) / 100);
const RANGES = [['7', 'Week'], ['30', 'Month'], ['90', '3 months'], ['365', 'Year'], ['all', 'All']];

function Worth({ accounts, today }) {
  const [range, setRange] = useState('30'), balances = list('balance'), firsts = firstDays(balances, accounts), first = firsts[0] || today;
  const n = range === 'all' ? Math.max(1, daysBetween(first, today) + 1) : +range, days = lastDays(today, n);
  const series = netWorthSeries(balances, accounts, range === 'all' ? days : days.filter(d => d >= first));
  const known = series.filter(p => p.value != null), start = known[0]?.value, end = netWorth(accounts);
  const diff = known.length > 1 ? end - start : null;
  return html`<${Card} cls="wide"><h2>Net worth</h2><div class="big fin-worth">${exact(end)}</div>
    ${diff != null && html`<p class=${diff > 0 ? 'up' : diff < 0 ? 'down' : 'quiet'}>${signed(diff)}${start ? ` (${diff > 0 ? '+' : ''}${Math.round(diff / Math.abs(start) * 1000) / 10}%)` : ''} since ${shortDate(known[0].day)}</p>`}
    <div class="gap"><${LineChart} key=${range} label="Net worth" rest="Touch the line to see a day" height=${170} format=${exact} points=${series.map(p => ({ x: shortDate(p.day), y: p.value }))}/></div>
    <div class="gap"><${Seg} label="Range" options=${RANGES} value=${range} onChange=${setRange}/></div>
    ${range !== 'all' && first > days[0] && html`<p class="quiet gap">History starts ${shortDate(first)}. The line fills in as you update balances.</p>`}
    ${known.length > 1 && firsts.some(d => d > known[0].day) && html`<p class="quiet gap">The change includes accounts added during this time.</p>`}</${Card}>`;
}
function Where({ accounts }) {
  const g = byGroup(accounts), parts = Object.entries(GROUPS).filter(([k]) => k !== 'debt' && g[k] > 0).map(([k, x]) => ({ label: x.label, value: g[k], color: x.color }));
  const assets = sum(parts.map(p => p.value));
  if (!parts.length && !g.debt) return null;
  return html`<${Card} title="Where it is" icon="chart-donut">
    ${parts.length > 0 && html`<${Donut} parts=${parts} center=${money(assets)} sub="you have" label=${parts.map(p => `${p.label} ${exact(p.value)}`).join(', ')}/>
      <div class="gap">${parts.map(p => html`<div class="row"><i class="swatch" style=${`background:${p.color}`}></i><div><b>${p.label}</b></div><span class="end">${exact(p.value)}<small> ${Math.round(p.value / assets * 100)}%</small></span></div>`)}</div>`}
    ${g.debt !== 0 && html`<div class="row fin-debt"><i class="swatch" style=${`background:${GROUPS.debt.color}`}></i><div><b>Debt, taken off net worth</b></div><span class="end">${exact(g.debt)}</span></div>`}</${Card}>`;
}

function saveBalance(id, amount) {
  const day = dayKey();
  patch(id, { amount, updatedDay: day }, 'account');
  put('balance', `balance:${day}:${id}`, { day, account: id, amount });
}
function AccountSheet({ a, onClose }) {
  const [f, set] = useState({ name: a?.name || '', group: a?.group || 'cash', amount: a?.amount ?? '' }), [touched, setTouched] = useState(false);
  const save = e => {
    e.preventDefault(); const name = f.name.trim(), amount = +f.amount; if (!name) return;
    if (a) { patch(a.id, { name, group: f.group }); if (touched) saveBalance(a.id, amount); }
    else { const order = Math.max(0, ...list('account').map(x => x.order || 0)) + 1; saveBalance(add('account', { name, group: f.group, source: 'manual', order }), amount); }
    buzz(); toast('Account saved'); onClose();
  };
  return html`<${Sheet} title=${a ? a.name : 'Add account'} onClose=${onClose}><form class="form" onSubmit=${save}>
    <${Field} label=${f.group === 'debt' ? 'Amount you owe' : 'Balance'}><input type="number" inputmode="decimal" step="0.01" min=${f.group === 'debt' ? 0 : null} required value=${f.amount} onInput=${e => { setTouched(true); set({ ...f, amount: e.target.value }); }}/></${Field}>
    ${a && !touched && html`<button type="button" class="btn soft" onClick=${() => { saveBalance(a.id, a.amount); toast('Balance confirmed'); onClose(); }}>Balance is still right</button>`}
    <${Field} label="Name"><input required value=${f.name} onInput=${e => set({ ...f, name: e.target.value })}/></${Field}>
    <${Field} label="Group"><select value=${f.group} onChange=${e => set({ ...f, group: e.target.value })}>${Object.entries(GROUPS).map(([k, x]) => html`<option value=${k}>${x.label}</option>`)}</select></${Field}>
    <button class="btn">Save</button></form>
    ${a && html`<button class="btn bad" onClick=${() => { toast('Account deleted', remove(a.id)); onClose(); }}>Delete account</button>`}</${Sheet}>`;
}
function Accounts({ accounts, today, onOpen }) {
  const g = byGroup(accounts);
  const fresh = a => { const how = a.source && a.source !== 'manual' ? 'Linked' : 'Manual'; if (!a.updatedDay) return how; const n = daysBetween(a.updatedDay, today); return `${how}, ${n <= 0 ? 'updated today' : n > 7 ? `${n} days old, check it` : `updated ${shortDate(a.updatedDay)}`}`; };
  return html`<${Card} title="Accounts" icon="bank" action=${accounts.length ? 'Add' : null} onAction=${() => onOpen(null)}>
    ${!accounts.length ? html`<${Empty} icon="bank" text="Add your first account and its balance. Net worth starts from there." action="Add account" onAction=${() => onOpen(null)}/>` : Object.entries(GROUPS).map(([k, x]) => { const rows = accounts.filter(a => a.group === k); return rows.length > 0 && html`<div class="fin-group" key=${k}><h3><span>${x.label}</span><span>${exact(g[k])}</span></h3>
      ${rows.map(a => html`<button class="row" key=${a.id} onClick=${() => onOpen(a)}><span class="dot"><${Icon} n=${x.icon} fill/></span><div><b>${a.name}</b><small>${fresh(a)}</small></div><span class="end">${exact(a.amount)}</span></button>`)}</div>`; })}</${Card}>`;
}

function TxnSheet({ t, onClose }) {
  const [f, set] = useState({ kind: t.amount < 0 ? 'in' : 'out', amount: Math.abs(t.amount), category: t.category || 'Other', note: t.note || '', day: t.day });
  const up = k => e => set({ ...f, [k]: e.target.value });
  const cats = [...new Set([...CATS.map(c => c[0]), 'Pay', f.category])];
  return html`<${Sheet} title="Edit entry" onClose=${onClose}><form class="form" onSubmit=${e => { e.preventDefault(); if (!(+f.amount > 0)) return; patch(t.id, { amount: (f.kind === 'in' ? -1 : 1) * +f.amount, category: f.category, note: f.note.trim(), day: f.day }); buzz(); onClose(); }}>
    <${Seg} label="Direction" options=${[['out', 'Spent'], ['in', 'Money in']]} value=${f.kind} onChange=${kind => set({ ...f, kind })}/>
    <div class="split"><${Field} label="Amount"><input type="number" inputmode="decimal" min="0.01" step="0.01" required value=${f.amount} onInput=${up('amount')}/></${Field}><${Field} label="Date"><input type="date" required value=${f.day} onInput=${up('day')}/></${Field}></div>
    <${Field} label="Category"><select value=${f.category} onChange=${up('category')}>${cats.map(c => html`<option value=${c}>${c}</option>`)}</select></${Field}>
    <${Field} label="Note"><input value=${f.note} onInput=${up('note')}/></${Field}><button class="btn">Save</button></form>
    <button class="btn bad" onClick=${() => { toast('Entry deleted', remove(t.id)); onClose(); }}>Delete</button></${Sheet}>`;
}
function LimitSheet({ onClose }) {
  const limit = settings().spendLimit, [v, set] = useState(limit || '');
  return html`<${Sheet} title="Spending settings" onClose=${onClose}><form class="form" onSubmit=${e => { e.preventDefault(); if (!(+v > 0)) return; saveSettings({ spendLimit: +v }); buzz(); onClose(); }}>
    <${Field} label=${limit ? 'Monthly limit' : 'Add a monthly limit'} hint="Off unless you set one."><input type="number" inputmode="decimal" min="1" step="any" required value=${v} onInput=${e => set(e.target.value)}/></${Field}><button class="btn">Save limit</button></form>
    ${limit && html`<button class="btn soft" onClick=${() => { saveSettings({ spendLimit: null }); onClose(); }}>Turn limit off</button>`}</${Sheet}>`;
}
function Spending({ today, onTxn, onLimit }) {
  const txns = list('txn'), m = monthSpend(txns, today), prevDay = sameDayLastMonth(today), prev = monthSpend(txns, prevDay), limit = settings().spendLimit;
  const diff = Math.round((m.spent - prev.spent) * 100) / 100, prevName = toDate(prevDay).toLocaleDateString('en-US', { month: 'long' });
  const recent = txns.sort((a, b) => a.day < b.day ? 1 : -1), out = recent.filter(t => t.amount > 0).slice(0, 8), inc = recent.filter(t => t.amount < 0).slice(0, 3);
  const bars = lastDays(today, 7).map(d => ({ label: toDate(d).toLocaleDateString('en-US', { weekday: 'short' }), value: sum(txns.filter(t => t.day === d && t.amount > 0).map(t => t.amount)), hi: d === today }));
  const Txn = t => html`<button class="row" key=${t.id} onClick=${() => onTxn(t)}><div><b>${t.note || t.category}</b><small>${shortDate(t.day)}${t.note ? `, ${t.category}` : ''}</small></div><span class=${`end${t.amount < 0 ? ' up' : ''}`}>${t.amount < 0 ? '+' : ''}${money(Math.abs(t.amount), true)}</span></button>`;
  if (!txns.length) return html`<${Card} title="Spending" icon="receipt"><${Empty} icon="receipt" text="Log the next thing you buy. Totals and categories build from there." action="Add spending" onAction=${() => openLog('spend')}/></${Card}>`;
  return html`<${Card} title="Spent this month" icon="receipt" action="Settings" onAction=${onLimit}>
    <div class="big">${exact(m.spent)}</div>
    ${prev.count > 0 && html`<p class="quiet gap">${diff === 0 ? 'Same as' : `${exact(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than`} this point in ${prevName}</p>`}
    ${limit && html`<div class="gap"><${Meter} value=${m.spent} max=${limit} label="Monthly limit" color=${m.spent > limit ? 'var(--bad)' : undefined}/><p class="quiet gap">${m.spent > limit ? `${exact(Math.round((m.spent - limit) * 100) / 100)} over your ${exact(limit)} limit` : `${exact(Math.round((limit - m.spent) * 100) / 100)} left of ${exact(limit)}`}</p></div>`}
    <button class="btn soft wide gap" onClick=${() => openLog('spend')}>Add spending</button>
    <h3 class="fin-h">Last 7 days</h3><${Bars} label="Spending by day" bars=${bars} format=${v => v ? money(v) : ''}/>
    ${m.cats.length > 0 && html`<h3 class="fin-h">Categories</h3>${m.cats.map(c => html`<div class="fin-cat" key=${c.category}><p><span>${c.category}</span><b>${exact(c.total)}</b></p><${Meter} value=${c.total} max=${m.cats[0].total} label=${c.category}/></div>`)}`}
    ${out.length > 0 && html`<h3 class="fin-h">Recent</h3>${out.map(Txn)}`}
    ${inc.length > 0 && html`<h3 class="fin-h">Money in${m.income ? `, ${exact(m.income)} this month` : ''}</h3>${inc.map(Txn)}`}</${Card}>`;
}

const JOB_ICONS = ['briefcase', 'car', 'shopping-cart', 'shopping-bag', 'golf', 'fork-knife', 'laptop', 'wrench', 'currency-dollar'];
function JobSheet({ j, onClose }) {
  const [f, set] = useState({ name: j?.name || '', icon: j?.icon || 'briefcase', link: j?.link || '', note: j?.note || '' }), [err, setErr] = useState('');
  const up = k => e => set({ ...f, [k]: e.target.value });
  const save = e => {
    e.preventDefault(); const link = f.link.trim() ? safeLink(f.link) : ''; if (f.link.trim() && !link) return setErr('That kind of link cannot be opened. Use a web address or an app link.');
    const d = { name: f.name.trim(), icon: f.icon, link, note: f.note.trim() }; if (!d.name) return;
    j ? patch(j.id, d) : add('job', { ...d, order: list('job').length }); buzz(); onClose();
  };
  return html`<${Sheet} title=${j ? 'Edit work' : 'Add work'} onClose=${onClose}><form class="form" onSubmit=${save}>
    <${Field} label="Name"><input required value=${f.name} onInput=${up('name')}/></${Field}><${IconPick} icons=${JOB_ICONS} value=${f.icon} onPick=${icon => set({ ...f, icon })}/>
    <${Field} label="Link (optional)" hint="A web address or app link."><input value=${f.link} autocapitalize="off" autocorrect="off" onInput=${up('link')}/></${Field}><${Field} label="Note (optional)"><input value=${f.note} onInput=${up('note')}/></${Field}>
    ${err && html`<p class="down" role="alert">${err}</p>`}<button class="btn">Save</button></form>
    ${j && html`<button class="btn bad" onClick=${() => { toast('Deleted', remove(j.id)); onClose(); }}>Delete</button>`}</${Sheet}>`;
}
function Payday({ today }) {
  const f = feed('calendar');
  if (!f?.data) return html`<p class="quiet gap">Next payday: calendar not connected yet. <button class="link" onClick=${() => go('settings')}>Settings</button></p>`;
  const next = (f.data.events || []).filter(e => /payday/i.test(e.title)).map(e => ({ day: eventDays(e).find(d => d >= today), name: cleanTitle(e.title) })).filter(e => e.day).sort((a, b) => a.day < b.day ? -1 : 1)[0];
  const n = next && daysBetween(today, next.day), stale = f.error || Date.now() - new Date(f.fetched_at) > 864e5;
  return html`<div class="row"><span class="dot"><${Icon} n="calendar-blank" fill/></span><div><b>${next ? (n === 0 ? 'Payday today' : n === 1 ? 'Payday tomorrow' : `Payday in ${n} days`) : 'No payday on the calendar'}</b><small>${next ? `${shortDate(next.day)}, ${next.name}` : 'Add an event with "payday" in the title.'}${stale ? ` Calendar checked ${ago(f.fetched_at)}.` : ''}</small></div></div>`;
}
function Work({ today, onJob }) {
  const jobs = list('job').sort((a, b) => a.order - b.order);
  return html`<${Card} title="Want to earn?" icon="briefcase" action=${jobs.length ? 'Add' : null} onAction=${() => onJob(null)}>
    ${!jobs.length && html`<${Empty} icon="briefcase" text="Add the ways you make money, so they are one tap away." action="Add work" onAction=${() => onJob(null)}/>`}
    ${jobs.map(j => { const link = safeLink(j.link || ''), body = html`<span class="dot"><${Icon} n=${j.icon || 'briefcase'} fill/></span><div><b>${j.name}</b>${j.note && html`<small>${j.note}</small>`}</div>`;
      return html`<div class="row fin-job" key=${j.id}>${link ? html`<a class="row" href=${link} target=${/^https?:/i.test(link) ? '_blank' : null} rel="noopener noreferrer">${body}<${Icon} n="arrow-square-out" size=${20}/></a>` : html`<button class="row" onClick=${() => onJob(j)}>${body}</button>`}<button class="icon-btn" aria-label=${`Edit ${j.name}`} onClick=${() => onJob(j)}><${Icon} n="pencil-simple" size=${20}/></button></div>`; })}
    <${Payday} today=${today}/></${Card}>`;
}

export default function Money() {
  useStore(); const [sheet, setSheet] = useState(null), close = () => setSheet(null), today = dayKey();
  const accounts = list('account').sort((a, b) => (a.order || 0) - (b.order || 0));
  return html`<${Page} title="Money">
    ${accounts.length > 0 && html`<${Worth} accounts=${accounts} today=${today}/>`}
    <${Accounts} accounts=${accounts} today=${today} onOpen=${a => setSheet({ type: 'account', a })}/>
    <${Where} accounts=${accounts}/>
    <${Spending} today=${today} onTxn=${t => setSheet({ type: 'txn', t })} onLimit=${() => setSheet({ type: 'limit' })}/>
    <${Work} today=${today} onJob=${j => setSheet({ type: 'job', j })}/>
    ${sheet?.type === 'account' && html`<${AccountSheet} a=${sheet.a} onClose=${close}/>`}
    ${sheet?.type === 'txn' && html`<${TxnSheet} t=${sheet.t} onClose=${close}/>`}
    ${sheet?.type === 'limit' && html`<${LimitSheet} onClose=${close}/>`}
    ${sheet?.type === 'job' && html`<${JobSheet} j=${sheet.j} onClose=${close}/>`}</${Page}>`;
}
