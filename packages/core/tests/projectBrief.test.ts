import {describe,it,expect} from 'vitest';
import {projectBriefIntent,namedDeadlineBriefIntent,namedDeadlineReply,datedProjectBriefIntent,projectBrief,projectHorizonIntent,projectHorizon,type ProjectCard} from '../src';
const today='2026-12-24';
const base:ProjectCard={id:'a',title:'FYP',kind:'project',dueDate:'2027-01-02',nextStep:'Test the demo',progress:[{id:'p',date:'2026-12-22',note:'Saved baseline'}]};
const exam:ProjectCard={id:'b',title:'FYP',kind:'exam',dueDate:'2026-12-23',nextStep:'Revise chapters',progress:[],chapters:[{id:'c',subject:'SE',title:'Testing',estimatedMinutes:20,difficulty:'easy',status:'reviewed'}],studyPlan:{targetMinutes:60,sessions:[{id:'s',day:'2026-12-23',topic:'Testing',minutes:20,complete:true},{id:'up',day:'2026-12-25',topic:'Next',minutes:25,complete:false,plannedTime:'09:00'}]}};
describe('read-only exact project and exam overview',()=>{
 it('handles explicit natural requests without misclassifying edits or tasks',()=>{
  expect(projectBriefIntent('What exams do I have?')).toEqual({kind:'exam',completed:false});
  expect(projectBriefIntent('Show my completed projects')).toEqual({kind:'project',completed:true});
  expect(projectBriefIntent('What’s my next step for project: FYP?')).toEqual({kind:'project',title:'FYP'});
  expect(projectBriefIntent('When is my exam FYP?')).toEqual({kind:'exam',title:'FYP'});
  expect(projectBriefIntent('Show my deadlines')).toEqual({kind:'all',completed:false});
  for(const text of ['Add: show projects','Move my project FYP','when is my next exam','what was my study progress','delete project FYP'])expect(projectBriefIntent(text)).toBeNull();
 });
 it('keeps the entry date visible when a latest note was authored later',()=>{
  const c={...base,progress:[{id:'p',date:'2026-12-23',recordedOn:today,note:'Personal account'}]};
  expect(projectBrief([c],{kind:'project'},today,'Asia/Karachi')).toMatchObject([{recentProgress:{date:'23 Dec 2026',recordedOn:'24 Dec 2026',note:'Personal account'}}]);
 });
 it('uses exact names, separates kind, retains duplicates and never assumes progress from history',()=>{
  const cards=[base,exam,{...base,id:'c',dueDate:'',completed:true}];
  expect(projectBrief(cards,{kind:'all',title:' fyp '},today,'Asia/Karachi').map(c=>c.id)).toEqual(['b','a','c']);
  expect(projectBrief(cards,{kind:'project',title:'fy'},today,'Asia/Karachi')).toEqual([]);
  expect(projectBrief(cards,{kind:'project'},today,'Asia/Karachi')).toMatchObject([{id:'a',complete:false,nextStep:'Test the demo',recentProgress:{date:'22 Dec 2026',note:'Saved baseline'},progressCount:1}]);
  expect(projectBrief(cards,{kind:'project',completed:true},today,'Asia/Karachi')).toMatchObject([{id:'c',complete:true,nextStep:null,dueLabel:'No deadline saved'}]);
  expect(projectBrief(cards,{kind:'exam'},today,'Asia/Karachi')[0].study).toContain('1 of 1 chapters marked reviewed · 20 min recorded complete · Next saved session: 25 Dec 2026 at 09:00 · 25 min');
  expect(projectBrief(cards,{kind:'exam'},today,'Asia/Karachi')[0].dueLabel).toContain('Date passed');
  expect(projectBrief(cards,{kind:'all'},'bad','Asia/Karachi')).toEqual([]);
  const ambiguous={...exam,studyPlan:{targetMinutes:30,sessions:[{id:'a',day:'2027-11-07',topic:'Uncertain',minutes:30,complete:false,plannedTime:'01:30'}]}};
  expect(projectBrief([ambiguous],{kind:'exam'},'2027-11-06','America/New_York')[0].study).toContain('Clock needs review');

 });
});

