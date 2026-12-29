import {describe,it,expect} from 'vitest';
import {weeklyOverview,dayWorkload,weeklyWorkloadIntent,outstandingDaySections,weeklyOverviewContainsDate,reopenDatedTimelineFocus,weeklyOverviewIntent,datedOverviewIntent,type HomeTaskItem,type ProjectCard,type ProtectedTime} from '../src';
const today='2026-12-23',zone='Asia/Karachi';
const task=(id:string,day:string,status:HomeTaskItem['status']='pending'):HomeTaskItem=>({id,task_id:id,title:id,kind:'one_off',effort:2,important:false,occurrence_date:day,status,xp_awarded:0,coins_awarded:0});
const plan:ProjectCard={id:'course',kind:'project',title:'Kotlin',dueDate:'2026-12-25',nextStep:'Learn basics',progress:[],studyPlan:{targetMinutes:30,sessions:[
 {id:'a',day:today,topic:'Practice',minutes:30,complete:false,onAgenda:false},
 {id:'b',day:'2026-12-24',topic:'Recall',minutes:15,complete:true,completedOn:'2026-12-24',onAgenda:true},
 {id:'c',day:'2026-12-30',topic:'Later',minutes:40,complete:false,onAgenda:true}]}};
const fixed:ProtectedTime={id:'class',kind:'class',title:'University',day:today,time:'09:00',minutes:360,days:[1,2,3,4,5]};
describe('whole-life weekly recap',()=>{
 it('recognizes only explicit reads and does not confuse plan requests',()=>{
  for(const s of ["What's on my plate this week?","What do I have this week","Show my week","Show next seven days","What is my schedule this week"])expect(weeklyOverviewIntent(s)).toBe(true);
  for(const s of ['Plan my week','Add my week of tasks','Move my schedule this week','I had a busy week'])expect(weeklyOverviewIntent(s)).toBe(false);
 });
 it('resolves exact next-seven-day reads without treating task commands or vague weekdays as a plan',()=>{
  for(const text of ["What do I have tomorrow?", "Show my schedule for tomorrow.", "What's on my plate tomorrow", "What should I do tomorrow"])expect(datedOverviewIntent(text,today)).toEqual({kind:'day',day:'2026-12-24'});
  expect(datedOverviewIntent('What do I have on Friday?',today)).toEqual({kind:'day',day:'2026-12-25'});
  expect(datedOverviewIntent('What is my schedule on 2026-12-29?',today)).toEqual({kind:'day',day:'2026-12-29'});
  expect(datedOverviewIntent('Show my plan on 2026-12-30',today)).toEqual({kind:'later-plan',day:'2026-12-30'});
  expect(datedOverviewIntent('Show my agenda on 2026-12-22',today)).toEqual({kind:'outside',day:'2026-12-22'});
  expect(datedOverviewIntent('What do I have next Friday',today)).toEqual({kind:'clarify'});
  expect(datedOverviewIntent('Show my schedule on 2026-02-30',today)).toEqual({kind:'clarify'});
  for(const s of ['Add a task tomorrow','Move my schedule tomorrow','Do I have to plan tomorrow','What should I do today','Show my week'])expect(datedOverviewIntent(s,today)).toBeNull();
  expect(datedOverviewIntent('Show my schedule tomorrow','2026-12-31')).toEqual({kind:'day',day:'2027-01-01'});
 });
 it('reads written dates and opens only the exact saved later-task date for an explicit task query',()=>{
  expect(datedOverviewIntent('What do I have on December 25, 2026?',today)).toEqual({kind:'day',day:'2026-12-25'});
  expect(datedOverviewIntent('Show my plan on 25th Dec 2026',today)).toEqual({kind:'day',day:'2026-12-25'});
  expect(datedOverviewIntent('What tasks do I have on January 29, 2027?',today)).toEqual({kind:'later-tasks',day:'2027-01-29'});
  expect(datedOverviewIntent('Show my later tasks on 29 January 2027',today)).toEqual({kind:'later-tasks',day:'2027-01-29'});
  expect(datedOverviewIntent('Show my saved plan on 29 January 2027',today)).toEqual({kind:'later-plan',day:'2027-01-29'});
  expect(datedOverviewIntent('Show my saved plan on December 25, 2026',today)).toEqual({kind:'day',day:'2026-12-25'});
  expect(datedOverviewIntent('Show my saved plan on January 29',today)).toEqual({kind:'clarify'});
  expect(datedOverviewIntent('Show my saved plan on January 29, 2028',today)).toEqual({kind:'outside',day:'2028-01-29'});
  expect(datedOverviewIntent('What do I have on January 29, 2027?',today)).toEqual({kind:'later-plan',day:'2027-01-29'});
  expect(datedOverviewIntent('What tasks do I have on January 29?',today)).toEqual({kind:'clarify'});
  expect(datedOverviewIntent('What tasks do I have on February 30, 2027?',today)).toEqual({kind:'clarify'});
  expect(datedOverviewIntent('Show my tasks on January 29, 2028',today)).toEqual({kind:'outside',day:'2028-01-29'});
  expect(datedOverviewIntent('Show my tasks on January',today)).toEqual({kind:'clarify'});
  expect(datedOverviewIntent('Show my schedule this week',today)).toBeNull();
 });
 it('opens exact future saved plans from natural date questions, not planning advice',()=>{
  for(const s of ['What do I have in 2 weeks?','What am I doing in two weeks?','Show my schedule in 14 days','What is my plan on January 6, 2027'])expect(datedOverviewIntent(s,today)).toEqual({kind:'later-plan',day:'2027-01-06'});
  expect(datedOverviewIntent('Show my tasks in a week',today)).toEqual({kind:'later-tasks',day:'2026-12-30'});
  expect(datedOverviewIntent('What do I have the day after tomorrow?',today)).toEqual({kind:'day',day:'2026-12-25'});
  expect(datedOverviewIntent('What should I do in 2 weeks?',today)).toEqual({kind:'outside',day:'2027-01-06'});
  for(const s of ['What do I have in a month?', 'What do I have in 2-3 days?', 'What do I have in 0 days?', 'What do I have in 1 weeks?'])expect(datedOverviewIntent(s,today)).toEqual({kind:'clarify'});
  expect(datedOverviewIntent('What do I have in 365 days?',today)).toEqual({kind:'later-plan',day:'2027-12-23'});
  expect(datedOverviewIntent('What do I have in 366 days?',today)).toEqual({kind:'outside',day:'2027-12-24'});
  expect(datedOverviewIntent('What do I have in two days','2028-02-28')).toEqual({kind:'day',day:'2028-03-01'});
  for(const s of ['Add task in 2 weeks','Move my plan in two weeks','What do I have for lunch','Show my week'])expect(datedOverviewIntent(s,today)).toBeNull();
 });
 it('recognizes the broad due-today request without capturing task creation or card-specific queries',()=>{
  for(const text of ["What's due today?","What’s still due today?","What do I still have to do today","Show outstanding work today"])expect(datedOverviewIntent(text,today)).toEqual({kind:'day',day:today,outstanding:true});
  for(const text of ["List projects due today","Add my task due today","Which deadlines are overdue?","What's left today?"])expect(datedOverviewIntent(text,today)).toBeNull();
 });
 it('places pending work, fixed time, and recorded outcomes in distinct groups',()=>{
  const cards=[{...plan,dueDate:today}, {...plan,id:'past',dueDate:'2026-12-22',studyPlan:undefined},{...plan,id:'done',dueDate:today,completed:true}];
  const tasks=[task('Read',today),task('Checked',today,'done'),task('Skipped',today,'skipped'),task('Tomorrow','2026-12-24')];
  const before=JSON.stringify([tasks,cards,fixed]);
  const days=weeklyOverview(tasks,cards,[fixed],today,zone);
  const data=outstandingDaySections(days[0]);
  expect(data).toMatchObject({taskCount:1,studyCount:1,deadlineCount:1});
  expect(data.work.map(r=>r.title).sort()).toEqual(['Kotlin','Practice','Read']);
  expect(data.schedule.map(r=>r.title)).toEqual(['University']);
  expect(data.recorded.map(r=>r.title)).toEqual(['Checked','Skipped']);
  expect(outstandingDaySections(days[3])).toEqual({work:[],schedule:[],recorded:[],taskCount:0,studyCount:0,deadlineCount:0});
  expect(JSON.stringify([tasks,cards,fixed])).toBe(before);
 });
 it('bounds an explicitly focused timeline day to the verified week',()=>{
  expect(weeklyOverviewContainsDate(today,today)).toBe(true);
  expect(weeklyOverviewContainsDate(today,'2026-12-29')).toBe(true);
  for(const date of ['2026-12-22','2026-12-30','2027-02-30','tomorrow',''])expect(weeklyOverviewContainsDate(today,date)).toBe(false);
 });
 it('includes only exact seven profile days, unlinked study, recurring protected windows and deadlines without mutation',()=>{
  const tasks=[task('Read',today),task('Checked',today,'done'),task('Skipped',today,'skipped'),task('Yesterday','2026-12-22'),task('Next week','2026-12-30')];
  const before=JSON.stringify([tasks,plan,fixed]);
  const week=weeklyOverview(tasks,[plan],[fixed],today,zone);
  expect(week.map(d=>d.day)).toEqual(['2026-12-23','2026-12-24','2026-12-25','2026-12-26','2026-12-27','2026-12-28','2026-12-29']);
  expect(week[0]).toMatchObject({openTasks:1,checkedTasks:1,skippedTasks:1,studyBlocks:1,studyMinutes:30,protectedWindows:1,deadlines:0});
  expect(week[0].entries.find(e=>e.source==='personal')).toMatchObject({time:'09:00',endTime:'15:00'});
  expect(week[1]).toMatchObject({studyBlocks:1,studyMinutes:0,protectedWindows:1});
  expect(week[0].entries.find(e=>e.source==='study')).toMatchObject({linkedToAgenda:false});expect(week[1].entries.find(e=>e.source==='study')).toMatchObject({linkedToAgenda:true});
  expect(week[2].deadlines).toBe(1);expect(week[3].entries).toEqual([]);expect(week[4].entries).toEqual([]);
  expect(week[5].protectedWindows).toBe(1);expect(JSON.stringify([tasks,plan,fixed])).toBe(before);
 });
});


