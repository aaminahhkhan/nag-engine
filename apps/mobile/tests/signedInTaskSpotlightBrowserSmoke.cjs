const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-task-spotlight-shots';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);
fs.mkdirSync(out,{recursive:true});assert(Number.isFinite(+clock));
(async()=>{
 const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference',timezoneId:w===430?'Asia/Karachi':'UTC'}),page=await ctx.newPage();
 const writes=[],errors=[],external=[];let stage='login';
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),r=n=>page.getByRole('radio',{name:n,exact:true}),panel=page.getByTestId('chat-task-spotlight'),rows=panel.getByTestId('chat-task-spotlight-row'),filter=page.getByTestId('agenda-task-filter'),row=n=>page.getByRole('checkbox',{name:new RegExp(n)});
 const send=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
 const ready=async()=>{await b('Quick actions').tap();await page.getByRole('tab',{name:'Tasks',exact:true}).tap();await b('Find tasks by status or priority').waitFor();await page.waitForFunction(()=>{const q=document.querySelector('[aria-label="Find tasks by status or priority"]');return !!q&&q.getAttribute('aria-disabled')!=='true'});await b('Close quick actions').tap();};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();await b('Chat with X').tap();await ready();};
 const ask=async(text,heading,count)=>{await send(text);await panel.getByRole('heading',{name:heading,exact:true}).waitFor();await panel.getByText(count+' matching task'+(count===1?'':'s'),{exact:true}).waitFor();assert.equal(await rows.count(),Math.min(4,count));assert.equal(await b('Ask local AI').count(),0);};
 const close=async()=>{await panel.getByRole('button',{name:'Close task spotlight'}).tap();await panel.waitFor({state:'hidden'});};
 const open=async(label,count)=>{await panel.getByRole('button',{name:'Open these in Agenda'}).tap();await filter.waitFor();await filter.getByText(label,{exact:true}).waitFor();await t('Showing '+count+' of 8 tasks').waitFor();assert.equal(await page.getByRole('tab',{name:'Today',exact:true}).getAttribute('aria-selected'),'true');};
 const back=async()=>{await b('← Chat').tap();await f('Message X').waitFor();await ready();};
 await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
  if(/\/rpc\/(create_task|save_reviewed_task_creation|create_chat_task_batch|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|delete_task)/.test(u.pathname)||['PATCH','DELETE'].includes(req.method()))writes.push({path:u.pathname,body:req.postDataJSON()});
  return route.continue();});
 try{
  await page.goto(site);await login('agenda@example.invalid','Agenda Birch');
  stage='discoverable task action fills an example without submitting';
  await b('Quick actions').tap();await page.getByRole('tab',{name:'Tasks',exact:true}).tap();await b('Find tasks by status or priority').tap();
  assert.equal(await f('Message X').inputValue(),'Show important tasks today');assert.equal(await panel.count(),0);assert.deepEqual(writes,[]);await f('Message X').fill('');
  stage='important exact saved rows, duplicate titles and a single route action';
  await ask('Which important tasks do I have left today?','Important tasks left',3);
  await panel.getByText('Spotlight prepare Grade 10',{exact:true}).waitFor();
  for(const name of ['Spotlight review notes · entry 1','Spotlight review notes · entry 2'])await panel.getByText(name,{exact:true}).waitFor();
  for(const name of ['Spotlight finished test','Spotlight skipped practice','Spotlight submit report','Birch read chapter'])assert.equal(await panel.getByText(name,{exact:true}).count(),0);
  for(const name of ['Open these in Agenda','Close task spotlight']){const target=panel.getByRole('button',{name,exact:true});await target.scrollIntoViewIfNeeded();const box=await target.boundingBox();assert(box&&box.height>=44&&box.width>=44&&box.x>=0&&box.x+box.width<=w,JSON.stringify(box));}
  await panel.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/spotlight-important-'+w+'.png'});
  assert.deepEqual(writes,[]);
  await f('Message X').fill('An unsent thought');await panel.getByRole('button',{name:'Open these in Agenda'}).tap();await t('You still have an unsent message. Send it or clear it before opening Agenda.').waitFor();assert.equal(await f('Message X').inputValue(),'An unsent thought');await panel.waitFor();await f('Message X').fill('');
  await open('Open · Important',3);await row('Spotlight prepare Grade 10').waitFor();assert.equal(await row('Spotlight review notes').count(),2);for(const name of ['Spotlight review notes · entry 1','Spotlight review notes · entry 2'])await row(name).waitFor();assert.equal(await row('Spotlight finished test').count(),0);assert.equal(await row('Spotlight skipped practice').count(),0);
  await t('1 of 7 done').waitFor();await filter.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/spotlight-agenda-'+w+'.png'});
  await b('Filter & find').tap();assert.equal(await r('Show open tasks').getAttribute('aria-checked'),'true');await b('Filter by effort and time').tap();assert.equal(await r('Filter important').getAttribute('aria-checked'),'true');
  await b('Clear task filters').tap();await filter.getByText('All 8 tasks',{exact:true}).waitFor();await row('Spotlight finished test').waitFor();await row('Spotlight skipped practice').waitFor();assert.deepEqual(writes,[]);await back();
  stage='completed/skipped/effort/estimate/details are exact, no recommendation or write';
  await ask('Which tasks did I finish today?','Completed tasks',1);await panel.getByText('Spotlight finished test',{exact:true}).waitFor();await open('Done tasks',1);await row('Spotlight finished test').waitFor();assert.equal(await row('Spotlight finished test').getAttribute('aria-checked'),'true');await back();
  await ask('Show skipped tasks today','Skipped tasks',1);await panel.getByText('Spotlight skipped practice',{exact:true}).waitFor();await open('Skipped tasks',1);await row('Spotlight skipped practice').waitFor();assert.equal(await row('Spotlight skipped practice').isEnabled(),false);await back();
  await ask('Show light-effort tasks today','Light-effort tasks',3);await panel.getByText('Spotlight print worksheets',{exact:true}).waitFor();await close();
  await ask('Show short tasks today','Short tasks',3);await panel.getByText('Birch chat check',{exact:true}).waitFor();await close();
  await ask('Which tasks need details today?','Tasks needing details',1);await panel.getByText(/Spotlight review notes · entry [12]/).waitFor();await panel.getByText(/No estimate/).waitFor();await close();
  await ask('Show open tasks today','Open tasks',6);await panel.getByText('2 more in Agenda.',{exact:true}).waitFor();await send('Hello X');await panel.waitFor({state:'hidden'});assert.deepEqual(writes,[]);
  stage='an open task draft is not displaced by a read-only query';
  await send('Add: Spotlight unsaved draft');await f('Draft task title').waitFor();assert.equal(await f('Draft task title').inputValue(),'Spotlight unsaved draft');
  await send('Show important tasks today');await t('Finish or close the current review first. Your saved tasks stayed as they were.').waitFor();
  assert.equal(await panel.count(),0);assert.equal(await f('Draft task title').inputValue(),'Spotlight unsaved draft');await b('Discard draft').tap();await f('Draft task title').waitFor({state:'hidden'});assert.deepEqual(writes,[]);
  stage='explicit ordinary check and undo update the exact filtered list';
  await ask('Show important tasks today','Important tasks left',3);await open('Open · Important',3);await row('Spotlight review notes · entry 1').tap();await t('Showing 2 of 8 tasks').waitFor();assert.equal(await row('Spotlight review notes · entry 1').count(),0);await row('Spotlight review notes · entry 2').waitFor();assert.equal(writes.length,1);await back();
  await ask('Show completed tasks','Completed tasks',2);await panel.getByText('Spotlight review notes · entry 1',{exact:true}).waitFor();assert.equal(await panel.getByText('Spotlight review notes · entry 2',{exact:true}).count(),0);await open('Done tasks',2);await row('Spotlight review notes · entry 1').tap();await t('Showing 1 of 8 tasks').waitFor();assert.equal(writes.length,2);assert.match(writes[0].path,/complete_occurrence$/);assert.match(writes[1].path,/uncomplete_occurrence$/);assert.equal(writes[0].body.p_occurrence_id??writes[0].body.occurrence_id,writes[1].body.p_occurrence_id??writes[1].body.occurrence_id);await back();
  stage='unrelated routes and ordinary Agenda entry do not inherit the filter';
  await ask('Show important tasks today','Important tasks left',3);await b('Home').tap();await b('Agenda').tap();await filter.getByText('All 8 tasks',{exact:true}).waitFor();await row('Spotlight finished test').waitFor();await b('← Home').tap();await b('Chat with X').tap();await ready();assert.equal(await panel.count(),0);
  if(w===430){
   stage='account switch and true empty result';
   await ask('Show important tasks today','Important tasks left',3);await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');
   await ask('Show completed tasks today','Completed tasks',0);await panel.getByText(/No matching saved tasks/).waitFor();assert.equal(await page.getByText(/Spotlight prepare Grade 10/).count(),0);
   await panel.getByRole('button',{name:'Open these in Agenda'}).tap();await filter.getByText('Done tasks',{exact:true}).waitFor();await t('Showing 0 of 1 tasks').waitFor();await t('No matching tasks').waitFor();await b('Clear task filters').tap();await row('River private task').waitFor();
   stage='a profile-day rollover invalidates the live read-only panel';
   await b('← Chat').tap();await ready();await ask('Show open tasks today','Open tasks',1);await panel.getByText('River private task',{exact:true}).waitFor();
   await page.clock.setSystemTime(new Date('2026-12-24T00:01:00Z'));await page.clock.fastForward(61_000);await panel.waitFor({state:'hidden'});assert.equal(await b('Open these in Agenda').count(),0);
  }
  assert.equal(writes.length,2);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log('PASS '+w+' exact current task spotlight, duplicate/result limits, real filtered Agenda, explicit check/undo only, reset/other owner and no AI/network');
 }catch(e){console.error('FAILED',stage,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-5000),{writes,errors,external});await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
 finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
