const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-promise-review-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000471',other='00000000-0000-4000-8000-000000000472';
const firstRoutine='00000000-0000-4000-8000-000000000474',secondRoutine='00000000-0000-4000-8000-000000000475',oneOff='00000000-0000-4000-8000-000000000476';
const uid=id=>({id,aud:'authenticated',role:'authenticated',email:'promise-review@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'});
const ses=id=>({access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:uid(id)});
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
  try{
   const records=[],requests=[],receipts=new Map(),errors=[];
   let current=owner,level=4,reached=4,lost=false,wrong=false,changed=false,prayerOn=false,deadlineUnavailable=false,profileZone='UTC';
   page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(s=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s))},ses(owner));
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'},reply=(data,status=200)=>route.fulfill({status,headers,json:data});
    if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});
    if(u.pathname==='/auth/v1/user')return reply(uid(current));
    if(u.pathname.endsWith('/rest/v1/profiles'))return reply({user_id:current,display_name:current===owner?'Nora':'Other account',gender:'unset',timezone:profileZone,onboarded_at:'2026-12-01T00:00:00Z',prayer_location:{enabled:current===other&&prayerOn},intensity:1,nags_enabled:false});
    if(u.pathname.endsWith('/rest/v1/user_state'))return reply({user_id:current,level:current===owner?level:1,xp_total:0,coins:0,trust:0,streak_current:0,streak_best:0,shutdowns_today:0,title_level_reached:current===owner?reached:1});
    if(u.pathname.endsWith('/rest/v1/tasks')){
      const tasks=[{id:firstRoutine,title:'Read notes',kind:'routine',recurrence:{days:[1,3,5]}},{id:secondRoutine,title:'Read notes',kind:'routine',recurrence:{days:[2,4]}},{id:oneOff,title:'Submit report',kind:'one_off'}].map(t=>({...t,user_id:current,effort:1,important:false,schedule_time:null,duration_min:15}));
      if(current!==other)return reply([]);
      return reply(u.searchParams.get('kind')==='eq.routine'?tasks.filter(t=>t.kind==='routine'):tasks);
    }
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&current===other&&u.searchParams.get('occurrence_date')?.startsWith('eq.')){
      return reply([{id:'00000000-0000-4000-8000-000000000477',task_id:oneOff,occurrence_date:u.searchParams.get('occurrence_date').slice(3),status:'pending',xp_awarded:0,coins_awarded:0,scheduled_at:null}]);
    }
    if(u.pathname.endsWith('/rest/v1/promises'))return reply(records.filter(r=>r.user_id===current));
    if(u.pathname.includes('/rpc/')){
     const a=route.request().postDataJSON(),name=u.pathname.split('/').at(-1);
     if(name==='get_lifequest_promise_capacity'){
      if(a.expected_owner!==current)return reply({message:'account_changed'},403);return reply({owner_id:current,max_active:current===owner&&reached>=5?6:5,active_count:records.filter(r=>r.user_id===current&&r.status==='active').length,next_level:current===owner&&reached>=5?10:5});
     }
     if(name==='end_promise'){const record=records.find(r=>r.id===a.p_promise_id&&r.user_id===current);assert(record);record.status='ended';return reply({ok:true,promise_id:record.id});}
     if(name==='create_reviewed_promise'){
      assert.equal(a.expected_owner,current);assert.equal(a.expected_zone,'UTC');assert.match(a.expected_today,/^\d{4}-\d{2}-\d{2}$/);
      requests.push(a);
      const seen=receipts.get(a.p_request_id);
      if(seen){assert.deepEqual(a,seen.request);return reply({...seen.result,replayed:true});}
      if(deadlineUnavailable){deadlineUnavailable=false;return reply({ok:false,owner_id:current,request_id:a.p_request_id,reason:'deadline_unavailable'});}
      if(changed){changed=false;return reply({ok:false,owner_id:current,request_id:a.p_request_id,reason:'target_changed'});}
      if(wrong){wrong=false;return reply({ok:true,owner_id:other,request_id:a.p_request_id,promise_id:'00000000-0000-4000-8000-000000000473',text:a.p_text,check_type:a.p_check_type,params:a.p_params,replayed:false});}
      if(records.some(r=>r.user_id===current&&r.check_type===a.p_check_type&&r.status==='active'))return reply({ok:false,reason:'duplicate_check',owner_id:current,request_id:a.p_request_id});
      const id=crypto.randomUUID(),record={id,user_id:current,text:a.p_text,check_type:a.p_check_type,params:a.p_params,weight:2,status:'active',starts_at:new Date().toISOString(),ends_at:null,created_at:new Date().toISOString()};
      records.push(record);
      const result={ok:true,owner_id:current,request_id:a.p_request_id,promise_id:id,text:a.p_text,check_type:a.p_check_type,params:a.p_params,replayed:false,recent_created_count:1,after_trust_drop:false};receipts.set(a.p_request_id,{request:a,result});
      if(lost){lost=false;return reply({message:'Lost response after actual save'},503);}
      return reply(result);
     }
     if(name==='log_owned_event')return reply({client_event_id:a.p_client_event_id,logged:true});
     return reply({});
    }
    return reply([]);
   });
   const b=name=>page.getByRole('button',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),form=page.getByRole('textbox',{name:'Promise text',exact:true}),review=page.getByTestId('promise-creation-review');
   await page.goto(site);await t('Nora').waitFor();await b('Promises').tap();await t('0 / 5 active promises').waitFor();
   await b('Home').tap();level=5;reached=5;await b('Refresh').tap();await t('Lv.5').waitFor();await b('Promises').tap();await t('0 / 6 active promises').waitFor();await t('Another slot unlocks at level 10. There’s no need to fill them.').waitFor();assert.equal(await t('Another slot unlocks at level 10. There’s no need to fill them.').evaluate(el=>getComputedStyle(el).color),'rgb(81, 68, 103)');
   await form.fill('Finish two saved tasks');await page.getByRole('radio',{name:'At least a number',exact:true}).tap();
   const target=page.getByRole('textbox',{name:'Minimum tasks per day',exact:true});await target.fill('26');await b('Log Promise').tap();await t('Choose a whole task count from 1 to 25.').waitFor();assert.equal(requests.length,0);
   await target.fill('2');await b('Log Promise').tap();await review.getByText('At least 2 tasks marked done each day',{exact:true}).waitFor();assert.equal(requests.length,0);
   await review.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/promise-review-'+w+'.png'});
   await b('Cancel promise review').tap();await review.waitFor({state:'hidden'});assert.equal(requests.length,0);
   await b('Log Promise').tap();wrong=true;await b('Confirm promise').tap();await t('Could not confirm this promise. Retry the same review safely, or check your active promises.').waitFor();assert.equal(records.length,0);
   await page.reload();await t('0 / 6 active promises').waitFor();await b('Retry exact promise').waitFor();assert.equal(await form.count(),0,'Frozen review has no editable promise text');lost=true;await b('Retry exact promise').tap();
   await t('Could not confirm this promise. Retry the same review safely, or check your active promises.').waitFor();assert.equal(records.length,1);
   const savedId=requests[0].p_request_id;assert(requests.every(r=>r.p_request_id===savedId));assert.deepEqual(requests[0].p_params,{task_goal:'count',min_tasks:2});
   current=other;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),ses(other));await page.reload();await t('0 / 5 active promises').waitFor();await review.waitFor({state:'hidden'});assert.equal(await form.inputValue(),'');
   current=owner;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),ses(owner));await page.reload();await t('1 / 6 active promises').waitFor();await b('Retry exact promise').waitFor();await b('Retry exact promise').tap();await t('Promise saved.').waitFor();
   assert.equal(records.length,1);assert.equal(requests.at(-1).p_request_id,savedId);await t('1 / 6 active promises').waitFor();await t('At least 2 tasks marked done each day').waitFor();
   await form.fill('Another daily task check');await b('Log Promise').tap();await b('Confirm promise').tap();await t('That check is already active. Keep or end the existing promise before adding another.').waitFor();assert.equal(records.length,1);
   await page.reload();await t('1 / 6 active promises').waitFor();await review.waitFor({state:'hidden'});
   await page.screenshot({path:out+'/promise-saved-'+w+'.png'});
   current=other;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),ses(other));await page.reload();await t('0 / 5 active promises').waitFor();
   await form.fill('Weekly reading promise');await page.getByRole('radio',{name:'One saved task',exact:true}).tap();
   await page.getByRole('radio',{name:'Read notes · Routine · Mon · Wed · Fri',exact:true}).waitFor();
   await page.getByRole('radio',{name:'Read notes · Routine · Tue · Thu',exact:true}).tap();
   await page.getByRole('radio',{name:'Read notes · Routine · Tue · Thu',exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/selected-list-'+w+'.png'});
   await b('Log Promise').tap();await review.getByText('Selected routine: Read notes',{exact:true}).waitFor();
   await review.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/selected-routine-'+w+'.png'});
   changed=true;await b('Confirm promise').tap();await t('The selected task changed or is no longer available. Refresh Agenda and choose again.').waitFor();
   assert.equal(records.length,1);assert.deepEqual(requests.at(-1).p_params,{task_goal:'selected',task_id:secondRoutine,task_title:'Read notes',task_kind:'routine'});
   await page.getByRole('textbox',{name:'Find a saved task'}).fill('Submit');await page.getByRole('radio',{name:/Submit report ·/}).tap();
   await b('Log Promise').tap();await review.getByText('Selected task: Submit report',{exact:true}).waitFor();await b('Cancel promise review').tap();
   await page.getByRole('textbox',{name:'Find a saved task'}).fill('Read');await page.getByRole('radio',{name:'Read notes · Routine · Mon · Wed · Fri',exact:true}).tap();
   await b('Log Promise').tap();await b('Confirm promise').tap();await t('Promise saved.').waitFor();
   assert.equal(records.length,2);assert.deepEqual(requests.at(-1).p_params,{task_goal:'selected',task_id:firstRoutine,task_title:'Read notes',task_kind:'routine'});
   await page.reload();await t('1 / 5 active promises').waitFor();await t('Selected routine: Read notes').waitFor();
   await form.fill('Record Isha in its window');await page.getByRole('radio',{name:'Prayer',exact:true}).tap();
   await page.getByRole('radio',{name:'One prayer',exact:true}).tap();await t('Prayer tracking is off. Enable it in Settings to use this check.').waitFor();
   await b('Log Promise').tap();await t('Enable prayer tracking in Settings before choosing this check.').waitFor();
   assert.equal(records.length,2);
   prayerOn=true;await page.reload();await t('1 / 5 active promises').waitFor();
   await form.fill('Record Isha in its window');await page.getByRole('radio',{name:'Prayer',exact:true}).tap();await page.getByRole('radio',{name:'One prayer',exact:true}).tap();
   await b('Log Promise').tap();await t('Choose the prayer you want to check.').waitFor();
   await page.getByRole('radio',{name:'Isha',exact:true}).tap();await page.getByRole('radio',{name:'Within window',exact:true}).tap();
   await page.getByRole('radio',{name:'Isha',exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/prayer-choice-'+w+'.png'});
   await b('Log Promise').tap();await review.getByText('Isha · Mark within saved prayer window',{exact:true}).waitFor();
   await review.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/prayer-review-'+w+'.png'});
   await b('Confirm promise').tap();await t('Promise saved.').waitFor();
   assert.equal(records.length,3);assert.deepEqual(requests.at(-1).p_params,{prayer_goal:'selected',prayer:'isha',timing:'in_window'});
   await page.reload();await t('2 / 5 active promises').waitFor();await t('Isha · Mark within saved prayer window').waitFor();
   await b('Review end promise: Weekly reading promise').tap();await b('Confirm end promise').tap();await t('1 / 5 active promises').waitFor();
   await form.fill('Submit by my clock');await page.getByRole('radio',{name:'Finish by a time',exact:true}).tap();await page.getByRole('radio',{name:/Submit report ·/}).tap();
   const clock=page.getByRole('textbox',{name:'Task promise deadline'});await clock.fill('24:00');await b('Log Promise').tap();await t('Enter a 24-hour deadline, for example 18:30.').waitFor();
   await clock.fill('17:00');await b('Log Promise').tap();await review.getByText('Finish Submit report by 17:00 (UTC)',{exact:true}).waitFor();
   deadlineUnavailable=true;await b('Confirm promise').tap();await t('That deadline has passed or cannot be resolved for this task. Choose another clock.').waitFor();
   await clock.fill('19:00');await b('Log Promise').tap();await review.getByText('Finish Submit report by 19:00 (UTC)',{exact:true}).waitFor();await review.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/deadline-review-'+w+'.png'});
   await b('Confirm promise').tap();await t('Promise saved.').waitFor();
   assert.deepEqual(requests.at(-1).p_params,{task_goal:'deadline',task_id:oneOff,task_title:'Submit report',task_kind:'one_off',deadline_clock:'19:00',deadline_zone:'UTC'});
   await page.reload();await t('2 / 5 active promises').waitFor();await t('Finish Submit report by 19:00 (UTC)').waitFor();
   profileZone='Asia/Karachi';await page.reload();await t('Paused after a profile time-zone change. End and review a new clock when ready.').waitFor();
   assert.deepEqual(errors,[]);console.log('Reviewed promises '+w+'px: exact target, cancel, owner error, durable retry after lost save and account change, one receipt, capacity and duplicate refusal PASS');
  }catch(e){await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
