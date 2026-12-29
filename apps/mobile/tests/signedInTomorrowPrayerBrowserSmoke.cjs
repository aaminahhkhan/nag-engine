const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-tomorrow-prayer';assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();let step='login',invalidProvider=false,partialTomorrow=false,completeTomorrow=false;const errors=[],writes=[],patches=[],preview=[],external=[];
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),sw=n=>page.getByRole('switch',{name:n,exact:true});
 const prayer=sw('Prayer start phone alerts'),status=page.getByTestId('prayer-phone-alert-status'),review=page.getByTestId('tomorrow-prayer-review'),sheet=()=>page.getByRole('heading',{name:'Profile & Settings',exact:true});
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const categories=async()=>{await b('Settings').tap();await b('Phone alert categories').tap();await prayer.waitFor();};
 const reload=async()=>{await b('Close settings').tap();await page.reload();await t('Prayer Willow').waitFor();await categories();};
 let owner;
 const rawSaved=()=>[ ['fajr','05:00','06:30'],['dhuhr','12:00','15:00'],['asr','15:00','18:00'],['maghrib','18:00','19:30'],['isha','19:30','05:00'] ].map(([prayer,start,end],i)=>({id:'verified-'+i,user_id:owner,prayer,occurrence_date:'2026-12-24',window_start:'2026-12-24T'+start+':00Z',window_end:(i===4?'2026-12-25':'2026-12-24')+'T'+end+':00Z',status:'pending'}));
 try{
  page.on('pageerror',e=>errors.push(e.message));await ctx.route('**/*',async route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
  if(req.method()==='GET'&&u.pathname.endsWith('/prayer_occurrences')&&u.searchParams.get('occurrence_date')==='eq.2026-12-24'&&(partialTomorrow||completeTomorrow)){
   assert.equal(u.searchParams.get('user_id'),'eq.'+owner);const response=await route.fetch();assert.deepEqual(await response.json(),[]);return route.fulfill({response,json:partialTomorrow?rawSaved().slice(0,4):rawSaved()});
  }
  if(req.method()==='PATCH'&&u.pathname.endsWith('/profiles'))patches.push(req.postDataJSON());
  else if(u.pathname.includes('/functions/v1/prayer-times')){
    preview.push(req.postDataJSON());if(invalidProvider){const response=await route.fetch();const data=await response.json();return route.fulfill({response,json:{...data,school:0}});}
  }
  else if(['PATCH','DELETE'].includes(req.method())||/\/rpc\/(?:mark_prayer|unmark_prayer|ensure_prayer_occurrences|save_reviewed_task_creation|complete_occurrence|uncomplete_occurrence|adjust_trust|purchase|award|claim_reward)/.test(u.pathname))writes.push(u.pathname);return route.continue();});
  await page.clock.install({time:clock});await page.goto(site);await login('prayer@example.invalid','Prayer Willow');
  owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
  const key='@lifequest/tomorrow-prayer-alerts/v1/'+owner,read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  await categories();assert.equal(await prayer.isChecked(),false);assert.equal(await review.count(),0);assert.deepEqual(preview,[]);await prayer.tap();await review.waitFor();
  assert.equal(await b('Review tomorrow prayer times').count(),0);assert.equal(await read(),null);assert.deepEqual(preview,[]);
  await b('Reminder settings').tap();await sw('X reminders').tap();await f('Quiet hours start').fill('15:00');await f('Quiet hours end').fill('19:00');await b('Save changes').tap();await sheet().waitFor({state:'hidden'});await categories();await status.filter({hasText:/2 upcoming prayer starts allowed today/}).waitFor();
  step='only explicit review may call provider; cancel makes no saved plan';
  await b('Review tomorrow prayer times').waitFor();assert.deepEqual(preview,[]);
  await b('Review tomorrow prayer times').tap();await b('Confirm tomorrow prayer alerts').waitFor();
  await review.getByText('3 allowed starts · 2 held by quiet hours. Confirming saves this date only on this device.',{exact:true}).waitFor();
  assert.equal(preview.length,1);assert.equal(preview[0].phone_preview,true);assert.equal(preview[0].date,'2026-12-24');assert.equal(preview[0].expected_owner,owner);assert.equal(await read(),null);
  for(const value of ['05:00','12:00','15:00','18:00','19:30'])await review.getByText(value,{exact:true}).waitFor();
  await review.getByTestId('tomorrow-prayer-rows').evaluate(el=>el.scrollIntoView({block:'center'}));await page.screenshot({path:out+'/tomorrow-review-'+w+'.png'});
  await b('Cancel tomorrow review').tap();assert.equal(await read(),null);assert.equal(await b('Confirm tomorrow prayer alerts').count(),0);
  if(w===320){step='wrong provider fingerprint refuses plan without repair';invalidProvider=true;await b('Review tomorrow prayer times').tap();await review.getByText(/could not be verified/).waitFor();assert.equal(await read(),null);assert.equal(await b('Confirm tomorrow prayer alerts').count(),0);invalidProvider=false;}
  step='review, confirm and persist exact tomorrow once';await b('Review tomorrow prayer times').tap();await b('Confirm tomorrow prayer alerts').waitFor();const beforeConfirm=preview.length;
  if(w===430){step='new incomplete canonical rows invalidate calculated review';partialTomorrow=true;await b('Confirm tomorrow prayer alerts').tap();await review.getByText(/could not be verified/).waitFor();assert.equal(await read(),null);assert.equal(preview.length,beforeConfirm);partialTomorrow=false;
   await b('Review tomorrow prayer times').tap();await b('Confirm tomorrow prayer alerts').waitFor();}
  const calls=preview.length;await b('Confirm tomorrow prayer alerts').tap();await review.getByText('Tomorrow reviewed on this device',{exact:true}).waitFor();
  await status.filter({hasText:/Tomorrow: 3 reviewed starts allowed · 2 held by quiet hours/}).waitFor();assert.match(await status.innerText(),/Nothing is scheduled here/);
  const saved=await read();assert.equal(saved.owner,owner);assert.equal(saved.day,'2026-12-24');assert.equal(saved.reviewedOn,'2026-12-23');assert.equal(saved.source,'calculated');assert.equal(saved.rows.length,5);assert.equal(saved.rows[0].id,'reviewed-fajr');assert.equal(saved.rows[0].window_start,'2026-12-24T05:00:00.000Z');assert.equal(preview.length,calls);
  await review.getByTestId('tomorrow-prayer-rows').evaluate(el=>el.scrollIntoView({block:'center'}));await page.screenshot({path:out+'/tomorrow-approved-'+w+'.png'});
  step='cold revalidation, no fresh provider lookup';await reload();await review.getByText('Tomorrow reviewed on this device',{exact:true}).waitFor();assert.deepEqual(await read(),saved);assert.equal(preview.length,calls);
  if(w===390){step='explicit saved window review uses canonical rows, no provider';completeTomorrow=true;await reload();await review.getByText(/previous review is expired, changed, or unverified/).waitFor();assert.equal(preview.length,calls);await b('Review tomorrow prayer times').tap();await review.getByText('Verified saved windows',{exact:true}).waitFor();await b('Confirm tomorrow prayer alerts').tap();await review.getByText('Tomorrow reviewed on this device',{exact:true}).waitFor();assert.equal((await read()).source,'saved');assert.equal((await read()).rows[0].id,'verified-0');assert.equal(preview.length,calls);}
  if(w===390){step='remove confirmed tomorrow while today is still enabled';await b('Remove tomorrow prayer review').tap();await review.getByText(/saved review was removed/).waitFor();assert.equal(await read(),null);await status.filter({hasText:/2 upcoming prayer starts allowed today/}).waitFor();assert.doesNotMatch(await status.innerText(),/Tomorrow:/);
   await b('Review tomorrow prayer times').tap();await review.getByText('Verified saved windows',{exact:true}).waitFor();await b('Confirm tomorrow prayer alerts').tap();await review.getByText('Tomorrow reviewed on this device',{exact:true}).waitFor();assert.equal(preview.length,calls);}
  if(w===430){step='another owner cannot see an active tomorrow receipt; return revalidates without provider';await b('Close settings').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await categories();assert.equal(await prayer.isChecked(),false);assert.equal(await review.count(),0);assert.deepEqual(await read(),saved);
   await b('Close settings').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('prayer@example.invalid','Prayer Willow');await categories();await review.getByText('Tomorrow reviewed on this device',{exact:true}).waitFor();assert.deepEqual(await read(),saved);assert.equal(preview.length,calls);}
  step='pause and remove only advance plan';await prayer.tap();await review.getByText(/Enable prayer alerts/).waitFor();assert.equal(await status.count(),0);assert.notEqual(await read(),null);
  await b('Remove tomorrow prayer review').tap();await review.waitFor({state:'hidden'});assert.equal(await read(),null);assert.equal(preview.length,calls);
  await prayer.tap();await review.waitFor();await status.filter({hasText:/2 upcoming prayer starts allowed today/}).waitFor();assert.doesNotMatch(await status.innerText(),/Tomorrow:/);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(writes,[]);assert.equal(patches.length,1);console.log(w+'px actual credential tomorrow consent, verified values, confirm/reload, pause/remove, no automatic provider/marks PASS');
 }catch(e){console.error('FAILED',step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-4500));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
