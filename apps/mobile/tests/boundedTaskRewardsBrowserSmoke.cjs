const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-bounded-task-rewards-shots';
fs.mkdirSync(out,{recursive:true});
const today='2026-12-23',user={id:'00000000-0000-4000-8000-000000000071',aud:'authenticated',role:'authenticated',email:'reward-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
const fixture={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const [w,h] of [[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},timezoneId:w===430?'UTC':'Asia/Karachi',locale:'en-GB',isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'});
  try{
   const page=await ctx.newPage(),errors=[],events=[],writes=[];
   if(process.env.LIFEQUEST_QA_CPU_THROTTLE){const cdp=await ctx.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:Number(process.env.LIFEQUEST_QA_CPU_THROTTLE)});}
   let status='pending';
   let profile={display_name:'Nora',gender:'unset',timezone:'Asia/Karachi',onboarded_at:today+'T00:00:00Z',prayer_location:null,intensity:2,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
   page.on('pageerror',e=>errors.push(e.message));
   await page.clock.install({time:new Date(today+'T11:00:00+05:00')});
   await page.addInitScript(s=>{if(location.hostname==='127.0.0.1')localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s));},fixture);
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user;
    if(u.pathname.endsWith('/rest/v1/profiles')){
     if(route.request().method()==='PATCH')profile={...profile,...route.request().postDataJSON()};
     data=profile;
    }
    if(u.pathname.endsWith('/rest/v1/user_state')){
      data={level:2,xp_total:300,coins:60,trust:0,streak_current:0,streak_best:0,shutdowns_today:0,cooldown_until:null};
    }
    if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine')data=[{id:'task1',title:'Read a chapter',kind:'one_off',effort:2,important:false,schedule_time:null,duration_min:20}];
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+today)data=[{id:'occ1',task_id:'task1',occurrence_date:today,status,xp_awarded:0,coins_awarded:0,scheduled_at:null}];
    if(u.pathname.endsWith('/rest/v1/events'))data=events.slice().reverse();
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),req=route.request().postDataJSON();data={};
     if(action==='log_owned_event'){
      if(!events.some(e=>e.client_event_id===req.p_client_event_id))events.push({id:req.p_client_event_id,client_event_id:req.p_client_event_id,received_at:req.p_occurred_at,occurred_at:req.p_occurred_at,type:req.p_type,payload:req.p_payload,screen:req.p_screen});
      data={client_event_id:req.p_client_event_id,logged:true};
     }
     if(action==='complete_occurrence'||action==='uncomplete_occurrence'){
      assert.equal(req.p_occurrence_id,'occ1');writes.push(action);status=action==='complete_occurrence'?'done':'pending';
      data={occurrence_id:'occ1',xp_total:300,coins:60,level:2,xp_awarded:0,coins_awarded:0,daily_reward_limited:status==='done'};
     }
    }
    return route.fulfill({status:200,headers,json:data});
   });
   await page.goto(site+'#/agenda');
   const agenda=page.getByTestId('agenda-blue-hour-review'),task=agenda.getByRole('checkbox',{name:/Read a chapter/});
   await task.waitFor();await task.tap();
   await agenda.getByText('Done · Progress recorded',{exact:true}).waitFor();
   assert.equal(await task.getAttribute('aria-checked'),'true');
   await agenda.getByText('1 of 1 done',{exact:true}).waitFor();
   await page.screenshot({path:out+'/agenda-'+w+'.png'});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await page.goto(site);await page.getByTestId('home-task-paper').getByText('Done · Progress recorded',{exact:true}).waitFor();
   await page.screenshot({path:out+'/home-'+w+'.png'});
   await page.goto(site+'#/agenda');await agenda.getByText('Done · Progress recorded',{exact:true}).waitFor();
   await task.tap();await page.waitForFunction(()=>document.querySelector('[role="checkbox"][aria-label*="Read a chapter"]')?.getAttribute('aria-checked')==='false');
   assert.deepEqual(writes,['complete_occurrence','uncomplete_occurrence']);
   assert.deepEqual(errors,[]);
   console.log('Bounded task rewards '+w+'px: normal complete, saved zero reward, Home and Agenda, reload and actual undo PASS');
  }catch(error){console.error('Bounded rewards failure',w,await ctx.pages()[0]?.locator('body').innerText().catch(()=>''));throw error;}finally{await ctx.close();}
 }}finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
