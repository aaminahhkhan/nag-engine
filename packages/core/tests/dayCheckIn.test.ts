import {describe,expect,it} from 'vitest';
import {interpretPlannerMessage, parseCheckInMinutes, planDayCheckIn, freeTimeStudyKey} from '../src';
const start = new Date(2026,11,8,12,15);
const dayTime = (h:number,m:number) => new Date(2026,11,8,h,m);
const task = {id:'grade10', title:'Draft Grade 10 test', status:'pending' as const, important:true,duration_min:20};
const fixed = {...task, id:'tuition',title:'Tuition',scheduled_at:dayTime(13,30).toISOString()};
const base = {checkedInAt:start,now:start,travel:30,rest:20,window:60};

describe('leaving-early check-in',()=>{
  it('distinguishes tentative intentions, leaving and actually being home',()=>{
    expect(interpretPlannerMessage('I might leave uni early today')).toEqual({kind:'day_check_in',stage:'tentative',place:'uni'});
    expect(interpretPlannerMessage('I am leaving uni right now!')).toEqual({kind:'day_check_in',stage:'leaving',place:'uni'});
    expect(interpretPlannerMessage('I’m home now.')).toEqual({kind:'day_check_in',stage:'home'});
    expect(interpretPlannerMessage('Could we leave early tomorrow?').kind).not.toBe('day_check_in');
  });
  it.each([
    'I just left uni early and I am heading home. I have 25 minutes free and I am tired.',
    'I’m leaving university early.',
    'I just left uni early, I’m on my way home.',
    'I just left uni early, I’ve got half an hour free but I’m tired.',
    'I just left class.',
    'I’m on my way home now. I need to rest.',
  ])('offers the same advisory check-in for %s', (message) => {
    expect(interpretPlannerMessage(message)).toMatchObject({kind:'day_check_in',stage:'leaving'});
  });
  it.each([
    'I left uni early yesterday.',
    'I left uni early and got home.',
    'I’m leaving university early tomorrow.',
    'I did not leave uni early.',
    'I just left uni early and I need to make a test.',
    'I left uni early, yesterday.',
    'I just left uni early, I have 25 minutes free tomorrow.',
    'I just left uni early, I have to make a test.',
  ])('does not assume travel from %s', (message) => {
    expect(interpretPlannerMessage(message).kind).not.toBe('day_check_in');
  });
  it('understands tuition and class reports without assuming arrival, ending a commitment, or starting work',()=>{
    for(const [message,place] of [["I'm leaving tuition rn","tuition"],["I just got out of tuition early","tuition"],["I left school right now","school"],["I’m heading home now",undefined]]){
      expect(interpretPlannerMessage(message!),message).toEqual({kind:'day_check_in',stage:'leaving',...(place?{place}:{})});
    }
    expect(interpretPlannerMessage("I might leave tuition early today")).toEqual({kind:'day_check_in',stage:'tentative',place:'tuition'});
    expect(interpretPlannerMessage("I just got home from tuition")).toEqual({kind:'day_check_in',stage:'home'});
    expect(interpretPlannerMessage("My tuition is running late")).toEqual({kind:'study_delay'});
    expect(interpretPlannerMessage("I am leaving tuition late. I am free tomorrow from 7 am to 10 am")).toEqual({kind:'study_delay',window:{start:'07:00',end:'10:00',dayOffset:1}});
    for(const message of ["I just left tuition yesterday","I’m leaving tuition tomorrow","I left tuition early, yesterday","I didn't leave tuition","I need to leave tuition at 6 pm"]){
      expect(interpretPlannerMessage(message).kind,message).not.toBe('day_check_in');
    }
  });
  it('prefills wholly labeled same-message estimates while ignoring ambiguous or contradictory availability',()=>{
    expect(interpretPlannerMessage("I just left tuition. 20 minutes to get home, 15 minutes rest and 30 minutes free after rest"))
      .toEqual({kind:'day_check_in',stage:'leaving',place:'tuition',estimates:{travel:'20',rest:'15',window:'30'}});
    expect(interpretPlannerMessage("I’m home now. Rest 0 minutes, then 30 minutes free after rest"))
      .toEqual({kind:'day_check_in',stage:'home',estimates:{rest:'0',window:'30'}});
    expect(interpretPlannerMessage("I’m leaving class, 20 minutes to get home and 15 minutes rest"))
      .toEqual({kind:'day_check_in',stage:'leaving',place:'class',estimates:{travel:'20',rest:'15'}});
    for(const message of [
      'I just left tuition. 20 minutes to get home, 15 minutes rest and 30 minutes free',
      'I just left tuition. 20 minutes to get home, 15 minutes rest and 30 minutes free after rest tomorrow',
      'I just left tuition. 20 minutes to get home and 999 minutes rest',
      'I just left tuition. 20 minutes to get home and 10 minutes travel',
      'I just left tuition. 20 minutes to get home and 15 minutes rest and do my homework',
      'I just left tuition. 20',
    ])expect(interpretPlannerMessage(message),message).toEqual({kind:'day_check_in',stage:'leaving',place:'tuition'});
    expect(interpretPlannerMessage('I’m home now. Travel 20 minutes and 15 minutes rest')).toEqual({kind:'day_check_in',stage:'home'});
  });
  it('validates estimates instead of silently treating a blank as zero',()=>{
    expect(parseCheckInMinutes('',240)).toBeNull();
    expect(parseCheckInMinutes('241',240)).toBeNull();
    expect(parseCheckInMinutes('0',240)).toBe(0);
  });
  it('protects travel, rest and a scheduled commitment; nothing mutates',()=>{
    const tasks = [Object.freeze(task),Object.freeze(fixed)] as const;
    const view = planDayCheckIn(tasks,base);
    expect(view).toMatchObject({kind:'proposal',arrival:dayTime(12,45),startsAt:dayTime(13,5),
      endsAt:dayTime(13,30),next:fixed,choice:{kind:'task',task}});
    expect(tasks[1].scheduled_at).toBe(dayTime(13,30).toISOString());
  });
  it('does not put a task over a commitment that starts during the break',()=>{
    const overlapping = {...fixed,scheduled_at:dayTime(12,55).toISOString()};
    expect(planDayCheckIn([task,overlapping],base)).toMatchObject({kind:'commitment',task:overlapping});
    expect(planDayCheckIn([task,{...overlapping,scheduled_at:dayTime(12,20).toISOString()}],base))
      .toMatchObject({kind:'commitment'});
    expect(planDayCheckIn([task,{...overlapping,duration_min:null}],base)).toMatchObject({kind:'commitment'});
  });
  it('doesn’t suggest the same task twice; home and elapsed windows have different boundaries',()=>{
    expect(planDayCheckIn([task],{...base,travel:0,exclude:new Set([task.id])})).toMatchObject({
      kind:'proposal',arrival:start,startsAt:dayTime(12,35),choice:{kind:'no_fit'},
    });
    expect(planDayCheckIn([task],{...base,now:dayTime(13,35)})).toMatchObject({kind:'proposal',startsAt:dayTime(13,35)});
    expect(planDayCheckIn([task],{...base,now:dayTime(14,6)})).toMatchObject({kind:'no_window'});
  });
  it('rejects a stale check-in and won’t allocate the next day',()=>{
    expect(planDayCheckIn([task],{...base,now:new Date(2026,11,9,1,0)})).toEqual({kind:'expired'});
    expect(planDayCheckIn([task],{...base,checkedInAt:dayTime(23,40),now:dayTime(23,40)}))
      .toMatchObject({kind:'no_window'});
  });
  it('does not recommend fresh work inside an actual card focus countdown',()=>{
    const cards=[{id:'focus-card',title:'Course project',kind:'project' as const,dueDate:'',nextStep:'',progress:[],focusSession:{
      id:'focus-timer',minutes:15,remainingMs:15*60000,endAtMs:dayTime(12,30).getTime()}}];
    expect(planDayCheckIn([task],{...base,travel:0,rest:0,cards})).toMatchObject({kind:'proposal',choice:{kind:'focus_in_progress',title:'Course project'}});
    // Advice after the actual countdown is no longer overlapping; no work or
    // completion was recorded by consulting either time window.
    expect(planDayCheckIn([task],{...base,travel:0,rest:20,cards})).toMatchObject({kind:'proposal',choice:{kind:'task',task}});
    expect(cards[0].focusSession.endAtMs).toBe(dayTime(12,30).getTime());expect(cards[0].progress).toEqual([]);
  });
  it('protects timed study both during rest and at the end of a work window', () => {
    const study = {id:'study:fictional:1',title:'Fictional exam prep',
      starts_at:dayTime(13,20).toISOString(),ends_at:dayTime(13,50).toISOString()};
    expect(planDayCheckIn([task], {...base, studyBlocks:[study]}))
      .toMatchObject({kind:'proposal', endsAt:dayTime(13,20), next:study, choice:{kind:'no_fit'}});
    const earlier = {...study,starts_at:dayTime(12,55).toISOString()};
    expect(planDayCheckIn([task], {...base, studyBlocks:[earlier]}))
      .toMatchObject({kind:'commitment', task:earlier});
    expect(planDayCheckIn([task], {...base, now:dayTime(13,30),studyBlocks:[study]}))
      .toMatchObject({kind:'commitment', task:study});
    expect(planDayCheckIn([task], {...base, now:dayTime(13,50),studyBlocks:[study]}))
      .toMatchObject({kind:'proposal'});
  });
  it('does not block a new day with an unknown stale commitment or recommend a future task',()=>{
    const stale={...fixed,occurrence_date:'2026-12-07',duration_min:null,scheduled_at:dayTime(12,0).toISOString()};
    const future={...task,id:'future',occurrence_date:'2026-12-09'};
    expect(planDayCheckIn([stale,future,task],base)).toMatchObject({kind:'proposal',choice:{kind:'task',task}});
  });
  it('holds the window open if a timed Agenda task has no usable start', () => {
    const missing = {...task,scheduled_at:null,schedule_time:'13:00'};
    expect(planDayCheckIn([missing],base)).toMatchObject({kind:'unknown_time',task:missing});
    const unknownEnd = {...fixed,scheduled_at:dayTime(12,0).toISOString(),duration_min:null};
    expect(planDayCheckIn([task,unknownEnd],base)).toMatchObject({kind:'commitment',task:unknownEnd});
  });
  it('uses the account timezone for midnight, even when the device date differs', () => {
    const late = new Date('2026-12-08T18:40:00Z');
    const profile = {...base, checkedInAt:late, now:late, travel:0, rest:0, timeZone:'Asia/Karachi'};
    expect(planDayCheckIn([task],profile)).toMatchObject({
      kind:'proposal', endsAt:new Date('2026-12-08T19:00:00Z'),
    });
    expect(planDayCheckIn([task],{...profile,now:new Date('2026-12-08T19:00:00Z')}))
      .toEqual({kind:'expired'});
    expect(planDayCheckIn([task],{...profile,timeZone:'Not/A_Zone'})).toEqual({kind:'invalid'});
  });
});

