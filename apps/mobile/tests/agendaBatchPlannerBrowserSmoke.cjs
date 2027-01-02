const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-agenda-batch-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000871',other='00000000-0000-4000-8000-000000000872',today='2026-12-24',target='2026-12-25',zone='Asia/Karachi';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const user=who=>({id:who,aud:'authenticated',role:'authenticated',email:'batch@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00Z'});
const session=who=>({access_token:'offline-qa-test-only',refresh_token:'offline-qa-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:user(who)});
const at=(day,time)=>new Date(day+'T'+time+':00+05:00').toISOString(),key=who=>'@lifequest/agenda-schedule-retry/v1/'+who,protectedKey=who=>'@lifequest/protected-time/v1/'+who;
const originalProtected=JSON.stringify({version:1,entries:[{id:'break',kind:'rest',title:'PRIVATE LOCAL REST',day:target,time:'11:15',minutes:45}]});
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference',locale:'en-GB'});
  try{
   const page=await ctx.newPage(),errors=[],attempts=[],reads=[],otherWrites=[],receipts=new Map();let currentOwner=owner,lost=true,commits=0,changed=w===430;
   page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(at(today,'10:00'))});
   const cloud=[
    {id:id(1),task_id:id(101),title:'Read chapter',day:target,clock:null,at:null,minutes:30,kind:'one_off',important:true,locked:false,virtual:false},
    {id:id(2),task_id:id(102),title:'Write notes',day:target,clock:null,at:null,minutes:30,kind:'one_off',important:false,locked:false,virtual:false},
    {id:id(3),task_id:id(103),title:'Missing estimate',day:target,clock:null,at:null,minutes:null,kind:'one_off',important:false,locked:false,virtual:false},
    {id:id(4),task_id:id(104),title:'Fixed class',day:target,clock:'10:00',at:at(target,'10:00'),minutes:45,kind:'one_off',important:false,locked:false,virtual:false},
    {id:id(5),task_id:id(105),title:'Late commitment',day:today,clock:'23:45',at:at(today,'23:45'),minutes:120,kind:'one_off',important:false,locked:false,virtual:false},
   ];
   await page.addInitScript(({session,protectedKey,value,otherKey})=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session));if(!localStorage.getItem('batch-fixture-ready')){localStorage.setItem('batch-fixture-ready','yes');localStorage.setItem(protectedKey,value);localStorage.setItem(otherKey,'other account technical retry');}},{session:session(owner),protectedKey:protectedKey(owner),value:originalProtected,otherKey:key(other)});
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
     if(action==='reviewed_agenda_plan_snapshot'){
      assert.deepEqual(Object.keys(req).sort(),['expected_owner','expected_today','expected_zone','target_day']);assert.equal(req.expected_owner,currentOwner);assert.equal(req.expected_today,today);assert.equal(req.expected_zone,zone);
      reads.push(req);data={owner_id:currentOwner,today,day:req.target_day,zone,at:at(today,'10:00'),rows:currentOwner===owner?cloud.filter(r=>r.day===req.target_day||r.day===today&&req.target_day===target&&(r.at||r.clock)):[]};
     }else if(action==='reviewed_agenda_schedule_status'){
      assert.equal(req.expected_owner,currentOwner);assert.deepEqual(Object.keys(req).sort(),['expected_owner','p_request_id']);
      data=receipts.get(currentOwner+req.p_request_id)||{owner_id:currentOwner,request_id:req.p_request_id,outcome:'none'};
     }else if(action==='save_reviewed_agenda_schedule'){
      assert.equal(req.expected_owner,owner);assert.deepEqual(Object.keys(req).sort(),['expected_owner','expected_today','expected_zone','p_plan','p_request_id']);assert.equal(req.expected_today,today);assert.equal(req.expected_zone,zone);
      assert(!JSON.stringify(req).includes('PRIVATE LOCAL REST')&&!JSON.stringify(req).includes('local-new-conflict'),'private commitments must not be uploaded');
      assert.equal(req.p_plan.day,target);assert.equal(req.p_plan.start,'09:00');assert.equal(req.p_plan.end,'13:00');assert.equal(req.p_plan.rest,15);
      assert.deepEqual(req.p_plan.rows.map(r=>[r.title,r.time]),[['Read chapter','09:15'],['Write notes','12:10']]);
      attempts.push(req);const receiptKey=currentOwner+req.p_request_id;
      if(changed){changed=false;data={owner_id:owner,request_id:req.p_request_id,outcome:'changed'};}
      else if(receipts.has(receiptKey)){data=receipts.get(receiptKey);}
      else if(w===390&&lost){lost=false;return route.abort('failed');}
      else{
       commits++;
       for(const r of req.p_plan.rows){const saved=cloud.find(x=>x.id===r.id);saved.clock=r.time;saved.at=r.at;}
       data={owner_id:owner,request_id:req.p_request_id,outcome:'saved',review:{zone,today,plan:req.p_plan},rows:req.p_plan.rows.map(r=>({id:r.id,task_id:r.task_id,at:r.at,end_at:r.end_at}))};receipts.set(receiptKey,data);
       if(lost){lost=false;return route.abort('failed');}
      }
     }else if(action==='log_owned_event')data={client_event_id:req.p_client_event_id,logged:true};
     else if(/complete_occurrence|create_task|purchase|move_reviewed_one_off_task|reward|mark_prayer/.test(action))otherWrites.push(action);
    }else if(u.pathname.includes('/rest/v1/')&&method!=='GET')otherWrites.push(u.pathname);
    return route.fulfill({status:200,headers,json:data});
   });
   const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),screen=page.getByTestId('agenda-batch-planner'),review=page.getByTestId('agenda-batch-review');
   const pending=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),key(owner));
   const reviewTomorrow=async(openFromChat=false)=>{
    if(openFromChat){await page.goto(site+'#/chat');await f('Message X').fill('Plan several tasks tomorrow');await b('Send message').tap();}
    else{await page.goto(site+'#/agenda');await b('Plan several tasks').tap();await b('Next day').tap();}
    await screen.waitFor();await screen.getByText(/Tomorrow ·/).waitFor();
    await f('Window start').fill('09:00');await f('Window end').fill('13:00');await f('Rest minutes at start').fill('15');
    await b('Review available task times').tap();await review.waitFor();await review.getByText('✓ Read chapter',{exact:true}).waitFor();await review.getByText('✓ Write notes',{exact:true}).waitFor();
    await review.getByText(/PRIVATE LOCAL REST/).waitFor();assert.equal(await review.getByText(/09:15.*09:45/).count(),1);assert.equal(await review.getByText(/12:10.*12:40/).count(),1);
   };
   await reviewTomorrow(w===430);
   assert.equal(attempts.length,0);assert.equal(await f('Window start').count(),0,'successful review must replace the availability form');
   await b('Edit availability').tap();assert.equal(await review.count(),0);assert.equal(await f('Window start').inputValue(),'09:00');assert.equal(await f('Window end').inputValue(),'13:00');assert.equal(await f('Rest minutes at start').inputValue(),'15');
   await b('Review available task times').tap();await review.waitFor();const check=review.getByRole('checkbox',{name:'Select suggested time for Write notes · 12:10 – 12:40 · 30 min',exact:true});
   await check.tap();await b('Save 1 selected task time').waitFor();await review.getByText('1 selected · 1 date',{exact:true}).waitFor();assert.equal(await check.getAttribute('aria-checked'),'false');await check.tap();await b('Save 2 selected task times').waitFor();assert.equal(attempts.length,0);
   await review.getByText('Review your suggested times').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/batch-review-'+w+'.png'});
   if(w===320){
    await page.evaluate(({k,target})=>localStorage.setItem(k,JSON.stringify({version:1,entries:[{id:'local-new-conflict',kind:'rest',title:'Changed private rest',day:target,time:'09:15',minutes:90}]})),{k:protectedKey(owner),target});
    await b('Save 2 selected task times').tap();await t('Couldn’t confirm the schedule. Check the saved request before trying again.').waitFor();assert.equal(attempts.length,0);assert.equal(await review.count(),0,'failed unsaved review must be cleared');
    await page.evaluate(({k,value})=>localStorage.setItem(k,value),{k:protectedKey(owner),value:originalProtected});
    await b('Reload planning data').tap();await b('Review available task times').tap();await review.waitFor();await b('Save 2 selected task times').waitFor();
   }
   await b('Save 2 selected task times').tap();
   if(w===430){
    await t('The server found a changed task or conflict. No times in this batch were saved. Review the latest plan.').waitFor();assert.equal(commits,0);assert.equal(await pending(),null);assert.equal(cloud[0].at,null);assert.equal(cloud[1].at,null);
    await b('Review available task times').tap();await b('Save 2 selected task times').tap();
   }
   await t('Couldn’t confirm the schedule. Check the saved request before trying again.').waitFor();const req=await pending();assert(req&&req.id);
   await page.reload();await screen.waitFor();
   if(w===390){await b('Retry exact schedule').waitFor();await b('Retry exact schedule').tap();}
   await t('2 task times saved together.').waitFor();await page.getByTestId('agenda-batch-saved').getByText('Read chapter · 09:15 · 30 min',{exact:true}).waitFor();
   assert.equal(await screen.getByText('Your available time',{exact:true}).count(),0,'confirmed receipt must not show a conflicting new date');
   assert.equal(await b('Reload planning data').count(),0);
   assert.equal(commits,1);assert.equal(cloud[0].clock,'09:15');assert.equal(cloud[1].clock,'12:10');assert.equal(await pending(),null);
   if(w===390)assert.deepEqual(attempts[0],attempts[1]);
   await page.screenshot({path:out+'/batch-saved-'+w+'.png'});
   await b('View Agenda').scrollIntoViewIfNeeded();
   await b('View Agenda').tap();
   // View Agenda always opens the canonical saved day, including after a cold reload.
   await page.getByRole('tab',{name:'Coming up'}).waitFor();
   await page.getByText('Read chapter',{exact:true}).waitFor();await page.getByText('Write notes',{exact:true}).waitFor();
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(other)),'other account technical retry');
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),protectedKey(owner)),originalProtected);
   assert.deepEqual(otherWrites,[]);assert.deepEqual(errors,[]);
   console.log(w+'px reviewed agenda batch: future day, local-only private blocks, exact selected times, all-or-none conflict, lost receipt recovery, stale local guard, X/Agenda entry PASS');
  }catch(e){console.error('Agenda batch QA failure',w,await ctx.pages()[0]?.locator('body').innerText().catch(()=>''));await ctx.pages()[0]?.screenshot({path:out+'/batch-failed-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
