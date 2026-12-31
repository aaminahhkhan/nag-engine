import {describe,it,expect} from 'vitest';
import {parseChatTaskStatus,parseChatTaskStatusBatch,chatTaskStatusMatches,type HomeTaskItem} from '../src';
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

describe('explicit several-task status reports',()=>{
 it('supports distinct exact statements, mixed desired statuses and quoted shared verb',()=>{
  for(const text of ['I finished Notes; mark task Worksheet pending','I finished Notes\nMark task Worksheet pending','I finished Notes and mark task Worksheet pending','I finished "Notes" and mark task "Worksheet" pending']){
   expect(parseChatTaskStatusBatch(text)).toEqual({kind:'review',requests:[{title:'Notes',desired:'done'},{title:'Worksheet',desired:'pending'}]});
  }
  expect(parseChatTaskStatusBatch('I finished "Notes and examples", “Worksheet”, "Read chapter"')).toEqual({kind:'review',requests:['Notes and examples','Worksheet','Read chapter'].map(title=>({title,desired:'done'}))});
 });
 it('never splits a single literal title, generic yes or ordinary non-status chatter',()=>{
  for(const text of ['Mark task "Notes and mark Worksheet" done','I finished Notes and Worksheet','yes','Add task: Notes; Worksheet'])expect(parseChatTaskStatusBatch(text)).toBeNull();
 });
 it('refuses whole ambiguous, contradictory, overlong or unsupported batch',()=>{
  for(const text of ['I finished Notes; mark all tasks done','I finished Notes; I finished notes','I finished Notes; mark Notes pending','I finished Notes; maybe Worksheet','I finished project Notes; I finished Worksheet','I finished Notes; mark task Worksheet pending if needed','I finished Notes;','I finished Notes; mark task "Worksheet pending','I finished "Notes" and "Worksheet" and "Third" then delete','I finished Notes; I finished A; I finished B; I finished C; I finished D; I finished E; I finished F'])expect(parseChatTaskStatusBatch(text),text).toEqual({kind:'clarify'});
 });
});
