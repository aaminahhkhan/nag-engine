const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-week';
const width=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),height=width===320?700:width===430?900:844;
const fixed=process.env.LIFEQUEST_QA_FIXED_NOW;if(!fixed)throw Error('Set explicit fixture clock');
const base=new Date(fixed),today=base.toISOString().slice(0,10),date=offset=>new Date(base.getTime()+offset*86400000).toISOString().slice(0,10);
assert.equal(base.getUTCDay(),3,'Fixture must be a Wednesday');
const sunday=date(-3),monday=date(-2),tuesday=date(-1);
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,timezoneId:process.env.LIFEQUEST_QA_DEVICE_ZONE||'UTC',reducedMotion:width===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const reads=[],writes=[],errors=[],external=[];let foreign=false;
 const b=name=>page.getByRole('button',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),r=name=>page.getByRole('radio',{name,exact:true}),tab=name=>page.getByRole('tab',{name,exact:true});
 const metrics=page.getByTestId('progress-agenda-summary').getByTestId('progress-metric-number');
 const auth=()=>page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([key])=>/^sb-.*-auth-token$/.test(key))?.[1]||'null'));
 const rows=async()=>{const session=await auth();const res=await fetch(fixture+'/rest/v1/task_occurrences',{headers:{apikey:'local-signed-in-fixture-only',Authorization:'Bearer '+session.access_token}});assert(res.ok);return res.json();};
 const ask=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
 const waitMetrics=async expected=>{await metrics.first().waitFor();await page.waitForFunction(({expected})=>[...document.querySelectorAll('[data-testid="progress-agenda-summary"] [data-testid="progress-metric-number"]')].map(e=>e.textContent).join(',')===expected.join(','),{expected});assert.deepEqual(await metrics.allTextContents(),expected);};
 try{
  page.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',async route=>{
   const u=new URL(route.request().url());if(u.origin===new URL(site).origin)return route.continue();
   if(u.origin!==fixture){external.push(u.origin);return route.abort();}
   const action=u.pathname.split('/').at(-1);
   if(action==='progress_history_snapshot'){reads.push(route.request().postDataJSON());if(foreign){const original=await route.fetch(),body=await original.json();return route.fulfill({response:original,json:{...body,owner_id:'foreign'}});}}
   if(/^(save_reviewed_one_off_edit|complete_occurrence|uncomplete_occurrence|create_task|create_chat_task_batch|save_reviewed_task_creation|x_rewards_action|coin_ledger)$/.test(action))writes.push(action);
   return route.continue();
  });
  await page.clock.install({time:base});await page.goto(site);if(process.env.LIFEQUEST_QA_DEVICE_ZONE){const deviceDay=await page.evaluate(()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');});assert.notEqual(deviceDay,today,'Device calendar must differ from the saved UTC profile date');}await f('Email').fill('agenda@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Agenda Birch').waitFor();
  const owner=(await auth()).user.id,before=await rows();
  await b('Chat with X').tap();await b('Quick actions').tap();await tab('Today').tap();await page.waitForFunction(()=>{const e=document.querySelector('[aria-label="Check open time"]');return e&&e.getAttribute('aria-disabled')!=='true'&&!e.disabled;});await b('Close quick actions').tap();await ask('What did I finish this week?');
  if(process.env.LIFEQUEST_BASELINE_ONLY){await t('Which day? You can say yesterday, 12 days ago, or give me the full date. I won’t guess.').waitFor({timeout:10000});await page.screenshot({path:out+'/before-'+width+'.png'});console.log('BASELINE: a calendar-week request incorrectly opens an unspecified past-day choice');return;}
  const journal=page.getByTestId('progress-journal'),calendar=page.getByTestId('progress-calendar');
  await journal.waitFor();assert.equal(await r('This week').getAttribute('aria-checked'),'true');
  await waitMetrics(['1','1','1','11','3']);
  assert.deepEqual(reads.at(-1),{expected_owner:owner,expected_zone:'UTC',expected_today:today,window_days:7});
  assert.equal(await calendar.getByRole('radio').count(),3);
  assert.equal(await calendar.getByTestId('progress-calendar-date-'+sunday).count(),0);
  const tile=calendar.getByTestId('progress-calendar-date-'+monday);
  await tile.tap();assert.equal(await tile.getAttribute('aria-checked'),'true');
  assert.equal(await b('Earlier activity dates').isDisabled(),true);assert.equal(await b('Later activity dates').isDisabled(),true);
  const mondayLabel=new Date(monday+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  await page.screenshot({path:out+'/week-'+width+'.png'});
  // The selected date, partial range, and exact checked row survive detail navigation.
  await b('Open saved records for '+mondayLabel).tap();await t('Birch Monday completed').waitFor();await b('← Journal').tap();await tile.waitFor();assert.equal(await tile.getAttribute('aria-checked'),'true');assert.equal(await r('This week').getAttribute('aria-checked'),'true');
  await tab('Day by day').tap();await page.getByTestId('progress-day-'+tuesday).getByText('0 checked · 0 left open · 1 skipped',{exact:true}).waitFor();assert.equal(await page.getByTestId('progress-day-'+sunday).count(),0);
  await tab('Overview').tap();await r('7 days').tap();await waitMetrics(['2','1','1','34','12']);await calendar.getByTestId('progress-calendar-date-'+sunday).waitFor();
  await r('This week').tap();await waitMetrics(['1','1','1','11','3']);assert.equal(await calendar.getByTestId('progress-calendar-date-'+sunday).count(),0);
  for(const label of ['This week','7 days','14 days','30 days']){
   const button=r(label),box=await button.boundingBox();assert(box&&box.height>=47&&box.width>=44&&box.x>=0&&box.x+box.width<=width,label+' fits actual phone target');
  }
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  foreign=true;await b('Refresh').tap();await page.getByTestId('progress-panel-overview').getByText('Couldn’t verify your saved Agenda history. Nothing changed. You can try again.',{exact:true}).waitFor();assert.equal(await metrics.count(),0);assert.equal(await calendar.count(),0);
  foreign=false;await b('Retry history').tap();await waitMetrics(['1','1','1','11','3']);
  await b('Chat').tap();await ask('Show my progress');const choice=page.getByTestId('chat-history-choice');await choice.waitFor();await choice.scrollIntoViewIfNeeded();
  for(const label of ['This week','7 days','14 days','30 days']){
   const button=choice.getByRole('button',{name:label,exact:true}),box=await button.boundingBox();
   assert(box&&box.height>=47&&box.width>=90&&box.x>=0&&box.x+box.width<=width,label+' has an intact full-size choice');
   assert(await button.evaluate(el=>{const text=el.querySelector('[dir="auto"]')??el; const range=document.createRange();range.selectNodeContents(text);return Array.from(range.getClientRects()).filter(r=>r.width>0&&r.height>0).length===1;}),label+' stays on one line');
  }
  await page.screenshot({path:out+'/choice-'+width+'.png'});await choice.getByRole('button',{name:'This week',exact:true}).tap();await r('This week').waitFor();await waitMetrics(['1','1','1','11','3']);
  assert.deepEqual(await rows(),before);assert.deepEqual(writes,[]);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
  console.log('CALENDAR WEEK PASS '+width+': profile Monday through Wednesday, exact prior Sunday exclusion, rolling 7 contrast, selected return, foreign receipt refusal and contextual choice, no writes or wallet reads.');
 }catch(e){console.error(await page.locator('body').innerText().catch(()=>''),JSON.stringify({reads,writes,errors}));await page.screenshot({path:out+'/failure-'+width+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
