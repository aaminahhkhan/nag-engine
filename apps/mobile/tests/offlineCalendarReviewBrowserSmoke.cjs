const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-offline-calendar-review';
fs.mkdirSync(out,{recursive:true});
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),owner=id(901),first='2026-12-24',next='2026-12-25',zone='Asia/Karachi';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'offline-calendar@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'};
const session={access_token:'fixture-calendar',refresh_token:'fixture-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const cache='@lifequest/agenda-readback/v1/'+owner,statusKey='@lifequest/offline-status-intent/v1/'+owner,moveKey='@lifequest/offline-move-intent/v1/'+owner;
const coreRow=(n,day,title)=>({id:id(n),task_id:id(n+100),day,title,status:'pending',clock:null,at:null,minutes:20,task_revision:id(n+200),occurrence_revision:id(n+300)});
async function run(browser,w,h){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:'America/Los_Angeles',reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],calls=[],writes=[],edits=[],receipts=new Map();
 let current=first,offline=false,drop=true,wrongReady=false,revision=4000;
 const rows=[coreRow(1,first,'Previous notes'),coreRow(2,first,'Lost response'),coreRow(3,next,'Fresh reading')];
 const replyData=r=>({...r,effort:2,important:false,task_clock:null,override:false});
 try{
  page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(first+'T10:00:00+05:00')});
  await page.addInitScript(s=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s));},session);
  await ctx.route('https://lifequest-demo.invalid/**',async route=>{
   const req=route.request(),u=new URL(req.url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
   const reply=(json,status=200)=>route.fulfill({json,status,headers});
   if(req.method()==='OPTIONS')return route.fulfill({status:200,headers});
   const action=u.pathname.includes('/rpc/')?u.pathname.split('/').at(-1):null;
   if(offline){if(action==='review_offline_task_status'||action==='review_one_off_edit')calls.push('unexpected-offline');return route.abort('internetdisconnected');}
   let data=[];
   if(u.pathname==='/auth/v1/user')data=user;
   else if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:'Nora',timezone:zone,gender:'unset',onboarded_at:'2026-12-01T00:00Z',prayer_location:null,intensity:1,nags_enabled:false};
   else if(u.pathname.endsWith('/rest/v1/user_state'))data={user_id:owner,level:1,xp_total:0,coins:0,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
   else if(u.pathname.endsWith('/rest/v1/tasks')){assert.equal(req.method(),'GET');data=u.searchParams.get('kind')==='eq.routine'?[]:rows.map(r=>({id:r.task_id,title:r.title,kind:'one_off',effort:2,important:false,schedule_time:null,duration_min:r.minutes}));}
   else if(u.pathname.endsWith('/rest/v1/task_occurrences')){assert.equal(req.method(),'GET');const q=u.searchParams.getAll('occurrence_date');data=rows.filter(r=>q.every(x=>x.startsWith('eq.')?r.day===x.slice(3):x.startsWith('gt.')?r.day>x.slice(3):x.startsWith('lte.')?r.day<=x.slice(4):true)).map(r=>({id:r.id,task_id:r.task_id,occurrence_date:r.day,status:r.status,xp_awarded:0,coins_awarded:0,scheduled_at:null,planned_clock:null,clock_override:false}));}
   else if(action){
    const args=req.postDataJSON();data={};
    if(action==='offline_status_snapshot'){assert.deepEqual(args,{expected_owner:owner,expected_today:current,expected_zone:zone});data={owner_id:owner,day:current,zone,outcome:'snapshot',rows:rows.filter(r=>r.day===current)};}
    else if(action==='review_one_off_edit'){
     assert.equal(args.expected_owner,owner);assert.equal(args.expected_today,current);assert.equal(args.expected_zone,zone);edits.push(args);
     const r=rows.find(r=>r.id===args.occurrence_id&&r.day===current);
     const src=r&&replyData(r);if(src){delete src.task_revision;delete src.occurrence_revision;}
     data={owner_id:owner,today:current,zone,occurrence_id:args.occurrence_id,outcome:r?'review':'unavailable',...(r?{source:src}:{})};
    }else if(action==='review_offline_task_status'){
     const r=args.p_request;assert.equal(r.owner_id,owner);calls.push(args);
     if(receipts.has(r.request_id)){data=receipts.get(r.request_id);assert.deepEqual(data.request,r);}
     else if(r.day!==current||r.zone!==zone){
      assert.equal(args.p_mode,'check','An older local intention can never submit an Apply');
      data={request:r,outcome:wrongReady?'ready':'calendar_changed'};wrongReady=false;
     }else{
      const target=rows.find(x=>x.id===r.source.id);assert.deepEqual(r.source,target);
      if(args.p_mode==='check')data={request:r,outcome:'ready'};
      else{assert.equal(args.p_mode,'apply');assert.notEqual(target.status,r.desired);target.status=r.desired;target.occurrence_revision=id(revision++);data={request:r,outcome:'saved'};receipts.set(r.request_id,data);writes.push(r);if(drop){drop=false;return route.abort();}}
     }
    }else if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
    else if(/^(complete_occurrence|uncomplete_occurrence|save_reviewed_one_off_edit|create_task|create_chat_task_batch|x_rewards_action)$/.test(action))throw Error('Unexpected mutation '+action);
   }
   return reply(data);
  });
  const b=name=>page.getByRole('button',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),panel=page.getByTestId('offline-agenda'),editor=page.getByTestId('reviewed-one-off-editor');
  const status=page.getByTestId('offline-status-intentions'),move=page.getByTestId('offline-move-intentions');
  const field=name=>page.getByRole('textbox',{name,exact:true});
  const read=key=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  const confirmed=async title=>{await page.getByRole('checkbox',{name:new RegExp(title)}).waitFor();await page.waitForFunction(({k,d})=>{const s=JSON.parse(localStorage.getItem(k));return s?.day===d&&s.rows.some(r=>r.day===d&&r.offlineSource);},{k:cache,d:current});};
  const disconnect=async()=>{offline=true;await page.reload();await panel.waitFor({timeout:60000});};
  const reconnect=async()=>{offline=false;await b('Refresh').tap();const entry=b('Review saved offline work').or(b('Review offline checks')).or(b('Review offline edits')).first();await entry.or(b('Check live task Previous notes')).or(b('Check live task Fresh reading')).first().waitFor({timeout:60000});if(await entry.isVisible())await entry.tap();await panel.getByText('Saved offline work',{exact:true}).waitFor();};
  const recordMove=async(title)=>{await b('Record edit note for '+title).tap();await b('Record edit note').tap();await t('Edit note saved on this device. The task and its reminders are unchanged.').waitFor();};
  const recordCheck=async title=>{await b('Record completion intention for '+title).tap();await t('Intention recorded on this device. Your saved checkmark, rewards and reminders have not changed.').waitFor();};
  const size=async target=>{await target.waitFor({state:'visible'});const r=await target.boundingBox();assert(r&&r.width>=44&&r.height>=44&&r.x>=0&&r.x+r.width<=w,'44px touch target: '+await target.getAttribute('aria-label')+' '+JSON.stringify(r));};
  await page.goto(site+'#/agenda');await confirmed('Previous notes');await disconnect();
  await recordMove('Previous notes');await recordCheck('Previous notes');await recordCheck('Lost response');
  await page.screenshot({path:out+'/'+w+'-offline-notes.png'});
  assert.equal(writes.length,0);assert.equal(edits.length,0);assert.equal(calls.length,0);
  await b('Go to task drafts').tap();await b('New task draft').tap();await field('Task 1 title').fill('Offline project draft');await field('Task 1 minutes').fill('15');
  await b('Save drafts on this device').tap();await t('Saved on this device. Nothing was sent, scheduled or rewarded.').waitFor();
  const unchanged=[await read(statusKey),await read(moveKey),await read('@lifequest/offline-agenda-draft/v1/'+owner)];
  await reconnect();await b('Home').tap();await page.getByTestId('home-blue-hour').waitFor();
  const inbox=page.getByTestId('offline-reconnect-banner');await inbox.waitFor();
  await inbox.getByText('1 draft · 2 check intentions · 1 edit note',{exact:true}).waitFor();
  const reviewButton=inbox.getByRole('button',{name:'Review saved offline work',exact:true});
  assert.equal(await inbox.getByRole('button').count(),1,'One entry point for the three account queues');await size(reviewButton);
  await page.screenshot({path:out+'/'+w+'-reconnect-home.png'});
  await b('Chat with X').tap();await page.getByRole('textbox',{name:'Message X',exact:true}).waitFor();assert.equal(await inbox.count(),0,'Account recovery belongs to the planning surfaces, not chat');
  await b('Home').tap();await inbox.waitFor();assert.equal(await reviewButton.count(),1);
  await b('Agenda').tap();await inbox.waitFor();await size(reviewButton);
  await page.screenshot({path:out+'/'+w+'-reconnect-agenda.png'});
  await reviewButton.tap();await panel.waitFor();
  const shortcuts=panel.getByTestId('offline-review-shortcuts');
  for(const name of ['Review edit notes','Review check intentions','Review task drafts']){
   const target=shortcuts.getByRole('button',{name,exact:true});await size(target);
   // Require genuine room above the 44 px floor, including a fractional
   // translation frame. Verify all three shortcuts can really be tapped.
   const box=await target.boundingBox();assert(box&&box.height>=47,'Recovery shortcut should have a generous hit area: '+JSON.stringify(box));
   await target.tap({trial:true});
  }
  await page.screenshot({path:out+'/'+w+'-reconnect-inbox.png'});
  const draftShortcut=shortcuts.getByRole('button',{name:'Review task drafts',exact:true});
  if(w===430){await draftShortcut.focus();await page.keyboard.press('Enter');await page.waitForFunction(()=>document.activeElement?.getAttribute('data-testid')==='offline-draft-editor-anchor');}
  else await draftShortcut.tap();
  const draftBox=await field('Task 1 title').boundingBox();assert(draftBox&&draftBox.y>=0&&draftBox.y+draftBox.height<=h,'Draft editor is brought into view');
  assert.equal(await field('Task 1 title').inputValue(),'Offline project draft');
  assert.deepEqual([await read(statusKey),await read(moveKey),await read('@lifequest/offline-agenda-draft/v1/'+owner)],unchanged,'Opening and jumping do not mutate queues');
  assert.equal(writes.length,0);assert.equal(edits.length,0);assert.equal(calls.length,0);
  await b('Discard offline drafts').tap();await t('Local draft closed. Nothing was removed from Agenda.').waitFor();
  await b('Check live task Lost response').tap();await b('Apply completion for Lost response').waitFor();await b('Apply completion for Lost response').tap();await t('The exact result was not confirmed. Keep this intention and check again.').waitFor();
  assert.equal(writes.length,1);assert.equal((await read(statusKey)).items.find(i=>i.request.source.title==='Lost response').stage,'uncertain');
  // Genuine profile day rollover with the previous local queues still intact.
  current=next;await page.clock.setSystemTime(new Date(next+'T10:00:00+05:00'));await page.reload();await panel.waitFor({timeout:60000});
  await status.getByText('Complete: Previous notes',{exact:true}).waitFor();
  const older=status.getByTestId('offline-check-calendar-older'),uncertain=status.getByTestId('offline-check-receipt-pending'),oldMove=move.getByTestId('offline-edit-calendar-older');
  await older.waitFor();await uncertain.waitFor();await oldMove.waitFor();
  const title=panel.getByRole('heading',{name:'Saved offline work',exact:true});assert(await title.evaluate(e=>e.getBoundingClientRect().height<=parseFloat(getComputedStyle(e).lineHeight)+1&&e.scrollWidth<=e.clientWidth),'Recovery title stays on one readable line');
  assert.equal(await older.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(247, 228, 186)');
  assert.equal(await uncertain.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(224, 234, 241)');
  assert.equal(await oldMove.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(247, 228, 186)');
  await oldMove.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/'+w+'-older-edit.png'});
  await older.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/'+w+'-older-check.png'});
  for(const target of [b('Review live edit for Previous notes'),b('Check live task Previous notes'),b('Discard intention for Previous notes')])await size(target);
  assert.equal(await b('Apply completion for Previous notes').count(),0);
  await b('Review live edit for Previous notes').tap();await t('The profile day or time zone changed. Discard this note and review the current task.').waitFor();assert.equal(await editor.count(),0);assert.equal(edits.length,0);
  // A malformed ready response must not expose an Apply after the profile day changed.
  wrongReady=true;await b('Check live task Previous notes').tap();await t('The original profile day or time zone has changed. Review that day in Agenda; no check was applied.').waitFor();assert.equal(await b('Apply completion for Previous notes').count(),0);
  await b('Check live task Previous notes').tap();await t('The original profile day or time zone has changed. Review that day in Agenda; no check was applied.').waitFor();
  assert.equal(rows[0].status,'pending');assert.equal(writes.length,1);
  // Earlier uncertain receipt must still be discoverable; no duplicate request.
  await b('Check live task Lost response').tap();await t('The exact task update was confirmed in your account. Refreshing Agenda.').waitFor();assert.equal(writes.length,1);assert.equal(rows[1].status,'done');
  await b('Discard intention for Previous notes').tap();await status.getByText('Complete: Previous notes',{exact:true}).waitFor({state:'hidden'});
  await b('Discard edit note for Previous notes').tap();await move.getByText('Previous notes',{exact:true}).waitFor({state:'hidden'});
  assert.equal(await read(statusKey),null);assert.equal(await read(moveKey),null);
  await b('Home').tap();await page.evaluate(()=>location.hash='#/agenda');await confirmed('Fresh reading');
  await disconnect();await recordMove('Fresh reading');await recordCheck('Fresh reading');await reconnect();
  const fresh=status.getByTestId('offline-check-calendar-current');await fresh.waitFor();
  assert.equal(await fresh.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(233, 225, 239)');
  await b('Review live edit for Fresh reading').tap();await editor.getByRole('textbox',{name:'Task title',exact:true}).waitFor();assert.equal(await editor.getByRole('textbox',{name:'Task date',exact:true}).inputValue(),'2026-12-26');assert(edits.length>=1&&edits.every(a=>a.occurrence_id===id(3)&&a.expected_today===next),'Only the exact current task can open the reviewed editor');await editor.getByRole('button',{name:'Close',exact:true}).tap();await b('Discard edit note for Fresh reading').tap();
  await b('Check live task Fresh reading').tap();await b('Apply completion for Fresh reading').waitFor();const ready=status.getByTestId('offline-check-calendar-ready');await ready.waitFor();assert.equal(await ready.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(220, 238, 230)');
  await ready.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/'+w+'-fresh-confirm.png'});
  await b('Apply completion for Fresh reading').tap();await t('The exact task update was confirmed in your account. Refreshing Agenda.').waitFor();
  assert.equal(writes.length,2);assert.equal(rows[0].status,'pending');assert.equal(rows[2].status,'done');assert.equal(await read(statusKey),null);assert.equal(await read(moveKey),null);assert.deepEqual(errors,[]);
  await b('Home').tap();await page.getByTestId('home-blue-hour').waitFor();await inbox.waitFor({state:'hidden'});
  if(w===430){
   const damage='unreadable-check-copy';
   await page.evaluate(({key,value})=>localStorage.setItem(key,value),{key:statusKey,value:damage});await page.reload();
   await inbox.getByText('Checks need review',{exact:true}).waitFor();await inbox.getByRole('button',{name:'Review offline checks',exact:true}).waitFor();
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),statusKey),damage);
   await page.screenshot({path:out+'/'+w+'-unreadable-copy.png'});
   await inbox.getByRole('button',{name:'Review offline checks',exact:true}).tap();await b('Close unreadable check copy').waitFor();
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),statusKey),damage);assert.equal(writes.length,2);
  }
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),w);console.log(w+'px: mixed offline inbox, unaffected chat, older calendar refusal, exact old receipt, discard, new-day capture and exact explicit check PASS');
 }catch(e){console.error(await page.locator('body').innerText().catch(()=>''));await page.screenshot({path:out+'/'+w+'-failure.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}
(async()=>{const browser=await chromium.launch({headless:true});try{for(const[w,h]of[[320,700],[390,844],[430,900]].filter(([w])=>!process.env.LIFEQUEST_QA_WIDTH||w===Number(process.env.LIFEQUEST_QA_WIDTH)))await run(browser,w,h);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
