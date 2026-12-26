const {openPromiseView}=require('./promiseNavigation.cjs');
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
   let current=owner,level=4,reached=4,lost=false,wrong=false,changed=false,prayerOn=false,deadlineUnavailable=false,profileZone='UTC',wrongWeekly=false,weeklyHistory=false,wrongStreak=false,streakHistory=false;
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
    if(u.pathname.endsWith('/rest/v1/promise_results')&&streakHistory&&u.searchParams.get('promise_id')){
      const record=records.find(r=>'eq.'+r.id===u.searchParams.get('promise_id')&&r.user_id===current&&r.check_type==='streak');
      if(record){const end=new Date(record.params.start_day+'T00:00:00Z');end.setUTCDate(end.getUTCDate()+record.params.target_days-1);return reply([{id:crypto.randomUUID(),user_id:current,promise_id:record.id,result_date:end.toISOString().slice(0,10),result:'kept',trust_delta:2}]);}
    }
    if(u.pathname.endsWith('/rest/v1/promise_results')&&weeklyHistory&&u.searchParams.get('promise_id')){
      const record=records.find(r=>'eq.'+r.id===u.searchParams.get('promise_id')&&r.user_id===current&&r.params.task_goal==='weekly');
      if(record){const end=new Date(record.params.start_day+'T00:00:00Z');end.setUTCDate(end.getUTCDate()+6);
       return reply([{id:crypto.randomUUID(),user_id:current,promise_id:record.id,result_date:end.toISOString().slice(0,10),result:'kept',trust_delta:2}]);}
      return reply([]);
    }
    if(u.pathname.endsWith('/rest/v1/promises'))return reply(records.filter(r=>r.user_id===current));
    if(u.pathname.includes('/rpc/')){
     const a=route.request().postDataJSON(),name=u.pathname.split('/').at(-1);
     if(name==='get_lifequest_promise_capacity'){
      if(a.expected_owner!==current)return reply({message:'account_changed'},403);return reply({owner_id:current,max_active:current===owner&&reached>=5?6:5,active_count:records.filter(r=>r.user_id===current&&r.status==='active').length,next_level:current===owner&&reached>=5?10:5});
     }
     if(name==='get_streak_promise_progress'){
      assert.equal(a.expected_owner,current);const record=records.find(r=>r.id===a.expected_promise&&r.user_id===current);assert(record);
      const rule=record.params,day=a.expected_today,base={owner_id:wrongStreak?owner:current,promise_id:record.id,profile_day:day,target:rule.target_days,start_day:rule.start_day};wrongStreak=false;
      if(a.expected_zone!==rule.streak_zone)return reply({...base,status:'paused',current_run:0,best_run:0});
      if(day<rule.start_day)return reply({...base,status:'scheduled',current_run:0,best_run:0});
      return reply({...base,status:'active',current_run:2,best_run:2});
     }
     if(name==='get_weekly_promise_progress'){
      assert.equal(a.expected_owner,current);const record=records.find(r=>r.id===a.expected_promise&&r.user_id===current);assert(record);
      const rule=record.params,day=a.expected_today,base={owner_id:wrongWeekly?owner:current,promise_id:record.id,profile_day:day,target:rule.min_tasks};wrongWeekly=false;
      if(a.expected_zone!==rule.week_zone)return reply({...base,status:'paused'});
      if(day<rule.start_day)return reply({...base,status:'scheduled',start_day:rule.start_day});
      const date=new Date(day+'T00:00:00Z'),weekday=date.getUTCDay()||7,first=new Date(date),last=new Date(date);
      first.setUTCDate(first.getUTCDate()-weekday+1);last.setUTCDate(last.getUTCDate()+7-weekday);
      return reply({...base,status:'active',week_from:[first.toISOString().slice(0,10),rule.start_day].sort().at(-1),week_end:last.toISOString().slice(0,10),expected_days:3,recorded_days:1,completed_days:1});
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
   await b('Home').tap();level=5;reached=5;await b('Refresh').tap();await t('Lv.5').waitFor();await b('Promises').tap();await t('0 / 6 active promises').waitFor();await t('Next slot: level 10. No need to fill every slot.').waitFor();assert.equal(await t('Next slot: level 10. No need to fill every slot.').evaluate(el=>getComputedStyle(el).color),'rgb(81, 68, 103)');
   await openPromiseView(page,'new');
   const radio=n=>page.getByRole('radio',{name:n,exact:true});
   const paint=loc=>loc.evaluate(el=>({bg:getComputedStyle(el).backgroundColor,fg:getComputedStyle(el.firstElementChild).color,border:getComputedStyle(el).borderColor}));
   const contrast=({bg,fg})=>{const lum=s=>s.match(/\d+/g).slice(0,3).map(n=>{const c=+n/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);const a=lum(bg),b=lum(fg);return(Math.max(a,b)+.05)/(Math.min(a,b)+.05);};
   const types=['Tasks','Prayer','Vow','Photo proof','Streak goal'];const paints=await Promise.all(types.map(n=>paint(radio(n))));
   assert.equal(new Set(paints.map(x=>x.bg)).size,5);assert(paints.every(x=>contrast(x)>=4.5));
   assert.equal(await radio('Tasks').getAttribute('aria-checked'),'true');assert.equal(paints[0].border,'rgb(49, 78, 102)');
   assert.match(await radio('Tasks').textContent(),/✓/);
   for(const n of types){const rect=await radio(n).boundingBox();assert(rect&&rect.height>=44&&rect.width>=44);}
   assert.equal(await b('Log Promise').isEnabled(),false);assert.equal((await paint(b('Log Promise'))).bg,'rgb(233, 225, 239)');
   await page.screenshot({path:out+'/promise-form-'+w+'.png'});
   await form.fill('Finish two saved tasks');assert.equal(await b('Log Promise').isEnabled(),true);assert.equal((await paint(b('Log Promise'))).bg,'rgb(129, 63, 72)');await openPromiseView(page,'active');assert.equal(await form.count(),0);assert.equal(requests.length,0);await b('Return to promise draft').tap();assert.equal(await form.inputValue(),'Finish two saved tasks');await page.getByRole('radio',{name:'At least a number',exact:true}).tap();assert.equal(await page.getByRole('radio',{name:'At least a number',exact:true}).getAttribute('aria-checked'),'true');assert.equal((await paint(radio('At least a number'))).bg,'rgb(224, 234, 241)');assert.match(await radio('At least a number').textContent(),/✓/);
   const target=page.getByRole('textbox',{name:'Minimum tasks per day',exact:true});await target.fill('26');await b('Log Promise').tap();await t('Choose a whole task count from 1 to 25.').waitFor();assert.equal(requests.length,0);
   await target.fill('2');await b('Log Promise').tap();await review.getByText('At least 2 tasks marked done each day',{exact:true}).waitFor();assert.equal(requests.length,0);
   await review.scrollIntoViewIfNeeded();assert.equal(await b('Open app-use promise').count(),0,'Unrelated app-use controls stay out of the active review');const fixed=await b('Confirm promise').boundingBox();assert(fixed&&fixed.height>=44&&fixed.y+fixed.height<=h);await openPromiseView(page,'active');assert.equal(await review.isVisible(),false);assert.equal(requests.length,0);await b('Return to promise review').tap();await review.getByText('At least 2 tasks marked done each day',{exact:true}).waitFor();assert.equal(requests.length,0);await page.screenshot({path:out+'/promise-review-'+w+'.png'});
   await b('Cancel promise review').tap();await review.waitFor({state:'hidden'});assert.equal(requests.length,0);
   await b('Log Promise').tap();wrong=true;await b('Confirm promise').tap();await t('Could not confirm this promise. Retry the same review safely, or check your active promises.').waitFor();assert.equal(records.length,0);
   await page.reload();await t('0 / 6 active promises').waitFor();await b('Retry exact promise').waitFor();assert.equal(await form.count(),0,'Frozen review has no editable promise text');lost=true;await b('Retry exact promise').tap();
   await t('Could not confirm this promise. Retry the same review safely, or check your active promises.').waitFor();assert.equal(records.length,1);
   const savedId=requests[0].p_request_id;assert(requests.every(r=>r.p_request_id===savedId));assert.deepEqual(requests[0].p_params,{task_goal:'count',min_tasks:2});
   current=other;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),ses(other));await page.reload();await t('0 / 5 active promises').waitFor();await review.waitFor({state:'hidden'});await openPromiseView(page,'new');assert.equal(await form.inputValue(),'');
   current=owner;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),ses(owner));await page.reload();await t('1 / 6 active promises').waitFor();await b('Retry exact promise').waitFor();await b('Retry exact promise').tap();await t('Promise saved.').waitFor();assert.equal(await page.getByRole('tab',{name:'Active promises'}).getAttribute('aria-selected'),'true');
   assert.equal(records.length,1);assert.equal(requests.at(-1).p_request_id,savedId);await t('1 / 6 active promises').waitFor();await t('At least 2 tasks marked done each day').waitFor();
   await openPromiseView(page,'new');await form.fill('Another daily task check');await b('Log Promise').tap();await b('Confirm promise').tap();await t('That check is already active. Keep or end the existing promise before adding another.').waitFor();assert.equal(records.length,1);
   await page.reload();await t('1 / 6 active promises').waitFor();await review.waitFor({state:'hidden'});
   await page.screenshot({path:out+'/promise-saved-'+w+'.png'});
   current=other;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),ses(other));await page.reload();await t('0 / 5 active promises').waitFor();
   await openPromiseView(page,'new');await form.fill('Weekly reading promise');await page.getByRole('radio',{name:'One saved task',exact:true}).tap();
   await page.getByRole('radio',{name:'Read notes · Routine · Mon · Wed · Fri',exact:true}).waitFor();
   await page.getByRole('radio',{name:'Read notes · Routine · Tue · Thu',exact:true}).tap();assert.equal(await page.getByRole('radio',{name:'Read notes · Routine · Tue · Thu',exact:true}).getAttribute('aria-checked'),'true');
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
   await openPromiseView(page,'new');await form.fill('Record Isha in its window');await page.getByRole('radio',{name:'Prayer',exact:true}).tap();assert.equal((await paint(radio('Prayer'))).border,'rgb(109, 78, 34)');
   await page.getByRole('radio',{name:'One prayer',exact:true}).tap();await t('Prayer tracking is off. Enable it in Settings to use this check.').waitFor();
   await b('Log Promise').tap();await t('Enable prayer tracking in Settings before choosing this check.').waitFor();
   assert.equal(records.length,2);
   prayerOn=true;await page.reload();await t('1 / 5 active promises').waitFor();
   await openPromiseView(page,'new');await form.fill('Record Isha in its window');await page.getByRole('radio',{name:'Prayer',exact:true}).tap();assert.equal((await paint(radio('Prayer'))).border,'rgb(109, 78, 34)');await page.getByRole('radio',{name:'One prayer',exact:true}).tap();
   await b('Log Promise').tap();await t('Choose the prayer you want to check.').waitFor();
   await page.getByRole('radio',{name:'Isha',exact:true}).tap();await page.getByRole('radio',{name:'Within window',exact:true}).tap();
   await page.getByRole('radio',{name:'Isha',exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/prayer-choice-'+w+'.png'});
   await b('Log Promise').tap();await review.getByText('Isha · Mark within saved prayer window',{exact:true}).waitFor();
   await review.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/prayer-review-'+w+'.png'});
   await b('Confirm promise').tap();await t('Promise saved.').waitFor();
   assert.equal(records.length,3);assert.deepEqual(requests.at(-1).p_params,{prayer_goal:'selected',prayer:'isha',timing:'in_window'});
   await page.reload();await t('2 / 5 active promises').waitFor();await t('Isha · Mark within saved prayer window').waitFor();
   await b('Review end promise: Weekly reading promise').tap();await b('Confirm end promise').tap();await t('1 / 5 active promises').waitFor();
   await openPromiseView(page,'new');await form.fill('Submit by my clock');await page.getByRole('radio',{name:'Finish by a time',exact:true}).tap();await page.getByRole('radio',{name:/Submit report ·/}).tap();
   const clock=page.getByRole('textbox',{name:'Task promise deadline'});await clock.fill('24:00');await b('Log Promise').tap();await t('Enter a 24-hour deadline, for example 18:30.').waitFor();
   await clock.fill('17:00');await b('Log Promise').tap();await review.getByText('Finish Submit report by 17:00 (UTC)',{exact:true}).waitFor();
   deadlineUnavailable=true;await b('Confirm promise').tap();await t('That deadline has passed or cannot be resolved for this task. Choose another clock.').waitFor();
   await clock.fill('19:00');await b('Log Promise').tap();await review.getByText('Finish Submit report by 19:00 (UTC)',{exact:true}).waitFor();await review.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/deadline-review-'+w+'.png'});
   await b('Confirm promise').tap();await t('Promise saved.').waitFor();
   assert.deepEqual(requests.at(-1).p_params,{task_goal:'deadline',task_id:oneOff,task_title:'Submit report',task_kind:'one_off',deadline_clock:'19:00',deadline_zone:'UTC'});
   await page.reload();await t('2 / 5 active promises').waitFor();await t('Finish Submit report by 19:00 (UTC)').waitFor();
   profileZone='Asia/Karachi';await page.reload();await t('Paused after a profile time-zone change. End and review a new clock when ready.').waitFor();
   profileZone='UTC';await page.reload();await t('2 / 5 active promises').waitFor();
   await b('Review end promise: Submit by my clock').tap();await b('Confirm end promise').tap();await t('1 / 5 active promises').waitFor();
   await openPromiseView(page,'new');await form.fill('Read notes three times a week');await page.getByRole('radio',{name:'Times each week',exact:true}).tap();
   await page.getByRole('radio',{name:'Read notes · Routine · Mon · Wed · Fri',exact:true}).tap();
   assert.equal(await page.getByRole('radio',{name:/Submit report ·/}).count(),0);
   await page.getByRole('radio',{name:'Next Monday',exact:true}).tap();
   const weeklyCount=page.getByRole('textbox',{name:'Minimum routine completions per week',exact:true});await weeklyCount.fill('4');await b('Log Promise').tap();
   await t('Choose 1 to 3 occurrences for the first week.').waitFor();
   await weeklyCount.fill('3');await b('Log Promise').tap();await review.getByText('Read notes · 3 times per Mon–Sun week',{exact:true}).waitFor();
   await review.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/weekly-review-'+w+'.png'});
   await b('Confirm promise').tap();await t('Promise saved.').waitFor();const week=records.at(-1);assert.equal(week.params.task_goal,'weekly');assert.deepEqual(week.params.week_days,[1,3,5]);assert.equal(week.params.min_tasks,3);assert.equal(week.params.task_id,firstRoutine);
   const weeklyPanel=page.getByTestId('weekly-progress-'+week.id);
   await weeklyPanel.getByText(/Your first week starts/).waitFor();
   await page.clock.setFixedTime(new Date(week.params.start_day+'T12:00:00Z'));wrongWeekly=true;await page.reload();
   await weeklyPanel.getByText('Could not verify this week’s saved progress.',{exact:true}).waitFor();
   await weeklyPanel.getByRole('button',{name:'Retry weekly progress'}).tap();await weeklyPanel.getByText('1 / 3 completions this week',{exact:true}).waitFor();
   await weeklyPanel.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/weekly-progress-'+w+'.png'});
   const followingWeek=new Date(week.params.start_day+'T12:00:00Z');followingWeek.setUTCDate(followingWeek.getUTCDate()+7);weeklyHistory=true;await page.clock.setFixedTime(followingWeek);await page.reload();
   await b('View saved results for Read notes three times a week').tap();await page.getByText(/Week ending .* · Kept/).waitFor();
   await openPromiseView(page,'new');await form.fill('Build a new good-day streak');await page.getByRole('radio',{name:'Streak goal',exact:true}).tap();
   await page.getByRole('radio',{name:'7 good days',exact:true}).tap();
   await b('Log Promise').tap();await review.getByText(/7 consecutive good days · starts/).waitFor();
   await review.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/streak-goal-review-'+w+'.png'});
   const savedBefore=records.length;
   await b('Cancel promise review').tap();assert.equal(records.length,savedBefore);
   await b('Log Promise').tap();await b('Confirm promise').tap();await t('Promise saved.').waitFor();
   const streak=records.at(-1),rule=streak.params;assert.equal(streak.check_type,'streak');assert.equal(rule.target_days,7);assert.equal(rule.streak_zone,'UTC');
   const panel=page.getByTestId('streak-promise-progress-'+streak.id);
   await panel.getByText(/Your streak goal starts/).waitFor();
   const activeDate=new Date(rule.start_day+'T12:00:00Z');activeDate.setUTCDate(activeDate.getUTCDate()+2);
   await page.clock.setFixedTime(activeDate);wrongStreak=true;await page.reload();
   await panel.getByText('Could not verify the saved streak progress.').waitFor();
   await panel.getByRole('button',{name:'Retry streak progress'}).tap();await panel.getByText('2 / 7 consecutive good days').waitFor();
   await panel.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/streak-goal-progress-'+w+'.png'});
   profileZone='Asia/Karachi';await page.reload();await panel.getByText(/Paused after a time-zone change/).waitFor();
   profileZone='UTC';const finalDate=new Date(rule.start_day+'T12:00:00Z');finalDate.setUTCDate(finalDate.getUTCDate()+7);
   await page.clock.setFixedTime(finalDate);streak.status='kept';streakHistory=true;await page.reload();
   await openPromiseView(page,'past');await b('View saved results for Build a new good-day streak').tap();await page.getByText(/ · Kept/).last().waitFor();
   assert.equal(await panel.count(),0);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   assert.deepEqual(errors,[]);console.log('Reviewed promises '+w+'px: exact target, cancel, owner error, durable retry after lost save and account change, one receipt, capacity and duplicate refusal PASS');
  }catch(e){await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
