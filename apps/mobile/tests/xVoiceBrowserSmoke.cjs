const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-voice-shots';
fs.mkdirSync(out,{recursive:true});
const today='2026-12-23',start=new Date(today+'T06:00:00Z'),user={id:'00000000-0000-4000-8000-000000000071',aud:'authenticated',role:'authenticated',email:'voice-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
const fixture={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const wait=async check=>{for(let i=0;i<120;i++){if(check())return;await new Promise(r=>setTimeout(r,50));}throw new Error('Expected fixture action did not arrive');};
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const [w,h,trust,intensity,greeting] of [[320,700,20,1,'Hey.'],[390,844,60,2,'Oi, hello!'],[430,900,80,3,'There you are!']]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:'Asia/Karachi'});
  try{
   const page=await ctx.newPage(),errors=[],shown=[],unexpectedWrites=[],rows=Array.from({length:4},(_,i)=>({id:'t'+i,occ:'o'+i,title:i===3?'Last QA chapter':'Already logged '+i,status:i===3?'pending':'done'}));
   const events=rows.slice(0,3).map((r,i)=>({id:id(i+10),client_event_id:id(i+10),type:'task_completed',screen:'home',payload:{task_id:r.id,occurrence_id:r.occ},occurred_at:new Date(start.getTime()-3000+i*1000).toISOString(),received_at:new Date(start.getTime()-3000+i*1000).toISOString()}));
   page.on('pageerror',e=>errors.push(e.message));
   await page.clock.install({time:start});
   await page.addInitScript(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),fixture);
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user;
    if(u.pathname.endsWith('/rest/v1/profiles'))data={display_name:'Nora',gender:'unset',timezone:'Asia/Karachi',onboarded_at:today+'T00:00:00Z',prayer_location:null,intensity,nags_enabled:true,quiet_hours_start:null,quiet_hours_end:null};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:5,xp_total:30,coins:6,trust,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine')data=rows.map(r=>({id:r.id,title:r.title,kind:'one_off',effort:2,important:false,schedule_time:null,duration_min:20}));
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+today)data=rows.map(r=>({id:r.occ,task_id:r.id,occurrence_date:today,status:r.status,xp_awarded:r.status==='done'?2:0,coins_awarded:0,scheduled_at:null}));
    if(u.pathname.endsWith('/rest/v1/events'))data=events.slice().reverse();
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),req=route.request().postDataJSON();data={};
     if(action==='complete_occurrence'){assert.equal(req.p_occurrence_id,'o3');rows[3].status='done';data={occurrence_id:'o3',xp_total:40,coins:8,level:5};}
     if(/^(create_task|create_reviewed_task|save_reviewed_task_creation|create_chat_task_batch|complete_occurrence|move_reviewed_one_off_task|delete_task|x_rewards_action|purchase_shop_item|award_achievement)$/.test(action))unexpectedWrites.push(action);
     if(action==='log_owned_event'){
      if(!events.some(e=>e.client_event_id===req.p_client_event_id)){
       const event={id:req.p_client_event_id,client_event_id:req.p_client_event_id,received_at:req.p_occurred_at,occurred_at:req.p_occurred_at,type:req.p_type,payload:req.p_payload,screen:req.p_screen};
       events.push(event);if(event.type==='nag_shown'&&event.payload.rule_id==='D2_bulk_mark')shown.push(event);
      }
      data={client_event_id:req.p_client_event_id,logged:true};
     }
    }
    return route.fulfill({status:200,headers,json:data});
   });
   await page.goto(site+'#/agenda');
   await page.getByTestId('agenda-blue-hour-review').getByRole('checkbox',{name:/Last QA chapter/}).tap();
   await wait(()=>shown.length>=1);
   assert.equal(shown[0].payload.beat_index,0);assert(shown[0].payload.sequence_id);
   if(w===390){
    await page.evaluate(()=>location.hash='#/chat');
    await page.getByRole('textbox',{name:'Message X',exact:true}).waitFor();
    await page.clock.fastForward(3500);
    assert.equal(shown.length,1,'Leaving the screen must not persist an unseen second beat');
   }else{
    await page.clock.fastForward(3500);await wait(()=>shown.length===2);
    assert.equal(shown[1].payload.beat_index,1);
    assert.equal(shown[1].payload.sequence_id,shown[0].payload.sequence_id);
    assert.notEqual(shown[1].payload.line_id,shown[0].payload.line_id);
    await page.goto(site+'#/chat');
   }
   const message=page.getByRole('textbox',{name:'Message X',exact:true}),send=async s=>{await message.fill(s);await page.getByRole('button',{name:'Send message',exact:true}).tap();};
   await send('heyyy x');await page.getByText(greeting,{exact:true}).waitFor();
   await send('heyyy x');assert.equal(await page.getByText(greeting,{exact:true}).count(),1);
   await send("I'm bored");await send('Are you there?');await send('Motivate me');
   await page.screenshot({path:out+'/voice-'+w+'.png'});
   const historyKey='@lifequest/chat-voice-history/v1/'+user.id;
   await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)||'{}').lines?.length>=5,historyKey);
   const stored=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).lines,historyKey);
   assert(stored.includes(greeting));assert(!stored.includes('heyyy x'),'Only authored X lines are saved, never user text');
   await Promise.all([page.waitForResponse(r=>r.url().includes('/rest/v1/user_state')),page.reload()]);await message.waitFor();
   // The profile and bounded authored-line history are both restored.
   await page.clock.fastForward(250);
   await send('heyyy x');
   const third=w===320?'Hello, hello.':w===390?'Hey. What’s the latest?':'Oh, hey, pal.';
   await page.getByText(third,{exact:true}).waitFor();
   assert.equal(await page.getByText(greeting,{exact:true}).count(),0,'Reload does not reset authored greeting rotation');
   const countBefore=events.filter(e=>e.type==='task_completed'||e.type==='task_created').length,mutationsBefore=unexpectedWrites.length;
   const hes=w===320?'Not sure yet? That’s okay.':w===390?'Mm? Not convinced yet?':'Hey. No pressure, pal.';
   const pause=w===320?'Sure. Take your time.':w===390?'Mm. Go ahead when you’re ready.':'Yeah, take your time, pal.';
   const confused=w===320?'Which part didn’t make sense?':w===390?'Wait, did I make that more confusing than it needed to be?':'Oh, my bad if that was unclear. Which bit?';
   const frustrated=w===320?'Ugh. What happened?':w===390?'Uh-oh. What happened?':'Oof. Alright, tell me what happened.';
   for(const [input,reply] of [['idk',hes],['hold on',pause],['im confused',confused],['ugh',frustrated]]){
     await send(input);await page.getByText(reply,{exact:true}).waitFor();
   }
   await page.waitForFunction(({key,reply})=>JSON.parse(localStorage.getItem(key)||'{}').lines?.includes(reply),{key:historyKey,reply:frustrated});
   const storedNew=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).lines,historyKey);
   assert(storedNew.includes(hes)&&storedNew.includes(pause)&&storedNew.includes(confused));assert(!storedNew.includes('idk'));
   assert.equal(events.filter(e=>e.type==='task_completed'||e.type==='task_created').length,countBefore);assert.equal(unexpectedWrites.length,mutationsBefore);assert.equal(await page.getByRole('textbox',{name:'Draft task title',exact:true}).count(),0);
   if(process.env.LIFEQUEST_QA_SHOTS)await page.screenshot({path:out+'/x-casual-fragments-'+w+'.png'});
   await Promise.all([page.waitForResponse(r=>r.url().includes('/rest/v1/user_state')),page.reload()]);await message.waitFor();await page.clock.fastForward(250);
   await send('idk');
   const nextHes=w===320?'Mm. No rush.':w===390?'Well, we don’t have to settle it this second.':'Okay, we can figure it out later.';
   await page.getByText(nextHes,{exact:true}).waitFor();
   assert.equal(await page.getByText(hes,{exact:true}).count(),0);

   assert.deepEqual(errors,[]);
   console.log('X voice '+w+'px: real bulk-mark dialogue, delivered/canceled beat receipt, trust + intensity chat and no repeated greeting PASS');
  }finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