describe('exact future saved card dates',()=>{
 const date='2027-01-29';
 it('recognizes date-specific read only and refuses bad dates',()=>{
  const review=(scope:'study'|'deadlines'|'both',kind:'all'|'exam'|'project'='all')=>({kind:'review',request:{kind,date:{day:date,scope}}});
  expect(datedProjectBriefIntent('Show my study on January 29, 2027',today)).toEqual(review('study'));
  expect(datedProjectBriefIntent('What deadlines do I have on 29th Jan 2027?',today)).toEqual(review('deadlines'));
  expect(datedProjectBriefIntent('Show my study and deadlines on 2027-01-29',today)).toEqual(review('both'));
  expect(datedProjectBriefIntent('Show my exam deadlines for January 29 2027',today)).toEqual(review('deadlines','exam'));
  expect(datedProjectBriefIntent('Show my project deadlines on Jan 29 2027',today)).toEqual(review('deadlines','project'));
  expect(datedProjectBriefIntent('Show my study on January 29',today)).toEqual({kind:'clarify'});
  expect(datedProjectBriefIntent('What deadlines do I have on February 30, 2027?',today)).toEqual({kind:'clarify'});
  expect(datedProjectBriefIntent('Show my study on January 29, 2028',today)).toEqual({kind:'outside',day:'2028-01-29'});
  expect(datedProjectBriefIntent('Show my study on December 23, 2026',today)).toEqual({kind:'history',day:'2026-12-23'});
  expect(datedProjectBriefIntent('Show my study yesterday',today)).toEqual({kind:'history',day:'2026-12-23'});
  expect(datedProjectBriefIntent('Show my study on 2026-11-01',today)).toEqual({kind:'outside',day:'2026-11-01',studyHistory:true});
  expect(datedProjectBriefIntent('Show my deadlines on December 23, 2026',today)).toEqual({kind:'outside',day:'2026-12-23'});
  for(const text of ['Plan my study January 29 2027','Show my exams','Show my deadlines','Add task: Study tomorrow'])expect(datedProjectBriefIntent(text,today)).toBeNull();
 });
 it('shows only saved exact date, excludes completed cards, preserves real clock and status',()=>{
  const examLater={...exam,dueDate:date,studyPlan:{targetMinutes:60,sessions:[
   {id:'other',day:'2027-01-28',topic:'Other day',minutes:10,complete:false},
   {id:'a',day:date,topic:'Testing',minutes:35,complete:false,plannedTime:'09:00',onAgenda:true},
   {id:'b',day:date,topic:'Already checked',minutes:15,complete:true},
  ]}};
  const projectLater={...base,dueDate:date};
  const done={...base,id:'done',dueDate:date,completed:true};
  const cards=[examLater,projectLater,done],before=JSON.stringify(cards);
  const rows=projectBrief(cards,{kind:'all',date:{day:date,scope:'both'}},today,'Asia/Karachi');
  expect(rows.map(r=>r.id).sort()).toEqual(['a','b']);
  expect(rows.find(r=>r.id==='b')?.dateItems).toEqual({deadline:true,study:[{id:'a',topic:'Testing',minutes:35,clock:'09:00',clockNeedsReview:false,complete:false,linkedToAgenda:true},{id:'b',topic:'Already checked',minutes:15,clock:null,clockNeedsReview:false,complete:true,linkedToAgenda:false}]});
  expect(projectBrief(cards,{kind:'all',date:{day:date,scope:'study'}},today,'Asia/Karachi').map(r=>r.id)).toEqual(['b']);
  expect(projectBrief(cards,{kind:'project',date:{day:date,scope:'deadlines'}},today,'Asia/Karachi').map(r=>r.id)).toEqual(['a']);
  expect(projectBrief(cards,{kind:'all',date:{day:'2027-02-05',scope:'both'}},today,'Asia/Karachi')).toEqual([]);
  expect(JSON.stringify(cards)).toBe(before);
 });
 it('keeps invalid or repeated wall clocks unverified in exact saved-date recap',()=>{
  const ambiguous={...exam,dueDate:'2027-11-07',studyPlan:{targetMinutes:30,sessions:[{id:'fold',day:'2027-11-07',topic:'Uncertain clock',minutes:30,complete:false,plannedTime:'01:30'}]}};
  expect(projectBrief([ambiguous],{kind:'all',date:{day:'2027-11-07',scope:'both'}},'2027-11-06','America/New_York')[0].dateItems?.study).toEqual([{id:'fold',topic:'Uncertain clock',minutes:30,clock:null,clockNeedsReview:true,complete:false,linkedToAgenda:false}]);
 });
});


