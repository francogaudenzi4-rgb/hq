// Pure rules for the morning and night reports and the Good and bad days page. Tested with node.
import { pastTopics, NEW, EXTRA, FORECASTS, PAIRS } from './expectations.js';
import { dueList, dueToday } from './collect-logic.js';
import { addDays, avg, compare, daysBetween, eventDays, keyOf, lastDays, toDate, weekday } from './logic.js';
import { usualGap } from './laundry-logic.js';
import { monthBack } from './people-logic.js';
import { isExam, schoolItems, semester } from './school-logic.js';

/** 'pm', 'am/2027-01-05' or 'pm/2027-01-05/edit'. Bad or future days fall back to today. */
export function parseArg(arg = '', today) {
  const [p, d, e] = arg.split('/'), real = /^\d{4}-\d{2}-\d{2}$/.test(d || '') && keyOf(toDate(d)) === d && d <= today;
  return { part: p === 'pm' ? 'pm' : 'am', day: real ? d : today, edit: real && e === 'edit' };
}

const LEVEL = ['Zero', 'Low', 'Okay', 'High', 'Max'], AMOUNT = ['None', 'A little', 'Some', 'A lot', 'Nonstop'];
const Q = (part, theme, id, type, label, short, every, x) => ({ part, theme, id, type, label, short, every, ...x });
const scale = (part, theme, id, label, short, words, every, x) => Q(part, theme, id, 'scale', label, short, every, { words, ...x }), text = (part, theme, id, label, short, every, place) => Q(part, theme, id, 'text', label, short, every, { place });
export const TAGS = ['People', 'School', 'Work', 'Sleep', 'Exercise', 'Food', 'Money', 'Phone', 'Weather', 'Health', 'Time alone', 'Fun'].map(t => [t.toLowerCase(), t]);
/** Every question, in the order asked. `every` = days between asks. `worse` means a higher number is worse. */
export function washReminder(days, day) {
  if (!days.length) return null;
  const gap = daysBetween(days.at(-1), day);
  return gap >= Math.min(14, usualGap(days) || 14) ? gap : null;
}

export function changesFor(checks, days, part) {
  const byDay = new Map(checks.filter(c => c.part === part).map(c => [c.day,c]));
  return QUESTIONS.filter(q => q.part === part && q.type === 'scale' && !q.max).flatMap(q => {
    const values = days.map(day => q.id==='rested' ? restedScore(byDay.get(day)) : byDay.get(day)?.[q.id] ?? null);
    const past = values.slice(0,-1).filter(Number.isFinite);
    if (past.length < 2 || values.at(-1) == null) return [];
    const delta = Math.round((values.at(-1) - past.reduce((a,b) => a+b,0) / past.length) * 10) / 10;
    return delta ? [{ label: ratingName(q.id,q.short), question: ratingQuestion(q.id), values, count: past.length, delta }] : [];
  }).sort((a,b) => Math.abs(b.delta) - Math.abs(a.delta));
}

export function readingFor(books, checks, day, part, today) {
  const saved = checks.find(c => c.day === day && c.part === part)?.bookNotes || {};
  return books.filter(b => saved[b.id] || (day === today && !b.doneDay && b.page > 0 &&
    !checks.some(c => c.bookNotes?.[b.id]?.page === b.page && c.bookNotes[b.id].score != null)));
}

export function bookHistory(checks, id) {
  return checks.filter(c => c.bookNotes?.[id]).map(c => ({ day: c.day, part: c.part, ...c.bookNotes[id] }))
    .filter(x => x.score != null || x.note?.trim()).sort((a,b) => (a.day + a.part).localeCompare(b.day + b.part));
}

