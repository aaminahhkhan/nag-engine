import {describe,it,expect} from 'vitest';
import {filterAgendaTasks} from '../src/planner/agendaTaskFilter';
import {type HomeTaskItem} from '../src/home/taskOrdering';
const task=(id:string,title:string,status:HomeTaskItem['status']):HomeTaskItem=>({id,task_id:id,title,effort:1,important:false,occurrence_date:'2026-12-24',status,xp_awarded:0,coins_awarded:0});
const tasks=[task('1','Grade 10 Physics test','pending'),task('2','Read software notes','pending'),task('3','Grade 10 answer key','done'),task('4','Old skipped task','skipped')];
describe('view-only Agenda task filtering',()=>{
 it('keeps every canonical record and original urgency order by default',()=>{const view=filterAgendaTasks(tasks,'all','');expect(view).toEqual(tasks);expect(view[0]).toBe(tasks[0]);expect(view).not.toBe(tasks);});
 it('matches actual titles with case, spacing and word boundaries independent of status',()=>{expect(filterAgendaTasks(tasks,'all',' grade 10 ')).toEqual([tasks[0],tasks[2]]);expect(filterAgendaTasks(tasks,'pending','PHYSICS grade')).toEqual([tasks[0]]);expect(filterAgendaTasks(tasks,'done','physics')).toEqual([]);expect(filterAgendaTasks(tasks,'skipped','')).toEqual([tasks[3]]);});
 it('handles Unicode and does not mutate the full list',()=>{const extra=task('5','Ｒｅｖｉｓｉｏｎ','pending');expect(filterAgendaTasks([...tasks,extra],'all','revision')).toEqual([extra]);expect(tasks).toHaveLength(4);});
});
