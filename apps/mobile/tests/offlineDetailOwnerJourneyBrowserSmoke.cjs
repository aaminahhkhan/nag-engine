const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-offline-detail-owner';
const fixture='http://127.0.0.1:18765',email='returning@example.invalid',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844;
const fixedClock=process.env.LIFEQUEST_QA_FIXED_NOW;if(!fixedClock)throw Error('Set the same explicit synthetic clock for the fixture and journey');
const baseTime=new Date(fixedClock),today=baseTime.toISOString().slice(0,10);fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference',timezoneId:'UTC'}),page=await ctx.newPage();
 const errors=[],external=[],writes=[],privatePayloads=[],phrase='River private offline memory';let offline=false,drop=false,owner,step='sign-in';
 const b=name=>page.getByRole('button',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),editor=page.getByTestId('reviewed-one-off-editor');
 const auth=async()=>page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))?.[1]||'null'));
 const raw=k=>page.evaluate(k=>localStorage.getItem(k),k);
 const rows=async table=>{const s=await auth();assert(s?.access_token);const res=await fetch(fixture+'/rest/v1/'+table+'?user_id=eq.'+owner,{headers:{apikey:'local-signed-in-fixture-only',Authorization:'Bearer '+s.access_token}});assert(res.ok,table+' '+res.status);return res.json();};
 const shot=async(name)=>{step=name;assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/'+name+'-'+w+'.png'});console.log('PASS',name);};
 const openReview=async()=>{const live=b('Review live edit for River private task').and(page.locator(':not([disabled])'));await live.or(b('Review offline edits')).first().waitFor({timeout:60000});if(await b('Review offline edits').isVisible())await b('Review offline edits').tap();await live.waitFor({timeout:60000});};
 try{
  page.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
   if((req.postData()||'').includes(phrase)||u.href.includes(encodeURIComponent(phrase)))privatePayloads.push(u.pathname);
   if(offline)return route.abort('internetdisconnected');
   const action=req.method()==='POST'&&u.pathname.includes('/rpc/')?u.pathname.split('/').at(-1):'';
   if(/^(create_chat_task_batch|create_task|save_reviewed_task_creation|save_reviewed_one_off_edit|complete_occurrence|review_offline_task_status|x_rewards_action)$/.test(action))writes.push({action,payload:req.postDataJSON()});
   if(action==='save_reviewed_one_off_edit'&&drop){drop=false;const res=await route.fetch();assert(res.ok(),'Fixture must commit before the simulated lost response');const result=await res.json();assert.equal(result.outcome,'saved');return route.abort('failed');}
   return route.continue();
  });
  await page.clock.install({time:baseTime});await page.goto(site);await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Returning River').waitFor();owner=(await auth()).user.id;assert(owner);await b('Agenda').tap();await page.getByRole('checkbox',{name:/River private task/}).waitFor();
  const cache='@lifequest/agenda-readback/v1/'+owner,queue='@lifequest/offline-move-intent/v1/'+owner,pending='@lifequest/one-off-edit-review/v1/'+owner;
  await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)||'null')?.rows.some(r=>r.title==='River private task'&&r.offlineSource),cache);const before=await rows('tasks');assert.equal(before.length,1);assert.equal(before[0].title,'River private task');await shot('01-confirmed-live');
  offline=true;await page.reload();const quick=page.getByTestId('offline-quick-actions');await quick.waitFor({timeout:60000});
  step='first-viewport offline tools';
  for(const name of ['Go to task drafts','Chat with X','Study & project cards']){
   const target=quick.getByRole('button',{name,exact:true}),box=await target.boundingBox();
   assert(box&&box.height>=44&&box.width>=44&&box.x>=0&&box.x+box.width<=w&&box.y>=0&&box.y+box.height<=h,name+' must be visible before scrolling');
   assert.equal(await b(name).count(),1);
  }
  await shot('01-offline-workspace');
  await b('Go to task drafts').tap();
  await page.waitForFunction(()=>{const section=document.querySelector('[data-testid=offline-draft-section]');const button=[...section.querySelectorAll('[role=button]')].find(el=>el.textContent==='New task draft');const r=button?.getBoundingClientRect();return !!r&&r.top>=0&&r.bottom<=innerHeight&&r.height>=44;});
  assert.equal(await raw('@lifequest/offline-agenda-draft/v1/'+owner),null);
  await page.reload();await quick.waitFor({timeout:60000});await b('Chat with X').tap();
  step='private memory stays on this device offline';
  await f('Message X').fill('Remember for personal: '+phrase);await b('Send message').tap();
  const memory=page.getByTestId('memory-note-editor');await memory.waitFor();assert.equal(await f('Memory note').inputValue(),phrase);assert.equal(await page.getByRole('switch',{name:'Let X use this in chat',exact:true}).getAttribute('aria-checked'),'false');
  await b('Save memory').tap();await page.getByTestId('saved-memory-note').getByText(phrase,{exact:true}).waitFor();
  const memoryKey='@lifequest/planner-memory/v1/'+owner,remembered=JSON.parse(await raw(memoryKey));assert.equal(remembered.entries.length,1);assert.equal(remembered.entries[0].text,phrase);assert.equal(remembered.entries[0].useInChat,false);
  await shot('01-offline-memory');await b('Chat').tap();await b('Home').tap();await quick.waitFor();
  await b('Study & project cards').tap();await page.getByTestId('project-card-library').waitFor();await b('Home').tap();await quick.waitFor();
  await b('Record edit note for River private task').waitFor({timeout:60000});await b('Record edit note for River private task').tap();await b('Keep saved date').tap();await b('Change task details').tap();await f('Proposed task title').fill('River revised notes');await f('Proposed work minutes').fill('35');await page.getByRole('radio',{name:'Propose effort 4',exact:true}).tap();await page.getByRole('radio',{name:'Propose important',exact:true}).tap();await shot('02-private-proposal');await b('Record edit note').tap();await t('Edit note saved on this device. The task and its reminders are unchanged.').waitFor();
  const saved=JSON.parse(await raw(queue));assert.deepEqual(saved.items[0].destination,{day:today,clock:null,title:'River revised notes',minutes:35,effort:4,important:true});assert.deepEqual(await rows('tasks'),before);assert.equal(writes.length,0);
  await b('Record completion intention for River private task').tap();await t('Intention recorded on this device. Your saved checkmark, rewards and reminders have not changed.').waitFor();
  if(await b('Go to task drafts').count())await b('Go to task drafts').tap();
  await b('New task draft').tap();await f('Task 1 title').fill('River offline reading draft');await b('Save drafts on this device').tap();await t('Saved on this device. Nothing was sent, scheduled or rewarded.').waitFor();
  const draftKey='@lifequest/offline-agenda-draft/v1/'+owner,checkKey='@lifequest/offline-status-intent/v1/'+owner,localBefore=[await raw(queue),await raw(draftKey),await raw(checkKey)];
  await page.reload();await b('Review live edit for River private task').waitFor({timeout:60000});assert.equal(await b('Review live edit for River private task').isEnabled(),false);assert.equal(await raw(queue),JSON.stringify(saved));await shot('03-offline-restart');
  offline=false;await b('Refresh').tap();
  const mixed=b('Review saved offline work');await mixed.or(b('Review live edit for River private task').and(page.locator(':not([disabled])'))).first().waitFor({timeout:60000});
  if(!await mixed.isVisible())await b('Home').tap();
  await mixed.waitFor();const inbox=page.getByTestId('offline-reconnect-banner');
  await inbox.getByText('1 draft · 1 check intention · 1 edit note',{exact:true}).waitFor();
  assert.equal(await inbox.getByRole('button').count(),1);await shot('03-reconnect-home');
  await mixed.tap();const shortcuts=page.getByTestId('offline-review-shortcuts');await shortcuts.waitFor();await shot('03-reconnect-inbox');
  assert.deepEqual([await raw(queue),await raw(draftKey),await raw(checkKey)],localBefore);assert.equal(writes.length,0);
  await shortcuts.getByRole('button',{name:'Review check intentions',exact:true}).tap();await b('Discard intention for River private task').tap();await page.waitForFunction(k=>localStorage.getItem(k)===null,checkKey);
  await b('Discard offline drafts').tap();await page.waitForFunction(k=>localStorage.getItem(k)===null,draftKey);
  assert.deepEqual(await rows('tasks'),before);assert.equal(writes.length,0);
  await openReview();await b('Review live edit for River private task').tap();await editor.waitFor();await editor.getByRole('textbox',{name:'Task title'}).waitFor();assert.equal(await editor.getByRole('textbox',{name:'Task title'}).inputValue(),'River revised notes');assert.equal(await editor.getByRole('textbox',{name:'Task date'}).inputValue(),today);assert.equal(await editor.getByRole('textbox',{name:'Work time in minutes'}).inputValue(),'35');assert.equal(await editor.getByRole('radio',{name:'Effort 4'}).getAttribute('aria-checked'),'true');assert.equal(await editor.getByRole('checkbox',{name:'Important task'}).getAttribute('aria-checked'),'true');assert.deepEqual(await rows('tasks'),before);await shot('04-live-review');
  drop=true;await editor.getByRole('button',{name:'Save reviewed changes',exact:true}).tap();await editor.getByText(/edit was not confirmed/).waitFor();assert.equal(writes.length,1);assert(await raw(pending));assert(await raw(queue));const after=await rows('tasks');assert.equal(after.length,1);assert.equal(after[0].id,before[0].id);assert.equal(after[0].title,'River revised notes');assert.equal(after[0].duration_min,35);assert.equal(after[0].effort,4);assert.equal(after[0].important,true);await shot('05-saved-response-lost');
  await editor.getByRole('button',{name:'Close',exact:true}).tap();await page.reload();await openReview();await b('Review live edit for River private task').tap();await editor.getByText('Exact saved review',{exact:true}).waitFor();await editor.getByRole('button',{name:'Check or retry exact edit',exact:true}).tap();await editor.waitFor({state:'hidden'});await page.waitForFunction(k=>localStorage.getItem(k)===null,queue);assert.equal(await raw(pending),null);assert.deepEqual(await rows('tasks'),after);assert.equal(writes.length,1);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(privatePayloads,[]);assert.deepEqual(JSON.parse(await raw(memoryKey)),remembered);await shot('06-exact-recovery');console.log('OFFLINE DETAIL OWNER JOURNEY PASS: one actual fixture edit, cold offline/reconnect, exact lost-response recovery, no duplicate writes');
 }catch(e){console.error('OFFLINE DETAIL OWNER FAIL',step,await page.locator('body').innerText().catch(()=>''),JSON.stringify({errors,external,writes,privatePayloads}));await page.screenshot({path:out+'/failure.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
