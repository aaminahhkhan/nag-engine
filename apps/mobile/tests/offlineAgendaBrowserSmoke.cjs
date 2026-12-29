const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-offline-agenda-shots';
fs.mkdirSync(out,{recursive:true});
const A='00000000-0000-4000-8000-000000000561',B='00000000-0000-4000-8000-000000000562',today='2026-12-23',zone='Asia/Karachi';
const cache=id=>'@lifequest/agenda-readback/v1/'+id,drafts=id=>'@lifequest/offline-agenda-draft/v1/'+id;
const user={id:A,aud:'authenticated',role:'authenticated',email:'offline-snapshot@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00Z'};
const session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const otherCopy={version:1,owner:B,day:today,zone,confirmedAt:today+'T11:00Z',rows:[{id:'other',title:'Other account secret',day:today,time:null,minutes:10,status:'pending',clockNeedsReview:false}]};
const otherDraft={version:1,owner:B,stage:'draft',savedDay:today,savedZone:zone,batch:{id:'00000000-0000-4000-8000-000000000999',rows:[{title:'Other account draft',day:today,durationMinutes:null,effort:2,important:false}]}};
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:'America/Los_Angeles',reducedMotion:w===430?'reduce':'no-preference'});
  try{
   const page=await ctx.newPage(),errors=[],sends=[],mutations=[],receipts=new Map();
   page.on('pageerror',e=>errors.push(e.message));
   let offline=false,lose=true,current=today;
   await page.clock.install({time:new Date(today+'T16:00:00+05:00')});
   await page.addInitScript(({session,otherKey,otherCopy,otherDraftKey,otherDraft})=>{
    if(!localStorage.getItem('offline-agenda-fixture-seeded')){localStorage.setItem('offline-agenda-fixture-seeded','yes');localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session));}
    if(!localStorage.getItem(otherKey))localStorage.setItem(otherKey,JSON.stringify(otherCopy));
    if(!localStorage.getItem(otherDraftKey))localStorage.setItem(otherDraftKey,JSON.stringify(otherDraft));
   },{session,otherKey:cache(B),otherCopy,otherDraftKey:drafts(B),otherDraft});
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    const reply=(json,status=200)=>route.fulfill({json,status,headers});
    if(method==='OPTIONS')return route.fulfill({status:200,headers});
    const action=u.pathname.includes('/rpc/')?u.pathname.split('/').at(-1):null;
    if(offline){
     if(action==='create_chat_task_batch')sends.push({unexpectedOffline:true});
     // The app shell remains available for a genuine cold reload, but the
     // backend connection cannot be reached (including auth requests).
     return route.abort('internetdisconnected');
    }
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user;
    if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:A,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:today+'T00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:7,xp_total:650,coins:44,trust:20,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine'){
     data=[{id:'task',title:'Confirmed lecture',kind:'one_off',schedule_time:'18:00',important:false,effort:2,duration_min:25},...[...receipts.values()].flatMap(r=>r.rows.map((row,i)=>({id:r.ids[i],title:row.title,kind:'one_off',schedule_time:null,important:row.important,effort:row.effort,duration_min:row.durationMinutes})))];
    }
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+current){
     data=[{id:'occ',task_id:'task',occurrence_date:current,status:'pending',xp_awarded:0,coins_awarded:0,scheduled_at:current+'T13:00Z',planned_clock:'18:00'},...[...receipts.values()].flatMap(r=>r.rows.flatMap((row,i)=>row.day===current?[{id:'occ-'+r.ids[i],task_id:r.ids[i],occurrence_date:row.day,status:'pending',xp_awarded:0,coins_awarded:0,scheduled_at:null}]:[]))];
    }
    if(action){
     const args=route.request().postDataJSON();data={};
     if(action==='create_chat_task_batch'){
      assert.equal(args.p_expected_zone,zone);assert.equal(args.p_expected_day,current);
      assert.equal(args.p_expected_owner,A);sends.push(args);
      if(receipts.has(args.p_request_id)){assert.deepEqual(receipts.get(args.p_request_id).rows,args.p_rows);return reply({task_ids:receipts.get(args.p_request_id).ids});}
      const ids=args.p_rows.map((r,i)=>'saved-'+i);receipts.set(args.p_request_id,{rows:args.p_rows,ids});
      if(lose){lose=false;return reply({message:'Synthetic lost confirmation'},500);}
      return reply({task_ids:ids});
     }else if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
     else if(/complete_occurrence|uncomplete_occurrence|move_reviewed|create_task|purchase|award|delete_task/.test(action))mutations.push(action);
    }
    return reply(data);
   });
   const btn=name=>page.getByRole('button',{name,exact:true}),field=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
   const read=k=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),k);
   await page.goto(site+'#/agenda');await page.getByRole('checkbox',{name:/Confirmed lecture/}).waitFor();
   await page.waitForFunction(k=>!!localStorage.getItem(k),cache(A));
   const confirmed=await read(cache(A));assert.equal(confirmed.owner,A);assert.equal(confirmed.rows[0].time,'18:00');
   assert.equal(JSON.stringify(confirmed).includes('xp_awarded'),false);
   offline=true;await page.reload();
   const panel=page.getByTestId('offline-agenda');await panel.waitFor({timeout:60000});
   await panel.getByText('Confirmed lecture',{exact:true}).waitFor();
   assert.equal(await page.getByRole('checkbox',{name:/Confirmed lecture/}).count(),0);
   assert.equal(await page.getByText('Other account secret',{exact:true}).count(),0);
   assert.equal(await page.getByText('44 Coins',{exact:true}).count(),0);
   const quick=page.getByTestId('offline-quick-actions');
   for(const name of ['Go to task drafts','Chat with X','Study & project cards']){
     const target=quick.getByRole('button',{name,exact:true}),box=await target.boundingBox();
     assert(box&&box.height>=44&&box.width>=44&&box.x>=0&&box.x+box.width<=w&&box.y>=0&&box.y+box.height<=h,name+' must be actionable on first viewport');
     assert.equal(await btn(name).count(),1);
   }
   await page.screenshot({path:out+'/readback-'+w+'.png'});
   const draftSection=page.getByTestId('offline-draft-section');
   await btn('Go to task drafts').tap();
   await page.waitForFunction(()=>{const section=document.querySelector('[data-testid=offline-draft-section]');const button=[...section.querySelectorAll('[role=button]')].find(el=>el.textContent==='New task draft');const r=button?.getBoundingClientRect();return !!r&&r.top>=0&&r.bottom<=innerHeight&&r.height>=44;});
   assert.equal(await read(drafts(A)),null);
   await page.reload();await quick.waitFor({timeout:60000});
   await btn('Chat with X').tap();
   await field('Message X').fill('Show open tasks today');await btn('Send message').tap();
   await t('I can’t verify your saved Agenda right now. Refresh it and ask again. Nothing changed.').waitFor();
   assert.equal(await page.getByTestId('chat-task-spotlight').count(),0);assert.equal(await btn('Ask local AI').count(),0);assert.deepEqual(mutations,[]);
   await field('Message X').fill('Add: Draft notes');
   await btn('Send message').tap();await field('Draft task title').waitFor();
   await t('Reviewed · 23 Dec 2026 · '+zone).waitFor();
   await field('Draft task minutes').fill('20');
   await btn('Keep draft on device').tap();
   await t('Kept your tasks on this device. Nothing was added to Agenda. Open saved task drafts when you’re ready.').waitFor();
   assert.deepEqual(sends,[]);
   await btn('Open offline task drafts').tap();await field('Task 1 title').waitFor();
   assert.equal(await field('Task 1 title').inputValue(),'Draft notes');
   assert.equal(await field('Task 1 date').inputValue(),today);
   assert.equal(await field('Task 1 minutes').inputValue(),'20');
   await btn('Add another draft').tap();await field('Task 2 title').fill('Draft practice');
   await field('Task 2 minutes').fill('30');
   await btn('Save drafts on this device').tap();
   await t('Saved on this device. Nothing was sent, scheduled or rewarded.').waitFor();assert.deepEqual(sends,[]);
   const initial=await read(drafts(A));assert.equal(initial.stage,'draft');assert.equal(initial.batch.rows.length,2);
   await page.reload();await field('Task 1 title').waitFor({timeout:60000});assert.equal(await field('Task 1 title').inputValue(),'Draft notes');
   assert.equal(await field('Task 2 minutes').inputValue(),'30');
   await page.screenshot({path:out+'/draft-'+w+'.png'});
   if(w===320){
    // Peer changes the same local draft; stale UI cannot overwrite it.
    const url=site+'offline-agenda-peer.html';await ctx.route(url,r=>r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Peer</title>'}));
    const peer=await ctx.newPage();await peer.goto(url);
    await peer.evaluate(k=>{const value=JSON.parse(localStorage.getItem(k));value.batch.rows[0].title='Peer edited notes';localStorage.setItem(k,JSON.stringify(value));},drafts(A));
    await t('Saved task drafts changed in another window. Reload before editing.').waitFor();
    await field('Task 1 title').waitFor({state:'hidden'});assert.equal(await btn('Save drafts on this device').count(),0,'Invalidated review must not expose stale save controls');
    await btn('Reload task drafts').tap();await field('Task 1 title').waitFor();assert.equal(await field('Task 1 title').inputValue(),'Peer edited notes');
    await peer.close();
   }
   if(w===390){
    current='2026-12-24';await page.clock.setSystemTime(new Date(current+'T16:00:00+05:00'));
   }
   offline=false;await btn('Refresh').tap();
   await btn('Review and add selected tasks').waitFor({timeout:60000});
   assert.equal(sends.length,0,'Reconnect does not send automatically');
   if(w===390){
    await btn('Review and add selected tasks').tap();
    await t('Review each date in the current profile calendar. Choose today or a date within the next year.').waitFor();assert.equal(sends.length,0);
    await field('Task 1 date').fill(current);await field('Task 2 date').fill(current);
   }
   await btn('Review and add selected tasks').tap();
   await t('The server result could not be confirmed. Keep and retry the exact request to avoid duplicates.').waitFor();
   assert.equal(sends.length,1);assert.equal(receipts.size,1);
   const uncertain=await read(drafts(A));assert.equal(uncertain.stage,'uncertain');assert.equal(uncertain.batch.id,sends[0].p_request_id);
   assert.equal(await field('Task 1 title').isEditable(),false);
   await page.reload();await btn('Retry exact task request').waitFor({timeout:60000});
   await btn('Retry exact task request').tap();try{await t('Tasks confirmed in Agenda. No reminders were created.').waitFor();}catch(e){console.error('Retry state',await page.locator('body').innerText(),sends);await page.screenshot({path:out+'/retry-failure-'+w+'.png'});throw e;}
   assert.equal(sends.length,2);assert.deepEqual(sends[0],sends[1]);assert.equal(receipts.size,1);
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),drafts(A)),null);
   await btn('Home').tap();await page.evaluate(()=>location.hash='#/agenda');
   await page.getByRole('checkbox',{name:/Draft practice/}).waitFor();
   assert.equal(await page.getByRole('checkbox',{name:/Draft practice/}).count(),1);
   assert.deepEqual(await read(cache(B)),otherCopy);assert.deepEqual(await read(drafts(B)),otherDraft);
   if(w===430){
    offline=true;await page.reload();await panel.waitFor({timeout:60000});
    await btn('Sign out on this device').tap();
    await page.getByRole('heading',{name:'Sign in',exact:true}).waitFor({timeout:60000});
    assert.equal(await page.evaluate(()=>localStorage.getItem('sb-lifequest-demo-auth-token')),null);
    await page.reload();await page.getByRole('heading',{name:'Sign in',exact:true}).waitFor({timeout:60000});
    assert.equal(await page.getByText('Confirmed lecture',{exact:true}).count(),0);
    assert.equal((await read(cache(A))).owner,A,'Private derived cache stays scoped, not shown while signed out');
   }
   assert.deepEqual(mutations,[]);assert.deepEqual(errors,[]);
   console.log(w+'px offline Agenda: real cached read-only cold restart, explicit local draft, no automatic send, changed-date review, lost-response exact retry and account isolation PASS');
  }finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