export const QUESTIONS = [
  scale('am','rest','rested','How rested do you feel this morning?', 'Morning rest', ['Exhausted','Tired','Okay','Rested','Refreshed'],1),
  scale('am','pace','exerciseMood','How do you feel about exercising today?', 'Desire to exercise', ['Dreading it','Reluctant','Neutral','Looking forward to it','Excited'],3),
  Q('am','pace','soloMinutes','minutes','How much time would you like to yourself today?', 'Time wanted alone',4),
  scale('pm','day','scrollMood','How do you feel about how much time you spent scrolling today?', 'Satisfaction with scrolling', ['Way too much','Too much','A bit much','About right','Happy with it'],1),
  scale('pm', 'wind', 'livedValues', 'How well did your choices match your values?', 'Living your values', LEVEL, 3),
  scale('pm', 'time', 'meaning', 'How happy are you with how you spent today?', 'Time well spent', ['Poor','Fair','Okay','Good','Great'], 1),
  scale('pm', 'time', 'interruptions', 'How often did you get interrupted?', 'Interruptions', AMOUNT, 1, { worse: true }),
  scale('pm', 'wind', 'readyTomorrow', 'How prepared do you feel for tomorrow?', 'Ready for tomorrow', LEVEL, 1),
  scale('am', 'body', 'nerves', 'How worried are you about today?', 'Worry', ['Calm', 'A little', 'Some', 'Worried', 'Anxious'], 2, { worse: true }),
  Q('am', 'body', 'phoneBed', 'choice', 'How much did you use your phone in bed last night?', 'Phone in bed', 2, { options: [['none', 'None'], ['some', 'Some'], ['a lot', 'A lot']] }),
  Q('am', 'today', 'top3', 'top3', 'What do you want to get done?', 'Plans', 1),
  scale('am', 'today', 'realistic', 'How likely are you to finish everything on your list today?', 'Realistic plans', ['A stretch', 'Tough', 'Possible', 'Likely', 'Easy'], 1),
  text('am', 'ahead', 'excited', 'What are you looking forward to today?', 'Excited for', 2, 'Big or small'),
  Q('pm', 'check', 'top3Done', 'top3done', 'Did you get these done?', 'Plans done', 1),
  Q('pm', 'day', 'studyHours', 'choice', 'Did you study today?', 'Study hours', 1, { options: [[0, 'No'], [0.5, '30 min'], [1, '1 h'], [2, '2 h'], [3, '3 h'], [4, '4 h+']] }),
  scale('pm', 'day', 'stress', 'How stressed were you?', 'Stress', ['Calm', 'A little', 'Some', 'Stressed', 'Overloaded'], 1, { worse: true }),
  Q('pm', 'day', 'caffeineMg', 'mg', 'How much caffeine did you have today?', 'Caffeine, mg', 2, { worse: true }),
  Q('pm', 'social', 'with', 'people', 'Who did you spend time with today?', 'Spent time with', 1),
  Q('pm', 'social', 'newPeople', 'met', 'Did you meet anyone new today?', 'Someone new', 2),
  scale('pm', 'social', 'outgoing', 'How outgoing were you?', 'Outgoing', ['Quiet', 'Reserved', 'Between', 'Outgoing', 'Social'], 3),
  Q('am', 'relationships', 'scores', 'scores', 'How close do you feel?', 'Relationship scores', 1),
  scale('am', 'pace', 'load', 'How packed does today feel?', 'Day ahead', ['Wide open', 'Light', 'Steady', 'Busy', 'Packed'], 1),
  scale('am', 'rest', 'dreamRecall', 'How clearly do you remember your dreams?', 'Dream recall', LEVEL, 5),
  scale('am', 'rest', 'wakeEase', 'How easy was it to get out of bed?', 'Getting up', LEVEL, 3),
  scale('pm', 'time', 'challenge', 'How challenging was your schoolwork?', 'Schoolwork difficulty', LEVEL, 3),
  scale('pm', 'wind', 'financialEase', 'How comfortable do you feel about money?', 'Money comfort', LEVEL, 7),
  text('pm', 'better', 'better', 'What would make tomorrow better?', 'What would make tomorrow better', 2, 'One change'),
  ...NEW,
  Q('pm', 'better', 'deep', 'deep', 'One deeper question', 'Deeper question', 5),
];
/** No longer asked. Kept so past days still show their answers. */
export const RETIRED = [
  scale('am','focusPlan','skillProgress','Compared with a month ago, how are you doing at this activity?', 'Progress this month', ['Much worse','A little worse','About the same','Better','Much better'],7),
  ...pastTopics,
  scale('am', 'values', 'confidenceToday', 'How confident are you about sticking to these?', 'Confidence in your values', LEVEL, 3),
  scale('pm', 'wind', 'unplug', 'How easy was it to stop thinking about work or school tonight?', 'Switching off', ['Hard', 'Tricky', 'Okay', 'Easy', 'Effortless'], 1),
  scale('am', 'rest', 'feel', 'How did you sleep?', 'Sleep quality', ['Poorly', 'Restless', 'Okay', 'Well', 'Great'], 1),
  scale('am', 'rest', 'energy', 'How\'s your energy?', 'Morning energy', ['Drained', 'Tired', 'Steady', 'Fresh', 'Charged'], 1),
  Q('am', 'today', 'startWhen', 'choice', 'When will you start the first one?', 'Start time', 1, { options: [['morning', 'Morning'], ['afternoon', 'Afternoon'], ['evening', 'Evening']] }),
  scale('am', 'today', 'taskFriction', 'How hard will it be to start your first task?', 'Starting difficulty', LEVEL, 3),
  text('am', 'ahead', 'distraction', 'What could distract you today?', 'Distraction', 2, 'A distraction to watch for'),
  scale('pm', 'day', 'focus', 'How focused were you?', 'Focus', LEVEL, 1),
  scale('pm', 'day', 'scroll', 'How much mindless scrolling?', 'Scrolling', AMOUNT, 1, { worse: true }),
  scale('am', 'pace', 'moveReady', 'How ready do you feel to exercise?', 'Exercise readiness', LEVEL, 3),
  scale('am', 'pace', 'attention', 'How clear is your head?', 'Mental clarity', ['Foggy', 'Hazy', 'Okay', 'Clear', 'Sharp'], 3),
  scale('pm', 'better', 'downtime', 'How much time did you get to unwind?', 'Time to unwind', AMOUNT, 3),
  scale('pm', 'better', 'connection', 'How connected did you feel to others?', 'Connection', LEVEL, 3),
  scale('pm', 'better', 'progress', 'How much progress did you make on personal projects?', 'Project progress', LEVEL, 3),
  scale('am', 'focusPlan', 'noise', 'How much do you expect noise to distract you today?', 'Expected noise', LEVEL, 5),
  scale('am', 'focusPlan', 'creative', 'How much do you feel like making something today?', 'Creative drive', LEVEL, 4),
  scale('am', 'focusPlan', 'distractions', 'How distracting is your phone likely to be?', 'Phone temptation', LEVEL, 5),
  scale('pm', 'social', 'heard', 'How well did people listen to you?', 'Feeling heard', LEVEL, 3),
  scale('pm', 'social', 'belong', 'How much did you feel like you belonged?', 'Belonging', LEVEL, 5),
  scale('pm', 'time', 'play', 'How much fun did you have in your free time?', 'Free time enjoyment', LEVEL, 4),
  scale('pm', 'wind', 'patience', 'How patient were you with yourself?', 'Patience with yourself', LEVEL, 4),

  scale('pm', 'social', 'support', 'How supported did you feel today?', 'Feeling supported', LEVEL, 2),
  scale('am', 'pace', 'socialEnergy', 'How much time around people sounds good?', 'Social time wanted', AMOUNT, 3),
  scale('am', 'pace', 'aloneTime', 'How much time do you want to yourself?', 'Time alone wanted', LEVEL, 4),
  scale('pm', 'time', 'learning', 'How much did you learn today?', 'Learning', LEVEL, 4),
  scale('am', 'focusPlan', 'priorities', 'How clear are your priorities?', 'Clear priorities', ['Unclear', 'Vague', 'Okay', 'Clear', 'Very clear'], 1),
  scale('am', 'drive', 'quietTime', 'How much uninterrupted time do you expect?', 'Uninterrupted time', ['None', 'Very little', 'Some', 'Plenty', 'All day'], 1),
  scale('am', 'drive', 'control', 'How much of your schedule can you choose?', 'Control over time', ['None', 'A little', 'Half', 'Most', 'All'], 1),
  scale('pm', 'wind', 'room', 'How comfortable was your space today?', 'Comfort at home', LEVEL, 5),
  scale('pm', 'day', 'decisions', 'How tiring was making decisions today?', 'Decision fatigue', LEVEL, 5),
  Q('am', '', 'body', 'ten', '', 'Morning body'),
  Q('am', '', 'reach', 'person', '', 'Wanted to talk to'), Q('pm', '', 'reached', 'reached', '', 'Talked to them'),
  Q('pm', '', 'caffeine', 'number', '', 'Caffeine drinks'), Q('pm', '', 'up', 'tags', '', 'Made it better'), Q('pm', '', 'down', 'tags', '', 'Made it worse'),
  Q('am', '', 'hours', 'hours', '', 'Hours slept'), Q('am', '', 'mood', 'ten', '', 'Morning mood'), Q('am', '', 'motivation', 'ten', '', 'Motivation'), Q('am', '', 'confidence', 'ten', '', 'Confidence'),
  Q('pm', '', 'energy', 'ten', '', 'Night energy'), Q('pm', '', 'mood', 'ten', '', 'Night mood'), Q('pm', '', 'fun', 'ten', '', 'Fun'), Q('pm', '', 'proud', 'ten', '', 'Proud'), Q('pm', '', 'body', 'ten', '', 'Night body'), Q('pm', '', 'eating', 'ten', '', 'Eating'), Q('pm', '', 'social', 'ten', '', 'Time with people'), Q('pm', '', 'outside', 'word', '', 'Time outside'),
];
export const TITLES = {
  am: { drive: 'Looking ahead', extraIdeas: 'More ideas', values: 'Your morals', reading: 'On your bookshelf', brief: 'Good morning', follow: 'From yesterday', rest: 'How you woke up', relationships: 'Relationships', pace: 'Today’s pace', body: 'Body check-in', today: 'Your plans', ahead: 'Looking forward', ideas: 'Quick ideas' },
  pm: { practice: 'Next workout', growth: 'Today’s activities', time: 'Your time', wind: 'Winding down', extraIdeas: 'More ideas', reading: 'On your bookshelf', body: 'Body check-in', rating: 'How was today?', lift: 'Your whole day', exam: 'Your exam', follow: 'From today', check: 'This morning', day: 'Daily check-in', social: 'People', habits: 'Habits', good: 'Best moment?', bad: 'Anything wrong?', echo: 'Looking back', better: 'Reflection', ideas: 'Quick ideas', journal: 'Anything else?' },
};
export const DEEP = ["What are you getting better at?","What surprised you?","What do you want to be known for?","Any dream lately?","What are you saving for?","What song fits this week?"];
const spot = (day, n) => ((daysBetween('2027-01-01', day) % n) + n) % n;
export function deepFor(day, checks = []) {
  const past = (Array.isArray(checks)?checks:[]).filter(c=>c.day<day && c.deep?.q).sort((a,b)=>a.day.localeCompare(b.day));
  const last = new Map(past.map(c=>[c.deep.q,c.day]));
  const start=spot(day,DEEP.length);
  return DEEP.slice(start).concat(DEEP.slice(0,start)).sort((a,b)=>(last.get(a)||'').localeCompare(last.get(b)||''))[0];
}

