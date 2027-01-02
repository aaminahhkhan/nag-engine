const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-agenda-window-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000601',day='2026-12-23',zone='Asia/Karachi';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'window@example.invalid',app_metadata:{},user_metadata:{},created_at:day+'T00:00Z'};
const session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const taskId='00000000-0000-4000-8000-000000000602',occId='00000000-0000-4000-8000-000000000603';
const tomorrow='2026-12-24',at=(time,date=day)=>new Date(date+'T'+time+':00+05:00').toISOString();
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference',locale:'en-GB'});
  try{
   const page=await ctx.newPage(),errors=[],writes=[],moves=[];
   page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(day+'T16:00:00+05:00')});
   await page.addInitScript(session=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session));},session);
   let clock=null,scheduled=null,occurrenceDay=day;const receipts=new Map();
   const source=()=>({id:occId,task_id:taskId,title:'Prepare lecture',day:occurrenceDay,effort:2,important:true,minutes:25,status:'pending',clock:clock?clock+':00':null,task_clock:clock?clock+':00':null,at:scheduled,override:false});
   const tasks=()=>[
    {id:taskId,title:'Prepare lecture',kind:'one_off',effort:2,important:true,schedule_time:clock,duration_min:25},
    {id:'long',title:'Long assignment',kind:'one_off',effort:2,important:false,schedule_time:null,duration_min:60},
    {id:'meeting',title:'Fixed meeting',kind:'one_off',effort:2,important:false,schedule_time:'18:20',duration_min:25},
    {id:'late',title:'Later class',kind:'one_off',effort:2,important:false,schedule_time:'20:00',duration_min:30}
   ];
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(method==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user;
    if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:day+'T00:00Z',prayer_location:null,intensity:1,nags_enabled:false};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine')data=tasks();
    if(u.pathname.endsWith('/rest/v1/task_occurrences')){
     const qs=u.searchParams.getAll('occurrence_date');
     data=tasks().map(t=>{const date=t.id===taskId?occurrenceDay:day;return {id:t.id===taskId?occId:'occ-'+t.id,task_id:t.id,occurrence_date:date,status:'pending',xp_awarded:0,coins_awarded:0,scheduled_at:t.schedule_time?at(t.schedule_time,date):null,planned_clock:t.schedule_time};})
      .filter(o=>qs.every(q=>q.startsWith('eq.')?o.occurrence_date===q.slice(3):q.startsWith('gt.')?o.occurrence_date>q.slice(3):q.startsWith('lte.')?o.occurrence_date<=q.slice(4):true));
    }
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
     if(action==='move_reviewed_one_off_task'){
      moves.push(args);assert.equal(args.p_occurrence_id,occId);assert.equal(args.p_expected_timezone,zone);
      if(moves.length===1){assert.equal(args.p_target_day,day);assert.equal(args.p_time,'18:55');assert.equal(args.p_expected_at,null);}
      else {assert.equal(moves.length,2);assert.equal(args.p_target_day,tomorrow);assert.equal(args.p_time,'18:00');assert.equal(args.p_expected_at,at('18:55'));}
      clock=args.p_time;occurrenceDay=args.p_target_day;scheduled=at(clock,occurrenceDay);data={outcome:'moved',scheduled_at:scheduled,occurrence_date:occurrenceDay};
     }else if(action==='review_chat_move_sources'){
      assert.equal(args.expected_owner,owner);assert.equal(args.p_title,'Prepare lecture');
      data={owner_id:owner,today:day,zone,title:args.p_title,outcome:'review',sources:[source()]};
     }else if(action==='review_one_off_edit'){
      assert.equal(args.expected_owner,owner);assert.equal(args.occurrence_id,occId);
      data={owner_id:owner,today:day,zone,occurrence_id:occId,outcome:'review',source:source()};
     }else if(action==='reviewed_one_off_edit_status'){
      data=receipts.get(args.p_request_id)??{owner_id:owner,request_id:args.p_request_id,outcome:'none'};
     }else if(action==='save_reviewed_one_off_edit'){
      assert.deepEqual(args.p_source,source());assert.equal(args.expected_owner,owner);assert.equal(args.p_change.day,tomorrow);assert.equal(args.p_change.clock,'18:00');
      moves.push(args);clock=args.p_change.clock;occurrenceDay=args.p_change.day;scheduled=at(clock,occurrenceDay);
      data={owner_id:owner,request_id:args.p_request_id,outcome:'saved',task_id:taskId,occurrence_id:occId,day:occurrenceDay,clock:clock+':00',at:scheduled,review:{zone:args.expected_zone,today:args.expected_today,source:args.p_source,change:args.p_change}};
      receipts.set(args.p_request_id,data);
     }else if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
     else if(/mark_prayer|complete_occurrence|create_task|purchase|award|create_reviewed_promise|adjust_trust/.test(action))writes.push(action);
    }else if(u.pathname.includes('/rest/v1/')&&method!=='GET')writes.push(u.pathname);
    return route.fulfill({status:200,headers,json:data});
   });
   const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
   const plan=page.getByTestId('agenda-day-preview');
   await page.goto(site+'#/agenda');await page.getByRole('checkbox',{name:/Prepare lecture/}).waitFor();
   await b('Plan or rest').tap();await b('Plan the rest of today').tap();await plan.waitFor();
   await b('Choose my own free window').tap();assert.equal(await f('Day plan start').inputValue(),'');assert.equal(await f('Day plan end').inputValue(),'');
   await b('Review this window').tap();await t('Choose start and end times on today’s profile calendar.').waitFor();
   await f('Day plan start').fill('15:30');await f('Day plan end').fill('19:30');await b('Review this window').tap();await t('Choose a future start and a later end, without a clock change.').waitFor();
   await f('Day plan start').fill('18:00');await f('Day plan end').fill('19:05');await b('Review this window').tap();
   await plan.getByText('18:00 – 19:05',{exact:true}).waitFor();await plan.getByText('Doesn’t fit this window',{exact:true}).waitFor();
   assert.equal(await b('Review time for Prepare lecture').count(),0);assert.equal(await plan.getByText('Later class',{exact:true}).count(),0);
   await f('Day plan end').fill('19:30');await plan.waitFor({state:'hidden'});await b('Review this window').tap();
   await plan.getByText('18:00 – 19:30',{exact:true}).waitFor();await b('Review time for Prepare lecture').waitFor();
   await b('Keep the first 25 min of this window free').tap();await plan.getByText('First 25 min of this window kept free of new suggestions.',{exact:true}).waitFor();
   await plan.getByText(/18:55.*19:20.*Suggestion/).waitFor();assert.equal(moves.length,0);
   await plan.getByText('18:00 – 19:30',{exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/window-'+w+'.png'});
   await b('Review time for Prepare lecture').tap();const dialog=page.getByRole('dialog',{name:'Review suggested time'});await dialog.waitFor();await dialog.getByRole('button',{name:'Cancel review'}).tap();assert.equal(moves.length,0);
   await b('Back to tasks').tap();await page.evaluate(()=>location.hash='#/chat');
   await f('Message X').waitFor();await f('Message X').fill('Plan my day from 7pm to 6pm');await b('Send message').tap();await t(/Tell me both times with AM or PM/).waitFor();assert.equal(moves.length,0);
   await f('Message X').fill('Plan my day from 6pm to 7:30 pm');await b('Send message').tap();
   await plan.getByText('18:00 – 19:30',{exact:true}).waitFor();assert.equal(await f('Day plan start').inputValue(),'18:00');assert.equal(await f('Day plan end').inputValue(),'19:30');assert.equal(moves.length,0);
   await b('Review time for Prepare lecture').tap();await dialog.waitFor();
   // Simulate a same-document storage change without a peer StorageEvent. A
   // stale local planning read must not allow the canonical task mutation.
   const staleKey=w===390?'@lifequest/project-cards/v1/'+owner:'@lifequest/protected-time/v1/'+owner;
   await page.evaluate(({key,w,day})=>localStorage.setItem(key,w===390?'[]':JSON.stringify({version:1,entries:[{id:'late-local',title:'New private break',kind:'rest',day,time:'18:55',minutes:35}]})),{key:staleKey,w,day});
   await dialog.getByRole('button',{name:'Save suggested time'}).tap();
   await t('Study or protected-time plans aren’t available. Try again after they open.').waitFor();assert.equal(moves.length,0);
   await page.evaluate(key=>localStorage.removeItem(key),staleKey);
   await page.reload();await page.getByRole('checkbox',{name:/Prepare lecture/}).waitFor();
   await page.evaluate(()=>location.hash='#/chat');await f('Message X').waitFor();await f('Message X').fill('Plan my day from 6pm to 7:30 pm');await b('Send message').tap();
   await plan.getByText('18:00 – 19:30',{exact:true}).waitFor();
   await b('Review time for Prepare lecture').tap();await dialog.getByRole('button',{name:'Save suggested time'}).tap();await dialog.waitFor({state:'hidden'});
   assert.equal(moves.length,1);await page.getByRole('checkbox',{name:/Prepare lecture.*18:55/}).waitFor();
   await page.evaluate(()=>location.hash='#/chat');await f('Message X').waitFor();
   const send=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
   await send('Move Prepare lecture to tomorrow at 3');await t(/Tell me the exact task name, day and time/).waitFor();assert.equal(moves.length,1);
   await send('Move Prepare lecture to Wednesday at 6pm');await t(/Choose today, tomorrow, or an exact date/).waitFor();assert.equal(moves.length,1);
   await send('Move Prepare lecture to Thursday at 6 pm');
   const moveDialog=page.getByTestId('reviewed-one-off-editor');await moveDialog.waitFor();
   assert.equal(await moveDialog.getByRole('textbox',{name:'Schedule time',exact:true}).inputValue(),'18:00');
   assert.equal(await moveDialog.getByRole('textbox',{name:'Task date',exact:true}).inputValue(),tomorrow);assert.equal(moves.length,1);
   await page.screenshot({path:out+'/natural-x-move-'+w+'.png'});
   await moveDialog.getByRole('button',{name:'Close',exact:true}).tap();await moveDialog.waitFor({state:'hidden'});assert.equal(moves.length,1);
   await send('Move Prepare lecture to Thursday at 6pm');await moveDialog.waitFor();
   await moveDialog.getByRole('button',{name:'Save reviewed changes',exact:true}).tap();await moveDialog.waitFor({state:'hidden'});assert.equal(moves.length,2);
   await b('Agenda').tap();await page.getByRole('tab',{name:'Coming up',exact:true}).tap();await page.getByText('Prepare lecture',{exact:true}).waitFor();
   assert.equal(occurrenceDay,tomorrow);assert.equal(clock,'18:00');
   assert.equal(writes.length,0);assert.deepEqual(errors,[]);
   console.log(w+'px: explicit profile window, invalid/expired input, bounded suggestions/rest, edit invalidation, X natural window and move handoff, cancel, stale local records and exact canonical saves PASS');
  }catch(e){await ctx.pages()[0]?.screenshot({path:out+'/failed-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
