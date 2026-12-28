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
 const protectedKey='@lifequest/protected-time/v1/'+user.id,examRow={id:'exam-sitting',kind:'exam',title:'Networks exam sitting',day:'2027-03-11',time:'20:30',minutes:90,examZone:'UTC'};
 const protectedRaw=JSON.stringify({version:1,entries:[examRow]}),initialRaw=width===430?JSON.stringify({version:1,entries:[examRow,{id:'rest-clash',kind:'rest',title:'Rest after class',day:'2027-03-12',time:'01:30',minutes:30}]}):protectedRaw;
 await page.addInitScript(({s,protectedKey,initialRaw})=>{if(location.hostname==='127.0.0.1'){localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s));if(!localStorage.getItem(protectedKey))localStorage.setItem(protectedKey,initialRaw);}}, {s:session,protectedKey,initialRaw});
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
 const exam=page.getByTestId('timezone-impact-protected-exam-sitting');
 await exam.getByText('Before: 2027-03-11 · 20:30 – 2027-03-11 · 22:00',{exact:true}).waitFor();
 await exam.getByText('Proposed: 2027-03-12 · 01:30 – 2027-03-12 · 03:00',{exact:true}).waitFor();
 await exam.getByText(/original UTC zone for 90 min/).waitFor();
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),protectedKey),initialRaw);
 assert.equal(await btn('Save reviewed timezone').isEnabled(),false);assert.equal(applies,0);
 await btn('Review timezone impact').tap();const confirmation=page.getByRole('checkbox',{name:'Confirm reviewed timezone change'});
 await confirmation.waitFor();assert.equal(await btn('Save reviewed timezone').isEnabled(),false);
 if(width===430){
  // The server allowed the second comparison; the local exact conflict must
  // independently block the save, without touching the pinned exam or rest.
  const warning=page.getByText(/“Rest after class” on 2027-03-12 would newly overlap fixed exam “Networks exam sitting”/);
  await warning.waitFor();assert.equal(await confirmation.isEnabled(),false);assert.equal(applies,0);assert.equal(await page.evaluate(k=>localStorage.getItem(k),protectedKey),initialRaw);
  await warning.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/'+width+'-exam-overlap-blocked.png'});
  await btn('Settings').tap();await btn('Close settings').tap();await btn('Agenda').tap();await btn('Plan or rest').tap();await btn('Manage protected time').tap();
  await btn('Remove Rest after class').tap();await btn('Confirm remove window').tap();
  await page.waitForFunction(({key,expected})=>localStorage.getItem(key)===expected,{key:protectedKey,expected:protectedRaw});
  await btn('Agenda').tap();await btn('← Home').tap();
  await btn('Settings').tap();await openSettingsSection(page,'calendar');await btn('Review timezone change').tap();await btn('Select time zone Asia/Karachi').tap();await btn('Review timezone impact').tap();
  await confirmation.waitFor();assert.equal(await confirmation.isEnabled(),true);assert.equal(applies,0);assert.equal(await page.evaluate(k=>localStorage.getItem(k),protectedKey),protectedRaw);
 }
 await confirmation.tap();await btn('Save reviewed timezone').scrollIntoViewIfNeeded();
 await page.screenshot({path:out+'/'+width+'-timezone-apply-confirm.png'});
 await btn('Save reviewed timezone').tap();await page.getByText(/Could not confirm the save/).waitFor();
 assert.equal(applies,1);assert.equal(profile.timezone,'UTC');
 await btn('Retry exact reviewed save').tap();await page.getByText(/Time zone saved: Asia\/Karachi/).waitFor();
 assert.equal(applies,2);assert.equal(profile.timezone,'Asia/Karachi');
 await page.screenshot({path:out+'/'+width+'-timezone-applied.png'});
 await btn('Settings').tap();await openSettingsSection(page,'calendar');await page.getByText(/Saved time zone: Asia\/Karachi/).waitFor();
 await page.getByText(/The calendar clock changed. Review your location/).waitFor();
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),protectedKey),protectedRaw);
 await btn('Close settings').tap();await page.goto(site+'#/chat');await page.reload();
 const composer=page.getByRole('textbox',{name:'Message X',exact:true});await composer.waitFor();
 await btn('Quick actions').tap();const check=btn('Check open time');await check.waitFor();
 await page.waitForFunction(()=>{const e=document.querySelector('[aria-label="Check open time"]');return e&&e.getAttribute('aria-disabled')!=='true'&&!e.disabled;});await btn('Close quick actions').tap();
 const send=async value=>{await composer.fill(value);await btn('Send message').tap();};
 await send('What do I have on 2027-03-12?');const overview=page.getByTestId('dated-life-overview');
 await overview.getByText('01:30 · Networks exam sitting',{exact:true}).waitFor();
 await overview.getByText(/Protected · Exam sitting.*original UTC/).waitFor();
 await page.screenshot({path:out+'/'+width+'-pinned-exam-after-apply.png'});
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),protectedKey),protectedRaw);
 await btn('Close day overview').tap();await send('What do I have on 2027-03-11?');await overview.waitFor();assert.equal(await overview.getByText(/Networks exam sitting/).count(),0);
 assert.deepEqual(errors,[]);
 console.log(width+'px: blocked review, explicit confirmation, uncertain exact-ID retry, saved profile and prayer review warning passed');
 }finally{await ctx.close();}
}}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
