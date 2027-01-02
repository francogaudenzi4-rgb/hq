// One definition drives the question, report history, topic charts and Stats.
const levels = ['Not at all', 'A little', 'Somewhat', 'Quite a bit', 'A lot'];
const ease = ['Very hard', 'Hard', 'Okay', 'Easy', 'Very easy'];
const quality = ['Poor', 'Fair', 'Okay', 'Good', 'Great'];
const many = ['None', 'A little', 'Some', 'A lot', 'Nonstop'];
const dayWords = ['Awful', 'Rough', 'Okay', 'Good', 'Great'];
const pairs = [
  ['day', 'Day rating', 'dayGuess', 'rating', 'How good do you think today will be?', dayWords, 'me'],
  ['pace', 'Busyness', 'load', 'actualLoad', null, null, 'todo'],
  ['stress', 'Stress', 'stressGuess', 'stress', 'How stressful do you expect today to be?', ['Calm','A little','Some','Stressed','Overloaded'], 'health'],
  ['use', 'Time well spent', 'useGuess', 'meaning', 'How happy do you expect to be with how you spend today?', quality, 'todo'],
  ['friends', 'Connection', 'connectGuess', 'connection', 'How connected do you expect to feel to other people today?', levels, 'people'],
  ['projects', 'Project progress', 'projectGuess', 'progress', 'How much progress do you expect on personal projects today?', levels, 'me'],
  ['scroll', 'Mindless scrolling', 'scrollGuess', 'scroll', 'How much do you think you’ll scroll just to kill time?', many, 'screen'],
  ['fun', 'Free time enjoyment', 'funGuess', 'play', 'How much fun do you think you’ll have in your free time?', levels, 'fun'],
  ['confidence', 'Self-confidence', 'confidenceGuess', 'selfTrust', 'How confident do you expect to feel today?', levels, 'me'],
  ['learning', 'Learning', 'learnGuess', 'learning', 'How much do you expect to learn today?', levels, 'school'],
  ['rest', 'Time to unwind', 'restGuess', 'downtime', 'How much time do you think you’ll get to relax?', many, 'health'],
  ['people', 'Speaking up', 'speakGuess', 'speakUp', 'How easy do you think it’ll be to say what you think today?', ease, 'people'],
];
const allPairs = pairs.map(([id,label,am,pm,ask,words,page]) => ({id,label,am,pm,ask,words,page,max:id === 'day' ? 100 : 10}));
const topics = [
  ['screen','phonePurpose','Purposeful use','How often did you pick up your phone with a specific task in mind?',4],
  ['screen','phoneStop','Stopping on time','How easy was it to put your phone down when you meant to?',4,null,ease],
  ['screen','phoneBored','Boredom','How often did boredom lead you to open an app?',5],
  ['screen','phoneMeals','Phone at meals','How much of your mealtime did you spend on your phone?',6],
  // Page, key, chart label, question, days, condition, scale
  ['people','friendEffort','Making plans','How much effort did you put into making plans with friends?',5],
  ['people','friendTrust','Opening up','How easy was it to tell a friend what was really going on?',4,'company',ease],
  ['people','friendBalance','Two-way effort','How much effort did your friends put into staying in touch today?',5],
  ['people','friendSelf','Being yourself','How much could you be yourself around the people you saw?',4,'company'],
  ['me','curiosity','Curiosity','How interested are you in trying something new today?',5,'am'],
  ['me','adapt','Change of plans','How well did you handle things that didn’t go as planned?',6,null,quality],
  ['me','independent','Own opinions','How much did other people’s opinions change what you did?',6],
  ['me','initiative','Taking the lead','How often did you take the lead instead of waiting for someone else?',5],
  ['me','ambition','Goal excitement','How excited are you to work on your biggest goal today?',4,'am'],
  ['me','direction','Next move','How sure are you of the next step toward your biggest goal?',5,'am'],
  ['me','future','Future plans','How much did you do today for the life you want in a year?',5],
  ['me','hardGoal','Taking on a challenge','How hard did you push yourself beyond what you usually do?',5],
  ['money','worthToday','Value for money','How satisfied are you with this purchase?',2,'spent',quality],
  ['money','impulseBuy','Impulse spending','How much of today’s spending was on things you hadn’t planned to buy?',3,'spent',['None','A little','Half','Most','All']],
  ['money','buyAgain','Would buy again','How likely would you be to make today’s biggest purchase again?',4,'spent',['No way','Unlikely','Maybe','Likely','Definitely']],
  ['money','spendRegret','Purchase regret','How much do you regret this purchase?',5,'spent'],
  ['school','recall','Remembering class','How much of your last study session could you explain without notes?',4,'term'],
  ['school','classReady','Class preparation','How prepared do you feel for your next class?',4,'term'],
  ['school','studyMethod','Study method','How well did the way you studied work today?',3,'study',quality],
  ['school','explain','Understanding','How well could you teach someone what you studied today?',3,'study',quality],
  ['health','form','Exercise technique','How good was your form during today’s workout?',3,'workout',quality],
  ['health','effort','Workout effort','How hard did you push yourself during your workout?',2,'workout'],
  ['health','fuel','Workout energy','How much energy did you have left at the end of your workout?',3,'workout'],
  ['health','workoutGoal','Workout goal','How close did you get to what you wanted from your workout?',3,'workout',['Nowhere close','A little','Halfway','Close','Nailed it']],
  ['me','selfTrust','Self-confidence','How confident did you feel today?',3],
  ['people','speakUp','Speaking up','How easy was it to say what you thought today?',4,null,ease],
  ['me','risk','Trying despite nerves','How willing are you to try something you might fail at today?',5,'am'],
  ['me','selfDoubt','Second-guessing','How much did you second-guess yourself today?',5],
  ['me','choice','Backing your choices','How happy are you with the biggest choice you made today?',4,null,quality],
  ['me','avoidChoice','Putting things off','How much did you put off a decision you needed to make?',5],
  ['me','tradeoff','Thinking ahead','How much did you think about tomorrow before making choices today?',6],
  ['me','instinct','Trusting your gut','How much did you trust your first instinct today?',6],
  ['me','growth','Growth over a month','Compared with a month ago, how much better are you at a skill you care about?',7,'am'],
  ['me','feedback','Using feedback','How much did you use advice someone gave you recently?',6],
  ['me','practiceTime','Skill practice','How much time did you spend getting better at a skill today?',5],
  ['me','resilience','Bouncing back','How easy was it to get back on track after a mistake?',6,null,ease],
];
const allTopics = topics.map(([page,id,short,label,every,gate,words=levels]) => {
  const part = ['am','term'].includes(gate) ? 'am' : 'pm';
  const theme = gate === 'study' ? 'day' : gate === 'company' ? 'social' : part === 'am' ? 'focusPlan' : 'growth';
  return {page,id,short,label,every,gate,words,part,theme,type:'scale'};
});
const allForecasts = allPairs.filter(p=>p.ask).map(p=>({
  page:p.page,id:p.am,short:p.label + ' · expected',label:p.ask,words:p.words,part:'am',theme:'drive',
  type:'scale',max:p.max,every:p.max === 100 ? 1 : 4
}));
export const actualLoad = {page:'todo',id:'actualLoad',short:'Busyness · actual',label:'How busy did today end up being?',part:'pm',theme:'time',type:'scale',every:1,words:['Wide open','Light','Steady','Busy','Packed']};
export const PAIRS = allPairs.filter(p=>['day','pace','stress'].includes(p.id));
export const EXTRA = allTopics.filter(q=>["phoneBored","friendSelf","worthToday","impulseBuy","spendRegret","studyMethod","explain","form","effort","fuel","selfTrust"].includes(q.id));
export const FORECASTS = allForecasts.filter(q=>PAIRS.some(p=>p.am===q.id));
export const pastPairs = allPairs.filter(p=>!PAIRS.includes(p));
export const pastTopics = [...allTopics,...allForecasts].filter(q=>!EXTRA.includes(q) && !FORECASTS.includes(q));
export const NEW = [...EXTRA,...FORECASTS,actualLoad];

export function pairedDays(checks, pair) {
  const days = new Map();
  for (const c of checks) {
    const v = c[pair[c.part]];
    if (!c.day || !Number.isFinite(v) || v < (pair.max === 100 ? 1 : 0) || v > pair.max) continue;
    if (!days.has(c.day)) days.set(c.day,{day:c.day});
    days.get(c.day)[c.part] = v;
  }
  return [...days.values()].filter(x=>x.am != null && x.pm != null).sort((a,b)=>a.day.localeCompare(b.day))
    .map(x=>({...x,delta:Math.round((x.pm-x.am)*10)/10}));
}
export function pairStats(rows) {
  if (!rows.length) return null;
  const mean = f => rows.reduce((s,r)=>s+f(r),0)/rows.length;
  return { am:mean(x=>x.am), pm:mean(x=>x.pm), error:mean(x=>Math.abs(x.delta)), n:rows.length };
}
