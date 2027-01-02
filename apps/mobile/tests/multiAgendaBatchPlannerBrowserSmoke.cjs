const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-multi-agenda-shots';
const viaChat=process.env.LIFEQUEST_QA_CHAT_TASK_WINDOWS==='1';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000871',other='00000000-0000-4000-8000-000000000872',today='2026-12-24',target='2026-12-25',empty='2026-12-26',later='2026-12-27',zone='Asia/Karachi';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const user=who=>({id:who,aud:'authenticated',role:'authenticated',email:'batch@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00Z'});
const session=who=>({access_token:'offline-qa-test-only',refresh_token:'offline-qa-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:user(who)});
const at=(day,time)=>new Date(day+'T'+time+':00+05:00').toISOString(),key=who=>'@lifequest/agenda-schedule-retry/v1/'+who,protectedKey=who=>'@lifequest/protected-time/v1/'+who;
const originalProtected=JSON.stringify({version:1,entries:[{id:'break',kind:'rest',title:'PRIVATE LOCAL REST',day:target,time:'11:15',minutes:45},{id:'later-break',kind:'rest',title:'PRIVATE LATER REST',day:later,time:'15:00',minutes:30}]});
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference',locale:'en-GB'});
  try{
   const page=await ctx.newPage(),errors=[],attempts=[],partialAttempts=[],reads=[],otherWrites=[],aiRequests=[],receipts=new Map();let currentOwner=owner,lost=true,commits=0,changed=true,foreign=w===390;
   page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(at(today,'10:00'))});
   const cloud=[
    {id:id(1),task_id:id(101),title:'Read chapter',day:target,clock:null,at:null,minutes:30,kind:'one_off',important:true,locked:false,virtual:false},
    {id:id(2),task_id:id(102),title:'Write notes',day:target,clock:null,at:null,minutes:30,kind:'one_off',important:false,locked:false,virtual:false},
    {id:id(3),task_id:id(103),title:'Missing estimate',day:target,clock:null,at:null,minutes:null,kind:'one_off',important:false,locked:false,virtual:false},
    {id:id(4),task_id:id(104),title:'Fixed class',day:target,clock:'10:00',at:at(target,'10:00'),minutes:45,kind:'one_off',important:false,locked:false,virtual:false},
    {id:id(6),task_id:id(106),title:'Prepare lesson',day:later,clock:null,at:null,minutes:30,kind:'one_off',important:true,locked:false,virtual:false},
    {id:id(7),task_id:id(107),title:'Review homework',day:later,clock:null,at:null,minutes:30,kind:'one_off',important:false,locked:false,virtual:false},
    {id:id(5),task_id:id(105),title:'Late commitment',day:today,clock:'23:45',at:at(today,'23:45'),minutes:120,kind:'one_off',important:false,locked:false,virtual:false},
   ];
   await page.addInitScript(({session,protectedKey,value,otherKey,viaChat})=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session));if(!localStorage.getItem('batch-fixture-ready')){localStorage.setItem('batch-fixture-ready','yes');localStorage.setItem(protectedKey,value);localStorage.setItem(otherKey,'other account technical retry');if(viaChat)localStorage.setItem('@lifequest/local-ai/v1/'+session.user.id,JSON.stringify({version:1,enabled:true,origin:'http://127.0.0.1:11500',model:'fixture-local:3b'}));}},{session:session(owner),protectedKey:protectedKey(owner),value:originalProtected,otherKey:key(other),viaChat});
   await ctx.route('http://127.0.0.1:11500/**',route=>{aiRequests.push(route.request().url());return route.abort();});
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(method==='OPTIONS')return route.fulfill({status:200,headers});let data=[];
    if(u.pathname==='/auth/v1/user')data=user(currentOwner);
    if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:currentOwner,display_name:currentOwner===owner?'Nora':'Mira',gender:'unset',timezone:zone,onboarded_at:today+'T00:00Z',prayer_location:null,intensity:1,nags_enabled:false};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine'&&currentOwner===owner)data=cloud.map(r=>({id:r.task_id,title:r.title,kind:r.kind,effort:2,important:r.important,schedule_time:r.clock,duration_min:r.minutes}));
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&currentOwner===owner){
     const day=u.searchParams.get('occurrence_date');data=cloud.filter(r=>day==='eq.'+today?r.day===today:day==='eq.'+target?r.day===target:r.day>today).map(r=>({id:r.id,task_id:r.task_id,occurrence_date:r.day,status:'pending',xp_awarded:0,coins_awarded:0,scheduled_at:r.at,planned_clock:r.clock}));
    }
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),req=route.request().postDataJSON();data={};
     if(action==='reviewed_multi_agenda_plan_snapshot'){
      assert.deepEqual(Object.keys(req).sort(),['expected_owner','expected_today','expected_zone','target_days']);assert.equal(req.expected_owner,currentOwner);assert.equal(req.expected_today,today);assert.equal(req.expected_zone,zone);
      reads.push(req);const who=foreign?other:currentOwner;foreign=false;
      data={owner_id:who,today,zone,at:at(today,'10:00'),snapshots:req.target_days.map(day=>({owner_id:who,today,day,zone,at:at(today,'10:00'),rows:cloud.filter(r=>r.day===day||r.day===new Date(Date.parse(day+'T00:00Z')-86400000).toISOString().slice(0,10)&&(r.at||r.clock))}))};
     }else if(action==='reviewed_agenda_plan_snapshot'){
      assert.deepEqual(Object.keys(req).sort(),['expected_owner','expected_today','expected_zone','target_day']);assert.equal(req.expected_owner,owner);assert.equal(req.target_day,empty);
      reads.push(req);data={owner_id:owner,today,day:empty,zone,at:at(today,'10:00'),rows:cloud.filter(r=>r.day===empty||r.day===target&&(r.at||r.clock))};
     }else if(action==='save_reviewed_agenda_schedule'){
      assert.deepEqual(Object.keys(req).sort(),['expected_owner','expected_today','expected_zone','p_plan','p_request_id']);assert.equal(req.expected_owner,owner);assert.equal(req.expected_today,today);assert.equal(req.expected_zone,zone);
      assert.deepEqual([req.p_plan.day,req.p_plan.start,req.p_plan.end,req.p_plan.rest],[empty,'14:00','16:00',0]);assert.deepEqual(req.p_plan.rows.map(r=>[r.title,r.time]),[['One chosen date','14:00']]);
      assert(!JSON.stringify(req).includes('PRIVATE'));partialAttempts.push(req);
      const row=cloud.find(x=>x.id===req.p_plan.rows[0].id);row.clock=req.p_plan.rows[0].time;row.at=req.p_plan.rows[0].at;
      data={owner_id:owner,request_id:req.p_request_id,outcome:'saved',review:{zone,today,plan:req.p_plan},rows:req.p_plan.rows.map(r=>({id:r.id,task_id:r.task_id,at:r.at,end_at:r.end_at}))};receipts.set(owner+req.p_request_id,data);return route.abort('failed');
     }else if(action==='reviewed_agenda_schedule_status'){
      assert.equal(req.expected_owner,currentOwner);assert.deepEqual(Object.keys(req).sort(),['expected_owner','p_request_id']);
      data=receipts.get(currentOwner+req.p_request_id)||{owner_id:currentOwner,request_id:req.p_request_id,outcome:'none'};
     }else if(action==='save_reviewed_multi_agenda_schedule'){
      assert.equal(req.expected_owner,owner);assert.deepEqual(Object.keys(req).sort(),['expected_owner','expected_today','expected_zone','p_plans','p_request_id']);assert.equal(req.expected_today,today);assert.equal(req.expected_zone,zone);
      assert(!JSON.stringify(req).includes('PRIVATE')&&!JSON.stringify(req).includes('local-new-conflict'),'private commitments must not be uploaded');
      assert.deepEqual(req.p_plans.map(x=>[x.plan.day,x.plan.start,x.plan.end,x.plan.rest]),[[target,'09:00','13:00',15],[later,'14:00','17:00',20]]);
      assert.deepEqual(req.p_plans.map(x=>x.plan.rows.map(r=>[r.title,r.time])),[[['Read chapter','09:15'],['Write notes','12:10']],[['Prepare lesson','14:20'],['Review homework','15:40']]]);
      assert.equal(new Set([req.p_request_id,...req.p_plans.map(x=>x.request_id)]).size,3);
      attempts.push(req);const receiptKey=currentOwner+req.p_request_id;
      if(changed){changed=false;data={owner_id:owner,request_id:req.p_request_id,outcome:'changed'};}
      else if(receipts.has(receiptKey)){data=receipts.get(receiptKey);}
      else if(w===390&&lost){lost=false;return route.abort('failed');}
      else{
       commits++;
       for(const x of req.p_plans)for(const r of x.plan.rows){const saved=cloud.find(x=>x.id===r.id);saved.clock=r.time;saved.at=r.at;}
       data={owner_id:owner,request_id:req.p_request_id,outcome:'saved',review:{zone,today,plans:req.p_plans},results:req.p_plans.map(x=>({owner_id:owner,request_id:x.request_id,outcome:'saved',review:{zone,today,plan:x.plan},rows:x.plan.rows.map(r=>({id:r.id,task_id:r.task_id,at:r.at,end_at:r.end_at}))}))};receipts.set(receiptKey,data);
       if(lost){lost=false;return route.abort('failed');}
      }
     }else if(action==='log_owned_event')data={client_event_id:req.p_client_event_id,logged:true};
     else if(/complete_occurrence|create_task|purchase|move_reviewed_one_off_task|reward|mark_prayer/.test(action))otherWrites.push(action);
    }else if(u.pathname.includes('/rest/v1/')&&method!=='GET')otherWrites.push(u.pathname);
    return route.fulfill({status:200,headers,json:data});
   });
   const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),screen=page.getByTestId('agenda-batch-planner'),review=page.getByTestId('agenda-batch-review');
   const pending=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),key(owner));
   const date=n=>page.getByRole('checkbox',{name:'Plan tasks on '+n,exact:true});
   if(viaChat){
    await page.goto(site+'#/chat');await t('Rules · Local AI optional').waitFor();
    const send=async value=>{await f('Message X').fill(value);await b('Send message').tap();};
    const command='Plan my tasks tomorrow from 9 am to 1 pm and Saturday from 09:00 to 13:00 and on 2026-12-27 from 2 pm to 5 pm';
    const clarification='Choose two to seven different dates in the next seven days, with a clear start and end on each. Nothing was scheduled.';
    await send('Plan my tasks tomorrow from 9 to 11 and Sunday from 2 pm to 4 pm');await t(clarification).waitFor();
    await send('Plan my tasks tomorrow from 09:00 to 11:00 and on 2026-12-25 from 14:00 to 16:00');await t(clarification).nth(1).waitFor();assert.equal(await screen.count(),0);assert.equal(reads.length,0);
    if(w===390){await send('Add: Keep this draft');await f('Draft task title').waitFor();await send(command);await t('Finish or close your current review first. Nothing changed.').waitFor();assert.equal(await f('Draft task title').inputValue(),'Keep this draft');await b('Discard draft').tap();}
    let prior=null;
    if(w===390){
     const row=cloud[0];prior={version:1,owner,id:id(900),zone,today,plan:{day:target,start:'09:00',end:'13:00',rest:15,rows:[{id:row.id,task_id:row.task_id,title:row.title,minutes:30,time:'09:15',at:at(target,'09:15'),end_at:at(target,'09:45')}]}};
     await page.evaluate(({k,prior})=>localStorage.setItem(k,JSON.stringify(prior)),{k:key(owner),prior});
    }
    await send(command);await screen.waitFor();
    if(prior){
     await t('Saved exact schedule review').waitFor();await b('Close local retry copy').waitFor();assert.deepEqual(await pending(),prior);
     assert.equal(await f('Window start for 25 Dec 2026').count(),0);assert.equal(reads.length,0);assert.equal(attempts.length,0);
     await b('Close local retry copy').tap();await b('Confirm closing local copy').tap();await t('Local review closed. No saved task time was removed.').waitFor();assert.equal(await pending(),null);
    }
    await f('Window start for 25 Dec 2026').waitFor();
    for(const [label,start,end] of [['25 Dec 2026','09:00','13:00'],['26 Dec 2026','09:00','13:00'],['27 Dec 2026','14:00','17:00']]){
     assert.equal(await date(label).getAttribute('aria-checked'),'true');
     assert.equal(await f('Window start for '+label).inputValue(),start);
     assert.equal(await f('Window end for '+label).inputValue(),end);
     await f('Rest minutes for '+label).fill(label.startsWith('27')?'20':'15');
    }
    assert.equal(reads.length,0);assert.equal(attempts.length,0);assert.deepEqual(aiRequests,[]);
    // A seed is only for review. Changing one value, toggling display mode and
    // selecting explicit rest must not silently schedule any task.
    await b('Use one shared window').tap();await b('Use different hours by date').tap();
    assert.equal(await f('Window start for 27 Dec 2026').inputValue(),'14:00');
   }else{
    await page.goto(site+'#/agenda');await b('Plan several tasks').tap();await b('Next day').tap();
    await b('Plan several dates').tap();await date('26 Dec 2026').tap();await date('27 Dec 2026').tap();
    await f('Window start').fill('09:00');await f('Window end').fill('13:00');await f('Rest minutes at start').fill('15');
    await b('Use different hours by date').tap();
    assert.equal(await f('Window start for 25 Dec 2026').inputValue(),'09:00');
    await f('Window start for 27 Dec 2026').fill('14:00');await f('Window end for 27 Dec 2026').fill('17:00');await f('Rest minutes for 27 Dec 2026').fill('20');
    await b('Use one shared window').tap();assert.equal(await f('Window start').inputValue(),'09:00');
    await b('Use different hours by date').tap();assert.equal(await f('Window start for 27 Dec 2026').inputValue(),'14:00');
   }
   if(w===320){
    await f('Window end for 27 Dec 2026').fill('13:00');await b('Review available task times').tap();
    await t('27 Dec 2026: Choose a future start and later end on this day, with room for your rest and without a clock change.').waitFor();
    assert.equal(await review.count(),0);assert.equal(attempts.length,0);
    await f('Window end for 27 Dec 2026').fill('17:00');
   }
   await page.screenshot({path:out+'/multi-setup-'+w+'.png'});
   await b('Review available task times').tap();
   if(w===390){await t('Couldn’t verify the tasks and private commitments. Nothing was scheduled. Refresh and try again.').waitFor();assert.equal(await review.count(),0);await b('Review available task times').tap();}
   const checkRows=async()=>{
    await review.waitFor();await review.getByText('✓ Read chapter',{exact:true}).waitFor();await review.getByText('✓ Prepare lesson',{exact:true}).waitFor();
    await review.getByText(/PRIVATE LOCAL REST/).waitFor();await review.getByText(/PRIVATE LATER REST/).waitFor();
    assert.equal(await review.getByText(/09:15.*09:45/).count(),1);assert.equal(await review.getByText(/12:10.*12:40/).count(),1);
    assert.equal(await review.getByText(/14:20.*14:50/).count(),1);assert.equal(await review.getByText(/15:40.*16:10/).count(),1);
    await review.getByText('No untimed one-off task fits this window. Leave it free or choose another window.',{exact:true}).waitFor();
   };
   await checkRows();assert.equal(attempts.length,0);assert.equal(await f('Window start for 25 Dec 2026').count(),0);
   await b('Edit availability').tap();assert.equal(await f('Window start for 27 Dec 2026').inputValue(),'14:00');await b('Review available task times').tap();await checkRows();
   const late1=review.getByRole('checkbox',{name:'Select suggested time for Prepare lesson · 14:20 – 14:50 · 30 min',exact:true});
   const late2=review.getByRole('checkbox',{name:'Select suggested time for Review homework · 15:40 – 16:10 · 30 min',exact:true});
   await late1.tap();await late2.tap();assert.equal(await b('Save 2 selected task times').isEnabled(),true);await t('Only this selected date will be saved. Other dates stay unchanged.').waitFor();
   await late1.tap();await late2.tap();await b('Save 4 selected task times').waitFor();
   await review.getByText('Review your suggested times').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/multi-review-'+w+'.png'});
   // Cancel keeps the authored dates and hours.
   await b('Cancel review').tap();assert.equal(await review.count(),0);assert.equal(await f('Window start for 27 Dec 2026').inputValue(),'14:00');
   await b('Review available task times').tap();await checkRows();
   // A later-date canonical change must prevent *any* earlier write.
   if(w===320){
    cloud[5].clock='14:20';cloud[5].at=at(later,'14:20');
    await b('Save 4 selected task times').tap();await t('The exact reviewed times no longer fit. No new times were saved. Check the current Agenda and review again.').waitFor();assert.equal(attempts.length,0);
    cloud[5].clock=null;cloud[5].at=null;await b('Review available task times').tap();await checkRows();
   }
   // A second window changing a private later-day commitment also invalidates the complete plan.
   if(w===430){
    const peer=await ctx.newPage();await peer.goto(site+'#/agenda');
    await peer.evaluate(({k,value})=>{const copy=JSON.parse(value);copy.entries.push({id:'local-new-conflict',kind:'rest',title:'Changed private later rest',day:'2026-12-27',time:'14:20',minutes:75});localStorage.setItem(k,JSON.stringify(copy));},{k:protectedKey(owner),value:originalProtected});
    await b('Reload planning data').waitFor();
    await t('Planning data changed. Reload planning data above, then review again before saving.').waitFor();
    assert.equal(await b('Save 4 selected task times').isEnabled(),false);
    assert.equal(attempts.length,0);assert.equal(cloud[0].at,null);assert.equal(cloud[4].at,null);
    await peer.evaluate(({k,value})=>localStorage.setItem(k,value),{k:protectedKey(owner),value:originalProtected});await peer.close();await page.bringToFront();
    if(await b('Reload planning data').count())await b('Reload planning data').tap();
    await b('Review available task times').tap();await checkRows();
   }
   // The server can reject a race after local review: neither day is saved.
   await b('Save 4 selected task times').tap();await t('The server found a changed task or conflict. No times in this batch were saved. Review the latest plan.').waitFor();assert.equal(commits,0);assert.equal(await pending(),null);assert.equal(cloud[0].at,null);assert.equal(cloud[4].at,null);
   await b('Review available task times').tap();await checkRows();
   await b('Save 4 selected task times').tap();await t('Couldn’t confirm the schedule. Check the saved request before trying again.').waitFor();
   const req=await pending();assert(req&&req.version===2&&req.plans.length===2);assert.equal(req.plans[0].plan.day,target);assert.equal(req.plans[1].plan.day,later);
   await page.reload();await screen.waitFor();
   if(w===390){await b('Retry exact schedule').waitFor();await b('Retry exact schedule').tap();}
   await t('4 task times saved together.').waitFor();if(w===390)assert.deepEqual(attempts.at(-1),attempts.at(-2));await page.getByTestId('agenda-batch-saved').getByText('Prepare lesson · 14:20 · 30 min',{exact:true}).waitFor();
   assert.equal(commits,1);assert.equal(await pending(),null);assert.equal(cloud[0].clock,'09:15');assert.equal(cloud[4].clock,'14:20');assert.equal(cloud[5].clock,'15:40');
   await page.screenshot({path:out+'/multi-saved-'+w+'.png'});await b('View Agenda for 27 Dec 2026').tap();
   await page.getByRole('tab',{name:'Coming up'}).waitFor();await page.getByText('Prepare lesson',{exact:true}).waitFor();
   // A multi-date selection may finish with only one chosen date. Do not
   // force the owner to reconstruct their hours in a different screen.
   cloud.push({id:id(8),task_id:id(108),title:'Leave this date free',day:target,clock:null,at:null,minutes:20,kind:'one_off',important:true,locked:false,virtual:false},{id:id(9),task_id:id(109),title:'One chosen date',day:empty,clock:null,at:null,minutes:20,kind:'one_off',important:true,locked:false,virtual:false});
   await page.goto(site+'#/agenda');await b('Plan several tasks').tap();await b('Plan several dates').tap();
   for(const chip of await screen.getByRole('checkbox').all()){const name=await chip.getAttribute('aria-label'),want=/25 Dec 2026|26 Dec 2026/.test(name||'');if((await chip.getAttribute('aria-checked')==='true')!==want)await chip.tap();}await t('2 dates selected').waitFor();
   await f('Window start').fill('14:00');await f('Window end').fill('16:00');await f('Rest minutes at start').fill('0');await b('Review available task times').tap();
   await review.getByText('✓ One chosen date',{exact:true}).waitFor();await review.getByRole('checkbox',{name:/Select suggested time for Leave this date free/}).tap();
   await t('Only this selected date will be saved. Other dates stay unchanged.').waitFor();await b('Save 1 selected task time').tap();
   await t('Couldn’t confirm the schedule. Check the saved request before trying again.').waitFor();const single=await pending();assert.equal(single.version,1);assert.equal(single.plan.day,empty);assert.equal(single.plan.rows.length,1);
   await page.reload();await t('1 task time saved together.').waitFor();assert.equal(partialAttempts.length,1);assert.equal(await pending(),null);assert.equal(cloud.find(r=>r.id===id(8)).at,null);assert.equal(cloud.find(r=>r.id===id(9)).clock,'14:00');
   await b('View Agenda').tap();await page.getByRole('tab',{name:'Coming up'}).waitFor();await page.getByText('One chosen date',{exact:true}).waitFor();
   // A calendar rollover rejects the complete unsaved Chat navigation seed.
   if(viaChat&&w===320){
    const readCount=reads.length,attemptCount=attempts.length;
    await page.goto(site+'#/chat');await f('Message X').fill('Plan my tasks tomorrow from 9 am to 1 pm and Sunday from 2 pm to 5 pm');await b('Send message').tap();
    await f('Window start for 25 Dec 2026').waitFor();
    await page.clock.setSystemTime(new Date(at('2026-12-25','00:05')));await page.clock.fastForward(31_000);
    await t('The profile day, time zone or account changed. Choose your task dates again; nothing was scheduled.').waitFor();
    assert.equal(await f('Window start for 25 Dec 2026').count(),0);
    assert.equal(reads.length,readCount);assert.equal(attempts.length,attemptCount);
   }
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(other)),'other account technical retry');
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),protectedKey(owner)),originalProtected);
   assert.deepEqual(otherWrites,[]);assert.deepEqual(errors,[]);assert.deepEqual(aiRequests,[]);
   console.log(w+'px '+(viaChat?'X chat prefilled ':'')+'multi-date Agenda: shared and independent windows, empty date, local-only private plans, selection/cancel, stale later date, server all-or-none, exact retry/cold restart, date navigation PASS');
  }catch(e){console.error('Multi-date Agenda QA failure',w,await ctx.pages()[0]?.locator('body').innerText().catch(()=>''));await ctx.pages()[0]?.screenshot({path:out+'/multi-failed-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
