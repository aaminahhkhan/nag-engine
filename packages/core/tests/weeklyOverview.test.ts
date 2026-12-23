import {describe,it,expect} from 'vitest';
import {weeklyOverview,weeklyOverviewIntent,type HomeTaskItem,type ProjectCard,type ProtectedTime} from '../src';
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
 it('includes only exact seven profile days, unlinked study, recurring protected windows and deadlines without mutation',()=>{
  const tasks=[task('Read',today),task('Checked',today,'done'),task('Skipped',today,'skipped'),task('Yesterday','2026-12-22'),task('Next week','2026-12-30')];
  const before=JSON.stringify([tasks,plan,fixed]);
  const week=weeklyOverview(tasks,[plan],[fixed],today,zone);
  expect(week.map(d=>d.day)).toEqual(['2026-12-23','2026-12-24','2026-12-25','2026-12-26','2026-12-27','2026-12-28','2026-12-29']);
  expect(week[0]).toMatchObject({openTasks:1,checkedTasks:1,skippedTasks:1,studyBlocks:1,studyMinutes:30,protectedWindows:1,deadlines:0});
  expect(week[0].entries.find(e=>e.source==='personal')).toMatchObject({time:'09:00',endTime:'15:00'});
  expect(week[1]).toMatchObject({studyBlocks:1,studyMinutes:0,protectedWindows:1});
  expect(week[2].deadlines).toBe(1);expect(week[3].entries).toEqual([]);expect(week[4].entries).toEqual([]);
  expect(week[5].protectedWindows).toBe(1);expect(JSON.stringify([tasks,plan,fixed])).toBe(before);
 });
});
