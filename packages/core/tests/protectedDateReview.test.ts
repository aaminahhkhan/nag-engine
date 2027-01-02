import {describe,it,expect} from 'vitest';
import {parseProtectedDateRequest,protectedDateChoices,applyProtectedDateReview} from '../src/planner/protectedDateReview';
import {agendaTimeline,protectedOccurrence,protectedTimeBlocks,unresolvedProtectedTimes,laterProtectedDay,decodeProtectedTimes,validProtectedTime,protectedDateCancelled,type ProtectedTime,privateTaskWindowCheck,creationPrivateReview,emptyMedicationStore,type ReviewedTaskCreation} from '../src';
const owner='00000000-0000-4000-8000-000000000071',zone='UTC',day='2026-12-23',date='2026-12-24',now=Date.parse(day+'T11:00:00Z');
const university:ProtectedTime={id:'uni',kind:'class',title:'University',day,time:'09:00',minutes:360,days:[1,2,3,4,5]};
const tuition:ProtectedTime={id:'tuition',kind:'work',title:'Tuition',day,time:'15:00',minutes:240,days:[1,2,3,4,5]};
const rows=[university,tuition],request={title:'University',date,action:'cancel' as const};
const seed={owner,day,zone,rows,request};
function cancel(){
 const choice=protectedDateChoices(rows,request,day,zone,now)[0];
 return applyProtectedDateReview(rows,seed,choice,owner,day,zone,now)!;
}
describe('explicit one-date class/tuition exception',()=>{
 it('parses only explicit named dates, refuses historical/ambiguous requests',()=>{
  expect(parseProtectedDateRequest('Cancel protected window: University | tomorrow',day)).toEqual(request);
  expect(parseProtectedDateRequest('University is cancelled tomorrow',day)).toEqual(request);
  expect(parseProtectedDateRequest('University is back tomorrow',day)).toEqual({...request,action:'restore'});
  expect(parseProtectedDateRequest('Restore protected window: University | 2026-12-24',day)).toEqual({...request,action:'restore'});
  for(const text of ['Cancel protected window: University','Cancel protected window: University | Friday','Cancel protected window: University | 2026-12-22','Cancel protected window: University | 2028-01-01','Cancel protected window: University | tomorrow; Tuition'])expect(parseProtectedDateRequest(text,day)).toBe('clarify');
  expect(parseProtectedDateRequest('Cancel my task',day)).toBeNull();
 });
 it('records only the exact date, preserves recurrence and all unrelated personal windows, and bypasses no unresolved-clock checks',()=>{
  const saved=cancel();expect(saved).toHaveLength(2);expect(saved[1]).toBe(tuition);
  expect(saved[0]).toEqual({...university,cancelledDates:[{date,kind:'class',fromDay:day,clock:'09:00',minutes:360,days:[1,2,3,4,5]}]});
  expect(protectedOccurrence(saved[0],zone,date)).toBeNull();expect(protectedOccurrence(saved[0],zone,'2026-12-25')).not.toBeNull();
  expect(unresolvedProtectedTimes(saved,day,zone)).toEqual([]);
  expect(protectedTimeBlocks(saved,new Date(now),zone).some(r=>r.title==='University'&&r.starts_at.startsWith(date))).toBe(false);
  expect(agendaTimeline([],[],[],day,zone,saved).filter(r=>r.source==='personal'&&r.day===date).map(r=>r.title)).toEqual(['Tuition']);
  expect(laterProtectedDay(saved,date,zone).map(r=>r.title)).toEqual(['Tuition']);
  expect(laterProtectedDay(saved,'2026-12-25',zone).map(r=>r.title)).toEqual(['University','Tuition']);
  expect(privateTaskWindowCheck(date,'11:00',30,zone,[],saved,emptyMedicationStore())).toBeNull();
  expect(privateTaskWindowCheck('2026-12-25','11:00',30,zone,[],saved,emptyMedicationStore())).toMatch(/overlaps/);
  expect(decodeProtectedTimes(JSON.stringify({version:1,entries:saved}))).toEqual(saved);
 });
 it('restores explicitly only before the original start; rejects stale, foreign, repeat, wrong weekday, ambiguous and invalid clock',()=>{
  const saved=cancel(),restore={...request,action:'restore' as const},restoreSeed={...seed,rows:saved,request:restore};
  const choice=protectedDateChoices(saved,restore,day,zone,now)[0];
  expect(applyProtectedDateReview(saved,restoreSeed,choice,owner,day,zone,now)).toEqual(rows);
  expect(protectedDateChoices(saved,request,day,zone,now)).toEqual([]);
  expect(protectedDateChoices(rows,{...request,date:day},day,zone,now)).toEqual([]);
  expect(protectedDateChoices(rows,{...request,date:'2026-12-26'},day,zone,now)).toEqual([]);
  expect(protectedDateChoices([{...university,days:undefined}],request,day,zone,now)).toEqual([]);
  expect(protectedDateChoices([{...university,kind:'rest'}],request,day,zone,now)).toHaveLength(1);
  expect(protectedDateChoices([{...university,kind:'prayer'}],request,day,zone,now)).toEqual([]);
  const original=protectedDateChoices(rows,request,day,zone,now)[0];
  for(const [o,d,z] of [['other',day,zone],[owner,date,zone],[owner,day,'Asia/Karachi']])expect(applyProtectedDateReview(rows,seed,original,o,d,z,now)).toBeNull();
  expect(applyProtectedDateReview([...rows],seed,original,owner,day,zone,now)).toBeNull();
  expect(applyProtectedDateReview(rows,seed,original,owner,day,zone,Date.parse(date+'T09:00:00Z'))).toBeNull();
  const duplicate=[...rows,{...university,id:'uni2',time:'13:00'}];expect(protectedDateChoices(duplicate,request,day,zone,now)).toHaveLength(2);
  expect(protectedDateChoices(duplicate,{...request,rowId:'uni2'},day,zone,now)).toHaveLength(1);
  const sameDayRows=[{...university,time:'12:00'},{...university,id:'uni2',time:'13:00'}],sameDay={...request,date:day},sameSeed={...seed,rows:sameDayRows,request:sameDay};
  const chosen=protectedDateChoices(sameDayRows,sameDay,day,zone,now)[0],afterStart=Date.parse(day+'T12:15:00Z');
  expect(protectedDateChoices(sameDayRows,sameDay,day,zone,afterStart)).toHaveLength(1);
  expect(applyProtectedDateReview(sameDayRows,sameSeed,chosen,owner,day,zone,afterStart)).toBeNull();
 });
 it('did not inherit an exception across a changed regular signature; overnight continuation disappears only for the cancelled occurrence',()=>{
  const saved=cancel()[0];
  expect(protectedDateCancelled({...saved,time:'10:00'},date)).toBe(false);
  expect(protectedDateCancelled({...saved,days:[2,4]},date)).toBe(false);
  expect(protectedDateCancelled({...saved,minutes:300},date)).toBe(false);
  expect(validProtectedTime({...saved,cancelledDates:[{...saved.cancelledDates![0],days:[6]}]})).toBe(false);
  const night={...university,time:'23:30',minutes:120},nightRows=[night],nightSeed={...seed,rows:nightRows},nightChoice=protectedDateChoices(nightRows,request,day,zone,now)[0];
  const skipped=applyProtectedDateReview(nightRows,nightSeed,nightChoice,owner,day,zone,now)!;
  expect(laterProtectedDay([night],'2026-12-25',zone).some(r=>r.continues)).toBe(true);
  expect(laterProtectedDay(skipped,'2026-12-25',zone).some(r=>r.continues)).toBe(false);
  const fallDay='2026-10-31',fallDate='2026-11-01',fallNow=Date.parse(fallDay+'T12:00:00Z');
  const fallRows=[{...university,day:fallDay,time:'01:30',days:[7]}],fallRequest={...request,date:fallDate};
  const removed=applyProtectedDateReview(fallRows,{...seed,day:fallDay,rows:fallRows,request:fallRequest},protectedDateChoices(fallRows,fallRequest,fallDay,zone,fallNow)[0],owner,fallDay,zone,fallNow)!;
  expect(unresolvedProtectedTimes(fallRows,fallDay,'America/New_York')).toHaveLength(1);
  expect(unresolvedProtectedTimes(removed,fallDay,'America/New_York')).toEqual([]);
  expect(protectedDateChoices(removed,{...fallRequest,action:'restore'},fallDay,'America/New_York',fallNow)).toEqual([]);
 });
 it('first-year routine collision reader ignores the exact cancelled date but protects remaining recurrence',()=>{
  const onlyThursday:ProtectedTime={...university,days:[4],day:'2027-01-07'};
  const future='2027-01-07',lateRows=[onlyThursday],lateRequest={...request,date:future},lateSeed={...seed,request:lateRequest,rows:lateRows};
  const skipped=applyProtectedDateReview(lateRows,lateSeed,protectedDateChoices(lateRows,lateRequest,day,zone,now)[0],owner,day,zone,now)!;
  const task={owner,id:'00000000-0000-4000-8000-000000000072',day,zone,task:{title:'Review notes',kind:'one_off',effort:2,important:false,duration:30,clock:'10:00',days:null,target_day:future,conflict_policy:'check'}} satisfies ReviewedTaskCreation;
  expect(creationPrivateReview(task,[],lateRows,emptyMedicationStore())?.kind).toBe('conflict');
  expect(creationPrivateReview(task,[],skipped,emptyMedicationStore())).toBeNull();
  expect(creationPrivateReview({...task,task:{...task.task,kind:'routine',days:[4]}},[],skipped,emptyMedicationStore())?.kind).toBe('conflict');
  const lastDate='2027-12-23',lastRows=[{...onlyThursday,day:lastDate}],lastRequest={...request,date:lastDate};
  const last=applyProtectedDateReview(lastRows,{...seed,rows:lastRows,request:lastRequest},protectedDateChoices(lastRows,lastRequest,day,zone,now)[0],owner,day,zone,now)!;
  const recurring={...task,task:{...task.task,kind:'routine' as const,days:[4],target_day:'2026-12-24'}};
  expect(creationPrivateReview(recurring,[],lastRows,emptyMedicationStore())?.kind).toBe('conflict');
  expect(creationPrivateReview(recurring,[],last,emptyMedicationStore())).toBeNull();
 });
});
