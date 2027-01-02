const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-protected-batch',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);assert(Number.isFinite(+clock));
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});let step='login';try{
 const ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],external=[],writes=[];
 page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==new URL(site).origin&&u.origin!==fixture){external.push(u.origin);return route.abort();}
  if(u.origin===fixture&&u.pathname.includes('/rpc/')&&/save_reviewed_task|create.*task|complete_occurrence|uncomplete_occurrence|move_task|purchase_reward|claim_reward|adjust_trust/.test(u.pathname))writes.push(u.pathname);
  return route.continue();});
 const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true});
 const send=async value=>{await f('Message X').fill(value);await b('Send message').tap();};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();await b('Chat with X').tap();await f('Message X').waitFor();};
 await page.clock.install({time:clock});await page.goto(site);await login('agenda@example.invalid','Agenda Birch');
 const authOwner=()=>page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
 const owner=await authOwner(),key='@lifequest/protected-time/v1/'+owner;
 const read=()=>page.evaluate(k=>localStorage.getItem(k),key);
 const readyForRead=async()=>{await b('Quick actions').tap();const check=b('Check open time');await check.waitFor();await page.waitForFunction(()=>{const e=Array.from(document.querySelectorAll('[aria-label="Check open time"]'))[0];return e&&e.getAttribute('aria-disabled')!=='true'&&!e.disabled;});await b('Close quick actions').tap();};
 const initial=await read(),review=page.getByTestId('protected-batch-review');
 const message='I have university from 9 am to 3 pm weekdays; tuition from 3 pm to 7 pm weekdays; lunch tomorrow from noon to 12:30 pm';
 step='ambiguous single and invalid batch';
 await send('I have university from 9 to 3 weekdays');await page.getByText(/Try an exact day and time/).first().waitFor();assert.equal(await review.count(),0);assert.equal(await read(),initial);
 await send(message+'; also submit assignment');await page.getByText(/Try an exact day and time/).last().waitFor();assert.equal(await review.count(),0);assert.equal(await read(),initial);
 step='natural single uses existing exact editor';
 await send('I have an appointment tomorrow from 10 am to noon');await heading('Review personal time').waitFor();assert.equal(await f('Window date').inputValue(),'2026-12-24');assert.equal(await f('Window start').inputValue(),'10:00');assert.equal(await f('Window minutes').inputValue(),'120');await b('Cancel').tap();await b('Chat').tap();await f('Message X').waitFor();assert.equal(await read(),initial);
 step='batch cancel leaves no bytes';
 await send(message);await heading('Review your schedule').waitFor();assert.equal(await review.getByRole('checkbox').count(),3);assert.equal(await read(),initial);
 await b('Cancel review').tap();await f('Message X').waitFor();assert.equal(await read(),initial);
 step='batch selection and schedule edit';
 await send(message);await heading('Review your schedule').waitFor();
 const rows=review.locator('[data-testid^="protected-batch-row-"]');assert.equal(await rows.count(),3);
 await rows.nth(0).getByText('09:00 – 15:00 · 360 min',{exact:true}).waitFor();
 await rows.nth(1).getByText('15:00 – 19:00 · 240 min',{exact:true}).waitFor();
 await rows.nth(2).getByText('12:00 – 12:30 · 30 min',{exact:true}).waitFor();
 const omit=review.getByRole('checkbox',{name:'Include window 3: Lunch',exact:true});await omit.tap();assert.equal(await omit.getAttribute('aria-checked'),'false');
 await b('Edit window 2').tap();await f('Start time 2').fill('15:30');await f('Minutes 2').fill('210');await b('Close window 2').tap();
 await rows.nth(1).getByText('15:30 – 19:00 · 210 min',{exact:true}).waitFor();assert.equal(await read(),initial);
 await page.waitForTimeout(300);assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));
 const footer=page.getByTestId('protected-batch-actions'),bounds=await footer.boundingBox();assert(bounds&&bounds.y>=0&&bounds.y+bounds.height<=(w===320?700:w===430?900:844)+1);
 for(const button of await footer.getByRole('button').all()){const r=await button.boundingBox();assert(r&&r.height>=44&&r.x>=0&&r.x+r.width<=w);}
 await page.getByRole('heading',{name:'Review your schedule'}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/commitment-review-'+w+'.png'});
 if(w===430){
  step='peer change prevents atomic append';const peer=await ctx.newPage();await peer.goto(site);const change=JSON.stringify({version:1,entries:[...(initial?JSON.parse(initial).entries:[]),{id:'qa-peer',title:'Peer commitment',kind:'rest',day:'2026-12-24',time:'20:00',minutes:30}]});
  await peer.evaluate(({key,change})=>localStorage.setItem(key,change),{key,change});await review.getByText('Your saved schedule changed or is unavailable. Return to chat and reopen the review.',{exact:true}).waitFor();
  assert.equal(await b('Save 2 selected windows').isDisabled(),true);assert.equal(await read(),change);await b('Cancel review').tap();await peer.close();await page.reload();await f('Message X').waitFor();await readyForRead();
  await send(message);await heading('Review your schedule').waitFor();await review.getByRole('checkbox',{name:'Include window 3: Lunch',exact:true}).tap();await b('Edit window 2').tap();await f('Start time 2').fill('15:30');await f('Minutes 2').fill('210');await b('Close window 2').tap();
 }
 step='save exact two in one canonical local write';
 await b('Save 2 selected windows').tap();await heading('Time reserved').waitFor();
 const saved=JSON.parse(await read()).entries,added=saved.filter(r=>r.title==='University'||r.title==='Tuition');
 assert.equal(added.length,2);assert.deepEqual(added.map(({kind,title,day,time,minutes,days,reminderEnabled})=>({kind,title,day,time,minutes,days,reminderEnabled})),[
 {kind:'class',title:'University',day:'2026-12-23',time:'09:00',minutes:360,days:[1,2,3,4,5],reminderEnabled:undefined},
 {kind:'work',title:'Tuition',day:'2026-12-23',time:'15:30',minutes:210,days:[1,2,3,4,5],reminderEnabled:undefined}]);
 assert.equal(saved.filter(r=>r.title==='Lunch').length,0);assert.equal(writes.length,0);
 await page.screenshot({path:out+'/commitment-saved-'+w+'.png'});await b('Return to X').tap();await f('Message X').waitFor();
 step='repeat cannot create same saved window';
 await send(message);await heading('Review your schedule').waitFor();await b('Save 3 selected windows').tap();await page.getByText(/already reserves the same time/).waitFor();assert.deepEqual(JSON.parse(await read()).entries,saved);await b('Cancel review').tap();
 step='cold readback from actual Agenda and check open time';
 await page.reload();await f('Message X').waitFor();await readyForRead();await send('What do I have tomorrow?');const day=page.getByTestId('dated-life-overview');await day.getByText('09:00 · University',{exact:true}).waitFor();await day.getByText('15:30 · Tuition',{exact:true}).waitFor();
 await send('Check my free time tomorrow from 10 am to noon');await f('Window start').waitFor();await b('Check unassigned time').tap();const open=page.getByTestId('agenda-open-time');await open.waitFor();
 await open.getByRole('heading',{name:'0 min unassigned',exact:true}).waitFor();assert.equal(await b('Review work in selected opening').count(),0);assert.equal(writes.length,0);
 await b('Keep time free').tap();await f('Message X').waitFor();assert.deepEqual(JSON.parse(await read()).entries,saved);
 if(w===430){
  step='separate account after signout';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');assert.notEqual(await authOwner(),owner);
  await readyForRead();await send('What do I have tomorrow?');await page.getByTestId('dated-life-overview').waitFor();assert.equal(await page.getByTestId('dated-life-overview').getByText('09:00 · University',{exact:true}).count(),0);assert.deepEqual(JSON.parse(await read()).entries,saved);
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(writes,[]);
 console.log('PASS: actual signed-in protected commitments batch '+w+'px');
 }catch(e){console.error('FAILED at '+step);await browser.contexts()[0]?.pages()[0]?.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
 finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
