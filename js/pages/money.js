import { html, useState, useEffect, Icon, Card, Sheet, Field, Seg, Page, Empty, Meter, LineChart, Spark, Bars, Donut, Heat, Count, toast, buzz, money, shortDate, dayDate, ago, go, useEditing, setEditing } from '../ui.js';
import { useStore, list, get, add, put, patch, remove, feed, settings, saveSettings } from '../store.js';
import { dayKey, addDays, daysBetween, lastDays, toDate, weekday, eventTime, fmtTime, cleanTitle, sum } from '../logic.js';
import { startInfo } from '../data.js';
import { GROUPS, netWorth, netWorthSeries, byGroup, monthSpend, dailySpend, friendsTotal, sameDayLastMonth, safeLink, counted, isSpend, merchantOf, merchants, recurring, byMonth, allocation, cumulativeMonth, daysInMonth, projection, historyStart, worthIt } from '../finance.js';
import { safeDays } from '../school-logic.js';
import { CATS } from '../log.js';
import { IconPick } from './goals.js';

const exact = n => money(n, !Number.isInteger(n));
const signed = n => (n > 0 ? '+' : n < 0 ? '-' : '') + exact(Math.abs(Math.round(n * 100) / 100));
const tone = n => n > 0 ? 'up' : n < 0 ? 'down' : '';
const PALETTE = ['var(--blue)', 'var(--green)', 'var(--violet)', 'var(--orange)', 'var(--pink)', 'var(--cyan)', 'var(--gold)', 'var(--lime)', 'var(--red)', 'var(--ink-3)'];
const monthName = (key, style = 'short') => toDate(key.length === 7 ? key + '-01' : key).toLocaleDateString('en-US', { month: style });
const isLinked = a => !!a.source && a.source !== 'manual';
/** Top `n` rows for a donut, the rest folded into "The rest". */
const slices = (rows, n = 6) => (rows.length > n ? [...rows.slice(0, n - 1), { label: 'The rest', value: Math.round(sum(rows.slice(n - 1).map(r => r.value)) * 100) / 100 }] : rows).map((r, i) => ({ ...r, color: r.color || PALETTE[i % PALETTE.length] }));
const Legend = ({ parts }) => { const all = sum(parts.map(p => p.value)) || 1; return html`<div class="fin-legend">${parts.map(p => html`<p key=${p.label}><i style=${`background:${p.color}`}></i><span>${p.label}</span><b>${money(p.value)}</b><small>${Math.round(p.value / all * 100)}%</small></p>`)}</div>`; };
const Stats = ({ items }) => html`<div class="fin-stats">${items.map(([k, v, cls]) => html`<div key=${k}><small>${k}</small><b class=${cls || ''}>${v}</b></div>`)}</div>`;
const accountHistory = (balances, a, days, s) => netWorthSeries(balances, [a], days, historyStart(balances, [a], s.start, s.before)).map(p => p.value == null ? null : a.group === 'debt' ? 0 - p.value : p.value);
/** `synced` maps a link id to the last time it was checked. */
const status = (a, synced) => {
  const iso = synced?.[a.linkId], n = a.updatedDay ? daysBetween(a.updatedDay.slice(0, 10), dayKey()) : null;
  const when = isLinked(a) && iso ? ago(iso) : n == null ? null : n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`;
  return `${isLinked(a) ? 'Live' : 'Typed in'}${when ? `, ${when}` : ''}`;
};

const RANGES = [['7', '1W'], ['30', '1M'], ['90', '3M'], ['365', '1Y'], ['all', 'All']];
function Worth({ accounts, balances, today, s }) {
  const [range, setRange] = useState('30'), first = historyStart(balances, accounts, s.start, s.before) || today;
  const n = range === 'all' ? Math.max(2, daysBetween(first, today) + 1) : +range, days = lastDays(today, n).filter(d => d >= first);
  const series = netWorthSeries(balances, accounts, days, first), end = netWorth(accounts), known = series.filter(p => p.value != null);
  const change = k => { const [was, now] = netWorthSeries(balances, accounts, [addDays(today, -k), today], first).map(p => p.value); return was == null ? null : Math.round((now - was) * 100) / 100; };
  const bar = days.length > 12 ? days.filter((_, i) => (days.length - 1 - i) % Math.ceil(days.length / 12) === 0) : days;
  const kinds = Object.entries(GROUPS).filter(([k]) => k !== 'debt' && accounts.some(a => a.group === k));
  const stacks = kinds.map(([k]) => netWorthSeries(balances, accounts.filter(a => a.group === k), bar, first));
  const bars = bar.map((d, i) => { const parts = kinds.map(([, g], j) => ({ value: Math.max(0, stacks[j][i].value || 0), color: g.color })).filter(p => p.value > 0); return { label: toDate(d).getDate(), full: dayDate(d), value: sum(parts.map(p => p.value)) || null, parts: parts.length ? parts : undefined }; });
  return html`<${Card} cls="wide" c="green"><h2>Net worth</h2><div class="big fin-worth"><${Count} value=${end} format=${v => money(v, !Number.isInteger(end))}/></div>
    <${Stats} items=${[['Since yesterday', 1], ['Past 7 days', 7], ['Past 30 days', 30]].map(([t, k]) => { const c = change(k); return [t, c == null ? '--' : signed(c), tone(c)]; })}/>
    <${LineChart} key=${range} label="Net worth" rest=${known.length > 1 ? `${signed(known.at(-1).value - known[0].value)} since ${shortDate(known[0].day)}` : 'History builds as balances update'} height=${150} format=${exact} points=${series.map(p => ({ x: dayDate(p.day), y: p.value }))}/>
    <div class="gap"><${Seg} label="Range" options=${RANGES} value=${range} onChange=${v => { buzz(); setRange(v); }}/></div>
    ${bar.length > 1 && kinds.length > 0 && html`<h3 class="fin-h">What it is made of, before debt</h3><${Bars} key=${'b' + range} label="Assets by group" height=${80} format=${money} bars=${bars}/><div class="legend gap">${kinds.map(([k, g]) => html`<span key=${k}><i style=${`background:${g.color}`}></i>${g.label}</span>`)}</div>`}</${Card}>`;
}
function Where({ accounts }) {
  const g = byGroup(accounts), parts = Object.entries(GROUPS).filter(([k]) => k !== 'debt' && g[k] > 0).map(([k, x]) => ({ label: x.label, value: g[k], color: x.color }));
  const assets = Math.round(sum(parts.map(p => p.value)) * 100) / 100;
  if (!parts.length) return null;
  return html`<${Card} title="Where your money is" icon="chart-donut" c="green"><div class="fin-donut"><${Donut} size=${124} parts=${parts} center=${money(assets)} sub="you have" format=${money} label="Money by group"/><${Legend} parts=${parts}/></div>
    <${Stats} items=${[['You have', money(assets)], ['You owe', money(g.debt), g.debt > 0 ? 'down' : ''], ['Cash minus debt', money(g.cash - g.debt), tone(g.cash - g.debt)]]}/></${Card}>`;
}

// ---- bank and brokerage links ----
const banks = () => import('../banks.js').catch(() => null);
/** Every bank and brokerage link, or null until the server answers (or in the sample version). */
function useLinks() {
  const [links, setLinks] = useState(null);
  useEffect(() => { let live = true; banks().then(b => b?.bankStatus()).then(s => { if (live && s) setLinks(['plaid', 'snaptrade', 'kalshi', 'polymarket'].flatMap(p => s[p]?.links || [])); }).catch(() => {}); return () => { live = false; }; }, []);
  return links;
}
function Connect({ accounts, links }) {
  const bad = (links || []).filter(l => l.error);
  if (bad.length) return html`<${Card} cls="wide" c="red">${bad.map(l => html`<div class="row" key=${l.id}><span class="dot"><${Icon} n="warning" fill/></span><div><b>${l.name} stopped updating</b><small>${l.error}</small></div><button class="chip" onClick=${() => { buzz(); go('settings/banks'); }}>Fix</button></div>`)}</${Card}>`;
  if (links?.length || accounts.some(isLinked)) return null;
  return html`<a class="card wide c-green press" href="#/settings/banks" onClick=${buzz}><div class="row"><span class="dot"><${Icon} n="link"/></span><div><b>Connect your bank and brokerage</b><small>Balances and purchases fill in on their own.</small></div><${Icon} n="caret-right" size=${14}/></div></a>`;
}

// ---- accounts ----
function saveBalance(id, amount) {
  const day = dayKey();
  patch(id, { amount, updatedDay: day }, 'account');
  put('balance', `balance:${day}:${id}`, { day, account: id, amount });
}
function AddAccount({ onClose }) {
  const [f, set] = useState({ name: '', institution: '', mask: '', group: 'cash', amount: '' }), up = k => e => set({ ...f, [k]: e.target.value });
  const save = e => {
    e.preventDefault(); const name = f.name.trim(); if (!name) return;
    const order = Math.max(0, ...list('account').map(x => x.order || 0)) + 1;
    saveBalance(add('account', { name, group: f.group, institution: f.institution.trim(), mask: f.mask.trim(), source: 'manual', order }), +f.amount); buzz(); toast('Account added'); onClose();
  };
  return html`<${Sheet} title="Add account" onClose=${onClose}><form class="form" onSubmit=${save}>
    <${Field} label="Name"><input required value=${f.name} onInput=${up('name')}/></${Field}>
    <div class="split"><${Field} label="Bank (optional)"><input value=${f.institution} onInput=${up('institution')}/></${Field}><${Field} label="Last 4 (optional)"><input inputmode="numeric" maxlength="4" value=${f.mask} onInput=${up('mask')}/></${Field}></div>
    <div class="split"><${Field} label="Group"><select value=${f.group} onChange=${up('group')}>${Object.entries(GROUPS).map(([k, x]) => html`<option value=${k}>${x.label}</option>`)}</select></${Field}>
    <${Field} label=${f.group === 'debt' ? 'Amount you owe' : 'Balance'}><input type="number" inputmode="decimal" step="0.01" required value=${f.amount} onInput=${up('amount')}/></${Field}></div><button class="btn">Save</button></form></${Sheet}>`;
}
function AccountSheet({ id, balances, synced, today, s, onClose, onTxn }) {
  const editing = useEditing(), a = get(id), [v, setV] = useState(a?.amount ?? ''), [name, setName] = useState(a?.name || ''), [group, setGroup] = useState(a?.group || 'cash');
  if (!a) return null;
  const first = historyStart(balances, [a], s.start, s.before) || today, days = lastDays(today, Math.max(2, Math.min(365, daysBetween(first, today) + 1)));
  const hist = accountHistory(balances, a, days, s), known = hist.filter(x => x != null);
  const txns = list('txn').filter(t => t.account === id).sort((x, y) => x.day < y.day ? 1 : -1).slice(0, 15);
  const holds = [...(a.holdings || [])].sort((x, y) => y.value - x.value), held = sum(holds.map(h => +h.value || 0));
  const saveName = e => { e.preventDefault(); if (!name.trim()) return; const changed = [name.trim() !== a.name && 'name', group !== a.group && 'group'].filter(Boolean); if (changed.length) patch(id, { name: name.trim(), group, edited: [...new Set([...(a.edited || []), ...changed])] }); buzz(); toast('Account saved'); onClose(); };
  return html`<${Sheet} title=${a.name} onClose=${onClose}>
    <div><div class="big">${exact(a.amount)}${a.group === 'debt' ? html`<small> owed</small>` : ''}</div><p class="quiet">${[a.institution, a.mask && `ends ${a.mask}`, status(a, synced)].filter(Boolean).join(', ')}</p></div>
    <${LineChart} label=${`${a.name} balance`} height=${120} format=${exact} points=${days.map((d, i) => ({ x: dayDate(d), y: hist[i] }))}/>
    ${known.length > 1 && html`<${Stats} items=${[['Change', signed(known.at(-1) - known[0]), tone((known.at(-1) - known[0]) * (a.group === 'debt' ? -1 : 1))], ['Highest', money(Math.max(...known))], ['Lowest', money(Math.min(...known))]]}/>`}
    ${holds.length > 0 && html`<table class="fin-table"><thead><tr><th>Holding</th><th>Value</th><th>Share</th></tr></thead><tbody>${holds.map(h => html`<tr key=${h.symbol || h.name}><td><b>${h.symbol || h.name}</b><small>${[h.symbol && h.name, h.qty != null && `${h.qty} units`].filter(Boolean).join(', ')}</small></td><td>${money(h.value, true)}</td><td>${held ? Math.round(h.value / held * 100) : 0}%</td></tr>`)}</tbody></table>`}
    ${txns.length > 0 && html`<div>${txns.map(t => html`<${Txn} key=${t.id} t=${t} onTxn=${onTxn}/>`)}</div>`}
    ${!isLinked(a) && html`<form class="form" onSubmit=${e => { e.preventDefault(); if (v === '') return; saveBalance(id, +v); buzz(); toast('Balance updated'); onClose(); }}><${Field} label=${a.group === 'debt' ? 'Amount you owe now' : 'Balance now'}><input type="number" inputmode="decimal" step="0.01" required value=${v} onInput=${e => setV(e.target.value)}/></${Field}><button class="btn">Update balance</button></form>`}
    ${editing && html`<form class="form" onSubmit=${saveName}><div class="split"><${Field} label="Name"><input required value=${name} onInput=${e => setName(e.target.value)}/></${Field}><${Field} label="Group"><select value=${group} onChange=${e => setGroup(e.target.value)}>${Object.entries(GROUPS).map(([k, x]) => html`<option value=${k}>${x.label}</option>`)}</select></${Field}></div><button class="btn soft">Save name and group</button></form>
      <button class="btn bad" onClick=${() => { toast('Account deleted', remove(id)); onClose(); }}>Delete account</button>`}</${Sheet}>`;
}
function Accounts({ accounts, balances, synced, today, s, onOpen, onAdd }) {
  const [empty, setEmpty] = useState(false), editing = useEditing(), isEmpty = a => !a.amount && !isLinked(a);
  const shown = accounts.filter(a => empty || editing || !isEmpty(a)), hidden = accounts.filter(isEmpty).length, days = lastDays(today, 30), g = byGroup(accounts);
  return html`<${Card} title="Accounts" icon="bank" c="green" cls="wide">
    ${!accounts.length && html`<${Empty} icon="bank" text="Connect a bank, or add an account and its balance." action="Add account" onAction=${onAdd}/>`}
    ${Object.entries(GROUPS).map(([k, x]) => { const rows = shown.filter(a => a.group === k); return rows.length > 0 && html`<div class="fin-group" key=${k}><h3><span>${x.label}</span><span>${exact(g[k])}</span></h3>
      ${rows.map(a => html`<button class="row fin-acct" key=${a.id} onClick=${() => { buzz(); onOpen(a.id); }}><span class="dot"><${Icon} n=${x.icon} fill/></span><div><b>${a.name}</b><small>${[a.institution, a.mask && `•• ${a.mask}`].filter(Boolean).join(' ')}</small><small>${status(a, synced)}</small></div><span class="fin-spark"><${Spark} height=${28} color=${x.color} values=${accountHistory(balances, a, days, s)}/></span><span class="end">${exact(a.amount)}</span></button>`)}</div>`; })}
    ${hidden > 0 && !editing && html`<button class="link gap" onClick=${() => { buzz(); setEmpty(!empty); }}>${empty ? 'Hide' : 'Show'} empty accounts (${hidden})</button>`}</${Card}>`;
}
function Invest({ accounts, balances, today, s }) {
  const inv = accounts.filter(a => a.group === 'invest' || a.group === 'crypto');
  if (!inv.length) return null;
  const al = allocation(inv), value = netWorth(inv), days = lastDays(today, 30), series = netWorthSeries(balances, inv, days, historyStart(balances, inv, s.start, s.before)), was = series.find(p => p.value != null);
  const named = al.rows.filter(r => r.symbol !== 'Not itemized'), parts = slices(al.rows.map(r => ({ label: r.symbol, value: r.value })));
  return html`<${Card} title="Investments" icon="trend-up" c="green" cls="wide">
    <${Stats} items=${[['Total', exact(value)], [was ? `Since ${shortDate(was.day)}` : 'Change', was && was.day < today ? signed(value - was.value) : '--', was ? tone(value - was.value) : ''], ['Biggest holding', named[0] ? `${named[0].symbol} ${Math.round(named[0].share * 100)}%` : '--']]}/>
    <${LineChart} label="Investment value" height=${90} format=${exact} points=${series.map(p => ({ x: dayDate(p.day), y: p.value }))}/>
    ${named.length > 0 ? html`<div class="fin-donut gap"><${Donut} size=${120} parts=${parts} center=${String(named.length)} sub=${named.length === 1 ? 'position' : 'positions'} format=${money} label="Allocation by symbol"/><${Legend} parts=${parts}/></div>
      <h3 class="fin-h">Top holdings</h3>${named.slice(0, 6).map(r => html`<div class="fin-bar" key=${r.symbol}><p><span><b>${r.symbol}</b> ${r.name}</span><span>${money(r.value, true)}</span></p><${Meter} value=${r.value} max=${named[0].value} label=${r.symbol}/></div>`)}`
      : html`<p class="quiet gap">Holdings show once a brokerage is connected.</p>`}</${Card}>`;
}

// ---- spending ----
const Txn = ({ t, onTxn }) => html`<button class="row" onClick=${() => { buzz(); onTxn(t.id); }}><div><b>${merchantOf(t)}</b><small>${dayDate(t.day)}, ${t.category || 'Other'}${t.worth != null ? `, worth it ${t.worth} of 10` : ''}</small></div><span class=${`end${t.amount < 0 ? ' up' : ''}`}>${t.amount < 0 ? '+' : ''}${money(Math.abs(t.amount), true)}</span></button>`;
function setCategory(t, category) {
  const old = { category: t.category || 'Other', edited: t.edited || [] };
  patch(t.id, { category, edited: [...new Set([...old.edited, 'category'])] }); buzz(); toast(`Moved to ${category}`, () => patch(t.id, old));
}
function TxnSheet({ id, onClose }) {
  const editing = useEditing(), t = get(id), [f, set] = useState({ amount: Math.abs(t?.amount || 0), note: t?.note || '', day: t?.day });
  if (!t) return null;
  const up = k => e => set({ ...f, [k]: e.target.value }), cats = [...new Set([...CATS.map(c => c[0]), 'Pay', 'Transfer', t.category || 'Other'])];
  const save = e => {
    e.preventDefault(); if (!(+f.amount > 0)) return;
    const next = { amount: (t.amount < 0 ? -1 : 1) * +f.amount, note: f.note.trim(), day: f.day }, changed = Object.keys(next).filter(k => next[k] !== (t[k] ?? ''));
    if (changed.length) patch(id, { ...next, edited: [...new Set([...(t.edited || []), ...changed])] }); buzz(); onClose();
  };
  return html`<${Sheet} title=${merchantOf(t)} onClose=${onClose}>
    <div><div class="big">${t.amount < 0 ? '+' : ''}${money(Math.abs(t.amount), true)}</div><p class="quiet">${dayDate(t.day)}${t.worth != null ? `, worth it ${t.worth} of 10` : ''}${t.source && t.source !== 'manual' ? `, from ${t.source === 'wallet' ? 'Wallet' : 'your bank'}` : ''}</p></div>
    <div class="chips" role="group" aria-label="Category">${cats.map(c => html`<button class="chip" aria-pressed=${c === (t.category || 'Other')} onClick=${() => { if (c !== t.category) setCategory(t, c); onClose(); }}>${c}</button>`)}</div>
    ${editing && html`${(!t.source || t.source === 'manual') && html`<form class="form" onSubmit=${save}><div class="split"><${Field} label="Amount"><input type="number" inputmode="decimal" min="0.01" step="0.01" required value=${f.amount} onInput=${up('amount')}/></${Field}><${Field} label="Date"><input type="date" required value=${f.day} onInput=${up('day')}/></${Field}></div><${Field} label="Name"><input value=${f.note} onInput=${up('note')}/></${Field}><button class="btn soft">Save</button></form>`}
      <button class="btn bad" onClick=${() => { toast('Entry deleted', remove(id)); onClose(); }}>Delete</button>`}</${Sheet}>`;
}
function LimitSheet({ onClose }) {
  const limit = settings().spendLimit, [v, set] = useState(limit || '');
  return html`<${Sheet} title="Monthly limit" onClose=${onClose}><form class="form" onSubmit=${e => { e.preventDefault(); if (!(+v > 0)) return; saveSettings({ spendLimit: +v }); buzz(); onClose(); }}>
    <${Field} label="Limit" hint="Off unless you set one."><input type="number" inputmode="decimal" min="1" step="any" required value=${v} onInput=${e => set(e.target.value)}/></${Field}><button class="btn">Save limit</button></form>
    ${limit && html`<button class="btn soft" onClick=${() => { saveSettings({ spendLimit: null }); onClose(); }}>Turn limit off</button>`}</${Sheet}>`;
}
function Spending({ txns, today, onTxn, onLimit }) {
  const editing = useEditing(), month = today.slice(0, 7), m = monthSpend(txns, today), prevDay = sameDayLastMonth(today), prev = monthSpend(txns, prevDay), limit = settings().spendLimit;
  if (!txns.length) return html`<${Card} title="Spending" icon="receipt" c="green" cls="wide"><${Empty} icon="receipt" text="Your banks fill this in. Purchases show here on their own."/></${Card}>`;
  const first = txns.map(t => t.day).sort()[0], from = first > month + '-01' ? first : month + '-01', tracked = lastDays(today, Math.max(1, daysBetween(from, today) + 1));
  const rows = txns.filter(t => isSpend(t) && t.day.startsWith(month) && t.day <= today);
  const perDay = dailySpend(txns);
  const avg = m.spent / tracked.length, left = daysInMonth(month) - +today.slice(8), big = rows.reduce((a, t) => !a || t.amount > a.amount ? t : a, null);
  const guess = +today.slice(8) > 7 ? projection(m.spent, tracked.length, left) : null, quiet = tracked.filter(d => d < today && !perDay.get(d)).length;
  const now = cumulativeMonth(txns, month, today), before = prev.count ? cumulativeMonth(txns, prevDay.slice(0, 7)) : null, diff = m.spent - prev.spent;
  const parts = slices(m.cats.map(c => ({ label: c.category, value: c.total })), 7), top = merchants(txns.filter(t => t.day.startsWith(month) && t.day <= today)).slice(0, 5);
  const byDow = [0, 1, 2, 3, 4, 5, 6].map(d => sum([...perDay].filter(([k]) => k.startsWith(month) && k <= today && weekday(k) === d).map(x => x[1])));
  // 12 whole weeks, so each row of the grid is one weekday.
  const heatDays = lastDays(today, 77 + weekday(today) + 1), max = Math.max(1, ...heatDays.map(d => perDay.get(d) || 0));
  return html`<${Card} title=${`${monthName(today, 'long')} spending`} icon="receipt" c="green" cls="wide" action=${editing ? (limit ? 'Change limit' : 'Set limit') : null} onAction=${onLimit}>
      <div class="big"><${Count} value=${m.spent} format=${v => money(v, !Number.isInteger(m.spent))}/></div>
      ${prev.count > 0 && html`<p class=${'quiet ' + tone(-diff)}>${Math.abs(diff) < .005 ? 'Same as' : `${exact(Math.round(Math.abs(diff) * 100) / 100)} ${diff > 0 ? 'more' : 'less'} than`} this point in ${monthName(prevDay, 'long')}</p>`}
      <${LineChart} label="Spending so far this month against last month" height=${110} format=${exact} rest=${before ? `Dashed line is ${monthName(prevDay, 'long')}` : 'Running total'} points=${now.map((y, i) => ({ x: `${monthName(today)} ${i + 1}`, y }))} compare=${before && now.map((_, i) => before[i] ?? null)}/>
      ${limit && html`<div class="gap"><${Meter} value=${m.spent} max=${limit} label="Monthly limit" color=${m.spent > limit ? 'var(--bad)' : undefined}/><p class="quiet">${m.spent > limit ? `${money(m.spent - limit)} over` : `${money(limit - m.spent)} left of`} ${money(limit)}</p></div>`}
      <${Stats} items=${[['Average per day', money(avg, true)], ['Likely month total', guess == null ? 'After day 7' : money(guess)], ['Days with no spending', tracked.length > 1 ? String(quiet) : '--']]}/>
      ${big && html`<button class="row" onClick=${() => onTxn(big.id)}><div><small>Biggest purchase</small><b>${merchantOf(big)}, ${dayDate(big.day)}</b></div><span class="end">${money(big.amount, true)}</span></button>`}</${Card}>
    ${parts.length > 0 && html`<${Card} title="Spending by category, this month" icon="chart-donut" c="green" cls="wide"><div class="fin-donut"><${Donut} size=${124} parts=${parts} center=${money(m.spent)} sub="spent" format=${money} label="Spending by category"/><${Legend} parts=${parts}/></div>
      <div class="gap"><${Bars} label="Spending by category" height=${80} format=${exact} bars=${parts.map(p => ({ label: p.label.slice(0, 5), full: p.label, value: p.value, color: p.color }))}/></div></${Card}>`}
    ${top.length > 0 && html`<${Card} title="Where you spent most this month" icon="shopping-bag" c="green" half>${top.map(x => html`<div class="fin-bar" key=${x.name}><p><span>${x.name}</span><b>${money(x.total)}</b></p><${Meter} value=${x.total} max=${top[0].total} label=${x.name}/></div>`)}</${Card}>`}
    ${rows.length > 0 && html`<${Card} title="Spent on each weekday, this month" icon="calendar-blank" c="green" half><${Bars} label="Spending by weekday" height=${110} format=${money} bars=${byDow.map((v, i) => ({ label: 'SMTWTFS'[i], full: ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'][i], value: v || null, hi: v > 0 && v === Math.max(...byDow) }))}/></${Card}>`}
    <${Card} title="Spending each day, last 12 weeks" icon="squares-four" c="green" cls="wide"><${Heat} label="Brighter means more spent. Tap a day." cells=${heatDays.map(d => { const v = perDay.get(d) || 0; return { key: d, level: d < first ? null : v ? .2 + .8 * v / max : 0, text: d < first ? 'No data' : v ? money(v, true) : 'Nothing spent' }; })}/></${Card}>`;
}
function Recurring({ txns, today }) {
  const r = recurring(txns, today);
  return html`<${Card} title="Looks like a subscription" icon="arrows-clockwise" c="green" half>${r.length ? html`<div class="big">${money(sum(r.map(x => x.amount)), true)}<small> a month</small></div>${r.map(x => html`<div class="row" key=${x.name + x.amount}><div><b>${x.name}</b><small>Next near ${dayDate(x.next)}${x.was !== x.amount ? `, was ${money(x.was, true)}` : ''}</small></div><span class="end">${money(x.amount, true)}</span></div>`)}`
    : html`<p class="quiet">None yet. A charge shows here after three monthly repeats.</p>`}</${Card}>`;
}
function Friends({ txns, today }) {
  const f = friendsTotal(txns.filter(t => t.day.startsWith(today.slice(0, 7)) && t.day <= today));
  if (!f.count) return null;
  const net = f.back - f.paid;
  return html`<${Card} title="Money with friends" icon="users" c="green" half><div class=${'big ' + tone(net)}>${signed(net)}</div><p class="quiet">${monthName(today, 'long')}, sent and got back</p>
    <div class="fin-bar"><p><span>You sent</span><b>${money(f.paid)}</b></p><${Meter} value=${f.paid} max=${Math.max(f.paid, f.back)} color="var(--orange)" label="You sent"/></div>
    <div class="fin-bar"><p><span>You got</span><b>${money(f.back)}</b></p><${Meter} value=${f.back} max=${Math.max(f.paid, f.back)} label="You got"/></div></${Card}>`;
}
function InOut({ txns, today }) {
  const months = byMonth(txns, today, 6).filter(m => m.count), cur = months.at(-1);
  if (!cur) return null;
  const net = cur.income - cur.spent;
  return html`<${Card} title="Money in and out" icon="chart-bar" c="green" half>
    <div class=${'big ' + tone(net)}>${signed(net)}</div><p class="quiet">${monthName(cur.month, 'long')}: ${money(cur.income)} in, ${money(cur.spent)} out</p>
    <${Bars} label="Money in and spending by month" height=${90} format=${money} bars=${months.flatMap(m => [{ label: monthName(m.month), full: `${monthName(m.month)} money in`, value: m.income || null, color: 'var(--green)' }, { label: '', full: `${monthName(m.month)} spent`, value: m.spent || null, color: 'var(--orange)' }])}/>
    <div class="legend gap"><span><i style="background:var(--green)"></i>In</span><span><i style="background:var(--orange)"></i>Out</span></div></${Card}>`;
}
function WorthIt({ txns, onTxn }) {
  const w = worthIt(txns);
  if (!w) return null;
  return html`<${Card} title="Worth it? Your night report ratings" icon="star" c="green" cls="wide">${[['Most worth it', w.best], ['Least worth it', w.worst]].map(([t, rows]) => html`<div key=${t}><h3 class="fin-h">${t}</h3>${rows.map(x => html`<${Txn} key=${x.id} t=${x} onTxn=${onTxn}/>`)}</div>`)}</${Card}>`;
}
function Transactions({ onTxn }) {
  const [q, setQ] = useState(''), [cat, setCat] = useState(''), [n, setN] = useState(8), all = list('txn').sort((a, b) => a.day < b.day ? 1 : -1);
  if (!all.length) return null;
  const cats = [...new Set(all.map(t => t.category || 'Other'))].sort(), find = q.trim().toLowerCase();
  const hits = all.filter(t => (!cat || (t.category || 'Other') === cat) && (!find || `${merchantOf(t)} ${t.note || ''} ${t.category} ${Math.abs(t.amount).toFixed(2)}`.toLowerCase().includes(find)));
  const back = sum(hits.filter(t => t.amount < 0 && !['Transfer', 'Pay'].includes(t.category)).map(t => -t.amount));
  return html`<${Card} title="Transactions" icon="list-checks" c="green" cls="wide">
    <div class="fin-find"><input type="search" aria-label="Search transactions" placeholder="Search" value=${q} onInput=${e => { setQ(e.target.value); setN(8); }}/><select aria-label="Category" value=${cat} onChange=${e => { setCat(e.target.value); setN(8); }}><option value="">All categories</option>${cats.map(c => html`<option value=${c}>${c}</option>`)}</select></div>
    ${(find || cat) && html`<p class="quiet gap">${hits.length} found, ${money(sum(hits.filter(isSpend).map(t => t.amount)), true)} spent${back ? `, ${money(back, true)} back` : ''}</p>`}
    ${hits.slice(0, n).map(t => html`<${Txn} key=${t.id} t=${t} onTxn=${onTxn}/>`)}
    ${!hits.length && html`<p class="quiet gap">Nothing matches.</p>`}
    ${hits.length > n && html`<button class="link gap" onClick=${() => { buzz(); setN(n + 20); }}>Show more</button>`}</${Card}>`;
}

// ---- upcoming and work ----
const calendarItems = (today, keep) => (feed('calendar')?.data?.events || []).filter(keep).map(e => ({ id: e.id + e.start, day: safeDays(e).find(d => d >= today), name: cleanTitle(e.title), title: e.title, time: eventTime(e) })).filter(e => e.day).sort((a, b) => a.day < b.day ? -1 : 1);
const inDays = (today, day) => { const n = daysBetween(today, day); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `${n} days`; };
function Upcoming({ today }) {
  const f = feed('calendar');
  if (!f?.data) return html`<${Card} title="Paydays and bills ahead" icon="calendar-blank" c="green" half><p class="quiet">Calendar not connected yet.</p><button class="btn soft gap" onClick=${() => go('settings')}>Settings</button></${Card}>`;
  const all = calendarItems(today, e => /payday|\bdue\b|deadline/i.test(e.title)), pay = all.find(e => /payday/i.test(e.title)), rest = all.filter(e => e !== pay).slice(0, 4);
  return html`<${Card} title="Paydays and bills ahead" icon="calendar-blank" c="green" half>
    ${pay ? html`<div class="big">${inDays(today, pay.day)}</div><p class="quiet">${pay.name}, ${dayDate(pay.day)}</p>` : html`<p class="quiet">Add a calendar event with "payday" in the title.</p>`}
    ${rest.map(e => html`<div class="row" key=${e.id}><div><b>${e.name}</b><small>${dayDate(e.day)}</small></div><span class="end">${inDays(today, e.day)}</span></div>`)}
    <p class="quiet gap">Calendar checked ${ago(f.fetched_at)}</p></${Card}>`;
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
function Work({ today, onJob }) {
  const editing = useEditing(), jobs = list('job').sort((a, b) => a.order - b.order), names = jobs.map(j => j.name.toLowerCase());
  const shifts = calendarItems(today, e => /\bshift\b|\bwork\b/i.test(e.title) || names.some(n => e.title.toLowerCase().includes(n))).slice(0, 3);
  if (!jobs.length && !shifts.length && !editing) return null;
  return html`<${Card} title="Work and side jobs" icon="briefcase" c="green" half action=${editing ? 'Add' : null} onAction=${() => onJob(null)}>
    ${shifts.map(s => html`<div class="row" key=${s.id}><div><b>${s.name}</b><small>${dayDate(s.day)}, ${fmtTime(s.time)}</small></div><span class="end">${inDays(today, s.day)}</span></div>`)}
    ${jobs.map(j => { const link = safeLink(j.link || ''), body = html`<span class="dot"><${Icon} n=${j.icon || 'briefcase'} fill/></span><div><b>${j.name}</b>${j.note && html`<small>${j.note}</small>`}</div>`;
      return editing ? html`<button class="row" key=${j.id} onClick=${() => onJob(j)}>${body}<${Icon} n="pencil-simple" size=${18}/></button>`
        : link ? html`<a class="row fin-job" key=${j.id} href=${link} target=${/^https?:/i.test(link) ? '_blank' : null} rel="noopener noreferrer" onClick=${buzz}>${body}<${Icon} n="arrow-square-out" size=${18}/></a>` : html`<div class="row" key=${j.id}>${body}</div>`; })}
    ${!jobs.length && !shifts.length && html`<p class="quiet">Add the ways you make money.</p>`}</${Card}>`;
}

export default function Money() {
  useStore(); const [sheet, setSheet] = useState(null), close = () => setSheet(null), today = dayKey(), s = startInfo(today);
  const accounts = list('account').filter(a => !a.hidden).sort((a, b) => (a.order || 0) - (b.order || 0));
  const links = useLinks(), synced = Object.fromEntries((links || []).map(l => [l.id, l.updatedAt]));
  const balances = list('balance'), txns = counted(list('txn'), s.start, s.before);
  const openTxn = id => setSheet({ type: 'txn', id }), addAccount = () => { setEditing(true); setSheet({ type: 'add' }); };
  return html`<${Page} title="Money" sub=${s.before ? `Fully resets ${dayDate(s.start)}` : null} editable action="Add account" onAction=${addAccount}>
    <${Connect} accounts=${accounts} links=${links}/>
    ${accounts.length > 0 && html`<${Worth} accounts=${accounts} balances=${balances} today=${today} s=${s}/>`}
    <${Accounts} accounts=${accounts} balances=${balances} synced=${synced} today=${today} s=${s} onOpen=${id => setSheet({ type: 'account', id })} onAdd=${addAccount}/>
    <${Where} accounts=${accounts}/>
    <${Invest} accounts=${accounts} balances=${balances} today=${today} s=${s}/>
    <${Spending} txns=${txns} today=${today} onTxn=${openTxn} onLimit=${() => setSheet({ type: 'limit' })}/>
    ${txns.length > 0 && html`<${Recurring} txns=${txns} today=${today}/><${InOut} txns=${txns} today=${today}/><${Friends} txns=${txns} today=${today}/>`}
    <${WorthIt} txns=${txns} onTxn=${openTxn}/>
    <${Transactions} onTxn=${openTxn}/>
    <${Upcoming} today=${today}/>
    <${Work} today=${today} onJob=${j => setSheet({ type: 'job', j })}/>
    ${sheet?.type === 'account' && html`<${AccountSheet} id=${sheet.id} balances=${balances} synced=${synced} today=${today} s=${s} onClose=${close} onTxn=${openTxn}/>`}
    ${sheet?.type === 'add' && html`<${AddAccount} onClose=${close}/>`}
    ${sheet?.type === 'txn' && html`<${TxnSheet} id=${sheet.id} onClose=${close}/>`}
    ${sheet?.type === 'limit' && html`<${LimitSheet} onClose=${close}/>`}
    ${sheet?.type === 'job' && html`<${JobSheet} j=${sheet.j} onClose=${close}/>`}</${Page}>`;
}
