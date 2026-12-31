const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/';
const A='00000000-0000-4000-8000-000000000071',B='00000000-0000-4000-8000-000000000072',today='2026-12-23';
const authKey='sb-lifequest-demo-auth-token',key=(part,id)=>'@lifequest/'+part+'/v1/'+id,receipt=key('deleted-account',A);
const session=id=>({access_token:'offline-deletion-test-only-'+id,refresh_token:'fixture-refresh-only',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:{id,aud:'authenticated',role:'authenticated',email:'delete-'+id.slice(-2)+'@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'}});
const profile=owner=>({user_id:owner,display_name:owner===A?'Nora':'Lina',gender:'unset',timezone:'Asia/Karachi',onboarded_at:today+'T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null});
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const [w,h] of [[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:'Asia/Karachi'});
  try{
   const page=await ctx.newPage(),errors=[],attempts=[];
   let owner=A,deleted=false,outcome='wrong-password';
   page.on('pageerror',e=>errors.push(e.message));
   await page.clock.install({time:new Date(today+'T08:00:00Z')});
   await page.addInitScript(({authKey,first,A,B})=>{
     if(localStorage.getItem('deletion-fixture-seeded'))return;
     localStorage.setItem('deletion-fixture-seeded','yes');
     localStorage.setItem(authKey,JSON.stringify(first));
     const k=(part,id)=>'@lifequest/'+part+'/v1/'+id;
     localStorage.setItem(k('project-cards',A),'[]');
     localStorage.setItem(k('offline-agenda-draft',A),'{A-private-offline-draft');
     localStorage.setItem(k('offline-status-intent',A),'{A-private-offline-check');
     localStorage.setItem(k('offline-status-intent',B),'{B-private-offline-check');
     localStorage.setItem(k('focus-reward-retry',A),'{A-private-focus-reward-retry');
     localStorage.setItem(k('agenda-schedule-retry',A),'{A-private-agenda-schedule-retry');
     localStorage.setItem(k('offline-agenda-draft',B),'{B-private-offline-draft');
     localStorage.setItem(k('focus-reward-retry',B),'{B-private-focus-reward-retry');
     localStorage.setItem(k('agenda-schedule-retry',B),'{B-private-agenda-schedule-retry');
     localStorage.setItem(k('agenda-readback',A),'{A-private-readback');
     localStorage.setItem(k('agenda-readback',B),'{B-private-readback');
     localStorage.setItem(k('chat-syllabus-review',A),'{A-private-syllabus-review');
     localStorage.setItem(k('chat-syllabus-review',B),'{B-private-syllabus-review');
     localStorage.setItem(k('device-chat-history',A),'{A-private-chat');localStorage.setItem(k('device-chat-history',B),'{B-private-chat');
     localStorage.setItem(k('plan-advice-pacing',A),JSON.stringify({version:1,owner:A,days:['2026-12-23']}));
     localStorage.setItem(k('plan-advice-pacing',B),JSON.stringify({version:1,owner:B,days:['2026-12-22']}));
     localStorage.setItem(k('planner-memory',A),'{A-private-damaged-note');
     localStorage.setItem(k('planner-memory',B),'{B-private-damaged-note');
     localStorage.setItem(k('daily-care',A),'{A-private-care');
     localStorage.setItem(k('daily-care',B),'{B-private-care');
     localStorage.setItem(k('medications',A),'{"version":1,"reminders":[],"records":[]}');
     localStorage.setItem(k('achievement-notes',A),'{A-written-damaged-note');
     localStorage.setItem(k('achievement-notes',B),'{B-written-note');
     localStorage.setItem(k('achievement-proof',A)+'/corrupt/child','A proof');
     localStorage.setItem(k('achievement-proof',B)+'/proof-2','B proof');
     localStorage.setItem('@lifequest/event_queue','legacy-unknown-owner');
     localStorage.setItem('@lifequest/guest-installation/v1','guest-installation');
   },{authKey,first:session(A),A,B});
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    const reply=(json,status=200)=>route.fulfill({json,status,headers});
    if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});
    if(u.pathname==='/auth/v1/logout')return route.fulfill({status:204,headers});
    if(u.pathname==='/auth/v1/token'){
     const email=route.request().postDataJSON().email;owner=[A,B].find(id=>session(id).user.email===email);
     assert(owner);assert.notEqual(owner,A,'deleted fixture must not sign in again');return reply(session(owner));
    }
    if(u.pathname==='/auth/v1/user')return reply(session(owner).user);
    if(u.pathname==='/functions/v1/delete-account'){
     const body=route.request().postDataJSON();
     assert.equal(body.expected_owner,A);assert.equal(body.confirmation,'DELETE');assert.equal(owner,A);
     assert.equal(typeof body.password,'string');attempts.push(outcome);
     if(outcome==='wrong-password')return reply({error:'Password confirmation failed'},403);
     if(outcome==='wrong-receipt')return reply({deleted:true,deleted_owner:B});
     if(outcome==='uncertain')return reply({error:'simulated response lost'},503);
     deleted=true;return reply({deleted:true,deleted_owner:A});
    }
    let data=[];
    if(u.pathname.endsWith('/rest/v1/profiles'))data=profile(owner);
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.includes('/rpc/')){data={};if(u.pathname.endsWith('/rpc/log_owned_event')){const req=route.request().postDataJSON();assert.equal(req.p_expected_owner,owner);assert(!(deleted&&owner===A),'retired owner should not send new events');data={client_event_id:req.p_client_event_id,logged:true};}}
    return reply(data);
   });
   const btn=name=>page.getByRole('button',{name,exact:true});
   const pbox=page.getByLabel('Account password for deletion',{exact:true});
   const confirm=page.getByRole('textbox',{name:'Type DELETE to confirm',exact:true});
   const read=k=>page.evaluate(key=>localStorage.getItem(key),k);
   await page.goto(site);await page.getByText('Nora',{exact:true}).waitFor();
   await btn('Settings').scrollIntoViewIfNeeded();await btn('Settings').tap();
   try{await page.getByTestId('profile-settings-sheet').waitFor();await btn('Your data & privacy').scrollIntoViewIfNeeded();await btn('Your data & privacy').tap();}catch(e){console.error('Settings navigation failure',w,await page.locator('body').innerText());await page.screenshot({path:'/tmp/lq-delete-settings-fail-'+w+'.png'});throw e;}
   await btn('Review account deletion').tap();assert.equal(await btn('Prepare export').count(),0);assert.equal(await page.getByRole('checkbox').count(),0);
   await page.getByTestId('account-deletion-review').scrollIntoViewIfNeeded();await page.screenshot({path:(process.env.LIFEQUEST_QA_SHOTS||'/tmp')+'/lifequest-deletion-review-'+w+'.png'});
   await pbox.fill('fictional-wrong-password');await confirm.fill('yes');
   assert.equal(await btn('Permanently delete account').isEnabled(),false);assert.equal(attempts.length,0);
   await btn('Cancel account deletion').tap();assert.equal(await page.getByTestId('account-deletion-review').count(),0);assert.equal(await btn('Prepare export').count(),1);
   await btn('Review account deletion').tap();assert.equal(await btn('Prepare export').count(),0);assert.equal(await page.getByRole('checkbox').count(),0);
   await pbox.fill('fictional-wrong-password');await confirm.fill('DELETE');await btn('Permanently delete account').tap();
   await page.getByText('Password or account confirmation failed. No device data was removed.',{exact:true}).waitFor();
   assert.equal(await read(key('planner-memory',A)),'{A-private-damaged-note');assert.equal(await read(key('device-chat-history',A)),'{A-private-chat');assert.equal(await read(receipt),null);
   assert.equal(await pbox.inputValue(),'','Password not kept after attempt');
   outcome='wrong-receipt';await pbox.fill('fictional-password');await btn('Permanently delete account').tap();
   await page.getByText(/Account deletion was not confirmed. Your device records were kept/).waitFor();
   assert.equal(await read(receipt),null);assert.equal(await read(key('daily-care',A)),'{A-private-care');assert.equal(await read(key('medications',A)),'{"version":1,"reminders":[],"records":[]}');
   outcome='uncertain';await pbox.fill('fictional-password');await btn('Permanently delete account').tap();
   await page.getByText(/Account deletion was not confirmed. Your device records were kept/).waitFor();
   assert.equal(await read(key('planner-memory',A)),'{A-private-damaged-note');
   assert.equal(await read(key('chat-syllabus-review',A)),'{A-private-syllabus-review');assert.equal(await read(key('offline-agenda-draft',A)),'{A-private-offline-draft');assert.equal(await read(key('offline-status-intent',A)),'{A-private-offline-check');assert.equal(await read(key('focus-reward-retry',A)),'{A-private-focus-reward-retry');assert.equal(await read(key('agenda-schedule-retry',A)),'{A-private-agenda-schedule-retry');
   assert.equal(await read(key('plan-advice-pacing',A)),JSON.stringify({version:1,owner:A,days:['2026-12-23']}),'Unconfirmed deletion preserves pacing receipt');
   outcome='confirmed';await pbox.fill('fictional-password');await btn('Permanently delete account').tap();
   await page.getByRole('heading',{name:'Sign in',exact:true}).waitFor();
   await page.getByText(/Account deleted. Its saved data on this device was removed/).waitFor();
   assert.equal(await read(receipt),'confirmed');
   assert.equal(await read(key('plan-advice-pacing',A)),null);
   assert.equal(await read(key('plan-advice-pacing',B)),JSON.stringify({version:1,owner:B,days:['2026-12-22']}));

   assert.equal(await read(key('planner-memory',A)),null);assert.equal(await read(key('device-chat-history',A)),null);assert.equal(await read(key('device-chat-history',B)),'{B-private-chat');assert.equal(await read(key('chat-syllabus-review',A)),null);assert.equal(await read(key('chat-syllabus-review',B)),'{B-private-syllabus-review');assert.equal(await read(key('medications',A)),null);assert.equal(await read(key('daily-care',A)),null);assert.equal(await read(key('daily-care',B)),'{B-private-care');
   assert.equal(await read(key('achievement-notes',A)),null);assert.equal(await read(key('achievement-notes',B)),'{B-written-note');
   assert.equal(await read(key('achievement-proof',A)+'/corrupt/child'),null);assert.equal(await read(key('offline-agenda-draft',A)),null);assert.equal(await read(key('offline-status-intent',A)),null);assert.equal(await read(key('offline-status-intent',B)),'{B-private-offline-check');assert.equal(await read(key('focus-reward-retry',A)),null);assert.equal(await read(key('focus-reward-retry',B)),'{B-private-focus-reward-retry');assert.equal(await read(key('agenda-schedule-retry',A)),null);assert.equal(await read(key('agenda-schedule-retry',B)),'{B-private-agenda-schedule-retry');assert.equal(await read(key('agenda-readback',A)),null);assert.equal(await read(key('offline-agenda-draft',B)),'{B-private-offline-draft');assert.equal(await read(key('agenda-readback',B)),'{B-private-readback');
   assert.equal(await read(key('planner-memory',B)),'{B-private-damaged-note');assert.equal(await read(key('achievement-proof',B)+'/proof-2'),'B proof');
   assert.equal(await read('@lifequest/event_queue'),'legacy-unknown-owner');assert.equal(await read('@lifequest/guest-installation/v1'),'guest-installation');
   assert.deepEqual(attempts,['wrong-password','wrong-receipt','uncertain','confirmed']);
   // Simulate a stale token and a leftover written by an earlier installed app.
   await page.evaluate(({authKey,stale,lateKey})=>{localStorage.setItem(authKey,JSON.stringify(stale));localStorage.setItem(lateKey,'late old copy')},{authKey,stale:session(A),lateKey:key('planner-memory',A)});
   await page.reload();await page.getByRole('heading',{name:'Sign in',exact:true}).waitFor();
   assert.equal(await read(key('planner-memory',A)),null);assert.equal(await read(key('planner-memory',B)),'{B-private-damaged-note');
   assert.equal(await page.getByText('Nora',{exact:true}).count(),0);
   await page.getByRole('textbox',{name:'Email',exact:true}).fill(session(B).user.email);
   await page.getByLabel('Password',{exact:true}).fill('fictional-other-password');await btn('Sign in').tap();
   try{await page.getByText('Lina',{exact:true}).waitFor({timeout:12000});}catch(e){console.log('After B sign-in:',(await page.locator('body').innerText()).slice(0,900));await page.screenshot({path:'/tmp/lq-delete-b-fail-'+w+'.png'});throw e;}assert.equal(await read(key('planner-memory',B)),'{B-private-damaged-note');
   assert.deepEqual(errors,[]);
   console.log(w+'px account deletion: explicit password and confirmation, failed/uncertain receipts preserve data, exact confirmed purge, restart quarantine and B isolated PASS');
  }finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
