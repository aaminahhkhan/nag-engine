const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-promise-review-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000471',other='00000000-0000-4000-8000-000000000472';
const uid=id=>({id,aud:'authenticated',role:'authenticated',email:'promise-review@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'});
const ses=id=>({access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:uid(id)});
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
  try{
   const records=[],requests=[],receipts=new Map(),errors=[];
   let current=owner,level=4,reached=4,lost=false,wrong=false;
   page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(s=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s))},ses(owner));
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'},reply=(data,status=200)=>route.fulfill({status,headers,json:data});
    if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});
    if(u.pathname==='/auth/v1/user')return reply(uid(current));
    if(u.pathname.endsWith('/rest/v1/profiles'))return reply({user_id:current,display_name:current===owner?'Nora':'Other account',gender:'unset',timezone:'UTC',onboarded_at:'2026-12-01T00:00:00Z',prayer_location:{enabled:false},intensity:1,nags_enabled:false});
    if(u.pathname.endsWith('/rest/v1/user_state'))return reply({user_id:current,level:current===owner?level:1,xp_total:0,coins:0,trust:0,streak_current:0,streak_best:0,shutdowns_today:0,title_level_reached:current===owner?reached:1});
    if(u.pathname.endsWith('/rest/v1/promises'))return reply(records.filter(r=>r.user_id===current));
    if(u.pathname.includes('/rpc/')){
     const a=route.request().postDataJSON(),name=u.pathname.split('/').at(-1);
     if(name==='get_lifequest_promise_capacity'){
      assert.equal(a.expected_owner,current);return reply({owner_id:current,max_active:current===owner&&reached>=5?6:5,active_count:records.filter(r=>r.user_id===current&&r.status==='active').length,next_level:current===owner&&reached>=5?10:5});
     }
     if(name==='create_reviewed_promise'){
      assert.equal(a.expected_owner,current);assert.equal(a.expected_zone,'UTC');assert.match(a.expected_today,/^\d{4}-\d{2}-\d{2}$/);
      requests.push(a);
      const seen=receipts.get(a.p_request_id);
      if(seen){assert.deepEqual(a,seen.request);return reply({...seen.result,replayed:true});}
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
   await page.reload();await b('Retry exact promise').waitFor();assert.equal(await form.count(),0,'Frozen review has no editable promise text');lost=true;await b('Retry exact promise').tap();
   await t('Could not confirm this promise. Retry the same review safely, or check your active promises.').waitFor();assert.equal(records.length,1);
   const savedId=requests[0].p_request_id;assert(requests.every(r=>r.p_request_id===savedId));assert.deepEqual(requests[0].p_params,{task_goal:'count',min_tasks:2});
   current=other;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),ses(other));await page.reload();await t('0 / 5 active promises').waitFor();await review.waitFor({state:'hidden'});assert.equal(await form.inputValue(),'');
   current=owner;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),ses(owner));await page.reload();await b('Retry exact promise').waitFor();await b('Retry exact promise').tap();await t('Promise saved.').waitFor();
   assert.equal(records.length,1);assert.equal(requests.at(-1).p_request_id,savedId);await t('1 / 6 active promises').waitFor();await t('At least 2 tasks marked done each day').waitFor();
   await form.fill('Another daily task check');await b('Log Promise').tap();await b('Confirm promise').tap();await t('That check is already active. Keep or end the existing promise before adding another.').waitFor();assert.equal(records.length,1);
   await page.reload();await t('1 / 6 active promises').waitFor();await review.waitFor({state:'hidden'});
   await page.screenshot({path:out+'/promise-saved-'+w+'.png'});
   assert.deepEqual(errors,[]);console.log('Reviewed promises '+w+'px: exact target, cancel, owner error, durable retry after lost save and account change, one receipt, capacity and duplicate refusal PASS');
  }catch(e){await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
