import {describe,it,expect} from 'vitest';
import {parseChatTaskStatus,chatTaskStatusMatches,type HomeTaskItem} from '../src';
describe('confirmed chat task status',()=>{
 it('recognizes exact completion/undo phrases but never a generic yes, bulk or negation',()=>{
  expect(parseChatTaskStatus('Mark “Grade 10 test” done')).toEqual({title:'Grade 10 test',desired:'done'});
  expect(parseChatTaskStatus('I finished notes.')).toEqual({title:'notes',desired:'done'});
  expect(parseChatTaskStatus('Undo completion of Notes')).toEqual({title:'Notes',desired:'pending'});
  for(const s of ['yes','mark all tasks done','mark everything done','I did not finish notes','do not mark notes done'])expect(parseChatTaskStatus(s)).toBeNull();
 });
 it('only matches today’s exact names, allows selecting duplicates, and excludes skipped',()=>{
  const task=(id:string,date:string,title:string,status:HomeTaskItem['status']):HomeTaskItem=>({id,task_id:id,title,occurrence_date:date,status,effort:2,important:false,xp_awarded:0,coins_awarded:0});
  const tasks=[task('a','2026-12-23','Notes','pending'),task('b','2026-12-23','Notes','done'),task('c','2026-12-24','Notes','pending'),task('d','2026-12-23','Other notes','pending'),task('e','2026-12-23','Notes','skipped')];
  expect(chatTaskStatusMatches(tasks,{title:'notes',desired:'done'},'2026-12-23').map(t=>t.id)).toEqual(['a','b']);
 });
});
