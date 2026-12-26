const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-chat-lookups';
fs.mkdirSync(out,{recursive:true});
const today='2026-12-23',zone='Asia/Karachi',A='00000000-0000-4000-8000-000000000071',B='00000000-0000-4000-8000-000000000072';
const user=id=>({id,aud:'authenticated',role:'authenticated',email:'lookup-'+id.slice(-2)+'@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'});
const auth=id=>({access_token:'offline-qa-'+id,refresh_token:'unused-qa-'+id,expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:user(id)});
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const make=(n,day,status,extra={})=>({id:id(n),task_id:id(100+n),day,title:'Check tests',kind:'one_off',status,archived:false,important:false,minutes:25,clock:null,at:null,corrected_status:null,carried_on:null,...extra});
const old=make(1,'2026-12-22','pending',{archived:true,corrected_status:'done'}),current=make(2,today,'pending',{important:true}),duplicate=make(3,today,'done'),future=make(4,'2026-12-24','pending',{clock:'08:30',at:'2026-12-24T03:30:00Z'}),far=make(5,'2027-01-25','pending',{clock:'17:00',at:'2027-01-25T12:00:00Z'});
(async()=>{const browser=await chromium.launch({headless:true});try{
 for(const [w,h] of [[320,700],[390,844],[430,900]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},timezoneId:w===430?'UTC':zone,isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),writes=[],queries=[],errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));
 let owner=A,rows=[old,current,duplicate,future,far],replyMode='normal',release;
 await page.clock.install({time:new Date(today+'T16:00:00+05:00')});
 await page.addInitScript(s=>{if(!localStorage.getItem('lookup-fixture')){localStorage.setItem('lookup-fixture','yes');localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s));}},auth(A));
 await ctx.route('**/*',async route=>{
  const u=new URL(route.request().url());if(u.origin===new URL(site).origin)return route.continue();
  if(u.origin!=='https://lifequest-demo.invalid'){external.push(u.origin);return route.abort();}
  const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
  if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});
  let data=[],available=owner===A?rows:[make(88,today,'pending',{title:'Other owner task'})];
  if(u.pathname==='/auth/v1/user')data=user(owner);
  if(u.pathname.endsWith('/rest/v1/profiles'))data={display_name:owner===A?'Nora':'River',gender:'unset',timezone:zone,onboarded_at:today+'T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
  if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
  if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine')data=available.filter(r=>!r.archived).map(r=>({id:r.task_id,title:r.title,kind:r.kind,effort:2,important:r.important,schedule_time:r.clock,duration_min:r.minutes}));
  if(u.pathname.endsWith('/rest/v1/task_occurrences')){
   const dates=u.searchParams.getAll('occurrence_date');data=available.filter(r=>!r.archived&&dates.every(q=>q.startsWith('eq.')?r.day===q.slice(3):q.startsWith('gt.')?r.day>q.slice(3):q.startsWith('lte.')?r.day<=q.slice(4):true)).map(r=>({id:r.id,task_id:r.task_id,occurrence_date:r.day,status:r.status,xp_awarded:0,coins_awarded:0,scheduled_at:r.at,planned_clock:r.clock}));
  }
  if(u.pathname.includes('/rpc/')){
   const action=u.pathname.split('/').at(-1),b=route.request().postDataJSON();data={};
   if(action==='log_owned_event')data={client_event_id:b.p_client_event_id,logged:true};
   if(/complete_occurrence|create_task|create_reviewed_task|create_chat_task_batch|move_task|move_reviewed_one_off_task|x_rewards_action/.test(action))writes.push(action);
   if(action==='chat_saved_task_lookup'){
    queries.push(b);assert.equal(b.expected_owner,owner);assert.equal(b.expected_today,today);assert.equal(b.expected_zone,zone);
    const mode=replyMode;replyMode='normal';
    const matches=available.filter(r=>r.title.toLowerCase()===b.p_title.toLowerCase()&&r.day>=b.start_day&&r.day<=b.end_day);
    data={owner_id:mode==='foreign'?B:owner,today,zone,title:b.p_title,start:b.start_day,end:b.end_day,outcome:mode==='overflow'?'too_many':'found',rows:mode==='overflow'?[]:matches};
    if(mode==='fail')return route.fulfill({status:503,headers,json:{message:'Unavailable'}});
    if(mode==='delay')await new Promise(r=>{release=r;});
   }
   if(action==='later_agenda_snapshot')data={owner_id:owner,today,zone,start:b.start_day,end:b.end_day,after_day:b.after_day,after_id:b.after_id,rows:available.filter(r=>r.day>=b.start_day&&r.day<=b.end_day&&!r.archived).map(r=>({...r,effort:2})),has_more:false};
   if(action==='later_routine_continuations'||action==='later_one_off_continuations')data={owner_id:owner,today,zone,day:b.selected_day,after_id:b.after_id,after_day:b.after_day,fingerprint:'a'.repeat(32),unresolved:0,rows:[],has_more:false};
   if(action==='later_routine_day')data={owner_id:owner,today,zone,day:b.selected_day,after_id:b.after_id,fingerprint:'a'.repeat(32),unresolved:0,rows:[],has_more:false};
   if(action==='recovery_day_snapshot')data={owner_id:owner,profile_day:today,profile_timezone:zone,day:b.requested_day,closed:true,rows:available.filter(r=>r.day===b.requested_day).map(r=>({...r,unavailable:r.archived,can_correct:false,can_carry:false,effort:2,duration_min:r.minutes,correction_revision:r.corrected_status?1:null,corrected_on:r.corrected_status?today:null}))};
  }
  await route.fulfill({status:200,headers,json:data}).catch(()=>{});
 });
 const b=name=>page.getByRole('button',{name,exact:true}),field=()=>page.getByRole('textbox',{name:'Message X',exact:true}),panel=page.getByTestId('chat-saved-task-lookup');
 const send=async text=>{await field().fill(text);await b('Send message').tap();};
 const chat=async()=>{await page.goto(site+'#/chat');await field().waitFor();};
 const getRow=row=>panel.getByTestId('saved-task-result-'+row.id);
 try{
  await page.goto(site+'#/agenda');await page.getByRole('checkbox',{name:/Check tests/}).first().waitFor();await chat();
  await b('Quick actions').tap();await page.getByRole('tab',{name:'Tasks',exact:true}).tap();await b('Find a saved task').tap();assert.equal(await field().inputValue(),'Find task: ');
  await send('Find task: Check tests');await panel.getByText('5 saved entries · choose a date to open').waitFor();
  await getRow(old).getByText('Personal correction: Checked off · original result above').waitFor();
  await getRow(old).getByText('Pending · One-off · Archived').waitFor();await getRow(duplicate).getByText('Checked off · One-off').waitFor();
  await getRow(future).getByText('08:30 · 25 min').waitFor();assert.equal(await b('Choose an entry to open its day').isEnabled(),false);
  await getRow(future).tap();assert.equal(await b('Open 24 Dec 2026').isEnabled(),true);
  await panel.getByRole('heading',{name:'Check tests',exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/lookup-top-'+w+'.png'});await b('Open 24 Dec 2026').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/lookup-'+w+'.png'});
  const sizes=await panel.evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth,controls:[...el.querySelectorAll('[role=button],[role=radio]')].map(n=>n.getBoundingClientRect().height)}));
  assert(sizes.scroll<=sizes.width+1);assert(sizes.controls.every(h=>h>=44));
  await b('Open 24 Dec 2026').tap();await page.getByTestId('agenda-timeline').getByRole('heading',{name:'Agenda for 24 Dec 2026',exact:true}).waitFor();await b('← Chat').tap();await field().waitFor();
  await send('Did I finish Check tests?');await panel.getByText('2 saved entries · choose a date to open').waitFor();assert.equal(await getRow(old).count(),0);
  await getRow(duplicate).tap();await b('Open 23 Dec 2026').tap();await page.getByTestId('agenda-timeline').getByRole('heading',{name:'Agenda for 23 Dec 2026',exact:true}).waitFor();await b('← Chat').tap();
  await send('When is my task Check tests?');await panel.getByText('4 saved entries · choose a date to open').waitFor();await getRow(far).tap();await b('Open 25 Jan 2027').tap();await page.getByTestId('later-agenda-screen').getByText('Check tests',{exact:true}).waitFor();await b('Chat').tap();
  await send('Did I finish Check tests yesterday?');await getRow(old).waitFor();await b('Open 22 Dec 2026').tap();await page.getByTestId('previous-day-recovery').getByText('Check tests',{exact:true}).waitFor();await b('← Chat').tap();
  await send('Find task: Not saved');await panel.getByText(/No saved entry with that exact name/).waitFor();
  replyMode='overflow';await send('Find task: Check tests');await panel.getByText(/More than 24 saved entries match/).waitFor();assert.equal(await getRow(current).count(),0);
  replyMode='overflow';await send('Task status: Check tests');await panel.getByText(/Open the saved day to review/).waitFor();await b('Open 23 Dec 2026').tap();await page.getByTestId('agenda-timeline').getByRole('heading',{name:'Agenda for 23 Dec 2026',exact:true}).waitFor();await b('← Chat').tap();
  replyMode='foreign';await send('Task status: Check tests');await panel.getByText(/couldn’t verify the saved entries/).waitFor();assert.equal(await getRow(current).count(),0);
  await b('Retry task lookup').tap();await getRow(current).waitFor();await panel.getByRole('heading',{name:'Check tests',exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/status-'+w+'.png'});
  replyMode='fail';await b('Refresh saved entries').tap();await panel.getByText(/couldn’t verify the saved entries/).waitFor();assert.equal(await getRow(current).count(),0);
  await b('Retry task lookup').tap();await getRow(current).waitFor();
  await send('Find task: Check tests on 2027-12-24');await page.getByText(/Tell me one exact saved task name/).waitFor();assert.equal(await panel.count(),0);
  if(w===390){
   replyMode='delay';await send('Find task: Check tests');await panel.getByText('Checking saved entries…').waitFor();await page.waitForFunction(()=>!!document.querySelector('[data-testid="chat-saved-task-lookup"]'));
   for(let i=0;!release&&i<20;i++)await new Promise(r=>setTimeout(r,50));assert(release);
   await send('Find task: Not saved');await panel.getByText(/No saved entry with that exact name/).waitFor();release();await page.waitForTimeout(250);assert.equal(await getRow(current).count(),0);
  }
  if(w===430){
   await send('Task status: Check tests');await getRow(current).waitFor();
   owner=B;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),auth(B));await page.reload();await field().waitFor();
   assert.equal(await panel.count(),0);await b('Quick actions').tap();await page.getByRole('tab',{name:'Tasks',exact:true}).tap();await b('Find a saved task').tap();await send('Find task: Check tests');await panel.getByText(/No saved entry with that exact name/).waitFor();assert.equal(await getRow(current).count(),0);
  }
  assert.deepEqual(writes,[]);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
  console.log('Saved-task lookup '+w+'px: exact names/dates, original and corrected status, selected day routes, empty/overflow/foreign/error/retry, no business writes or model calls PASS');
 }catch(e){await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});console.error(await page.locator('body').innerText().catch(()=>''));throw e;}finally{if(release)release();await ctx.close();}
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