export function restedScore(c) {
  if (c?.rested!=null) return c.rested;
  const v=[c?.feel,c?.energy].filter(Number.isFinite);
  return v.length ? Math.round(10*v.reduce((a,b)=>a+b,0)/v.length)/10 : null;
}
export function practiceHistory(checks,day) {
  const groups=new Map();
  for(const c of checks.filter(c=>c.day<=day && c.practiceNotes?.length).sort((a,b)=>b.day.localeCompare(a.day))){
    for(const {activity,text} of c.practiceNotes) if(text?.trim()){
      if(!groups.has(activity)) groups.set(activity,[]);
      groups.get(activity).push({day:c.day,text});
    }
  }
  return groups;
}

export function practiceFor(day,workouts,checks) {
  const start=addDays(day,-6), past=checks.filter(c=>c.day<day);
  const history=practiceHistory(past,day);
  const recent=new Set(past.filter(c=>c.day>=start).flatMap(c=>c.practiceAsked||[]));
  const aliases=new Map([['run','running'],['bike','cycling'],['cycle','cycling'],['walk','walking'],['swim','swimming'],['hike','hiking']]);
  const activities=new Set();
  for(const w of workouts) if(w.day>=start && w.day<=day){
    // Keep the reported sport even when the dashboard groups it with other workouts.
    const name=(w.activityName||w.type)?.trim().toLowerCase().replace(/^(outdoor|indoor) (?=run(?:ning)?$)/,'');
    if(!name || /^(other|unknown|exercise|workout|activity)$/.test(name)) continue;
    const activity=aliases.get(name)||name;
    if(!recent.has(activity)) activities.add(activity);
  }
  for(const note of checks.find(c=>c.day===day && c.practiceNotes)?.practiceNotes||[]) activities.add(note.activity);
  return [...activities].map(activity=>({activity,previous:history.get(activity)?.[0]}));
}

export function appFor(day,apps,checks){
  const past=checks.filter(c=>c.day<day && c.appChoice).sort((a,b)=>a.day.localeCompare(b.day));
  if(past.at(-1)?.day>=addDays(day,-6)) return null;
  const last=new Map(past.map(c=>[c.appChoice.name,c.day]));
  return apps.filter(a=>a.minutes>0 && a.name).sort((a,b)=>(last.get(a.name)||'').localeCompare(last.get(b.name)||'') || b.minutes-a.minutes)[0]||null;
}


