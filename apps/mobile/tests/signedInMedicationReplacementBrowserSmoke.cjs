const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const width=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),height=width===320?700:width===430?900:844;
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-medication-replacement';
const clock=process.env.LIFEQUEST_QA_FIXED_NOW;if(!clock)throw Error('Set identical fixture/browser clock');
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,timezoneId:width===430?'America/Los_Angeles':'UTC',reducedMotion:width===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const oldName='Fictional private original',newName='Fictional private replacement',oldSource='Fictional original written instructions',newSource='Fictional replacement written instructions';let step='sign-in';
 const errors=[],external=[],privateNetwork=[],writes=[];
 const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
 const tab=name=>page.getByRole('tab',{name,exact:true});
 const raw=key=>page.evaluate(k=>localStorage.getItem(k),key);
 const value=async key=>JSON.parse(await raw(key));
 const shot=async name=>{step=name;assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/'+width+'-'+name+'.png'});console.log('PASS',width,name);};
 const dayPlus=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
 try{
  page.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',r=>{const req=r.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return r.continue();if(u.origin!==fixture){external.push(u.origin);return r.abort();}
   const body=req.postData()||'';if([oldName,newName,oldSource,newSource,'sample-value','new-sample-value'].some(v=>body.includes(v)||decodeURIComponent(u.href).includes(v)))privateNetwork.push(u.pathname);
   if(req.method()==='POST'&&/\/rpc\/(create_task|complete_occurrence|mark_prayer|save_reviewed|create_reviewed_task)/.test(u.pathname))writes.push(u.pathname);
   return r.continue();});
  await page.clock.install({time:new Date(clock)});await page.goto(site);await f('Email').fill('returning@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Returning River').waitFor();
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
  const key='@lifequest/medications/v1/'+owner;
  await b('Health log').tap();await b('Add reminder').tap();
  const day=await f('Medication start date').inputValue(),tomorrow=dayPlus(day,1);
  await f('Medication name').fill(oldName);await f('Medication reminder time').fill('08:00, 19:00');await f('Dose as written').fill('sample-value');await f('Dose unit').fill('sample unit');await f('Medication instruction source').fill(oldSource);
  await b('Save reminder').tap();await b('Not sure: '+oldName+' at 08:00').waitFor();await b('Not sure: '+oldName+' at 08:00').tap();await t('08:00 · Not sure').waitFor();
  const initial=await value(key);assert.equal(initial.reminders.length,1);assert.equal(initial.records.length,1);const id=initial.reminders[0].id;assert.equal(initial.records[0].reminderId,id);
  await tab('Saved schedules').tap();await t(oldName+' · Active').waitFor();await shot('original');
  const open=async()=>{await b('Replace reminder: '+oldName).tap();await page.getByTestId('medication-replacement-original').waitFor();
   for(const name of ['Dose as written','Dose unit','Medication reminder time','Medication instruction source','Medication start date'])assert.equal(await f(name).inputValue(),'',name+' must not be inferred');
   assert.equal(await f('Medication name').inputValue(),oldName);
  };
  const fill=async(start)=>{await f('Medication name').fill(newName);await f('Medication reminder time').fill('18:10');await f('Dose as written').fill('new-sample-value');await f('Dose unit').fill('sample unit');await f('Medication instruction source').fill(newSource);await f('Medication start date').fill(start);};
  const preview=async()=>{await b('Review replacement').tap();await page.getByTestId('medication-replacement-preview').waitFor();await t('New reminder · review before saving').waitFor();
    for(const name of ['Cancel reminder','Confirm replacement']){const r=await b(name).boundingBox();assert(r&&r.width>=44&&r.height>=44&&r.y>=0&&r.y+r.height<=height,name+' must be reachable before scrolling');}
  };
  await open();await fill(dayPlus(day,-1));await b('Review replacement').tap();await t('Choose today or a future date from your written instructions.').waitFor();assert.deepEqual(await value(key),initial);
  await f('Medication start date').fill(tomorrow);await preview();assert.deepEqual(await value(key),initial);await shot('replacement-review');
  if(width===390){await b('Edit replacement').tap();assert.equal(await f('Medication reminder time').inputValue(),'18:10');await f('Medication reminder time').fill('18:11');await preview();await t('18:11 · '+initial.reminders[0].timeZone).waitFor();assert.deepEqual(await value(key),initial);}
  await b('Cancel reminder').tap();await t(oldName+' · Active').waitFor();assert.deepEqual(await value(key),initial);
  await open();await fill(tomorrow);await preview();
  if(width===430){
   const peer=await ctx.newPage(),url=site+'replacement-peer.html';await ctx.route(url,r=>r.fulfill({body:'<!doctype html><title>Peer</title>',contentType:'text/html'}));await peer.goto(url);
   await peer.evaluate(k=>{const v=JSON.parse(localStorage.getItem(k));v.reminders[0].instructions='Fictional concurrently edited note';localStorage.setItem(k,JSON.stringify(v));},key);
   await page.getByText(/Private reminder records changed/).waitFor();
   assert(!(await b('Confirm replacement').isEnabled()),'Stale review cannot be confirmed');const changed=await value(key);
   assert.equal(changed.reminders.length,1);assert.deepEqual(changed.records,initial.records);
   await peer.close();await page.reload();await tab('Saved schedules').tap();await open();await fill(tomorrow);await preview();assert.deepEqual(await value(key),changed);
  }
  const before=await value(key);
  await b('Confirm replacement').tap();await t(newName+' · Scheduled').waitFor();assert.equal(await tab('Active & future').getAttribute('aria-selected'),'true');assert.equal(await t(oldName+' · Replaced').count(),0);await shot('replacement-saved');await tab('Paused & ended').tap();await t(oldName+' · Replaced').waitFor();assert.equal(await t(newName+' · Scheduled').count(),0);await shot('retained-original');
  const saved=await value(key);assert.equal(saved.reminders.length,2);assert.deepEqual(saved.records,before.records);
  const retired=saved.reminders[0],created=saved.reminders[1];
  assert.equal(retired.id,id);assert.equal(retired.active,false);assert.equal(retired.replacedBy,created.id);
  assert.deepEqual(Object.fromEntries(Object.entries(retired).filter(([k])=>!['active','replacedBy','retiredAt'].includes(k))),Object.fromEntries(Object.entries(before.reminders[0]).filter(([k])=>k!=='active')));
  assert.equal(created.createdAt,retired.retiredAt);assert.equal(created.startDate,tomorrow);assert.deepEqual(created.times,['18:10']);assert.equal(created.source,newSource);assert.equal(created.timeZone,before.reminders[0].timeZone);
  assert.equal(await b('Resume reminder: '+oldName).count(),0);assert.equal(await b('Replace reminder: '+oldName).count(),0);
  await tab('Correction history').tap();await b('Review '+oldName+' on '+day+' at 08:00').tap();assert.equal(await b('Snoozed: '+oldName+' at 08:00').count(),0);
  await b('Skipped: '+oldName+' at 08:00').tap();await t('08:00 · Skipped · corrected').waitFor();await shot('original-correction');
  const corrected=await value(key);assert.deepEqual(corrected.records.slice(0,1),before.records);assert.equal(corrected.records[1].correctionOf,before.records[0].id);assert.equal(corrected.records[1].reminderId,id);
  await b('Show today’s reminders').tap();assert.equal(await b('Taken: '+oldName+' at 19:00').count(),0);await page.reload();
  await tab('Saved schedules').tap();await t(oldName+' · Replaced').waitFor();await t(newName+' · Scheduled').waitFor();assert.deepEqual(await value(key),corrected);await shot('cold-restored');
  assert.deepEqual(privateNetwork,[]);assert.deepEqual(writes,[]);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
  console.log('PRIVATE MEDICATION REPLACEMENT PASS',width,'exact review/cancel/retirement/history/cold readback; no private payload or reward');
 }catch(e){console.error('MEDICATION REPLACEMENT FAIL',step,await page.locator('body').innerText().catch(()=>''),{errors,external,privateNetwork,writes});await page.screenshot({path:out+'/'+width+'-failure.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
