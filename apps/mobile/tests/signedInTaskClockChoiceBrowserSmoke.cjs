const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-clock-choice';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),today=clock.toISOString().slice(0,10),tomorrow=new Date(+clock+86400000).toISOString().slice(0,10);
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference',timezoneId:w===430?'Asia/Karachi':'UTC'}),page=await ctx.newPage();
 const writes=[],unexpected=[],errors=[],external=[];let stage='login';
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),dialog=page.getByRole('dialog'),choice=page.getByTestId('chat-task-clock-choice'),db=n=>dialog.getByRole('button',{name:n,exact:true}),df=n=>dialog.getByRole('textbox',{name:n,exact:true});
 const send=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
 const ready=async()=>{await b('Quick actions').tap();await page.getByRole('tab',{name:'Tasks',exact:true}).tap();await b('Draft timed task').waitFor();await page.waitForFunction(()=>document.querySelector('[aria-label="Draft timed task"]')?.getAttribute('aria-disabled')!=='true');await b('Close quick actions').tap();};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();await b('Chat with X').tap();await ready();};
 const dismiss=async()=>{await db('Close').tap();await dialog.waitFor({state:'hidden'});};
 const prompt=async text=>{await send(text);await choice.waitFor();assert.equal(await dialog.count(),0);};
 const noContext=async text=>{await send(text);assert.equal(await dialog.count(),0);assert.equal(await choice.count(),0);};
 const fields=async(title,day,time,minutes)=>{await df('Task title').waitFor();assert.equal(await df('Task title').inputValue(),title);assert.equal(await df('Task date').inputValue(),day);assert.equal(await df('Schedule time').inputValue(),time);assert.equal(await df('Work time in minutes').inputValue(),minutes);};
 await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
   if(u.pathname.endsWith('/rpc/save_reviewed_task_creation'))writes.push(req.postDataJSON());
   if(/\/rpc\/(create_task|create_chat_task_batch|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|delete_task)/.test(u.pathname)||['PATCH','DELETE'].includes(req.method()))unexpected.push(u.pathname);
   return route.continue();});
 try{
  await page.goto(site);await login('agenda@example.invalid','Agenda Birch');
  stage='actual ambiguous task with preserved details: two accessible choices, no write';
  const cmd='Add task: Prepare Grade 10 test tomorrow at 7 for 25 minutes | important | effort: 4';
  await prompt(cmd);
  await choice.getByText('Prepare Grade 10 test · 24 Dec 2026 · 25 min',{exact:true}).waitFor();
  const am=choice.getByRole('button',{name:'Use 7:00 AM',exact:true}),pm=choice.getByRole('button',{name:'Use 7:00 PM',exact:true});await am.waitFor();await pm.waitFor();
  for(const button of [am,pm]){await button.scrollIntoViewIfNeeded();const box=await button.boundingBox();assert(box&&box.height>=44&&box.width>=44&&box.x>=0&&box.x+box.width<=w);}
  await choice.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/clock-choice-'+w+'.png'});
  assert.equal(writes.length,0);await f('Message X').fill('Keep this unsent note');await pm.tap();await fields('Prepare Grade 10 test',tomorrow,'19:00','25');assert.equal(await df('Effort').inputValue(),'4');assert.equal(await dialog.getByRole('checkbox',{name:'Mark as important (urgent)',exact:true}).getAttribute('aria-checked'),'true');assert.equal(writes.length,0);
  await page.screenshot({path:out+'/clock-choice-reviewed-'+w+'.png'});await dismiss();assert.equal(await f('Message X').inputValue(),'Keep this unsent note');assert.equal(writes.length,0);
  stage='typed exact reply opens the same editor and a deliberate save creates one receipt';
  await prompt(cmd);await send('AM');await fields('Prepare Grade 10 test',tomorrow,'07:00','25');assert.equal(writes.length,0);
  await db('Add task').tap();if(await db('Keep and add task').count())await db('Keep and add task').tap();
  await dialog.waitFor({state:'hidden'});await page.getByText(/Saved “Prepare Grade 10 test” for .* at 07:00/).waitFor();assert.equal(writes.length,1);
  const receipt=writes[0].p_review;assert.deepEqual({title:receipt.title,kind:receipt.kind,clock:receipt.clock,duration:receipt.duration,target_day:receipt.target_day,effort:receipt.effort,important:receipt.important},{title:'Prepare Grade 10 test',kind:'one_off',clock:'07:00',duration:25,target_day:tomorrow,effort:4,important:true});
  stage='ordinary reminder choice and natural recurring practice use same exact review';
  await prompt('Remind me to send the QA report tomorrow at 6');await choice.getByRole('button',{name:'Use 6:00 PM'}).tap();await fields('send the QA report',tomorrow,'18:00','');await page.getByTestId('task-reminder-draft-intro').waitFor();await dismiss();
  await prompt('Practice Kotlin 20 minutes every weekday starting tomorrow at 7');await send('7 pm');await fields('Practice Kotlin',tomorrow,'19:00','20');await dialog.getByRole('radio',{name:'Routine',exact:true}).waitFor();await dismiss();assert.equal(writes.length,1);
  stage='ambiguous date, invalid clock, unsupported medicine and conditional reminders never offer guessed clock';
  for(const msg of ['Add task: Read notes next Friday at 7','Add task: Read notes at 13 pm','Add task: Read at 7 or 8','Remind me to take aspirin at 7','Remind me to send report if I am free at 7']){await send(msg);assert.equal(await choice.count(),0);assert.equal(await dialog.count(),0);}
  stage='cancel, unrelated message, expiry, background/route and yes never carry a hidden task';
  await prompt('Add task: Never cancelled tomorrow at 5');await choice.getByRole('button',{name:'Cancel clock choice'}).tap();await choice.waitFor({state:'hidden'});await noContext('5 pm');
  await prompt('Add task: Never guessed tomorrow at 5');await noContext('yes');await noContext('5 am');
  await prompt('Add task: Never unrelated tomorrow at 5');await noContext('Hello X');await noContext('5 pm');
  await prompt('Add task: Never expired tomorrow at 5');await page.clock.fastForward(121000);await choice.waitFor({state:'hidden'});await noContext('PM');
  await prompt('Add task: Never left chat tomorrow at 5');await b('Home').tap();await b('Chat with X').tap();await ready();await noContext('5 pm');assert.equal(writes.length,1);
  stage='real Agenda readback and other-owner scope';
  await b('Agenda').tap();await page.getByRole('tab',{name:'Coming up',exact:true}).tap();await t('Prepare Grade 10 test').waitFor();await t('07:00').first().waitFor();
  if(w===430){await b('← Home').tap();await b('Chat with X').tap();await ready();await prompt('Add task: Private pending clock tomorrow at 5');await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await noContext('5 pm');assert.equal(await page.getByText('Private pending clock',{exact:true}).count(),0);}
  assert.equal(writes.length,1);assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS '+w+' exact AM/PM choice, real reviewed save, routine/reminder, retained input, cancel/refusal, expiry/route/owner and no unrequested writes');
 }catch(e){console.error('FAILED',stage,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-3500),{writes,unexpected,errors,external});await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
 finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
