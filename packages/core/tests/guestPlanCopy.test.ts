import {describe,expect,it} from 'vitest';
import {guestPlanCopy,createGuestPlanTask,toggleGuestTaskOnDay,beginGuestImport,confirmGuestImport,makeGuestImportReview,type GuestPlanStore} from '../src';
const installation='00000000-0000-4000-8000-000000000090',owner='00000000-0000-4000-8000-000000000091',day='2026-12-23';
const task=(n:number,title:string,kind:'routine'|'one_off'='one_off')=>createGuestPlanTask({title,kind,effort:4,important:true,scheduleTime:'13:30',durationMinutes:35,routineDays:[3,4],occurrenceDate:day},'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),day+'T00:00:00Z');
describe('private offline plan text copy',()=>{
 it('retains original dates, schedules, every exact mark, legacy facts and excludes identifiers',()=>{
  const one=task(1,'Read\nchapter'),habit=task(2,'Study','routine'),arch=task(3,'Imported original'),legacy={...task(4,'Old habit','routine'),completed:true,completedDays:[day]};
  let store:GuestPlanStore={version:1,ownerId:installation,tasks:[one,habit,arch,legacy]};
  store=toggleGuestTaskOnDay(store,one.id,day);store=toggleGuestTaskOnDay(store,habit.id,day);store=toggleGuestTaskOnDay(store,habit.id,'2026-12-24');
  const pending=makeGuestImportReview(store.tasks.find(t=>t.id===one.id)!,owner,day,'UTC');
  const finished=makeGuestImportReview(arch,owner,day,'UTC');
  store=beginGuestImport(store,pending);store=beginGuestImport(store,finished);store=confirmGuestImport(store,finished,day+'T00:00:00Z');
  const raw=JSON.stringify(store),copy=guestPlanCopy(raw,installation,day,false);
  expect(copy).toMatchObject({localCount:3,importedCount:0,datedChecks:4,pendingCount:1,filename:'lifequest-offline-plan-2026-12-23.txt'});
  expect(copy.text).toContain('Task: "Read\\nchapter"');expect(copy.text).toContain('Wednesday, Thursday');expect(copy.text).toContain('13:30 | Estimate: 35 min | Effort: 4/5 | Priority: Yes');expect(copy.text).toContain('2026-12-23, 2026-12-24');expect(copy.text).toContain('Earlier local check: date not recorded.');expect(copy.text).toContain('Import awaiting confirmation');expect(copy.text).not.toContain('Task: "Imported original"');expect(copy.text).not.toContain(installation);expect(copy.text).not.toContain(owner);expect(copy.text).not.toContain(habit.id);
  const all=guestPlanCopy(raw,installation,day,true);expect(all.importedCount).toBe(1);expect(all.text).toContain('Task: "Imported original"');expect(all.text).toContain('reviewed target date: '+day);expect(JSON.stringify(store)).toBe(raw);
 });
 it('fails closed on wrong guest, malformed original, invalid date, and shows true empty state',()=>{
  expect(()=>guestPlanCopy('{"version":1,"ownerId":"other","tasks":[]}',installation,day,false)).toThrow();expect(()=>guestPlanCopy('{',installation,day,false)).toThrow();expect(()=>guestPlanCopy(null,installation,'2026-02-30',false)).toThrow();expect(guestPlanCopy(null,installation,day,true)).toMatchObject({localCount:0,importedCount:0,datedChecks:0,pendingCount:0});
 });
 it('does not silently truncate long saved recurring histories',()=>{
  const habit=task(2,'Study','routine'),dates=Array.from({length:4000},(_,i)=>new Date(Date.UTC(2020,0,1+i)).toISOString().slice(0,10)),store:GuestPlanStore={version:1,ownerId:installation,tasks:[{...habit,completedDays:dates}]};
  const copy=guestPlanCopy(JSON.stringify(store),installation,day,false);expect(copy.datedChecks).toBe(4000);expect(copy.text).toContain(dates[0]);expect(copy.text).toContain(dates.at(-1));
  store.tasks=Array.from({length:30},(_,i)=>({...task(100+i,'Long routine','routine'),completedDays:dates}));expect(()=>guestPlanCopy(JSON.stringify(store),installation,day,false)).toThrow(/too large/);
 });
});
