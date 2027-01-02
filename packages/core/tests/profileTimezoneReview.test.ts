import {describe,it,expect} from 'vitest';
import {buildProfileTimezoneImpact,decodeCloudTimezoneReview,type CloudTimezoneReview} from '../src/planner/profileTimezoneReview';
import {emptyMedicationStore,createMedicationReminder} from '../src/planner/medication';
const cloud:CloudTimezoneReview={
 owner:'a',profileZone:'Asia/Karachi',targetZone:'America/New_York',checkedAt:'2027-03-10T16:00:00Z',
 oldDay:'2027-03-10',targetDay:'2027-03-10',reviewRevision:'a'.repeat(32),complete:true,
 pendingCount:2,routineCount:1,settledCount:4,savedPrayerCount:5,prayersEnabled:true,prayerLocationConfigured:true,
 quietStart:'23:00',quietEnd:'07:00',
 pending:[
  {id:'future',taskId:'t1',title:'Flight check-in',day:'2027-03-12',scheduledAt:'2027-03-11T20:00:00Z',minutes:15},
  {id:'untimed',taskId:'t2',title:'Read notes',day:'2027-03-12',scheduledAt:null,minutes:20},
 ],
 routines:[{id:'r1',title:'Early revision',clock:'02:30:00',minutes:20,days:[7],createdAt:'2027-02-01T00:00:00Z'}],
};
const base={projects:[],protectedTimes:[],medication:emptyMedicationStore(),ready:true};
describe('reviewed timezone impact without mutation',()=>{
 it('retains fixed one-off instant but shows its changed date; flag DST and prayer',()=>{
  const review=buildProfileTimezoneImpact(decodeCloudTimezoneReview(cloud,'a',cloud.profileZone,cloud.targetZone),base);
  const one=review.rows.find(r=>r.id==='future')!;
  expect(one).toMatchObject({oldClock:'2027-03-12 · 01:00',targetClock:'2027-03-11 · 15:00',effect:'move-day'});
  expect(review.rows.find(r=>r.id==='untimed')?.effect).toBe('date-only');
  expect(review.rows.find(r=>r.id==='r1')).toMatchObject({effect:'needs-review',targetClock:'2027-03-14 · 02:30'});
  expect(review.warnings.join(' ')).toContain('Prayer times must be reviewed');
  expect(review.settledCount).toBe(4);expect(review.savedPrayerCount).toBe(5);
 });
 it('distinguishes a wall-clock study/protected move from pinned medication',()=>{
  const medication=createMedicationReminder({name:'sample',dose:'as written',unit:'unit',instructions:'',source:'label',times:['09:00'],startDate:'2027-03-10',endDate:null},'m','2027-03-10T00:00:00Z','Asia/Karachi');
  const review=buildProfileTimezoneImpact(cloud,{ready:true,medication:{...emptyMedicationStore(),reminders:[medication]},
    projects:[{id:'p',kind:'exam',title:'Exam',dueDate:'2027-03-21',nextStep:'',progress:[],studyPlan:{targetMinutes:30,sessions:[{id:'st',day:'2027-03-11',minutes:30,topic:'Arrays',reminderTime:'10:00',complete:false},{id:'quiet',day:'2027-03-11',minutes:25,topic:'Quiet reading',plannedTime:'11:00',reminderTime:null,complete:false}]}}],
    protectedTimes:[{id:'rest',kind:'rest',title:'Rest',day:'2027-03-11',time:'15:00',minutes:30}]});
  expect(review.rows.find(r=>r.id==='p:st')).toMatchObject({effect:'move-instant',oldClock:'2027-03-11 · 10:00',targetClock:'2027-03-11 · 10:00'});
  expect(review.rows.find(r=>r.id==='p:quiet')).toMatchObject({effect:'move-instant',oldClock:'2027-03-11 · 11:00',targetClock:'2027-03-11 · 11:00'});
  expect(review.rows.find(r=>r.id==='rest')?.effect).toBe('move-instant');
  expect(review.medicationZones).toEqual([{zone:'Asia/Karachi',count:1}]);
  expect(review.rows.some(r=>r.id==='m')).toBe(false);
 });
 it('keeps a reviewed prayer break at the original instant rather than moving a wall clock',()=>{
  const impact=buildProfileTimezoneImpact(cloud,{...base,protectedTimes:[{id:'faith',kind:'prayer',title:'Asr prayer break',day:'2027-03-11',time:'16:00',minutes:15,
    prayerWindow:{id:'asr',prayer:'asr',date:'2027-03-11',zone:'Asia/Karachi',startsAt:'2027-03-11T10:30Z',endsAt:'2027-03-11T12:00Z'}}]});
  expect(impact.rows.find(r=>r.id==='faith')).toMatchObject({oldClock:'2027-03-11 · 16:00',targetClock:'2027-03-11 · 06:00',effect:'clock-display'});
  expect(impact.rows.find(r=>r.id==='faith')?.detail).toContain('original Asia/Karachi');
 });
 it('reviews pinned exam sittings using original instant and both endpoints, without applying a wall-clock shift',()=>{
  const exam={id:'sitting',kind:'exam' as const,title:'Networks exam',day:'2027-03-12',time:'01:00',minutes:120,examZone:'Asia/Karachi'};
  const input={...base,protectedTimes:[exam]};
  const original=structuredClone(input);
  const impact=buildProfileTimezoneImpact(cloud,input);
  expect(impact.rows.find(r=>r.id==='sitting')).toMatchObject({oldClock:'2027-03-12 · 01:00 – 2027-03-12 · 03:00',targetClock:'2027-03-11 · 15:00 – 2027-03-11 · 17:00',effect:'move-day'});
  expect(impact.rows.find(r=>r.id==='sitting')?.detail).toContain('original Asia/Karachi zone for 120 min');
  expect(input).toEqual(original);
  const quiet={...cloud,pending:[],routines:[],pendingCount:0,routineCount:0};
  const active={...exam,day:'2027-03-10',time:'20:00'}; // 15:00 UTC – 17:00 UTC; active at the review instant
  const activeImpact=buildProfileTimezoneImpact(quiet,{...base,protectedTimes:[active]});
  expect(activeImpact.localApplyAllowed).toBe(false);expect(activeImpact.warnings.join(' ')).toContain('A protected exam sitting is active now.');
  const finished={...active,time:'18:00'};
  expect(buildProfileTimezoneImpact(quiet,{...base,protectedTimes:[finished]}).rows).toEqual([]);
  const malformed={...exam,examZone:'Not/AZone'};
  const bad=buildProfileTimezoneImpact(quiet,{...base,protectedTimes:[malformed]});
  expect(bad.localApplyAllowed).toBe(false);expect(bad.rows.find(r=>r.id==='sitting')?.effect).toBe('needs-review');
 });
 it('blocks only newly introduced known clashes with anchored exam sittings, including exact untimed-duration starts',()=>{
  const review={...cloud,profileZone:'UTC',targetZone:'Asia/Karachi',checkedAt:'2027-03-10T10:00:00Z',pending:[],routines:[],pendingCount:0,routineCount:0,prayersEnabled:false,prayerLocationConfigured:false,savedPrayerCount:0};
  const exam={id:'exam-clock',kind:'exam' as const,title:'Networks',day:'2027-03-11',time:'13:00',minutes:120,examZone:'UTC'};
  const later={id:'protected-rest',kind:'rest' as const,title:'Rest',day:'2027-03-11',time:'18:00',minutes:30};
  const input={...base,protectedTimes:[exam,later]};
  const result=buildProfileTimezoneImpact(review,input);expect(result.localApplyAllowed).toBe(false);
  expect(result.warnings.join(' ')).toContain('“Rest” on 2027-03-11 would newly overlap fixed exam “Networks”');
  const prior={...later,time:'13:30'};expect(buildProfileTimezoneImpact(review,{...base,protectedTimes:[exam,prior]}).localApplyAllowed).toBe(true);
  const routine={id:'routine',title:'Practice',clock:'18:00',minutes:null,days:[4],createdAt:'2027-03-01T00:00:00Z'};
  expect(buildProfileTimezoneImpact({...review,routines:[routine],routineCount:1},{...base,protectedTimes:[exam]}).warnings.join(' ')).toContain('“Practice” on 2027-03-11 would newly overlap');
  expect(buildProfileTimezoneImpact({...review,routines:[{...routine,clock:'20:00'}],routineCount:1},{...base,protectedTimes:[exam]}).localApplyAllowed).toBe(true);
 });
 it('blocks calendar jumps and incomplete scope, without changing source objects',()=>{
  const changed={...cloud,checkedAt:'2027-03-10T00:30:00Z',targetDay:'2027-03-09',complete:false};
  const snapshot=structuredClone(changed);
  const review=buildProfileTimezoneImpact(changed,{...base,ready:false});
  expect(review.warnings.join(' ')).toMatch(/current date differs/);
  expect(review.warnings.join(' ')).toMatch(/incomplete/);
  expect(review.localComplete).toBe(false);expect(changed).toEqual(snapshot);
 });
 it('rejects mismatched owner, zone, dates, malformed or truncated cloud rows',()=>{
  for(const bad of [{...cloud,owner:'b'},{...cloud,targetZone:'UTC'},{...cloud,targetDay:'2027-03-09'},
    {...cloud,pending:[]},{...cloud,reviewRevision:'wrong'},{...cloud,pendingCount:3}])
    expect(()=>decodeCloudTimezoneReview(bad,'a',cloud.profileZone,cloud.targetZone)).toThrow();
 });
 it('does not pretend already-due or inconsistent saved occurrences are safe',()=>{
  const review=buildProfileTimezoneImpact({...cloud,pending:[{...cloud.pending[0],scheduledAt:'2027-03-10T12:00:00Z',day:'2027-03-10'},
    {...cloud.pending[0],id:'bad',day:'2027-03-13'}]},base);
  expect(review.rows.filter(r=>r.kind==='one-off').every(r=>r.effect==='needs-review')).toBe(true);
 });
});
