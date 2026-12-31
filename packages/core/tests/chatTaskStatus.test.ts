import {describe,it,expect} from 'vitest';
import {parseChatTaskStatus,parseChatTaskStatusBatch,parseDatedChatTaskStatus,chatTaskStatusMatches,type HomeTaskItem} from '../src';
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

describe('dated task self-reports keep history distinct from today',()=>{
 const today='2026-12-23';
 const review=(title:string,day:string,desired='done')=>({kind:'review',query:{title,start:day,end:day},desired});
 it('uses exact dates and quoted literal title boundaries',()=>{
  for(const input of ['I finished Notes yesterday','Mark task Notes done yesterday','Mark task Notes yesterday done','I completed Notes on 22 December 2026','I finished Notes on 2026-12-22'])expect(parseDatedChatTaskStatus(input,today),input).toEqual(review('Notes','2026-12-22'));
  expect(parseDatedChatTaskStatus('I finished “Write report yesterday” yesterday',today)).toEqual(review('Write report yesterday','2026-12-22'));
  expect(parseDatedChatTaskStatus('Mark task "Complete done notes" done yesterday',today)).toEqual(review('Complete done notes','2026-12-22'));
  expect(parseDatedChatTaskStatus("I finished 'Notes on 2026-12-20' yesterday",today)).toEqual(review('Notes on 2026-12-20','2026-12-22'));
  expect(parseDatedChatTaskStatus("I finished 'Notes on 2026-12-20'",today)).toBeNull();
  expect(parseDatedChatTaskStatus('I did not finish Notes 2 days ago',today)).toEqual(review('Notes','2026-12-21','pending'));
  expect(parseDatedChatTaskStatus('Undo completion of Notes the day before yesterday',today)).toEqual(review('Notes','2026-12-21','pending'));
  expect(parseDatedChatTaskStatus('I finished Notes 30 days ago',today)).toEqual(review('Notes','2026-11-23'));
  expect(parseDatedChatTaskStatus('I finished Notes today',today)).toEqual({kind:'today',request:{title:'Notes',desired:'done'}});
  expect(parseDatedChatTaskStatus('Mark task Notes on 2026-12-23 pending',today)).toEqual({kind:'today',request:{title:'Notes',desired:'pending'}});
 });
 it('rejects uncertain, conflicting, too old, future or malformed dates instead of guessing today',()=>{
  for(const input of ['I finished Notes on 2026-02-30','I finished Notes on Monday','I finished Notes yesterday if needed','I finished Notes yesterday tomorrow','I finished "Notes yesterday','I finished all tasks yesterday','I finished Notes 0 days ago','I finished project Notes yesterday','I finished Notes yesterday; delete all'])expect(parseDatedChatTaskStatus(input,today),input).toEqual({kind:'clarify'});
  for(const input of ['I finished Notes 31 days ago','I finished Notes tomorrow','I finished Notes on 2027-01-01','I finished Notes on 2025-01-01'])expect(parseDatedChatTaskStatus(input,today),input).toEqual({kind:'outside'});
  for(const input of ['I finished "Notes yesterday"','Mark task “Notes tomorrow” done','I finished Tomorrow worksheet','I finished Notes','Did I finish Notes yesterday?'])expect(parseDatedChatTaskStatus(input,today),input).toBeNull();
  expect(parseChatTaskStatusBatch('I finished Notes yesterday; mark task Worksheet pending')).toEqual({kind:'clarify'});
  expect(parseChatTaskStatusBatch('I finished "Notes yesterday"; mark task Worksheet pending')).toMatchObject({kind:'review'});
 });
});
