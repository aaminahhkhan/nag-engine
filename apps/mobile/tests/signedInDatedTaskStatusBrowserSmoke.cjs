// Real fictional credentials; dated task reports must never mutate a closed day.
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);
assert(Number.isFinite(+clock));const today=clock.toISOString().slice(0,10),days=[1,2,3].map(n=>new Date(+clock-n*86400000).toISOString().slice(0,10));
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-dated-task-status';fs.mkdirSync(out,{recursive:true});
const label=day=>new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(day+'T12:00:00Z'));
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true});
 const panel=page.getByTestId('chat-saved-task-lookup'),queries=[],history=[],writes=[],external=[],errors=[];
 let foreign=false,changedRecovery=false,step='login';
 const send=async value=>{await f('Message X').fill(value);await b('Send message').tap();};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const chat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor();await b('Quick actions').tap();await page.getByRole('tab',{name:'Today',exact:true}).tap();await b('Check open time').waitFor();await assert.doesNotReject(async()=>{await page.waitForFunction(()=>[...document.querySelectorAll('[role="button"]')].some(el=>el.getAttribute('aria-label')==='Check open time'&&el.getAttribute('aria-disabled')!=='true'));});await b('Close quick actions').tap();};
 await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();
  if(u.origin!==fixture){external.push(u.origin);return route.abort();}
  if(u.pathname.endsWith('/rpc/chat_saved_task_lookup')){
   queries.push(req.postDataJSON());
   if(foreign){const response=await route.fetch();return route.fulfill({response,json:{...await response.json(),owner_id:'foreign-fictional'}});}
  }
  if(u.pathname.endsWith('/rpc/recovery_day_snapshot')){
   history.push(req.postDataJSON());
   if(changedRecovery){const response=await route.fetch();const value=await response.json();return route.fulfill({response,json:{...value,rows:value.rows.map(row=>row.title==='Write report'?{...row,title:'Revised report'}:row)}});}
  }
  if(/\/rpc\/(.*(?:task_creation|complete_occurrence|uncomplete_occurrence|correct_closed_task_history|carry_forward|adjust_trust|award|purchase|create_task|claim_reward|move_reviewed))/.test(u.pathname)||['PATCH','DELETE'].includes(req.method()))writes.push(u.pathname);
  return route.continue();
 });
 try{
  await page.goto(site);await login('advice@example.invalid','Advice Rowan');await chat();
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
  step='report yesterday';await send('I finished Write report yesterday');
  if(process.env.LIFEQUEST_DATED_BASELINE==='1'){
    await t('I couldn’t find that exact task in today’s Agenda. Tell me its full name. Nothing changed.').waitFor();
    assert.equal(queries.length,0);assert.deepEqual(writes,[]);await page.screenshot({path:out+'/before-'+w+'.png'});
    console.log('Predecessor actual credentials confuses yesterday with a current task title PASS');return;
  }
  await panel.getByText('Skipped · One-off',{exact:true}).waitFor();await panel.getByText('You reported: Done',{exact:true}).waitFor();
  assert.deepEqual(queries.at(-1),{expected_owner:owner,expected_zone:'UTC',expected_today:today,p_title:'Write report',start_day:days[0],end_day:days[0]});
  assert.equal(history.length,0);assert.equal(writes.length,0);
  await panel.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/report-'+w+'.png'});
  const open=panel.getByRole('button',{name:'Open '+label(days[0]),exact:true});await open.scrollIntoViewIfNeeded();assert((await open.boundingBox()).height>=44);
  await open.tap();const recovery=page.getByTestId('previous-day-recovery');await recovery.getByText('Write report',{exact:true}).waitFor();
  assert.equal(history.at(-1).requested_day,days[0]);assert.equal(writes.length,0);
  await recovery.getByTestId('historical-task-focus').getByText(/You reported: Done/).waitFor();assert.equal(await recovery.getByText('Read a small section',{exact:true}).count(),0);await page.screenshot({path:out+'/focus-'+w+'.png'});
  await b('Correct history: Write report').tap();await b('I finished this task').tap();
  await page.getByTestId('history-correction-review').getByText(/This is your report, not verified evidence/).waitFor();
  await b('Confirm history correction').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/correction-'+w+'.png'});await b('Cancel correction').tap();assert.equal(writes.length,0);
  await b('Show all tasks for this day').tap();await recovery.getByText('Read a small section',{exact:true}).waitFor();
  await b('← Chat').tap();await f('Message X').waitFor();
  step='explicit date, already-corrected original retained';await send('I finished "Correction exercise" on '+days[1]);
  await panel.getByText('Personal correction: Checked off · original result above',{exact:true}).waitFor();assert.equal(queries.at(-1).start_day,days[1]);
  await send('Mark it done');await page.getByText(/Which saved task do you mean\?/).waitFor();assert.equal(await panel.count(),0);
  step='older known saved report remains read only';await send('I finished Older completed report 15 days ago');await panel.getByText('Checked off · One-off',{exact:true}).waitFor();
  const older=new Date(+clock-15*86400000).toISOString().slice(0,10);await panel.getByRole('button',{name:'Open '+label(older),exact:true}).tap();
  await recovery.getByText('Older completed report',{exact:true}).waitFor();await recovery.getByText(/Task history is read-only after 7 days/).waitFor();assert.equal(await b('Correct history: Older completed report').count(),0);await b('← Chat').tap();await f('Message X').waitFor();
  if(w===430){
   step='duplicate past name requires deliberate exact choice';await send('I finished Duplicate historical report 4 days ago');
   await panel.getByText('2 saved entries · choose the exact entry',{exact:true}).waitFor();assert.equal(await panel.getByRole('button',{name:'Choose an entry to open its day',exact:true}).isDisabled(),true);
   const selected=panel.locator('[data-testid^="saved-task-result-"]').filter({hasText:'40 min'});await selected.tap();const selectedId=(await selected.getAttribute('data-testid')).replace('saved-task-result-','');
   const target=new Date(+clock-4*86400000).toISOString().slice(0,10);await panel.getByRole('button',{name:'Open '+label(target),exact:true}).tap();
   await recovery.getByText('Duplicate historical report',{exact:true}).waitFor();assert.equal(await recovery.getByText('Duplicate historical report',{exact:true}).count(),1);
   // The focused entry has an exact identity visible in the native/web test tree.
   await recovery.getByTestId('history-task-'+selectedId).waitFor();assert.equal(await recovery.getByText('Read a small section',{exact:true}).count(),0);
   await page.screenshot({path:out+'/duplicate-'+w+'.png'});await b('← Chat').tap();await f('Message X').waitFor();
  }
  step='today remains the ordinary explicit status review';await send('I finished Write report today');await page.getByText('Review task completion',{exact:true}).waitFor();assert.equal(await panel.count(),0);await b('Keep unchanged').tap();assert.equal(writes.length,0);
  step='negative past report preserves the original';await send('I did not finish Read a small section yesterday');await panel.getByText('You reported: Left open',{exact:true}).waitFor();await panel.getByText('Checked off · One-off',{exact:true}).waitFor();await b('Close task lookup').tap();
  step='future and invalid report are not today updates';const before=queries.length;
  await send('I finished Advice pending tomorrow');await t('That date is not in the last 30 past days. I haven’t checked or marked anything.').waitFor();
  await send('I finished Write report on 2026-02-30');await t('Give me one exact task and a real past date, like “I finished Notes yesterday”. Nothing was marked.').waitFor();
  assert.equal(queries.length,before);assert.equal(writes.length,0);
  step='quote literal title and no result';await send('I finished "Write report yesterday" yesterday');await panel.getByText(/No saved entry with that exact name/).waitFor();assert.equal(queries.at(-1).p_title,'Write report yesterday');await b('Close task lookup').tap();
  if(w===390){step='foreign result refused then exact retry';foreign=true;await send('I finished Write report yesterday');await panel.getByText(/couldn’t verify the saved entries/).waitFor();assert.equal(await panel.getByText('Skipped · One-off',{exact:true}).count(),0);foreign=false;await b('Retry task lookup').tap();await panel.getByText('Skipped · One-off',{exact:true}).waitFor();await b('Close task lookup').tap();}
  if(w===390){step='changed source returned by the later history read';await send('I completed Write report 3 days ago');await panel.getByText('Skipped · One-off',{exact:true}).waitFor();changedRecovery=true;await panel.getByRole('button',{name:'Open '+label(days[2]),exact:true}).tap();await recovery.getByText(/This entry changed or is no longer verified/).waitFor();assert.equal(await b('Correct history: Revised report').count(),0);assert.equal(await b('Correct history: Write report').count(),0);await page.screenshot({path:out+'/changed-'+w+'.png'});changedRecovery=false;await b('← Chat').tap();await f('Message X').waitFor();}
  if(w===430){step='different authenticated owner';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await chat();await send('I finished Write report yesterday');await panel.getByText(/No saved entry with that exact name/).waitFor();assert.notEqual(queries.at(-1).expected_owner,owner);}
  assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  console.log(w+'px actual credentials: explicit past report, original result, separate cancelable correction, date and owner guard, no writes PASS');
 }catch(e){console.error('FAILED '+step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-3500));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});process.exitCode=1;}
 finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
