import {describe,it,expect} from 'vitest';
import {monthPlanIntent,monthPlanDays,type HomeTaskItem,type ProjectCard,type ProtectedTime,type LaterAgendaRow} from '../src';
const today='2026-12-23',zone='Asia/Karachi',far='2027-01-03';
const task:HomeTaskItem={id:'task',task_id:'task',title:'Near task',kind:'routine',effort:2,important:false,occurrence_date:today,status:'done',xp_awarded:0,coins_awarded:0};
const later:LaterAgendaRow={id:'later',task_id:'later',title:'Far start',day:far,effort:2,important:false,minutes:null,status:'pending',clock:null,at:null};
const card:ProjectCard={id:'exam',kind:'exam',title:'Cedar exam',dueDate:far,nextStep:'Read',progress:[],checkInOn:far,studyPlan:{targetMinutes:30,sessions:[{id:'study',day:far,topic:'Read',minutes:30,complete:false,onAgenda:false}]}};
const protectedTime:ProtectedTime={id:'class',title:'Tuition',kind:'work',day:far,time:'17:00',minutes:60};
describe('30-day saved-date overview',()=>{
 it('recognizes exact broad reads, leaving card-specific and action commands unchanged',()=>{
  for(const text of ["What's on my plate over the next 30 days?","Show my saved plan for the next 30 days","What do I have in the next thirty days?","Open my agenda next 30 days"])expect(monthPlanIntent(text)).toBe(true);
  for(const text of ['Show my study next 30 days','Add tasks for the next 30 days','Plan my next 30 days','What can I do in 30 days','Show my week','Show my saved plan for next month','Show my plan for the next 300 days'])expect(monthPlanIntent(text)).toBe(false);
 });
 it('counts 30 exact dates, separate sources and excludes outside/archived records without altering inputs',()=>{
  const inputs=[[task,task,{...task,id:'out',occurrence_date:'2027-01-22'}],[later,later,{...later,id:'out',day:'2027-01-22'}],[card,{...card,id:'closed',archived:{day:today,zone}}],[protectedTime]] as const;
  const before=JSON.stringify(inputs),rows=monthPlanDays(today,zone,...inputs)!;
  expect(rows).toHaveLength(30);expect(rows[0]).toMatchObject({day:today,near:true,tasks:1});expect(rows[6].near).toBe(true);expect(rows[7].near).toBe(false);
  expect(rows[11]).toEqual({day:far,near:false,tasks:1,study:1,deadlines:1,checkIns:1,protected:1,unresolvedProtected:0});
  expect(rows.at(-1)?.day).toBe('2027-01-21');expect(JSON.stringify(inputs)).toBe(before);
 });
 it('distinguishes unavailable later data from a verified zero and validates calendar',()=>{
  expect(monthPlanDays(today,zone,[task],null,[card],[protectedTime])?.[11]).toMatchObject({tasks:null,study:1,protected:1});
  expect(monthPlanDays(today,zone,[task],[],[],[])?.[11]).toMatchObject({tasks:0,study:0,protected:0});
  expect(monthPlanDays(today,'invalid',[],[],[],[])).toBeNull();
  expect(monthPlanDays('2026-02-30',zone,[],[],[],[])).toBeNull();
 });
});
