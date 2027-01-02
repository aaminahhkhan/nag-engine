const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-reminder-chat';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},timezoneId:w===430?'Asia/Karachi':'UTC',isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage(),writes=[],errors=[],external=[];
 let stage='login',failAgenda=false;
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),messages=page.getByTestId('chat-message-x'),sheet=()=>page.getByRole('heading',{name:'Profile & Settings',exact:true});
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const ready=async()=>{await b('Quick actions').tap();await page.getByRole('tab',{name:'Today',exact:true}).tap();await page.waitForFunction(()=>!!document.querySelector('[aria-label="Check open time"]')&&document.querySelector('[aria-label="Check open time"]').getAttribute('aria-disabled')!=='true');await b('Close quick actions').tap();};
 const chat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor();await ready();};
 const send=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
 const ask=async(text,...parts)=>{const n=await messages.count();await send(text);const reply=messages.nth(n);await reply.waitFor();const result=await reply.innerText();for(const part of parts)assert(result.includes(part),result);return reply;};
 const snap=async(name,reply)=>{if(reply)await reply.scrollIntoViewIfNeeded();assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
 const settings=async()=>{await send('Open reminder settings');await sheet().waitFor();assert.equal(await b('Reminder settings').getAttribute('aria-expanded'),'true');await page.getByTestId('phone-alert-heading').waitFor();assert.equal(await page.getByTestId('phone-alert-heading').innerText(),'Phone alerts · browser');};
 const check=async()=>await ask("Why didn't you remind me about Birch fixed class?",'Birch fixed class','10:00','10:50','not proof of phone registration or delivery');
 try{
  await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',route=>{
   const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
   if(failAgenda&&req.method()==='GET'&&u.pathname.endsWith('/task_occurrences'))return route.fulfill({status:503,json:{message:'Fictional unavailable Agenda'}});
   if(['PATCH','DELETE'].includes(req.method())||/\/rpc\/(?:create.*task|save_reviewed_task|complete_occurrence|uncomplete_occurrence|move.*task|archive.*task|delete.*task|adjust_trust|award|purchase|claim_reward)/.test(u.pathname))writes.push({path:u.pathname,body:req.method()==='POST'||req.method()==='PATCH'?req.postDataJSON():null});
   return route.continue();
  });
  await page.goto(site);await login('agenda@example.invalid','Agenda Birch');await chat();
  stage='named read-only reminder, disabled saved settings, no fake delivery';
  let reply=await check();assert((await reply.innerText()).includes('Saved X reminders are off'));await snap('off',reply);
  await ask('Check reminder for Birch read chapter on tomorrow','no saved task clock','no timed task reminder');
  await ask('Check reminder for Earlier practice today','09:00','has passed','can’t tell whether it appeared then');
  await ask('Check reminder for Unverified planned task','need review','can’t verify a reminder time');
  await ask('Check reminder for Spotlight finished test','marked done now','no new task alarms');
  await ask('Check reminder for Spotlight skipped practice','marked skipped now','no new task alarms');
  await ask('Check reminder for Spotlight review notes','More than one saved entry','individual entries in Agenda');
  await ask('Check reminder for no such saved task','couldn’t find that exact task');
  await ask('Check reminder for Earlier practice on yesterday','today and the next six days','can’t verify delivery');
  await ask('Why didn’t you remind me about my medication?','Private reminders have their own saved schedules');
  assert.deepEqual(writes,[]);
  stage='discoverable quick action only fills composer';
  await b('Quick actions').tap();await page.getByRole('tab',{name:'Tasks',exact:true}).tap();await b('Check a saved task reminder').tap();assert.equal((await f('Message X').inputValue()).trim(),'Check reminder for');const n=await messages.count();assert.deepEqual(writes,[]);await f('Message X').fill('Check reminder for Birch fixed class on tomorrow');await b('Send message').tap();await messages.nth(n).waitFor();assert((await messages.nth(n).innerText()).includes('10:00'));
  if(w===320){
   stage='unsaved draft preserved; settings route refused';
   await send('Add: Reminder read draft');await f('Draft task title').waitFor();await ask('Check reminder for Earlier practice today','has passed');assert.equal(await f('Draft task title').inputValue(),'Reminder read draft');await ask('Open reminder settings','Finish or close the current review first');assert.equal(await f('Draft task title').inputValue(),'Reminder read draft');assert.equal(await sheet().count(),0);await b('Discard draft').tap();await f('Draft task title').waitFor({state:'hidden'});
   stage='opt-in chat history redacts private reminder query while typing and after send';
   await b('Chat history').tap();await b('Keep future messages').tap();await t('History is on · Saved on this device').waitFor();await b('Back to chat').tap();
   const account=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),historyKey='@lifequest/device-chat-history/v1/'+account;
   const secret='Fictional-private-medication-name';
   await f('Message X').fill('Why did you miss my last alert');await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.draft==='Why did you miss my last alert',historyKey);
   await f('Message X').fill("Why didn't you remind me about my medication "+secret+'?');await t('Private request. Details stay out of the saved chat draft and open separately for review.').waitFor();await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.draft==='',historyKey);
   assert(!(await page.evaluate(k=>localStorage.getItem(k),historyKey)).includes(secret));
   await b('Send message').tap();await t('Private reminder question').last().waitFor();await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.messages.some(m=>m.text==='Private reminder question'),historyKey);
   assert(!(await page.evaluate(k=>localStorage.getItem(k),historyKey)).includes(secret));await snap('private-redaction');
  }
  stage='explicit existing settings opens with no write';await settings();await page.getByTestId('phone-alert-saved').getByText('Saved X reminders: Off').waitFor();await snap('settings');await b('Close settings').tap();await sheet().waitFor({state:'hidden'});await f('Message X').waitFor();assert.deepEqual(writes,[]);
  if(w===390){
   stage='explicit saved policy changes, planned vs quiet vs paused';
   await settings();await page.getByRole('switch',{name:'X reminders',exact:true}).tap();await f('Quiet hours start').fill('17:00');await f('Quiet hours end').fill('07:00');await b('Save changes').tap();await sheet().waitFor({state:'hidden'});await ready();
   reply=await check();assert((await reply.innerText()).includes('10:00 is planned by the saved settings'));await snap('planned',reply);
   reply=await ask('Check reminder for Quiet evening check','18:00 falls in current quiet hours','No duration is saved');await snap('quiet',reply);
   await settings();const category=b('Phone alert categories');await category.tap();await page.getByRole('switch',{name:'Task phone alerts',exact:true}).tap();await page.getByText('2 of 4 selected on this device',{exact:true}).waitFor();await b('Done').tap();await sheet().waitFor({state:'hidden'});await ready();
   reply=await check();assert((await reply.innerText()).includes('Task phone alerts are paused on this device'));assert(!(await reply.innerText()).includes('is planned by'));await snap('paused',reply);
   assert.equal(writes.length,1);assert.deepEqual(writes[0].body,{nags_enabled:true,quiet_hours_start:'17:00:00',quiet_hours_end:'07:00:00'});
  }
  if(w===430){
   stage='unavailable source after failed refresh, then separate owner';failAgenda=true;await page.reload();await f('Message X').waitFor();await page.getByText(/Couldn’t verify the complete saved Agenda/).first().waitFor().catch(()=>{});reply=await ask('Check reminder for Birch fixed class','can’t verify your saved task reminder plan');await snap('unavailable',reply);failAgenda=false;await page.reload();await f('Message X').waitFor();await ready();await check();
   await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await chat();reply=await ask('Check reminder for Birch fixed class','couldn’t find that exact task');assert(!(await reply.innerText()).includes('10:00'));await snap('other-owner',reply);
  }
  assert.equal(writes.length,w===390?1:0);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log(w+'px saved task reminder diagnosis: exact clock/current settings, historic unknown, missing/duplicate/owner/refusal, explicit Settings and no automatic writes PASS');
 }catch(e){console.error('Task reminder diagnosis failure',stage,w,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-4000),{writes,errors,external});await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
