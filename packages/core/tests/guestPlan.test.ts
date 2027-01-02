import{describe,expect,it}from'vitest';import{createGuestPlanTask,decodeGuestPlan,removeGuestTask,toggleGuestTask,upsertGuestTask}from'../src';
const owner='00000000-0000-4000-8000-000000000061',id='00000000-0000-4000-8000-000000000062',input={title:'  Prepare exam  ',kind:'routine' as const,effort:3,important:true,scheduleTime:'19:30',durationMinutes:45,routineDays:[5,1,5],occurrenceDate:'2026-12-23'};
describe('local guest plan',()=>{it('round-trips without fabricated rewards or an account dependency',()=>{const task=createGuestPlanTask(input,id,'2026-12-23T08:00:00Z'),store=upsertGuestTask(decodeGuestPlan(null,owner),task);expect(decodeGuestPlan(JSON.stringify(store),owner)).toEqual(store);expect(task.routineDays).toEqual([1,5]);expect(task.title).toBe('Prepare exam');expect('xp_awarded'in task).toBe(false);expect('coins_awarded'in task).toBe(false);expect('trust'in task).toBe(false);expect(toggleGuestTask(store,id).tasks[0].completed).toBe(true);expect(removeGuestTask(store,id).tasks).toEqual([])});it('isolates identities and rejects malformed or duplicated data',()=>{const task=createGuestPlanTask(input,id,'2026-12-23T08:00:00Z'),raw=JSON.stringify(upsertGuestTask(decodeGuestPlan(null,owner),task));expect(()=>decodeGuestPlan(raw,'00000000-0000-4000-8000-000000000099')).toThrow(/another guest/);expect(()=>decodeGuestPlan(JSON.stringify({...JSON.parse(raw),tasks:[task,task]}),owner)).toThrow(/duplicate/);expect(()=>decodeGuestPlan('{"version":1}',owner)).toThrow(/damaged/)})});

import {guestTaskCompletedOn,guestCanToggle,guestNextRoutineDate,toggleGuestTaskOnDay,editGuestTask,makeGuestImportReview,beginGuestImport,confirmGuestImport,reopenGuestImport,guestImportPayload,verifiedGuestImportReceipt} from '../src';
const account='00000000-0000-4000-8000-000000000071',another='00000000-0000-4000-8000-000000000072',serverTask='00000000-0000-4000-8000-000000000073';
describe('date-aware guest routines and lossless reviewed imports',()=>{
 const routine=createGuestPlanTask({...input,routineDays:[3,4],occurrenceDate:'2026-12-23'},id,'2026-12-23T08:00:00Z');
 const start=upsertGuestTask(decodeGuestPlan(null,owner),routine);
 it('marks only actual selected days and resets the next day without inventing legacy dates',()=>{
  const first=toggleGuestTaskOnDay(start,id,'2026-12-23');
  expect(guestTaskCompletedOn(first.tasks[0],'2026-12-23')).toBe(true);
  expect(guestTaskCompletedOn(first.tasks[0],'2026-12-24')).toBe(false);
  expect(guestCanToggle(first.tasks[0],'2026-12-25')).toBe(false);
  expect(guestNextRoutineDate(first.tasks[0],'2026-12-25')).toBe('2026-12-30');
  expect(()=>toggleGuestTaskOnDay(first,id,'2026-12-25')).toThrow();
  const second=toggleGuestTaskOnDay(first,id,'2026-12-24');
  expect(second.tasks[0].completedDays).toEqual(['2026-12-23','2026-12-24']);
  expect(toggleGuestTaskOnDay(second,id,'2026-12-24').tasks[0].completedDays).toEqual(['2026-12-23']);
  const legacy={...routine,completed:true};delete legacy.completedDays;
  expect(guestTaskCompletedOn(legacy,'2026-12-23')).toBe(false);
  expect(toggleGuestTaskOnDay(upsertGuestTask(start,legacy),id,'2026-12-23').tasks[0]).toMatchObject({completed:true,completedDays:['2026-12-23']});
 });
 it('keeps history on edit and rejects stale review or future completion',()=>{
  const marked=toggleGuestTaskOnDay(start,id,'2026-12-23');
  const edited=editGuestTask(marked,marked.tasks[0],{...input,kind:'routine',routineDays:[4],occurrenceDate:'2026-12-23',title:'Revised routine'});
  expect(edited.tasks[0].completedDays).toEqual(['2026-12-23']);
  expect(()=>editGuestTask(edited,marked.tasks[0],input)).toThrow(/changed/);
  expect(()=>editGuestTask(marked,marked.tasks[0],{...input,kind:'one_off'})).toThrow(/recorded/);
  const future=createGuestPlanTask({...input,kind:'one_off',occurrenceDate:'2026-12-24'},id,'2026-12-23T08:00:00Z');
  const local=upsertGuestTask(decodeGuestPlan(null,owner),future);
  expect(()=>toggleGuestTaskOnDay(local,id,'2026-12-23')).toThrow();
  const checked=toggleGuestTaskOnDay(local,id,'2026-12-24');expect(checked.tasks[0].completedOn).toBe('2026-12-24');
  expect(toggleGuestTaskOnDay(checked,id,'2026-12-24').tasks[0].completedOn).toBeUndefined();
 });
 it('keeps an exact account-bound pending review, confirms only the matching receipt, preserves original local archive',()=>{
  const old=createGuestPlanTask({...input,kind:'one_off',occurrenceDate:'2026-12-23'},id,'2026-12-23T08:00:00Z');
  const checked=toggleGuestTaskOnDay(upsertGuestTask(decodeGuestPlan(null,owner),old),id,'2026-12-23');
  const review=makeGuestImportReview(checked.tasks[0],account,'2026-12-24','Asia/Karachi');
  expect(review.targetDate).toBe('2026-12-24');
  const pending=beginGuestImport(checked,review);
  expect(decodeGuestPlan(JSON.stringify(pending),owner)).toEqual(pending);
  expect(beginGuestImport(pending,review)).toBe(pending);
  expect(()=>beginGuestImport(pending,{...review,accountId:another})).toThrow(/different/);
  expect(()=>removeGuestTask(pending,id)).toThrow(/pending|recover/);
  expect(()=>toggleGuestTaskOnDay(pending,id,'2026-12-24')).toThrow(/pending/);
  const receipt={owner_id:account,import_id:id,task_id:serverTask,occurrence_id:null,request:guestImportPayload(review),imported:true};
  expect(verifiedGuestImportReceipt(receipt,review)).toBe(true);
  expect(verifiedGuestImportReceipt({...receipt,owner_id:another},review)).toBe(false);
  expect(verifiedGuestImportReceipt({...receipt,request:{...receipt.request,title:'Other'}},review)).toBe(false);
  expect(verifiedGuestImportReceipt({},review)).toBe(false);
  const archived=confirmGuestImport(pending,review,'2026-12-24T09:30:00Z');
  expect(archived.tasks).toEqual([]);expect(archived.pendingImports).toEqual([]);
  expect(archived.importArchive?.[0]).toMatchObject({task:{completed:true,completedOn:'2026-12-23',occurrenceDate:'2026-12-23'},targetDate:'2026-12-24'});
  expect(decodeGuestPlan(JSON.stringify(archived),owner)).toEqual(archived);
  expect(reopenGuestImport(pending,review).tasks).toEqual(checked.tasks);
 });
});