describe('explicit dated Timeline re-open',()=>{
 const previous={owner:'A',today:'2026-12-23',zone:'UTC',date:'2026-12-24',back:'chat' as const};
 const scope={owner:'A',today:'2026-12-24',zone:'UTC',ready:true};
 const now=new Date('2026-12-24T00:03:00Z');
 it('retains the exact selected date and return route after a verified rollover',()=>{
  expect(reopenDatedTimelineFocus(previous,scope,now)).toEqual({...previous,today:scope.today,zone:scope.zone});
  expect(reopenDatedTimelineFocus(previous,{...scope,zone:'Asia/Karachi'},now)).toEqual({...previous,today:scope.today,zone:'Asia/Karachi'});
 });
 it('refuses foreign owners, unverified/readback calendar, changed live date, and past or invalid selections',()=>{
  for(const changed of [{...scope,owner:'B'},{...scope,ready:false},{...scope,today:'2026-12-25'},{...scope,zone:'America/Los_Angeles'},{...scope,zone:'unknown'}])expect(reopenDatedTimelineFocus(previous,changed,now)).toBeNull();
  for(const date of ['2026-12-23','2026-12-30','tomorrow',''])expect(reopenDatedTimelineFocus({...previous,date},scope,now)).toBeNull();
  expect(reopenDatedTimelineFocus(previous,{owner:'A',today:previous.today,zone:previous.zone,ready:true},new Date('2026-12-23T23:59:00Z'))).toBeNull();
  expect(reopenDatedTimelineFocus(undefined,scope,now)).toBeNull();
 });
});