// Preserve a started report. New forecasts only run in the morning.
// A prediction brings its matching question into tonight's normal section.
export function reportDue(part, day, checks, facts) {
  const current = checks.find(c => c.day === day && c.part === part);
  const morning = checks.find(c => c.day === day && c.part === 'am') || {};
  const history = checks.filter(c => c.part === part && c.day < day).map(c => ({
    day:c.day, asked:c.asked, skipped:(c.asked || []).filter(id => !filled(c[id]) && id !== 'scores')
  }));
  const core = QUESTIONS.filter(q => q.part === part && !NEW.includes(q));
  const refresh = current?.asked && !current.doneAt && !current.asked.includes(part==='am'?'rested':'scrollMood');
  const due = new Set((refresh ? null : current?.asked)?.filter(id=>QUESTIONS.some(q=>q.id===id && q.part===part) || id==='rating') || dueToday(core,history,day).map(q=>q.id));
  for (const q of core) if (q.every === 1) due.add(q.id);
  const available = q => !q.gate || q.gate === 'am' || facts[q.gate];
  const take = (pool,n) => dueList(pool,history,day,{}).filter(x=>available(x.q))
    .sort((a,b)=>b.late-a.late || a.times-b.times)
    .slice(0,n).forEach(({q})=>due.add(q.id));
  if (refresh || !current?.asked || !current.asked.some(id=>NEW.some(q=>q.id === id))) {
    if (part === 'am') {
      due.add('dayGuess');
      take(FORECASTS.filter(q=>q.id !== 'dayGuess'),2);
    }
    const pool = EXTRA.filter(q=>q.part === part);
    take(pool.filter(q=>!['workout','spent','company','study'].includes(q.gate)),part === 'am' ? 2 : 3);
    for (const gate of ['workout','spent','company','study']) take(pool.filter(q=>q.gate === gate),1);
  }
  if (part === 'pm') {
    for (const pair of PAIRS) if (Number.isFinite(morning[pair.am])) due.add(pair.pm);
    if (!facts.company && !['newPeople','outgoing'].some(id=>due.has(id))) due.add('newPeople');
  }
  if (refresh) for(const q of QUESTIONS) if(q.part===part && filled(current[q.id])) due.add(q.id);
  if (due.has('worthToday') && due.has('spendRegret')) due.delete(current?.spendRegret!=null?'worthToday':'spendRegret');
  if (facts.spent===false) for(const q of EXTRA) if(q.gate==='spent') due.delete(q.id);
  if (facts.study===false) for(const id of ['studyMethod','explain','challenge']) due.delete(id);
  if (facts.values===false) due.delete('livedValues');
  if (facts.workout===false) for(const q of EXTRA) if(q.gate==='workout') due.delete(q.id);
  if (part==='pm' && facts.company===false) { due.delete('with'); due.delete('friendSelf'); }
  return [...due];
}

const askedOn = (part, theme, due) => { const qs = QUESTIONS.filter(q => q.part === part && q.theme === theme); return !due || !qs.length || qs.some(q => due.includes(q.id)); };
/** Which screens to show. Ones with nothing to ask about are left out. `due`: ids asked today, all when not given. */
export const stepsFor = (part, s = {}) => (part === 'am'
  ? ['brief', s.follow && 'follow', 'rest', 'body', 'pace', 'today', 'ahead', 'relationships', 'drive', s.reading && 'reading', 'values', s.ideas && 'ideas', s.ideas > 2 && 'extraIdeas']
  : ['rating', 'lift', s.exam && 'exam', s.follow && 'follow', s.top3 && 'check', s.body && 'body', 'day', 'time', 'social', s.reading && 'reading', (s.end || s.open) && 'habits', s.echo && 'echo', 'better', s.practice && 'practice', 'growth', 'wind', s.ideas && 'ideas', 'journal'])
  .filter(id => id && (id === 'relationships' || id === 'values' || (id === 'body' && s.body) || askedOn(part, id, s.due)));

export const filled = v => typeof v === 'string' ? !!v.trim() : Array.isArray(v) ? v.some(filled) : v != null && (typeof v !== 'object' || filled(v.a));
const OWN = { rest: ['rested','energy','feel','dreamRecall','wakeEase'], rating: ['rating'], exam: ['exams'], journal: ['journal'] };
/** Whether any question on this screen has an answer in the checkin doc. */
export const stepAnswered = (part, step, doc) => (step === 'body' && !!(doc?.bodyAsked || doc?.symptoms?.length)) || (OWN[step] || QUESTIONS.filter(q => q.part === part && q.theme === step).map(q => q.id)).some(id => filled(doc?.[id]));
/** Index to open at; steps.length is the finished report. `saved` is the step last on screen. */
export function resumeStep(steps, doc, saved, part = doc?.part || 'am') {
  if (doc?.doneAt || saved === 'report') return steps.length;
  const at = steps.indexOf(saved); if (at >= 0) return at;
  return steps.reduce((last, id, i) => stepAnswered(part, id, doc) ? i : last, -1) + 1;
}
/** Keep the original plan indexes so older night answers still match. */
export const lookBack = (am, pm) => ({ items: (am?.top3 || []).map((t, i) => ({ i, text: t, done: !!pm?.top3Done?.[i] })).filter(x => filled(x.text)), reach: am?.reach || null, reached: pm?.reached || null });

export const usual = (values, min = 3) => { const v = values.filter(x => x != null); return v.length >= min ? avg(v) : null; };
const median = v => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
/** His usual spending day: the middle one, once there are a week of them. */
export const usualSpend = values => { const v = values.filter(x => x != null); return v.length >= 7 ? median(v) : null; };

