const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-signed-in-care';
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'Asia/Karachi'});
 const page=await ctx.newPage(),errors=[],external=[],writes=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{const u=new URL(r.url());if(r.method()==='POST'&&/\/rpc\/(create_task|complete_occurrence|mark_prayer|x_rewards_action|save_reviewed|create_reviewed_task)/.test(u.pathname)){const payload=r.postDataJSON()??{};if(u.pathname.endsWith('x_rewards_action')&&payload.action==='view')return;writes.push(u.pathname);}});
 await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===new URL(site).origin||u.origin==='http://127.0.0.1:18765')return route.continue();external.push(u.origin);return route.abort();});
 const b=name=>page.getByRole('button',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),box=name=>page.getByRole('textbox',{name,exact:true});
 const care=page.getByTestId('daily-care-screen'),water=page.getByTestId('water-total');
 const login=async(email,name)=>{await box('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const helpCare=async()=>{await b('Help').tap();await b('Water & sleep log').tap();await care.waitFor();};
 const signout=async()=>{await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();};
 try{
  if(process.env.LIFEQUEST_QA_FIXED_NOW)await page.clock.install({time:new Date(process.env.LIFEQUEST_QA_FIXED_NOW)});await page.goto(site);await login('agenda@example.invalid','Agenda Birch');await helpCare();
  await water.getByText('0 mL',{exact:true}).waitFor();await b('Record water').tap();
  const chosenDay=await box('Water date').inputValue(),chosenTime=await box('Water time').inputValue();
  assert.match(chosenDay,/^\d{4}-\d{2}-\d{2}$/);assert.match(chosenTime,/^\d{2}:\d{2}$/);
  await box('Amount (mL)').fill('175');await b('Save care record').tap();await water.getByText('175 mL',{exact:true}).waitFor();
  const saved=await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('@lifequest/daily-care/v1/')).map(k=>[k,localStorage.getItem(k)]));
  assert.equal(saved.length,1);const rows=JSON.parse(saved[0][1]).entries;assert.equal(rows.length,1);assert.equal(rows[0].day,chosenDay);assert.equal(rows[0].time,chosenTime);assert.equal(rows[0].ml,175);
  await page.screenshot({path:out+'/saved.png'});await b('Help').tap();await page.getByTestId('lifequest-help').waitFor();
  await b('Home').tap();await helpCare();await water.getByText('175 mL',{exact:true}).waitFor();
  await page.reload();await water.getByText('175 mL',{exact:true}).waitFor();
  // Cold route restore uses the ordinary Health log fallback rather than a stale Help source.
  await b('Health log').tap();await b('Home').tap();await signout();await login('returning@example.invalid','Returning River');await helpCare();
  await water.getByText('0 mL',{exact:true}).waitFor();assert.equal(await t('175 mL').count(),0);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),saved[0][0]),saved[0][1]);
  assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log('Real credential daily care: Help direct and return, exact private record, restart, separate owner, no task/reward writes PASS');
 }catch(e){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
