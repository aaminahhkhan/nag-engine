// Actual credentials and authored selected-end-date windows, not seeded state.
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844;
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-protected-schedule-read',clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});let step='login';try{
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference',timezoneId:w===430?'Asia/Karachi':'UTC'}),page=await ctx.newPage(),errors=[],writes=[],external=[];
 page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==new URL(site).origin&&u.origin!==fixture){external.push(u.origin);return route.abort();}if(u.origin===fixture&&(/\/rpc\/(save_reviewed_task|create.*task|complete_occurrence|uncomplete_occurrence|move_task|purchase_reward|claim_reward|adjust_trust)/.test(u.pathname)||['PATCH','DELETE'].includes(route.request().method())))writes.push(u.pathname);return route.continue();});
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true});
 const overview=page.getByTestId('dated-life-overview'),batch=page.getByTestId('protected-batch-review'),editor=page.getByTestId('protected-time-editor');
 const send=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const chat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor();};
 const ready=async()=>{await b('Quick actions').tap();await page.getByRole('tab',{name:'Today',exact:true}).tap();await page.waitForFunction(()=>document.querySelector('[aria-label="Check open time"]')?.getAttribute('aria-disabled')==='false'||(document.querySelector('[aria-label="Check open time"]')&&!document.querySelector('[aria-label="Check open time"]')?.hasAttribute('aria-disabled')));await b('Close quick actions').tap();};
 const snap=async name=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),w);await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
 await page.clock.install({time:clock});await page.goto(site);await login('agenda@example.invalid','Agenda Birch');await chat();await ready();
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/protected-time/v1/'+owner,store=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'{"version":1,"entries":[]}'),key);
 const before=await store();
 step='typed multi-term schedule preview, invalid range refused';
 await send('I have university from 9 am to 3 pm weekdays until 2026-12-24; tuition from 3 pm to 7 pm weekdays until 2027-01-05');
 await heading('Review your schedule').waitFor();await batch.getByText(/Until 24 Dec 2026/).waitFor();await batch.getByText(/Until 5 Jan 2027/).waitFor();
 await b('Edit window 1').tap();assert.equal(await f('Last repeat date 1').inputValue(),'2026-12-24');
 await f('Last repeat date 1').fill('2026-12-22');await b('Save 2 selected windows').tap();await batch.getByText(/Check University:/).waitFor();assert.deepEqual(await store(),before);
 await f('Last repeat date 1').fill('2026-12-24');await b('Close window 1').tap();await snap('batch-duration');
 await b('Save 2 selected windows').tap();await heading('Time reserved').waitFor();await b('Return to X').tap();await ready();
 const saved=await store(),uni=saved.entries.find(r=>r.title==='University'),tuition=saved.entries.find(r=>r.title==='Tuition');
 assert.equal(uni.repeatUntil,'2026-12-24');assert.equal(tuition.repeatUntil,'2027-01-05');
 assert.equal(saved.entries.length,before.entries.length+2);

 const panel=page.getByTestId('protected-schedule-review'),datePanel=page.getByTestId('protected-date-review');
 const row=date=>panel.getByTestId('protected-date-row-'+tuition.id+'-'+date);
 const close=async()=>{await b('Close saved commitments').tap();await f('Message X').waitFor();await ready();};
 step='author one cancellation and one date move';
 await send('Cancel protected window: Tuition | tomorrow');await datePanel.waitFor();await b('Confirm cancel date').tap();await heading('Date cancelled').waitFor();await b('Return to X').tap();await ready();
 await send('Move protected window: Tuition | 2026-12-25 | 17:00');await datePanel.waitFor();await b('Confirm one-date time').tap();await heading('Time updated').waitFor();await b('Return to X').tap();await ready();
 const frozen=await store();assert.equal(frozen.entries.find(r=>r.id===tuition.id).cancelledDates[0].date,'2026-12-24');assert.equal(frozen.entries.find(r=>r.id===tuition.id).rescheduledDates[0].newClock,'17:00');
 step='actual natural named calendar, active/cancel/move and page bounds';
 await send('When is my next tuition?');await panel.waitFor();
 await panel.getByRole('heading',{name:'Tuition',exact:true}).waitFor();await panel.getByText('Showing 1–5 of 10 dates',{exact:true}).waitFor();
 const appTitle=await panel.getByRole('heading',{name:'Commitments',exact:true}).boundingBox();assert(appTitle&&appTitle.height<32,'Compact header fits one line');
 await panel.getByText('As of '+String(clock.getUTCHours()).padStart(2,'0')+':00 (UTC).',{exact:false}).waitFor();

 await row('2026-12-23').getByText(clock.getUTCHours()>=15?'Scheduled now':'Planned',{exact:true}).waitFor();
 await row('2026-12-24').getByText('Cancelled',{exact:true}).waitFor();
 await row('2026-12-25').getByText('17:00–21:00 · moved for this date',{exact:true}).waitFor();
 assert.equal(await panel.getByText('University',{exact:true}).count(),0);
 const primary=panel.getByRole('button',{name:'Open next saved commitment date',exact:true}),box=await primary.boundingBox();assert(box&&box.height>=47&&box.y>=0&&box.y+box.height<=h&&box.x>=0&&box.x+box.width<=w);
 for(const label of ['All dates','Now & next','Changes']){const tab=panel.getByRole('tab',{name:label,exact:true});const tb=await tab.boundingBox();assert(tb&&tb.width>=44&&tb.height>=43&&tb.x>=0&&tb.x+tb.width<=w);}
 await snap('first');
 const next=panel.getByRole('button',{name:'Next commitment dates',exact:true});const nb=await next.boundingBox();assert(nb&&nb.height>=47&&nb.width>=47&&nb.y>=0&&nb.y+nb.height<=h);await next.tap();await panel.getByText('Showing 6–10 of 10 dates',{exact:true}).waitFor();
 await row('2027-01-05').getByText('15:00–19:00',{exact:true}).waitFor();assert.equal(await row('2027-01-06').count(),0);
 await row('2027-01-01').scrollIntoViewIfNeeded();await snap('second');
 step='exact saved plan beyond the seven-day range';
 await row('2027-01-01').getByRole('button').tap();
 const later=page.getByTestId('later-protected-time');await later.waitFor();await later.getByText('Tuition',{exact:true}).waitFor();await later.getByText('15:00–19:00',{exact:true}).waitFor();assert.equal(await later.getByText('University',{exact:true}).count(),0);await later.scrollIntoViewIfNeeded();await snap('later');
 await b('Chat').tap();await f('Message X').waitFor();await ready();
 step='exact current plan from the primary action';
 await send('When is my next tuition?');await panel.waitFor();await panel.getByRole('button',{name:'Open next saved commitment date',exact:true}).tap();await t('23 Dec 2026 · Timeline').waitFor();const timeline=page.getByTestId('agenda-timeline');await timeline.getByText('Tuition',{exact:true}).waitFor();await snap('today-timeline');await b('← Chat').tap();await f('Message X').waitFor();await ready();
 step='explicit named request and filter separate cancellation and moved dates';
 await send('Show protected schedule: Tuition');await panel.waitFor();await panel.getByRole('tab',{name:'Changes',exact:true}).tap();await panel.getByText('Showing 1–2 of 2 dates',{exact:true}).waitFor();assert.equal(await panel.locator('[data-testid^="protected-date-row-"]').count(),2);
 await row('2026-12-24').getByText('Cancelled',{exact:true}).waitFor();await row('2026-12-25').getByText(/moved for this date/).waitFor();await snap('changes');
 await panel.getByRole('tab',{name:'Now & next',exact:true}).tap();await panel.getByText('Showing 1–5 of 9 dates',{exact:true}).waitFor();assert.equal(await row('2026-12-24').count(),0);
 await close();assert.deepEqual(await store(),frozen);
 await send('Show protected schedule: Missing study room');await panel.waitFor();await panel.getByText('No saved protected window with that exact name. Try its saved title from Agenda.',{exact:true}).waitFor();await close();
 if(w===320){
  await b('Quick actions').tap();await f('Search X actions').fill('named commitment');await page.getByTestId('chat-action-results').getByRole('button',{name:'Review named commitment dates',exact:true}).tap();
  assert.equal(await f('Message X').inputValue(),'Show protected schedule: ');await f('Message X').fill('');assert.deepEqual(await store(),frozen);
 }
 if(w===430){
  step='peer edit expires previously verified result, fresh read after reload and other account';
  await page.evaluate(()=>{window.__readVisibility=[];document.addEventListener('visibilitychange',()=>window.__readVisibility.push(document.visibilityState));});
  await send('Show protected schedule: Tuition');await panel.waitFor();
  const peer=await ctx.newPage();await peer.clock.install({time:clock});await peer.goto(site+'#/chat');await peer.getByRole('textbox',{name:'Message X',exact:true}).waitFor();
  await peer.getByRole('textbox',{name:'Message X',exact:true}).fill('Change protected time: Tuition to repeat until 2026-12-28');await peer.getByRole('button',{name:'Send message',exact:true}).tap();await peer.getByTestId('protected-time-editor').waitFor();
  await peer.getByRole('button',{name:'Save window',exact:true}).tap();await peer.getByRole('textbox',{name:'Message X',exact:true}).waitFor();
  const changed=await peer.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);assert.equal(changed.entries.find(r=>r.id===tuition.id).repeatUntil,'2026-12-28');await page.bringToFront();
  if(await panel.isVisible()){await panel.getByText('Saved schedule changed',{exact:true}).waitFor();assert.equal(await panel.locator('[data-testid^="protected-date-row-"]').count(),0);await b('Close saved commitments').tap();}
  else assert(await page.evaluate(()=>window.__readVisibility.includes('hidden')));
  await peer.close();assert.deepEqual(await store(),changed);
  await page.reload();await f('Message X').waitFor();await ready();await send('Show protected schedule: Tuition');await panel.waitFor();await panel.getByText('Showing 1–4 of 4 dates',{exact:true}).waitFor();await close();
  await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await chat();await ready();await send('When is my next tuition?');await panel.waitFor();await panel.getByText('No saved protected window with that exact name. Try its saved title from Agenda.',{exact:true}).waitFor();assert.deepEqual(await store(),changed);
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(writes,[]);
 console.log(w+'px actual credentials: named schedule all 10 dates, exact cancellation/move/filters/page, far date route, no mutation'+(w===430?', peer edit and owner isolation':'')+' PASS');
 }catch(e){console.error('FAIL '+step,e,await browser.contexts()[0]?.pages()[0]?.locator('body').innerText().catch(()=>''));await browser.contexts()[0]?.pages()[0]?.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
