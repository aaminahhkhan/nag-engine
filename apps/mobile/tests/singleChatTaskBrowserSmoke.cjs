const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-single-chat-shots';fs.mkdirSync(out,{recursive:true});
const A='00000000-0000-4000-8000-000000000971',B='00000000-0000-4000-8000-000000000972',today='2026-12-24',zone='Asia/Karachi';
const user=id=>({id,aud:'authenticated',role:'authenticated',email:'single-draft@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00Z'});
const session=id=>({access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:user(id)});
const key=id=>'@lifequest/chat-task-review/v1/'+id;
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'});
  try{
   const page=await ctx.newPage(),errors=[],attempts=[],canonical=[];let actor=A,receipt=null;
   page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(today+'T10:00:00+05:00')});await page.addInitScript(s=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s));},session(A));
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    const reply=(data,status=200)=>route.fulfill({json:data,status,headers});if(method==='OPTIONS')return route.fulfill({status:200,headers});let data=[];
    if(u.pathname==='/auth/v1/user')data=user(actor);
    if(u.pathname.endsWith('/rest/v1/profiles'))data={display_name:actor===A?'Nora':'Mira',user_id:actor,gender:'unset',timezone:zone,onboarded_at:today+'T00:00Z',prayer_location:null,intensity:1,nags_enabled:false};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.endsWith('/rest/v1/tasks')&&actor===A&&u.searchParams.get('kind')!=='eq.routine')data=canonical.map(r=>({id:r.id,title:r.title,kind:'one_off',effort:r.effort,important:r.important,schedule_time:null,duration_min:r.durationMinutes}));
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&actor===A&&u.searchParams.get('occurrence_date')==='eq.'+today)data=canonical.map(r=>({id:'occ-'+r.id,task_id:r.id,occurrence_date:r.day,status:'pending',xp_awarded:0,coins_awarded:0,scheduled_at:null}));
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),req=route.request().postDataJSON();data={};
     if(action==='create_chat_task_batch'){
      assert.equal(actor,A);assert.equal(req.p_expected_owner,A);assert.equal(req.p_expected_zone,zone);assert.equal(req.p_expected_day,today);assert.deepEqual(req.p_rows,[{title:'Read chapter revised',day:today,effort:2,important:false,durationMinutes:35}]);attempts.push(req);
      if(!receipt){canonical.push({...req.p_rows[0],id:'task-1'});receipt={task_ids:['task-1']};return reply({message:'loss after commit'},503);}
      assert.deepEqual(req,attempts[0]);data=receipt;
     }else if(action==='create_reviewed_task')throw Error('single draft must use canonical idempotent batch');
     else if(action==='log_owned_event')data={client_event_id:req.p_client_event_id,logged:true};
    }
    return reply(data);
   });
   const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),review=page.getByTestId('chat-task-batch');
   await page.goto(site+'#/chat');await f('Message X').fill('Add: Read chapter');await b('Send message').tap();await f('Draft task title').waitFor();
   await f('Draft task title').fill('Read chapter revised');await f('Draft task minutes').fill('0');await b('Add to Agenda').tap();await t('Check the title and whole minutes (1–1440).').waitFor();assert.equal(attempts.length,0);
   await f('Draft task minutes').fill('35');assert.equal(attempts.length,0);
   await f('Draft task title').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/single-draft-'+w+'.png'});
   await page.evaluate(k=>localStorage.setItem(k,'{damaged retry'),key(A));await b('Add to Agenda').tap();await b('Reload saved task review').tap();
   await t('The saved task review could not be read. It was left untouched.').waitFor();assert.equal(attempts.length,0);
   await b('Close damaged retry copy').tap();await b('Keep damaged copy').tap();assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),'{damaged retry');
   if(w===430){
    actor=B;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),session(B));await page.reload();await f('Message X').waitFor();
    assert.equal(await b('Close damaged retry copy').count(),0);assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),'{damaged retry');
    actor=A;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),session(A));await page.reload();await b('Close damaged retry copy').waitFor();
    await f('Message X').fill('Add: Read chapter');await b('Send message').tap();await f('Draft task title').waitFor();await f('Draft task title').fill('Read chapter revised');await f('Draft task minutes').fill('35');assert.equal(await b('Add to Agenda').isEnabled(),false);
   }
   if(w===320){
    await b('Close damaged retry copy').tap();await page.evaluate(k=>localStorage.setItem(k,'{new damaged retry'),key(A));await b('Confirm close damaged copy').tap();await t('The saved task review changed in another window. Reload it before retrying. Nothing new was sent.').waitFor();
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),'{new damaged retry');assert.equal(attempts.length,0);
    await b('Reload saved task review').tap();
   }
   await b('Close damaged retry copy').tap();
   await b('Confirm close damaged copy').evaluate(el=>el.scrollIntoView({block:'center'}));await page.screenshot({path:out+'/damaged-draft-review-'+w+'.png'});
   await b('Confirm close damaged copy').tap();await t('Closed only the unreadable retry copy. Existing Agenda tasks were not changed.').waitFor();
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),null);assert.equal(await f('Draft task title').inputValue(),'Read chapter revised');assert.equal(attempts.length,0);
   if(w===320){
    const peer={id:'00000000-0000-4000-8000-000000000977',rows:[{title:'Peer task draft',day:today,effort:1,important:false,durationMinutes:null}]};
    await page.evaluate(({k,p})=>localStorage.setItem(k,JSON.stringify(p)),{k:key(A),p:peer});
    await b('Add to Agenda').tap();await t('The saved task review changed in another window. Reload it before retrying. Nothing new was sent.').waitFor();
    assert.equal(attempts.length,0);assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key(A)),peer);
    await b('Reload saved task review').tap();await review.getByRole('textbox',{name:'Task 1 title'}).waitFor();assert.equal(await review.getByRole('textbox',{name:'Task 1 title'}).inputValue(),'Peer task draft');
    assert.equal(await f('Draft task title').inputValue(),'Read chapter revised');assert.equal(await b('Add to Agenda').isEnabled(),false);
    await b('Close unconfirmed review').tap();await review.getByText(/The result might already be saved/).waitFor();await b('Close unconfirmed review').tap();await review.waitFor({state:'detached'});assert.equal(attempts.length,0);
   }
   await b('Add to Agenda').tap();await review.getByText(/Could not confirm the save/).waitFor();assert.equal(attempts.length,1);assert.equal(canonical.length,1);
   const saved=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key(A));assert.equal(saved.id,attempts[0].p_request_id);
   if(w===430){actor=B;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),session(B));await page.reload();await f('Message X').waitFor();assert.equal(await review.count(),0);actor=A;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),session(A));}
   await page.reload();await b('Retry same review').waitFor();assert.equal(await review.getByRole('textbox',{name:'Task 1 minutes'}).inputValue(),'35');assert.equal(await review.getByRole('textbox',{name:'Task 1 minutes'}).isEditable(),false);
   await b('Retry same review').tap();await review.waitFor({state:'detached'});await t('Saved 1 task to your Agenda. No reminders set.').waitFor();
   assert.equal(attempts.length,2);assert.equal(canonical.length,1);assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),null);
   await b('Agenda').tap();await page.getByRole('checkbox',{name:/Read chapter revised/}).waitFor();assert.equal(await page.getByRole('checkbox',{name:/Read chapter revised/}).count(),1);assert.deepEqual(errors,[]);

   // Park a new single and selected multi-task review locally without another RPC.
   const offlineKey='@lifequest/offline-agenda-draft/v1/'+A;
   await page.goto(site+'#/chat');await f('Message X').fill('Add: Practice Java');await b('Send message').tap();await f('Draft task title').waitFor();
   await f('Draft task minutes').fill('25');await b('Keep draft on device').tap();
   await t('Kept your tasks on this device. Nothing was added to Agenda. Open saved task drafts when you’re ready.').waitFor();
   assert.equal(await f('Draft task title').count(),0);
   await f('Message X').fill('Add tasks: Read notes; Review loops');await b('Send message').tap();await review.getByRole('textbox',{name:'Task 1 title'}).waitFor();
   await review.getByRole('checkbox',{name:'Include task 2'}).tap();await b('Keep selected drafts on device').tap();await review.waitFor({state:'detached'});
   const parked=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),offlineKey);
   assert.deepEqual(parked.batch.rows.map(r=>[r.title,r.durationMinutes]),[['Practice Java',25],['Read notes',null]]);
   assert.equal(attempts.length,2);
   if(w===430){
    actor=B;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),session(B));await page.reload();await page.getByRole('button',{name:'Quick actions',exact:true}).tap();await page.getByRole('tab',{name:'Tasks',exact:true}).tap();await b('Open saved task drafts').tap();await page.getByTestId('offline-agenda').waitFor();await b('New task draft').waitFor();assert.equal(await review.count(),0);
    assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),offlineKey),parked);
    actor=A;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),session(A));await page.goto(site+'#/chat');
   }
   await page.reload();await page.getByRole('button',{name:'Quick actions',exact:true}).tap();await page.getByRole('tab',{name:'Tasks',exact:true}).tap();await b('Open saved task drafts').tap();await page.getByTestId('offline-agenda').waitFor();
   assert.equal(await review.getByRole('textbox',{name:'Task 1 title'}).inputValue(),'Practice Java');
   assert.equal(await review.getByRole('textbox',{name:'Task 2 title'}).inputValue(),'Read notes');
   await page.screenshot({path:out+'/parked-chat-'+w+'.png'});
   await b('Chat with X').tap();await f('Message X').fill('Add: Third idea');await b('Send message').tap();await f('Draft task title').waitFor();
   const uncertain={...parked,stage:'uncertain'};
   await page.evaluate(({k,v})=>localStorage.setItem(k,JSON.stringify(v)),{k:offlineKey,v:uncertain});
   await b('Keep draft on device').tap();await t('Could not keep these tasks. Check saved drafts, their dates and the eight-task limit. Your current draft is unchanged.').waitFor();
   assert.equal(await f('Draft task title').inputValue(),'Third idea');
   assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),offlineKey),uncertain);
   assert.equal(attempts.length,2);assert.deepEqual(errors,[]);
   console.log(w+'px single chat draft: editable duration, invalid/stale refusal, exact durable receipt retry and one saved task PASS');
  }catch(e){console.error('Single chat QA failure',w,await ctx.pages()[0]?.locator('body').innerText().catch(()=>''));await ctx.pages()[0]?.screenshot({path:out+'/single-failed-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
