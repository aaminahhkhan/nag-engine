import assert from 'node:assert/strict';
import {test} from 'node:test';
import {verifiedCache,verifiedProviderTimes,validDate,cleanTime,futurePreviewAllowed} from '../../functions/prayer-times/timing.ts';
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

test('explicit future preview requires unchanged enabled saved location, exact owner/day/zone and bounded future date',()=>{
 const owner='owner-a',loc={enabled:true,lat:31.45,lng:73.14,method:1,school:1,effective_date:day};
 const now=new Date(day+'T11:00:00Z');
 const body={future_preview:true,date:'2027-01-01',expected_owner:owner,expected_today:day,expected_zone:zone,expected_location:{...loc}};
 assert(futurePreviewAllowed(body,owner,zone,loc,now));
 const phone={...body,date:'2026-12-24',phone_preview:true};assert(futurePreviewAllowed(phone,owner,zone,loc,now));
 for(const bad of [{...phone,date:'2026-12-25'},{...phone,date:day},{...phone,phone_preview:false},{...phone,future_preview:false},{...phone,expected_owner:'other'},{...phone,expected_location:{...loc,school:0}}])assert.equal(futurePreviewAllowed(bad,owner,zone,loc,now),false);
 assert.equal(futurePreviewAllowed({...body,date:phone.date},owner,zone,loc,now),false);
 for(const bad of [{...body,expected_owner:'other'},{...body,expected_zone:'UTC'},{...body,expected_today:'2026-12-24'},{...body,date:day},{...body,date:'2028-01-01'},{...body,lat:31.45},{...body,expected_location:{...loc,school:0}}])
  assert.equal(futurePreviewAllowed(bad,owner,zone,loc,now),false);
 for(const changed of [{...loc,enabled:false},{...loc,timezone_review_required:true},{...loc,effective_date:'2027-01-02'}])
  assert.equal(futurePreviewAllowed({...body,expected_location:changed},owner,zone,changed,now),false);
});

// Exercise the actual edge entry with a fake service/client and fake provider.
// The JSR import is isolated in this test; no network, live profile or database.
test('actual future edge handler refuses stale location before provider/cache and only writes verified shared cache',async()=>{
 const {registerHooks}=await import('node:module');
 const owner='fictional-edge-owner',loc={enabled:true,lat:31.4509,lng:73.1403,method:1,school:1};
 let currentLoc={...loc},handler,cache=null;
 const calls=[],upserts=[],providerUrls=[];
 const query=(table)=>({
  select(){return this;},eq(){return this;},
  async single(){assert.equal(table,'profiles');calls.push('profile');return {data:{timezone:'UTC',prayer_location:currentLoc},error:null};},
  async maybeSingle(){assert.equal(table,'prayer_times_cache');calls.push('cache');return {data:cache,error:null};},
  async upsert(value){assert.equal(table,'prayer_times_cache');upserts.push(value);cache={times:value.times};return {error:null};}
 });
 const original={Deno:globalThis.Deno,fetch:globalThis.fetch,make:globalThis.__lqPrayerTestClient};
 globalThis.Deno={env:{get:key=>({'SUPABASE_URL':'https://fixture.invalid','SUPABASE_ANON_KEY':'anon-fixture','SUPABASE_SERVICE_ROLE_KEY':'service-fixture'})[key]},serve:fn=>{handler=fn;}};
 globalThis.__lqPrayerTestClient=(_url,key)=>key==='anon-fixture'?{auth:{getUser:async()=>({data:{user:{id:owner}},error:null})}}:{from:query};
 globalThis.fetch=async input=>{
  const u=new URL(input);assert.equal(u.hostname,'api.aladhan.com');providerUrls.push(u);
  const date=u.pathname.split('/').at(-1);
  return new Response(JSON.stringify({code:200,data:response(date,'UTC')}),{status:200,headers:{'Content-Type':'application/json'}});
 };
 const hooks=registerHooks({resolve(specifier,ctx,next){if(specifier==='jsr:@supabase/supabase-js@2')return {url:'data:text/javascript,export const createClient=globalThis.__lqPrayerTestClient;',shortCircuit:true};return next(specifier,ctx);}});
 try{
  await import('../../functions/prayer-times/index.ts');assert.equal(typeof handler,'function');
  const today=new Date().toISOString().slice(0,10),target=new Date(Date.parse(today+'T00:00Z')+10*86400000).toISOString().slice(0,10);
  const body={future_preview:true,date:target,expected_owner:owner,expected_today:today,expected_zone:'UTC',expected_location:loc};
  const req=b=>new Request('https://fixture.invalid/prayer-times',{method:'POST',headers:{Authorization:'Bearer fictional','Content-Type':'application/json'},body:JSON.stringify(b)});
  for(const b of [{...body,expected_owner:'other'},{...body,expected_location:{...loc,school:0}},{...body,lat:0},{...body,date:today}]){
   const r=await handler(req(b));assert.equal(r.status,409);
  }
  currentLoc={...loc,enabled:false};assert.equal((await handler(req({...body,expected_location:currentLoc}))).status,409);
  assert.equal(providerUrls.length,0);assert.equal(upserts.length,0);assert(!calls.includes('cache'));
  currentLoc={...loc};const ok=await handler(req(body));assert.equal(ok.status,200);const data=await ok.json();assert.equal(data.date,target);assert.equal(data.lat_rounded,31.45);assert.equal(data.lng_rounded,73.14);assert.equal(data.times.TimeZone,'UTC');assert.equal(providerUrls.length,2);assert.equal(upserts.length,1);
  for(const url of providerUrls){assert.equal(url.searchParams.get('latitude'),'31.45');assert.equal(url.searchParams.get('longitude'),'73.14');assert.deepEqual([...url.searchParams.keys()].sort(),['latitude','longitude','method','school']);}
  assert(!Object.hasOwn(upserts[0],'user_id'));assert.equal(upserts[0].occurrence_date,target);
  const cached=await handler(req(body));assert.equal(cached.status,200);assert.equal((await cached.json()).cached,true);assert.equal(providerUrls.length,2);assert.equal(upserts.length,1);
  cache=null;const next=new Date(Date.parse(today+'T00:00Z')+86400000).toISOString().slice(0,10),phone={...body,date:next,phone_preview:true};
  for(const b of [{...phone,date:target},{...phone,future_preview:false},{...phone,expected_location:{...loc,method:2}}])assert.equal((await handler(req(b))).status,409);
  assert.equal(providerUrls.length,2);const phoneReply=await handler(req(phone));assert.equal(phoneReply.status,200);assert.equal((await phoneReply.json()).date,next);
  assert.equal(providerUrls.length,4);assert.equal(upserts.length,2);assert.equal(upserts[1].occurrence_date,next);
 }finally{hooks.deregister();globalThis.Deno=original.Deno;globalThis.fetch=original.fetch;globalThis.__lqPrayerTestClient=original.make;}
});