describe('bounded saved card horizon',()=>{
 const date='2026-12-24';
 it('reads explicit calendar periods with exact inclusive profile dates, rejecting commands and ambiguity',()=>{
  expect(projectHorizonIntent('Show my study and deadlines over the next 30 days',date)).toEqual({kind:'all',range:{start:date,end:'2027-01-22',period:'next30',scope:'both'}});
  expect(projectHorizonIntent('What exam deadlines do I have next month?',date)).toEqual({kind:'exam',range:{start:'2027-01-01',end:'2027-01-31',period:'nextMonth',scope:'deadlines'}});
  expect(projectHorizonIntent('Show my study this month',date)).toEqual({kind:'all',range:{start:date,end:'2026-12-31',period:'thisMonth',scope:'study'}});
  expect(projectHorizonIntent('Show my project deadlines next month','2028-01-31')?.range.end).toBe('2028-02-29');
  for(const s of ['Plan my study next month','Add my deadlines next month','Show my study sometime later','Show my study in 30 days','What should I study next month'])expect(projectHorizonIntent(s,date)).toBeNull();
 });
 it('orders dates, keeps exact ids and counts only matching saved active-card entries, no free-time inference',()=>{
  const request=projectHorizonIntent('Show my study and deadlines in the next 30 days',date)!;
  const cards:ProjectCard[]=[{...exam,dueDate:'2027-01-22',studyPlan:{targetMinutes:60,sessions:[
   {id:'before',day:'2026-12-23',topic:'Before',minutes:20,complete:false},
   {id:'done',day:date,topic:'Checked',minutes:10,complete:true},
   {id:'timed',day:'2027-01-22',topic:'Last day',minutes:30,complete:false,plannedTime:'09:00'},
   {id:'after',day:'2027-01-23',topic:'After',minutes:50,complete:false}
  ]}},{...base,id:'same-title',dueDate:'2027-01-22'},{...base,id:'undated',dueDate:''},{...base,id:'done-card',dueDate:date,completed:true},{...base,id:'after-card',dueDate:'2027-01-23'}];
  const bytes=JSON.stringify(cards),result=projectHorizon(cards,request,date,'Asia/Karachi')!;
  expect(result).toMatchObject({deadlines:2,studySessions:2,checkedSessions:1,uncheckedMinutes:30,undatedCards:1});
  expect(result.days.map(x=>x.day)).toEqual([date,'2027-01-22']);
  expect(result.days[1].entries.map(e=>[e.cardId,e.type])).toEqual([['b','deadline'],['same-title','deadline'],['b','study']]);
  const examOnly=projectHorizon(cards,projectHorizonIntent('Show my exam deadlines next 30 days',date)!,date,'Asia/Karachi')!;
  expect(examOnly.deadlines).toBe(1);expect(examOnly.studySessions).toBe(0);expect(examOnly.undatedCards).toBe(0);
  expect(projectHorizon(cards,{...request,range:{...request.range,end:'2027-02-01'}},date,'Asia/Karachi')).toBeNull();
  expect(projectHorizon(cards,request,date,'bogus')).toBeNull();expect(JSON.stringify(cards)).toBe(bytes);
 });
 it('projects independent chosen check-ins without counting them as deadlines or work',()=>{
  const only={...base,id:'follow',dueDate:'',checkInOn:date};
  const examWith={...exam,dueDate:date,checkInOn:date,studyPlan:{targetMinutes:30,sessions:[{id:'exact',day:date,topic:'Saved',minutes:30,complete:false,plannedTime:'09:00'}]}};
  const duplicate={...base,id:'duplicate',checkInOn:date};
  const cards:ProjectCard[]=[only,examWith,{...base,id:'future',checkInOn:'2027-01-23'},{...base,id:'past',checkInOn:'2026-12-23'},{...base,id:'bad',checkInOn:'2026-02-30'},{...base,id:'completed',completed:true,checkInOn:date},{...base,id:'archived',archived:{day:date,zone:'UTC'},checkInOn:date},duplicate,{...duplicate,title:'Collision'}];
  const before=JSON.stringify(cards),followRequest=projectHorizonIntent('Show my X check-ins over the next 30 days',date)!;
  expect(followRequest).toEqual({kind:'all',range:{start:date,end:'2027-01-22',period:'next30',scope:'check-ins'}});
  expect(projectHorizonIntent('What project follow-ups do I have next month?',date)?.kind).toBe('project');
  const onlyResult=projectHorizon(cards,followRequest,date,'UTC')!;
  expect(onlyResult).toMatchObject({checkIns:2,deadlines:0,studySessions:0,uncheckedMinutes:0,undatedCards:0});
  expect(onlyResult.days).toEqual([{day:date,entries:[{cardId:'b',cardTitle:'FYP',cardKind:'exam',day:date,type:'check-in',nextStep:'Revise chapters'},{cardId:'follow',cardTitle:'FYP',cardKind:'project',day:date,type:'check-in',nextStep:'Test the demo'}]}]);
  const all=projectHorizon([only,examWith],projectHorizonIntent('Show all card dates next 30 days',date)!,date,'UTC')!;
  expect(all).toMatchObject({checkIns:2,deadlines:1,studySessions:1,uncheckedMinutes:30,undatedCards:1});
  expect(all.days[0].entries.map(e=>e.type)).toEqual(['deadline','check-in','check-in','study']);
  const original=projectHorizon([only,examWith],projectHorizonIntent('Show my study and deadlines next 30 days',date)!,date,'UTC')!;
  expect(original.checkIns).toBeUndefined();expect(original.days[0].entries.map(e=>e.type)).toEqual(['deadline','study']);
  expect(projectHorizon([only,examWith],projectHorizonIntent('Show my project check-ins next 30 days',date)!,date,'UTC')?.checkIns).toBe(1);
  expect(JSON.stringify(cards)).toBe(before);
 });
 it('retains actual Agenda visibility for linked, explicit private and legacy absent flags in both dated projections',()=>{
  const day='2027-01-03';
  const card={...exam,dueDate:'2027-01-30',studyPlan:{targetMinutes:75,sessions:[
   {id:'a',day,topic:'Linked',minutes:25,complete:false,onAgenda:true},
   {id:'b',day,topic:'Private',minutes:25,complete:false,onAgenda:false},
   {id:'c',day,topic:'Old card-only',minutes:25,complete:false},
  ]}};
  const bytes=JSON.stringify(card);
  const dated=projectBrief([card],{kind:'all',date:{day,scope:'study'}},date,'UTC')[0].dateItems!.study;
  const horizon=projectHorizon([card],projectHorizonIntent('Show my study next 30 days',date)!,date,'UTC')!;
  expect(dated.map(s=>[s.id,s.linkedToAgenda])).toEqual([['a',true],['b',false],['c',false]]);
  expect(horizon.days[0].entries.flatMap(s=>s.type==='study'?[s.session]:[])).toEqual(dated);
  expect(horizon.uncheckedMinutes).toBe(75);
  expect(JSON.stringify(card)).toBe(bytes);
 });
 it('does not invent a clock for repeated DST wall time',()=>{
  const card={...exam,studyPlan:{targetMinutes:30,sessions:[{id:'fold',day:'2027-11-07',topic:'Uncertain',minutes:30,complete:false,plannedTime:'01:30'}]}};
  const request=projectHorizonIntent('Show my study this month','2027-11-06')!;
  const result=projectHorizon([card],request,'2027-11-06','America/New_York')!;
  expect(result.days[0].entries[0]).toMatchObject({type:'study',session:{id:'fold',clock:null,clockNeedsReview:true}});
 });
});

