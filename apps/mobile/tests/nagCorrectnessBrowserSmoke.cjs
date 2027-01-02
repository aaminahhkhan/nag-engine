const {openPromiseView}=require('./promiseNavigation.cjs');
const {openSettingsSection}=require('./settingsNavigation.cjs');
const {passiveClaimFixture}=require('./passiveClaimFixture.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-nag-correctness-shots';
fs.mkdirSync(out,{recursive:true});
const today='2026-12-23',user={id:'00000000-0000-4000-8000-000000000071',aud:'authenticated',role:'authenticated',email:'nag-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
const session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const baseProfile={display_name:'Nora',gender:'unset',timezone:'Asia/Karachi',onboarded_at:today+'T00:00:00Z',prayer_location:null,intensity:2,nags_enabled:true,quiet_hours_start:null,quiet_hours_end:null};
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
async function install(page,ctx,{prayer=false,promiseBroken=false,intensity=2,nagsEnabled=true,quiet=false,invalidPromise=false}={}){
 const errors=[],shown=[],reads=[],claimService=passiveClaimFixture(user.id);
 const tid=t=>uid(1000+Number(t.id.slice(1))),oid=t=>uid(2000+Number(t.id.slice(1)));
 page.on('pageerror',error=>errors.push(error.message));
 await page.clock.install({time:new Date(today+'T11:59:30+05:00')});
 await page.addInitScript(s=>{if(location.hostname==='127.0.0.1')localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s))},session);
 let profile=prayer?{...baseProfile,prayer_location:{enabled:true,lat:31.4,lng:73.1,method:1,school:1}}:{...baseProfile,intensity,nags_enabled:nagsEnabled,...(quiet?{quiet_hours_start:"11:00",quiet_hours_end:"13:00"}:{})};
 let settled=false,verified=false;
 const tasks=prayer||promiseBroken?[]:[{id:'t1',title:'Chapter Alpha',at:today+'T07:00:00Z'},{id:'t2',title:'Worksheet Beta',at:today+'T07:04:00Z'},{id:'t3',title:'Review Gamma',at:today+'T07:07:00Z'},{id:'t4',title:'Notes Delta',at:today+'T07:10:00Z'},{id:'t5',title:'Study Epsilon',at:today+'T07:13:00Z'}];
 // Old history exceeds the previous 400-row limit. The newest receipts must
 // still load, and ties must use the stable received_at/id cursor.
 const events=Array.from({length:520},(_,i)=>{
  const time=new Date(Date.parse('2026-12-22T00:00:00Z')+i*1000).toISOString();
  return {id:uid(i+1),client_event_id:uid(i+1),received_at:time,type:'screen_viewed',screen:'home',payload:{screen:'home'},occurred_at:time};
 });
 if(promiseBroken){
   const time=new Date(Date.parse(today+'T11:59:30+05:00')-1000).toISOString();
   events.push({id:uid(900),client_event_id:uid(900),received_at:time,type:'promise_created',screen:'promises',payload:{text:'Already saved promise'},occurred_at:time});
 }
 await ctx.route('https://lifequest-demo.invalid/**',async route=>{
  const u=new URL(route.request().url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
  const reply=(data,status=200)=>route.fulfill({status,headers,json:data});
  if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});
  let data=[];
  if(u.pathname==='/auth/v1/user')data=user;
  if(u.pathname.endsWith('/rest/v1/profiles')){
   if(route.request().method()==='PATCH'){profile={...profile,...route.request().postDataJSON()};return reply({user_id:user.id});}
   data=profile;
   if(u.searchParams.get('select')==='timezone,evening_review_time,morning_review_time')verified=true;
  }
  if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
  if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine')data=tasks.map(t=>({id:tid(t),title:t.title,kind:'one_off',effort:2,important:false,schedule_time:t.at.slice(11,16),duration_min:30}));
  if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+today)data=tasks.map(t=>({id:oid(t),task_id:tid(t),occurrence_date:today,status:'pending',xp_awarded:0,coins_awarded:0,scheduled_at:t.at}));
  if(prayer&&u.pathname.endsWith('/rest/v1/prayer_occurrences'))data=[['fajr','05:00','06:44'],['dhuhr','07:30','10:00'],['asr','10:00','12:00'],['maghrib','12:00','14:00'],['isha','14:00','23:59']].map(([prayer,start,end])=>({id:'p-'+prayer,prayer,occurrence_date:today,status:'pending',window_start:today+'T'+start+':00Z',window_end:today+'T'+end+':00Z',xp_awarded:0,coins_awarded:0,marked_at:null,within_window:null}));
  if(prayer&&u.pathname.endsWith('/rest/v1/prayer_daily_locks'))data={locked:false,early_attempts:0,locked_until:null};
  if(u.pathname.endsWith('/rest/v1/events')){
    const order=u.searchParams.get('order');assert(order?.includes('received_at.desc'),'History must fetch newest receipts first');
    assert.equal(u.searchParams.get('user_id'),'eq.'+user.id);
    const q=u.searchParams.get('received_at'),before=u.searchParams.get('or');
    reads.push({q,before});
    let rows=events.slice().sort((a,b)=>b.received_at.localeCompare(a.received_at)||b.id.localeCompare(a.id));
    if(q?.startsWith('gte.'))rows=rows.filter(e=>e.received_at>=q.slice(4));
    if(before){const id=before.match(/id\.lt\.([0-9a-f-]+)/i)?.[1];assert(id);const index=rows.findIndex(e=>e.id===id);if(index>=0)rows=rows.slice(index+1);}
    data=rows.slice(0,Number(u.searchParams.get('limit')||500));
  }
  if(u.pathname.includes('/rpc/')){
    const action=u.pathname.split('/').at(-1),request=route.request().postDataJSON();data={};
    if(action==='claim_passive_nag')data=claimService.claim(request);
    if(action==='evaluate_promises'&&promiseBroken&&!settled){settled=true;data={ok:!invalidPromise,trust_delta:intensity===1?0:-2,broken_count:1,kept_count:0,trust:0};}
    if(action==='log_owned_event'){
      if(!events.some(e=>e.client_event_id===request.p_client_event_id)){
        const event={id:request.p_client_event_id,client_event_id:request.p_client_event_id,received_at:request.p_occurred_at,type:request.p_type,screen:request.p_screen,payload:request.p_payload,occurred_at:request.p_occurred_at};
        events.push(event);
        if(event.type==='nag_shown')shown.push(event);
      }
      data={client_event_id:request.p_client_event_id,logged:true};
    }
  }
  return reply(data);
 });
 return {errors,shown,reads,hasSettled:()=>settled&&verified};
}
const wait=async predicate=>{for(let i=0;i<100;i++){if(predicate())return;await new Promise(resolve=>setTimeout(resolve,50));}throw new Error('Expected fixture action did not arrive');};
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  for(const [w,h] of [[320,700],[390,844],[430,900]]){
   const ctx=await browser.newContext({viewport:{width:w,height:h},timezoneId:w===430?'UTC':'Asia/Karachi',locale:'en-GB',isMobile:true,hasTouch:true});
   try{
    const page=await ctx.newPage(),{shown,reads,errors}=await install(page,ctx);
    await page.goto(site+'#/help');
    await page.getByRole('heading',{name:'Help',exact:true}).waitFor();
    await wait(()=>reads.some(x=>x.before));
    await page.clock.fastForward(90_000);
    assert.equal(shown.length,0,'Help must not consume due reminder');
    await page.goto(site+'#/chat');
    await page.getByTestId('x-global-nag').getByText(/Chapter Alpha/).waitFor();
    await wait(()=>shown.length===1);
    assert.equal(shown[0].payload.rule_id,'B1_task_due_at_time');
    assert(shown[0].payload.reminder_key);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await page.screenshot({path:out+'/chat-nag-'+w+'.png'});
    await page.goto(site+'#/cards');await page.getByTestId('x-global-nag').waitFor({state:'hidden'});
    await page.goto(site+'#/chat');await page.reload();await page.getByRole('textbox',{name:'Message X',exact:true}).waitFor();
    await page.clock.fastForward(30_000);assert.equal(shown.filter(e=>e.payload.reminder_key===shown[0].payload.reminder_key).length,1);
    await page.goto(site);
    await page.getByRole('button',{name:'Settings',exact:true}).tap();
    await page.getByRole('heading',{name:'Profile & Settings',exact:true}).waitFor();
    await page.clock.fastForward(3*60_000);
    assert.equal(shown.length,1,'Open Settings must not consume another due task');
    await page.getByRole('button',{name:'Close settings',exact:true}).tap();
    await page.getByText(/Worksheet Beta/).first().waitFor();
    await wait(()=>shown.length===2);
    assert(shown[1].payload.line_text.includes('Worksheet Beta'));
    await page.goto(site+'#/promises');await openPromiseView(page,'new');
    const editor=page.getByRole('textbox',{name:'Promise text',exact:true});
    await editor.fill('I am writing a promise');
    await page.clock.fastForward(3*60_000);
    assert.equal(shown.length,2,'Drafting a promise must not consume task nag');
    await editor.blur();
    await wait(()=>shown.length===3);
    assert(shown[2].payload.line_text.includes('Review Gamma'));
    if(w===390){
      await page.goto(site);
      await page.getByRole('button',{name:'Settings',exact:true}).tap();
      await openSettingsSection(page,'reminders');await page.getByRole('switch',{name:'X reminders',exact:true}).tap();
      await page.getByRole('button',{name:'Save changes',exact:true}).tap();
      await page.getByRole('heading',{name:'Profile & Settings',exact:true}).waitFor({state:'hidden'});
      await page.goto(site+'#/chat');
      await page.clock.fastForward(3*60000);assert.equal(shown.length,3,'Off switch prevents a new task nag');
      await page.goto(site);
      await page.getByRole('button',{name:'Settings',exact:true}).tap();
      await openSettingsSection(page,'reminders');await page.getByRole('switch',{name:'X reminders',exact:true}).tap();
      await page.getByRole('textbox',{name:'Quiet hours start',exact:true}).fill('12:00');
      await page.getByRole('textbox',{name:'Quiet hours end',exact:true}).fill('13:00');
      await page.getByRole('button',{name:'Save changes',exact:true}).tap();
      await page.getByRole('heading',{name:'Profile & Settings',exact:true}).waitFor({state:'hidden'});
      await page.goto(site+'#/chat');
      await page.clock.fastForward(3*60000);assert.equal(shown.length,3,'Profile-zone quiet hours stop a new task nag');
      assert(!shown.some(e=>/Notes Delta|Study Epsilon/.test(e.payload.line_text)));
    }
    assert.deepEqual(errors,[]);
    console.log('Nag presentation '+w+'px: paged history, help/modal/promise silence, chat bubble, screen exit, reload deduplication PASS');
   }finally{await ctx.close();}
  }
  // The evaluator returns a newly recorded missed promise, not an
  // app-usage observation. Verify the actual rendered X cue and receipt.
  for(const [w,h,intensity] of [[320,700,1],[390,844,2],[430,900,3]]){
    const ctx=await browser.newContext({viewport:{width:w,height:h},timezoneId:'Asia/Karachi',locale:'en-GB',isMobile:true,hasTouch:true});
    try{
      const page=await ctx.newPage(),{shown,errors}=await install(page,ctx,{promiseBroken:true,intensity});
      await page.goto(site+'#/chat');
      const bubble=page.getByTestId('x-global-nag');await bubble.waitFor({state:'visible'});
      await wait(()=>shown.some(e=>e.payload.rule_id==='G5_promise_broken'));
      const receipt=shown.find(e=>e.payload.rule_id==='G5_promise_broken');
      assert.match(receipt.payload.line_id,/^G_saved_promise_broken/);
      const line=receipt.payload.line_text;
      assert(!/timer|app.time|minutes|\{n\}|limit.*up/i.test(line));
      await bubble.getByText(line,{exact:true}).waitFor();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      await page.screenshot({path:out+'/promise-result-'+w+'.png'});
      if(w===390){
        // Leave the result and poke X while the former 30-second promise
        // window would still be active. Only the direct poke may react.
        await page.getByRole('button',{name:'Home',exact:true}).tap();
        const poke=page.getByRole('button',{name:'Poke X',exact:true});await poke.waitFor();
        await page.clock.fastForward(10000);await poke.tap();await page.clock.runFor(1200);
        await wait(()=>shown.some(e=>e.payload.rule_id?.startsWith('A1_poke_')));
        assert.equal(shown.filter(e=>/^G[1-5]_promise/.test(e.payload.rule_id)).length,1,'No stored promise replay on poke');
        await page.getByRole('button',{name:'Chat with X',exact:true}).tap();
      }
      await page.reload();await page.getByRole('textbox',{name:'Message X',exact:true}).waitFor();
      await page.clock.fastForward(30000);
      assert.equal(shown.filter(e=>e.payload.rule_id==='G5_promise_broken').length,1,'No replay after settled evaluator result');
      assert.deepEqual(errors,[]);
      console.log('Saved promise reaction '+w+'px: intensity '+intensity+', actual cue/receipt, reload PASS'+(intensity===1?' (zero Trust delta)':''));
    }finally{await ctx.close();}
  }
  for(const [label,options] of [['off',{nagsEnabled:false}],['quiet',{quiet:true}],['unconfirmed evaluator',{invalidPromise:true}]]){
    const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Asia/Karachi',locale:'en-GB',isMobile:true,hasTouch:true});
    try{
      const page=await ctx.newPage(),{shown,reads,errors,hasSettled}=await install(page,ctx,{promiseBroken:true,...options});
      await page.goto(site+'#/chat');await page.getByRole('textbox',{name:'Message X',exact:true}).waitFor();
      await wait(()=>hasSettled()&&reads.some(x=>x.before));
      await page.clock.fastForward(30000);
      assert.equal(shown.filter(e=>/^G[1-5]_promise/.test(e.payload.rule_id)).length,0,label+' must suppress the cue and stored history');
      assert.deepEqual(errors,[]);
      console.log('Saved promise reaction: '+label+' PASS');
    }finally{await ctx.close();}
  }
  const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:'UTC',locale:'en-GB',isMobile:true,hasTouch:true});
  try{
    const page=await ctx.newPage(),{shown,errors}=await install(page,ctx,{prayer:true});
    await page.goto(site+'#/chat');await page.getByTestId('x-global-nag').getByText(/Fajr/).waitFor();
    await wait(()=>shown.length===1);
    assert.equal(shown[0].payload.prayer,'fajr');assert.equal(shown[0].payload.prayer_date,today);
    await page.reload();await page.getByRole('textbox',{name:'Message X',exact:true}).waitFor();
    await page.clock.fastForward(120000);
    assert.equal(shown.length,1,'Prayer identity survives reload with no tasks');
    assert.deepEqual(errors,[]);
    console.log('Prayer nag: empty Agenda, correct profile day and exact persistent receipt PASS');
  }finally{await ctx.close();}
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
