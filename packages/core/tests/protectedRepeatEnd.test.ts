import {describe,it,expect} from 'vitest';
import {endProtectedRepeatsAfter,agendaTimeline,weeklyOverview,protectedTimeBlocks,laterProtectedDay,protectedOccurrence,protectedScheduleIncludesDate,validProtectedTime,unresolvedProtectedTimes,decodeProtectedTimes,applyReviewedProtectedTime,protectedDateChoices,applyProtectedDateReview,cancelledProtectedDates,privateTaskWindowCheck,creationPrivateReview,computeProtectedReminderPlan,diffProtectedReminders,resolveProtectedReminder,captureProtectedTime,parseChatProtectedEdit,reviewProtectedBatch,emptyMedicationStore,buildProfileTimezoneImpact,type ProtectedTime,type ReviewedTaskCreation,type CloudTimezoneReview} from '../src';
const zone='UTC',day='2026-12-23',end='2026-12-24',after='2026-12-25',now=new Date(day+'T08:00:00Z');
const university:ProtectedTime={id:'university',kind:'class',title:'University',day,time:'09:00',minutes:360,days:[1,2,3,4,5],repeatUntil:end};
const unbounded:ProtectedTime={...university,id:'tuition',title:'Tuition',time:'16:00',minutes:90,repeatUntil:undefined};

