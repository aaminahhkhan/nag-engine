const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-progress-owner',fixture='http://127.0.0.1:18765';
const width=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),height=width===320?700:width===430?900:844;
const fixed=process.env.LIFEQUEST_QA_FIXED_NOW;if(!fixed)throw Error('Set explicit fixture clock');
const base=new Date(fixed),today=base.toISOString().slice(0,10),older=new Date(base.getTime()-12*86400000).toISOString().slice(0,10);
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,timezoneId:'UTC',reducedMotion:width===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const reads=[],wallet=[],writes=[],errors=[],external=[];
 const privateNote='A quiet fictional review, no new tasks.';
 const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),r=name=>page.getByRole('radio',{name,exact:true}),tab=name=>page.getByRole('tab',{name,exact:true});
 const auth=()=>page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))?.[1]||'null'));
 const rows=async()=>{const s=await auth(),res=await fetch(fixture+'/rest/v1/task_occurrences',{headers:{apikey:'local-signed-in-fixture-only',Authorization:'Bearer '+s.access_token}});assert(res.ok);return res.json();};
 const ask=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
 try{
  page.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',route=>{const u=new URL(route.request().url());assert(!u.href.includes(encodeURIComponent(privateNote))&&!String(route.request().postData()||'').includes(privateNote),'Private check-in note never leaves the device');if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}const action=u.pathname.split('/').at(-1);if(action==='progress_history_snapshot')reads.push(route.request().postDataJSON());if(action==='coin_ledger')wallet.push(action);if(/^(save_reviewed_one_off_edit|complete_occurrence|uncomplete_occurrence|create_task|create_chat_task_batch|save_reviewed_task_creation|x_rewards_action)$/.test(action))writes.push(action);return route.continue();});
  await page.clock.install({time:base});await page.goto(site);await f('Email').fill('agenda@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Agenda Birch').waitFor();
  const owner=(await auth()).user.id,before=await rows();
  await b('Chat with X').tap();await b('Quick actions').tap();await tab('Check-ins').tap();await b('Review saved progress').tap();
  const choice=page.getByTestId('chat-history-choice');await choice.waitFor();assert.equal(reads.length,0);
  await f('Message X').fill('Retain this unsent draft');await choice.getByRole('button',{name:'14 days',exact:true}).tap();const journal=page.getByTestId('progress-journal');await journal.waitFor();
  await page.getByTestId('progress-agenda-summary').getByText('1',{exact:true}).first().waitFor();
  assert.equal(await r('14 days').getAttribute('aria-checked'),'true');
  assert.deepEqual(reads.at(-1),{expected_owner:owner,expected_zone:'UTC',expected_today:today,window_days:14});
  assert.equal(wallet.length,0);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.screenshot({path:out+'/progress-'+width+'.png'});
  const calendar=page.getByTestId('progress-calendar'),tile=calendar.getByTestId('progress-calendar-date-'+older),chosen=page.getByTestId('progress-calendar-selection');
  const oldLabel=new Date(older+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  const measureArrow=async name=>{const arrow=b(name);await arrow.scrollIntoViewIfNeeded();const box=await arrow.boundingBox();assert(box&&box.width>=47&&box.height>=47&&box.x>=0&&box.x+box.width<=width,name+' is a complete 48dp target');assert(await arrow.evaluate(el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return hit===el||el.contains(hit);}),name+' is physically hittable above the inactive panel');};
  const overview=page.getByTestId('progress-panel-overview'),dayPanel=page.getByTestId('progress-panel-days');
  assert(await overview.isVisible());assert.equal(await dayPanel.isVisible(),false);assert.equal(await dayPanel.getAttribute('aria-hidden'),'true');
  const beforePage=reads.length;await measureArrow('Earlier activity dates');await b('Earlier activity dates').tap();await tile.waitFor();
  await measureArrow('Later activity dates');
  assert.equal(await tile.getAttribute('aria-label'),oldLabel+': 1 checked, 0 left open, 0 skipped; No study minutes logged');
  await tile.tap();assert.equal(await tile.getAttribute('aria-checked'),'true');await chosen.getByText('1 checked, 0 left open, 0 skipped',{exact:true}).waitFor();assert.equal(reads.length,beforePage);
  await chosen.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/prior-calendar-date-'+width+'.png'});
  // Switching visible panels must not leave a hidden layer over the active
  // pager, reset selection, or reload the verified snapshot.
  await tab('Day by day').tap();assert.equal(await overview.isVisible(),false);assert(await dayPanel.isVisible());assert.equal(await overview.getAttribute('aria-hidden'),'true');
  await tab('Overview').tap();await tile.waitFor();assert.equal(await tile.getAttribute('aria-checked'),'true');assert.equal(reads.length,beforePage);
  await measureArrow('Later activity dates');await b('Later activity dates').tap();await calendar.getByTestId('progress-calendar-date-'+today).waitFor();
  await measureArrow('Earlier activity dates');await b('Earlier activity dates').tap();await tile.tap();assert.equal(await tile.getAttribute('aria-checked'),'true');assert.equal(reads.length,beforePage);
  // Refresh the actual same 14-day snapshot. A still-valid selected date
  // must remain on its original previous page, including a cold response.
  const refreshed=page.waitForResponse(r=>r.url().endsWith('/rpc/progress_history_snapshot')&&r.ok());await b('Refresh').tap();await refreshed;await tile.waitFor();
  assert.equal(await tile.getAttribute('aria-checked'),'true');await chosen.getByText('1 checked, 0 left open, 0 skipped',{exact:true}).waitFor();
  assert.equal(reads.at(-1).window_days,14);
  await b('Open saved records for '+oldLabel).tap();await t('Birch archived history').waitFor();await b('← Journal').tap();await tile.waitFor();assert.equal(await tile.getAttribute('aria-checked'),'true');
  assert.equal(await r('14 days').getAttribute('aria-checked'),'true');
  await tab('Day by day').tap();const old=page.getByTestId('progress-day-'+older);await old.getByText('1 checked · 0 left open · 0 skipped',{exact:true}).waitFor();await old.tap();
  await t('Birch archived history').waitFor();await b('← Journal').tap();await r('14 days').waitFor();assert.equal(await r('14 days').getAttribute('aria-checked'),'true');await old.waitFor();
  await b('Chat').tap();assert.equal(await f('Message X').inputValue(),'Retain this unsent draft');await choice.waitFor({state:'hidden'});
  await ask('Show my progress');await choice.waitFor();await ask('seven days');await r('7 days').waitFor();await page.getByTestId('progress-agenda-summary').getByText('0',{exact:true}).first().waitFor();assert.equal(await old.count(),0);
  assert.equal(reads.at(-1).window_days,7);await b('Chat').tap();await ask('What did I do last Monday?');await choice.getByText('Choose a past date',{exact:true}).waitFor();await ask('12 days ago');await t('Birch archived history').waitFor();await b('← Chat').tap();assert.deepEqual(await rows(),before);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.equal(wallet.length,0);
  // Author a check-in via the existing real UI, then read it in the Journal,
  // including an unspecified-energy note-only date. It must never be sent.
  await ask('Morning check-in');await page.getByRole('heading',{name:'Morning check-in',exact:true}).waitFor();
  await f('Private check-in note').fill(privateNote);await b('Save private check-in').tap();await t('Check-in saved on this device.').waitFor();
  await b('Close check-in').tap();await b('Home').tap();await b('Progress journal').tap();await journal.waitFor();await tab('Day by day').tap();
  await r('Days with records').tap();const todayRow=page.getByTestId('progress-day-'+today);await todayRow.waitFor();
  const label=new Date(today+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  assert.equal(await t(privateNote).count(),0);await b('Read saved check-ins for '+label).tap();await t(privateNote).waitFor();await t('Morning · Energy not recorded').waitFor();
  await page.getByTestId('journal-reflection-'+today+'-morning').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/journal-recorded-days-'+width+'.png'});
  await tab('Overview').tap();assert.equal(await t(privateNote).count(),0);await tab('Day by day').tap();assert.equal(await t(privateNote).count(),0);
  await page.reload();await journal.waitFor();await tab('Day by day').tap();await r('Days with records').tap();await b('Read saved check-ins for '+label).tap();await t(privateNote).waitFor();
  assert.deepEqual(await rows(),before);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log('PROGRESS OWNER JOURNEY PASS '+width+': exact inclusive 14 and 7 dates, archived done record, retained range and chat, actual saved private check-in disclosure/filter/cold reload, no writes or wallet read.');
 }catch(e){console.error(await page.locator('body').innerText().catch(()=>''),JSON.stringify({reads,writes,errors}));await page.screenshot({path:out+'/failure-'+width+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