const fmt = n => (Math.round(n * 10) / 10).toLocaleString('en-US'), cash = n => '$' + Math.round(n).toLocaleString('en-US');
/** Tiles for what fell short (most important first, at most 3) and what went well. Only automatic numbers, never something asked tonight. A missing number is never a miss. `facts.soFar` while the day is still going. */
export function nudges(facts, usualDay = {}, goals = {}) {
  const f = facts, so = !!f.soFar, misses = [], wins = [];
  const tile = (key, icon, n, label, next) => ({ key, icon, n, label, ...(next ? { next } : {}) }), miss = (...a) => misses.push(tile(...a)), win = (...a) => wins.push(tile(...a)), has = v => v != null;
  const sleep = 8, move = goals.exerciseMin || 30, goal = (v, g) => `${fmt(v)}/${fmt(g)}`, far = t => so ? `${t} so far` : t;
  if (has(f.hours)) Math.round(f.hours * 10) / 10 < sleep ? miss('sleep', 'moon-stars', `${goal(f.hours, sleep)} h`, 'sleep', 'Go to bed earlier') : win('sleep', 'moon-stars', `${fmt(f.hours)} h`, 'sleep');
  if (has(f.steps) && goals.stepGoal) f.steps < goals.stepGoal ? miss('steps', 'person-simple-walk', goal(f.steps, goals.stepGoal), far('steps'), '+15 min walk') : win('steps', 'person-simple-walk', fmt(f.steps), 'steps');
  if (has(f.spent) && has(usualDay.spent)) {
    if (f.spent >= usualDay.spent * 2 && f.spent - usualDay.spent >= 20) miss('spent', 'credit-card', cash(f.spent), `usual ${cash(usualDay.spent)}`, 'Wait on extras');
    else if (!so && f.spent <= usualDay.spent) win('spent', 'credit-card', cash(f.spent), 'under usual');
  }
  if (has(f.oz) && goals.waterGoal) f.oz < goals.waterGoal ? miss('water', 'drop', `${goal(f.oz, goals.waterGoal)} oz`, far('water'), 'Drink more water') : win('water', 'drop', `${goal(f.oz, goals.waterGoal)} oz`, 'water');
  if (f.streak >= 3) win('streak', 'fire', `${f.streak}-day`, 'streak');
  if (has(f.exercise)) f.exercise < move ? miss('exercise', 'person-simple-run', `${goal(f.exercise, move)} min`, far('exercise'), 'Plan a workout') : win('exercise', 'person-simple-run', `${fmt(f.exercise)} min`, 'exercise');
  if (has(f.calories) && goals.calorieGoal) {
    const r = f.calories / goals.calorieGoal, n = goal(f.calories, goals.calorieGoal);
    if (r > 1.3) miss('calories', 'bowl-food', n, far('calories'), 'Plan a lighter meal');
    else if (!so && r < .6) miss('calories', 'bowl-food', n, 'calories', 'Check your food log');
    else if (!so && r >= .9 && r <= 1.1) win('calories', 'bowl-food', n, 'calories');
  }
  if (has(f.protein) && goals.proteinGoal) f.protein < goals.proteinGoal * (so ? 1 : .8) ? miss('protein', 'bowl-food', `${goal(f.protein, goals.proteinGoal)} g`, far('protein'), 'Add eggs') : win('protein', 'bowl-food', `${fmt(f.protein)} g`, 'protein');
  if (f.sugar > 90) miss('sugar', 'bowl-food', `${fmt(f.sugar)} g`, far('sugar'), 'Swap soda for water');
  if (f.sodium > 3500) miss('sodium', 'bowl-food', `${fmt(f.sodium)} mg`, far('sodium'), 'Use less salt');
  return { misses: misses.slice(0, 3), wins: wins.slice(0, 3) };
}

const MARKS = [7, 14, 21, 30, 50, 75, 100, 150, 200, 365];
/** Things he cannot know from tonight's answers, as short tiles. Each has a stable id so it can rest for a week. */
export function surprises({ day, found = [], better = [], rank = null, ratings = new Map(), steps = 0, streaks = [] }) {
  const out = found.filter(f => !/^(rating|energy|stress)-week$/.test(f.id)).map(f => ({ id: f.id, icon: f.icon, text: f.text }));
  for (const b of better.slice(0, 2)) out.push({ id: 'better:' + b.text, icon: 'sparkle', text: `${b.text}: days rate ${fmt(b.withIt)}, not ${fmt(b.without)}.` });
  if (rank) out.push({ id: 'rank', icon: 'trophy', text: rank });
  for (const x of streaks) { const m = MARKS.find(m => m > x.streak); if (m && m - x.streak <= 3) out.push({ id: 'mark:' + x.name, icon: 'fire', n: String(m - x.streak), label: `to ${m}-day streak` }); }
  if (steps >= 1576) out.push({ id: 'climbs', icon: 'trophy', n: fmt(Math.floor(steps / 1576)), label: 'Empire State climbs' });
  for (const [id, label, d] of [['week-ago', 'your rating a week ago', addDays(day, -7)], ['month-ago', 'your rating a month ago', monthBack(day)]]) if (ratings.has(d)) out.push({ id, icon: 'star', n: `${ratings.get(d)}/100`, label });
  return out;
}
/** One a day, never one shown in the last 6 days. `shown` is [{day, id}]. null when everything is resting. */
export function pickSurprise(list, shown, day) {
  const rest = new Set(shown.filter(s => s.day <= day && daysBetween(s.day, day) < 7).map(s => s.id)), fresh = list.filter(x => !rest.has(x.id));
  return fresh.length ? fresh[spot(day, fresh.length)] : null;
}

