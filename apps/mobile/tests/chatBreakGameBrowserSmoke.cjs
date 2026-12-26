const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-break-game-shots';
fs.mkdirSync(out,{recursive:true});
const today='2026-12-23',user={id:'00000000-0000-4000-8000-000000000071',aud:'authenticated',role:'authenticated',email:'break-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
const fixture={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const [w,h] of [[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},timezoneId:w===430?'UTC':'Asia/Karachi',locale:'en-GB',isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'});
  try{
   const page=await ctx.newPage(),errors=[],events=[],writes=[];
   if(process.env.LIFEQUEST_QA_CPU_THROTTLE){const cdp=await ctx.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:Number(process.env.LIFEQUEST_QA_CPU_THROTTLE)});}
   const status='pending';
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
   const game=page.getByTestId('x-break-game'),menu=page.getByTestId('x-break-menu');
   await field.waitFor();
   // Ordinary shorthand and emoji are read as social input, not a new task,
   // and real X reply rotation survives a cold reload without persisting user text.
   await send('im so tired rn 😴');await page.getByText('Oof. Long day?',{exact:true}).waitFor();
   await send('I can’t focus rn');await page.getByText('Okay. What’s the bit you’re stuck on?',{exact:true}).waitFor();
   await send('I feel lonely 😔');await page.getByText('Ah. I’m sorry it’s been like that. Want to talk about it?',{exact:true}).waitFor();
   assert.equal(await menu.count(),0);assert.deepEqual(writes,[]);
   const voiceKey='@lifequest/chat-voice-history/v1/'+user.id;await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)||'{"lines":[]}').lines.includes('Okay. What’s the bit you’re stuck on?'),voiceKey);
   await page.reload();await field.waitFor();await send('I cant focus');await page.getByText('Too many things at once? Pick one to look at first.',{exact:true}).waitFor();
   const voiceLines=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'{"lines":[]}').lines,voiceKey);assert(!voiceLines.some(line=>line==='I can’t focus rn'||line==='I feel lonely 😔'));
   await page.screenshot({path:out+'/casual-voice-'+w+'.png'});
   await page.getByRole('button',{name:'Quick actions',exact:true}).tap();await page.getByRole('tab',{name:'Tasks',exact:true}).tap();await b('Draft several tasks').waitFor();await page.waitForFunction(()=>Array.from(document.querySelectorAll('[role="button"]')).some(e=>e.textContent==='Draft several tasks'&&e.getAttribute('aria-disabled')!=='true'));
   await send("I'm bored");await menu.waitFor();await b('Play riddles').tap();await game.getByText('Riddle · Round 1',{exact:true}).waitFor();
   await game.getByRole('button',{name:'Option 2: Menus',exact:true}).tap();
   await game.getByText('Correct!',{exact:true}).waitFor();
   await page.getByText(/Menus. Apparently we’re running a restaurant now/).waitFor();
   assert.equal(await game.getByRole('button',{name:'Option 2: Menus',exact:true}).isEnabled(),false);
   await page.screenshot({path:out+'/riddle-'+w+'.png'});
   await b('Next round').tap();await game.getByText('Riddle · Round 2',{exact:true}).waitFor();
   await send('Option 1');await game.getByText('The answer was Keyboard.',{exact:true}).waitFor();
   await b('Next round').tap();await game.getByText('Riddle · Round 3',{exact:true}).waitFor();
   await b('Skip round').tap();await game.getByText('Riddle · Round 4',{exact:true}).waitFor();
   await b('Stop game').tap();await game.waitFor({state:'hidden'});
   await send('Two truths and a lie');await game.getByText('Two truths and a lie · Round 1',{exact:true}).waitFor();
   await send('3');await game.getByText('Correct!',{exact:true}).waitFor();
   await b('Next round').tap();await game.getByText('Two truths and a lie · Round 2',{exact:true}).waitFor();
   await page.screenshot({path:out+'/truths-'+w+'.png'});
   await send('Add: Read notes');await game.waitFor({state:'hidden'});await page.getByText('I drafted a task for today. Check it before I put it on your list.',{exact:true}).waitFor();
   await send('Play a game');await page.getByText('Your review is still open. Finish or close it first; then we can play.',{exact:true}).waitFor();
   assert.equal(await menu.count(),0);assert.equal(await game.count(),0);
   await page.reload();await field.waitFor();assert.equal(await game.count(),0);
   await send('Play riddles');await game.getByText('Riddle · Round 1',{exact:true}).waitFor();
   await b('Stop game').tap();await game.waitFor({state:'hidden'});
   await send('Play riddles');await game.getByRole('button',{name:'Option 3: Keyboard',exact:true}).waitFor();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
   console.log('X break games '+w+'px: boredom menu, real choices and reactions, typed answers, next/skip/stop, planner review preserved, replay rotation, no reward or task writes PASS');
  }catch(error){console.error('Break game failure',w,await ctx.pages()[0]?.locator('body').innerText().catch(()=>''));throw error;}finally{await ctx.close();}
 }}finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
