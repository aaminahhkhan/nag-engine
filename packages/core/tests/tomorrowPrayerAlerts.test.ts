import {describe,it,expect} from 'vitest';
import {calculatedTomorrowPrayerReceipt,makeTomorrowPrayerReceipt,readTomorrowPrayerReceipt,reviewedTomorrowPrayerPlan,reviewedTomorrowSaved,tomorrowPrayerDay} from '../src/notifications/tomorrowPrayerAlerts';
import {accountKeysForDeletion,archiveDeviceKeys,computePrayerReminderPlan} from '../src';
const owner='00000000-0000-4000-8000-000000000001',today='2026-12-23',day='2026-12-24',zone='Asia/Karachi',now=new Date(today+'T11:00:00Z');
const location={enabled:true,lat:31.45,lng:73.14,method:1,school:1,effective_date:today};
const ctx={owner,today,zone,location,quietStart:'15:00',quietEnd:'19:00'};
const timing={TimeZone:zone,Fajr:'05:10',Sunrise:'07:00',Dhuhr:'12:00',Asr:'15:25',Maghrib:'17:15',Isha:'19:30',NextFajr:'05:11'};
const provider={date:day,lat_rounded:31.45,lng_rounded:73.14,method:1,school:1,times:timing};
describe('explicit tomorrow prayer review',()=>{
 it('requires exact provider location/date/zone and plans Fajr before reopening, not a repeating alarm',()=>{
  const r=calculatedTomorrowPrayerReceipt(provider,ctx,now)!;
  expect(r.day).toBe(day);expect(r.source).toBe('calculated');expect(r.rows).toHaveLength(5);
  expect(r.rows.map(x=>x.id)).toEqual(['reviewed-fajr','reviewed-dhuhr','reviewed-asr','reviewed-maghrib','reviewed-isha']);
  const plan=reviewedTomorrowPrayerPlan(r,ctx,now);expect(plan.state).toBe('ready');expect(plan.quietCount).toBe(2);
  expect(plan.items.map(i=>[i.target.prayer,i.at.toISOString()])).toEqual([['fajr',day+'T00:10:00.000Z'],['dhuhr',day+'T07:00:00.000Z'],['isha',day+'T14:30:00.000Z']]);
  expect(computePrayerReminderPlan(r.rows,owner,now,{enabled:true,verified:true,day,zone}).state).toBe('unverified');
  expect(tomorrowPrayerDay('2026-12-31')).toBe('2027-01-01');expect(tomorrowPrayerDay('bad')).toBeNull();
 });
 it('refuses wrong provider/config/date, malformed receipt, cross-owner and changed calendar; expires on rollover',()=>{
  for(const p of [{...provider,date:today},{...provider,date:'2026-12-25'},{...provider,lat_rounded:0},{...provider,school:0},{...provider,times:{...timing,TimeZone:'UTC'}},{...provider,times:{...timing,Asr:'xx'}}])expect(calculatedTomorrowPrayerReceipt(p,ctx,now)).toBeNull();
  const r=calculatedTomorrowPrayerReceipt(provider,ctx,now)!;
  for(const c of [{...ctx,owner:'other'},{...ctx,zone:'UTC'},{...ctx,location:{...location,school:0}},{...ctx,location:{...location,enabled:false}},{...ctx,location:{...location,timezone_review_required:true}},{...ctx,today:day}])expect(readTomorrowPrayerReceipt(r,c,now)).toBeNull();
  for(const bad of [{...r,day:'2026-12-25'},{...r,rows:r.rows.slice(1)},{...r,rows:[...r.rows.slice(0,4),r.rows[0]]},{...r,rows:r.rows.map(x=>({...x,id:'invented'}))},{...r,rows:r.rows.map(x=>({...x,status:'done'}))}])expect(readTomorrowPrayerReceipt(bad,ctx,now)).toBeNull();
  expect(readTomorrowPrayerReceipt(r,{...ctx,today:day},new Date(day+'T00:00Z'))).toBeNull();
  expect(reviewedTomorrowPrayerPlan(r,{...ctx,today:day},new Date(day+'T00:00Z')).items).toEqual([]);
 });
 it('accepts only complete canonical saved rows, retains pending status and exact identities, never fills incomplete',()=>{
  const r=calculatedTomorrowPrayerReceipt(provider,ctx,now)!;
  const raw=r.rows.map((x,i)=>({...x,id:'canonical-'+i,user_id:owner,status:i===0?'done':i===4?'skipped':'pending'}));
  expect(reviewedTomorrowSaved([],ctx,now).state).toBe('absent');
  for(const rows of [raw.slice(1),[...raw.slice(0,4),raw[0]],raw.map((x,i)=>i===2?{...x,user_id:'foreign'}:x),raw.map((x,i)=>i===2?{...x,window_end:'bad'}:x)])expect(reviewedTomorrowSaved(rows,ctx,now).state).toBe('incomplete');
  const saved=reviewedTomorrowSaved(raw,ctx,now);expect(saved.state).toBe('saved');
  const receipt=makeTomorrowPrayerReceipt(ctx,'saved',saved.rows,now)!;
  expect(reviewedTomorrowPrayerPlan(receipt,ctx,now).items.map(x=>x.target.occurrenceId)).toEqual(['canonical-1']);
 });
 it('includes only exact private review key in archive/deletion',()=>{
  const key='@lifequest/tomorrow-prayer-alerts/v1/'+owner,other='@lifequest/tomorrow-prayer-alerts/v1/00000000-0000-4000-8000-000000000002';
  expect(accountKeysForDeletion(owner,[key,other,key+'/child'])).toEqual([key]);
  expect(archiveDeviceKeys(owner,'device-plans',[key,other])).toEqual([key]);
 });
});
