import {html, useState, Page, Card, Sheet, Field, Bars, Donut, Facts, LineChart, Icon, useEditing, buzz, toast, num, dayDate} from '../ui.js';
import {useStore, get, list, put, remove, settings, saveSettings} from '../store.js';
import {dayKey, lastDays, toDate} from '../logic.js';
import {mean} from '../data.js';
import {Trends} from '../trends.js';
import {phoneUsage, duration, screenEntry, appTotals} from '../screen-logic.js';

const empty = () => ({name:'',minutes:''});
export function ScreenLog({day, close}) {
  const record=get('screen:'+day);
  const [apps,set]=useState(()=>record?.apps.length ? record.apps : [empty()]);
  const [error,fail]=useState('');
  const update=(i,k,v)=>set(prev=>prev.map((a,j)=>i===j?{...a,[k]:v}:a));
  const save=e=>{
    e.preventDefault();
    const {hours,minutes}=Object.fromEntries(new FormData(e.currentTarget));
    try {
      const data=screenEntry(day,hours,minutes,apps);
      put('screen','screen:'+day,data);
      buzz(); toast('Screen time saved'); close();
    } catch(err) {fail(err.message);}
  };
  return html`<${Sheet} title=${'Screen Time · '+dayDate(day)} onClose=${close}>
    <form class="form" onSubmit=${save}>
      <div class="hq-fields"><${Field} label="Total hours"><input name="hours" type="number" inputmode="numeric" min="0" max="24" placeholder="0" defaultValue=${record?Math.floor(record.minutes/60):''}/></${Field}>
      <${Field} label="Minutes"><input name="minutes" type="number" inputmode="numeric" min="0" max="59" placeholder="0" defaultValue=${record?record.minutes%60:''}/></${Field}></div>
      <small>Top apps or categories · optional</small>
      ${apps.map((a,i)=>html`<div class="hq-app">
        <input aria-label="App or category" placeholder="App or category" maxlength="60" value=${a.name} onInput=${e=>update(i,'name',e.target.value)}/>
        <input aria-label="App minutes" placeholder="Min" type="number" inputmode="numeric" min="0" max="1440" value=${a.minutes} onInput=${e=>update(i,'minutes',e.target.value)}/>
        <button class="icon-btn" type="button" aria-label="Remove app" onClick=${()=>{buzz();set(apps.filter((_,j)=>j!==i));}}><${Icon} n="x" size=${17}/></button>
      </div>`)}
      <button type="button" class="chip" onClick=${()=>{buzz();set([...apps,empty()]);}}>+ Add app</button>
      ${error && html`<p role="alert" class="down">${error}</p>`}
      <button class="btn">Save screen time</button>
    </form></${Sheet}>`;
}
const colors=['cyan','violet','pink','orange','blue','lime'];
export default function Screen() {
  useStore();
  const editing=useEditing(), today=dayKey(), [picked,select]=useState(null), [open,show]=useState(false);
  const events=list('phoneEvents'), auto=phoneUsage(events);
  const keys=lastDays(today,14), rows=keys.map(d=>get('screen:'+d)??auto.get(d)), week=rows.slice(-7).filter(Boolean);
  const sessions=keys.slice(-7).flatMap(d=>auto.get(d)?.sessions||[]);
  const periods=['4–8 am','8 am–noon','12–4 pm','4–8 pm','8 pm–midnight','12–4 am'];
  const buckets=periods.map((full,i)=>({full,label:['4a','8a','12p','4p','8p','12a'][i],value:sessions.filter(s=>(Math.floor(s.hour/4)+5)%6===i).length}));
  const peak=buckets.reduce((a,b)=>a.value>b.value?a:b);
  const last=events.flatMap(r=>r.events).reduce((v,e)=>!v||e.at>v.at?e:v,null);
  const day=picked||today, manual=get('screen:'+day),record=manual??auto.get(day), limit=settings().phoneLimit;
  const apps=appTotals(week), total=week.reduce((n,r)=>n+r.minutes,0);
  const parts=apps.slice(0,6).map((a,i)=>({label:a.name,value:a.minutes,color:'var(--'+colors[i]+')'}));
  const other=total-parts.reduce((sum,p)=>sum+p.value,0);
  if(other) parts.push({label:'Other time',value:other,color:'var(--ink-3)'});
  const matched=rows.filter(Boolean).map(r=>({...r,scroll:get('checkin:pm:'+r.day)?.scroll})).filter(r=>Number.isFinite(r.scroll));
  const byScroll=high=>duration(mean(matched.filter(r=>(r.scroll>=6)===high).map(r=>r.minutes)));
  const avg=mean(week.map(r=>r.minutes));
  const prior=rows.slice(0,7).filter(Boolean), diff=avg-mean(prior.map(r=>r.minutes));
  const lead=apps[0]?.minutes?apps[0]:null;
  const options=keys.filter(d=>d>=(settings().startDay||'') || d===today).reverse();
  return html`<${Page} title="Screen Time" back="more" synced=${last?new Date(last.at).toISOString():null} editable>
    ${editing && html`<${Card} title="Daily target" icon="target" cls="wide"><form class="form" onSubmit=${e=>{e.preventDefault();const n=e.currentTarget.elements.limit.value;saveSettings({phoneLimit:n?+n:null});buzz();toast('Target saved');}}>
      <${Field} label="Minutes · blank for none"><input type="number" inputmode="numeric" min="1" max="1440" name="limit" defaultValue=${limit??''}/></${Field}><button class="btn soft">Save target</button></form></${Card}>`}
    <${Card} cls="wide" title="On your phone" icon="device-mobile" c="cyan" action="iPhone setup" to="settings/screen">
      <div class="hq-fields"><div class="big">${duration(record?.minutes)}</div>
        <select aria-label="Screen Time date" onChange=${e=>{buzz();select(e.target.value);}}>${options.map(d=>html`<option selected=${day===d} value=${d}>${dayDate(d)}</option>`)}</select></div>
      <small>${manual?'Manual total':record?'Selected apps · estimate':last?'Waiting for a completed visit':'Set up automatic tracking above'}</small>
      ${record?.apps.map(a=>html`<div class="mini"><b style="overflow-wrap:anywhere">${a.name}</b><span>${duration(a.minutes)}</span></div>`)}
      <button class="btn soft" onClick=${()=>{buzz();show(true);}}>${manual?'Edit time':record?'Enter full total':'Log screen time'}</button>
      ${editing && manual && html`<button class="chip" onClick=${()=>{buzz();toast('Log removed',remove(record.id));}}>Remove this log</button>`}
    </${Card}>
    <${Card} title=${rows.some(r=>r?.auto)?'Daily use · includes estimates':'Daily use · 14 days'} info="Manual totals replace estimates for that day. Averages use logged days only." icon="chart-bar" c="cyan">
      <${Bars} bars=${rows.map((r,i)=>({label:toDate(keys[i]).getDate(),full:dayDate(keys[i]),value:r?.minutes??null,hi:keys[i]===day}))} goal=${limit} format=${duration} label="Phone minutes per day"/>
      <${Facts} items=${[[duration(avg),'7-day avg'],[week.length+'/7','Days logged'],limit && [duration(limit),'Daily target']]}/>
      ${prior.length>=3 && week.length>=3 && html`<small>${duration(Math.abs(diff))} ${diff>0?'more':diff<0?'less':'change'} per day vs. prior week</small>`}
    </${Card}>
    <${Card} title="Time by app · 7 days" icon="chart-pie-slice" c="cyan">
      ${total>0 ? html`<${Donut} size=${130} parts=${parts} center=${duration(total)} sub="Total" format=${duration} label="Time by app"/>
        ${lead && html`<small style="overflow-wrap:anywhere">Top logged app · ${lead.name} · ${lead.days}/${week.length} logged days</small>`}
        ${parts.map(p=>html`<div class="row"><div style="overflow-wrap:anywhere"><b style=${'color:'+p.color}>${p.label}</b></div><b>${duration(p.value)}</b><small>${num(100*p.value/total)}%</small></div>`)}` : html`<${LineChart} points=${[]} label="App time" height=${90}/>`}
    </${Card}>
    ${last && html`<${Card} title="App visits · 7 days" icon="clock" c="cyan" info="Completed visits by start hour. Missed triggers and visits over four hours are excluded. Switches and network delays can affect estimates.">
      <${Facts} items=${[[sessions.length,'Visits'],[duration(mean(sessions.map(s=>s.minutes))),'Avg visit'],sessions.length>0 && buckets.filter(b=>b.value===peak.value).length===1 && [peak.full,'Most opens']]}/>
      <${Bars} bars=${buckets} label="Completed visits by start hour" format=${v=>v+(v===1?' visit':' visits')}/>
      ${appTotals(keys.slice(-7).map(d=>auto.get(d)).filter(Boolean)).map(a=>html`<div class="row"><div style="overflow-wrap:anywhere"><b>${a.name}</b><small>Tracked estimate</small></div><b>${duration(a.minutes)}</b></div>`)}
    </${Card}>`}
    <${Card} title="Phone time by scrolling rating" icon="chart-line" c="violet" info="Average phone use on matched nights in the last 14 days, grouped by your mindless scrolling rating.">
      <${Facts} items=${[[byScroll(false),'Below 6/10'],[byScroll(true),'6/10 or more'],[matched.length,'Matched days']]}/>
      <${LineChart} label="Phone time on rated days" format=${duration} points=${matched.map(r=>({x:dayDate(r.day)+' · scroll '+r.scroll+'/10',y:r.minutes}))} height=${92}/>
    </${Card}>
    <${Trends} title="Phone habits" page="screen" keys=${['scroll','phoneBed','distractions']} c="violet"/>
    ${open && html`<${ScreenLog} day=${day} close=${()=>show(false)}/>`}
  </${Page}>`;
}