describe('explicit end date for repeating commitments',()=>{
 it('requires a real included repeat date and does not change legacy unbounded records',()=>{
  expect(validProtectedTime(university)).toBe(true);
  expect(validProtectedTime(unbounded)).toBe(true);
  for(const row of [{...university,days:undefined},{...university,repeatUntil:'2026-12-22'},{...university,repeatUntil:'2026-02-30'},{...university,days:[5]},{...university,repeatUntil:''},{...university,kind:'exam',examZone:zone}])expect(validProtectedTime(row),JSON.stringify(row)).toBe(false);
  expect(decodeProtectedTimes(JSON.stringify({version:1,entries:[university,unbounded]}))).toEqual([university,JSON.parse(JSON.stringify(unbounded))]);
  expect(protectedScheduleIncludesDate(university,end)).toBe(true);
  expect(protectedOccurrence(university,zone,after)).toBeNull();
  expect(protectedOccurrence(university,zone,'2026-12-22')).toBeNull();
  expect(protectedOccurrence(unbounded,zone,after)).not.toBeNull();
 });
 it('uses one exact horizon across Timeline, weekly map and task scheduling',()=>{
  const rows=[university,unbounded];
  expect(protectedTimeBlocks(rows,now,zone).filter(r=>r.title==='University').map(r=>r.starts_at.slice(0,10))).toEqual([day,end]);
  expect(agendaTimeline([],[],[],day,zone,rows).filter(r=>r.title==='University').map(r=>r.day)).toEqual([day,end]);
  expect(laterProtectedDay(rows,after,zone).map(r=>r.title)).toEqual(['Tuition']);
  expect(weeklyOverview([],[],rows,day,zone).find(r=>r.day===after)?.entries.filter(r=>r.source==='personal').map(r=>r.title)).toEqual(['Tuition']);
  expect(privateTaskWindowCheck(end,'11:00',30,zone,[],rows,emptyMedicationStore())).toMatch(/overlaps/);
  expect(privateTaskWindowCheck(after,'11:00',30,zone,[],rows,emptyMedicationStore())).toBeNull();
  const req={owner:'owner',id:'request',day,zone,task:{title:'Notes',kind:'routine',effort:2,important:false,duration:30,clock:'11:00',days:[5],target_day:after,conflict_policy:'check'}} satisfies ReviewedTaskCreation;
  expect(creationPrivateReview(req,[],rows,emptyMedicationStore())).toBeNull();
  expect(creationPrivateReview(req,[],[{...university,repeatUntil:after}],emptyMedicationStore())?.kind).toBe('conflict');
 });
 it('protects the final overnight hours and does not produce a ghost unresolved next date',()=>{
  const sleep:ProtectedTime={...university,kind:'sleep',title:'Night',time:'23:00',minutes:480};
  expect(laterProtectedDay([sleep],after,zone)).toMatchObject([{date:end,continues:true,endsAt:after+'T07:00:00.000Z'}]);
  expect(laterProtectedDay([sleep],'2026-12-26',zone)).toEqual([]);
  expect(agendaTimeline([],[],[],after,zone,[sleep]).map(r=>[r.day,r.time,r.endTime])).toEqual([[after,'00:00','07:00']]);
  const beforeSpring:ProtectedTime={...university,day:'2027-03-07',time:'02:30',days:[7],repeatUntil:'2027-03-07'};
  expect(unresolvedProtectedTimes([beforeSpring],'2027-03-13','America/New_York')).toEqual([]);
 });
 it('removes future alerts after the last start, refuses a stale tray tap, and keeps unrelated alert IDs',()=>{
  const water:ProtectedTime={...university,id:'water',kind:'hydration',title:'Water',minutes:10,reminderEnabled:true};
  const settings={enabled:true,timeZone:zone};
  const old=computeProtectedReminderPlan([{...water,repeatUntil:undefined}],'owner',now,settings);
  const bounded=computeProtectedReminderPlan([water],'owner',now,settings);
  expect(bounded.items.map(i=>i.target.day)).toEqual([day,end]);
  const removed=old.items.filter(i=>i.target.day>end);
  expect(diffProtectedReminders([...old.items.map(i=>i.id),'lq-study:keep'],bounded.items)).toEqual({cancel:removed.map(i=>i.id),schedule:[]});
  expect(resolveProtectedReminder([water],removed[0].target,'owner',zone,new Date(removed[0].target.atMs+1000))).toBeNull();
  expect(resolveProtectedReminder([water],bounded.items[1].target,'owner',zone,new Date(bounded.items[1].target.atMs+1000))).toEqual(water);
 });
 it('ends future care-alert requests without cancelling the still-planned current date or unrelated requests',()=>{
  const water:ProtectedTime={...unbounded,id:'water',kind:'hydration',title:'Water',minutes:10,time:'09:00',reminderEnabled:true};
  const other:ProtectedTime={...water,id:'other',title:'Other',time:'10:00'};const settings={enabled:true,timeZone:zone};
  const old=computeProtectedReminderPlan([water,other],'owner',now,settings),ended=endProtectedRepeatsAfter(water,day)!;
  const next=computeProtectedReminderPlan([ended,other],'owner',now,settings);const removed=old.items.filter(i=>i.target.windowId==='water'&&i.target.day>day);
  expect(removed.length).toBeGreaterThan(0);expect(diffProtectedReminders([...old.items.map(i=>i.id),'lq-study:keep'],next.items)).toEqual({cancel:removed.map(i=>i.id),schedule:[]});
  expect(next.items.filter(i=>i.target.windowId==='water').map(i=>i.target.day)).toEqual([day]);expect(resolveProtectedReminder([ended,other],removed[0].target,'owner',zone,new Date(removed[0].target.atMs+1000))).toBeNull();
 });
 it('keeps exact original date exceptions but refuses beyond-end edits and stale series review',()=>{
  const source={...university,repeatUntil:after},rows=[source];
  const request={title:'University',date:after,action:'cancel' as const},seed={owner:'owner',day,zone,rows,request};
  const choice=protectedDateChoices(rows,request,day,zone,+now)[0];
  const cancelled=applyProtectedDateReview(rows,seed,choice,'owner',day,zone,+now)!;
  const shortened={...cancelled[0],repeatUntil:end};
  expect(applyReviewedProtectedTime(cancelled,cancelled[0],shortened)).toEqual([shortened]);
  expect(shortened.cancelledDates).toEqual(cancelled[0].cancelledDates);
  expect(cancelledProtectedDates(shortened)).toEqual([]);
  expect(protectedDateChoices([shortened],{...request,action:'restore'},day,zone,+now)).toEqual([]);
  expect(applyReviewedProtectedTime([shortened],cancelled[0],{...cancelled[0],minutes:20})).toBeNull();
  expect(cancelledProtectedDates({...shortened,repeatUntil:after})).toEqual(cancelled[0].cancelledDates);
 });
 it('accepts separate terms at the same hours without duplicates inside an overlapping term',()=>{
  const draft={kind:'class' as const,title:'University',day:after,days:[1,2,3,4,5],time:'09:00',minutes:'360',repeatUntil:'2026-12-28',reminderEnabled:false,reviewedDay:day,zone};
  expect(reviewProtectedBatch([{id:'next-term',selected:true,draft}],[university],day,zone)).toMatchObject({entries:[{repeatUntil:'2026-12-28'}]});
  expect(reviewProtectedBatch([{id:'overlap',selected:true,draft:{...draft,day:end}}],[university],day,zone)).toMatchObject({error:expect.stringContaining('already reserves')});
  expect(reviewProtectedBatch([{id:'bad',selected:true,draft:{...draft,repeatUntil:day}}],[university],day,zone)).toMatchObject({error:expect.any(String)});
 });
 it('captures exact typed term dates without guessing or mutating a plan',()=>{
  const value=captureProtectedTime('I have university from 9 am to 3 pm weekdays until 2026-12-24; tuition from 4 pm to 5:30 pm weekdays until 2026-12-28',day,zone);
  expect(value).toMatchObject({kind:'batch',drafts:[{repeatUntil:end},{repeatUntil:'2026-12-28'}]});
  expect(captureProtectedTime('I have university from 9 am to 3 pm weekdays until finals',day,zone)).toEqual({kind:'clarify'});
  expect(captureProtectedTime('I have university tomorrow from 9 am to 3 pm until 2026-12-24',day,zone)).toEqual({kind:'clarify'});
  expect(captureProtectedTime('I have university from 9 am to 3 pm every Friday until 2026-12-24',day,zone)).toEqual({kind:'clarify'});
  expect(parseChatProtectedEdit('Change protected time: University to repeat until 2026-12-24')).toMatchObject({kind:'review',request:{proposal:{repeatUntil:end}}});
  expect(parseChatProtectedEdit('Change protected time: University to no end date')).toMatchObject({kind:'review',request:{proposal:{repeatUntil:null}}});
 });
 it('does not count a finished series or create new DST blockers in timezone review',()=>{
  const cloud:CloudTimezoneReview={owner:'a',profileZone:zone,targetZone:'America/New_York',checkedAt:'2027-03-10T16:00:00Z',oldDay:'2027-03-10',targetDay:'2027-03-10',reviewRevision:'a'.repeat(32),complete:true,pendingCount:0,routineCount:0,settledCount:0,savedPrayerCount:0,prayersEnabled:false,prayerLocationConfigured:false,quietStart:null,quietEnd:null,pending:[],routines:[]};
  const ended={...university,day:'2027-03-01',days:[7],time:'02:30',repeatUntil:'2027-03-07'};
  const local={projects:[],protectedTimes:[ended],medication:emptyMedicationStore(),ready:true};
  expect(buildProfileTimezoneImpact(cloud,local).rows).toEqual([]);
  expect(buildProfileTimezoneImpact(cloud,{...local,protectedTimes:[{...ended,repeatUntil:'2027-03-14'}]}).rows).toMatchObject([{id:ended.id,effect:'needs-review'}]);
 });
});
