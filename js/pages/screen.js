import {html, useState, Page, Card, Sheet, Field, Bars, Donut, Facts, LineChart, Icon, useEditing, buzz, toast, num, dayDate} from '../ui.js';
import {useStore, get, list, put, remove, settings, saveSettings} from '../store.js';
import {dayKey, lastDays, toDate} from '../logic.js';
import {mean} from '../data.js';
import {Trends} from '../trends.js';
import {dailyOpens, phoneUsage, duration, screenEntry, appTotals} from '../screen-logic.js';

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
function Visits({day,items,close}) {
  const id='visitFix:'+day, saved=get(id);
  const [pick,set]=useState(null);
  const clock=s=>s.time??String(s.hour).padStart(2,'0')+':'+String(new Date(s.at).getUTCMinutes()).padStart(2,'0');
  const change=(key,value)=>{
    const changes={...get(id)?.changes,[key]:value};
    put('visitFix',id,{day,changes}); buzz(); set(null);
  };
  const save=e=>{
    e.preventDefault();
    const f=Object.fromEntries(new FormData(e.currentTarget)), name=f.name.trim();
    if(!name) return toast('Enter an app name');
    const minutes=Number(f.minutes);
    if(items.reduce((n,s)=>n+(s.key===pick.key?0:s.minutes),minutes)>1440) return toast('Over 24 hours in one day');
    change(pick.key??'manual:'+crypto.randomUUID(),{name,time:f.time,hour:Number(f.time.slice(0,2)),minutes});
  };
  return html`<${Sheet} title=${'Timed sessions · '+dayDate(day)} onClose=${close}>
    ${pick?html`<form class="form" onSubmit=${save}>
      <${Field} label="App"><input required name="name" maxlength="50" defaultValue=${pick.name||''}/></${Field}>
      <div class="hq-fields">
        <${Field} label="Start time"><input type="time" required name="time" defaultValue=${pick.key?clock(pick):''}/></${Field}>
        <${Field} label="Minutes"><input type="number" inputmode="decimal" min="0.001" max="1440" step="any" required name="minutes" defaultValue=${pick.key?Math.max(.001,+pick.minutes.toFixed(3)):''}/></${Field}>
      </div>
      <button class="btn">Save visit</button>
      <button type="button" class="btn soft" onClick=${()=>set(null)}>Cancel</button>
      ${pick.key && html`<button type="button" class="btn bad" onClick=${()=>{change(pick.key,null);toast('Visit removed');}}>Remove visit</button>`}
    </form>`:html`
      <button class="btn" onClick=${()=>{buzz();set({});}}>Add visit</button>
      <small>${items.length} ${items.length===1?'visit':'visits'} · Day starts at 4 am</small>
      ${[...items].sort((a,b)=>((a.hour+20)%24)-((b.hour+20)%24)||clock(a).localeCompare(clock(b))).map(s=>html`<button class="row" key=${s.key} onClick=${()=>{buzz();set(s);}}>
        <div style="overflow-wrap:anywhere"><b>${s.name}</b><small>${clock(s)}</small></div><b>${s.minutes<1?'<1m':duration(s.minutes)}</b><${Icon} n="pencil-simple" size=${16}/>
      </button>`)}
      ${saved && html`<button class="btn soft" onClick=${()=>{buzz();toast('Automatic visits restored',remove(id));}}>Restore automatic visits</button>`}
    `}
  </${Sheet}>`;
}

function OpenEditor({day,events,apps,close}) {
  const id='openCounts:'+day, blank={name:'',count:''};
  const [rows,set]=useState(()=>apps.length?apps.map(a=>({...a,count:a.manual?a.count:''})):[blank]);
  const update=(i,k,value)=>set(prev=>prev.map((a,j)=>i===j?{...a,[k]:value}:a));
  const entries=rows.filter(a=>a.count!=='').map(a=>({name:a.name.trim(),count:Number(a.count)}));
  const save=e=>{
    e.preventDefault();
    if(entries.some(a=>!a.name || !Number.isSafeInteger(a.count) || a.count<0)) return toast('Enter an app and a whole number');
    if(new Set(entries.map(a=>a.name.toLowerCase())).size!==entries.length) return toast('Use one count per app');
    if(entries.length) put('openCounts',id,{day,apps:entries});
    else if(get(id)) remove(id);
    buzz();close();toast('App opens saved');
  };
  return html`<${Sheet} title=${'App opens · '+dayDate(day)} onClose=${close}>
    <form class="form" onSubmit=${save}>
      <small>Enter the day’s total per app. Clear a count to use automatic tracking.</small>
      ${rows.map((a,i)=>html`<div class="hq-app">
        <input aria-label="App name" placeholder="App name" maxlength="60" required=${a.count!==''} value=${a.name} onInput=${e=>update(i,'name',e.target.value)}/>
        <input aria-label="Opens" placeholder=${String(a.auto??'Opens')} type="number" inputmode="numeric" min="0" step="1" value=${a.count} onInput=${e=>update(i,'count',e.target.value)}/>
        <button type="button" class="icon-btn" aria-label="Clear count" onClick=${()=>{buzz();set(rows.filter((_,j)=>i!==j));}}><${Icon} n="x"/></button>
      </div>`)}
      <button type="button" class="chip" onClick=${()=>{buzz();set([...rows,blank]);}}>+ Add app</button>
      <b>Total opens · ${dailyOpens(events,entries).total??'—'}</b>
      <button class="btn">Save opens</button>
    </form></${Sheet}>`;
}

