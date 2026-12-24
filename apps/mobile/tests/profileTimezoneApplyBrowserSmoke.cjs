const {openSettingsSection}=require('./settingsNavigation.cjs');
const assert=require('node:assert/strict');const {chromium}=require('playwright');const fs=require('node:fs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/';const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-zone-apply-shots';fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{for(const [width,height] of [[360,780],[390,844],[430,900]]){
 const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,timezoneId:'UTC',locale:'en-GB'});
 try{const page=await ctx.newPage();const calls=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
 const user={id:'00000000-0000-4000-8000-000000000211',aud:'authenticated',role:'authenticated',email:'timezone-apply@example.invalid',app_metadata:{},user_metadata:{},created_at:'2027-03-01T00:00:00Z'};
 const session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
 let profile={display_name:'Nora',gender:'unset',timezone:'UTC',legacy_medication_zone:null,onboarded_at:'2027-03-01T00:00:00Z',prayer_location:{enabled:false},intensity:2,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
 let reviews=0,applies=0;
 await page.clock.install({time:new Date('2027-03-10T10:00:00Z')});
 await page.addInitScript(s=>{if(location.hostname==='127.0.0.1')localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s))},session);
 await ctx.route('https://lifequest-demo.invalid/**',async route=>{
  const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
  if(method==='OPTIONS')return route.fulfill({status:200,headers});
  let data=[];
  if(u.pathname==='/auth/v1/user')data=user;
  if(u.pathname.endsWith('/rest/v1/profiles'))data=profile;
  if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:0,coins:0,trust:20,streak_current:0,streak_best:0,shutdowns_today:0};
  if(u.pathname.includes('/rpc/')){
   const name=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
   if(name==='review_profile_timezone'){
    reviews++;assert.equal(args.p_target_zone,'Asia/Karachi');const blocked=reviews===1;
    data={owner:user.id,profileZone:'UTC',targetZone:'Asia/Karachi',checkedAt:'2027-03-10T10:00:00Z',oldDay:'2027-03-10',targetDay:'2027-03-10',
     reviewRevision:(blocked?'a':'b').repeat(32),complete:true,pendingCount:1,routineCount:0,settledCount:blocked?1:0,savedPrayerCount:0,prayersEnabled:false,prayerLocationConfigured:false,quietStart:null,quietEnd:null,
     applyAllowed:!blocked,applyBlockers:blocked?['day-history']:[],pending:[{id:'f',taskId:'t',title:'Flight check-in',day:'2027-03-11',scheduledAt:'2027-03-11T20:00:00Z',minutes:15,plannedClock:'20:00:00',routineOverride:false}],routines:[]};
   }
   if(name==='apply_reviewed_profile_timezone'){
    applies++;calls.push(args);assert.equal(args.p_expected_owner,user.id);assert.equal(args.p_expected_revision,'b'.repeat(32));assert.equal(args.p_target_zone,'Asia/Karachi');assert.match(args.p_request_id,/^[\da-f-]{36}$/i);
    if(applies===1)return route.fulfill({status:503,headers,json:{message:'Temporary synthetic disconnect'}});
    assert.deepEqual(calls[0],args);
    profile={...profile,timezone:'Asia/Karachi',legacy_medication_zone:'UTC',prayer_location:{enabled:false,timezone_review_required:true}};
    data={outcome:'applied',owner:user.id,requestId:args.p_request_id,reviewRevision:args.p_expected_revision,oldZone:'UTC',newZone:'Asia/Karachi',appliedAt:'2027-03-10T10:00:00Z',fixedEntries:1,routineEntries:0,prayerReviewRequired:true};
   }
  }
  return route.fulfill({status:200,headers,json:data});
 });
 const btn=name=>page.getByRole('button',{name,exact:true});
 await page.goto(site);await btn('Settings').tap();await openSettingsSection(page,'calendar');await btn('Review timezone change').tap();
 await btn('Select time zone Asia/Karachi').tap();await btn('Review timezone impact').tap();
 await page.getByText('Not safe to change yet',{exact:true}).waitFor();
 assert.equal(await btn('Save reviewed timezone').isEnabled(),false);assert.equal(applies,0);
 await btn('Review timezone impact').tap();const confirmation=page.getByRole('checkbox',{name:'Confirm reviewed timezone change'});
 await confirmation.waitFor();assert.equal(await btn('Save reviewed timezone').isEnabled(),false);
 await confirmation.tap();await btn('Save reviewed timezone').scrollIntoViewIfNeeded();
 await page.screenshot({path:out+'/'+width+'-timezone-apply-confirm.png'});
 await btn('Save reviewed timezone').tap();await page.getByText(/Could not confirm the save/).waitFor();
 assert.equal(applies,1);assert.equal(profile.timezone,'UTC');
 await btn('Retry exact reviewed save').tap();await page.getByText(/Time zone saved: Asia\/Karachi/).waitFor();
 assert.equal(applies,2);assert.equal(profile.timezone,'Asia/Karachi');
 await page.screenshot({path:out+'/'+width+'-timezone-applied.png'});
 await btn('Settings').tap();await openSettingsSection(page,'calendar');await page.getByText(/Saved time zone: Asia\/Karachi/).waitFor();
 await page.getByText(/The calendar clock changed. Review your location/).waitFor();
 assert.deepEqual(errors,[]);
 console.log(width+'px: blocked review, explicit confirmation, uncertain exact-ID retry, saved profile and prayer review warning passed');
 }finally{await ctx.close();}
}}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
