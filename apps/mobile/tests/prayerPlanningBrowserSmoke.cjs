const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');const {openPromiseView}=require('./promiseNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-prayer-planner-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000591',other='00000000-0000-4000-8000-000000000592',day='2026-12-23',zone='Asia/Karachi';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'prayer-planner@example.invalid',app_metadata:{},user_metadata:{},created_at:day+'T00:00Z'};
const session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const key='@lifequest/protected-time/v1/'+owner,otherKey='@lifequest/protected-time/v1/'+other;
const at=time=>new Date(day+'T'+time+':00+05:00').toISOString();
const prayers=['fajr','dhuhr','asr','maghrib','isha'].map((prayer,i)=>({id:'prayer-'+prayer,user_id:owner,prayer,occurrence_date:day,status:'pending',
 window_start:at(['05:00','12:00','15:30','17:30','19:00'][i]),window_end:at(['06:30','15:30','17:30','19:00','23:50'][i]),marked_at:null,within_window:null,xp_awarded:0,coins_awarded:0}));
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'});
  try{
   const page=await ctx.newPage(),errors=[],writes=[],moves=[],verifications=[],network=[];
   page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(day+'T16:00:00+05:00')});
   const otherBytes=JSON.stringify({version:1,entries:[{id:'other',title:'Other private commitment',kind:'rest',day,time:'16:00',minutes:120}]});
   await page.addInitScript(({session,otherKey,otherBytes})=>{
    if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session));
    if(!localStorage.getItem(otherKey))localStorage.setItem(otherKey,otherBytes);
   },{session,otherKey,otherBytes});
   let profile={user_id:owner,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:day+'T00:00Z',prayer_location:{enabled:true,lat:31.45,lng:73.14,method:1,school:1},intensity:1,nags_enabled:false};
   let conflict=false,changedWindow=false,wrongOwner=false,clock=null,scheduled=null,partial=false;
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(method==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];if(route.request().postData())network.push(route.request().postData());
    if(u.pathname==='/auth/v1/user')data=user;
    if(u.pathname.endsWith('/rest/v1/profiles'))data=profile;
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine')data=[{id:'task',title:'Prepare lecture',kind:'one_off',effort:2,important:false,schedule_time:clock,duration_min:25}];
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+day)data=[{id:'occ',task_id:'task',occurrence_date:day,status:'pending',xp_awarded:0,coins_awarded:0,scheduled_at:scheduled,planned_clock:clock}];
    if(u.pathname.endsWith('/rest/v1/prayer_occurrences')){
      assert.equal(u.searchParams.get('user_id'),'eq.'+owner);
      if(u.searchParams.has('id')){
       const id=u.searchParams.get('id').slice(3);verifications.push(id);assert.equal(id,'prayer-asr');
       const row=prayers.find(r=>r.id===id);
       data={...row,...(changedWindow?{window_end:at('17:31')}:{}) ,...(wrongOwner?{user_id:other}:{})};
      }else data=u.searchParams.get('occurrence_date')==='eq.'+day?(partial?prayers.slice(0,4):prayers):[];
    }
    if(u.pathname.endsWith('/rest/v1/prayer_daily_locks'))data={locked:false,early_attempts:0,locked_until:null};
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
     if(action==='study_slot_snapshot'){
      assert.equal(args.expected_owner,owner);assert.equal(args.expected_zone,profile.timezone);assert.equal(args.expected_day,day);
      data={owner_id:owner,day,zone:profile.timezone,at:at('16:00'),tasks:conflict?[{id:'concurrent-task',day,clock:'16:20',at:at('16:20'),minutes:20}]:[]};
     }else if(action==='move_reviewed_one_off_task'){
      moves.push(args);assert.deepEqual(args.p_study_blocks,[],'Private prayer break is checked locally, not sent to task RPC');
      clock=args.p_time;scheduled=at(clock);data={outcome:'moved',scheduled_at:scheduled,occurrence_date:day};
     }else if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
     else if(/mark_prayer|complete_occurrence|create_task|purchase|award|create_reviewed_promise|adjust_trust/.test(action))writes.push(action);
    }else if(u.pathname.includes('/rest/v1/')&&method!=='GET')writes.push(u.pathname);
    return route.fulfill({status:200,headers,json:data});
   });
   const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
   const saved=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'{"entries":[]}').entries,key);
   await page.goto(site+'#/agenda');await page.getByRole('checkbox',{name:/Prepare lecture/}).waitFor();
   await page.getByRole('tab',{name:'Timeline',exact:true}).tap();await b('Plan time for Asr').waitFor();
   assert.equal(await b('Plan time for Fajr').count(),0,'Expired window is not available for a new reservation');
   await b('Plan time for Asr').tap();const panel=page.getByTestId('prayer-break-review');await panel.waitFor();
   assert.equal(await f('Prayer break start').inputValue(),'');assert.equal(await f('Prayer break minutes').inputValue(),'');
   await b('Review prayer break').tap();await t('Enter your own whole-minute duration.').waitFor();
   await f('Prayer break start').fill('15:00');await f('Prayer break minutes').fill('15');await b('Review prayer break').tap();
   await t('Choose a future time completely inside the verified prayer window.').waitFor();
   await f('Prayer break start').fill('17:25');await b('Review prayer break').tap();await t('Choose a future time completely inside the verified prayer window.').waitFor();
   await f('Prayer break start').fill('16:15');await b('Review prayer break').tap();
   const review=page.getByTestId('prayer-break-confirm');await review.waitFor();assert.deepEqual(await saved(),[]);
   await review.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/review-'+w+'.png'});
   await b('Cancel review').tap();assert.deepEqual(await saved(),[]);assert.equal(verifications.length,0);
   await b('Review prayer break').tap();await review.waitFor();
   conflict=true;await b('Reserve this break').tap();await t('That time overlaps a scheduled task. Choose a different time.').waitFor();assert.deepEqual(await saved(),[]);conflict=false;
   if(w===390){changedWindow=true;await b('Reserve this break').tap();await t('Could not verify the current prayer window and Agenda. Nothing was reserved.').waitFor();assert.deepEqual(await saved(),[]);changedWindow=false;}
   if(w===430){wrongOwner=true;await b('Reserve this break').tap();await t('Could not verify the current prayer window and Agenda. Nothing was reserved.').waitFor();assert.deepEqual(await saved(),[]);wrongOwner=false;}
   await b('Reserve this break').tap();await t('Prayer break reserved in protected time. No prayer was marked and no alert was created.').waitFor();
   const original=(await saved())[0];assert.equal(original.kind,'prayer');assert.equal(original.title,'Asr prayer break');assert.equal(original.time,'16:15');assert.equal(original.minutes,15);assert.equal(original.prayerWindow.zone,zone);assert.equal(original.reminderEnabled,undefined);
   await b('Agenda').tap();const timeline=page.getByTestId('agenda-timeline');await timeline.waitFor();
   await timeline.getByRole('button',{name:'Open Asr prayer break · Protected · Prayer break',exact:true}).waitFor();
   assert.equal(await b('Plan time for Asr').count(),0);
   assert.equal(await timeline.getByRole('checkbox',{name:/Asr prayer break/}).count(),0);
   await timeline.getByRole('button',{name:'Open Asr prayer break · Protected · Prayer break',exact:true}).scrollIntoViewIfNeeded();
   await page.screenshot({path:out+'/timeline-'+w+'.png'});
   await page.getByRole('tab',{name:'Today',exact:true}).tap();await b('Plan or rest').tap();await b('Suggest work for 45 minutes').tap();
   await t('Time is set aside for Asr prayer break. Keep the gap free.').waitFor();
   await b('Plan the rest of today').tap();await page.getByTestId('agenda-day-preview').getByText('Asr prayer break',{exact:true}).waitFor();
   await b('Back to tasks').tap();
   await b('Actions for Prepare lecture').tap();await b('Move Prepare lecture').tap();
   const dialog=page.getByRole('dialog',{name:'Move task'});await dialog.waitFor();
   await dialog.getByRole('textbox',{name:'New task time'}).fill('16:15');
   await dialog.getByRole('button',{name:'Save new time',exact:true}).tap();
   await t('That time overlaps a private prayer break. Pick another time.').waitFor();assert.equal(moves.length,0);
   await dialog.getByRole('textbox',{name:'New task time'}).fill('18:10');await dialog.getByRole('button',{name:'Save new time',exact:true}).tap();
   await dialog.waitFor({state:'hidden'});assert.equal(moves.length,1);
   await page.evaluate(()=>location.hash='#/promises');
   await openPromiseView(page,'active');await t('Today: 0/1 tasks · 0/5 prayers').waitFor();
   // Travel/profile zone change preserves the exact protected instant.
   profile={...profile,timezone:'UTC'};await page.reload();
   await page.getByRole('heading',{name:'Promises',exact:true}).waitFor();await openPromiseView(page,'active');await t('Today: 0/1 tasks · 0/5 prayers').waitFor();
   await b('Home').tap();await b('Agenda').tap();await page.getByRole('tab',{name:'Timeline',exact:true}).tap();
   const entry=timeline.getByRole('button',{name:'Open Asr prayer break · Protected · Prayer break · original Asia/Karachi',exact:true});
   await entry.getByText('11:15',{exact:true}).waitFor();assert.deepEqual((await saved())[0],original);
   await entry.tap();await page.getByTestId('protected-time-screen').waitFor();
   assert.equal(await b('Edit Asr prayer break').count(),0);await b('Remove Asr prayer break').tap();
   await b('Confirm remove window').tap();await t('No protected windows yet').waitFor();assert.deepEqual(await saved(),[]);
   if(w===430){
    await b('Agenda').tap();profile={...profile,prayer_location:{enabled:false}};await page.reload();await page.getByRole('tab',{name:'Timeline',exact:true}).waitFor();
    await page.evaluate(()=>location.hash='#/promises');await openPromiseView(page,'active');await t('Today: 0/1 tasks · Prayer tracking off').waitFor();
    profile={...profile,prayer_location:null};await page.reload();await openPromiseView(page,'active');await t('Today: 0/1 tasks · Prayer location needed').waitFor();
    profile={...profile,prayer_location:{enabled:true,lat:31.45,lng:73.14}};partial=true;await page.reload();await openPromiseView(page,'active');await t('Today: 0/1 tasks · Prayer times not verified').waitFor();
   }
   assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),otherKey),otherBytes);
   assert.equal(network.some(body=>/Asr prayer break|prayerWindow|2026-12-23T11:15:00/.test(body)),false,'Private break title/window/time stay local');
   console.log(w+'px prayer planner: exact verified window, explicit duration, fresh conflict/owner checks, private fixed break, no prayer mark, pinned timezone and truthful count PASS');
  }finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