export default function Screen() {
  useStore();
  const editing=useEditing(), today=dayKey(), [picked,select]=useState(null), [open,show]=useState(false);
  const events=list('phoneEvents'), auto=phoneUsage(events,list('visitFix'));
  const keys=lastDays(today,14), rows=keys.map(d=>get('screen:'+d)??auto.get(d)), week=rows.slice(-7).filter(Boolean);
  const sessions=keys.slice(-7).flatMap(d=>auto.get(d)?.sessions||[]);
  const periods=['4–8 am','8 am–noon','12–4 pm','4–8 pm','8 pm–midnight','12–4 am'];
  const buckets=periods.map((full,i)=>({full,label:['4a','8a','12p','4p','8p','12a'][i],value:sessions.filter(s=>(Math.floor(s.hour/4)+5)%6===i).length}));
  const peak=buckets.reduce((a,b)=>a.value>b.value?a:b);
  const last=events.flatMap(r=>r.events).reduce((v,e)=>!v||e.at>v.at?e:v,null);
  const day=picked||today, manual=get('screen:'+day),record=manual??auto.get(day), limit=settings().phoneLimit;
  const dayEvents=get('phoneEvents:'+day)?.events??[];
  const opens=d=>dailyOpens(get('phoneEvents:'+d)?.events,get('openCounts:'+d)?.apps);
  const counts=opens(day), tracked=dailyOpens(dayEvents).apps;
  const names=new Map([...counts.apps,...(record?.apps||[])].map(a=>[a.name.toLowerCase(),a.name]));
  const editorApps=[...names].map(([k,name])=>({name,...counts.apps.find(a=>a.name.toLowerCase()===k),auto:tracked.find(a=>a.name.toLowerCase()===k)?.count}));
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
      <button class="chip" onClick=${()=>{buzz();show('visits');}}>Edit timed sessions</button>
      ${editing && manual && html`<button class="chip" onClick=${()=>{buzz();toast('Log removed',remove(record.id));}}>Remove this log</button>`}
    </${Card}>
    <${Card} title=${'App visits · '+dayDate(day)} icon="device-mobile" c="cyan" action="Edit opens" onAction=${()=>{buzz();show('opens');}}>
      <div class="big">${counts.total??'—'}<small> total opens</small></div>
      ${counts.apps.map(a=>html`<div class="row"><div style="overflow-wrap:anywhere"><b>${a.name}</b><small>${a.manual?'Manual':'Automatic'}</small></div><b>${a.count}</b></div>`)}
      <${Bars} label="App opens · 7 days" height=${85} bars=${lastDays(day,7).map(d=>({full:dayDate(d),label:dayDate(d).slice(0,3),value:opens(d).total,hi:d===day}))} format=${v=>v+(v===1?' open':' opens')}/>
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
    ${(last||sessions.length>0) && html`<${Card} title="Timed sessions · 7 days" action="Edit" onAction=${()=>{buzz();show('visits');}} icon="clock" c="cyan" info="Completed visits by start hour. Missed triggers and visits over four hours are excluded. Switches and network delays can affect estimates.">
      <${Facts} items=${[[sessions.length,'Sessions'],[duration(mean(sessions.map(s=>s.minutes))),'Avg session'],sessions.length>0 && buckets.filter(b=>b.value===peak.value).length===1 && [peak.full,'Most sessions']]}/>
      <${Bars} bars=${buckets} label="Completed visits by start hour" format=${v=>v+(v===1?' visit':' visits')}/>
      ${appTotals(keys.slice(-7).map(d=>auto.get(d)).filter(Boolean)).map(a=>html`<div class="row"><div style="overflow-wrap:anywhere"><b>${a.name}</b><small>Tracked estimate</small></div><b>${duration(a.minutes)}</b></div>`)}
    </${Card}>`}
    <${Card} title="Phone time by scrolling rating" icon="chart-line" c="violet" info="Average phone use on matched nights in the last 14 days, grouped by your mindless scrolling rating.">
      <${Facts} items=${[[byScroll(false),'Below 6/10'],[byScroll(true),'6/10 or more'],[matched.length,'Matched days']]}/>
      <${LineChart} label="Phone time on rated days" format=${duration} points=${matched.map(r=>({x:dayDate(r.day)+' · scroll '+r.scroll+'/10',y:r.minutes}))} height=${92}/>
    </${Card}>
    <${Trends} title="Phone habits" page="screen" keys=${['scroll','phoneBed','distractions']} c="violet"/>
    ${open==='opens' && html`<${OpenEditor} day=${day} events=${dayEvents} apps=${editorApps} close=${()=>show(false)}/>`}
    ${open==='visits' && html`<${Visits} day=${day} items=${auto.get(day)?.sessions||[]} close=${()=>show(false)}/>`}
    ${open===true && html`<${ScreenLog} day=${day} close=${()=>show(false)}/>`}
  </${Page}>`;
}
