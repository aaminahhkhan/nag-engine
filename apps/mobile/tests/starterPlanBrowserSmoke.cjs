const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-starter-shots';
fs.mkdirSync(out,{recursive:true});
const A='00000000-0000-4000-8000-000000000081',B='00000000-0000-4000-8000-000000000082',today='2026-12-23';
const makeUser=id=>({id,aud:'authenticated',role:'authenticated',email:'starter-'+id.slice(-1)+'@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'});
const sessionFor=user=>({access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user});
const initial={display_name:null,gender:'unset',timezone:'UTC',onboarded_at:null,prayer_location:null,intensity:2,quiet_hours_start:null,quiet_hours_end:null,nags_enabled:true};
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const [w,h] of [[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'});
  try{
   const page=await ctx.newPage(),errors=[],requests=[],receipts=new Map(),tasks=[];
   let user=makeUser(A),drop=w===390;
   const profiles=new Map([[A,{...initial}],[B,{...initial,display_name:'Other',onboarded_at:today+'T00:00:00Z',nags_enabled:false,timezone:'Asia/Karachi'}]]);
   page.on('pageerror',e=>errors.push(e.message));
   await page.clock.install({time:new Date(today+'T10:00:00+05:00')});
   await page.addInitScript(s=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s))},sessionFor(user));
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(method==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user;
    if(u.pathname.endsWith('/rest/v1/profiles')){
     if(method==='PATCH'){assert.equal(u.searchParams.get('user_id'),'eq.'+user.id);assert.equal(u.searchParams.get('onboarded_at'),'is.null');if(profiles.get(user.id).onboarded_at)data=null;else{profiles.set(user.id,{...profiles.get(user.id),...route.request().postDataJSON()});const saved=profiles.get(user.id);data={user_id:user.id,onboarded_at:saved.onboarded_at,nags_enabled:saved.nags_enabled};}}
     else data=profiles.get(user.id);
    }
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:1,xp_total:0,coins:0,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.endsWith('/rest/v1/tasks'))data=tasks.filter(t=>t.owner===user.id&&(u.searchParams.get('kind')!=='eq.routine'||t.kind==='routine')).map(t=>({id:t.id,title:t.title,kind:t.kind,effort:t.effort,important:t.important,duration_min:t.durationMinutes,schedule_time:null,recurrence:t.kind==='routine'?{days:t.routineDays}:null}));
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+today)data=tasks.filter(t=>t.owner===user.id&&(t.kind==='routine'?t.routineDays.includes(3):t.day===today))
      .map(t=>({id:t.id+'-occ',task_id:t.id,occurrence_date:today,status:'pending',xp_awarded:0,coins_awarded:0,scheduled_at:null}));
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),req=route.request().postDataJSON();data={};
     if(action==='create_chat_task_batch'){
      assert.equal(req.p_expected_owner,user.id);assert.equal(req.p_expected_zone,profiles.get(user.id).timezone);assert.equal(req.p_expected_day,today);requests.push(req);
      const key=user.id+'/'+req.p_request_id,prior=receipts.get(key);
      if(prior){assert.deepEqual(prior.rows,req.p_rows);data={task_ids:prior.ids,created:false};}
      else{
       const ids=req.p_rows.map((r,i)=>uuid(900+tasks.length+i));
       req.p_rows.forEach((r,i)=>tasks.push({...r,id:ids[i],owner:user.id}));
       receipts.set(key,{rows:req.p_rows,ids});data={task_ids:ids,created:true};
       if(drop){drop=false;return route.fulfill({status:503,headers,json:{message:'Synthetic response lost after commit'}});}
      }
     }
     if(action==='log_owned_event')data={client_event_id:req.p_client_event_id,logged:true};
    }
    return route.fulfill({status:200,headers,json:data});
   });
   const button=name=>page.getByRole('button',{name,exact:true}),field=name=>page.getByRole('textbox',{name,exact:true});
   await page.goto(site);
   await field('What X should call you').fill('Nora');await button('Next').tap();await button('Next').tap();
   await page.getByRole('radio',{name:/Tasks only for now/}).tap();await button('Next').tap();
   await field('LifeQuest time zone').fill('Asia/Karachi');await button('Start').tap();
   const invitation=page.getByTestId('starter-plan-invitation');
   await invitation.waitFor();assert.equal(await invitation.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(220, 238, 230)');const start=button('Make first plan');assert.equal(await start.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(129, 63, 72)');const inviteBox=await start.boundingBox();assert(inviteBox&&inviteBox.height>=44);
   await invitation.waitFor();assert.equal(tasks.length,0);await page.screenshot({path:out+'/first-invitation-'+w+'.png'});
   if(w===390){
    await button('First promise').tap();await page.getByRole('textbox',{name:'Promise text'}).waitFor();assert.equal(await page.getByRole('textbox',{name:'Promise text'}).inputValue(),'');assert.equal(requests.length,0);await button('Home').tap();await invitation.waitFor();
   }
   if(w===320){
    await button('Not now').tap();await invitation.waitFor({state:'hidden'});
    await button('Help').tap();await button('First plan').tap();await button('Start optional plan').tap();
   }else await button('Make first plan').tap();
   const tab=name=>page.getByRole('tab',{name,exact:true});
   await field('First task').fill('Read a chapter');
   assert.equal(await field('Routine name').count(),0,'Only the active first-plan section is present');
   if(w===320){
    await page.evaluate(()=>{location.hash='#/home';});await invitation.waitFor();
    await button('Make first plan').tap();assert.equal(await field('First task').inputValue(),'Read a chapter');
   }
   if(w===390){
    await page.evaluate(()=>{const original=Storage.prototype.setItem;window.__qaRestoreStarter=()=>{Storage.prototype.setItem=original;};Storage.prototype.setItem=function(k,v){if(k.startsWith('@lifequest/starter-plan/v1/'))throw new DOMException('QA starter write failure','QuotaExceededError');return original.call(this,k,v);};});
    await field('First task').fill('Read a chapter draft');
    await button('Home').tap();await page.getByText('Leave without saving your latest changes?',{exact:true}).waitFor();
    await button('Keep editing').tap();assert.equal(await field('First task').inputValue(),'Read a chapter draft');
    await page.evaluate(()=>window.__qaRestoreStarter());await field('First task').fill('Read a chapter');await button('Save draft & leave').tap();await invitation.waitFor();
    await button('Make first plan').tap();assert.equal(await field('First task').inputValue(),'Read a chapter');
   }
   await field('Task minutes (optional)').fill('20');
   await tab('Routine').tap();await field('Routine name').fill('Review notes');
   await field('Routine minutes (optional)').fill('15');
   await page.getByRole('checkbox',{name:'Routine Monday',exact:true}).tap();
   await page.getByRole('checkbox',{name:'Routine Wednesday',exact:true}).tap();
   for(const day of ['Monday','Wednesday']){const choice=page.getByRole('checkbox',{name:'Routine '+day,exact:true});assert.equal(await choice.getAttribute('aria-checked'),'true');assert.match(await choice.textContent(),/✓/);}
   assert.equal(await page.getByRole('checkbox',{name:'Routine Tuesday',exact:true}).getAttribute('aria-checked'),'false');
   await tab('Goal').tap();await field('Goal name').fill('January exam');
   await field('Goal deadline (optional)').fill('2027-01-29');
   await field('Next step (optional)').fill('Arrays');
   // Debounced local drafts survive a restart even before the preview.
   await page.clock.fastForward(250);await page.waitForFunction(()=>localStorage.getItem('@lifequest/starter-plan/v1/'+ '00000000-0000-4000-8000-000000000081')?.includes('Arrays'));
   await page.reload();await field('First task').waitFor();assert.equal(await field('First task').inputValue(),'Read a chapter');
   await tab('Goal').tap();assert.equal(await field('Goal name').inputValue(),'January exam');
   const footer=page.getByTestId('starter-draft-actions');await footer.waitFor();const box=await button('Review first plan').boundingBox();assert(box&&box.height>=44&&box.y+box.height<=h,'First plan review is in a fixed touchable dock');await page.screenshot({path:out+'/first-plan-goal-'+w+'.png'});
   await button('Review first plan').tap();await page.getByRole('heading',{name:'Review first plan',exact:true}).waitFor();
   assert.equal(tasks.length,0);assert.equal(requests.length,0);
   let stalePeer=null;
   if(w===320||w===430){
    stalePeer=await ctx.newPage();await stalePeer.clock.install({time:new Date(today+'T10:00:00+05:00')});
    if(w===430)await stalePeer.addInitScript(()=>window.addEventListener('storage',event=>{if(event.key?.startsWith('@lifequest/starter-plan/v1/'))event.stopImmediatePropagation();},true));
    await stalePeer.goto(site+'#/starter');await stalePeer.getByRole('button',{name:'Confirm first plan',exact:true}).waitFor();
    await stalePeer.getByText('Read a chapter',{exact:true}).waitFor();
    // The other actual browser holds an older review. Change the first plan through its real editor.
    await button('Edit preview').tap();await field('First task').fill('Read a chapter revised');await button('Review first plan').tap();
    await page.getByRole('heading',{name:'Review first plan',exact:true}).waitFor();
    await page.getByText('Read a chapter revised',{exact:true}).waitFor();
    if(w===320){await stalePeer.getByText(/Your first plan changed in another window/).waitFor();assert.equal(await stalePeer.getByRole('button',{name:'Confirm first plan',exact:true}).isEnabled(),false);}
    if(w===430){
     // Exercise exact starter-plan CAS while the card library is still unchanged.
     // After the other tab saves its goal, the new earlier library check would
     // correctly refuse first and would not exercise this independent guard.
     const oldConfirm=stalePeer.getByRole('button',{name:'Confirm first plan',exact:true});
     assert.equal(await oldConfirm.isEnabled(),true,'Fixture suppresses the peer event so the exact CAS is exercised');await oldConfirm.tap();
     await stalePeer.getByText(/Your first plan changed in another window/).waitFor();assert.equal(await oldConfirm.isEnabled(),false);assert.equal(requests.length,0);assert.equal(tasks.length,0);
    }
   }
   await page.getByText('Repeats · Mon · Wed · 15 min',{exact:true}).waitFor();
   const reviewKinds=['one_off','routine','goal'];
   for(const [index,kind] of reviewKinds.entries()){
    const row=page.getByTestId('starter-review-'+kind);await row.waitFor();
    const paint=await row.evaluate(e=>({bg:getComputedStyle(e).backgroundColor,width:e.getBoundingClientRect().width,x:e.getBoundingClientRect().x}));
    assert.equal(paint.bg,['rgb(224, 234, 241)','rgb(220, 238, 230)','rgb(247, 228, 186)'][index]);
    assert(paint.x>=0&&paint.x+paint.width<=w,'Reviewed '+kind+' must fit the phone');
   }
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await page.screenshot({path:out+'/first-plan-'+w+'.png'});
   if(w===390){
    await button('Confirm first plan').tap();await button('Retry same plan').waitFor();
    assert.equal(tasks.length,2);assert.equal(requests.length,1);
    await page.reload();await button('Retry same plan').waitFor();
    // Fail only the local card write; tasks should stay confirmed and not
    // be re-submitted when the card is retried.
    await page.evaluate(()=>{
      const original=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){if(k.startsWith('@lifequest/project-cards/v1/')){Storage.prototype.setItem=original;throw new DOMException('QA card write failure','QuotaExceededError');}return original.call(this,k,v);}
    });
    await button('Retry same plan').tap();
    await page.getByText('Could not confirm the goal card. Confirmed Agenda tasks are kept. Reload Cards before retrying this exact plan.',{exact:true}).waitFor();
    assert.deepEqual(requests[0],requests[1]);assert.equal(tasks.length,2);
    await button('Reload saved cards').tap();await page.waitForTimeout(500);
    await button('Retry same plan').tap();
   }else await button('Confirm first plan').tap();
   await page.getByRole('heading',{name:'Your plan is saved',exact:true}).waitFor();
   assert.equal(requests.length,w===390?2:1);assert.equal(tasks.length,2);
   if(stalePeer){
    const oldConfirm=stalePeer.getByRole('button',{name:'Confirm first plan',exact:true});
    await stalePeer.getByText(/Your first plan changed in another window/).waitFor();
    assert.equal(await oldConfirm.isEnabled(),false);assert.equal(requests.length,1);assert.equal(tasks.length,2);
    assert.equal(tasks.find(t=>t.kind==='one_off').title,'Read a chapter revised');
    await stalePeer.getByRole('button',{name:'Reload saved first plan',exact:true}).tap();
    await stalePeer.getByRole('heading',{name:'Your plan is saved',exact:true}).waitFor();
    await stalePeer.getByText('Read a chapter revised',{exact:true}).waitFor();
    await stalePeer.close();
   }
   assert.deepEqual(tasks.find(t=>t.kind==='routine').routineDays,[1,3]);
   await page.getByText('✓ Saved in Cards',{exact:true}).waitFor();
   await button('Set protected time').tap();await page.getByRole('heading',{name:'Your time',exact:true}).waitFor();
   await page.getByRole('button',{name:'First plan',exact:true}).tap();await page.getByRole('heading',{name:'Your plan is saved',exact:true}).waitFor();
   assert.equal(tasks.length,2);assert.equal(requests.length,w===390?2:1);
   await button('Open Agenda').tap();
   await page.getByRole('checkbox',{name:/Read a chapter/}).waitFor();
   await page.getByRole('checkbox',{name:/Review notes/}).waitFor();
   await page.getByRole('tab',{name:'Coming up',exact:true}).tap();
   await page.getByRole('tab',{name:'Routines',exact:true}).tap();
   await page.getByTestId('agenda-upcoming-routines').getByText('Review notes',{exact:true}).waitFor();
   await page.goto(site+'#/cards');await button('Open card: January exam').waitFor();
   await page.goto(site);await page.reload();assert.equal(await invitation.count(),0);
   if(w===430){
    user=makeUser(B);await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),sessionFor(user));await page.reload();
    await page.getByText('Other',{exact:true}).waitFor();assert.equal(await invitation.count(),0);
    await page.goto(site+'#/starter');await button('Start optional plan').waitFor();
    assert.equal(await page.getByText('January exam',{exact:true}).count(),0);
    assert.equal(requests.length,1);
    await button('Start optional plan').tap();
    await field('First task').fill('Another day');
    await button('Review first plan').tap();
    await page.getByRole('heading',{name:'Review first plan',exact:true}).waitFor();
    await page.clock.fastForward(14*60*60000+60000);
    await button('Confirm first plan').tap();
    await page.getByText('Your plan date changed. Edit the preview before saving.',{exact:true}).waitFor();
    assert.equal(requests.length,1,'Midnight requires a renewed review before any server write');
   }
   assert.deepEqual(errors,[]);
   console.log('Starter plan '+w+'px: actual onboarding, draft/review/reload, canonical task + weekdays, goal, confirmation and account safety PASS');
  }finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
