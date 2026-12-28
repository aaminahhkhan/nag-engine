import {describe,it,expect} from 'vitest';
import {filterAgendaTasks,taskMissingPlanDetails} from '../src/planner/agendaTaskFilter';
import {type HomeTaskItem} from '../src/home/taskOrdering';
const task=(id:string,title:string,status:HomeTaskItem['status']):HomeTaskItem=>({id,task_id:id,title,effort:1,important:false,occurrence_date:'2026-12-24',status,xp_awarded:0,coins_awarded:0});
const tasks=[task('1','Grade 10 Physics test','pending'),task('2','Read software notes','pending'),task('3','Grade 10 answer key','done'),task('4','Old skipped task','skipped')];
describe('view-only Agenda task filtering',()=>{
 it('keeps every canonical record and original urgency order by default',()=>{const view=filterAgendaTasks(tasks,'all','');expect(view).toEqual(tasks);expect(view[0]).toBe(tasks[0]);expect(view).not.toBe(tasks);});
 it('matches actual titles with case, spacing and word boundaries independent of status',()=>{expect(filterAgendaTasks(tasks,'all',' grade 10 ')).toEqual([tasks[0],tasks[2]]);expect(filterAgendaTasks(tasks,'pending','PHYSICS grade')).toEqual([tasks[0]]);expect(filterAgendaTasks(tasks,'done','physics')).toEqual([]);expect(filterAgendaTasks(tasks,'skipped','')).toEqual([tasks[3]]);});
 it('filters actual metadata while keeping status, search, order and identity',()=>{
   const list=[{...tasks[0],important:true,effort:4,duration_min:25},{...tasks[1],duration_min:null},{...tasks[2],duration_min:15,important:true},{...tasks[3],duration_min:null},{...task('5','Clock missing','pending'),duration_min:30,schedule_time:'09:00'}];
   expect(filterAgendaTasks(list,'all','','important')).toEqual([list[0],list[2]]);
   expect(filterAgendaTasks(list,'pending','','short')).toEqual([list[0]]);
   expect(filterAgendaTasks(list,'pending','notes','light')).toEqual([list[1]]);
   expect(filterAgendaTasks(list,'all','','needs-details')).toEqual([list[1],list[4]]);
   expect(filterAgendaTasks(list,'done','','needs-details')).toEqual([]);
   expect(filterAgendaTasks(list,'all','','short')[0]).toBe(list[0]);
 });
 it('does not classify out-of-range or fractional estimates as known',()=>{
   for(const duration_min of [null,undefined,NaN,Infinity,0,-5,1.5,1441])expect(taskMissingPlanDetails({duration_min}).duration).toBe(true);
   expect(taskMissingPlanDetails({duration_min:25,schedule_time:'09:00'})).toEqual({duration:false,clock:true});
   expect(taskMissingPlanDetails({duration_min:25,schedule_time:'09:00',scheduled_at:'2026-12-24T04:00:00Z'})).toEqual({duration:false,clock:false});
 });
 it('handles Unicode and does not mutate the full list',()=>{const extra=task('5','Ｒｅｖｉｓｉｏｎ','pending');expect(filterAgendaTasks([...tasks,extra],'all','revision')).toEqual([extra]);expect(tasks).toHaveLength(4);});
});
