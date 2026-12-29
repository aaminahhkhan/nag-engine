// Actual credential sign-in, exact three-past-date reads, no task/credit mutation.
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);
assert(Number.isFinite(+clock));const today=clock.toISOString().slice(0,10),days=[1,2,3].map(n=>new Date(+clock-n*86400000).toISOString().slice(0,10));
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-recent-recovery';fs.mkdirSync(out,{recursive:true});
const label=day=>new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(day+'T12:00:00Z'));
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true});
 const panel=page.getByTestId('recent-recovery-overview'),row=day=>page.getByTestId('recent-recovery-'+day),reads=[],progressReads=[],writes=[],external=[],errors=[];
 let wrong=false,delay=false,release,step='login';
 const send=async value=>{await f('Message X').fill(value);await b('Send message').tap();};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const chat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor();};
 const open=async()=>{await send('Review the last 3 days');await panel.waitFor();};
 const check=async()=>{await row(days[2]).waitFor();assert.equal(await panel.locator('[data-testid^="recent-recovery-20"]').count(),3);};
 await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();
  if(u.origin!==fixture){external.push(u.origin);return route.abort();}
  if(u.pathname.endsWith('/rpc/progress_history_snapshot'))progressReads.push(req.postDataJSON());
  if(u.pathname.endsWith('/rpc/recovery_day_snapshot')){
   const args=req.postDataJSON();reads.push(args);
   if(wrong&&args.requested_day===days[1]){const response=await route.fetch();const value=await response.json();return route.fulfill({response,json:{...value,owner_id:'another fictional owner'}});}
   if(delay&&args.requested_day===days[1]){const response=await route.fetch();await new Promise(r=>{release=r});return route.fulfill({response}).catch(()=>{});}
  }
  if(/\/rpc\/(.*(?:task_creation|complete_occurrence|uncomplete_occurrence|correct_closed_task_history|carry_forward|adjust_trust|award|purchase|create_task|claim_reward|move_reviewed))/.test(u.pathname)||['PATCH','DELETE'].includes(req.method()))writes.push(u.pathname);
  return route.continue();
 });
 try{
  await page.goto(site);await login('advice@example.invalid','Advice Rowan');await chat();
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
  step='ordinary conversation still supports continuous typing';
  await f('Message X').fill('Hello X');await f('Message X').press('Enter');await t('Hello X').waitFor();
  assert.equal(await f('Message X').evaluate(el=>el===document.activeElement),true);
  step='self-reported return offers choice without reading history';await f('Message X').fill('I missed three days');await f('Message X').press('Enter');
  const choice=page.getByTestId('chat-return-choice');await choice.waitFor();await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')!=='Message X');assert.equal(reads.length,0);
  await choice.getByRole('button',{name:'Review the last 3 days',exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/return-choice-'+w+'.png'});
  await b('Not now').tap();assert.equal(await choice.count(),0);assert.equal(reads.length,0);
  await send('I missed three days');await choice.waitFor();
  const action=choice.getByRole('button',{name:'Review the last 3 days',exact:true});await action.scrollIntoViewIfNeeded();const box=await action.boundingBox();assert(box.height>=44&&box.width>=44);
  await action.tap();await panel.waitFor();await check();assert.deepEqual(reads.map(r=>r.requested_day),days);assert(reads.every(r=>r.expected_owner===owner&&r.expected_zone==='UTC'));
  step='exact three summaries and deliberate date selection';
  for(const [i,skipped] of [[0,1],[1,2],[2,1]]){await row(days[i]).getByText('1 done',{exact:true}).waitFor();await row(days[i]).getByText(skipped+' skipped',{exact:true}).waitFor();await row(days[i]).getByText('0 left open',{exact:true}).waitFor();}
  assert.equal(await b('Add task').count(),0);assert.equal(await b('Confirm bring forward').count(),0);assert.equal(await panel.getByText('Nothing was carried forward, scheduled, or marked. Rest is an option, too.').count(),1);
  await page.screenshot({path:out+'/recent-review-'+w+'.png'});
  const select=row(days[1]).getByRole('button',{name:'Review '+label(days[1]),exact:true});await select.scrollIntoViewIfNeeded();assert((await select.boundingBox()).height>=44);await select.tap();
  await t('Carry exercise').waitFor();await t('Correction exercise').waitFor();assert.equal(await t('Write report').count(),0);assert.equal(reads.at(-1).requested_day,days[1]);
  await b('Review recent days').tap();await check();assert.deepEqual(reads.slice(-3).map(r=>r.requested_day),days);
  await b('← Chat').tap();await f('Message X').waitFor();
  if(w===430){
   step='foreign recovery response is unknown, explicit retry';wrong=true;await open();await check();await row(days[1]).getByText('Agenda records not verified.',{exact:true}).waitFor();
   assert.equal(await row(days[1]).getByText('0 left open',{exact:true}).count(),0);await row(days[0]).getByText('1 done',{exact:true}).waitFor();await row(days[2]).getByText('1 done',{exact:true}).waitFor();await page.screenshot({path:out+'/unverified-'+w+'.png'});
   wrong=false;await b('Retry recent days').tap();await check();await row(days[1]).getByText('2 skipped',{exact:true}).waitFor();await b('← Chat').tap();await f('Message X').waitFor();
   step='late in-flight response cannot survive leaving history';delay=true;await open();for(let i=0;!release&&i<100;i++)await page.waitForTimeout(50);assert(release);
   const readCount=reads.length;await b('← Chat').tap();await f('Message X').waitFor();delay=false;release();release=undefined;await page.waitForTimeout(350);
   assert.equal(await panel.count(),0);assert.equal(reads.length,readCount);
   step='independent owner sees no previous owner counts';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await t('River private task').waitFor();await chat();await open();await check();
   for(const day of days)await row(day).getByText('No saved task entries (not proof of an empty day).',{exact:true}).waitFor();
   assert(reads.slice(-3).every(r=>r.expected_owner!==owner&&r.expected_zone==='UTC'));await b('← Chat').tap();await f('Message X').waitFor();
  }
  step='history clarification restores viewport and accepts an explicit period';
  await f('Message X').fill('What did I do last week?');await f('Message X').press('Enter');
  await page.getByTestId('chat-history-choice').waitFor();await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')!=='Message X');
  await b('14 days').tap();await t('Progress journal').waitFor();
  step='actual activity calendar opens one exact saved date and returns to the same view';
  const calendar=page.getByTestId('progress-calendar'),dateTile=day=>calendar.getByTestId('progress-calendar-date-'+day),selected=page.getByTestId('progress-calendar-selection');
  await dateTile(today).waitFor();assert.equal(progressReads.at(-1).window_days,14);
  const previous=progressReads.length;await dateTile(days[1]).tap();
  await selected.getByText(w===430?'No saved Agenda entries':'1 checked, 0 left open, 2 skipped',{exact:true}).waitFor();
  assert.equal(progressReads.length,previous);
  await calendar.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/activity-calendar-'+w+'.png'});
  await b('Open saved records for '+label(days[1])).tap();
  if(w===430)await t('No saved task entries for this date. That does not mean you had nothing to do.').waitFor();else await t('Carry exercise').waitFor();
  assert.equal(reads.at(-1).requested_day,days[1]);
  await b('← Journal').tap();await dateTile(days[1]).waitFor();
  assert.equal(await dateTile(days[1]).getAttribute('aria-checked'),'true');
  assert.equal(await page.getByRole('radio',{name:'14 days',exact:true}).getAttribute('aria-checked'),'true');
  await b('Chat').tap();await f('Message X').waitFor();
  step='today planning is explicit';await open();await check();await b('Plan or rest today').tap();await panel.waitFor({state:'detached'});
  if(w===430&&clock.getUTCHours()===23){
   step='true profile midnight during exact read';await page.goto(site+'#/chat');await f('Message X').waitFor();
   delay=true;await open();for(let i=0;!release&&i<100;i++)await page.waitForTimeout(50);assert(release);
   const before=reads.length;
   const r=await fetch(fixture+'/qa/advance-calendar',{method:'POST',headers:{apikey:'local-signed-in-fixture-only','Content-Type':'application/json','X-LifeQuest-QA-Control':'local-fixture-clock'},body:JSON.stringify({expected_now:clock.toISOString().replace('.000Z','+00:00'),seconds:300})});assert.equal(r.status,200);
   await page.clock.fastForward(300000);delay=false;release();release=undefined;
   await page.waitForFunction(()=>{const view=document.querySelector('[data-testid="recent-recovery-overview"]');return !view||view.textContent.includes('Your profile calendar or account changed. Open a fresh three-day review.');},undefined,{timeout:15000});
   assert.equal(await row(days[0]).count(),0);assert.equal(await row(days[2]).count(),0);await page.waitForTimeout(300);
   assert.equal(reads.length,before,'stale review must not read another date or auto-open a new range');
   await page.screenshot({path:out+'/midnight-'+w+'.png'});
  }
  assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log(w+'px actual credentials: voluntary 3-day lookback, exact date detail, no history/reward writes'+(w===430?', foreign result, explicit retry, late read and owner isolation':'')+' PASS');
 }catch(e){console.error('FAILED '+step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-2800));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});process.exitCode=1;}
 finally{if(release)release();await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
