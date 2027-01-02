import {describe,it,expect} from 'vitest';
import {applyProtectedDateReview,protectedDateChoices,type ProtectedDateRequest} from '../src/planner/protectedDateReview';
import {agendaTimeline,computeProtectedReminderPlan,decodeProtectedTimes,diffProtectedReminders,laterProtectedDay,protectedClockForDate,protectedDateCancelled,privateTaskWindowCheck,emptyMedicationStore,resolveProtectedReminder,validProtectedTime,type ProtectedTime,type DateAdjustableProtectedKind} from '../src';
const owner='fictional-owner',zone='UTC',day='2026-12-23',date='2026-12-24',later='2026-12-25',now=Date.parse(day+'T11:00Z');
const settings={enabled:true,timeZone:zone};
const kinds=['meal','hydration','rest','sleep','appointment','travel','work','class'] as const;
const window=(kind:DateAdjustableProtectedKind):ProtectedTime=>({id:kind,title:'Private '+kind,kind,day,time:'13:00',minutes:30,days:[3,4,5],...(kind==='meal'||kind==='hydration'?{reminderEnabled:true}:{})});
const action=(rows:ProtectedTime[],title:string,action:ProtectedDateRequest['action'],clock?:string)=>{
 const request={title,date,action,...(clock?{clock}:{})};const seed={owner,day,zone,rows,request};
 const choices=protectedDateChoices(rows,request,day,zone,now);expect(choices).toHaveLength(1);
 const result=applyProtectedDateReview(rows,seed,choices[0],owner,day,zone,now);expect(result).not.toBeNull();return result!;
};
describe('one-date protected life windows',()=>{
 it.each(kinds)('moves, cancels, restores and resets only the selected %s occurrence',kind=>{
  const row=window(kind),other=window(kind==='rest'?'travel':'rest'),base=[row,other];
  const moved=action(base,row.title,'move','14:30');
  expect(moved[1]).toBe(other);expect(protectedClockForDate(moved[0],date)).toBe('14:30');expect(protectedClockForDate(moved[0],later)).toBe('13:00');
  expect(agendaTimeline([],[],[],day,zone,moved).find(r=>r.day===date&&r.title===row.title)).toMatchObject({time:'14:30',duration:30});
  expect(laterProtectedDay(moved,date,zone).find(r=>r.title===row.title)?.startsAt).toBe(date+'T14:30:00.000Z');
  expect(decodeProtectedTimes(JSON.stringify({version:1,entries:moved}))).toEqual(moved);
  expect(privateTaskWindowCheck(date,'14:30',15,zone,[],moved,emptyMedicationStore())).toMatch(/overlaps/);
  const cancelled=action(moved,row.title,'cancel');
  expect(protectedDateCancelled(cancelled[0],date)).toBe(true);expect(protectedDateCancelled(cancelled[0],later)).toBe(false);
  expect(privateTaskWindowCheck(date,'14:30',15,zone,[],cancelled,emptyMedicationStore())).toBeNull();
  expect(laterProtectedDay(cancelled,date,zone).some(r=>r.title===row.title)).toBe(false);
  expect(action(cancelled,row.title,'restore')).toEqual(moved);
  expect(action(moved,row.title,'restore-time')).toEqual(base);
 });
 it.each(['meal','hydration'] as const)('reconciles exact %s alarm clock, quiet hours, cancellation and stale tray receipt',kind=>{
  const row=window(kind),base=[row],first=computeProtectedReminderPlan(base,owner,new Date(now),settings).items;
  const old=first.find(v=>v.target.day===date)!,moved=action(base,row.title,'move','14:30'),project=computeProtectedReminderPlan(moved,owner,new Date(now),settings).items,next=project.find(v=>v.target.day===date)!;
  expect(next.at.toISOString()).toBe(date+'T14:30:00.000Z');expect(project.find(v=>v.target.day===later)).toEqual(first.find(v=>v.target.day===later));
  expect(diffProtectedReminders(first.map(v=>v.id),project)).toEqual({cancel:[old.id],schedule:[next]});
  expect(resolveProtectedReminder(moved,old.target,owner,zone,new Date(old.target.atMs+1000))).toBeNull();
  expect(resolveProtectedReminder(moved,next.target,owner,zone,new Date(next.target.atMs+1000))).toEqual(moved[0]);
  expect(computeProtectedReminderPlan(moved,owner,new Date(now),{...settings,quietStart:'14:00',quietEnd:'15:00'}).quietCount).toBe(1);
  const cancelled=action(moved,row.title,'cancel'),remaining=computeProtectedReminderPlan(cancelled,owner,new Date(now),settings).items;
  expect(diffProtectedReminders(project.map(v=>v.id),remaining)).toEqual({cancel:[next.id],schedule:[]});
  expect(resolveProtectedReminder(cancelled,next.target,owner,zone,new Date(next.target.atMs+1000))).toBeNull();
  expect(computeProtectedReminderPlan(action(cancelled,row.title,'restore'),owner,new Date(now),settings).items).toEqual(project);
  expect(computeProtectedReminderPlan([{...moved[0],reminderEnabled:false}],owner,new Date(now),settings).items).toEqual([]);
 });
 it('refuses unrelated categories and changed series signature',()=>{
  const row=window('rest'),request={title:row.title,date,action:'cancel' as const};
  expect(protectedDateChoices([{...row,days:undefined}],request,day,zone,now)).toEqual([]);
  const moved=action([row],row.title,'move','14:30')[0];expect(protectedClockForDate({...moved,time:'12:00'},date)).toBe('12:00');
  expect(validProtectedTime({...moved,rescheduledDates:[{...moved.rescheduledDates![0],kind:'prayer'}]})).toBe(false);
  expect(validProtectedTime({...moved,rescheduledDates:[{...moved.rescheduledDates![0],kind:'medication'}]})).toBe(false);
 });
});