describe('typed check-in follow-up',()=>{
 it('captures multiple explicitly labeled estimates, without rescheduling',async()=>{
   const {parseCheckInFollowUp}=await import('../src');
   expect(parseCheckInFollowUp('20 minutes to get home, 15 minutes rest and 30 minutes free','leaving'))
    .toEqual({kind:'values',values:{travel:'20',rest:'15',window:'30'}});
   expect(parseCheckInFollowUp('It takes 20 min to get home and I need 15 min rest and I have 30 min free','leaving'))
    .toEqual({kind:'values',values:{travel:'20',rest:'15',window:'30'}});
   expect(parseCheckInFollowUp('15 minutes to get home, then I need half an hour to rest','leaving'))
    .toEqual({kind:'values',values:{travel:'15',rest:'30'}});
   expect(parseCheckInFollowUp('Rest for 10 minutes, then 45 minutes free after rest','home'))
    .toEqual({kind:'values',values:{rest:'10',window:'45'}});
   expect(parseCheckInFollowUp('It’ll take me 1 hour and 15 minutes to get home, then I need half an hour to rest and I’ll have an hour free','leaving'))
    .toEqual({kind:'values',values:{travel:'75',rest:'30',window:'60'}});
   expect(parseCheckInFollowUp('Rest 0 minutes, then 1 hour 30 minutes free after rest','home'))
    .toEqual({kind:'values',values:{rest:'0',window:'90'}});
 });
 it('does not guess, accept invalid estimates, or partially change unknown clauses',async()=>{
   const {parseCheckInFollowUp}=await import('../src');
   for(const text of ['20','20 min','half an hour','1 hour and 30 minutes','travel half an hour and maybe some free time','rest 241','rest 20 and rest 30','travel 15 and maybe an hour free','travel 1 hour 60 minutes','rest 4 hours 1 minute','rest 15 and free 30 minutes tomorrow','travel 20']) {
     expect(parseCheckInFollowUp(text,text==='travel 20'?'home':'leaving')).toEqual({kind:'clarify'});
   }
   for(const text of ['I need to sleep','I need to take a break','I’m going to bed now'])expect(parseCheckInFollowUp(text,'home'),text).toEqual({kind:'rest'});
   expect(parseCheckInFollowUp('travel 20','tentative')).toBeNull();
   expect(parseCheckInFollowUp('I need to make a test','leaving')).toBeNull();
   expect(parseCheckInFollowUp('see what fits','leaving')).toEqual({kind:'preview'});
   expect(parseCheckInFollowUp('just rest','home')).toEqual({kind:'rest'});
 });
});

