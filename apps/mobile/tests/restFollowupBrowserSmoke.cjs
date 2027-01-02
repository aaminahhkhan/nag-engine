const {openSettingsSection}=require('./settingsNavigation.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-rest-follow-shots';
fs.mkdirSync(out,{recursive:true});
const today='2026-12-23',user={id:'00000000-0000-4000-8000-000000000071',aud:'authenticated',role:'authenticated',email:'rest-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
const fixture={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const [w,h] of [[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},timezoneId:w===430?'UTC':'Asia/Karachi',locale:'en-GB',isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'});
  try{
   const page=await ctx.newPage(),errors=[],events=[],writes=[];
   if(process.env.LIFEQUEST_QA_CPU_THROTTLE){const cdp=await ctx.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:Number(process.env.LIFEQUEST_QA_CPU_THROTTLE)});}
   let status='pending';
   let profile={display_name:'Nora',gender:'unset',timezone:'Asia/Karachi',onboarded_at:today+'T00:00:00Z',prayer_location:null,intensity:2,nags_enabled:true,quiet_hours_start:null,quiet_hours_end:null};
   page.on('pageerror',e=>errors.push(e.message));
   await page.clock.install({time:new Date(today+'T11:00:00+05:00')});
   await page.addInitScript(s=>{if(location.hostname==='127.0.0.1'){
      localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s));
      localStorage.setItem('@lifequest/planner-memory/v1/'+s.user.id,JSON.stringify([{id:'rest-pref',text:'10 minutes rest',scope:'rest',kind:'preference',updatedAt:'2026-12-23T00:00:00Z',expiresOn:null,useInChat:false,plannerRestMinutes:10}]));
   }},fixture);
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user;
    if(u.pathname.endsWith('/rest/v1/profiles')){
     if(route.request().method()==='PATCH'){profile={...profile,...route.request().postDataJSON()};data={user_id:user.id};}
     else data=profile;
    }
    if(u.pathname.endsWith('/rest/v1/user_state')){
      data={level:2,xp_total:300,coins:60,trust:0,streak_current:0,streak_best:0,shutdowns_today:0,cooldown_until:null};
    }
    if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine')data=[{id:'task1',title:'Read a chapter',kind:'one_off',effort:2,important:false,schedule_time:null,duration_min:10}];
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+today)data=[{id:'occ1',task_id:'task1',occurrence_date:today,status,xp_awarded:0,coins_awarded:0,scheduled_at:null}];
    if(u.pathname.endsWith('/rest/v1/events'))data=events.slice().reverse();
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),req=route.request().postDataJSON();data={};
     if(action==='log_owned_event'){
      if(!events.some(e=>e.client_event_id===req.p_client_event_id))events.push({id:req.p_client_event_id,client_event_id:req.p_client_event_id,received_at:req.p_occurred_at,occurred_at:req.p_occurred_at,type:req.p_type,payload:req.p_payload,screen:req.p_screen});
      data={client_event_id:req.p_client_event_id,logged:true};
     }
     if(/^(complete_occurrence|uncomplete_occurrence|create_task|create_reviewed_task|create_chat_task_batch|x_rewards_action|adjust_trust)$/.test(action)){
      writes.push(action);
      data={occurrence_id:'occ1',xp_total:300,coins:60,level:2,xp_awarded:0,coins_awarded:0,daily_reward_limited:status==='done'};
     }
    }
    return route.fulfill({status:200,headers,json:data});
   });


   await page.goto(site+'#/chat');
   const field=page.getByRole('textbox',{name:'Message X'}),b=name=>page.getByRole('button',{name,exact:true});
   const send=async(text)=>{await field.fill(text);await b('Send message').tap()};
   const waiting=page.getByTestId('rest-followup-waiting'),ready=page.getByTestId('rest-followup-ready');
   await field.waitFor();await page.clock.fastForward(1000);
   const offer=async()=>{await send('I have 25 minutes free');await b('Suggest a task').tap();await b('Check in after my rest').tap();await waiting.waitFor();};
   await offer();assert.equal(await ready.count(),0);
   await page.screenshot({path:out+'/waiting-'+w+'.png'});
   await page.clock.fastForward(9*60000);assert.equal(await ready.count(),0);
   await page.clock.fastForward(60000);await ready.waitFor();await page.screenshot({path:out+'/ready-'+w+'.png'});
   assert.equal(await waiting.count(),0);
   if(w===320){
    await b('Suggest a task after rest').tap();await ready.waitFor({state:'hidden'});
    // After rest the actual remaining gap fits this 10-minute task; rest
    // is not charged a second time and no task is added/marked.
    assert.equal(await b('Skip rest this time').count(),0);
   }else{await b('Keep resting').tap();await ready.waitFor({state:'hidden'});}
   if(w===320){
    // A task completed remotely during the break is not suggested again.
    await offer();await page.clock.fastForward(10*60000);await ready.waitFor();
    status='done';await b('Suggest a task after rest').tap();
    await page.getByText('Nothing on today’s list fits. No need to fill the gap.',{exact:true}).waitFor();
    status='pending';await page.reload();await field.waitFor();await page.clock.fastForward(1000);
   }
   await offer();await b('Cancel rest check-in').tap();await waiting.waitFor({state:'hidden'});
   await page.clock.fastForward(11*60000);assert.equal(await ready.count(),0);
   await offer();await b('Home').tap();await page.getByText('Nora',{exact:true}).waitFor();
   await page.clock.fastForward(11*60000);await page.goto(site+'#/chat');await field.waitFor();
   assert.equal(await waiting.count(),0);assert.equal(await ready.count(),0);
   await offer();await field.fill('still writing...');
   await page.clock.fastForward(14*60000);assert.equal(await ready.count(),0);await field.fill('');
   assert.equal(await ready.count(),0,'expired rest cue cannot interrupt a later draft');
   await page.goto(site+'#/agenda');await b('Plan or rest').tap();await b('Suggest work for 25 minutes').tap();
   await page.getByText('10 min of your chosen rest still reserved.',{exact:true}).waitFor();
   await page.clock.fastForward(5*60000);await page.getByText('5 min of your chosen rest still reserved.',{exact:true}).waitFor();
   await page.clock.fastForward(5*60000);await page.getByText('Read a chapter · about 10 min',{exact:true}).waitFor();
   assert.equal(await page.getByText(/of your chosen rest still reserved/).count(),0);
   await page.goto(site);await b('Settings').tap();await openSettingsSection(page,'reminders');
   if(w===390){
    const [start,end]=await page.evaluate(()=>[5,30].map(min=>new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Karachi',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(Date.now()+min*60000))));
    await page.getByRole('textbox',{name:'Quiet hours start'}).fill(start);await page.getByRole('textbox',{name:'Quiet hours end'}).fill(end);
   }
   else {
    const reminders=page.getByLabel('X reminders',{exact:true});
    await reminders.waitFor();assert.equal(await reminders.isChecked(),true);
    await reminders.tap();
    await page.waitForFunction(()=>document.querySelector('[aria-label="X reminders"]')?.checked===false);
    assert.equal(await reminders.isChecked(),false,'The intended switch actually changed before saving');
   }
   await b('Save changes').tap();await page.getByRole('heading',{name:'Profile & Settings',exact:true}).waitFor({state:'hidden'});
   if(w!==390)assert.equal(profile.nags_enabled,false,'The actual Settings request persisted the off switch');
   else assert(profile.quiet_hours_start&&profile.quiet_hours_end,'The actual Settings request persisted quiet hours');
   await page.goto(site+'#/chat');await field.waitFor();
   if(w===390){await offer();await page.clock.fastForward(10*60000);await waiting.waitFor({state:'hidden'});assert.equal(await ready.count(),0);}
   await send('I have 25 minutes free');await b('Suggest a task').tap();
   await b('Skip rest this time').waitFor();assert.equal(await b('Check in after my rest').count(),0);

   assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
   console.log('Rest follow-up '+w+'px: explicit opt-in, anchored break, no second reserve, due choice, cancel, navigation and expired focused composer PASS');
  }catch(error){console.error('Rest follow-up failure',w,await ctx.pages()[0]?.locator('body').innerText().catch(()=>''));throw error;}finally{await ctx.close();}
 }}finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
