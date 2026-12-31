import {describe,it,expect} from 'vitest';
import {parseChatRoutineEdit} from '../src/planner/chatRoutineEdit';
import {parseOneOffTaskEditRequest,parseTaskMoveRequest} from '../src/planner/taskMove';
import {parseChatTaskStatus,chatTaskStatusMatches} from '../src/planner/chatTaskStatus';
import {interpretPlannerMessage} from '../src/planner/chatIntent';
import type {HomeTaskItem} from '../src/home/taskOrdering';
describe('exact names of authored tasks across the reviewed lifecycle',()=>{
 const routine='Cedar weekend review',task='Cedar weekly report',literal='Prepare at 7, Friday notes, important';
 it('matches the ordinary saved deliverable names without asking for unnecessary quotes',()=>{
  expect(parseChatRoutineEdit('Edit routine: '+routine)).toEqual({kind:'review',request:{title:routine,proposal:{}}});
  expect(parseChatRoutineEdit('Change routine: '+routine+' to every Monday and Wednesday')).toEqual({kind:'review',request:{title:routine,proposal:{days:[1,3]}}});
  expect(parseOneOffTaskEditRequest('Edit task: '+task)).toEqual({title:task,reviewKind:'edit'});
  expect(parseTaskMoveRequest('Move '+task)).toEqual({title:task});
  expect(parseTaskMoveRequest('Move '+task+' to tomorrow at 6 pm')).toEqual({title:task,day:'tomorrow',time:'18:00'});
  expect(parseOneOffTaskEditRequest('Rename task '+task+' to Cedar Friday report')).toEqual({title:task,editTitle:'Cedar Friday report',reviewKind:'edit'});
 });
 it('keeps an entire literal name separate from explicit proposal and rename target',()=>{
  for(const [l,r] of [['"','"'],['“','”']]){
   expect(parseChatRoutineEdit('Edit routine: '+l+literal+r)).toMatchObject({kind:'review',request:{title:literal}});
   expect(parseChatRoutineEdit('Change routine: '+l+literal+r+' to 7 pm')).toMatchObject({kind:'review',request:{title:literal,proposal:{clock:'19:00'}}});
   expect(parseTaskMoveRequest('Move '+l+literal+r+' to tomorrow at 6 pm')).toEqual({title:literal,day:'tomorrow',time:'18:00'});
   expect(parseTaskMoveRequest('Move '+l+literal+r)).toEqual({title:literal});
   expect(parseOneOffTaskEditRequest('Rename task '+l+literal+r+' to '+l+'Learn to plan'+r)).toEqual({title:literal,editTitle:'Learn to plan',reviewKind:'edit'});
   expect(parseOneOffTaskEditRequest('Rename task Cedar weekly report to '+l+'Learn to plan'+r)).toMatchObject({title:task,editTitle:'Learn to plan'});
   expect(parseChatTaskStatus('Mark task '+l+literal+r+' done')).toEqual({title:literal,desired:'done'});
   expect(parseChatTaskStatus('Undo completion of '+l+literal+r)).toEqual({title:literal,desired:'pending'});
  }
 });
 it('refuses malformed, mixed and partial quotes and unresolved schedule clauses',()=>{
  for(const bad of ['"Cedar weekly report','“Cedar weekly report"','"Cedar weekly report" extra','Cedar next Monday review','Cedar report if free','Cedar report at 7','Cedar report every Monday']){
   expect(parseChatRoutineEdit('Edit routine: '+bad),bad).toEqual({kind:'clarify'});
   expect(parseOneOffTaskEditRequest('Edit task: '+bad),bad).toBe('clarify');
   expect(parseTaskMoveRequest('Move '+bad),bad).toBeNull();
  }
  for(const bad of ['Move "Friday notes at 7 to tomorrow at 6 pm','Move "Friday notes at 7" extra to tomorrow at 6 pm','Move “Friday notes at 7" to tomorrow at 6 pm','Move Cedar weekly report to next Friday at 6 pm','Move Cedar weekly report to tomorrow at 6','Move Cedar report if free to tomorrow at 6 pm'])expect(parseTaskMoveRequest(bad),bad).toBeNull();
  expect(interpretPlannerMessage('Move Cedar report at 7')).toEqual({kind:'clarify',reason:'move_clock'});
  for(const bad of ['Mark task "Friday notes done','Mark task “Friday notes" done','Mark task "Friday notes" extra done','Undo completion of "Friday notes','Mark task Friday notes; delete done'])expect(parseChatTaskStatus(bad),bad).toBeNull();
 });
 it('preserves balanced interior quotes in an ordinary editor name',()=>{
  expect(parseTaskMoveRequest('Move Read "chapter" to tomorrow')).toEqual({title:'Read "chapter"',day:'tomorrow'});
  expect(parseOneOffTaskEditRequest('Edit task: Read "chapter"')).toEqual({title:'Read "chapter"',reviewKind:'edit'});
  expect(parseChatTaskStatus('Mark Read "chapter" done')).toEqual({title:'Read "chapter"',desired:'done'});
  expect(parseChatTaskStatus('Mark Read “chapter" done')).toBeNull();
 });
 it('does not strip genuine saved quotation characters when matching status',()=>{
  const row=(id:string,title:string):HomeTaskItem=>({id,task_id:id,title,occurrence_date:'2026-12-23',status:'pending',effort:2,important:false,xp_awarded:0,coins_awarded:0});
  const request=parseChatTaskStatus('Mark "Friday notes" done')!;
  expect(chatTaskStatusMatches([row('a','Friday notes'),row('b','"Friday notes"')],request,'2026-12-23').map(x=>x.id)).toEqual(['a']);
 });
});