describe('travel/rest whole-life choice',()=>{
 const zone='UTC',now=new Date('2026-12-08T12:15:00Z');
 const candidate={id:'ready',day:'2026-12-08',minutes:20,topic:'Review boundaries',complete:false,onAgenda:true};
 const exam={id:'exam',title:'Testing exam',kind:'exam' as const,dueDate:'2026-12-09',nextStep:'',progress:[],studyPlan:{targetMinutes:20,sessions:[candidate]}};
 const ordinary={...task,important:false,id:'ordinary',duration_min:5};
 const input={checkedInAt:now,now,travel:20,rest:10,window:25,timeZone:zone,cards:[exam]};
 it('reserves travel/rest and suggests the same saved upcoming exam block over ordinary work',()=>{
  expect(planDayCheckIn([ordinary],input)).toMatchObject({kind:'proposal',arrival:new Date('2026-12-08T12:35Z'),startsAt:new Date('2026-12-08T12:45Z'),endsAt:new Date('2026-12-08T13:10Z'),choice:{kind:'study',cardId:'exam',session:candidate}});
  expect(planDayCheckIn([task,ordinary],input)).toMatchObject({kind:'proposal',choice:{kind:'task',task}});
  expect(planDayCheckIn([ordinary],{...input,exclude:new Set([freeTimeStudyKey('exam','ready')])})).toMatchObject({kind:'proposal',choice:{kind:'task',task:ordinary}});
  expect(planDayCheckIn([ordinary],{...input,exclude:new Set([freeTimeStudyKey('exam','ready'),ordinary.id])})).toMatchObject({kind:'proposal',choice:{kind:'no_fit'}});
 });
 it('cuts off against a future protected class or timed study and never uses another day',()=>{
  const classBlock={id:'class',title:'Class',starts_at:'2026-12-08T12:55:00Z',ends_at:'2026-12-08T13:45:00Z'};
  expect(planDayCheckIn([ordinary],{...input,studyBlocks:[classBlock]})).toMatchObject({kind:'proposal',endsAt:new Date(classBlock.starts_at),choice:{kind:'task',task:ordinary}});
  const duringRest={...classBlock,starts_at:'2026-12-08T12:40:00Z'};
  expect(planDayCheckIn([ordinary],{...input,studyBlocks:[duringRest]})).toMatchObject({kind:'commitment',task:duringRest});
  const clocked={...exam,studyPlan:{targetMinutes:30,sessions:[candidate,{...candidate,id:'clocked',plannedTime:'12:50',minutes:10}]}};
  expect(planDayCheckIn([ordinary],{...input,cards:[clocked]})).toMatchObject({kind:'proposal',endsAt:new Date('2026-12-08T12:50Z'),choice:{kind:'no_fit'}});
  const future={...exam,studyPlan:{targetMinutes:20,sessions:[{...candidate,day:'2026-12-09'}]}};
  expect(planDayCheckIn([],{...input,cards:[future]})).toMatchObject({kind:'proposal',choice:{kind:'no_fit'}});
 });
});