/** What went with his better days: only with 5 rated days both with and without it, and a gap worth mentioning. */
export function betterDays(rows, min = 5) {
  const F = [['8+ h sleep', r => r.hours != null ? r.hours >= 8 : null], ['Step goal', r => r.steps != null ? r.steps >= r.stepGoal : null], ['30+ min exercise', r => r.exercise != null ? r.exercise >= 30 : null], ['Water goal', r => r.oz != null ? r.oz >= r.waterGoal : null], ['No phone in bed', r => r.phoneBed ? r.phoneBed === 'none' : null], ['Little scrolling', r => r.scroll != null ? r.scroll <= 4 : null], ['Time with someone', r => r.with ? r.with.length > 0 : null], ['1+ h study', r => r.studyHours != null ? r.studyHours >= 1 : null]];
  return F.map(([t, has]) => { const c = compare(rows.filter(r => r.rating != null && has(r) != null), has, r => r.rating, min); return c && { text: t, withIt: c.withIt, without: c.without }; }).filter(c => c && c.withIt - c.without >= 4).sort((a, b) => (b.withIt - b.without) - (a.withIt - a.without)).slice(0, 4);
}

// Dates and money chores are not things to rate, even when timed.
const REMINDER = /\b(pay ?day|paycheck|due|bills?|rent|payments?|autopay|birthday|bday)\b/i;
export const buys = t => t.amount > 0 && !['Transfer', 'Pay', 'Friends'].includes(t.category);
export const isReadingIdea = (title = '', icon) => !/\bbible\b/i.test(title) && (icon === 'book-open' || /^(?:read(?:ing)?(?: (?:a|my|the|your|some))? books?|read(?:ing)?|books?)$/i.test(title.trim()));
/** Everything from `day` worth a 0 to 10, most meaningful first. `value` is null until rated. */
export function rateable({ books = [], movies = [], events = [], workouts = [], txns = [], funlogs = [], funs = [], checkins = [] } = {}, day, now = new Date(), history = false) {
  const item = (kind, id, title, ask, value, thoughts) => ({ key: `${kind}:${id}`, kind, id, title, ask, value: value ?? null, thoughts: thoughts || '' }), out = [];
  for (const b of books) if (b.doneDay === day) out.push(item('book', b.id, b.title, 'How good?', b.rating, b.thoughts));
  for (const m of movies) if (m.seenDay === day) out.push(item('movie', m.id, m.title, 'How good?', m.stars != null ? m.stars * 2 : null, m.thoughts));
  const told = checkins.find(c => c.part === 'pm' && c.day === day)?.events || [], times = new Map(); for (const e of events) times.set(e.title, (times.get(e.title) || 0) + 1);
  // Notable: timed, already over, ends that day and is in the calendar only once, so not a class or a weekly thing. Exams have their own question.
  for (const e of events.filter(e => e.title && times.get(e.title) === 1 && !isExam(e.title) && !REMINDER.test(e.title) && !e.allDay && new Date(e.end) <= now && eventDays(e).at(-1) === day).slice(0, 2)) out.push(item('event', e.title, e.title, 'How was it?', told.find(x => x.title === e.title)?.rating));
  for (const w of workouts) if (w.day === day) out.push(item('workout', w.id, `${w.type || 'Workout'}${w.minutes ? `, ${Math.round(w.minutes)} min` : ''}`, 'How did it feel?', w.feel));
  const past = txns.filter(t => buys(t) && t.day < day && daysBetween(t.day, day) <= 30).map(t => t.amount);
  if (past.length >= 7) { const big = txns.filter(t => t.day === day && buys(t) && t.amount >= Math.max(50, 3 * median(past))).sort((a, b) => b.amount - a.amount)[0]; if (big) out.push(item('txn', big.id, `${cash(big.amount)} ${big.note || big.category || 'purchase'}`, 'Was it worth it?', big.worth)); }
  for (const l of funlogs) if (l.day === day) {
    const idea = funs.find(x => x.id === l.fun);
    if (!history && (!idea || isReadingIdea(idea.title, idea.icon))) continue;
    out.push(item('fun', l.id, idea?.title || 'Something fun', 'How fun?', l.rating));
  }
  return out;
}
/** Tonight's questions about what happened: the unrated ones, at most 5. */
export const followups = (data, day, now) => rateable(data, day, now).filter(x => x.value == null).slice(0, 5);

/** Everyone on one screen, the special person first. */
export const peopleFor = people => [...people].sort((a, b) => !!b.special - !!a.special || String(a.name).localeCompare(String(b.name)));
/** person id -> their newest score up to `day`, to prefill the check-up. */
export const lastScores = (relations, day) => new Map(relations.filter(r => r.day <= day && r.score != null).sort((a, b) => a.day < b.day ? -1 : 1).map(r => [r.person, r]));

/** Exams from today or yesterday that he has not been asked about. A skipped one comes back once. */
export function examsFor(day, canvas, calendar, checkins = []) {
  const told = new Set(checkins.filter(c => c.part === 'pm' && c.day < day && daysBetween(c.day, day) <= 7).flatMap(c => c.exams || []).filter(e => e.feel != null || filled(e.note)).map(e => e.title));
  return schoolItems(canvas, calendar, addDays(day, -1)).filter(x => x.exam && x.day <= day && !told.has(x.name)).map(x => ({ title: x.name, day: x.day }));
}
/** A warm line about an exam for the night recap. */
export const examReply = e => e.feel == null ? `${e.title} done. Good job.` : e.feel >= 6.5 ? `Great work on ${e.title}.` : e.feel >= 4.5 ? `${e.title} done. Real effort.` : `Hard one. Be kind to yourself.`;
/** Whether classes are running: the calendar's semester, else canvas work due within two weeks. */
export function schoolOn(day, calendar, canvas, dates) {
  const s = semester(calendar, day, dates); if (s && s.start <= day && day <= s.end) return true;
  return (canvas || []).some(c => { const d = new Date(c.due); return !!c.due && !Number.isNaN(+d) && Math.abs(daysBetween(day, keyOf(d))) <= 14; });
}
/** Once a week (Fridays) while school is on. */
export const gradesDue = (day, calendar, canvas, dates) => weekday(day) === 5 && schoolOn(day, calendar, canvas, dates);
/** The cookie lineup, on Mondays only. */
export const crumblFor = (day, data) => weekday(day) === 1 && data?.cookies?.length ? data : null;
/** What he wrote a week, a month and a year before `day`. */
export function memories(checkins, moments, day) {
  const all = feedDays(checkins, moments, day);
  return [['A week ago', addDays(day, -7)], ['A month ago', monthBack(day)], ['A year ago', yearBack(day)]].map(([label, d]) => { const x = all.find(y => y.day === d); return { label, day: d, texts: x ? textsOf(x) : [] }; }).filter(m => m.texts.length);
}

