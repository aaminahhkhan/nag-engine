const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-pacing-real',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);
assert(Number.isFinite(+clock));const day=clock.toISOString().slice(0,10);
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],bad=[],external=[],writes=[],reads=[];
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),tab=n=>page.getByRole('tab',{name:n,exact:true}),panel=()=>page.getByTestId('task-plan-advice'),batch=()=>page.getByTestId('chat-task-batch'),dialog=()=>page.getByRole('dialog');
 const send=async value=>{await f('Message X').fill(value);await b('Send message').tap()};
 const snap=async name=>{assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
 const authOwner=()=>page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
 const pacing=owner=>'@lifequest/plan-advice-pacing/v1/'+owner,parked=owner=>'@lifequest/offline-agenda-draft/v1/'+owner;
 const read=k=>page.evaluate(k=>localStorage.getItem(k),k);
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();await b('Agenda').tap();await page.getByRole('checkbox',{name:/Advice pending/}).waitFor();await b('← Home').tap();await b('Chat with X').tap();await f('Message X').waitFor();};
 const verifyNoHeavy=async()=>assert.equal(await panel().getByText(/previous seven closed days/).count(),0);
 const progressReads=()=>reads.filter(r=>r.rpc==='progress_history_snapshot').length;
 await ctx.route('**/*',async route=>{const u=new URL(route.request().url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
  if(u.pathname.includes('/rpc/')){
   const rpc=u.pathname.split('/').at(-1),args=route.request().postDataJSON();
   if(['save_reviewed_task_creation','create_chat_task_batch','complete_occurrence','uncomplete_occurrence','x_rewards_action'].includes(rpc))writes.push({rpc,args});
   if(['chat_saved_task_lookup','progress_history_snapshot'].includes(rpc))reads.push({rpc,args});
  }return route.continue().catch(()=>{});
 });
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(new URL(r.url()).origin===fixture&&r.status()>=400)bad.push([r.url(),r.status()]);});
 let step='first account';
 try{
  await page.clock.install({time:clock});await page.goto(site);await login('advice@example.invalid','Advice Rowan');const owner=await authOwner();
  const openHeavy=async()=>{await send('Add tasks: QA one small step for 15 minutes; QA another small step for 15 minutes');await batch().waitFor();await batch().getByRole('button',{name:'Add 2 selected tasks',exact:true}).tap();await batch().getByRole('button',{name:'Keep and add selected tasks',exact:true}).waitFor();await panel().getByText(/checked off 7 across the previous seven closed days/).waitFor();};
  step='discard does not acknowledge heavy-day advice';
  await openHeavy();assert.equal(await read(pacing(owner)),null);assert.equal(writes.length,0);await batch().getByRole('button',{name:'Discard task review',exact:true}).tap();await batch().waitFor({state:'detached'});assert.equal(await read(pacing(owner)),null);
  step='explicit Keep records only owner and day, exact canonical save';
  await openHeavy();assert.equal(await read(pacing(owner)),null);await batch().getByRole('button',{name:'Keep and add selected tasks',exact:true}).tap();await batch().waitFor({state:'detached'});
  assert.equal(writes.length,1);assert.deepEqual(JSON.parse(await read(pacing(owner))),{version:1,owner,days:[day]});
  const receipt=await read(pacing(owner));assert(!receipt.includes('task')&&!receipt.includes('minutes'));
  step='manual Add does not automatically repeat acknowledged C3';const priorWeekReads=progressReads();
  await b('Agenda').tap();await page.getByRole('checkbox',{name:/QA one small step/}).waitFor();
  await b('Add task').first().tap();await dialog().waitFor();await f('Task title').fill('Paced ordinary');await f('Work time in minutes').fill('15');await dialog().getByRole('button',{name:'Add task',exact:true}).tap();await dialog().waitFor({state:'detached'});await page.getByRole('checkbox',{name:/Paced ordinary/}).waitFor();
  assert.equal(writes.length,2);assert.equal(await read(pacing(owner)),receipt);assert.equal(progressReads(),priorWeekReads,'Acknowledged day must not reread the weekly snapshot on ordinary Add');
  step='persisted acknowledgement survives genuine cold reload, still user controlled';
  await page.reload();await page.getByRole('checkbox',{name:/Paced ordinary/}).waitFor();await b('← Home').tap();await b('Chat with X').tap();
  await send('Add: Pace another small task');await f('Draft task title').waitFor();await f('Draft task minutes').fill('10');await b('Add to Agenda').tap();await f('Draft task title').waitFor({state:'detached'});assert.equal(writes.length,3);
  assert.equal(await read(pacing(owner)),receipt);assert.equal(progressReads(),priorWeekReads,'Cold ordinary Add preserves the once-daily query pacing');
  step='explicit check can still show the current heavy day without a write';
  await send('Add: QA explicit view');await f('Draft task title').waitFor();await f('Draft task minutes').fill('20');
  await panel().getByRole('button',{name:'Check plan with X',exact:true}).tap();await panel().getByText(/previous seven closed days/).waitFor();await b('Keep and add to Agenda').waitFor();assert.equal(writes.length,3);assert.equal(progressReads(),priorWeekReads+1,'User-requested check refreshes the comparison');
  await b('Discard draft').tap();await f('Draft task title').waitFor({state:'detached'});assert.equal(await read(pacing(owner)),receipt);
  step='C2 repeated skipped history is not suppressed by C3 receipt';
  await send('Add: Write report');await f('Draft task minutes').fill('120');await b('Add to Agenda').tap();await b('Keep and add to Agenda').waitFor();await panel().getByText(/2 recent comparable entries/).waitFor();await verifyNoHeavy();assert.equal(writes.length,3);await b('Keep and add to Agenda').scrollIntoViewIfNeeded();await snap('repeated-history');await b('Discard draft').tap();await f('Draft task title').waitFor({state:'detached'});
  step='park on device only; later connected import reviews the exact draft before mutation';
  await send('Add: Write report');await f('Draft task minutes').fill('120');const priorReads=reads.length;
  await b('Keep draft on device').tap();await t(/Kept your tasks on this device/).waitFor();assert.equal(writes.length,3);assert.equal(reads.length,priorReads);
  const local=JSON.parse(await read(parked(owner)));assert.equal(local.stage,'draft');assert.equal(local.batch.rows[0].durationMinutes,120);
  await b('Quick actions').tap();await tab('Tasks').tap();await b('Open saved task drafts').tap();await page.getByTestId('offline-agenda').waitFor();await f('Task 1 title').waitFor();assert.equal(await f('Task 1 title').inputValue(),'Write report');
  await page.reload();await page.getByTestId('offline-agenda').waitFor();await f('Task 1 title').waitFor();assert.equal(await f('Task 1 minutes').inputValue(),'120');
  await b('Review and add selected tasks').tap();await b('Keep and add selected tasks').waitFor();await panel().getByText(/2 recent comparable entries/).waitFor();await verifyNoHeavy();assert.equal(writes.length,3);assert.deepEqual(JSON.parse(await read(parked(owner))),local);
  await b('Keep and add selected tasks').scrollIntoViewIfNeeded();await snap('offline-checked-draft');
  if(w===430){
   // Peer changes the stored parked draft while the exact review is visible.
   // The old acknowledgement cannot send it or overwrite the new bytes.
   const url=site+'pacing-peer.html';await ctx.route(url,r=>r.fulfill({contentType:'text/html',body:'<title>Verified peer</title>'}));
   const peer=await ctx.newPage();await peer.goto(url);await peer.evaluate(k=>{const v=JSON.parse(localStorage.getItem(k));v.batch.rows[0].durationMinutes=90;localStorage.setItem(k,JSON.stringify(v));},parked(owner));
   await f('Task 1 title').waitFor({state:'hidden'});assert.equal(await b('Keep and add selected tasks').count(),0);assert.equal(writes.length,3);await b('Reload task drafts').tap();await f('Task 1 title').waitFor();assert.equal(await f('Task 1 minutes').inputValue(),'90');await peer.close();
   await b('Review and add selected tasks').tap();await b('Keep and add selected tasks').waitFor();await panel().getByText(/2 recent comparable entries/).waitFor();
  }
  await b('Keep and add selected tasks').tap();await t('Tasks confirmed in Agenda. No reminders were created.').waitFor();
  assert.equal(writes.length,4);assert.equal(writes[3].args.p_rows[0].durationMinutes,w===430?90:120);assert.equal(await read(parked(owner)),null);assert.equal(await read(pacing(owner)),receipt);
  step='separate owner with identical baseline receives independent warning';
  await b('Home').tap();await t('0 Coins').waitFor();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();
  await login('advice-other@example.invalid','Advice Willow');const other=await authOwner();assert.notEqual(owner,other);assert.equal(await read(pacing(other)),null);
  await openHeavy();assert.equal(await read(pacing(other)),null);assert.equal(await read(pacing(owner)),receipt);assert.equal(writes.length,4);
  await batch().getByRole('button',{name:'Discard task review',exact:true}).tap();await batch().waitFor({state:'detached'});
  if(w===430){
   step='unreadable technical receipt is preserved and does not block a reviewed save';
   await page.evaluate(k=>localStorage.setItem(k,'{corrupted pacing receipt'),pacing(other));
   await openHeavy();assert.equal(await read(pacing(other)),'{corrupted pacing receipt');assert.equal(writes.length,4);
   await batch().getByRole('button',{name:'Keep and add selected tasks',exact:true}).tap();await batch().waitFor({state:'detached'});
   assert.equal(writes.length,5);assert.equal(writes[4].args.p_expected_owner,other);assert.equal(await read(pacing(other)),'{corrupted pacing receipt');assert.equal(await read(pacing(owner)),receipt);
  }
  assert.deepEqual(bad,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log(w+'px real daily advice pacing: discard/no receipt, explicit keep, cold reload, explicit reread, repeated C2, parked draft exact import, separate owner and stale peer PASS');
 }catch(e){console.error('Failed stage',step,await page.locator('body').innerText().catch(()=>''),JSON.stringify({bad,errors,external,writes,reads}));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
