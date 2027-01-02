const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const url=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/';
const A='00000000-0000-4000-8000-000000000071',B='00000000-0000-4000-8000-000000000072';
const today='2026-12-24',tomorrow='2026-12-25',zone='Asia/Karachi';
const key=owner=>'@lifequest/task-creation-review/v1/'+owner;
const session=owner=>({access_token:'fixture-'+owner,refresh_token:'fixture-refresh',expires_at:4102444800,expires_in:999999999,user:{id:owner,email:'fixture@example.invalid',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'}});
const dayOffset=(day,n)=>new Date(Date.parse(day+'T00:00Z')+n*86400000).toISOString().slice(0,10);
const dow=day=>((new Date(day+'T00:00Z').getUTCDay()+6)%7)+1;
async function check(browser,width,height){
 const ctx=await browser.newContext({viewport:{width,height},timezoneId:width===430?'America/Los_Angeles':zone,isMobile:true,hasTouch:true});
 const page=await ctx.newPage(),errors=[],calls=[],statusReads=[],receipts=new Map(),tasks=[],occurrences=[];
 let drop=true,profileDay=today;
 page.on('pageerror',e=>errors.push(e.message));
 const generated=()=>tasks.filter(t=>t.kind==='routine').flatMap(t=>Array.from({length:7},(_,i)=>dayOffset(profileDay,i)).filter(day=>day>=t.routine_start_date&&t.recurrence.days.includes(dow(day))).map(day=>({
  id:t.id+'-'+day,user_id:t.user_id,task_id:t.id,occurrence_date:day,status:'pending',xp_awarded:0,coins_awarded:0,planned_clock:t.schedule_time,scheduled_at:t.schedule_time?new Date(day+'T'+t.schedule_time+':00+05:00').toISOString():null,clock_override:false
 })));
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
   else if(u.pathname.endsWith('/rest/v1/tasks'))data=tasks.filter(t=>t.user_id===owner&&(!u.searchParams.has('kind')||u.searchParams.get('kind')==='eq.'+t.kind));
   else if(u.pathname.endsWith('/rest/v1/task_occurrences')){
    const queries=u.searchParams.getAll('occurrence_date');data=[...occurrences,...generated()].filter(o=>o.user_id===owner&&queries.every(q=>q.startsWith('eq.')?o.occurrence_date===q.slice(3):q.startsWith('gt.')?o.occurrence_date>q.slice(3):q.startsWith('lte.')?o.occurrence_date<=q.slice(4):true));
   }else if(u.pathname.includes('/rpc/')){
    const action=u.pathname.split('/').at(-1),args=req.postDataJSON();data={};
    if(action==='reviewed_task_creation_status'){statusReads.push(args);data=receipts.get(args.p_request_id)?.data??{owner_id:owner,request_id:args.p_request_id,outcome:'none'};}else if(action==='save_reviewed_task_creation'){
     assert.equal(args.expected_owner,owner);calls.push(args);
     const prior=receipts.get(args.p_request_id);
     if(prior){assert.deepEqual(args,prior.args);data=prior.data;}
     else if(args.expected_today!==profileDay||args.expected_zone!==zone)data={owner_id:owner,request_id:args.p_request_id,outcome:'calendar_changed'};
     else {
      const tid='00000000-0000-4000-8000-'+String(100+tasks.length).padStart(12,'0'),oid='00000000-0000-4000-8000-'+String(200+tasks.length).padStart(12,'0'),t=args.p_review,day=t.target_day??profileDay;
      tasks.push({id:tid,user_id:owner,title:t.title,kind:t.kind,effort:t.effort,important:t.important,duration_min:t.duration,schedule_time:t.clock,recurrence:t.kind==='routine'?{days:t.days}:null,routine_start_date:t.kind==='routine'?day:null});
      if(t.kind==='one_off')occurrences.push({id:oid,user_id:owner,task_id:tid,occurrence_date:day,status:'pending',xp_awarded:0,coins_awarded:0,scheduled_at:t.clock?new Date(day+'T'+t.clock+':00+05:00').toISOString():null,planned_clock:t.clock,clock_override:false});
      data={owner_id:owner,request_id:args.p_request_id,outcome:'saved',task_id:tid,occurrence_id:t.kind==='one_off'?oid:null,review:{zone:args.expected_zone,today:args.expected_today,task:args.p_review}};
      receipts.set(args.p_request_id,{args,data});
      if(drop){drop=false;return route.abort();}
     }
    }else if(['create_task','create_reviewed_task','create_chat_task_batch','complete_occurrence','x_rewards_action'].includes(action))throw Error('Unexpected task/reward write '+action);
    else if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
   }
   await route.fulfill({status:200,headers,json:data});
  });
  const b=name=>page.getByRole('button',{name,exact:true}),dialog=()=>page.getByRole('dialog');
  const msg=page.getByRole('textbox',{name:'Message X',exact:true});
  const send=async(text)=>{await msg.fill(text);await b('Send message').tap();};
  // A saved acknowledgement must be inside the actual scroll viewport.
  // Playwright's visible state alone also accepts text clipped below it.
  const visibleReceipt=async pattern=>{
   const receipt=page.getByText(pattern);await receipt.waitFor();
   await page.waitForFunction(({source,flags})=>{
    const feed=document.querySelector('[data-testid="chat-conversation-feed"]');if(!feed)return false;
    const re=new RegExp(source,flags);
    const text=[...feed.querySelectorAll('div')].find(el=>el.childElementCount===0&&re.test(el.textContent||''));
    if(!text)return false;const r=text.getBoundingClientRect(),f=feed.getBoundingClientRect();
    return r.height>0&&r.top>=f.top-1&&r.bottom<=f.bottom+1&&feed.scrollHeight-feed.clientHeight-feed.scrollTop<10;
   },{source:pattern.source,flags:pattern.flags});
   await b('Jump to latest message').waitFor({state:'hidden'});
  };
  const field=name=>dialog().getByRole('textbox',{name,exact:true});
  const save=async()=>dialog().getByRole('button',{name:'Add task',exact:true}).tap();
  const goChat=async()=>{await page.goto(url+'#/chat');await page.reload();await msg.waitFor();await page.getByRole('button',{name:'Quick actions',exact:true}).tap();await page.getByRole('tab',{name:'Tasks',exact:true}).tap();await page.waitForFunction(()=>[...document.querySelectorAll('[role=button]')].some(el=>el.textContent.trim()==='Draft timed task'&&el.getAttribute('aria-disabled')!=='true'));await page.getByRole('button',{name:'Close quick actions',exact:true}).tap();};
  await goChat();
  await send('Add task: Read notes tomorrow at 3');const clockChoice=page.getByTestId('chat-task-clock-choice');await clockChoice.waitFor();await clockChoice.getByRole('button',{name:'Use 3:00 AM'}).waitFor();await clockChoice.getByRole('button',{name:'Use 3:00 PM'}).waitFor();assert.equal(await dialog().count(),0);assert.equal(calls.length,0);await clockChoice.getByRole('button',{name:'Cancel clock choice'}).tap();await clockChoice.waitFor({state:'hidden'});
  for(const text of ['Add task: Read notes at 13pm','Add task: Read notes on Thursday at 3 pm','Add task: Read notes next Friday at 3 pm','Add task: Read notes tomorrow at 3pm for about an hour']){
   await send(text);await page.getByText(/Tell me the exact day and time/).last().waitFor();assert.equal(await dialog().count(),0);assert.equal(calls.length,0);
  }
  await send('Add task: Submit HCI report on January 29, 2027 at 3 pm for an hour');
  await field('Task title').waitFor();
  assert.equal(await field('Task title').inputValue(),'Submit HCI report');
  assert.equal(await field('Task date').inputValue(),'2027-01-29');
  assert.equal(await field('Schedule time').inputValue(),'15:00');
  assert.equal(await field('Work time in minutes').inputValue(),'60');
  assert.equal(calls.length,0);
  if(process.env.LIFEQUEST_QA_SHOTS){fs.mkdirSync(process.env.LIFEQUEST_QA_SHOTS,{recursive:true});await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/x-named-date-'+width+'.png'});}
  await dialog().getByRole('button',{name:'Close',exact:true}).tap();
  await dialog().waitFor({state:'hidden'});assert.equal(calls.length,0);
  await send('Add task: Read notes on Friday at 3pm for an hour | effort: 4 | important');
  await field('Task title').waitFor();assert.equal(await field('Task title').inputValue(),'Read notes');
  assert.equal(await field('Task date').inputValue(),tomorrow);assert.equal(await dialog().getByRole('button',{name:'+2 min',exact:true}).isDisabled(),true);assert.equal(await field('Schedule time').inputValue(),'15:00');assert.equal(await field('Work time in minutes').inputValue(),'60');assert.equal(calls.length,0);
  assert.equal(await field('Effort').inputValue(),'4');assert.equal(await dialog().getByRole('checkbox',{name:'Mark as important (urgent)',exact:true}).getAttribute('aria-checked'),'true');
  await field('Effort').fill('3');
  await field('Schedule time').fill('15:10');await field('Work time in minutes').fill('30');
  const header=await dialog().getByRole('button',{name:'Close',exact:true}).boundingBox(),footer=await dialog().getByRole('button',{name:'Add task',exact:true}).boundingBox();
  assert(header&&header.y>=0&&header.height>=44&&footer&&footer.y+footer.height<=height&&footer.height>=44,'Fixed close and save remain visible at '+width);
  if(process.env.LIFEQUEST_QA_SHOTS){fs.mkdirSync(process.env.LIFEQUEST_QA_SHOTS,{recursive:true});await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/x-timed-draft-'+width+'.png'});}
  await save();await dialog().getByText(/The save was not confirmed/).waitFor();assert.equal(calls.length,1);assert.equal(tasks.length,1);
  const first=calls[0];assert.deepEqual(first.p_review,{title:'Read notes',kind:'one_off',effort:3,important:true,duration:30,clock:'15:10',days:null,conflict_policy:'check',target_day:tomorrow});
  await dialog().getByRole('button',{name:'Retry same task'}).tap();await dialog().waitFor({state:'hidden'});
  assert.deepEqual(statusReads,[{expected_owner:A,p_request_id:first.p_request_id}]);assert.equal(calls.length,1);assert.equal(tasks.length,1);assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),null);
  await visibleReceipt(/Saved “Read notes” for .* at 15:10/);
  await send('Add routine: Drink water every Monday and Friday starting on Friday at 9 am for 5 minutes, effort: 1, normal');
  await field('Task title').waitFor();assert.equal(await field('Task title').inputValue(),'Drink water');
  assert.equal(await field('Task date').inputValue(),tomorrow);assert.equal(await field('Schedule time').inputValue(),'09:00');assert.equal(await field('Effort').inputValue(),'1');assert.equal(await dialog().getByRole('checkbox',{name:'Mark as important (urgent)',exact:true}).getAttribute('aria-checked'),'false');
  assert.equal(await dialog().getByRole('checkbox',{name:'Monday',exact:true}).getAttribute('aria-checked'),'true');
  assert.equal(await dialog().getByRole('checkbox',{name:'Friday',exact:true}).getAttribute('aria-checked'),'true');
  assert.equal(await dialog().getByRole('checkbox',{name:'Tuesday',exact:true}).getAttribute('aria-checked'),'false');
  await dialog().getByRole('button',{name:'Weekdays',exact:true}).tap();
  await field('Work time in minutes').fill('5');
  assert.equal(calls.length,1);
  if(process.env.LIFEQUEST_QA_SHOTS)await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/x-routine-draft-'+width+'.png'});
  await save();await dialog().waitFor({state:'hidden'});
  assert.deepEqual(calls[1].p_review,{title:'Drink water',kind:'routine',effort:1,important:false,duration:5,clock:'09:00',days:[1,2,3,4,5],conflict_policy:'check',target_day:tomorrow});
  await visibleReceipt(/Saved “Drink water” for .* at 09:00, starting/);
  // Noon/midnight and named dates are shown before any write.
  await send('Add task: Review slides on Monday at noon for 1 hour 30 minutes');await field('Task title').waitFor();
  assert.equal(await field('Task date').inputValue(),'2026-12-28');assert.equal(await field('Schedule time').inputValue(),'12:00');assert.equal(await field('Work time in minutes').inputValue(),'90');
  assert.equal(calls.length,2);await dialog().getByRole('button',{name:'Close',exact:true}).tap();
  await send('Add task: Read tomorrow at 12 am for half an hour');await field('Task title').waitFor();
  assert.equal(await field('Task date').inputValue(),tomorrow);assert.equal(await field('Schedule time').inputValue(),'00:00');assert.equal(await field('Work time in minutes').inputValue(),'30');
  assert.equal(calls.length,2);await dialog().getByRole('button',{name:'Close',exact:true}).tap();
  // Close without save and confirm no mutation, then inspect actual Agenda.
  await send('Add task: Check papers today at 6 pm');await field('Task title').waitFor();
  await dialog().getByRole('button',{name:'Close'}).tap();assert.equal(calls.length,2);
  await b('Agenda').tap();await page.getByRole('tab',{name:'Coming up',exact:true}).tap();
  await page.getByText('Read notes',{exact:true}).waitFor();
  await page.getByRole('tab',{name:'Routines',exact:true}).tap();await b('Edit routine Drink water').waitFor();await page.getByText('Starts 25 Dec 2026',{exact:true}).waitFor();
  assert.equal(occurrences[0].occurrence_date,tomorrow);assert.equal(generated().some(o=>o.occurrence_date===today),false);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  // The timeline date is an actual creation context, not today's default.
  await goChat();await send('What do I have tomorrow?');await page.getByTestId('dated-life-overview').waitFor();
  await b('Open Agenda timeline').tap();const focused=page.getByTestId('agenda-timeline');
  await focused.getByRole('heading',{name:'Agenda for 25 Dec 2026',exact:true}).waitFor();
  const addSelected=b('Add task on selected date');const box=await addSelected.boundingBox();assert(box&&box.height>=44&&box.width>=44);
  await addSelected.tap();await field('Task title').waitFor();assert.equal(await field('Task title').inputValue(),'');
  assert.equal(await field('Task date').inputValue(),tomorrow);
  await dialog().getByRole('heading',{name:'New task for 25 Dec 2026',exact:true}).waitFor();
  assert.equal(await dialog().getByRole('button',{name:'+2 min',exact:true}).isDisabled(),true);
  assert.equal(calls.length,2);await dialog().getByRole('button',{name:'Close',exact:true}).tap();assert.equal(calls.length,2);
  await addSelected.tap();await field('Task title').fill('Prepare selected date handout');await field('Task date').fill('2026-12-26');await dialog().getByRole('heading',{name:'New task for 26 Dec 2026',exact:true}).waitFor();await field('Work time in minutes').fill('25');
  assert.equal(calls.length,2);if(process.env.LIFEQUEST_QA_SHOTS)await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/selected-date-task-form-'+width+'.png'});
  await save();await dialog().waitFor({state:'hidden'});assert.equal(calls.length,3);
  assert.deepEqual(calls[2].p_review,{title:'Prepare selected date handout',kind:'one_off',effort:2,important:false,duration:25,clock:null,days:null,target_day:'2026-12-26'});
  await page.getByTestId('selected-date-task-saved').getByText('Saved “Prepare selected date handout” for 26 Dec 2026.',{exact:true}).waitFor();
  assert.equal(await focused.getByRole('button',{name:/Open Prepare selected date handout/}).count(),0,'Original selected day stays until owner chooses the saved date');
  await b('Open saved date').tap();await focused.getByRole('heading',{name:'Agenda for 26 Dec 2026',exact:true}).waitFor();
  await focused.getByRole('button',{name:/Open Prepare selected date handout/}).waitFor();assert.equal(occurrences.filter(o=>o.occurrence_date===today).length,0);
  if(process.env.LIFEQUEST_QA_SHOTS)await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/selected-date-task-saved-'+width+'.png'});
  await page.getByRole('tab',{name:'Today',exact:true}).tap();await b('Add task').tap();await field('Task date').waitFor();assert.equal(await field('Task date').inputValue(),today);
  await dialog().getByRole('button',{name:'Close',exact:true}).tap();assert.equal(calls.length,3);
  // Natural recurring reminder uses the same receipt, including exact
  // future start and repeat days. No separate notification write.
  await goChat();await send('Remind me to review flashcards every Monday and Friday starting on Friday at 7 pm');
  await page.getByTestId('task-reminder-draft-intro').waitFor();assert.equal(await field('Task title').inputValue(),'review flashcards');
  assert.equal(await field('Task date').inputValue(),tomorrow);assert.equal(await field('Schedule time').inputValue(),'19:00');
  assert.equal(await field('Work time in minutes').inputValue(),'');assert.equal(calls.length,3);
  await save();await dialog().waitFor({state:'hidden'});assert.equal(calls.length,4);
  assert.deepEqual(calls[3].p_review,{title:'review flashcards',kind:'routine',effort:2,important:false,duration:null,clock:'19:00',days:[1,5],conflict_policy:'check',target_day:tomorrow});
  await visibleReceipt(/Saved “review flashcards” for .* at 19:00, starting/);
  await b('Agenda').tap();await page.getByRole('tab',{name:'Coming up',exact:true}).tap();await page.getByRole('tab',{name:'Routines',exact:true}).tap();await b('Edit routine review flashcards').waitFor();
  await goChat();await send('Add task: Review tomorrow at 6 pm');await field('Task title').waitFor();
  profileDay=tomorrow;await page.clock.fastForward(15*60*60*1000);
  await page.waitForTimeout(1200);
  await save();await dialog().getByText(/Your calendar changed. Close this editor and review the task again/).waitFor();
  assert.equal(calls.length,4);
  await dialog().getByRole('button',{name:'Close'}).tap();
  assert.deepEqual(errors,[]);console.log('Actual X timing, duration, repeat, lost response, selected Agenda date creation/cancel/explicit saved-date return, no premature write, stale calendar PASS',width,height);
 }catch(e){if(process.env.LIFEQUEST_QA_SHOTS)await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/x-timed-fail-'+width+'.png'}).catch(()=>{});throw e;}
 finally{await ctx.close();}
}
(async()=>{const browser=await chromium.launch({headless:true});try{for(const [w,h] of [[320,640],[390,844],[430,932]])await check(browser,w,h);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
