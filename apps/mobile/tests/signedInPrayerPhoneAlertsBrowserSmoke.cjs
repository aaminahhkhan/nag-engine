const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-prayer-starts';assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();let step='login',withholdPrayerRows=false;const errors=[],writes=[],patches=[],external=[];
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),sw=n=>page.getByRole('switch',{name:n,exact:true});
 const prayer=sw('Prayer start phone alerts'),status=page.getByTestId('prayer-phone-alert-status'),sheet=()=>page.getByRole('heading',{name:'Profile & Settings',exact:true});
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const categories=async()=>{await b('Settings').tap();await b('Phone alert categories').tap();await prayer.waitFor();};
 const selectCount=async(n)=>{await page.getByText(n+' of 4 selected on this device',{exact:true}).waitFor();};
 try{
  page.on('pageerror',e=>errors.push(e.message));await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
  if(withholdPrayerRows&&req.method()==='GET'&&u.pathname.endsWith('/prayer_occurrences')&&u.searchParams.get('occurrence_date')==='eq.2026-12-23'){
    return route.fetch().then(async response=>{const rows=await response.json();assert.equal(rows.length,5);return route.fulfill({response,json:rows.slice(0,4)});});
  }
  if(req.method()==='PATCH'&&u.pathname.endsWith('/profiles'))patches.push(req.postDataJSON());else if(['PATCH','DELETE'].includes(req.method())||/\/rpc\/(?:mark_prayer|unmark_prayer|ensure_prayer_occurrences|save_reviewed_task_creation|complete_occurrence|uncomplete_occurrence|adjust_trust|purchase|award|claim_reward)/.test(u.pathname)||u.pathname.includes('/functions/v1/prayer-times'))writes.push(u.pathname);return route.continue();});
  await page.clock.install({time:clock});await page.goto(site);await login('prayer@example.invalid','Prayer Willow');
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/device-alert-categories/v1/'+owner;
  const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key),legacy={version:1,task:false,study:true,care:true};
  await page.evaluate(({key,legacy})=>localStorage.setItem(key,JSON.stringify(legacy)),{key,legacy});await page.reload();await t('Prayer Willow').waitFor();
  step='old preferences preserved; prayer cannot silently opt in';await categories();await selectCount(2);assert.equal(await prayer.isChecked(),false);assert.deepEqual(await read(),legacy);
  assert.equal(await sw('Task phone alerts').isChecked(),false);assert.equal(await sw('Study phone alerts').isChecked(),true);assert.deepEqual(writes,[]);
  await prayer.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/prayer-opt-in-before-'+w+'.png'});
  step='explicit selection, global off';await prayer.tap();await selectCount(3);await status.filter({hasText:/held by your saved X or prayer settings/}).waitFor();assert.deepEqual(await read(),{version:2,task:false,study:true,care:true,prayer:true});assert.deepEqual(patches,[]);
  await b('Reminder settings').tap();await sw('X reminders').tap();await f('Quiet hours start').fill('15:00');await f('Quiet hours end').fill('19:00');await b('Save changes').tap();await sheet().waitFor({state:'hidden'});
  step='only exact current saved windows and quiet exclusions; browser acknowledges no OS schedule';await categories();
  await status.filter({hasText:/2 upcoming prayer starts allowed today · 2 held by quiet hours/}).waitFor();assert.match(await status.innerText(),/Nothing is scheduled here/);
  await status.evaluate(el=>el.scrollIntoView({block:'center'}));await page.screenshot({path:out+'/prayer-verified-plan-'+w+'.png'});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.deepEqual(patches,[{nags_enabled:true,quiet_hours_start:'15:00:00',quiet_hours_end:'19:00:00'}]);
  await b('Close settings').tap();await page.reload();await t('Prayer Willow').waitFor();await categories();await status.filter({hasText:/2 upcoming prayer starts allowed today/}).waitFor();assert.equal(await prayer.isChecked(),true);
  if(w===430){
   step='incomplete canonical day refuses to claim any upcoming starts';
   withholdPrayerRows=true;await b('Close settings').tap();await page.reload();await t('Prayer Willow').waitFor();await categories();
   await status.filter({hasText:/Waiting for today’s verified prayer times/}).waitFor();assert(!/upcoming prayer starts/.test(await status.innerText()));assert.equal(await prayer.isChecked(),true);
   withholdPrayerRows=false;await b('Close settings').tap();await page.reload();await t('Prayer Willow').waitFor();await categories();await status.filter({hasText:/2 upcoming prayer starts allowed today/}).waitFor();
  }
  step='pause survives cold restore without altering other selections or prayer status';await prayer.tap();await selectCount(2);assert.deepEqual(await read(),{version:2,task:false,study:true,care:true,prayer:false});
  await b('Close settings').tap();await page.reload();await t('Prayer Willow').waitFor();await categories();await selectCount(2);assert.equal(await prayer.isChecked(),false);assert.equal(await sw('Task phone alerts').isChecked(),false);
  if(w===430){await b('Close settings').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await categories();await selectCount(3);assert.equal(await prayer.isChecked(),false);assert.equal(await sw('Task phone alerts').isChecked(),true);}
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(writes,[]);assert.equal(patches.length,1);console.log(w+'px actual credential prayer opt-in, v1 safe migration, exact day/quiet exclusions, browser truth, reload and pause PASS');
 }catch(e){console.error('FAILED',step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-3500));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
