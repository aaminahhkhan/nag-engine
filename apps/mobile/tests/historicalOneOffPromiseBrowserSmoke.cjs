const {openPromiseView}=require('./promiseNavigation.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-historical-one-off-shots';fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000931',other='00000000-0000-4000-8000-000000000932',promise='00000000-0000-4000-8000-000000000933',task='00000000-0000-4000-8000-000000000934',occurrence='00000000-0000-4000-8000-000000000935',today='2026-12-24',zone='Asia/Karachi',sourceDay='2026-12-20';
const user=id=>({id,aud:'authenticated',role:'authenticated',email:id===owner?'past-a@example.invalid':'past-b@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00Z'});
const session=id=>({access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:user(id)});
const record={id:promise,user_id:owner,text:'Submit my report',check_type:'task_linked',params:{task_goal:'selected',task_id:task,task_title:'Semester report',task_kind:'one_off'},weight:2,status:'active',starts_at:'2026-12-15T10:00:00+05:00',created_at:'2026-12-15T10:00:00+05:00',ends_at:null};
const candidate={owner_id:owner,promise_id:promise,review_day:today,zone,task_id:task,occurrence_id:occurrence,source_day:sourceDay,completed_at:sourceDay+'T14:00:00+05:00',task_title:'Semester report',rule:'selected'};
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'});
  try{
   const page=await ctx.newPage(),errors=[],reads=[],writes=[],unexpected=[];
   let actor=owner,wrong=w===320,stale=w===390,lost=w===390,receipt=null;
   await page.clock.install({time:new Date(today+'T12:00:00+05:00')});page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(s=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s));},session(owner));
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    const reply=(json,status=200)=>route.fulfill({json,status,headers});if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});let data=[];
    if(u.pathname==='/auth/v1/user')return reply(user(actor));
    if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:actor,display_name:actor===owner?'Nora':'Mira',gender:'unset',timezone:zone,onboarded_at:'2026-12-01T00:00Z',prayer_location:null,intensity:1,nags_enabled:false};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:3,xp_total:50,coins:4,trust:20,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.endsWith('/rest/v1/promises')&&actor===owner)data=[{...record,status:receipt?'kept':'active'}];
    if(u.pathname.endsWith('/rest/v1/promise_results')&&actor===owner&&receipt){const request=u.searchParams.get('result_date');if(!request||request==='eq.'+sourceDay)data=[receipt.result];}
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),req=route.request().postDataJSON();data={};
     if(action==='get_lifequest_promise_capacity')data={owner_id:actor,max_active:5,active_count:actor===owner&&!receipt?1:0,next_level:5};
     else if(action==='review_missed_one_off_promise'){
      assert.deepEqual(req,{expected_owner:owner,expected_zone:zone,expected_day:today,expected_promise:promise});assert.equal(actor,owner);reads.push(req);
      data={owner_id:wrong?other:owner,promise_id:promise,today,zone,candidate:receipt?null:candidate};wrong=false;
     }else if(action==='confirm_missed_one_off_promise'){
      assert.equal(actor,owner);assert.deepEqual(Object.keys(req).sort(),['expected_day','expected_owner','expected_promise','expected_zone','p_evidence','p_request_id']);
      assert.equal(req.expected_owner,owner);assert.equal(req.expected_zone,zone);assert.equal(req.expected_day,today);assert.equal(req.expected_promise,promise);assert.deepEqual(req.p_evidence,candidate);writes.push(req);
      if(stale){stale=false;data={owner_id:owner,promise_id:promise,request_id:req.p_request_id,outcome:'changed'};}
      else if(receipt){assert.equal(req.p_request_id,receipt.request_id);data=receipt;}
      else{
       receipt={owner_id:owner,promise_id:promise,request_id:req.p_request_id,outcome:'saved',result:{id:req.p_request_id,user_id:owner,promise_id:promise,result_date:sourceDay,result:'kept',trust_delta:0,recovery_evidence:candidate}};
       if(lost){lost=false;return reply({message:'lost response'},503);}data=receipt;
      }
     }else if(action==='log_owned_event')data={client_event_id:req.p_client_event_id,logged:true};
     else if(/vow_checkin|adjust_trust|end_promise|complete_occurrence|record_promise_result|reward|purchase/.test(action))unexpected.push(action);
    }
    return reply(data);
   });
   const b=name=>page.getByRole('button',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),panel=page.getByTestId('historical-one-off-'+promise),review=b('Check an older completed task'),confirm=b('Record past completion as kept');
   await page.goto(site+'#/promises');await t('Submit my report').waitFor();await review.tap();
   if(w===320){await t('Couldn’t verify the past task record. Nothing was marked.').waitFor();assert.equal(await confirm.count(),0);await b('Review older completed task again').tap();}
   await panel.getByText('Saved task date: 20 Dec 2026',{exact:true}).waitFor();
   assert.equal(await b('Review end promise: Submit my report').isEnabled(),false);assert.equal(writes.length,0);
   await panel.getByText('Saved task date: 20 Dec 2026',{exact:true}).evaluate(el=>el.scrollIntoView({block:'center'}));await page.screenshot({path:out+'/past-task-review-'+w+'.png'});
   if(w===320){await b('Keep existing promise record').tap();await review.waitFor();assert.equal(await b('Review end promise: Submit my report').isEnabled(),true);assert.equal(writes.length,0);await review.tap();await confirm.waitFor();}
   if(w===430){
    actor=other;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),session(other));await page.reload();await openPromiseView(page,'active');await t('No active promises yet.').waitFor();assert.equal(await panel.count(),0);assert.equal(writes.length,0);
    actor=owner;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),session(owner));await page.reload();await review.tap();await confirm.waitFor();
   }
   await confirm.tap();
   if(w===390){
    await t('The saved task or promise changed. No result was added by this review.').waitFor();assert.equal(receipt,null);assert.equal(await confirm.count(),0);
    await b('Review older completed task again').tap();await confirm.tap();await t('Couldn’t confirm the result. Retry this exact review or refresh your saved promises.').waitFor();assert(receipt);await confirm.tap();
   }
   await openPromiseView(page,'past');await t('Past (1)').waitFor();assert.equal(await panel.count(),0);if(w===390)assert.equal(writes[1].p_request_id,writes[2].p_request_id);
   await b('View saved results for Submit my report').tap();await t('20 Dec 2026 · Kept').waitFor();await t('Recorded trust change: 0').waitFor();await t('Reviewed later from the exact saved completed task: Semester report. Recorded without retroactive Trust.').waitFor();
   await page.getByText('Recorded trust change: 0',{exact:true}).evaluate(el=>el.scrollIntoView({block:'center'}));await page.screenshot({path:out+'/past-task-saved-'+w+'.png'});
   await page.reload();await openPromiseView(page,'past');await t('Past (1)').waitFor();await b('View saved results for Submit my report').tap();await t('Reviewed later from the exact saved completed task: Semester report. Recorded without retroactive Trust.').waitFor();
   assert.equal(writes.length,w===390?3:1);assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);assert.equal(receipt.result.trust_delta,0);
   console.log(w+'px historical one-off: real review/cancel, owner and stale refusal, exact retry, preserved historical receipt and zero Trust PASS');
  }catch(e){console.error('Past one-off QA failure',w,await ctx.pages()[0]?.locator('body').innerText().catch(()=>''));await ctx.pages()[0]?.screenshot({path:out+'/past-task-failed-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