import {makeCheckInAdvice,checkInAdviceMatches,checkInSnapshotTasks,checkInAdviceTimelineEntry,type HomeTaskItem,type CheckInAdviceSeed,type AgendaPlanSource,type ProjectCard} from '../src';
describe('exact after-rest review',()=>{
 const owner='00000000-0000-4000-8000-000000000001',day='2026-12-23',zone='UTC',now=new Date(day+'T11:00:00Z');
 const t:HomeTaskItem={id:'one',task_id:'task-one',title:'Review teaching notes',kind:'one_off',effort:2,important:false,duration_min:10,occurrence_date:day,status:'pending',xp_awarded:0,coins_awarded:0};
 const input={checkedInAt:now,now,travel:5,rest:5,window:25,timeZone:zone};
 const source=(tasks:HomeTaskItem[],cards:ProjectCard[]=[],exclude:ReadonlySet<string>=new Set()):CheckInAdviceSeed=>{
  const plan=planDayCheckIn(tasks,{...input,cards,exclude});
  const advice=makeCheckInAdvice(plan,tasks,{at:+now,travel:5,rest:5,window:25,excluded:exclude});
  if(!advice)throw Error('expected suggestion');
  return {owner,day,zone,advice};
 };
 const validate=(seed:CheckInAdviceSeed,tasks:HomeTaskItem[],cards:ProjectCard[]=[],clock=now,excluded:string[]=[])=>checkInAdviceMatches(seed,owner,day,zone,clock,tasks,cards,[],excluded);
 it('preserves original estimates, exact task identity, priority and end; no substitute or changed clock',()=>{
  const seed=source([t]);expect(seed.advice.target).toMatchObject({kind:'task',id:t.id,taskId:t.task_id,title:t.title,minutes:10});
  expect(seed.advice.startsAt).toBe(Date.parse(day+'T11:10Z'));expect(seed.advice.endsAt).toBe(Date.parse(day+'T11:35Z'));
  expect(validate(seed,[t])).toBe(true);
  expect(validate(seed,[t],[],new Date(day+'T11:20Z'))).toBe(true);
  expect(validate(seed,[t],[],new Date(day+'T11:24Z'))).toBe(false);
  expect(validate(seed,[{...t,id:'different'}])).toBe(false);
  expect(validate(seed,[{...t,task_id:'other'}])).toBe(false);
  expect(validate(seed,[{...t,duration_min:12}])).toBe(false);
  expect(validate(seed,[{...t,status:'done'}])).toBe(false);
  expect(validate(seed,[t],[],now,[t.id])).toBe(false);
  expect(checkInAdviceMatches(seed,'other',day,zone,now,[t],[],[])).toBe(false);
  expect(checkInAdviceTimelineEntry(seed,[t],[])?.taskId).toBe(t.id);
  expect(checkInAdviceTimelineEntry(seed,[{...t,status:'done'}],[])).toBeNull();
 });
 it('refuses new canonical timed conflicts, carryover, locked work, and shortened estimate even if work still fits',()=>{
  const seed=source([t]),row:AgendaPlanSource={id:t.id,task_id:t.task_id,title:t.title,day,clock:null,at:null,minutes:10,kind:'one_off',important:false,locked:false,virtual:false};
  const prove=(rows:AgendaPlanSource[])=>{const fresh=checkInSnapshotTasks(rows,[t]);return checkInAdviceMatches(seed,owner,day,zone,now,fresh.tasks,[],[],fresh.excluded);};
  expect(prove([row])).toBe(true);
  const conflict={...row,id:'fixed',task_id:'fixed-task',title:'Other class',clock:'11:30',at:day+'T11:30:00Z',minutes:10};
  expect(prove([row,conflict])).toBe(false);
  expect(prove([row,{...conflict,day:'2026-12-22',clock:'23:50',at:'2026-12-22T23:50:00Z',minutes:720}])).toBe(false);
  expect(prove([row,{...conflict,day:'2026-12-22',clock:'23:50',at:null,minutes:null}])).toBe(false);
  expect(prove([{...row,locked:true}])).toBe(false);
  expect(prove([{...row,virtual:true}])).toBe(false);
 });
 it('retains original excluded alternatives and exact dated study / learning details',()=>{
  const session={id:'review',day,minutes:15,topic:'Arrays',complete:false,onAgenda:true};
  const exam:ProjectCard={id:'exam',kind:'exam',title:'Exam',dueDate:'2026-12-24',nextStep:'',progress:[],studyPlan:{targetMinutes:60,sessions:[session]}};
  const seed=source([t],[exam]);expect(seed.advice.target).toMatchObject({kind:'study',cardId:'exam'});
  expect(validate(seed,[t],[exam])).toBe(true);
  expect(checkInAdviceTimelineEntry(seed,[t],[exam])?.studyRef).toEqual({cardId:'exam',sessionId:'review'});
  const changed={...exam,studyPlan:{...exam.studyPlan!,sessions:[{...session,topic:'Changed'}]}};
  expect(validate(seed,[t],[changed])).toBe(false);
  const other=source([t],[exam],new Set([freeTimeStudyKey('exam','review')]));
  expect(other.advice.target.kind).toBe('task');expect(validate(other,[t],[exam])).toBe(true);
  expect(interpretPlannerMessage('What should I do with 25 minutes?')).toEqual({kind:'free_time',minutes:25,preference:'work'});
  expect(interpretPlannerMessage('What should I do with 25 minutes tomorrow?')).toEqual({kind:'clarify',reason:'free_window'});
 });
});