describe('explicit deadline review without inferring missed work',()=>{
 it('recognizes only bounded saved card queries',()=>{
  expect(projectBriefIntent('Which deadlines are overdue?')).toEqual({kind:'all',deadlineReview:'past'});
  expect(projectBriefIntent('Show my exams without deadlines')).toEqual({kind:'exam',deadlineReview:'undated'});
  expect(projectBriefIntent('List projects due today')).toEqual({kind:'project',deadlineReview:'today'});
  expect(projectBriefIntent('Show deadlines due soon')).toEqual({kind:'all',deadlineReview:'soon'});
  expect(projectBriefIntent('Show cards needing attention')).toEqual({kind:'all',deadlineReview:'attention'});
  for(const q of ['Mark my overdue exams done','Move overdue tasks','What should I do about overdue work?','Show overdue deadlines tomorrow'])expect(projectBriefIntent(q)).toBeNull();
 });
 it('uses exact active dates, includes intentionally undated separately, excludes archived/completed and ambiguous IDs',()=>{
  const cards=[exam,{...base,id:'today',dueDate:today},{...base,id:'soon',dueDate:'2026-12-31'},{...base,id:'later',dueDate:'2027-01-01'},{...base,id:'none',dueDate:''},{...base,id:'invalid',dueDate:'2026-02-30'},{...exam,id:'complete',completed:true},{...exam,id:'archived',archived:{day:today}},{...exam,id:'dup'},{...base,id:'dup',dueDate:''}] as ProjectCard[];
  const bytes=JSON.stringify(cards),ids=(query:string)=>projectBrief(cards,projectBriefIntent(query)!,today,'Asia/Karachi').map(c=>c.id);
  expect(ids('Show overdue deadlines')).toEqual(['b']);
  expect(ids('Show deadlines due today')).toEqual(['today']);
  expect(ids('Show deadlines due soon')).toEqual(['today','soon']);
  expect(ids('Show cards without dates')).toEqual(['invalid','none']);
  expect(new Set(ids('Show cards needing attention'))).toEqual(new Set(['b','today','none','invalid']));
  expect(projectBrief(cards,{kind:'all',deadlineReview:'past'},'bad','Asia/Karachi')).toEqual([]);
  expect(JSON.stringify(cards)).toBe(bytes);
 });
});

