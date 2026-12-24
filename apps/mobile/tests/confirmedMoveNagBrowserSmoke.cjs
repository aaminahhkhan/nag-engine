const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-confirmed-move-shots';
fs.mkdirSync(out,{recursive:true});
const day='2026-12-23',tomorrow='2026-12-24',owner='00000000-0000-4000-8000-000000000242',taskId='00000000-0000-4000-8000-000000000243',occ='00000000-0000-4000-8000-000000000244';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'move-nag@example.invalid',app_metadata:{},user_metadata:{},created_at:day+'T00:00:00Z'};
const session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
async function wait(pred){for(let i=0;i<120;i++){if(pred())return;await new Promise(r=>setTimeout(r,50))}throw Error('Expected canonical nag receipt did not arrive');}
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'});
  try{
   const page=await ctx.newPage(),errors=[],events=[],shown=[],calls=[];
   page.on('pageerror',e=>errors.push(e.message));
   let when=day,clock='18:00',at=new Date(day+'T18:00:00+05:00').toISOString(),count=0,serial=500,title='Prepare notes';
   const receipts=new Map(),claims=new Map(),claimCalls=[];let peerPage=null;
   const source=()=>({id:occ,task_id:taskId,day:when,title,effort:2,important:false,minutes:15,status:'pending',clock:clock+':00',task_clock:clock+':00',at,override:false});
   const record=async(target,time,path)=>{
      const next=new Date(target+'T'+time.slice(0,5)+':00+05:00').toISOString();
      if(next===at&&target===when)return;
      const later=Date.parse(next)>Date.parse(at);if(later)count++;
      const now=await page.evaluate(()=>new Date().toISOString());
      calls.push({later,count,path});
      events.push({id:uuid(serial++),client_event_id:uuid(serial++),user_id:owner,type:'task_move_confirmed',screen:'agenda',occurred_at:now,received_at:now,payload:{task_id:taskId,occurrence_id:occ,later,later_count:count,from:at,to:next,from_day:when,to_day:target}});
      at=next;when=target;clock=time.slice(0,5);
   };
   const profile={user_id:owner,display_name:'Nora',gender:'unset',timezone:'Asia/Karachi',onboarded_at:day+'T00:00:00Z',prayer_location:null,intensity:2,nags_enabled:true,quiet_hours_start:null,quiet_hours_end:null};
   await page.clock.install({time:new Date(day+'T10:00:00+05:00')});
   await page.addInitScript(s=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s))},session);
   // Legacy UI telemetry is deliberately forged-looking; it must never trigger.
   events.push({id:uuid(serial++),client_event_id:uuid(serial++),user_id:owner,type:'task_rescheduled',screen:'agenda',occurred_at:day+'T04:59:30Z',received_at:day+'T04:59:30Z',payload:{task_id:taskId,occurrence_id:occ,later:true,later_count:5,from:day+'T12:00:00Z',to:at,to_day:day}});
   const handle=async route=>{
    const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(method==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user;
    if(u.pathname.endsWith('/rest/v1/profiles'))data=profile;
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine')data=[{id:taskId,title,kind:'one_off',effort:2,important:false,schedule_time:clock,duration_min:15}];
    if(u.pathname.endsWith('/rest/v1/task_occurrences')){
     const q=u.searchParams.getAll('occurrence_date');
     if(q.includes('eq.'+when)||q.some(v=>v.startsWith('gt.')&&when>v.slice(3)))data=[{id:occ,task_id:taskId,occurrence_date:when,status:'pending',xp_awarded:0,coins_awarded:0,scheduled_at:at,planned_clock:clock}];
    }
    if(u.pathname.endsWith('/rest/v1/events')){
     assert.equal(u.searchParams.get('user_id'),'eq.'+owner);
     const q=u.searchParams.get('received_at');data=events.filter(e=>(!q?.startsWith('gte.')||e.received_at>=q.slice(4))&&!(peerPage&&route.request().frame().page()===peerPage&&e.type==='nag_shown'&&e.payload.rule_id==='B5_repeated_move')).sort((a,b)=>b.received_at.localeCompare(a.received_at)||b.id.localeCompare(a.id));
    }
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
     if(action==='move_reviewed_one_off_task'){
      assert.equal(args.p_expected_at,at);assert.equal(args.p_occurrence_id,occ);assert.equal(args.p_expected_day,when);
      await record(args.p_target_day,args.p_time,'move');data={outcome:'moved',scheduled_at:at,occurrence_date:when};
     }
     if(action==='review_one_off_edit'){
      assert.equal(args.expected_owner,owner);assert.equal(args.occurrence_id,occ);
      data={owner_id:owner,today:day,zone:profile.timezone,occurrence_id:occ,outcome:'review',source:source()};
     }
     if(action==='reviewed_one_off_edit_status'){
      data=receipts.get(args.p_request_id)??{owner_id:owner,request_id:args.p_request_id,outcome:'none'};
     }
     if(action==='save_reviewed_one_off_edit'){
      const expected=source(),c=args.p_change;
      assert.deepEqual(args.p_source,expected);assert.equal(args.expected_owner,owner);assert.equal(c.action,'edit');
      assert.equal(c.minutes,15);assert.equal(c.effort,2);assert.equal(c.important,false);
      await record(c.day,c.clock,'edit');title=c.title;
      data={owner_id:owner,request_id:args.p_request_id,outcome:'saved',task_id:taskId,occurrence_id:occ,day:when,clock:clock+':00',at,review:{zone:args.expected_zone,today:args.expected_today,source:args.p_source,change:c}};
      receipts.set(args.p_request_id,data);
     }
     if(action==='claim_passive_nag'){
      const r=args.p_request;assert.equal(r.owner_id,owner);assert.equal(r.rule_id,'B5_repeated_move');
      assert.equal(r.day,day);assert.equal(r.zone,profile.timezone);
      const e=events.find(e=>e.client_event_id===r.target.event_id&&e.type==='task_move_confirmed');
      assert(e);assert.equal(r.reminder_key,'move/'+e.client_event_id);assert.deepEqual(r.target,{kind:'move',task_id:taskId,occurrence_id:occ,event_id:e.client_event_id,target_day:when,target_ms:Date.parse(at),event_ms:Date.parse(e.occurred_at)});
      const prior=claims.has(r.reminder_key);claimCalls.push({key:r.reminder_key,prior});
      if(!prior)claims.set(r.reminder_key,r.claim_id);
      data={...r,outcome:prior?'already_claimed':'claimed'};
     }
     if(action==='log_owned_event'){
      data={client_event_id:args.p_client_event_id,logged:true};
      if(!events.some(e=>e.client_event_id===args.p_client_event_id)){
       const e={id:args.p_client_event_id,client_event_id:args.p_client_event_id,user_id:owner,type:args.p_type,screen:args.p_screen,occurred_at:args.p_occurred_at,received_at:args.p_occurred_at,payload:args.p_payload};events.push(e);
       if(e.type==='nag_shown'&&e.payload.rule_id==='B5_repeated_move'){assert.equal(e.payload.passive_claim_id,claims.get(e.payload.reminder_key));shown.push(e);}
      }
     }
     assert.ok(!['complete_occurrence','uncomplete_occurrence','apply_owned_shutdown_cooldown','apply_owned_toggle_lock'].includes(action),'No penalty or completion on a move');
    }
    return route.fulfill({status:200,headers,json:data});
   };await ctx.route('https://lifequest-demo.invalid/**',handle);
   const btn=name=>page.getByRole('button',{name,exact:true});
   await page.goto(site+'#/agenda');await page.getByRole('checkbox',{name:/Prepare notes/}).waitFor();
   async function move(time,target=day){
    if(when===day){await btn('Actions for Prepare notes').tap();await btn('Move Prepare notes').tap();}
    else {await page.getByRole('tab',{name:'Coming up',exact:true}).tap();await btn('Move upcoming Prepare notes').tap();}
    const dialog=page.getByRole('dialog',{name:'Move task'});await dialog.waitFor();
    if(target!==when)await dialog.getByRole('button',{name:target===day?'Today':'24 Dec 2026',exact:true}).tap();
    await dialog.getByRole('textbox',{name:'New task time'}).fill(time);await dialog.getByRole('button',{name:'Save new time',exact:true}).tap();
    await dialog.waitFor({state:'hidden'});
    if(when===day)await page.getByRole('checkbox',{name:new RegExp('Prepare notes '+time)}).waitFor();
    else await page.getByRole('tab',{name:'Coming up',exact:true}).tap();
   }
   async function edit(time,target=when){
    if(when===day){await btn('Actions for '+title).tap();await btn('Edit '+title).tap();}
    else {await page.getByRole('tab',{name:'Coming up',exact:true}).tap();await btn('Edit upcoming '+title).tap();}
    const editor=page.getByTestId('reviewed-one-off-editor');
    await editor.getByRole('textbox',{name:'Task title'}).waitFor();
    await editor.getByRole('textbox',{name:'Task date'}).fill(target);
    await editor.getByRole('textbox',{name:'Schedule time'}).fill(time);
    await editor.getByRole('button',{name:'Save reviewed changes'}).tap();await editor.waitFor({state:'hidden'});
    if(when===day)await page.getByRole('checkbox',{name:new RegExp(title+' '+time)}).waitFor();
    else await page.getByRole('tab',{name:'Coming up',exact:true}).tap();
   }
   assert.equal(shown.length,0);
   await move('19:00');assert.equal(shown.length,0);
   await edit('20:00');assert.equal(shown.length,0);
   await edit('18:00',tomorrow);
   await wait(()=>shown.length===1);assert.ok(shown[0].payload.line_text.includes('Prepare notes'));
   assert.ok(shown[0].payload.reminder_key.startsWith('move/'));assert.deepEqual(calls.map(c=>c.count),[1,2,3]);assert.deepEqual(calls.map(c=>c.path),['move','edit','edit']);
   await page.getByText(shown[0].payload.line_text,{exact:true}).waitFor();
   await page.screenshot({path:out+'/confirmed-move-'+w+'.png'});
   // A separately signed-in browser has no local history and the fixture
   // deliberately withholds the already shown event. The shared claim wins.
   const peer=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:'Asia/Karachi'});
   try{
    peerPage=await peer.newPage();await peerPage.clock.install({time:new Date(await page.evaluate(()=>new Date().toISOString()))});
    await peerPage.addInitScript(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),session);
    await peer.route('https://lifequest-demo.invalid/**',handle);
    await peerPage.goto(site+'#/agenda');await peerPage.getByRole('tab',{name:'Coming up',exact:true}).tap();
    await wait(()=>claimCalls.some(c=>c.prior&&c.key===shown[0].payload.reminder_key));
    assert.equal(shown.length,1);assert.equal(await peerPage.getByText(shown[0].payload.line_text,{exact:true}).count(),0);
   }finally{await peer.close();peerPage=null;}
   await page.reload();await page.getByRole('tab',{name:'Coming up',exact:true}).tap();
   await page.clock.fastForward(31_000);assert.equal(shown.length,1,'Display receipt survives reload');
   if(w===320){
    await move('17:00',tomorrow);assert.equal(shown.length,1); // earlier, count unchanged
    await move('19:00',tomorrow);assert.equal(shown.length,1);
    await edit('20:00',tomorrow);await wait(()=>shown.length===2);
    assert.deepEqual(calls.map(c=>c.count),[1,2,3,3,4,5]);
   }
   assert.deepEqual(errors,[]);
   console.log('Confirmed move '+w+'px: real Agenda move and ordinary edit, exact third/fifth receipt, no first/two/earlier, future target, independent signed-in context dedup, reload and no reward mutation PASS');
  }finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
