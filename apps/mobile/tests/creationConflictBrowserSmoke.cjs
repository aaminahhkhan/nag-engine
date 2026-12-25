const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8779/';
const A='00000000-0000-4000-8000-000000000071',today='2026-12-24',zone='Asia/Karachi',far='2027-03-10';
const key='@lifequest/task-creation-review/v1/'+A,privateKey='@lifequest/protected-time/v1/'+A;
const session={access_token:'fixture-only',refresh_token:'fixture-refresh',expires_at:4102444800,expires_in:999999999,user:{id:A,email:'fixture@example.invalid',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'}};
const privateRows={version:1,entries:[{id:'private-rest',kind:'class',title:'Private class secret',day:'2026-12-25',time:'14:10',minutes:80,days:[1,2,3,4,5,6,7]}]};
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
async function check(browser,width,height){
 const ctx=await browser.newContext({viewport:{width,height},timezoneId:width===430?'UTC':zone,isMobile:true,hasTouch:true});
 const page=await ctx.newPage(),errors=[],calls=[],statusReads=[],writes=[],receipts=new Map(),tasks=[],occurrences=[];
 let drop='commit';
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.clock.install({time:new Date(today+'T10:00:00+05:00')});
  await page.addInitScript(({session,privateRows,privateKey})=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session));if(!localStorage.getItem(privateKey))localStorage.setItem(privateKey,JSON.stringify(privateRows));},{session,privateRows,privateKey});
  await ctx.route('https://lifequest-demo.invalid/**',async route=>{
   const req=route.request(),u=new URL(req.url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
   if(req.method()==='OPTIONS')return route.fulfill({status:200,headers});
   let data=[];
   if(u.pathname==='/auth/v1/user')data=session.user;
   else if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:A,display_name:'Aster',timezone:zone,gender:'unset',onboarded_at:today+'T00:00:00Z',prayer_location:null,intensity:1,quiet_hours_start:null,quiet_hours_end:null,nags_enabled:false};
   else if(u.pathname.endsWith('/rest/v1/user_state'))data={user_id:A,level:1,xp_total:0,coins:0,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
   else if(u.pathname.endsWith('/rest/v1/tasks'))data=tasks.filter(t=>!u.searchParams.has('kind')||u.searchParams.get('kind')==='eq.'+t.kind);
   else if(u.pathname.endsWith('/rest/v1/task_occurrences'))data=occurrences.filter(o=>u.searchParams.get('occurrence_date')==='eq.'+o.occurrence_date);
   else if(u.pathname.includes('/rpc/')){
    const action=u.pathname.split('/').at(-1),args=req.postDataJSON();data={};
    if(action==='reviewed_task_creation_status'){assert.equal(args.expected_owner,A);statusReads.push(args);data=receipts.get(args.p_request_id)?.data??{owner_id:A,request_id:args.p_request_id,outcome:'none'};}
    else if(action==='save_reviewed_task_creation'||action==='cancel_reviewed_task_creation'){
     assert.equal(args.expected_owner,A);assert.equal(args.expected_zone,zone);assert.equal(args.expected_today,today);
     assert(!JSON.stringify(args).includes('Private class secret'));assert(!('private_overlap_ack' in args.p_review));
     calls.push({action,args});
     const prior=receipts.get(args.p_request_id),review={zone:args.expected_zone,today:args.expected_today,task:args.p_review},base={owner_id:A,request_id:args.p_request_id,review};
     if(prior){assert.deepEqual(args,prior.args);data=prior.data;}
     else if(action==='cancel_reviewed_task_creation'){data={...base,outcome:'cancelled'};receipts.set(args.p_request_id,{args,data});}
     else if((args.p_review.clock==='14:30'||args.p_review.title==='Later year routine'&&args.p_review.clock==='16:30')&&args.p_review.conflict_policy==='check'){data={...base,outcome:'conflict'};receipts.set(args.p_request_id,{args,data});}
     else{
      if(drop==='before'){drop=null;return route.abort();}
      const t=args.p_review,tid=uuid(100+tasks.length),oid=uuid(200+tasks.length),day=t.target_day??today;
      tasks.push({id:tid,title:t.title,kind:t.kind,effort:t.effort,important:t.important,duration_min:t.duration,schedule_time:t.clock,recurrence:t.kind==='routine'?{days:t.days}:null,routine_start_date:t.kind==='routine'?day:null});
      if(t.kind==='one_off')occurrences.push({id:oid,task_id:tid,occurrence_date:day,status:'pending',xp_awarded:0,coins_awarded:0,scheduled_at:t.clock?new Date(day+'T'+t.clock+':00+05:00').toISOString():null,planned_clock:t.clock,clock_override:false});
      data={...base,outcome:'saved',task_id:tid,occurrence_id:t.kind==='routine'?null:oid};receipts.set(args.p_request_id,{args,data});writes.push(t);
      if(drop==='commit'){drop=null;return route.abort();}
     }
    }else if(['create_task','create_reviewed_task','create_chat_task_batch','complete_occurrence','x_rewards_action'].includes(action))throw Error('Unexpected write '+action);
    else if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
   }
   await route.fulfill({status:200,headers,json:data});
  });
  const dialog=()=>page.getByRole('dialog'),b=name=>page.getByRole('button',{name,exact:true}),db=name=>dialog().getByRole('button',{name,exact:true}),f=name=>dialog().getByRole('textbox',{name,exact:true});
  const add=async(title,date,clock)=>{await b('Add task').first().tap();await f('Task title').fill(title);await f('Task date').fill(date);await f('Schedule time').fill(clock);await f('Work time in minutes').fill('30');};
  const save=()=>db('Add task').tap();
  const verifyConflictHierarchy=async()=>{
   const choose=db('Choose another time'),override=db('Keep overlapping time'),card=page.getByTestId('conflict-review-card');
   await choose.waitFor();await card.waitFor();
   const paint=loc=>loc.evaluate(e=>({bg:getComputedStyle(e).backgroundColor,fg:getComputedStyle(e.firstElementChild||e).color}));
   const contrast=({bg,fg})=>{const lum=s=>s.match(/\d+/g).slice(0,3).map(n=>{const c=+n/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);const a=lum(bg),b=lum(fg);return(Math.max(a,b)+.05)/(Math.min(a,b)+.05);};
   const c=await paint(choose),o=await paint(override);assert.equal(c.bg,'rgb(129, 63, 72)');assert.equal(o.bg,'rgb(247, 228, 186)');assert(contrast(c)>=4.5&&contrast(o)>=4.5);
   const [cb,ob]=await Promise.all([choose.boundingBox(),override.boundingBox()]);assert(cb&&ob&&cb.height>=44&&ob.height>=44&&cb.y+cb.height<=ob.y,'Choosing another time is the first, distinct primary action');
   assert.equal(await card.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(247, 228, 186)');
  };
  await page.goto(site+'#/agenda');
  await add('Far overlap',far,'14:30');await save();
  await dialog().getByText(/overlaps a saved study or private commitment/).waitFor();await verifyConflictHierarchy();assert.equal(calls.length,0);
  if(process.env.LIFEQUEST_QA_SHOTS){fs.mkdirSync(process.env.LIFEQUEST_QA_SHOTS,{recursive:true});await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/creation-private-overlap-'+width+'.png'});}
  await db('Keep overlapping time').tap();await dialog().getByText(/overlaps a saved scheduled task or routine/).waitFor();await verifyConflictHierarchy();assert.equal(calls.length,1);assert.equal(writes.length,0);
  assert.equal(calls[0].args.p_review.conflict_policy,'check');
  if(process.env.LIFEQUEST_QA_SHOTS)await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/creation-server-overlap-'+width+'.png'});
  await db('Keep overlapping time').tap();await dialog().getByText(/save was not confirmed/).waitFor();
  assert.equal(calls.length,2);assert.equal(writes.length,1);assert.equal(calls[1].args.p_review.conflict_policy,'allow');
  const savedRequest=calls[1].args;const raw=await page.evaluate(k=>localStorage.getItem(k),key);assert.equal(JSON.parse(raw).private_overlap_ack,true);
  // After cold reload the already-committed receipt is checked before newly
  // changed private commitments. No second save, and no private data sent.
  await db('Close').tap();await page.evaluate(({key,rows})=>localStorage.setItem(key,JSON.stringify(rows)),{key:privateKey,rows:{version:1,entries:[...privateRows.entries,{id:'late-change',kind:'rest',title:'New private rest',day:far,time:'14:00',minutes:120}]}});
  await page.reload();await b('Add task').first().tap();await dialog().getByText('Far overlap',{exact:true}).waitFor();await db('Retry same task').tap();await dialog().waitFor({state:'hidden'});
  assert.equal(statusReads.at(-1).p_request_id,savedRequest.p_request_id);assert.equal(calls.length,2);assert.equal(writes.length,1);
  // Choose another time rather than permit a conflict, preserving editable draft.
  await add('Choose different time',far,'14:30');await save();await dialog().getByText(/saved study or private commitment/).waitFor();await db('Choose another time').tap();
  await f('Task title').waitFor();assert.equal(await f('Task title').inputValue(),'Choose different time');await f('Schedule time').fill('17:30');await save();await dialog().waitFor({state:'hidden'});assert.equal(writes.length,2);
  // A future routine from X uses the same reviewed local and remote conflict policy.
  await page.goto(site+'#/chat');await page.reload();
  const msg=page.getByRole('textbox',{name:'Message X',exact:true});await msg.waitFor();
  await page.getByRole('button',{name:'Quick actions',exact:true}).tap();await page.getByRole('tab',{name:'Tasks',exact:true}).tap();await page.waitForFunction(()=>[...document.querySelectorAll('[role=button]')].some(el=>el.textContent.trim()==='Draft timed task'&&el.getAttribute('aria-disabled')!=='true'));await page.getByRole('button',{name:'Close quick actions',exact:true}).tap();
  await msg.fill('Add routine: Revision every day starting on 2027-03-10 at 14:30 for 30 minutes');await b('Send message').tap();
  await f('Task title').waitFor();assert.equal(await f('Task date').inputValue(),far);await save();
  await dialog().getByText(/first 365 days from the routine start/).waitFor();await db('Keep overlapping time').tap();await dialog().getByText(/saved scheduled task or routine/).waitFor();
  await db('Keep overlapping time').tap();await dialog().waitFor({state:'hidden'});assert.equal(writes.length,3);assert.equal(writes[2].kind,'routine');assert.equal(writes[2].target_day,far);
  // A one-off private window a month after starting should be discovered
  // without sending its contents. The explicit remote overlap is separate.
  // Twenty separate saved daily windows intentionally share a local clock.
  // They must still be checked for the full projection before the later
  // class, without leaking any of their titles or bypassing the review.
  await page.evaluate(key=>localStorage.setItem(key,JSON.stringify({version:1,entries:[...Array.from({length:20},(_,i)=>({id:'early-rest-'+i,kind:'rest',title:'Private class secret',day:'2027-03-01',time:'06:00',minutes:20,days:[1,2,3,4,5,6,7]})),{id:'later-class',kind:'class',title:'Private class secret',day:'2027-04-10',time:'16:35',minutes:45}]})),privateKey);
  await page.reload();await msg.waitFor();
  await page.getByRole('button',{name:'Quick actions',exact:true}).tap();await page.getByRole('tab',{name:'Tasks',exact:true}).tap();await page.waitForFunction(()=>[...document.querySelectorAll('[role=button]')].some(el=>el.textContent.trim()==='Draft timed task'&&el.getAttribute('aria-disabled')!=='true'));await page.getByRole('button',{name:'Close quick actions',exact:true}).tap();
  const beforeLater=calls.length;
  await msg.fill('Add routine: Later year routine every day starting on 2027-03-10 at 4:30 pm for 30 minutes');await b('Send message').tap();
  await f('Task title').waitFor();await save();await dialog().getByText(/overlaps a saved study or private commitment near 2027-04-10/).waitFor();await dialog().getByText(/first 365 days from the routine start/).waitFor();assert.equal(calls.length,beforeLater);
  if(process.env.LIFEQUEST_QA_SHOTS)await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/creation-later-year-'+width+'.png'});
  await db('Keep overlapping time').tap();await dialog().getByText(/saved scheduled task or routine/).waitFor();
  await db('Choose another time').tap();await f('Schedule time').fill('17:45');await save();await dialog().waitFor({state:'hidden'});assert.equal(writes.length,4);
  // Lost response before commit and explicit cancellation reserves the old request.
  await page.goto(site+'#/agenda');await page.reload();drop='before';
  await add('Unsaved review',far,'18:00');await save();await dialog().getByText(/save was not confirmed/).waitFor();
  const uncertain=calls.at(-1).args;assert.equal(writes.length,4);
  await db('Close unsaved task review').tap();await db('Confirm close task review').tap();
  await dialog().getByText(/unsaved task review was closed/).waitFor();assert.equal(receipts.get(uncertain.p_request_id).data.outcome,'cancelled');assert.equal(writes.length,4);assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),null);
  await db('Close').tap();assert.deepEqual(errors,[]);
  console.log('Manual and X scheduled creation: private/remote explicit overlap, safe status recovery and cancellation, no silent write PASS',width,height);
 }catch(e){if(process.env.LIFEQUEST_QA_SHOTS)await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/creation-conflict-fail-'+width+'.png'}).catch(()=>{});throw e;}
 finally{await ctx.close();}
}
(async()=>{const browser=await chromium.launch({headless:true});try{for(const [w,h] of [[320,640],[390,844],[430,932]])await check(browser,w,h);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
