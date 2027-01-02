const {openSettingsSection}=require('./settingsNavigation.cjs');
const {passiveClaimFixture}=require('./passiveClaimFixture.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-evening-review-shots';
fs.mkdirSync(out,{recursive:true});
const today='2026-12-23',owner='00000000-0000-4000-8000-000000000391';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'evening-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
const session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
async function wait(pred){for(let i=0;i<140;i++){if(pred())return;await new Promise(r=>setTimeout(r,50))}throw Error('Expected evening review receipt did not arrive');}
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'});
  try{
   const page=await ctx.newPage(),errors=[],events=[],shown=[],patches=[],writes=[],agendaReads=[],claimService=passiveClaimFixture(owner);
   page.on('pageerror',e=>errors.push(e.message));
   let day=today,notesDone=false;
   let profile={user_id:owner,display_name:'Nora',gender:'unset',timezone:'Asia/Karachi',onboarded_at:today+'T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:true,quiet_hours_start:null,quiet_hours_end:null,evening_review_time:null};
   const tasks=[
    {id:'notes',title:'Prepare notes',clock:null,minutes:20,status:'pending'},
    {id:'answers',title:'Check answers',clock:null,minutes:15,status:'pending'},
    {id:'done',title:'Read chapter',clock:null,minutes:15,status:'done'},
    {id:'future',title:'Later work',clock:'22:00',minutes:20,status:'pending'},
    {id:'active',title:'Working now',clock:'20:50',minutes:30,status:'pending'},
    {id:'unresolved',title:'Unknown clock',clock:'19:00',minutes:20,status:'pending'},
    {id:'skip',title:'Optional rest',clock:null,minutes:10,status:'skipped'},
   ];
   await page.clock.install({time:new Date(today+'T20:55:00+05:00')});
   await page.addInitScript(s=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s))},session);
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    const reply=(data,status=200)=>route.fulfill({status,headers,json:data});
    if(method==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user;
    if(u.pathname.endsWith('/rest/v1/profiles')){
     if(method==='PATCH'){
      const args=route.request().postDataJSON();patches.push(args);
      assert.equal(u.searchParams.get('user_id'),'eq.'+owner);
      assert.equal(u.searchParams.get('timezone'),'eq.Asia/Karachi');
      // Every changed column must have an exact old-value predicate; untouched review clocks must not be written.
      for(const key of Object.keys(args)){
       const saved=profile[key]??null;
       assert.equal(u.searchParams.get(key),saved===null?'is.null':'eq.'+(typeof saved==='object'?JSON.stringify(saved):String(saved)),key);
      }
      profile={...profile,...args};data={user_id:owner};
     }else data=profile;
    }
    if(u.pathname.endsWith('/rest/v1/user_state'))data={user_id:owner,level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine')data=tasks.map(t=>({id:t.id,title:t.title,kind:'one_off',effort:2,important:false,schedule_time:t.clock,duration_min:t.minutes}));
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+day){
     agendaReads.push(Date.now());
     data=tasks.map(t=>({id:'occ-'+t.id,task_id:t.id,occurrence_date:day,status:t.id==='notes'&&notesDone?'done':t.status,xp_awarded:0,coins_awarded:0,planned_clock:t.clock,scheduled_at:t.clock&&t.id!=='unresolved'?new Date(day+'T'+t.clock+':00+05:00').toISOString():null}));
    }
    if(u.pathname.endsWith('/rest/v1/events')){
     const q=u.searchParams.get('received_at');
     data=events.filter(e=>!q?.startsWith('gte.')||e.received_at>=q.slice(4)).sort((a,b)=>b.received_at.localeCompare(a.received_at)||b.id.localeCompare(a.id));
    }
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
     if(action==='claim_passive_nag')data=claimService.claim(args);
     if(action==='log_owned_event'){
      data={client_event_id:args.p_client_event_id,logged:true};
      if(!events.some(e=>e.client_event_id===args.p_client_event_id)){
       const e={id:args.p_client_event_id,client_event_id:args.p_client_event_id,user_id:owner,type:args.p_type,screen:args.p_screen,occurred_at:args.p_occurred_at,received_at:args.p_occurred_at,payload:args.p_payload};events.push(e);
       if(e.type==='nag_shown'&&e.payload.rule_id==='B3_evening_review')shown.push(e);
      }
     }else if(/(complete_occurrence|uncomplete_occurrence|apply_owned_shutdown|apply_owned_toggle|adjust_trust|award|purchase)/.test(action))writes.push(action);
    }
    return reply(data);
   });
   const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true});
   const settings=async()=>{await b('Settings').tap();await page.getByRole('heading',{name:'Profile & Settings',exact:true}).waitFor()};
   await page.goto(site);await page.getByText('Nora',{exact:true}).waitFor();assert.equal(shown.length,0);
   await settings();await openSettingsSection(page,'checkins');await f('Evening review time').fill('24:00');await b('Save changes').tap();
   await page.getByText('Enter an evening review time in 24-hour HH:MM format, or leave it blank.',{exact:true}).waitFor();assert.equal(patches.length,0);
   await f('Evening review time').fill('21:00');await b('Save changes').tap();await page.getByRole('heading',{name:'Profile & Settings',exact:true}).waitFor({state:'hidden'});assert.equal(profile.evening_review_time,'21:00:00');
   // Settings protects the selected review. Closing it in the window requires a fresh visible canonical snapshot.
   await settings();await openSettingsSection(page,'checkins');assert.equal(await f('Evening review time').inputValue(),'21:00');
   await f('Evening review time').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/evening-setting-'+w+'.png'});
   await page.clock.fastForward(6*60000);assert.equal(shown.length,0);
   const readsBefore=agendaReads.length;
   await b('Close settings').tap();await wait(()=>shown.length===1);
   assert.ok(agendaReads.length>readsBefore,'evening review must read fresh canonical tasks');
   assert.equal(shown[0].payload.reminder_key,'evening-review/'+today);
   assert.match(shown[0].payload.line_text,/2 tasks/);
   await page.getByText(shown[0].payload.line_text,{exact:true}).waitFor();
   await page.screenshot({path:out+'/evening-nag-'+w+'.png'});
   if(w===320){
    // A remotely completed task changes the factual count; the stale bubble must disappear.
    notesDone=true;await page.getByRole('button',{name:'Agenda',exact:true}).tap();await b('Refresh').tap();
    await page.getByText(shown[0].payload.line_text,{exact:true}).waitFor({state:'hidden'});
   }
   await page.goto(site);await page.reload();await page.getByText('Nora',{exact:true}).waitFor();await page.clock.fastForward(1*60000);assert.equal(shown.length,1,'same-date receipt survives reload');
   if(w===390){
    await settings();await openSettingsSection(page,'reminders');await f('Quiet hours start').fill('20:00');await f('Quiet hours end').fill('22:30');await b('Save changes').tap();
    await page.getByRole('heading',{name:'Profile & Settings',exact:true}).waitFor({state:'hidden'});
   }else if(w===430){
    await settings();await openSettingsSection(page,'checkins');await b('Turn off evening review').tap();await b('Save changes').tap();
    await page.getByRole('heading',{name:'Profile & Settings',exact:true}).waitFor({state:'hidden'});assert.equal(profile.evening_review_time,null);
   }
   if(w!==320){day='2026-12-24';await page.clock.fastForward(24*60*60000);await page.reload();await page.getByText('Nora',{exact:true}).waitFor();await page.clock.fastForward(1*60000);assert.equal(shown.length,1,'quiet hours or explicit off suppress the next review');}
   assert.deepEqual(writes,[],'Evening review never closes, marks or penalizes tasks');assert.deepEqual(errors,[]);
   console.log('Evening review '+w+'px: chosen time, invalid input refusal, protected silence, fresh canonical count, stale bubble, exact persisted receipt and quiet/off PASS');
  }finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
