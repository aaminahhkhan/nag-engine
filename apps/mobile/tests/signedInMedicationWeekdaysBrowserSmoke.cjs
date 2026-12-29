const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const width=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),height=width===320?700:width===430?900:844;
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-medication-weekdays';
const clock=process.env.LIFEQUEST_QA_FIXED_NOW;if(!clock)throw Error('Set exact fixture clock');
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,timezoneId:width===430?'America/Los_Angeles':'UTC',reducedMotion:width===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const privateNames=['Fictional-Weekly-Alpha','Fictional-Weekly-Beta','Fictional-Daily','source-secret-week','dose-secret-week'],privateNetwork=[],writes=[],external=[],errors=[];
 const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),tab=name=>page.getByRole('tab',{name,exact:true}),radio=name=>page.getByRole('radio',{name,exact:true}),check=name=>page.getByRole('checkbox',{name,exact:true});
 const editor=page.getByTestId('medication-reminder-editor'),footer=page.getByTestId('medication-review-actions');
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const ask=async(msg)=>{await f('Message X').fill(msg);await b('Send message').tap();};
 const fill=async(name)=>{if(name)await f('Medication name').fill(name);await f('Dose as written').fill('dose-secret-week');await f('Dose unit').fill('sample-only');await f('Medication instruction source').fill('source-secret-week');};
 let key,step='sign-in';const raw=()=>page.evaluate(k=>localStorage.getItem(k),key),saved=async()=>JSON.parse(await raw());
 const shot=async name=>{step=name;assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/'+width+'-'+name+'.png'});};
 try{
  page.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',r=>{const req=r.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return r.continue();if(u.origin!==fixture){external.push(u.origin);return r.abort();}
   const body=req.postData()||'';if(privateNames.some(v=>body.includes(v)||decodeURIComponent(u.href).includes(v)))privateNetwork.push(u.pathname);
   if(req.method()==='POST'&&/\/rpc\/(create_task|complete_occurrence|mark_prayer|save_reviewed|create_reviewed_task)/.test(u.pathname))writes.push(u.pathname);
   return r.continue();});
  await page.clock.install({time:new Date(clock)});await page.goto(site);await login('returning@example.invalid','Returning River');
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);key='@lifequest/medications/v1/'+owner;
  await b('Health log').tap();await b('Add reminder').tap();await fill('Fictional-Daily');await f('Medication reminder time').fill('08:00');
  const today=await f('Medication start date').inputValue();assert.equal(today,'2026-12-23');assert.equal(await radio('Every day').getAttribute('aria-checked'),'true');
  await b('Save reminder').tap();await b('Not sure: Fictional-Daily at 08:00').tap();await t('08:00 · Not sure').waitFor();const old=await saved();assert.equal(old.version,1);assert.equal(old.records.length,1);
  await b('Home').tap();await b('Chat with X').tap();await f('Message X').waitFor();await b('Chat history').tap();await b('Keep future messages').tap();await b('Back to chat').tap();
  const cmd='Private reminder: Fictional-Weekly-Alpha on Mondays and Fridays at 7 pm starting today';
  await ask(cmd);await editor.waitFor();assert.equal(await f('Medication name').inputValue(),'Fictional-Weekly-Alpha');assert.equal(await f('Medication reminder time').inputValue(),'19:00');assert.equal(await f('Dose as written').inputValue(),'');assert.equal(await check('Monday').getAttribute('aria-checked'),'true');assert.equal(await check('Friday').getAttribute('aria-checked'),'true');
  await fill();await f('Medication end date').fill(today);await b('Save reminder').tap();await t('The date range contains none of your selected weekdays. Review the written schedule.').waitFor();assert.deepEqual(await saved(),old);
  await f('Medication end date').fill('');await check('Friday').tap();await check('Monday').tap();await b('Save reminder').tap();await t('Choose at least one distinct weekday from your written schedule.').waitFor();assert.deepEqual(await saved(),old);
  await check('Monday').tap();await check('Friday').tap();for(const label of ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']){const box=await check(label).boundingBox();assert(box&&box.width>=44&&box.height>=44&&box.x>=0&&box.x+box.width<=width);}
  await t('Repeat: Mon, Fri · First date 2026-12-25').scrollIntoViewIfNeeded();await shot('weekly-review');
  await b('Cancel reminder').tap();await f('Message X').waitFor();assert.deepEqual(await saved(),old);
  await ask(cmd);await editor.waitFor();await fill();await b('Save reminder').tap();await t('Your private reminder is saved on this device. I won’t include its details in chat.').waitFor();
  const first=await saved();assert.equal(first.version,2);assert.deepEqual(first.reminders[0],old.reminders[0]);assert.deepEqual(first.records,old.records);assert.deepEqual(first.reminders[1].days,[1,5]);assert.deepEqual(first.reminders[1].times,['19:00']);
  await ask('Open private reminders');await t('Medication & supplements').waitFor();assert.equal(await b('Not sure: Fictional-Weekly-Alpha at 19:00').count(),0);await b('Not sure: Fictional-Daily at 08:00').waitFor();
  await tab('Saved schedules').tap();await t('Fictional-Weekly-Alpha · Active').waitFor();await t('Repeat: Mon, Fri').scrollIntoViewIfNeeded();await shot('saved-weekdays');
  await b('Pause reminder: Fictional-Daily').tap();await t('Fictional-Daily · Paused').waitFor();await tab('Today’s reminders').tap();await t('No reminders scheduled today').waitFor();assert.equal(await b('Not sure: Fictional-Weekly-Alpha at 19:00').count(),0);await tab('Saved schedules').tap();await b('Resume reminder: Fictional-Daily').tap();await t('Fictional-Daily · Active').waitFor();
  await b('Pause reminder: Fictional-Weekly-Alpha').tap();await t('Fictional-Weekly-Alpha · Paused').waitFor();await b('Resume reminder: Fictional-Weekly-Alpha').tap();await t('Fictional-Weekly-Alpha · Active').waitFor();
  await b('Replace reminder: Fictional-Weekly-Alpha').tap();await editor.waitFor();assert.equal(await radio('Selected days').getAttribute('aria-checked'),'true');assert.equal(await editor.getByRole('checkbox',{checked:true}).count(),0);await b('Cancel reminder').tap();await t('Fictional-Weekly-Alpha · Active').waitFor();
  await b('Chat').tap();await f('Message X').waitFor();
  await ask('Show my saved plan on Jan 1, 2027');await b('Show private reminder times').tap();await t('19:00').waitFor();
  assert.equal(await t('Fictional-Weekly-Alpha').count(),0);await b('Chat').tap();await f('Message X').waitFor();
  await ask('Show my saved plan on Jan 2, 2027');await b('Show private reminder times').tap();await t('08:00').waitFor();
  assert.equal(await t('19:00').count(),0);assert.equal(await t('Fictional-Weekly-Alpha').count(),0);
  await b('Chat').tap();await f('Message X').waitFor();await ask('Add private reminder');await editor.waitFor();await fill('Fictional-Weekly-Beta');await f('Medication reminder time').fill('09:00');
  await radio('Selected days').tap();await check('Wednesday').tap();await b('Save reminder').tap();await t('Your private reminder is saved on this device. I won’t include its details in chat.').last().waitFor();await ask('Open private reminders');
  await b('Not sure: Fictional-Weekly-Beta at 09:00').tap();await t('09:00 · Not sure').waitFor();assert.equal(await b('Not sure: Fictional-Weekly-Alpha at 19:00').count(),0);await shot('actual-today');
  const final=await saved();assert.deepEqual(final.reminders[2].days,[3]);assert.equal(final.records.length,2);assert.equal(final.records[1].reminderId,final.reminders[2].id);assert.deepEqual(final.records[0],old.records[0]);
  await page.reload();await b('Not sure: Fictional-Weekly-Beta at 09:00').waitFor();await t('09:00 · Not sure').waitFor();assert.equal(await b('Not sure: Fictional-Weekly-Alpha at 19:00').count(),0);assert.deepEqual(await saved(),final);
  await tab('Saved schedules').tap();await t('Repeat: Mon, Fri').waitFor();await t('Repeat: Wed').waitFor();
  const otherStorage=await page.evaluate(k=>Object.entries(localStorage).filter(([name])=>name!==k).map(([,value])=>value).join('\n'),key);
  for(const name of privateNames)assert(!otherStorage.includes(name),'private detail leaked into non-medication storage');
  await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('agenda@example.invalid','Agenda Birch');await b('Health log').tap();await tab('Saved schedules').tap();await t('No reminders saved yet.').waitFor();assert.deepEqual(await saved(),final);
  assert.deepEqual(privateNetwork,[]);assert.deepEqual(writes,[]);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);console.log('PRIVATE WEEKDAYS PASS',width,'actual X review, validation/cancel, v1/v2 history, today guard, pause/resume, cold/other owner, private/no writes');
 }catch(e){console.error('PRIVATE WEEKDAYS FAIL',step,await page.locator('body').innerText().catch(()=>''),{errors,external,privateNetwork,writes});await page.screenshot({path:out+'/'+width+'-failure.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