describe('read-only weekly workload',()=>{
 it('routes only explicit workload reads, never a schedule mutation',()=>{
  for(const text of ['Show my weekly workload','How busy is my week?', 'How much work do I have this week?', 'What is my workload this week?'])expect(weeklyWorkloadIntent(text)).toBe(true);
  for(const text of ['Plan my weekly workload','Move my workload this week','How busy is next week?', 'I have a busy week','Add a task this week'])expect(weeklyWorkloadIntent(text)).toBe(false);
 });
 it('sums only known open tasks and study; flags unknown estimates independently of deadlines, fixed time and completed rows',()=>{
  const tasks=[{...task('Known',today),duration_min:25},{...task('Unknown',today),duration_min:null},{...task('Invalid',today),duration_min:0},{...task('Finished',today,'done'),duration_min:60},{...task('Skipped',today,'skipped'),duration_min:10}];
  const cards=[{...plan,dueDate:today}];
  const before=JSON.stringify([tasks,cards,fixed]);
  const result=weeklyOverview(tasks,cards,[fixed],today,zone).map(dayWorkload);
  expect(result[0]).toEqual({day:today,taskMinutes:25,studyMinutes:30,unknownCount:2,openCount:4});
  expect(result[1]).toEqual({day:'2026-12-24',taskMinutes:0,studyMinutes:0,unknownCount:0,openCount:0});
  expect(JSON.stringify([tasks,cards,fixed])).toBe(before);
 });
});
