import {describe,it,expect} from 'vitest';
import {studyCreditRead,studyCreditRecap,studyCreditReply,namedStudyCreditRead,namedStudyCreditCandidates,namedStudyCreditDetail,namedStudyChapterBreakdown,type NamedStudyCreditRequest,type ProjectCard,type StudySession,type StudyCreditRead} from '../src';
const today='2026-12-23';
const session=(id:string,day:string,minutes:number,complete=false,completedOn?:string):StudySession=>({id,day,minutes,complete,completedOn,topic:id});
const card=(id:string,sessions:StudySession[],fields:Partial<ProjectCard>={}):ProjectCard=>({id,title:id,kind:'exam',dueDate:'2027-01-30',nextStep:'',progress:[],studyPlan:{targetMinutes:120,sessions},...fields});
const read=(text:string)=>studyCreditRead(text,today) as Extract<StudyCreditRead,{kind:'range'}>;
describe('exact saved study credit read',()=>{
 it('understands explicit calendar weeks and bounded profile date ranges',()=>{
  expect(read('How much did I study this week?')).toEqual({kind:'range',start:'2026-12-21',end:'2026-12-27'});
  expect(read('Show my study progress last week')).toEqual({kind:'range',start:'2026-12-14',end:'2026-12-20'});
  expect(read('How much have I studied today?')).toEqual({kind:'range',start:today,end:today});
  expect(read('How many minutes did I study yesterday?')).toEqual({kind:'range',start:'2026-12-22',end:'2026-12-22'});
  expect(read('Show my study time for the last fourteen days')).toEqual({kind:'range',start:'2026-12-10',end:today});
  expect(read('Study progress on 2026-11-24')).toEqual({kind:'range',start:'2026-11-24',end:'2026-11-24'});
  for(const query of ['How much did I study tomorrow?','Show my study progress last 60 days','Study progress on 2026-12-32','Study time on 2026-11-23'])expect(studyCreditRead(query,today)).toEqual({kind:'clarify'});
  expect(studyCreditRead('How much have I studied for Networks?',today)).toBeNull();
  expect(studyCreditRead('How much have I studied for my Last Year Calculus exam?',today)).toBeNull();
  expect(studyCreditRead('How much have I studied for the last 60 days?',today)).toEqual({kind:'clarify'});
  expect(read('How much have I studied for the last 7 days?')).toEqual({kind:'range',start:'2026-12-17',end:today});
  for(const query of ['Mark study session: History','Add task: Show my study time','How much work did I do?','I should study today'])expect(studyCreditRead(query,today)).toBeNull();
 });
 it('reads all cards, late checks by recorded day, and never doubles timer minutes',()=>{
  const cards=[card('One',[session('late','2026-12-08',25,true,today),session('future','2026-12-24',60),session('missed','2026-12-22',15)]),
  card('Two',[session('a','2026-12-22',30,true,'2026-12-22')],{completed:true}),
  card('Three',[session('b',today,20,true),session('unstarted','2026-12-24',120)],{archived:{day:today,zone:'UTC'}}),
  card('Four',[session('c',today,5,true)]),
  card('Five',[session('d','2026-12-18',45,true)],{progress:[{id:'focus',date:today,note:'Focus record',focusLog:{minutes:10,finishedAtMs:1,finishedZone:'UTC'}}]})];
  const before=JSON.stringify(cards),week=studyCreditRecap(cards,read('Study progress'),today)!;
  expect(week).toMatchObject({credited:80,focus:10,planned:60,unchecked:15});
  expect(week.rows).toHaveLength(5);
  const reply=studyCreditReply(read('Study progress'),week,today);
  expect(reply).toContain('80 min checked as studied');expect(reply).toContain('10 min in saved focus timers (separate, not added)');expect(reply).toContain('+1 more card included in the total.');
  expect(studyCreditRecap(cards,read('How much did I study today?'),today)).toMatchObject({credited:50,focus:10,planned:0,unchecked:0});
  expect(studyCreditRecap(cards,read('How much did I study yesterday?'),today)).toMatchObject({credited:30,focus:0,planned:0,unchecked:15});
  expect(studyCreditRecap(cards,read('How much did I study last week?'),today)).toMatchObject({credited:45,focus:0});
  expect(JSON.stringify(cards)).toBe(before);
 });
 it('distinguishes absent records and refuses ambiguous duplicate identity',()=>{
  const empty=studyCreditRecap([],read('Study progress today'),today)!;
  expect(studyCreditReply(read('Study progress today'),empty,today)).toContain('That doesn’t mean you didn’t study.');
  const c=card('one',[session('one',today,20,true)]);
  expect(studyCreditRecap([c,c],read('Study progress'),today)).toBeNull();
  expect(studyCreditRecap([card('one',[c.studyPlan!.sessions[0],c.studyPlan!.sessions[0]])],read('Study progress'),today)).toBeNull();
 });
});

