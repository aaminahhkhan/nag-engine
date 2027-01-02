const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/';
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-task-clock-shots';
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true,channel:process.env.LIFEQUEST_QA_BROWSER_CHANNEL||undefined});
 try{
 for(const [width,height] of [[360,780],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width,height},timezoneId:'UTC',isMobile:true,hasTouch:true,locale:'en-GB'});
  try{
   const page=await ctx.newPage();const errors=[],writes=[];
   page.on('pageerror',e=>errors.push(e.message));
   const today='2027-03-14',user={id:'00000000-0000-4000-8000-000000000181',aud:'authenticated',role:'authenticated',email:'clock-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
   const session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
   const profile={display_name:'Nora',gender:'unset',timezone:'America/New_York',onboarded_at:today+'T00:00:00Z',prayer_location:{enabled:false},intensity:2,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
   const task={id:'routine-clock-review',title:'Early reading',kind:'routine',effort:2,important:true,schedule_time:'02:30:00',duration_min:20,recurrence:{days:[7]}};
   let occurrence={id:'occ-clock-review',task_id:task.id,occurrence_date:today,status:'pending',scheduled_at:null,planned_clock:'02:30:00',clock_override:false,xp_awarded:0,coins_awarded:0};
   await page.clock.install({time:new Date(today+'T06:00:00Z')});
   await page.addInitScript(f=>{if(location.hostname==='127.0.0.1')localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(f))},session);
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(method==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user;
    if(u.pathname.endsWith('/rest/v1/profiles'))data=profile;
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:0,coins:0,trust:20,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.endsWith('/rest/v1/tasks'))data=[task];
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+today)data=[occurrence];
    if(method==='PATCH'||method==='DELETE'||method==='PUT')writes.push(u.pathname);
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1);
     if(/(complete_occurrence|uncomplete_occurrence|move_one_off_task|move_reviewed_one_off_task|create_task|create_reviewed_task|mark_prayer)/.test(action))writes.push(action);
     data={};
     if(action==='repair_routine_occurrence_clock'){
      const args=route.request().postDataJSON();writes.push({action,args});
      assert.equal(args.p_occurrence_id,occurrence.id);assert.equal(args.p_expected_clock,'02:30:00');
      assert.equal(args.p_expected_day,today);assert.equal(args.p_expected_timezone,'America/New_York');
      if(args.p_time==='02:30')data={outcome:'time'};
      else {
       assert.equal(args.p_time,'09:00');occurrence={...occurrence,scheduled_at:today+'T13:00:00Z',planned_clock:'09:00:00',clock_override:true};
       data={outcome:'moved',scheduled_at:occurrence.scheduled_at,occurrence_date:today};
      }
     }
    }
    await route.fulfill({status:200,headers,json:data});
   });
   const btn=name=>page.getByRole('button',{name,exact:true});
   await page.goto(site);
   await page.getByText('Early reading',{exact:true}).waitFor();
   await page.getByText('Time needs review · no alarm',{exact:true}).waitFor();
   await page.screenshot({path:out+'/'+width+'-clock-home.png'});
   await btn('Agenda').tap();
   await page.getByRole('checkbox',{name:/Early reading.*Time needs review/}).waitFor();
   await page.screenshot({path:out+'/'+width+'-clock-agenda.png'});
   // The quick planner and day review must distinguish a clock-only
   // blocker from a missing estimate and open the exact routine repair.
   await btn('Plan or rest').tap();await btn('Suggest work for 25 minutes').tap();
   await page.getByText(/I don’t know when Early reading is scheduled/).waitFor();
   await btn('Review saved time for Early reading').tap();await page.getByRole('dialog',{name:'Review routine time'}).waitFor();
   await btn('Cancel review').tap();assert.deepEqual(writes,[]);
   await btn('Clear suggestion').tap();await btn('Plan the rest of today').tap();
   const plan=page.getByTestId('agenda-day-preview');
   await plan.getByText('Saved time needs review',{exact:true}).waitFor();assert.equal(await plan.getByText('No estimated minutes',{exact:true}).count(),0);
   await plan.getByRole('button',{name:'Review missing details for Early reading',exact:true}).tap();
   await page.getByRole('dialog',{name:'Review routine time'}).waitFor();await btn('Cancel review').tap();assert.deepEqual(writes,[]);
   await btn('Back to tasks').tap();
   await page.getByRole('tab',{name:'Timeline',exact:true}).tap();
   await page.getByRole('button',{name:/Open Early reading.*Time needs review; no alarm/}).waitFor();
   assert.equal(await page.getByText('Review',{exact:true}).count(),1);
   await page.screenshot({path:out+'/'+width+'-clock-timeline.png'});
   assert.deepEqual(writes,[]);
   await page.getByRole('button',{name:/Open Early reading.*Time needs review; no alarm/}).tap();
   await page.getByRole('dialog',{name:'Review routine time'}).waitFor();
   await page.getByText(/Only this entry changes/).waitFor();
   const newTime=page.getByRole('textbox',{name:'New task time'});
   await newTime.fill('02:30');await btn('Save this entry only').tap();
   await page.getByText('Pick a future time that leaves enough time to finish that day.').waitFor();
   assert.equal(writes.length,1);
   await newTime.fill('09:00');
   await page.screenshot({path:out+'/'+width+'-clock-repair-review.png'});
   await btn('Save this entry only').tap();
   await page.getByText('09:00',{exact:true}).waitFor();
   assert.equal(writes.length,2);assert.equal(writes.every(w=>w.action==='repair_routine_occurrence_clock'),true);
   await page.getByRole('tab',{name:'Coming up',exact:true}).tap();
   await page.getByRole('tab',{name:'Routines',exact:true}).tap();
   await page.getByText('Sun · 02:30',{exact:true}).waitFor();
   assert.deepEqual(errors,[]);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   console.log(width+'px: signed-in synthetic Home, Agenda and Timeline show unresolved clock; reviewed single repair preserves series');
  }finally{await ctx.close();}
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
