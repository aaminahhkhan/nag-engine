import {describe,it,expect} from 'vitest';
import {laterPrayerChoice,laterSavedPrayerWindows,laterCalculatedPrayerWindows,prayerLocationSignature} from '../src/planner/laterPrayerPlan';
const owner='owner-a',today='2026-12-24',day='2027-01-01',prior='2026-12-31',zone='Asia/Karachi';
const location={enabled:true,lat:31.45,lng:73.14,method:1,school:1,effective_date:today};
const choice=laterPrayerChoice(location,day)!;
const times={TimeZone:zone,Fajr:'05:10',Sunrise:'07:00',Dhuhr:'12:00',Asr:'15:25',Maghrib:'17:15',Isha:'18:45',NextFajr:'05:11'};
const provider={date:day,lat_rounded:choice.lat,lng_rounded:choice.lng,method:1,school:1,times};
const saved=(d=day)=>laterCalculatedPrayerWindows({...provider,date:d},choice,d,zone)!.map((r,i)=>({id:d+i,user_id:owner,prayer:r.prayer,occurrence_date:d,window_start:r.startsAt,window_end:r.endsAt,status:'pending'}));
describe('future prayer timetable',()=>{
 it('checks enabled effective saved coordinates and exact configuration',()=>{
  expect(choice).toEqual({lat:31.45,lng:73.14,method:1,school:1});
  for(const bad of [{...location,enabled:false},{...location,timezone_review_required:true},{...location,effective_date:'2027-01-02'},{...location,lat:91},{...location,method:99}])expect(laterPrayerChoice(bad,day)).toBeNull();
  expect(prayerLocationSignature({...location})).toBe(prayerLocationSignature({method:1,lng:73.14,lat:31.45,school:1,effective_date:today,enabled:true}));
 });
 it('keeps exact saved five and prior crossing, never fills incomplete or foreign days',()=>{
  const previous=saved(prior).at(-1)!;
  const read=(r:unknown,p:unknown=[previous])=>laterSavedPrayerWindows(r,p,owner,today,day,zone);
  const result=read(saved());expect(result?.state).toBe('saved');expect(result?.rows).toHaveLength(5);expect(result?.prior?.date).toBe(prior);
  expect(read([])?.state).toBe('absent');expect(read(saved().slice(1))?.state).toBe('incomplete');
  for(const malformed of [[...saved().slice(0,4),saved()[0]],[...saved().slice(0,4),{...saved().at(-1),user_id:'other'}],[...saved().slice(0,4),{...saved().at(-1),window_end:day+'T00:00:00Z'}]])expect(read(malformed)?.state).toBe('incomplete');
  expect(read(saved(),[{...previous,user_id:'other'}])?.prior).toBeNull();expect(read(saved(),[{...previous,user_id:'other'}])?.priorUnverified).toBe(true);
  expect(laterSavedPrayerWindows(saved(),[],owner,today,today,zone)).toBeNull();
 });
 it('validates provider fingerprint and exact date/zone/clocks without generating marks',()=>{
  const rows=laterCalculatedPrayerWindows(provider,choice,day,zone)!;expect(rows).toHaveLength(5);expect(rows.every(r=>r.kind==='calculated')).toBe(true);
  expect(rows.at(-1)?.endsAt).toBe('2027-01-02T00:11:00.000Z');
  for(const p of [{...provider,date:prior},{...provider,lat_rounded:0},{...provider,school:0},{...provider,times:{...times,TimeZone:'UTC'}},{...provider,times:{...times,NextFajr:null}}])expect(laterCalculatedPrayerWindows(p,choice,day,zone)).toBeNull();
  expect(laterCalculatedPrayerWindows({...provider,date:'2027-03-13',times:{...times,TimeZone:'America/New_York',NextFajr:'02:30'}},choice,'2027-03-13','America/New_York')).toBeNull();
 });
});