describe('explicit saved priorities in X chat',()=>{
 it('recognizes only explicit read requests and never accepts a write',()=>{
  expect(projectBriefIntent('Show my important cards')).toEqual({kind:'all',important:true});
  expect(projectBriefIntent('Which of my flagged exams are there?')).toEqual({kind:'exam',important:true});
  expect(projectBriefIntent('List important projects')).toEqual({kind:'project',important:true});
  expect(projectBriefIntent('Mark my important cards complete')).toBeNull();
  expect(projectBriefIntent('What should I do?')).toBeNull();
 });
 it('shows only authored active importance, also for undated goals, and excludes closed/duplicate ids',()=>{
  const cards=[{...base,important:true},{...exam,important:false},{...base,id:'undated',title:'Undated',dueDate:'',important:true},{...base,id:'closed',completed:true,important:true},{...base,id:'archived',archived:{day:today,zone:'UTC'},important:true},{...base,id:'duplicate',important:true},{...base,id:'duplicate',important:false}];
  const before=JSON.stringify(cards);
  expect(projectBrief(cards,{kind:'all',important:true},today,'UTC').map(r=>r.id)).toEqual(['a','undated']);
  expect(projectBrief(cards,{kind:'exam',important:true},today,'UTC')).toEqual([]);
  expect(JSON.stringify(cards)).toBe(before);
 });
});