describe('exact named-card study time over an explicit period',()=>{
 const named=(text:string)=>namedStudyCreditRead(text,today) as NamedStudyCreditRequest;
 it('separates name and period without swallowing aggregate or existing syllabus asks',()=>{
  expect(named('How much did I study for Networks this week?')).toEqual({kind:'named',title:'Networks',range:{kind:'range',start:'2026-12-21',end:'2026-12-27'}});
  expect(named('Show my study time for exam: "Last Year Calculus" over the last 14 days')).toEqual({kind:'named',cardKind:'exam',title:'Last Year Calculus',range:{kind:'range',start:'2026-12-10',end:today}});
  expect(named('Show study time for Project Management today').title).toBe('Project Management');
  expect(named('Study time for My Networks today').title).toBe('My Networks');
  expect(named('How many minutes did I study for my project Networks on 2026-12-22').cardKind).toBe('project');
  for(const q of ['How much have I studied for the last 7 days?','How much did I study yesterday?','How much have I studied for Networks?','Add task: Show my study time for Networks today'])expect(namedStudyCreditRead(q,today)).toBeNull();
  for(const q of ['How much did I study for Networks tomorrow?','Show my study time for Networks last 60 days','Study progress for Networks on 2026-12-32'])expect(namedStudyCreditRead(q,today)).toEqual({kind:'clarify'});
 });
 it('matches exact case-normalized title across states and requires choice between same names',()=>{
  const a=card('a',[],{title:'Networks'}),b=card('b',[],{title:'NETWORKS',kind:'project',archived:{day:today,zone:'UTC'}}),c=card('c',[],{title:'Networks II'});
  const req=named('Study time for networks today');
  expect(namedStudyCreditCandidates([a,b,c],req)?.map(c=>c.id)).toEqual(['a','b']);
  expect(namedStudyCreditCandidates([a,b,c],named('Study time for project: Networks today'))?.map(c=>c.id)).toEqual(['b']);
  expect(namedStudyCreditCandidates([a,b,c],named('Study time for network today'))).toEqual([]);
  const literal=card('literal',[],{title:'My Networks'});
  expect(namedStudyCreditCandidates([a,b,literal],named('Study time for My Networks today'))?.map(c=>c.id)).toEqual(['literal']);
  expect(namedStudyCreditCandidates([a,a],req)).toBeNull();
  expect(namedStudyCreditDetail(c,req,today)).toBeNull();
 });
 it('uses identical credited-day, pending, and separate focus rules for every displayed date',()=>{
  const c=card('net',[session('late','2026-12-08',25,true,today),session('pending','2026-12-24',60),session('missed','2026-12-22',15),session('invalid-future-credit','2026-12-25',30,true,'2026-12-25')],{title:'Networks',progress:[{id:'timer',date:today,note:'Focus record',focusLog:{minutes:25,finishedAtMs:1,finishedZone:'UTC'}}]});
  const req=named('Study time for Networks this week'),before=JSON.stringify(c);
  expect(namedStudyCreditDetail(c,req,today)).toEqual({credited:25,focus:25,unchecked:15,planned:60,reported:0,legacy:0,noRecordDates:4,days:[
   {date:'2026-12-22',credited:0,focus:0,unchecked:15,planned:0,legacy:0,reported:0},
   {date:today,credited:25,focus:25,unchecked:0,planned:0,legacy:0,reported:0},
   {date:'2026-12-24',credited:0,focus:0,unchecked:0,planned:60,legacy:0,reported:0}]});
  expect(namedStudyCreditDetail({...c,archived:{day:today,zone:'UTC'}},req,today)).toMatchObject({credited:25,focus:25,planned:0,unchecked:0,noRecordDates:6});
  expect(namedStudyCreditDetail({...c,completed:true},req,today)).toMatchObject({credited:25,planned:0,unchecked:0});
  expect(JSON.stringify(c)).toBe(before);
  expect(namedStudyCreditDetail(card('legacy',[session('older',today,20,true)],{title:'Networks'}),req,today)).toMatchObject({credited:20,legacy:20,days:[{date:today,legacy:20,credited:20}]});
  expect(namedStudyCreditDetail({...c,studyPlan:{targetMinutes:1,sessions:[c.studyPlan!.sessions[0],c.studyPlan!.sessions[0]]}},req,today)).toBeNull();
  expect(namedStudyCreditDetail(card('empty',[],{title:'Networks'}),req,today)).toMatchObject({credited:0,focus:0,days:[],noRecordDates:7});
 });
});

