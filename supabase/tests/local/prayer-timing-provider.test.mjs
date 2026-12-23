import assert from 'node:assert/strict';
import {test} from 'node:test';
import {verifiedCache,verifiedProviderTimes,validDate,cleanTime} from '../../functions/prayer-times/timing.ts';
const times={Fajr:'05:10',Sunrise:'07:00',Dhuhr:'12:00',Asr:'15:25',Maghrib:'17:15',Isha:'18:45'};
const response=(date,zone='Asia/Karachi',timings=times)=>({date:{gregorian:{date}},meta:{timezone:zone},timings});
const day='2026-12-23',zone='Asia/Karachi',a=response('23-12-2026'),b=response('24-12-2026',zone,{...times,Fajr:'05:11'});
const expected={...times,NextFajr:'05:11',TimeZone:zone};
test('provider metadata, date and next-day Fajr are required and returned exactly',()=>{
 assert.deepEqual(verifiedProviderTimes(a,b,day,zone),expected);
 assert.equal(verifiedProviderTimes(a,null,day,zone),null);
 assert.equal(verifiedProviderTimes(a,response('23-12-2026'),day,zone),null);
 assert.equal(verifiedProviderTimes(response('23-12-2026','America/New_York'),b,day,zone),null);
 assert.equal(verifiedProviderTimes(a,response('24-12-2026','America/New_York'),day,zone),null);
 assert.equal(verifiedProviderTimes(response('23-12-2026',zone,{...times,Sunrise:undefined}),b,day,zone),null);
});
test('legacy caches, development fixtures, impossible clocks and incorrect order fail closed',()=>{
 assert.deepEqual(verifiedCache(expected,zone),expected);
 assert.equal(verifiedCache(times,zone),null);
 assert.equal(verifiedCache({...expected,Source:'dev-fixture'},zone),null);
 assert.equal(verifiedCache({...expected,NextFajr:null},zone),null);
 assert.equal(verifiedCache({...expected,Asr:'25:30'},zone),null);
 assert.equal(verifiedCache({...expected,Sunrise:'04:30'},zone),null);
 assert.equal(cleanTime('05:10 (+05)'), '05:10');
 assert.equal(cleanTime('05:10 arbitrary'),null);
 assert.equal(validDate('2027-02-29'),false);
 assert.equal(validDate('2028-02-29'),true);
});