import {chooseFreeTimeActivity,makeDirectTaskAdvice,makeDirectGapAdvice} from '../src';
describe('direct free-time exact task review',()=>{
 const owner='owner',day='2026-12-23',zone='UTC',now=new Date(day+'T11:00:00Z'),at=+now,until=at+25*60000,restEndsAt=at+5*60000;
 const task:HomeTaskItem={id:'one',task_id:'task-one',title:'Cedar worksheet',kind:'one_off',effort:2,important:false,duration_min:10,occurrence_date:day,status:'pending',xp_awarded:0,coins_awarded:0};
 const choice=chooseFreeTimeActivity([task],[],now,new Date(until),{timeZone:zone,reserveFirstMinutes:5});
 const seed:CheckInAdviceSeed={owner,day,zone,advice:makeDirectTaskAdvice(choice,[task],{at,until,restEndsAt,zone})!};
 const match=(tasks:HomeTaskItem[]=[task],time=now,excluded:string[]=[])=>checkInAdviceMatches(seed,owner,day,zone,time,tasks,[],[],excluded);
 it('keeps the original gap and shrinking rest buffer, no invented journey',()=>{
  expect(seed.advice).toMatchObject({mode:'direct-gap',startsAt:restEndsAt,endsAt:until,target:{kind:'task',id:'one'}});
  expect(seed.advice).not.toHaveProperty('travel');
  expect(match()).toBe(true);
  expect(match([task],new Date(at+12*60000))).toBe(true);
  expect(match([task],new Date(at+14*60000))).toBe(false);
  expect(match([task],new Date(until))).toBe(false);
  expect(checkInAdviceTimelineEntry(seed,[task],[])).toMatchObject({taskId:'one',status:'pending'});
 });
 it('refuses a different identity, edited duration, completed target or locked target',()=>{
  for(const row of [{...task,task_id:'other'},{...task,title:'Changed'},{...task,duration_min:12},{...task,status:'done' as const}])expect(match([row])).toBe(false);
  expect(match([task],now,['one'])).toBe(false);
  expect(checkInAdviceMatches(seed,'other',day,zone,now,[task],[],[])).toBe(false);
 });
 it('refuses a peer fixed task or still-active previous-day timed entry',()=>{
  const fixed={...task,id:'fixed',task_id:'fixed-task',schedule_time:'11:10',scheduled_at:day+'T11:10:00Z',duration_min:20};
  expect(match([task,fixed])).toBe(false);
  const previous={...fixed,occurrence_date:'2026-12-22',schedule_time:'23:30',scheduled_at:'2026-12-22T23:30:00Z',duration_min:720};
  expect(match([task,previous])).toBe(false);
  expect(match([task,{...previous,duration_min:60}])).toBe(true);
 });
});