describe('exact chapter study record',()=>{
 const req=namedStudyCreditRead('Study time for Cedar this week',today) as NamedStudyCreditRequest;
 const chapter=(id:string,subject:string)=>({id,subject,title:'Coverage',estimatedMinutes:40,difficulty:'medium' as const,status:'learning' as const});
 it('uses stable chapter links, separates unlinked/missing, late check and pending, and excludes timer overlap',()=>{
  const c=card('Cedar',[
   {...session('late','2026-12-08',30,true,today),chapterId:'net'},
   {...session('done',today,15,true,today),chapterId:'test'},
   {...session('plan','2026-12-24',20),chapterId:'net'},
   {...session('unknown','2026-12-22',10),chapterId:'gone'},
   session('unlinked','2026-12-22',5,true),
   {...session('off-week','2026-12-15',50,true),chapterId:'net'}
  ],{chapters:[chapter('test','Testing'),chapter('net','Networks')],progress:[{id:'timer',date:today,note:'Separate focus',focusLog:{minutes:15,finishedAtMs:1,finishedZone:'UTC'}}]});
  const before=JSON.stringify(c);
  const rows=namedStudyChapterBreakdown(c,req,today)!;
  expect(rows).toEqual([
    {key:'chapter:net',chapterId:'net',label:'Networks · Coverage',credited:30,planned:20,unchecked:0},
    {key:'chapter:test',chapterId:'test',label:'Testing · Coverage',credited:15,planned:0,unchecked:0},
    {key:'missing',label:'Chapter link unavailable',credited:0,planned:0,unchecked:10},
    {key:'unlinked',label:'Not linked to a chapter',credited:5,planned:0,unchecked:0}]);
  expect(JSON.stringify(c)).toBe(before);
  expect(namedStudyCreditDetail(c,req,today)).toMatchObject({credited:50,focus:15,unchecked:10,planned:20});
  expect(namedStudyChapterBreakdown({...c,archived:{day:today,zone:'UTC'}},req,today)?.reduce((sum,row)=>sum+row.planned+row.unchecked,0)).toBe(0);
  expect(namedStudyChapterBreakdown({...c,chapters:[chapter('net','Networks'),chapter('net','Other')]},req,today)?.find(r=>r.key==='missing')).toMatchObject({credited:45,planned:20,unchecked:10});
  expect(namedStudyChapterBreakdown({...c,title:'Different'},req,today)).toBeNull();
 });
});

it('shows self-reported minutes on the authored day, never adds them to checked or measured time',async()=>{
 const {localProgressHistory}=await import('../src');
 const c=card('Cedar',[session('checked',today,25,true,today)],{progress:[
  {id:'timer',date:today,note:'Timer',focusLog:{minutes:25,finishedAtMs:1,finishedZone:'UTC'}},
  {id:'manual',date:'2026-12-22',recordedOn:today,note:'Paper notes',reportedStudyMinutes:45},
  {id:'manual-now',date:today,note:'Book',reportedStudyMinutes:20},
 ]});
 const req=namedStudyCreditRead('Study time for Cedar this week',today) as NamedStudyCreditRequest;
 const recap=studyCreditRecap([c],req.range,today)!;
 expect(recap).toMatchObject({credited:25,focus:25,reported:65,planned:0,unchecked:0});
 expect(studyCreditReply(req.range,recap,today)).toContain('65 min self-reported study (separate, not added)');
 expect(namedStudyCreditDetail(c,req,today)).toMatchObject({credited:25,focus:25,reported:65,days:[{date:'2026-12-22',credited:0,focus:0,reported:45},{date:today,credited:25,focus:25,reported:20}]});
 expect(studyCreditRecap([c],read('Study time yesterday'),today)).toMatchObject({credited:0,focus:0,reported:45});
 const journal=localProgressHistory([c],[],['2026-12-22',today]);
 expect(journal).toEqual([{day:'2026-12-22',studyMinutes:0,focusTimerMinutes:0,reportedStudyMinutes:45},{day:today,studyMinutes:25,focusTimerMinutes:25,reportedStudyMinutes:20}]);
 expect(studyCreditRecap([{...c,progress:[{...c.progress[1],reportedStudyMinutes:0}]}],req.range,today)).toBeNull();
});
