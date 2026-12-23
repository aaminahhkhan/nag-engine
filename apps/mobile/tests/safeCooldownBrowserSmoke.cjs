const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-safe-cooldown-shots';
fs.mkdirSync(out,{recursive:true});
const today='2026-12-23',user={id:'00000000-0000-4000-8000-000000000071',aud:'authenticated',role:'authenticated',email:'cooldown-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
const fixture={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const wait=async predicate=>{for(let i=0;i<120;i++){if(predicate())return;await new Promise(r=>setTimeout(r,50));}throw new Error('Expected fixture request did not arrive');};
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const [w,h] of [[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},timezoneId:w===430?'UTC':'Asia/Karachi',locale:'en-GB',isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'});
  try{
   const page=await ctx.newPage(),errors=[],events=[],shutdowns=[],writes=[];
   if(process.env.LIFEQUEST_QA_CPU_THROTTLE){const cdp=await ctx.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:Number(process.env.LIFEQUEST_QA_CPU_THROTTLE)});}
   let status='pending',until=null,count=3,delayState=false,releaseState=null;
   let profile={display_name:'Nora',gender:'unset',timezone:'Asia/Karachi',onboarded_at:today+'T00:00:00Z',prayer_location:null,intensity:2,nags_enabled:true,quiet_hours_start:null,quiet_hours_end:null};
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
      if(delayState){delayState=false;await new Promise(resolve=>{releaseState=resolve;});}
      data={level:2,xp_total:status==='done'?20:0,coins:status==='done'?4:0,trust:0,streak_current:0,streak_best:0,shutdowns_today:count,cooldown_until:until};
    }
    if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine')data=[{id:'task1',title:'Read a chapter',kind:'one_off',effort:2,important:false,schedule_time:null,duration_min:20}];
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+today)data=[{id:'occ1',task_id:'task1',occurrence_date:today,status,xp_awarded:status==='done'?20:0,coins_awarded:status==='done'?4:0,scheduled_at:null}];
    if(u.pathname.endsWith('/rest/v1/events'))data=events.slice().reverse();
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),req=route.request().postDataJSON();data={};
     if(action==='log_owned_event'){
      if(!events.some(e=>e.client_event_id===req.p_client_event_id))events.push({id:req.p_client_event_id,client_event_id:req.p_client_event_id,received_at:req.p_occurred_at,occurred_at:req.p_occurred_at,type:req.p_type,payload:req.p_payload,screen:req.p_screen});
      data={client_event_id:req.p_client_event_id,logged:true};
     }
     if(action==='apply_owned_shutdown_cooldown'){
      assert.equal(req.p_expected_owner,user.id);assert.equal(req.p_reason,'poke_spam');
      assert(req.p_request_id&&req.p_requested_at);
      shutdowns.push(req);count=4;
      until=new Date(Date.parse(req.p_requested_at)+1800000).toISOString();
      data={outcome:'started',request_id:req.p_request_id,server_now:req.p_requested_at,cooldown_until:until,shutdowns_today:count,duration_seconds:1800};
      events.push({id:req.p_request_id,client_event_id:req.p_request_id,received_at:req.p_requested_at,occurred_at:req.p_requested_at,type:'shutdown_started',payload:{cooldown_until:until},screen:'home'});
     }
     assert.notEqual(action,'apply_shutdown_cooldown','Legacy non-idempotent RPC is no longer used');
     if(action==='complete_occurrence'||action==='uncomplete_occurrence'){
      assert.equal(req.p_occurrence_id,'occ1');writes.push(action);status=action==='complete_occurrence'?'done':'pending';
      data={occurrence_id:'occ1',xp_total:status==='done'?20:0,coins:status==='done'?4:0,level:2};
     }
    }
    return route.fulfill({status:200,headers,json:data});
   });
   await page.goto(site);
   const poke=page.getByRole('button',{name:'Poke X',exact:true});
   await poke.waitFor();await page.getByText('Read a chapter',{exact:true}).first().waitFor();
   for(let i=0;i<16;i++)await poke.tap();
   await page.clock.fastForward(1000);
   await wait(()=>shutdowns.length===1);
   await page.getByTestId('x-cooldown-notice').waitFor();
   assert.equal(await page.getByRole('button',{name:'X is taking a break',exact:true}).isEnabled(),false);
   await page.goto(site+'#/room');
   const overlay=page.getByTestId('cooldownOverlay');
   await overlay.getByRole('heading',{name:'Give me a minute.',exact:true}).waitFor();
   assert(await overlay.getByText('Breaks today: 4',{exact:true}).isVisible());
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   const health=overlay.getByRole('button',{name:'Open health log',exact:true});
   const box=await health.boundingBox();assert(box&&box.height>=44&&box.y+box.height<=h);
   await page.screenshot({path:out+'/break-'+w+'.png'});
   await overlay.getByRole('button',{name:'Open Agenda',exact:true}).tap();
   const task=page.getByTestId('agenda-blue-hour-review').getByRole('checkbox',{name:/Read a chapter/});
   await task.waitFor();assert.equal(await overlay.count(),0);
   await task.tap();await page.waitForFunction(()=>document.querySelector('[role="checkbox"][aria-label*="Read a chapter"]')?.getAttribute('aria-checked')==='true');
   await task.tap();await page.waitForFunction(()=>document.querySelector('[role="checkbox"][aria-label*="Read a chapter"]')?.getAttribute('aria-checked')==='false');
   assert.deepEqual(writes,['complete_occurrence','uncomplete_occurrence']);
   await page.goto(site+'#/chat');await overlay.waitFor();
   await overlay.getByRole('button',{name:'Open health log',exact:true}).tap();
   await page.getByRole('heading',{name:'Medication & supplements',exact:true}).waitFor();
   await page.getByRole('button',{name:'Add reminder',exact:true}).tap();
   await page.getByRole('textbox',{name:'Medication name',exact:true}).fill('Fictional QA reminder');
   await page.getByRole('textbox',{name:'Dose as written',exact:true}).fill('1');
   await page.getByRole('textbox',{name:'Dose unit',exact:true}).fill('tablet');
   await page.getByRole('textbox',{name:'Medication reminder time',exact:true}).fill('09:00');
   await page.getByRole('textbox',{name:'Medication instruction source',exact:true}).fill('Fictional test label');
   await page.getByRole('button',{name:'Save reminder',exact:true}).tap();
   await page.getByRole('button',{name:'Not sure: Fictional QA reminder at 09:00',exact:true}).tap();
   await page.getByText('09:00 · Not sure',{exact:true}).waitFor();
   assert.equal(await overlay.count(),0);
   await page.screenshot({path:out+'/health-'+w+'.png'});
   delayState=true;
   await page.reload();await page.getByText('09:00 · Not sure',{exact:true}).waitFor();
   assert.equal(shutdowns.length,1);
   await wait(()=>typeof releaseState==='function');
   const home=page.getByRole('button',{name:'Home',exact:true});
   const before=await home.boundingBox();assert(before);
   releaseState();
   // The server cooldown can arrive after health restoration. It must not
   // move an already-visible navigation target to a different tap position.
   await page.getByTestId('x-cooldown-notice').waitFor();
   const after=await home.boundingBox();assert(after);
   assert(Math.abs(after.y-before.y)<1,'Late cooldown moved the Home button');
   await home.tap();
   await page.waitForURL(url=>url.hash==='');
   // The medication store restores independently of the profile query. Wait
   // until the signed-in Home identity is loaded before opening Settings.
   await page.getByText('Nora',{exact:true}).waitFor();
   await page.getByRole('button',{name:'Settings',exact:true}).tap();
   await page.getByRole('heading',{name:'Profile & Settings',exact:true}).waitFor();
   await page.getByRole('button',{name:'Close settings',exact:true}).tap();
   await page.goto(site+'#/chat');await overlay.waitFor();
   await page.clock.fastForward(31*60000);
   await overlay.waitFor({state:'hidden'});
   await page.getByRole('textbox',{name:'Message X',exact:true}).waitFor();
   assert.equal(shutdowns.length,1,'Expired cooldown must not immediately restart');
   assert.deepEqual(errors,[]);
   console.log('Safe cooldown '+w+'px: real poke trigger, persisted game pause, Agenda complete/undo, health log + reload, Settings and expiry PASS');
  }catch(error){console.error('Safe cooldown failure',w,ctx.pages()[0]?.url(),await ctx.pages()[0]?.locator('body').innerText().catch(()=>''));await ctx.pages()[0]?.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw error;}finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
