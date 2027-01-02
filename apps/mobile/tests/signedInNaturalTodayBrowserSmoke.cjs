const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-natural-today',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);
fs.mkdirSync(out,{recursive:true});assert(Number.isFinite(+clock));
(async()=>{
 const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference',timezoneId:w===430?'Asia/Karachi':'UTC'}),page=await ctx.newPage();
 const writes=[],errors=[],external=[];let stage='sign in',failAgenda=false,failed=0;
 const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true});
 const panel=page.getByTestId('chat-task-spotlight'),rows=panel.getByTestId('chat-task-spotlight-row'),filter=page.getByTestId('agenda-task-filter'),list=page.locator('[data-testid^="agenda-task-row-"]'),more=page.getByTestId('large-agenda-rows');
 const snap=async name=>{assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
 const send=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
 const ready=async()=>{await b('Quick actions').tap();await page.getByRole('tab',{name:'Tasks',exact:true}).tap();await b('Find tasks by status or priority').waitFor();await page.waitForFunction(()=>{const q=document.querySelector('[aria-label="Find tasks by status or priority"]');return !!q&&q.getAttribute('aria-disabled')!=='true';});await b('Close quick actions').tap();};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();await b('Chat with X').tap();await ready();};
 const ask=async(text,heading,count)=>{await send(text);await panel.getByRole('heading',{name:heading,exact:true}).waitFor();await panel.getByText(count+' matching task'+(count===1?'':'s'),{exact:true}).waitFor();assert.equal(await rows.count(),Math.min(count,4));assert.equal(await b('Ask local AI').count(),0);};
 const close=async()=>{await b('Close task spotlight').tap();await panel.waitFor({state:'hidden'});};
 const returnToChat=async()=>{await b('← Chat').tap();await f('Message X').waitFor();await ready();};
 const countText='1 done, 111 left, 1 skipped in today’s saved task list.';
 try{
  await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
   const action=u.pathname.split('/rpc/')[1];
   if(action&&/(complete_occurrence|uncomplete_occurrence|create.*task|save_reviewed_task|move.*task|archive.*task|delete.*task|adjust_trust|award|purchase|claim_reward)/.test(action)||['PATCH','DELETE'].includes(req.method()))writes.push(action||u.pathname);
   if(failAgenda&&u.pathname.endsWith('/rest/v1/task_occurrences')){failed++;return route.fulfill({status:503,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'},json:{message:'Fictional Agenda unavailable'}});}
   return route.continue();
  });
  await page.goto(site);await login('agenda@example.invalid','Agenda Birch');
  stage='natural pending question and exact high-volume count';
  await send('Hello X');await t('Hello X').waitFor();
  await ask('What is still pending today?','Open tasks',111);
  await t('You have 111 unchecked tasks in today’s Agenda. Here are the first few.').waitFor();
  await panel.getByText('107 more in Agenda.',{exact:true}).waitFor();
  for(const name of ['Spotlight review notes · entry 1','Spotlight review notes · entry 2'])await panel.getByText(name,{exact:true}).waitFor();
  for(const name of ['Spotlight finished test','Spotlight skipped practice','Birch read chapter','River private task'])assert.equal(await panel.getByText(name,{exact:true}).count(),0);
  for(const name of ['Open these in Agenda','Close task spotlight']){const target=panel.getByRole('button',{name,exact:true});await target.scrollIntoViewIfNeeded();const box=await target.boundingBox();assert(box&&box.height>=44&&box.width>=44&&box.x>=0&&box.x+box.width<=w,JSON.stringify(box));}
  await panel.getByRole('heading',{name:'Open tasks'}).scrollIntoViewIfNeeded();
  const primary=await b('Open these in Agenda').boundingBox(),feedBox=await page.getByTestId('chat-conversation-feed').boundingBox();
  assert(primary&&feedBox&&primary.y>=feedBox.y&&primary.y+primary.height<=feedBox.y+feedBox.height,'Primary action is fully visible from the result heading without scrolling the preview');
  await snap('pending');
  stage='full canonical Agenda, not just preview';
  await b('Open these in Agenda').tap();await filter.getByText('Open tasks',{exact:true}).waitFor();await t('Showing 111 of 113 tasks').waitFor();
  await more.getByText('Showing 40 of 111 matching entries',{exact:true}).waitFor();assert.equal(await list.count(),40);
  await more.getByRole('button',{name:'Show 40 more entries'}).tap();await more.getByText('Showing 80 of 111 matching entries',{exact:true}).waitFor();assert.equal(await list.count(),80);
  await more.getByRole('button',{name:'Show 31 more entries'}).tap();await page.waitForFunction(()=>document.querySelectorAll('[data-testid^="agenda-task-row-"]').length===111);
  assert.equal(await list.count(),111);assert.equal(await page.getByRole('checkbox',{name:/Spotlight (finished test|skipped practice)/}).count(),0);
  await b('Filter & find').tap();await b('Find tasks').tap();await f("Search today's tasks").fill('Dense current task 105');await page.getByRole('checkbox',{name:/Dense current task 105/}).waitFor();assert.equal(await list.count(),1);await t('Showing 1 of 113 tasks').waitFor();await snap('last-saved');assert.deepEqual(writes,[]);
  await returnToChat();
  stage='count-only answer, exact completed and skipped lists';
  await send('How many tasks are still pending today?');await t(countText).waitFor();assert.equal(await panel.count(),0);await snap('count');
  await send('What’s left today?');await page.getByText(/1 done, 111 left, 1 skipped\. Here’s what’s on your task list:/).waitFor();
  await page.getByText(/108 more in Agenda\./).waitFor();assert.equal(await panel.count(),0);await snap('legacy-summary');
  await ask('What have I checked off today?','Completed tasks',1);await panel.getByText('Spotlight finished test',{exact:true}).waitFor();await t('One task is marked done today. Here it is.').waitFor();await close();
  await ask('What did I skip today?','Skipped tasks',1);await panel.getByText('Spotlight skipped practice',{exact:true}).waitFor();await t('One task is marked skipped today. Here it is.').waitFor();await close();
  await ask("X, what's left on my agenda today please?",'Open tasks',111);await close();
  if(w===320){
   stage='count read during an exact unsaved draft';
   await send('Add: A draft I have not saved');await f('Draft task title').waitFor();
   const priorCount=await t(countText).count();await send('How many pending tasks do I still have today?');await t(countText).nth(priorCount).waitFor();assert.equal(await f('Draft task title').inputValue(),'A draft I have not saved');
   assert.equal(await panel.count(),0);await b('Discard draft').tap();await f('Draft task title').waitFor({state:'hidden'});assert.deepEqual(writes,[]);
  }
  if(w===390){
   stage='unavailable source is not an empty list';
   failAgenda=true;await b('Home').tap();await page.reload();const offline=page.getByTestId('offline-agenda');await offline.waitFor({timeout:30000});assert(failed>0);await b('Chat with X').tap();await f('Message X').waitFor();
   await send('What is still pending today?');await t('I can’t verify your saved Agenda right now. Refresh it and ask again. Nothing changed.').waitFor();assert.equal(await panel.count(),0);
   await send('How many tasks are still pending today?');await t('I can’t see your complete Agenda right now. Refresh it and ask me again.').waitFor();assert.equal(await t(countText).count(),0);await snap('unavailable');
   failAgenda=false;await b('Home').tap();await b('Refresh').tap();await offline.waitFor({state:'hidden',timeout:30000});await b('Chat with X').tap();await ready();await ask('What is still pending today?','Open tasks',111);await close();
  }
  if(w===430){
   stage='account switch and true empty result followed by profile-day rollover';
   await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');
   await ask('What have I checked off today?','Completed tasks',0);await t('No tasks are marked done in today’s Agenda.').waitFor();assert.equal(await page.getByText(/Spotlight review notes/).count(),0);await snap('empty');await close();
   await send('How many tasks are still pending today?');await t('0 done, 1 left, 0 skipped in today’s saved task list.').waitFor();assert.equal(await t(countText).count(),0);
   await ask("What haven't I done today?",'Open tasks',1);await panel.getByText('River private task',{exact:true}).waitFor();
   await page.clock.setSystemTime(new Date('2026-12-24T00:01:00Z'));await page.clock.fastForward(61_000);await panel.waitFor({state:'hidden'});assert.equal(await b('Open these in Agenda').count(),0);
  }
  assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log(w+'px natural today read: 113 actual saved rows, 111 open, exact duplicates, full 40/80/111 navigation, count/completed/skipped, no task/reward writes PASS');
 }catch(e){console.error('Natural today failure',w,stage,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-5000),{writes,errors,external,failed});await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