/** Days before the start day are practice: they count only until the start day arrives. */
export const counts = (day, start, today) => !start || today < start || day >= start;
/** Map of day -> rating, oldest first, for the days that count. */
export const ratingsOf = (checkins, start, today) => new Map(checkins.filter(c => c.part === 'pm' && c.rating != null && c.day <= today && counts(c.day, start, today)).map(c => [c.day, c.rating]).sort((a, b) => a[0] < b[0] ? -1 : 1));

const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
/** Place of this day among the rated days of its month, or null until there are three. */
export function rankIn(ratings, day) {
  const mine = ratings.get(day), all = [...ratings].filter(([d]) => d.startsWith(day.slice(0, 7))).map(x => x[1]);
  if (mine == null || all.length < 3) return null;
  return { rank: all.filter(r => r > mine).length + 1, of: all.length, tied: all.filter(r => r === mine).length > 1, last: !all.some(r => r < mine) };
}
export function rankText(r, when = 'this month') {
  if (!r) return null; if (r.last && r.rank === 1) return `Level with every day ${when}`;
  if (r.last) return `Toughest day ${when}`;
  if (r.rank > 3 && r.rank > r.of / 2) return `Ranked ${r.rank}/${r.of} ${when}`;
  return `${r.tied ? 'Tied for ' : ''}${r.rank === 1 ? 'best' : nth(r.rank) + ' best'} day ${when}`.replace(/^./, c => c.toUpperCase());
}
/** Longest run of rated days in a row at or above `min`. A day without a rating ends the run. */
export function goodRun(ratings, min = 60) {
  let best = { n: 0 }, n = 0, prev = null, from = null;
  for (const [d, r] of ratings) { if (r >= min) { if (n && addDays(prev, 1) === d) n++; else { n = 1; from = d; } if (n > best.n) best = { n, from, to: d }; } else n = 0; prev = d; }
  return best;
}
/** Average of the last n values at each point, skipping blanks. */
export const rolling = (values, n = 7) => values.map((_, i) => { const v = values.slice(Math.max(0, i - n + 1), i + 1).filter(x => x != null); return v.length ? avg(v) : null; });
/** Sunday first: average or null. */
export const weekdayAverages = ratings => { const w = Array.from({ length: 7 }, () => []); for (const [d, r] of ratings) w[weekday(d)].push(r); return w.map(v => v.length ? { avg: avg(v), n: v.length } : null); };
/** Needs a week of ratings and two of that weekday, so one lucky day is not a pattern. */
export function bestWeekday(ratings) {
  if (ratings.size < 7) return null;
  return weekdayAverages(ratings).map((w, i) => w && { ...w, i }).filter(w => w?.n > 1).sort((a, b) => b.avg - a.avg)[0] || null;
}
/** Ten counts: 1 to 10, 11 to 20, up to 91 to 100. */
export const histogram = values => values.reduce((a, r) => { a[Math.max(0, Math.min(9, Math.ceil(r / 10) - 1))]++; return a; }, Array(10).fill(0));

/** Twelve months of day keys; `lead` is how many blank squares come before the 1st (Sunday first). */
export const yearGrid = year => Array.from({ length: 12 }, (_, m) => {
  const first = `${year}-${String(m + 1).padStart(2, '0')}-01`, end = keyOf(new Date(year, m + 1, 0, 12));
  return { m, lead: weekday(first), days: lastDays(end, Number(end.slice(8))) };
});

export const textsOf = x => [...new Set([x.am?.journal, x.pm?.journal, x.am?.plan, x.am?.excited, x.am?.distraction, x.am?.note, x.pm?.better, x.pm?.look, x.pm?.note, x.pm?.newPeopleNote, x.am?.dream, x.am?.great, ...(x.am?.top3 || []), x.pm?.best, x.pm?.hard, x.pm?.learned, x.pm?.thanks, x.pm?.deep?.a, ...(x.pm?.exams || []).map(e => e.note), ...x.moments.map(m => m.text)].filter(filled))];
/** Days with something to read, newest first. filter: all, good or bad. */
export function feedDays(checkins, moments, today, { q = '', filter = 'all' } = {}) {
  const by = new Map(), at = d => by.get(d) || by.set(d, { day: d, am: null, pm: null, moments: [] }).get(d), words = q.trim().toLowerCase();
  for (const c of checkins) if (c.day <= today && c.part) at(c.day)[c.part] = c;
  for (const m of [...moments].sort((a, b) => a.at < b.at ? -1 : 1)) if (m.day <= today && (filter === 'all' || !!m.good === (filter === 'good'))) at(m.day).moments.push(m);
  const matches = text => text.toLowerCase().includes(words);
  return [...by.values()].filter(x => {
    if (filter !== 'all' && !x.moments.length) return false;
    if (!words) return true;
    const texts = filter === 'all' ? textsOf(x) : x.moments.map(m => m.text);
    return texts.some(matches) || x.moments.some(m => m.updates?.some(u => matches(u.text)));
  }).sort((a, b) => a.day < b.day ? 1 : -1);
}
export const yearBack = day => `${day.slice(0, 4) - 1}${day.endsWith('02-29') ? '-02-28' : day.slice(4)}`;
/** Something he wrote before, to ask how he feels about it now: after 3 days, then 7 days after that, then 30. Skipped once, it is let go. */
export function echoFor(moments, checkins, day) {
  const dropped = new Set(checkins.filter(c => c.echo && c.day < day).map(c => `${c.echo}/${c.day}`)), due = [];
  for (const m of moments) {
    const ups = m.updates || [], last = ups.at(-1)?.day || m.day; if (!filled(m.text) || m.text.trim().length < 8) continue;
    if (last === day && ups.length) return m;
    const gap = [3, 7, 30][ups.length], late = daysBetween(last, day) - gap; if (gap == null || late < 0 || late > 4) continue;
    if ([...dropped].some(x => { const [id, d] = [x.slice(0, x.lastIndexOf('/')), x.slice(x.lastIndexOf('/') + 1)]; return id === m.id && !ups.some(u => u.day === d); })) continue;
    due.push(m);
  }
  return due.sort((a, b) => (b.updates?.length || 0) - (a.updates?.length || 0) || !!a.good - !!b.good || (a.day < b.day ? -1 : 1))[0] || null;
}

