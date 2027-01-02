const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-routine-stop-auth';
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'Asia/Karachi'});
 const page=await ctx.newPage(),errors=[],external=[],writes=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/rpc/stop_reviewed_routine'))writes.push(r.postDataJSON());});
 await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===new URL(site).origin||u.origin==='http://127.0.0.1:18765')return route.continue();external.push(u.origin);return route.abort()});
 const b=name=>page.getByRole('button',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),tab=name=>page.getByRole('tab',{name,exact:true}),review=page.getByTestId('routine-stop-review');
 const login=async(email,name)=>{await page.getByRole('textbox',{name:'Email',exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const laterDate=new Date((process.env.LIFEQUEST_QA_FIXED_NOW?Date.parse(process.env.LIFEQUEST_QA_FIXED_NOW):Date.now())+31*86400000).toLocaleDateString('en-US',{timeZone:'UTC',year:'numeric',month:'short',day:'numeric'});
 const openPlan=async()=>{await b('Chat with X').tap();const message=page.getByRole('textbox',{name:'Message X'});await message.fill('Show my saved plan on '+laterDate);await b('Send message').tap();return page.getByTestId('later-routine-day');};
 const routines=async()=>{if(await b('Agenda').isVisible())await b('Agenda').tap();await tab('Coming up').tap();await tab('Routines').tap();};
 try{
  if(process.env.LIFEQUEST_QA_FIXED_NOW)await page.clock.install({time:new Date(process.env.LIFEQUEST_QA_FIXED_NOW)});await page.goto(site);await login('agenda@example.invalid','Agenda Birch');await t('Birch chat check').waitFor();const plan=await openPlan();await plan.getByText('Birch future routine',{exact:true}).waitFor();await plan.getByText('17:00 · 20 min · Effort 2/5',{exact:true}).waitFor();await plan.getByText('Repeating plan',{exact:true}).waitFor();await t('No new task starts').waitFor();assert.equal(await t('A clear page').count(),0);await plan.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/later-routine-plan.png'});await b('Chat').tap();await b('Home').tap();await routines();
  await b('Stop routine Birch future routine').tap();await review.getByText('Birch future routine',{exact:true}).waitFor();await review.getByText(/Every day · 17:00/).waitFor();
  assert.equal(writes.length,0);await b('Keep routine').tap();await b('Stop routine Birch future routine').waitFor();assert.equal(writes.length,0);
  await b('Stop routine Birch future routine').tap();await review.waitFor();await page.screenshot({path:out+'/review.png'});
  await b('Stop routine').tap();await t('No routines yet').waitFor();assert.equal(writes.length,1);
  assert.equal(writes[0].p_source.title,'Birch future routine');assert.equal(writes[0].p_source.clock,'17:00:00');assert.equal(writes[0].expected_zone,'UTC');assert.equal(writes[0].p_source.days.length,7);
  await page.reload();await routines();await t('No routines yet').waitFor();await page.screenshot({path:out+'/restart.png'});
  await b('← Home').tap();await t('0 Coins').waitFor();const afterPlan=await openPlan();await afterPlan.getByText('No verified routine starts on this date.',{exact:true}).waitFor();assert.equal(await afterPlan.getByText('Birch future routine',{exact:true}).count(),0);await b('Chat').tap();await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();
  await login('returning@example.invalid','Returning River');await t('River private task').waitFor();assert.equal(await t('Birch future routine').count(),0);
  assert.equal(writes.length,1);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log('Real credential future routine plan: exact date/clock, reviewed stop/cancel, cold reload, absent plan, separate owner and unchanged wallet PASS');
 }catch(e){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
