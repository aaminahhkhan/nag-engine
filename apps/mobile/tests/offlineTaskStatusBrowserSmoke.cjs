const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-offline-status-shots';
fs.mkdirSync(out,{recursive:true});
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),A=id(701),B=id(702),day='2026-12-24',zone='Asia/Karachi';
const cache=owner=>'@lifequest/agenda-readback/v1/'+owner,queue=owner=>'@lifequest/offline-status-intent/v1/'+owner;
const user=owner=>({id:owner,aud:'authenticated',role:'authenticated',email:'offline-status@example.invalid',app_metadata:{},user_metadata:{},created_at:day+'T00:00Z'});
const session=owner=>({access_token:'fixture-'+owner,refresh_token:'fixture-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:user(owner)});
const row=(n,title,status='pending',owner=A)=>({owner,id:id(n),task_id:id(n+100),title,day,status,clock:null,at:null,minutes:20,task_revision:id(n+200),occurrence_revision:id(n+300)});
const source=({owner,...r})=>r;
async function check(browser,width,height){
 const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,timezoneId:'America/Los_Angeles',reducedMotion:width===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],requests=[],writes=[],receipts=new Map();
 const rows=[row(801,'Read notes'),row(802,'Practice done','done'),row(803,'Peer changed'),row(804,'Close later'),row(806,'Race changed'),row(805,'Other account private','pending',B)];
 let offline=false,revision=2000,loseAfter=true,loseBefore=true,loseClose=true,wrongReceipt=false;
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.clock.install({time:new Date(day+'T10:00:00+05:00')});
  await page.addInitScript(s=>{if(!localStorage.getItem('offline-status-seeded')){localStorage.setItem('offline-status-seeded','yes');localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s));}},session(A));
  await ctx.route('https://lifequest-demo.invalid/**',async route=>{
   const req=route.request(),u=new URL(req.url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
   const reply=(json,status=200)=>route.fulfill({json,status,headers});
   if(req.method()==='OPTIONS')return route.fulfill({status:200,headers});
   const action=u.pathname.includes('/rpc/')?u.pathname.split('/').at(-1):null;
   if(offline){if(action==='review_offline_task_status')requests.push({unexpectedOffline:true});return route.abort('internetdisconnected');}
   const owner=req.headers().authorization?.includes(B)?B:A;
   let data=[];
   if(u.pathname==='/auth/v1/user')data=user(owner);
   else if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:day+'T00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
   else if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:20,streak_current:0,streak_best:0,shutdowns_today:0};
   else if(u.pathname.endsWith('/rest/v1/tasks'))data=u.searchParams.get('kind')==='eq.routine'?[]:rows.filter(r=>r.owner===owner).map(r=>({id:r.task_id,title:r.title,kind:'one_off',effort:2,important:false,duration_min:r.minutes,schedule_time:r.clock}));
   else if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.getAll('occurrence_date').includes('eq.'+day))data=rows.filter(r=>r.owner===owner).map(r=>({id:r.id,task_id:r.task_id,occurrence_date:r.day,status:r.status,xp_awarded:0,coins_awarded:0,scheduled_at:r.at,planned_clock:r.clock,clock_override:false}));
   else if(action){
    const args=req.postDataJSON();data={};
    if(action==='offline_status_snapshot'){
     assert.equal(args.expected_owner,owner);assert.equal(args.expected_today,day);assert.equal(args.expected_zone,zone);
     data={owner_id:owner,day,zone,outcome:'snapshot',rows:rows.filter(r=>r.owner===owner).map(source)};
    }else if(action==='review_offline_task_status'){
     const r=args.p_request;assert.equal(r.owner_id,owner);requests.push(args);
     const saved=receipts.get(r.request_id);
     if(saved){assert.deepEqual(r,saved.request);data=saved;}
     else if(args.p_mode==='cancel'){data={request:r,outcome:'cancelled'};receipts.set(r.request_id,data);}
     else {
      const target=rows.find(t=>t.owner===owner&&t.id===r.source.id);
      if(!target||JSON.stringify(source(target))!==JSON.stringify(r.source)){
       // JSON key order is not identity.
       const same=target&&Object.entries(source(target)).every(([k,v])=>r.source[k]===v);
       if(!same){data={request:r,outcome:'changed'};if(args.p_mode==='apply')receipts.set(r.request_id,data);return reply(data);}
      }
      if(args.p_mode==='check')data={request:r,outcome:'ready'};
      else {
       assert.equal(args.p_mode,'apply');
       if(target.id===id(802)&&loseBefore){loseBefore=false;return route.abort();}
       if(target.id===id(804)&&loseClose){loseClose=false;return route.abort();}
       assert.notEqual(target.status,r.desired);target.status=r.desired;target.occurrence_revision=id(revision++);
       writes.push(r);data={request:r,outcome:'saved'};receipts.set(r.request_id,data);
       if(target.id===id(801)&&loseAfter){loseAfter=false;return route.abort();}
      }
     }
     if(wrongReceipt&&args.p_mode==='check'){wrongReceipt=false;return reply({...data,request:{...r,owner_id:B}});}
    }else if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
    else if(/^(complete_occurrence|uncomplete_occurrence|create_task|create_chat_task_batch|save_reviewed_task_creation|x_rewards_action)$/.test(action))throw Error('Unexpected canonical write '+action);
   }
   return reply(data);
  });
  const b=name=>page.getByRole('button',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),panel=page.getByTestId('offline-status-intentions');
  const read=key=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key),raw=key=>page.evaluate(key=>localStorage.getItem(key),key);
  await page.goto(site+'#/agenda');await page.getByRole('checkbox',{name:/Read notes/}).waitFor();
  await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.rows?.length===5&&JSON.parse(localStorage.getItem(k)).rows.every(r=>!!r.offlineSource),cache(A));
  offline=true;await page.reload();await panel.waitFor({timeout:60000});
  assert.equal(await page.getByRole('checkbox',{name:/Read notes/}).count(),0);
  for(const title of ['Read notes','Practice done','Peer changed','Close later','Race changed']){
   await b((title==='Practice done'?'Record undo intention for ':'Record completion intention for ')+title).tap();
   await t('Intention recorded on this device. Your saved checkmark, rewards and reminders have not changed.').waitFor();
  }
  assert.equal((await read(queue(A))).items.length,5);assert.equal(requests.length,0);assert.equal(writes.length,0);
  assert.equal(rows.find(r=>r.title==='Read notes').status,'pending');
  assert.equal(rows.find(r=>r.title==='Practice done').status,'done');
  await page.screenshot({path:out+'/offline-status-'+width+'.png'});
  await page.reload();await panel.getByText('Complete: Read notes',{exact:true}).waitFor({timeout:60000});
  assert.equal((await read(queue(A))).items.length,5);
  if(width===320){
   const url=site+'offline-status-peer.html';await ctx.route(url,r=>r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Peer</title>'}));
   const peer=await ctx.newPage();await peer.goto(url);await peer.evaluate(k=>{const q=JSON.parse(localStorage.getItem(k));q.items.reverse();localStorage.setItem(k,JSON.stringify(q));},queue(A));
   await t('Saved offline checks changed in another window. Reload to review them.').waitFor();
   assert.equal(await b('Discard intention for Read notes').count(),0);
   await b('Reload offline checks').tap();await panel.getByText('Complete: Read notes',{exact:true}).waitFor();
   assert.equal((await read(queue(A))).items.length,5);await peer.close();
  }
  // Independent account readback / local data must never show A's intentions.
  if(width===430){
   const original=await raw(queue(A));offline=false;
   await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),session(B));await page.reload();
   const foreign=page.getByRole('checkbox',{name:/Other account private/});await foreign.or(b('Home')).or(b('Agenda')).first().waitFor({timeout:60000});if(!await foreign.isVisible()){if(!await b('Agenda').isVisible())await b('Home').tap();await b('Agenda').tap();}await foreign.waitFor();
   assert.equal(await t('Complete: Read notes').count(),0);assert.equal(await raw(queue(A)),original);assert.equal(await raw(queue(B)),null);
   await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),session(A));offline=true;await page.reload();
   await panel.getByText('Complete: Read notes',{exact:true}).waitFor({timeout:60000});
  }
  // Peer change happens while offline. Reconnect must send zero writes.
  rows.find(r=>r.title==='Peer changed').task_revision=id(revision++);
  offline=false;await b('Refresh').tap();const readyCheck=b('Check live task Read notes').and(page.locator(':not([disabled])'));await readyCheck.or(b('Review offline checks')).first().waitFor({timeout:60000});if(await b('Review offline checks').isVisible())await b('Review offline checks').tap();await readyCheck.waitFor({timeout:60000});assert.equal(requests.length,0);
  wrongReceipt=true;await b('Check live task Read notes').tap();
  await t('The exact result was not confirmed. Keep this intention and check again.').waitFor();assert.equal(await b('Apply completion for Read notes').count(),0);
  await b('Check live task Read notes').tap();await b('Apply completion for Read notes').waitFor();
  assert.equal(writes.length,0);await page.screenshot({path:out+'/review-status-'+width+'.png'});
  await b('Apply completion for Read notes').tap();await t('The exact result was not confirmed. Keep this intention and check again.').waitFor();
  assert.equal(writes.length,1);assert.equal((await read(queue(A))).items.find(i=>i.request.source.title==='Read notes').stage,'uncertain');
  const firstId=writes[0].request_id;await page.reload();await b('Check live task Read notes').waitFor({timeout:60000});
  await b('Check live task Read notes').tap();await t('The exact task update was confirmed in your account. Refreshing Agenda.').waitFor();
  assert.equal(writes.length,1);assert.equal((await read(queue(A))).items.some(i=>i.request.request_id===firstId),false);
  await b('Check live task Peer changed').tap();await t('The saved task changed since you were offline. This intention cannot overwrite it. Check Agenda.').waitFor();
  assert.equal(await b('Apply completion for Peer changed').count(),0);await b('Discard intention for Peer changed').tap();
  await panel.getByText('Complete: Peer changed',{exact:true}).waitFor({state:'hidden'});assert.equal(writes.length,1);
  await b('Check live task Practice done').tap();await b('Apply undo for Practice done').tap();
  await t('The exact result was not confirmed. Keep this intention and check again.').waitFor();
  const undo=(await read(queue(A))).items.find(i=>i.request.source.title==='Practice done').request;
  assert.equal(writes.length,1);assert.equal(rows.find(r=>r.title==='Practice done').status,'done');
  await b('Check live task Practice done').tap();await b('Apply undo for Practice done').tap();
  await panel.getByText('Undo: Practice done',{exact:true}).waitFor({state:'hidden'});
  assert.equal(writes.length,2);assert.deepEqual(writes[1],undo);assert.equal(rows.find(r=>r.title==='Practice done').status,'pending');
  await b('Check live task Race changed').tap();await b('Apply completion for Race changed').waitFor();
  rows.find(r=>r.title==='Race changed').occurrence_revision=id(revision++);
  await b('Apply completion for Race changed').tap();
  await panel.getByText('Complete: Race changed',{exact:true}).waitFor({state:'hidden'});
  assert.equal(writes.length,2);assert.equal(rows.find(r=>r.title==='Race changed').status,'pending');
  assert.equal([...receipts.values()].find(r=>r.request.source.title==='Race changed').outcome,'changed');
  await b('Check live task Close later').tap();await b('Apply completion for Close later').tap();
  await t('The exact result was not confirmed. Keep this intention and check again.').waitFor();
  const closing=(await read(queue(A))).items.find(i=>i.request.source.title==='Close later').request;
  await b('Close exact request for Close later').tap();await panel.getByText('Complete: Close later',{exact:true}).waitFor({state:'hidden'});
  assert.equal(receipts.get(closing.request_id).outcome,'cancelled');assert.equal(writes.length,2);assert.equal(await raw(queue(A)),null);
  assert.equal(rows.find(r=>r.title==='Close later').status,'pending');
  await b('Home').tap();await page.evaluate(()=>location.hash='#/agenda');
  const readRow=page.getByRole('checkbox',{name:/Read notes/}),undoRow=page.getByRole('checkbox',{name:/Practice done/});
  await readRow.waitFor();await page.waitForFunction(()=>Array.from(document.querySelectorAll('[role="checkbox"]')).some(e=>e.getAttribute('aria-label')?.includes('Read notes')&&e.getAttribute('aria-checked')==='true'));
  assert.equal(await undoRow.getAttribute('aria-checked'),'false');
  assert.deepEqual(errors,[]);
  console.log('Offline checks '+width+'px: real cache/cold restart, local-only queue, reconnect review, foreign receipt refusal, committed/lost and before-commit retry, stale peer, exact cancel and account isolation PASS');
 }catch(e){console.error(await page.locator('body').innerText().catch(()=>''));await page.screenshot({path:out+'/offline-status-fail-'+width+'.png'}).catch(()=>{});throw e;}
 finally{await ctx.close();}
}
(async()=>{const browser=await chromium.launch({headless:true});try{for(const[w,h]of[[320,700],[390,844],[430,900]])await check(browser,w,h);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
