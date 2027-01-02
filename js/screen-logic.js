export const duration = value => {
  if (value==null) return '—';
  const n=Math.round(value);
  return n<60 ? n+'m' : Math.floor(n/60)+'h '+n%60+'m';
};
export function screenEntry(day, hours, minutes, apps) {
  if (hours==='' && minutes==='') throw Error('Enter the daily total');
  const valid = (v,max)=>Number.isInteger(+v) && +v>=0 && +v<=max;
  const total=60*hours + Number(minutes);
  if (!valid(hours,24) || !valid(minutes,59) || total>1440) throw Error('Check hours and minutes');
  const names=new Set(), rows=[];
  let sum=0;
  for (const a of apps) {
    const name=a.name.trim(), id=name.toLowerCase();
    if (!name && a.minutes==='') continue;
    if (!name || a.minutes==='' || !valid(a.minutes,1440)) throw Error('Enter an app and its minutes');
    if (names.has(id)) throw Error('Use one row per app');
    names.add(id); sum+=Number(a.minutes);
    rows.push({name, minutes:Number(a.minutes)});
  }
  if (sum>total) throw Error('App minutes exceed the daily total');
  return {day,minutes:total,apps:rows};
}
export function appTotals(rows) {
  const map = new Map();
  for (const row of rows) for (const a of row.apps) {
    const key=a.name.toLowerCase(), item=map.get(key) || {name:a.name,minutes:0,days:0};
    item.minutes+=a.minutes; item.days++; map.set(key,item);
  }
  return [...map.values()].sort((a,b)=>b.minutes-a.minutes);
}

/** One foreground app at a time. A new open supersedes an unclosed session.
 * Attribute completed sessions to the HQ day of opening. Never fill missing time. */
export function phoneUsage(records, fixes=[]) {
  const visits=new Map();
  const events=records.flatMap(r=>r.events.map(e=>({...e,day:r.day}))).sort((a,b)=>a.at-b.at);
  const days=new Map();
  let start=null;
  for(const e of events) {
    if(e.open) {start=e; continue;}
    if(!start || start.name.toLowerCase()!==e.name.toLowerCase()) continue;
    const elapsed=e.at-start.at, s=start;
    start=null;
    if(elapsed<=0 || elapsed>4*3600000) continue;
    visits.set(String(s.at),{...s,minutes:elapsed/60000});
  }
  // Only override individual visits. Later synced sessions still count.
  for(const fix of fixes) for(const [key,value] of Object.entries(fix.changes)) {
    if(value===null) visits.delete(key);
    else visits.set(key,{...value,day:fix.day});
  }
  for(const [key,s] of visits) {
    const row=days.get(s.day)||{day:s.day,minutes:0,sessions:[],apps:[],auto:true};
    const minutes=s.minutes;
    row.sessions.push({...s,key});
    row.minutes+=minutes;
    let app=row.apps.find(a=>a.name.toLowerCase()===s.name.toLowerCase());
    if(!app) {app={name:s.name,minutes:0};row.apps.push(app);}
    app.minutes+=minutes;
    days.set(s.day,row);
  }
  return days;
}

export function dailyOpens(events=[], overrides=[]) {
  const by=new Map();
  for(const {open,name} of events) if(open) {
    const k=name.trim().toLowerCase();
    by.set(k,{name,count:(by.get(k)?.count??0)+1});
  }
  for(const {name,count} of overrides) by.set(name.trim().toLowerCase(),{name,count,manual:true});
  const apps=[...by.values()];
  return {apps,total:apps.length?apps.reduce((s,a)=>s+a.count,0):null};
}