// Keep an episode's ratings on their own reports. Editing an old day never pulls in future answers.
export function bodyHistory(checkins) {
  const groups = new Map();
  for (const { day, part, symptoms } of checkins) for (const { id, name, rating } of symptoms || []) {
    if (!groups.has(id)) groups.set(id, { id, name, points: [] });
    groups.get(id).points.push({ day, part, rating });
  }
  const order = (a, b) => a.day.localeCompare(b.day) || a.part.localeCompare(b.part);
  const all = [...groups.values()];
  for (const item of all) item.points.sort(order);
  return all.sort((a, b) => order(b.points.at(-1), a.points.at(-1)));
}

// A new issue can be mild. On later check-ins the first stop means it no longer bothers you.
export const bodyRating = (newIssue, rating) => !newIssue && rating === 0 ? null : rating;

export function bodyFor(checkins, day, part) {
  const earlier = checkins.filter(c => c.day < day || (c.day === day && c.part < part));
  const open = bodyHistory(earlier).filter(x => x.points.at(-1).rating != null);
  const ask = !checkins.some(c => c.day === day && c.part !== part && (c.bodyAsked || c.symptoms?.some(x => x.newIssue)));
  return { open, ask };
}

export function moralFor(values, day, part) {
  if (!values.length) return;
  const sorted = [...values].sort((a, b) => a.id.localeCompare(b.id));
  return sorted[(spot(day, sorted.length) * 2 + (part === 'pm' ? 1 : 0)) % sorted.length].title;
}

// Keep stored answer keys stable. Charts and recaps share these short labels.
const ratingNames = {
  phonePurpose:'Picking up your phone for a reason', phoneStop:'Ease of putting your phone down',
  phoneBored:'Opening apps out of boredom', phoneMeals:'Phone use during meals',
  friendEffort:'Effort making plans with friends', friendTrust:'Opening up to a friend',
  friendBalance:'Friends’ effort to stay in touch', friendSelf:'Being yourself around others',
  curiosity:'Interest in trying something new', adapt:'Handling unexpected changes',
  independent:'Influence of others’ opinions', initiative:'Taking the lead',
  ambition:'Excitement about your main goal', direction:'Knowing your next step toward a goal',
  future:'Progress toward next year’s goals', hardGoal:'Pushing beyond your usual effort',
  buyAgain:'Repeating your biggest purchase', recall:'Study recall without notes',
  classReady:'Readiness for your next class', studyMethod:'How well studying worked',
  explain:'Explaining what you studied', fuel:'Energy left after exercise',
  workoutGoal:'Progress toward your workout goal', speakUp:'Ease of speaking your mind',
  risk:'Willingness to risk failure', choice:'Satisfaction with your biggest decision',
  avoidChoice:'Delaying a decision', tradeoff:'Considering tomorrow’s consequences',
  growth:'Skill improvement over a month', practiceTime:'Time spent practicing a skill',
  resilience:'Recovering after a mistake', actualLoad:'How busy the day was',
  noise:'Expected distraction from noise', taskFriction:'Difficulty starting your first task',
  creative:'Desire to make something', wakeEase:'Ease of getting out of bed',
  distractions:'Expected distraction from your phone', heard:'How well others listened',
  financialEase:'Comfort with your finances', priorities:'Clarity of today’s priorities',
  realistic:'Chance of finishing today’s list', quietTime:'Expected time without interruptions',
  control:'Freedom to choose your schedule', confidenceToday:'Confidence in following your values',
  meaning:'Satisfaction with how you spent time', unplug:'Switching off from work or school',
  readyTomorrow:'Feeling prepared for tomorrow', load:'How busy you expect today to be',
  connection:'Feeling connected to others', progress:'Progress on personal projects',
  feel:'Last night’s sleep quality', energy:'Energy level', body:'How your body felt',
  nerves:'Worry about the day ahead', phoneBed:'Phone use in bed last night',
  scroll:'Mindless scrolling', studyHours:'Time spent studying', caffeineMg:'Caffeine intake',
  connectGuess:'Expected connection with others', projectGuess:'Expected personal project progress',
  speakGuess:'Expected ease of speaking up', restGuess:'Expected time to relax',
};
export const ratingName = (id,fallback) => ratingNames[id] ?? fallback;
const prompts = new Map([...RETIRED,...QUESTIONS].map(q=>[q.id,q.label]));
export function ratingQuestion(id) {
  if (id==='confidenceToday') return 'How confident are you about sticking to your values today?';
  if (id==='energy') return 'How was your energy?';
  if (id==='body') return 'How did your body feel this morning?';
  if (id==='rating') return 'How was today?';
  if (id==='studyHours') return 'How long did you study today?';
  return prompts.get(id);
}