describe('natural, exact named deadline dates and countdowns',()=>{
 it('recognizes explicit prefix and suffix name reads, without a generic event or task mutation',()=>{
  expect(namedDeadlineBriefIntent('How many days until my FYP exam?')).toEqual({kind:'review',request:{kind:'exam',title:'FYP',literalTitle:'FYP exam',deadlineOnly:true}});
  expect(namedDeadlineBriefIntent('When is my project FYP due?')).toEqual({kind:'review',request:{kind:'project',title:'FYP',deadlineOnly:true}});
  expect(namedDeadlineBriefIntent('What’s the deadline for my exam “Software quality”?')).toEqual({kind:'review',request:{kind:'exam',title:'Software quality',deadlineOnly:true}});
  expect(namedDeadlineBriefIntent('How many days are left before my FYP project?')).toEqual({kind:'review',request:{kind:'project',title:'FYP',literalTitle:'FYP project',deadlineOnly:true}});
  expect(namedDeadlineBriefIntent('When is my exam?')).toEqual({kind:'clarify'});
  expect(namedDeadlineBriefIntent('When is my exam deadline?')).toEqual({kind:'clarify'});
  expect(namedDeadlineBriefIntent('When is my FYP exam; and then test?')).toBeNull();
  expect(namedDeadlineBriefIntent('When is my exam FYP; change the date')).toEqual({kind:'clarify'});
  expect(namedDeadlineBriefIntent('When is my exam FYP or Kotlin?')).toEqual({kind:'clarify'});
  for(const text of ['When is Ramadan?', 'Move my FYP exam to tomorrow','Add project FYP','How many days until tomorrow?', 'When is my task Check results?','Show my project deadlines next month'])expect(namedDeadlineBriefIntent(text),text).toBeNull();
 });
 it('keeps true dates, unknown/invalid, today, completed, past, ambiguity and duplicate IDs distinct',()=>{
  const read=namedDeadlineBriefIntent('How many days until my FYP exam?');
  if(read?.kind!=='review')throw Error('missing request');
  const cards:ProjectCard[]=[
    base,exam,{...exam,id:'literal',title:'FYP exam',dueDate:'2027-01-29'},
    {...exam,id:'today',dueDate:today},{...exam,id:'missing',dueDate:''},{...exam,id:'invalid',dueDate:'2026-02-30'},
    {...exam,id:'done',dueDate:'2027-01-01',completed:true},{...exam,id:'archived',archived:{day:today,zone:'Asia/Karachi'}},
    {...exam,id:'same'}, {...exam,id:'same',dueDate:'2027-01-01'}, {...exam,id:'fuzzy',title:'FYP II'}
  ];
  const before=JSON.stringify(cards),rows=projectBrief(cards,read.request,today,'Asia/Karachi');
  expect(rows.map(c=>c.id).sort()).toEqual(['b','done','invalid','literal','missing','today']);
  const byId=Object.fromEntries(rows.map(row=>[row.id,row]));
  expect(byId.literal).toMatchObject({dueLabel:'29 Jan 2027',deadlineState:{kind:'upcoming',days:36},recentProgress:null,study:null,learning:null});
  expect(byId.b).toMatchObject({dueLabel:'23 Dec 2026',deadlineState:{kind:'past',days:-1},nextStep:'Revise chapters'});
  expect(byId.today.deadlineState).toEqual({kind:'today',days:0});
  expect(byId.missing).toMatchObject({dueLabel:'No deadline saved',deadlineState:{kind:'none'}});
  expect(byId.invalid).toMatchObject({dueLabel:'Date needs review',deadlineState:{kind:'review'}});
  expect(byId.done).toMatchObject({dueLabel:'1 Jan 2027',deadlineState:{kind:'completed'},nextStep:null});
  expect(projectBrief(cards,read.request,today,'invalid')).toEqual([]);
  const single=projectBrief([cards[2]],read.request,today,'Asia/Karachi');
  expect(single[0].nextStep).toBeNull();
  expect(namedDeadlineReply(single)).toBe('You have 36 calendar days until your saved date, 29 Jan 2027.');
  expect(namedDeadlineReply(rows)).toBe('I found more than one matching card. Pick the one you mean.');
  expect(namedDeadlineReply([byId.b])).toBe('Your saved date was 23 Dec 2026 (1 day ago). I won’t assume you missed it.');
  expect(namedDeadlineReply([byId.today])).toBe('Your saved date is today, 24 Dec 2026.');
  expect(namedDeadlineReply([byId.missing])).toBe('There isn’t a deadline saved on that card yet.');
  expect(namedDeadlineReply([byId.done])).toBe('You’ve marked that card complete. Its saved date is 1 Jan 2027.');
  expect(namedDeadlineReply([])).toBe('I couldn’t find a card with that exact saved name.');
  expect(projectBrief([{...exam,dueDate:'2027-03-15'}],read.request,'2027-03-13','America/New_York')[0].deadlineState).toEqual({kind:'upcoming',days:2});
  expect(JSON.stringify(cards)).toBe(before);
 });
});
