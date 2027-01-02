const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const url=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/';
const A='00000000-0000-4000-8000-000000000071',B='00000000-0000-4000-8000-000000000072';
const key=owner=>'@lifequest/task-creation-review/v1/'+owner;
const session=owner=>({access_token:'fixture-'+owner,refresh_token:'fixture-refresh',expires_at:4102444800,expires_in:999999999,user:{id:owner,email:'fixture@example.invalid',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}}});
const today='2026-12-24',zone='Asia/Karachi';
async function check(browser,width,height){
 const ctx=await browser.newContext({viewport:{width,height},timezoneId:zone,isMobile:true,hasTouch:true});
 const page=await ctx.newPage(),errors=[],calls=[],statusReads=[],receipts=new Map(),tasks=[],occurrences=[];
 let drop=true;
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.clock.install({time:new Date(today+'T10:00:00+05:00')});
  await page.addInitScript(value=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(value));},session(A));
  await ctx.route('https://lifequest-demo.invalid/**',async route=>{
   const req=route.request(),u=new URL(req.url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
   if(req.method()==='OPTIONS')return route.fulfill({status:200,headers});
   const owner=req.headers()['authorization']?.includes(B)?B:A;
   let data=[];
   if(u.pathname==='/auth/v1/user')data=session(owner).user;
   else if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:owner===A?'Aster':'Birch',timezone:zone,gender:'unset',onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:1,quiet_hours_start:null,quiet_hours_end:null,nags_enabled:false};
   else if(u.pathname.endsWith('/rest/v1/user_state'))data={user_id:owner,level:1,xp_total:0,coins:0,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
   else if(u.pathname.endsWith('/rest/v1/tasks'))data=tasks.filter(t=>t.user_id===owner);
   else if(u.pathname.endsWith('/rest/v1/task_occurrences'))data=occurrences.filter(o=>o.user_id===owner&&u.searchParams.get('occurrence_date')==='eq.'+today);
   else if(u.pathname.includes('/rpc/')){
    const action=u.pathname.split('/').at(-1),args=req.postDataJSON();data={};
    if(action==='reviewed_task_creation_status'){statusReads.push(args);data=receipts.get(args.p_request_id)?.data??{owner_id:owner,request_id:args.p_request_id,outcome:'none'};}else if(action==='save_reviewed_task_creation'){
     assert.equal(args.expected_owner,owner);calls.push(args);
     const prior=receipts.get(args.p_request_id);
     if(prior){assert.deepEqual(args,prior.args);data=prior.data;}
     else if(args.expected_today!==today||args.expected_zone!==zone)data={owner_id:owner,request_id:args.p_request_id,outcome:'calendar_changed'};
     else if(args.p_review.clock==='09:00')data={owner_id:owner,request_id:args.p_request_id,outcome:'clock_unavailable'};
     else {
      const tid='00000000-0000-4000-8000-'+String(100+tasks.length).padStart(12,'0'),oid='00000000-0000-4000-8000-'+String(200+tasks.length).padStart(12,'0'),t=args.p_review;
      assert.equal(t.kind,'one_off');
      tasks.push({id:tid,user_id:owner,title:t.title,kind:t.kind,effort:t.effort,important:t.important,duration_min:t.duration,schedule_time:t.clock,recurrence:null});
      occurrences.push({id:oid,user_id:owner,task_id:tid,occurrence_date:today,status:'pending',xp_awarded:0,coins_awarded:0,scheduled_at:t.clock?new Date(today+'T'+t.clock+':00+05:00').toISOString():null,planned_clock:t.clock,clock_override:false});
      data={owner_id:owner,request_id:args.p_request_id,outcome:'saved',task_id:tid,occurrence_id:oid,review:{zone:args.expected_zone,today:args.expected_today,task:args.p_review}};
      receipts.set(args.p_request_id,{args,data});
      if(drop){drop=false;return route.abort();}
     }
    }else if(['create_task','create_reviewed_task','create_chat_task_batch','complete_occurrence','x_rewards_action'].includes(action))throw Error('Unexpected task/reward write '+action);
    else if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
   }
   await route.fulfill({status:200,headers,json:data});
  });
  const button=name=>page.getByRole('button',{name,exact:true}),dialog=()=>page.getByRole('dialog');
  const add=async()=>{await button('Add task').first().tap();await dialog().waitFor();};
  const fill=async(title,clock)=>{await dialog().getByRole('textbox',{name:'Task title'}).fill(title);await dialog().getByRole('textbox',{name:'Schedule time'}).fill(clock);};
  const save=async()=>dialog().getByRole('button',{name:'Add task',exact:true}).tap();
  await page.goto(url+'#/agenda');await add();
  const titleField=dialog().getByRole('textbox',{name:'Task title'}),dateField=dialog().getByRole('textbox',{name:'Task date'});
  const quick=dialog().getByRole('button',{name:'+2 min',exact:true}),urgent=dialog().getByRole('checkbox',{name:'Mark as important (urgent)',exact:true});
  const template=dialog().getByRole('button',{name:'Meal or hydration templates',exact:true});
  const footer=dialog().getByRole('button',{name:'Add task',exact:true});
  // Inspect actual default form before any interaction. The prompt is first;
  // the date and time controls remain readable, and quick/urgent are real
  // 44px touch targets above the stationary save action.
  const titleBox=await titleField.boundingBox(),dateBox=await dateField.boundingBox(),footerBox=await footer.boundingBox();
  assert(titleBox&&dateBox&&footerBox&&titleBox.y<dateBox.y&&dateBox.y+dateBox.height<footerBox.y);
  assert(dateBox.width>=90,'Date input can show its full value at '+width+'px');
  for(const control of [quick,urgent]){
    const box=await control.boundingBox();assert(box&&box.height>=44&&box.width>=44&&box.y+box.height<=footerBox.y,'Reachable form target '+width+': '+JSON.stringify(box));
  }
  if(process.env.LIFEQUEST_QA_SHOTS){fs.mkdirSync(process.env.LIFEQUEST_QA_SHOTS,{recursive:true});await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/new-task-'+width+'.png'});}
  await dialog().getByRole('button',{name:'Tomorrow',exact:true}).tap();assert.equal(await dateField.inputValue(),'2026-12-25');assert.equal(await quick.isDisabled(),true);
  await dialog().getByRole('button',{name:'Today',exact:true}).tap();assert.equal(await dateField.inputValue(),today);assert.equal(await quick.isDisabled(),false);
  await quick.tap();assert.match(await dialog().getByRole('textbox',{name:'Schedule time'}).inputValue(),/^10:0[23]$/);
  await urgent.tap();assert.equal(await urgent.getAttribute('aria-checked'),'true');await urgent.tap();assert.equal(await urgent.getAttribute('aria-checked'),'false');
  const beforeTemplates=await footer.boundingBox();await template.tap();await dialog().getByRole('button',{name:'Hydration reminder'}).waitFor();
  const expandedFooter=await footer.boundingBox();assert(expandedFooter&&expandedFooter.y+expandedFooter.height<=height,'Save stays reachable with templates expanded');await template.tap();
  assert.equal(calls.length,0);assert.deepEqual(await footer.boundingBox(),beforeTemplates,'Closing templates restores the same dock');
  await fill('Read notes before lunch','11:30');
  await dialog().getByRole('textbox',{name:'Work time in minutes'}).fill('25');
  await save();await dialog().getByText('The save was not confirmed. Retry this exact task; it will not be added twice.',{exact:true}).waitFor();
  assert.equal(calls.length,1);assert.equal(tasks.length,1);
  const original=calls[0];assert.deepEqual(original.p_review,{title:'Read notes before lunch',kind:'one_off',effort:2,important:false,duration:25,clock:'11:30',days:null,conflict_policy:'check'});
  const persisted=await page.evaluate(k=>localStorage.getItem(k),key(A));assert(persisted);
  if(process.env.LIFEQUEST_QA_SHOTS){fs.mkdirSync(process.env.LIFEQUEST_QA_SHOTS,{recursive:true});await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/task-recovery-'+width+'.png'});}
  await page.reload();await add();await dialog().getByText('Read notes before lunch',{exact:true}).waitFor();
  // Change the exact recovery bytes in another document. The stale open
  // editor cannot issue even a retry until it reloads the current record.
  await page.evaluate(({key,raw})=>localStorage.setItem(key,raw+' '),{key:key(A),raw:persisted});
  await dialog().getByRole('button',{name:'Retry same task'}).tap();
  await dialog().getByText('The saved task review changed. Reload before saving.',{exact:true}).waitFor();assert.equal(calls.length,1);
  await page.evaluate(({key,raw})=>localStorage.setItem(key,raw),{key:key(A),raw:persisted});
  await dialog().getByRole('button',{name:'Reload task recovery'}).tap();
  await dialog().getByRole('button',{name:'Retry same task'}).tap();await dialog().waitFor({state:'hidden'});
  assert.deepEqual(statusReads,[{expected_owner:A,p_request_id:original.p_request_id}]);assert.equal(calls.length,1);assert.equal(tasks.length,1);assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),null);
  await page.getByRole('checkbox',{name:/Read notes before lunch/}).waitFor();
  await add();await fill('Expired clock','09:00');await save();
  await dialog().getByText('That reminder clock has passed or is unavailable in your time zone. Choose another time.',{exact:true}).waitFor();
  assert.equal(tasks.length,1);assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),null);
  await dialog().getByRole('textbox',{name:'Schedule time'}).fill('13:10');await save();await dialog().waitFor({state:'hidden'});
  assert.equal(tasks.length,2);assert.notEqual(calls[1].p_request_id,calls[2].p_request_id);
  await page.getByRole('checkbox',{name:/Expired clock/}).waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  // Cold start as a different owner; their add form cannot expose A's saved review.
  await page.evaluate(({raw,k,s})=>{localStorage.setItem(k,raw);localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s));},{raw:persisted,k:key(A),s:session(B)});
  await page.reload();await add();
  await dialog().getByRole('textbox',{name:'Task title'}).waitFor();assert.equal(await dialog().getByRole('textbox',{name:'Task title'}).inputValue(),'');
  assert.equal(await dialog().getByText('Read notes before lunch',{exact:true}).count(),0);assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),persisted);
  await dialog().getByRole('button',{name:'Close'}).tap();assert.equal(calls.length,3);
  await page.evaluate(k=>localStorage.setItem(k,'damaged{'),key(B));await add();
  await dialog().getByText('The saved task recovery could not be read. Nothing was sent.',{exact:true}).waitFor();
  await dialog().getByRole('button',{name:'Close damaged recovery'}).tap();
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(B)),'damaged{');
  await page.evaluate(k=>localStorage.setItem(k,'newer damaged{'),key(B));
  await dialog().getByRole('button',{name:'Confirm close damaged recovery'}).tap();
  await dialog().getByText('Recovery changed. Reload before removing it.',{exact:true}).waitFor();
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(B)),'newer damaged{');
  await dialog().getByRole('button',{name:'Reload task recovery'}).tap();
  await dialog().getByRole('button',{name:'Close damaged recovery'}).tap();
  await dialog().getByRole('button',{name:'Confirm close damaged recovery'}).tap();
  await dialog().getByRole('textbox',{name:'Task title'}).waitFor();
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(B)),null);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),persisted);
  assert.equal(calls.length,3);
  assert.deepEqual(errors,[]);console.log('Reviewed ordinary timed task, cold retry, stale peer, elapsed clock, isolated owner PASS',width,height);
 }catch(e){if(process.env.LIFEQUEST_QA_SHOTS)await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/task-creation-fail-'+width+'.png'}).catch(()=>{});throw e;}
 finally{await ctx.close();}
}
(async()=>{const browser=await chromium.launch({headless:true});try{for(const [w,h] of [[320,640],[390,844],[430,932]])await check(browser,w,h);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