describe('direct saved study and learning gap review',()=>{
 const owner='owner',day='2026-12-23',zone='UTC',now=new Date(day+'T11:00:00Z'),at=+now,until=at+25*60000,restEndsAt=at+5*60000;
 const session={id:'s',day,minutes:10,topic:'Review',complete:false,onAgenda:true};
 const exam:ProjectCard={id:'exam',kind:'exam',title:'Exam',dueDate:'2026-12-24',nextStep:'',progress:[],studyPlan:{targetMinutes:10,sessions:[session]}};
 const course:ProjectCard={id:'course',kind:'project',title:'Course',dueDate:'2026-12-30',nextStep:'',progress:[],learningPath:[{id:'arrays',title:'Arrays',kind:'practice',minutes:10,prerequisites:[]}]};
 const row:AgendaPlanSource={id:'fixed',task_id:'fixed-task',title:'Peer meeting',day,clock:'11:05',at:day+'T11:05:00Z',minutes:20,kind:'one_off',important:false,locked:false,virtual:false};
 for(const card of [exam,course]){
  it('retains exact '+card.kind+' and original rest/interval, rejecting remote fixed conflicts and elapsed offers',()=>{
   const choice=chooseFreeTimeActivity([],[card],now,new Date(until),{timeZone:zone,reserveFirstMinutes:5});
   const advice=makeDirectGapAdvice(choice,[],{at,until,restEndsAt,zone})!;
   expect(advice.target.kind).toBe(card.kind==='exam'?'study':'learning');
   expect(makeDirectTaskAdvice(choice,[],{at,until,restEndsAt,zone})).toBeNull();
   const seed:CheckInAdviceSeed={owner,day,zone,advice};
   const valid=(rows:AgendaPlanSource[]=[],time=now,cards=[card])=>{const remote=checkInSnapshotTasks(rows,[]);return checkInAdviceMatches(seed,owner,day,zone,time,remote.tasks,cards,[],remote.excluded);};
   expect(valid()).toBe(true);expect(valid([],new Date(at+12*60000))).toBe(true);expect(valid([],new Date(at+14*60000))).toBe(false);
   expect(valid([row])).toBe(false);expect(valid([{...row,day:'2026-12-22',clock:'23:30',at:'2026-12-22T23:30:00Z',minutes:720}])).toBe(false);
   expect(valid([],now,[{...card,title:'Changed'}])).toBe(false);
   expect(checkInAdviceMatches(seed,'other',day,zone,now,[],[card],[])).toBe(false);
  });
 }
});
