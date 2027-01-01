const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-today-followup';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?640:w===430?900:w===360?780:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),dense=process.env.LIFEQUEST_QA_DENSE_AGENDA==='today',baseline=process.env.LIFEQUEST_QA_TODAY_FOLLOWUP_BASELINE==='1',count=dense?111:6,total=count+2;
fs.mkdirSync(out,{recursive:true});assert(Number.isFinite(+clock));
(async()=>{
 const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference',timezoneId:w===430||w===360?'Asia/Karachi':'UTC'}),page=await ctx.newPage();
 const writes=[],errors=[],external=[];let stage='login',headers,peerChanged=false,invalidRow=false,hold=false,unblock,held;
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),panel=page.getByTestId('chat-task-spotlight'),rows=panel.getByTestId('chat-task-spotlight-row'),filter=page.getByTestId('agenda-task-filter');
 const send=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
 const ready=async()=>{await b('Quick actions').tap();await page.getByRole('tab',{name:'Tasks',exact:true}).tap();await b('Find tasks by status or priority').waitFor();await page.waitForFunction(()=>document.querySelector('[aria-label="Find tasks by status or priority"]')?.getAttribute('aria-disabled')!=='true');await b('Close quick actions').tap();};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();await b('Chat with X').tap();await ready();};
 const countText='1 done, '+count+' left, 1 skipped in today’s saved task list.';
 const askCount=async question=>{const n=await t(countText).count();await send(question);await t(countText).nth(n).waitFor();};
 const ask=async(text,heading,n)=>{await send(text);await panel.getByRole('heading',{name:heading,exact:true}).waitFor();await panel.getByText(n+' matching task'+(n===1?'':'s'),{exact:true}).waitFor();assert.equal(await rows.count(),Math.min(4,n));assert.equal(await b('Ask local AI').count(),0);};
 const close=async()=>{await b('Close task spotlight').tap();await panel.waitFor({state:'hidden'});};
 const open=async(label,n)=>{await b('Open these in Agenda').tap();await filter.getByText(label,{exact:true}).waitFor();await t('Showing '+n+' of '+total+' tasks').waitFor();};
 const back=async()=>{await b('← Chat').tap();await f('Message X').waitFor();await ready();};
 const snap=async file=>{assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:out+'/'+file+'-'+w+'.png'});};
 const changePeer=async(action,id)=>{const res=await ctx.request.post(fixture+'/rest/v1/rpc/'+action,{headers:{Authorization:headers.authorization,apikey:headers.apikey,'Content-Type':'application/json'},data:{p_occurrence_id:id,p_client_event_id:crypto.randomUUID()}});assert.equal(res.status(),200,await res.text());};
 await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
  if(req.headers().authorization)headers=await req.allHeaders();
  const action=u.pathname.split('/rpc/')[1];
  if(action&&/(complete_occurrence|uncomplete_occurrence|create.*task|save_reviewed_task|move.*task|archive.*task|delete.*task|adjust_trust|award|purchase|claim_reward)/.test(action)||['PATCH','DELETE'].includes(req.method()))writes.push(u.pathname);
  if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')?.startsWith('eq.')&&stage==='foreign occurrence'&&!invalidRow){
   invalidRow=true;const response=await route.fetch(),data=await response.json();data[0].user_id=crypto.randomUUID();return route.fulfill({response,json:data});
  }
  if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')?.startsWith('eq.')&&stage==='hold read'&&!hold){
   hold=true;held?.();await new Promise(resolve=>unblock=resolve);return route.continue().catch(()=>{});
  }
  return route.continue();
 });
 try{
  await page.goto(site);await login('agenda@example.invalid','Agenda Birch');
  stage='completed count and natural reference';
  await askCount('How many completed tasks are there today?');
  if(baseline){
   const fallback=page.getByText(/I didn’t quite get that|Hmm, I’m not sure what you mean|I don’t want to guess and get it wrong/);
   let n=await fallback.count();await send('Which ones?');await fallback.nth(n).waitFor();assert.equal(await panel.count(),0);await snap('before-count');
   await send('What’s left today?');await page.getByText(/Here’s what’s on your task list:/).waitFor();n=await fallback.count();await send('Show me the rest');await fallback.nth(n).waitFor();assert.equal(await panel.count(),0);await snap('before-rest');console.log('BASELINE reproduced no contextual list '+w);return;
  }
  await ask('Which ones?','Completed tasks',1);await panel.getByText('Spotlight finished test',{exact:true}).waitFor();await panel.getByRole('heading').scrollIntoViewIfNeeded();await snap('completed-followup');await open('Done tasks',1);await page.getByRole('checkbox',{name:/Spotlight finished test/}).waitFor();await back();
  stage='compact plan and rest of exact tasks';
  await send('What’s left today?');await page.getByText(/Here’s what’s on your task list:/).waitFor();
  await ask('Show me the rest','Open tasks',count);await panel.getByText((count-4)+' more in Agenda.',{exact:true}).waitFor();for(const name of ['Spotlight review notes · entry 1','Spotlight review notes · entry 2'])await panel.getByText(name,{exact:true}).waitFor();await panel.getByRole('heading').scrollIntoViewIfNeeded();await snap(dense?'dense-followup':'remaining-followup');await open('Open tasks',count);
  if(dense){const more=page.getByTestId('large-agenda-rows');await more.getByText('Showing 40 of 111 matching entries',{exact:true}).waitFor();await more.getByRole('button',{name:'Show 40 more entries'}).tap();await more.getByText('Showing 80 of 111 matching entries',{exact:true}).waitFor();await more.getByRole('button',{name:'Show 31 more entries'}).tap();await page.waitForFunction(()=>document.querySelectorAll('[data-testid^="agenda-task-row-"]').length===111);await snap('dense-agenda');assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS dense 111 of 113 exact saved source');return;}
  await back();
  stage='ambiguous general progress asks clear choice then bare reply';
  await send('How am I doing today?');await page.getByText(/1 done, 6 left, 1 skipped\./).last().waitFor();
  await send('Which ones?');await t('Which list do you mean: tasks left, completed, or skipped?').waitFor();await snap('clarifying');
  await ask('Completed','Completed tasks',1);await panel.getByText('Spotlight finished test',{exact:true}).waitFor();await snap('bare-completed');await close();
  await askCount('How many tasks are still pending today?');await ask('What about the skipped ones?','Skipped tasks',1);await panel.getByText('Spotlight skipped practice',{exact:true}).waitFor();await close();
  stage='unrelated input and generic yes are not confirmations';
  await askCount('How many tasks are still pending today?');await send('Hello X');await t('Hello X').waitFor();await send('Which ones?');await page.waitForTimeout(500);assert.equal(await panel.count(),0);
  await askCount('How many tasks are still pending today?');await send('yes');await page.waitForTimeout(400);assert.equal(await panel.count(),0);assert.deepEqual(writes,[]);
  if(w===320){
   stage='one requested list replaces the optional free-time choice';
   await send('I have 25 minutes free');const choice=page.getByTestId('chat-free-time-choice');await choice.waitFor();
   await askCount('How many tasks are still pending today?');await choice.waitFor();
   await ask('Which ones?','Open tasks',6);assert.equal(await choice.count(),0,'Only the requested task list should remain');
   await panel.getByRole('heading').scrollIntoViewIfNeeded();await snap('optional-choice-fixed');await panel.getByRole('button',{name:'Close task spotlight'}).scrollIntoViewIfNeeded();await snap('optional-choice-footer-fixed');await close();
   stage='displayed result expires';
   await askCount('How many completed tasks are there today?');await ask('Which ones?','Completed tasks',1);await page.clock.fastForward(121000);await panel.getByText(/unavailable or changing/).waitFor();assert.equal(await b('Open these in Agenda').isEnabled(),false);await snap('expired-panel');await close();
  }
  if(w===390||w===430){
   stage='read exact peer row';assert(headers?.authorization);
   const response=await ctx.request.get(fixture+'/rest/v1/task_occurrences?select=id,task_id,status&occurrence_date=eq.2026-12-23',{headers:{Authorization:headers.authorization,apikey:headers.apikey}});assert(response.ok());const source=(await response.json()).find(r=>r.status==='pending');assert(source);
   if(w===390){
    stage='peer changed before followup';await askCount('How many completed tasks are there today?');await changePeer('complete_occurrence',source.id);peerChanged=true;
    await send('Which ones?');await t('Your saved task list may have changed. Refresh Agenda and ask again. Nothing changed.').waitFor();assert.equal(await panel.count(),0);await snap('peer-refused');
    await changePeer('uncomplete_occurrence',source.id);peerChanged=false;
    // Reload exact source after the peer revision changed even though status was restored.
    await page.reload();await f('Message X').waitFor();await ready();
    stage='foreign occurrence';await askCount('How many completed tasks are there today?');const previous=await t('Your saved task list may have changed. Refresh Agenda and ask again. Nothing changed.').count();await send('Which ones?');await t('Your saved task list may have changed. Refresh Agenda and ask again. Nothing changed.').nth(previous).waitFor();assert(invalidRow);assert.equal(await panel.count(),0);
    stage='hold read';await askCount('How many completed tasks are there today?');const pending=new Promise(resolve=>held=resolve);await send('Which ones?');await pending;await send('Hello X');unblock?.();await page.waitForTimeout(500);assert.equal(await panel.count(),0);
   }else{
    stage='peer changed after panel before handoff';await askCount('How many tasks are still pending today?');await ask('Which ones?','Open tasks',6);await changePeer('complete_occurrence',source.id);peerChanged=true;await b('Open these in Agenda').tap();await t('Your saved task list may have changed. Refresh Agenda and ask again. Nothing changed.').waitFor();await panel.getByText(/unavailable or changing/).waitFor();assert.equal(await b('Open these in Agenda').isEnabled(),false);await snap('handoff-refused');await close();await changePeer('uncomplete_occurrence',source.id);peerChanged=false;
    stage='owner switch';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await send('Which ones?');await page.waitForTimeout(400);assert.equal(await panel.count(),0);assert.equal(await page.getByText(/Spotlight finished test/).count(),0);
   }
  }
  if(w===360){
   stage='profile UTC midnight invalidation with independent browser zone';await askCount('How many completed tasks are there today?');
   assert.equal(clock.toISOString(),'2026-12-23T23:55:00.000Z');
   const moved=await fetch(fixture+'/qa/advance-calendar',{method:'POST',headers:{apikey:'local-signed-in-fixture-only','Content-Type':'application/json','X-LifeQuest-QA-Control':'local-fixture-clock'},body:JSON.stringify({expected_now:clock.toISOString().replace('.000Z','+00:00'),seconds:360})});assert.equal(moved.status,200,await moved.clone().text());
   await page.clock.fastForward(360000);await send('Which ones?');await page.waitForTimeout(500);assert.equal(await panel.count(),0);await snap('midnight-no-reference');
   await page.reload();await f('Message X').waitFor();await ready();await send('How many tasks are still pending today?');await t('0 done, 3 left, 0 skipped in today’s saved task list.').waitFor();
   await ask('Which ones?','Open tasks',3);await panel.getByText('Birch read chapter',{exact:true}).waitFor();await panel.getByText('Birch write notes',{exact:true}).waitFor();await panel.getByText('Birch fixed class',{exact:true}).waitFor();assert.equal(await panel.getByText(/Spotlight/).count(),0);await snap('midnight-fresh-list');await close();
  }
  assert.equal(peerChanged,false);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log('PASS '+w+' contextual saved Today list, clarification, exact route, cancellation, no app writes or AI');
 }catch(e){console.error('FAILED',stage,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-4500),{writes,errors,external});await snap('failure').catch(()=>{});throw e;}finally{unblock?.();await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
