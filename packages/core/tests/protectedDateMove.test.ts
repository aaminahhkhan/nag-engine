import {describe,it,expect} from 'vitest';
import {parseProtectedDateRequest,protectedDateChoices,applyProtectedDateReview} from '../src/planner/protectedDateReview';
import {agendaTimeline,protectedOccurrence,protectedTimeBlocks,unresolvedProtectedTimes,laterProtectedDay,decodeProtectedTimes,validProtectedTime,protectedClockForDate,privateTaskWindowCheck,creationPrivateReview,emptyMedicationStore,buildProfileTimezoneImpact,earlyDepartureCandidates,applyReviewedEarlyDeparture,recentEarlyEnds,restoreReviewedEarlyEnd,type ProtectedTime,type ReviewedTaskCreation,type CloudTimezoneReview} from '../src';
const owner='00000000-0000-4000-8000-000000000071',zone='UTC',day='2026-12-23',date='2026-12-24',now=Date.parse(day+'T11:00:00Z');
const uni:ProtectedTime={id:'uni',kind:'class',title:'University',day,time:'09:00',minutes:360,days:[1,2,3,4,5]};
const tuition:ProtectedTime={id:'tuition',kind:'work',title:'Tuition',day,time:'15:00',minutes:240,days:[1,2,3,4,5]};
const rows=[uni,tuition],request={title:'Tuition',date,action:'move' as const,clock:'19:00'};
const seed={owner,day,zone,rows,request};
function move(){return applyProtectedDateReview(rows,seed,protectedDateChoices(rows,request,day,zone,now)[0],owner,day,zone,now)!;}
describe('one-date protected clock change',()=>{
 it('accepts exact future date and 24-hour clock, otherwise clarifies',()=>{
  expect(parseProtectedDateRequest('Move protected window: Tuition | tomorrow | 19:00',day)).toEqual(request);
  expect(parseProtectedDateRequest('Tuition starts at 19:00 tomorrow',day)).toEqual(request);
  expect(parseProtectedDateRequest('Restore regular time: Tuition | tomorrow',day)).toEqual({title:'Tuition',date,action:'restore-time'});
  for(const t of ['Move protected window: Tuition | tomorrow','Move protected window: Tuition | yesterday | 19:00','Move protected window: Tuition | tomorrow | 7 pm','Move protected window: Tuition | tomorrow | 25:00'])expect(parseProtectedDateRequest(t,day)).toBe('clarify');
 });
 it('keeps exact recurring identity, original duration, other days, all projections and conflict checks',()=>{
  const saved=move();expect(saved).toHaveLength(2);expect(saved[0]).toBe(uni);
  expect(saved[1]).toEqual({...tuition,rescheduledDates:[{date,kind:'work',fromDay:day,clock:'15:00',minutes:240,days:[1,2,3,4,5],newClock:'19:00'}]});
  expect(protectedOccurrence(saved[1],zone,date)).toMatchObject({startsAt:date+'T19:00:00.000Z',endsAt:date+'T23:00:00.000Z'});
  expect(protectedOccurrence(saved[1],zone,'2026-12-25')?.startsAt).toBe('2026-12-25T15:00:00.000Z');
  expect(protectedTimeBlocks(saved,new Date(now),zone).find(r=>r.id==='protected:tuition:'+date)?.starts_at).toBe(date+'T19:00:00.000Z');
  expect(agendaTimeline([],[],[],day,zone,saved).find(r=>r.source==='personal'&&r.day===date&&r.title==='Tuition')).toMatchObject({time:'19:00',endTime:'23:00',duration:240,detail:expect.stringContaining('time changed for this date')});
  expect(laterProtectedDay(saved,date,zone).find(r=>r.title==='Tuition')?.startsAt).toBe(date+'T19:00:00.000Z');
  expect(privateTaskWindowCheck(date,'16:00',30,zone,[],saved,emptyMedicationStore())).toBeNull();
  expect(privateTaskWindowCheck(date,'20:00',30,zone,[],saved,emptyMedicationStore())).toMatch(/overlaps/);
  const task={owner,id:'00000000-0000-4000-8000-000000000072',day,zone,task:{title:'Review notes',kind:'one_off',effort:2,important:false,duration:30,clock:'20:00',days:null,target_day:date,conflict_policy:'check'}} satisfies ReviewedTaskCreation;
  expect(creationPrivateReview(task,[],rows,emptyMedicationStore())).toBeNull();expect(creationPrivateReview(task,[],saved,emptyMedicationStore())?.kind).toBe('conflict');
  expect(decodeProtectedTimes(JSON.stringify({version:1,entries:saved}))).toEqual(saved);
  expect(protectedClockForDate({...saved[1],time:'13:00'},date)).toBe('13:00');
 });
 it('cancel/restore of moved date uses moved clock; restore regular time removes only exact override',()=>{
  let saved=move();const act=(action:'cancel'|'restore'|'restore-time')=>{
   const r={title:'Tuition',date,action},c=protectedDateChoices(saved,r,day,zone,now)[0];
   expect(c.start).toBe(date+'T19:00:00.000Z');
   saved=applyProtectedDateReview(saved,{...seed,rows:saved,request:r},c,owner,day,zone,now)!;
  };
  act('cancel');expect(protectedOccurrence(saved[1],zone,date)).toBeNull();act('restore');expect(protectedOccurrence(saved[1],zone,date)?.startsAt).toBe(date+'T19:00:00.000Z');
  act('restore-time');expect(saved).toEqual(rows);
  expect(protectedDateChoices(move(),{...request,action:'restore-time'},date,zone,Date.parse(date+'T16:00:00Z'))).toEqual([]);
 });
 it('refuses duplicate/changed selection, past original/target clocks and ambiguous DST new clock',()=>{
  const c=protectedDateChoices(rows,request,day,zone,now)[0];
  expect(applyProtectedDateReview(rows,seed,{...c,newClock:'20:00'},owner,day,zone,now)).toBeNull();
  for(const [o,d,z] of [['other',day,zone],[owner,date,zone],[owner,day,'Asia/Karachi']])expect(applyProtectedDateReview(rows,seed,c,o,d,z,now)).toBeNull();
  expect(applyProtectedDateReview([...rows],seed,c,owner,day,zone,now)).toBeNull();
  expect(protectedDateChoices(rows,{...request,date:day,clock:'10:00'},day,zone,now)).toEqual([]);
  expect(protectedDateChoices(rows,{...request,clock:'15:00'},day,zone,now)).toEqual([]);
  expect(protectedDateChoices(rows,{...request,date:'2026-12-26'},day,zone,now)).toEqual([]);
  expect(protectedDateChoices(rows,{...request,date:day},day,zone,Date.parse(day+'T16:00:00Z'))).toEqual([]);
  const fallDay='2026-10-31',fallDate='2026-11-01',fallNow=Date.parse(fallDay+'T12:00:00Z'),fallRows=[{...tuition,day:fallDay,days:[7]}];
  expect(protectedDateChoices(fallRows,{...request,date:fallDate,clock:'01:30'},fallDay,'America/New_York',fallNow)).toEqual([]);
  const row=move()[1];expect(validProtectedTime({...row,rescheduledDates:[{...row.rescheduledDates![0],newClock:'25:00'}]})).toBe(false);
 });
 it('protects overnight and early finish on moved clock, checks distant timezone exception',()=>{
  const nightRequest={...request,clock:'23:00'},night=applyProtectedDateReview(rows,{...seed,request:nightRequest},protectedDateChoices(rows,nightRequest,day,zone,now)[0],owner,day,zone,now)!;
  expect(laterProtectedDay(night,'2026-12-25',zone).some(r=>r.title==='Tuition'&&r.continues)).toBe(true);
  const at=Date.parse(date+'T23:30:00Z'),candidate=earlyDepartureCandidates(night,date,zone,at).find(c=>c.source.id==='tuition')!;
  const ended=applyReviewedEarlyDeparture(night,{owner,day:date,zone,checkedInAt:at,rows:night,candidate},owner,date,zone,at)!;
  expect(protectedOccurrence(ended[1],zone,date)?.endsAt).toBe(date+'T23:30:00.000Z');
  const end=recentEarlyEnds(ended[1],date)[0];expect(end.clock).toBe('23:00');expect(restoreReviewedEarlyEnd(ended,ended[1],end,date)).toEqual(night);
  const fallDay='2026-10-01',fallDate='2026-11-01',fallNow=Date.parse(fallDay+'T12:00:00Z'),far=[{...tuition,day:fallDay,days:[7]}];
  const r={...request,date:fallDate,clock:'01:30'},changed=applyProtectedDateReview(far,{...seed,day:fallDay,rows:far,request:r},protectedDateChoices(far,r,fallDay,zone,fallNow)[0],owner,fallDay,zone,fallNow)!;
  expect(unresolvedProtectedTimes(changed,'2026-10-31','America/New_York')).toHaveLength(1);
  const snapshot={owner,profileZone:zone,targetZone:'America/New_York',checkedAt:new Date(fallNow).toISOString(),oldDay:fallDay,targetDay:fallDay,reviewRevision:'0'.repeat(32),complete:true,pendingCount:0,routineCount:0,settledCount:0,savedPrayerCount:0,prayersEnabled:false,prayerLocationConfigured:false,quietStart:null,quietEnd:null,pending:[],routines:[]} satisfies CloudTimezoneReview;
  const impact=buildProfileTimezoneImpact(snapshot,{projects:[],protectedTimes:changed,medication:emptyMedicationStore(),ready:true});
  expect(impact.rows.find(r=>r.id==='tuition:'+fallDate)).toMatchObject({effect:'needs-review'});expect(impact.localApplyAllowed).toBe(false);
 });
});
