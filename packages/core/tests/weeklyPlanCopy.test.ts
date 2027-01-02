import {describe,it,expect} from 'vitest';
import {weeklyOverview,weeklyPlanCopy,type WeeklyOverviewEntry,type HomeTaskItem,type ProjectCard,type ProtectedTime} from '../src';
const today='2026-12-23',zone='Asia/Karachi';
const task:HomeTaskItem={id:'one',task_id:'task-a',title:'Read\nPretend\u202e',kind:'one_off',effort:2,important:false,occurrence_date:today,status:'done',xp_awarded:0,coins_awarded:0,duration_min:25};
const card:ProjectCard={id:'card-a',kind:'project',title:'Report',dueDate:'2026-12-25',checkInOn:'2026-12-24',nextStep:'Not in file',progress:[],studyPlan:{targetMinutes:30,sessions:[{id:'study-a',day:today,topic:'Review',minutes:30,complete:false,onAgenda:false}]}};
const fixed:ProtectedTime={id:'fixed',kind:'class',title:'Private class title',day:today,time:'09:00',minutes:60};
function fixture(){
 const days=weeklyOverview([task],[card],[fixed],today,zone);
 const base:WeeklyOverviewEntry={key:'private',source:'private-reminder',day:today,title:'Sensitive dose',detail:'Private detail',time:'12:00',status:'info'};
 days[0].entries.push(base,{...base,key:'prayer',source:'prayer',title:'Private prayer'});
 return days;
}
describe('private saved plan text copy',()=>{
 it('copies exact rows and status without leaking private reminders, prayer, follow-up or internal keys',()=>{
  const days=fixture(),original=JSON.stringify(days),copy=weeklyPlanCopy(days,zone,{includeProtected:false})!;
  expect(copy.filename).toBe('lifequest-plan-2026-12-23-to-2026-12-29.txt');expect(copy.count).toBe(3);
  expect(copy.text).toContain('Read Pretend · Checked · 25 min');expect(copy.text).toContain('Cards only');expect(copy.text).toContain('Deadline: Report');expect(copy.text).toContain(zone);
  for(const value of ['Sensitive dose','Private class title','Private prayer','task-a','card-a','Not in file','\u202e'])expect(copy.text).not.toContain(value);
  expect(JSON.stringify(days)).toBe(original);
 });
 it('allows only explicit inclusion of fixed titles and selected valid date',()=>{
  const days=fixture(),copy=weeklyPlanCopy(days,zone,{day:today,includeProtected:true})!;
  expect(copy.count).toBe(3);expect(copy.filename).toBe('lifequest-plan-2026-12-23.txt');expect(copy.text).toContain('09:00–10:00 · Protected time: Private class title');
  expect(copy.text).not.toContain('2026-12-25');expect(copy.text).not.toContain('Sensitive dose');
  const empty=weeklyPlanCopy(days,zone,{day:'2026-12-29',includeProtected:false})!;expect(empty.count).toBe(0);expect(empty.text).toContain('No included saved entries');
 });
 it('rejects incomplete, nonconsecutive, stale/foreign-row or oversized input rather than partially export',()=>{
  const days=fixture();expect(weeklyPlanCopy(days.slice(0,6),zone,{includeProtected:false})).toBeNull();
  expect(weeklyPlanCopy(days,'bad/zone',{includeProtected:false})).toBeNull();expect(weeklyPlanCopy(days,zone,{day:'2026-12-30',includeProtected:false})).toBeNull();
  expect(weeklyPlanCopy([...days.slice(0,6),days[5]],zone,{includeProtected:false})).toBeNull();
  days[0].entries.push({...days[0].entries[0]});expect(weeklyPlanCopy(days,zone,{includeProtected:false})).toBeNull();days[0].entries.pop();
  days[0].entries.push({...days[0].entries[0],key:'mixed-day',day:'2026-12-25'});expect(weeklyPlanCopy(days,zone,{includeProtected:false})).toBeNull();days[0].entries.pop();
  days[0].entries[0].title='p'.repeat(500001);expect(weeklyPlanCopy(days,zone,{includeProtected:true})).toBeNull();
 });
});