import {reviewGuestTiming} from '../src';
describe('guest wall-clock overlap review',()=>{
 const make=(n:number,overrides:Partial<Parameters<typeof createGuestPlanTask>[0]>)=>createGuestPlanTask({...input,...overrides} as Parameters<typeof createGuestPlanTask>[0],'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),'2026-12-23T08:00:00Z');
 const next={...input,kind:'one_off' as const,occurrenceDate:'2026-12-24',scheduleTime:'00:15',durationMinutes:45};
 it('checks actual dates, overnight intervals, and touching boundaries',()=>{
  const overnight=make(100,{kind:'one_off',occurrenceDate:'2026-12-23',scheduleTime:'23:45',durationMinutes:60});
  const touching=make(101,{kind:'one_off',occurrenceDate:'2026-12-24',scheduleTime:'01:00',durationMinutes:30});
  const unrelated=make(102,{kind:'one_off',occurrenceDate:'2026-12-25',scheduleTime:'00:15',durationMinutes:45});
  const r=reviewGuestTiming([overnight,touching,unrelated],next,'2026-12-23');
  expect(r.overlaps).toEqual([{day:'2026-12-24',otherId:overnight.id,otherTitle:overnight.title,otherDay:'2026-12-23',otherTime:'23:45',otherMinutes:60}]);
  expect(reviewGuestTiming([overnight,touching],next,'2026-12-23',overnight.id).overlaps).toEqual([]);
 });
 it('checks selected routine occurrences and does not infer unknown length or completed work',()=>{
  const planned=make(103,{kind:'routine',routineDays:[4],occurrenceDate:'2026-12-23',scheduleTime:'00:30',durationMinutes:25});
  const unknown=make(104,{kind:'one_off',occurrenceDate:'2026-12-24',scheduleTime:'00:30',durationMinutes:null});
  const marked={...make(105,{kind:'one_off',occurrenceDate:'2026-12-24',scheduleTime:'00:30',durationMinutes:20}),completed:true,completedOn:'2026-12-24'};
  const candidate={...next,kind:'routine' as const,routineDays:[4],occurrenceDate:'2026-12-23'};
  const r=reviewGuestTiming([planned,unknown,marked],candidate,'2026-12-23');
  expect(r.start).toBe('2026-12-23');expect(r.end).toBe('2026-12-29');expect(r.overlaps.map(x=>x.otherId)).toEqual([planned.id]);expect(r.unknown).toBe(1);
  expect(reviewGuestTiming([planned],{...candidate,durationMinutes:null},'2026-12-23').overlaps).toEqual([]);
  expect(reviewGuestTiming([{...planned,durationMinutes:30}],candidate,'2026-12-23').signature).not.toBe(reviewGuestTiming([planned],candidate,'2026-12-23').signature);
  expect(reviewGuestTiming([planned],candidate,'2026-12-24').signature).not.toBe(reviewGuestTiming([planned],candidate,'2026-12-23').signature);
 });
});
