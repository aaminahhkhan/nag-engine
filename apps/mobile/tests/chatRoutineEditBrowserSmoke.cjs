const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const url=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-chat-routine-shots';
fs.mkdirSync(out,{recursive:true});
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const A=id(611),B=id(612),zone='Asia/Karachi',today='2026-12-24';
const user=owner=>({id:owner,aud:'authenticated',role:'authenticated',email:'routine-chat@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00Z'});
const session=owner=>({access_token:'fixture-'+owner,refresh_token:'fixture-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:user(owner)});
const routine=(n,title,days,clock,owner=A)=>({id:id(n),user_id:owner,title,kind:'routine',effort:2,important:false,schedule_time:clock,duration_min:20,recurrence:{days},offline_revision:id(n+100),routine_start_date:'2026-12-01',archived_at:null});
const date=(day,n)=>new Date(Date.parse(day+'T00:00Z')+n*86400000).toISOString().slice(0,10),weekday=day=>new Date(day+'T00:00Z').getUTCDay()||7,projection='a'.repeat(32);
async function check(browser,w,h){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage(),errors=[],writes=[],reads=[],receipts=new Map();
 const rows=[routine(701,'Read notes',[1,5],'19:00:00'),routine(702,'Read notes',[4],'18:00:00'),routine(703,'Independent',[2],null),routine(704,'Other private routine',[6],'12:00:00',B)];
 const oneoff={...routine(705,'One-off only',[4],null),kind:'one_off'};
 let foreignResponse=false,lost=true,revision=900;
 try{
  page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(today+'T10:00:00+05:00')});
  await page.addInitScript(s=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s));},session(A));
  await ctx.route('https://lifequest-demo.invalid/**',async route=>{
   const req=route.request(),u=new URL(req.url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
   const reply=(json,status=200)=>route.fulfill({status,headers,json});
   if(req.method()==='OPTIONS')return route.fulfill({status:200,headers});
   const owner=req.headers().authorization?.includes(B)?B:A;
   let data=[];
   if(u.pathname==='/auth/v1/user')data=user(owner);
   else if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:today+'T00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
   else if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
   else if(u.pathname.endsWith('/rest/v1/tasks')){
    assert.equal(req.method(),'GET');
    data=[...rows,oneoff].filter(r=>r.user_id===owner);
    if(u.searchParams.get('kind')==='eq.routine')data=data.filter(r=>r.kind==='routine');
    if(u.searchParams.get('select')?.includes('user_id')){
     assert.equal(u.searchParams.get('user_id'),'eq.'+owner);assert.equal(u.searchParams.get('archived_at'),'is.null');reads.push(owner);
     if(foreignResponse){foreignResponse=false;data=data.map(r=>({...r,user_id:B}));}
    }
   }else if(u.pathname.endsWith('/rest/v1/task_occurrences')){
    // Never materialize new Today state from a routine edit in this fixture.
    data=[];
   }else if(u.pathname.includes('/rpc/')){
    const action=u.pathname.split('/').at(-1),args=req.postDataJSON();data={};
    if(action==='review_routine_edit_projection'){
     const t=args.p_review;assert.equal(args.expected_owner,owner);assert.equal(args.expected_today,today);assert.equal(args.expected_zone,zone);
     const original=rows.find(r=>r.id===t.series.id&&r.user_id===owner);
     if(!original||original.offline_revision!==t.series.revision)return reply({outcome:'series_changed'});
     const {projection_token,conflict_policy,...proposal}=t;
     const times=Array.from({length:365},(_,i)=>date(today,i+1)).filter(d=>t.days.includes(weekday(d))).map(d=>({day:d,clock:t.clock?t.clock+':00':null,at:t.clock?new Date(d+'T'+t.clock+':00+05:00').toISOString():null}));
     data={outcome:'review',owner_id:owner,day:today,zone,task_id:original.id,revision:original.offline_revision,proposal,rows:times,token:projection};
    }else if(action==='save_reviewed_task_creation'){
     const t=args.p_review;assert.equal(args.expected_owner,owner);assert(t.series);assert.equal(t.series.id,id(702));assert.equal(t.series.clock,'18:00:00');assert.deepEqual(t.series.days,[4]);assert.deepEqual(t.days,[1,5]);assert.equal(t.clock,'19:00');assert.equal(t.projection_token,projection);
     const review={zone,today:args.expected_today,task:t};
     const previous=receipts.get(args.p_request_id);
     if(previous){assert.deepEqual(previous.review,review);data=previous;}
     else{const original=rows.find(r=>r.id===t.series.id);assert.equal(original.offline_revision,t.series.revision);writes.push(args);Object.assign(original,{schedule_time:t.clock+':00',recurrence:{days:t.days},offline_revision:id(revision++)});data={owner_id:owner,request_id:args.p_request_id,outcome:'saved',task_id:original.id,occurrence_id:null,review};receipts.set(args.p_request_id,data);if(lost){lost=false;return reply({message:'lost response'},503);}}
    }else if(action==='reviewed_task_creation_status')data=receipts.get(args.p_request_id)??{owner_id:owner,request_id:args.p_request_id,outcome:'none'};
    else if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
    else if(/(create_task|complete_occurrence|uncomplete_occurrence|move_reviewed|delete_task|award|purchase)/.test(action))throw Error('Unexpected task mutation '+action);
   }
   return reply(data);
  });
  const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),review=page.getByTestId('chat-routine-review');
  const send=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
  const ready=async()=>{await f('Message X').waitFor();await b('Quick actions').tap();await page.getByRole('tab',{name:'Tasks',exact:true}).tap();await b('Edit routine').click({trial:true});await b('Close quick actions').tap();};
  const choice=async command=>{await send(command);await review.getByRole('radio').first().waitFor();assert.equal(await review.getByRole('radio').count(),2);};
  const select=async n=>{await review.getByRole('radio').nth(n).tap();await b('Review selected routine').tap();};
  await page.goto(url+'#/chat');await ready();
  await send('Change routine: Read notes to 7');await page.getByText(/Tell me the exact routine name/).waitFor();
  await send('Edit routine: One-off only');await page.getByText(/couldn’t find an active routine with that exact name/).waitFor();
  if(w===320){await send('Add: Keep this draft');await f('Draft task title').waitFor();await send('Edit routine: Read notes');await t('Finish or close your current review first. Nothing changed.').waitFor();assert.equal(await f('Draft task title').inputValue(),'Keep this draft');await b('Discard draft').tap();}
  if(w===320){
   await send('Edit routine: Independent');await t('Routine review from X. Check future days and time before saving. Today’s saved entry stays.').waitFor();assert.equal(await f('Task title').inputValue(),'Independent');assert.equal(await f('Schedule time').inputValue(),'');await b('Close').tap();
   await choice('Change routine: Read notes to untimed');await select(0);await page.getByTestId('routine-clock-review').getByText(/Saved clock: 19:00 · Proposed: Any time/).waitFor();assert.equal(await f('Schedule time').inputValue(),'');assert.equal(writes.length,0);await b('Close').tap();
  }
  await choice('Change routine: Read notes to every Monday and Friday at 7 pm');
  await send('yes');await t('Choose or close the routine review before starting another one. Nothing changed.').waitFor();assert.equal(await b('Review selected routine').isEnabled(),false);
  await review.getByRole('radio').nth(1).tap();assert.equal(await review.getByRole('radio').nth(1).getAttribute('aria-checked'),'true');
  await page.screenshot({path:out+'/routine-choice-'+w+'.png'});
  rows[1].offline_revision=id(888);await b('Review selected routine').tap();await page.getByText(/matching choices changed/).waitFor();assert.equal(writes.length,0);assert.equal(await page.getByRole('dialog').count(),0);
  await page.reload();await ready();
  if(w===390){await choice('Edit routine: Read notes');foreignResponse=true;await select(1);await page.getByText(/couldn’t verify that routine/).waitFor();assert.equal(writes.length,0);}
  await choice('Change routine: Read notes to every Monday and Friday at 7 pm');await select(1);
  await t('Routine review from X. Check future days and time before saving. Today’s saved entry stays.').waitFor();
  assert.equal(await f('Schedule time').inputValue(),'19:00');assert.equal(await page.getByRole('checkbox',{name:'Monday',exact:true}).getAttribute('aria-checked'),'true');assert.equal(await page.getByRole('checkbox',{name:'Thursday',exact:true}).getAttribute('aria-checked'),'false');
  await page.getByTestId('routine-clock-review').getByText(/Saved clock: 18:00 · Proposed: 19:00/).waitFor();
  assert.equal(writes.length,0);await page.screenshot({path:out+'/routine-review-'+w+'.png'});await b('Close').tap();assert.equal(rows[1].schedule_time,'18:00:00');assert.equal(writes.length,0);
  await choice('Change routine: Read notes to every Monday and Friday at 7 pm');await select(1);await t('Routine review from X. Check future days and time before saving. Today’s saved entry stays.').waitFor();
  await b('Save changes').tap();await page.getByText(/save was not confirmed/).waitFor();assert.equal(writes.length,1);assert.equal(rows[1].schedule_time,'19:00:00');
  await b('Retry same task').tap();await t('I’ve saved the reviewed future routine for “Read notes”. Today’s existing entry stays.').waitFor();
  assert.equal(writes.length,1);assert.deepEqual(rows[0].recurrence.days,[1,5]);assert.equal(rows[0].offline_revision,id(801));assert.deepEqual(rows[1].recurrence.days,[1,5]);
  if(w===430){await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),session(B));await page.reload();await ready();await send('Edit routine: Read notes');await page.getByText(/couldn’t find an active routine with that exact name/).last().waitFor();assert.equal(writes.length,1);}
  assert.deepEqual(errors,[]);console.log('X routine edit '+w+'px: exact named duplicate review, stale and foreign refusal, prefill future days and clock, cancel, one confirmed saved edit and lost response retry PASS');
 }catch(e){console.error(await page.locator('body').innerText().catch(()=>''));await page.screenshot({path:out+'/fail-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}
(async()=>{const browser=await chromium.launch({headless:true});try{for(const[w,h]of[[320,700],[390,844],[430,900]].filter(([w])=>!process.env.LIFEQUEST_QA_WIDTH||w===Number(process.env.LIFEQUEST_QA_WIDTH)))await check(browser,w,h);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
