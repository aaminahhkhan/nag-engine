const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-promise-progress',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});let step='login';try{
 const ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],external=[],writes=[],reads=[];
 page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==new URL(site).origin&&u.origin!==fixture){external.push(u.origin);return route.abort();}
 if(u.origin===fixture){
  if(u.pathname.endsWith('/promises')&&u.searchParams.has('text'))reads.push({text:u.searchParams.get('text'),owner:u.searchParams.get('user_id')});
  if(u.pathname.includes('/rpc/')&&/create.*promise|end.*promise|confirm.*promise|correct.*|checkin_vow|adjust_trust|claim_reward|complete_occurrence/.test(u.pathname))writes.push(u.pathname);
 }return route.continue();});
 const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),panel=page.getByTestId('promise-chat-progress');
 const send=async value=>{await f('Message X').fill(value);await b('Send message').tap();};
 const ready=async()=>{await b('Quick actions').tap();await page.getByRole('tab',{name:'X & me',exact:true}).tap();const p=b('Check promise progress');await p.waitFor();await page.waitForFunction(()=>{const e=Array.from(document.querySelectorAll('[aria-label="Check promise progress"]'))[0];return e&&e.getAttribute('aria-disabled')!=='true'&&!e.disabled;});await b('Close quick actions').tap();};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();await b('Chat with X').tap();await f('Message X').waitFor();await ready();};
 await page.clock.install({time:clock});await page.goto(site);await login('promise-progress@example.invalid','Promise Juniper');
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
 step='duplicate exact wording chooses active or past, no speculative result';
 await send('Show promise progress: Read 20 minutes');await panel.getByText('SAME WORDING · CHOOSE ONE',{exact:true}).waitFor();
 const radio=panel.getByRole('radio',{name:/active Read 20 minutes/});assert.equal(await radio.count(),1);assert.equal(await b('Show selected promise results').isDisabled(),true);await radio.tap();await b('Show selected promise results').tap();
 const week=panel.getByTestId('promise-week-progress');await week.getByRole('heading',{name:'Seven recorded days kept',exact:true}).waitFor();
 assert.equal(await week.getByText('0 broken · 0 corrected · 0 no result saved',{exact:true}).count(),1);
 assert.equal(await week.getByText('X: “Still going. Hm. Not bad.”',{exact:true}).count(),1);assert.equal(reads.length,2);assert(reads.every(r=>r.owner==='eq.'+owner));
 await week.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/promise-seven-'+w+'.png'});assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));
 if(w===390){
  await b('Choose another matching promise').tap();await panel.getByRole('radio',{name:/ended Read 20 minutes/}).tap();await b('Show selected promise results').tap();
  await panel.getByText('Past promise',{exact:true}).waitFor();assert.equal(await week.count(),0);await panel.getByText(/Broken/).first().waitFor();assert.equal(writes.length,0);
 }
 if(w===430){
  step='same-name selection changed during exact verification';
  await b('Choose another matching promise').tap();
  await page.route(url=>url.pathname.endsWith('/rest/v1/promises')&&url.searchParams.get('text')==='eq.Read 20 minutes',async route=>{
   const response=await route.fetch();const data=(await response.json()).map(r=>r.status==='active'?{...r,status:'ended',ends_at:clock.toISOString()}:r);
   return route.fulfill({response,json:data});
  },{times:1});
  await panel.getByRole('radio',{name:/active Read 20 minutes/}).tap();await b('Show selected promise results').tap();
  await panel.getByText(/couldn’t verify this saved history/).waitFor();assert.equal(await week.count(),0);
  await b('Retry promise progress').tap();await panel.getByText('SAME WORDING · CHOOSE ONE',{exact:true}).waitFor();
  await panel.getByRole('radio',{name:/active Read 20 minutes/}).tap();await b('Show selected promise results').tap();await week.getByRole('heading',{name:'Seven recorded days kept',exact:true}).waitFor();
 }
 await b('Close promise progress').tap();assert.equal(await panel.count(),0);
 step='corrected original, gap and actual broken not equated';
 await send('How is my promise "Keep my quiet plan" going?');await week.getByRole('heading',{name:'1 of 7 days recorded kept',exact:true}).waitFor();
 await week.getByText('1 broken · 1 corrected · 4 no result saved',{exact:true}).waitFor();assert.equal(await week.getByText(/Still going/).count(),0);
 await panel.getByText('Corrected to Broken; original retained.',{exact:true}).waitFor();
 await week.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/promise-gaps-'+w+'.png'});await b('Close promise progress').tap();
 step='weekly result never presented as daily streak';
 await send('Show promise progress: Practice weekly');await panel.getByText(/Week ending /).waitFor();assert.equal(await week.count(),0);await b('Close promise progress').tap();
 step='exact wrong title refuses, no guessing';
 await send('Show promise progress: Read 20');await panel.getByText(/No saved promise matches/).waitFor();assert.equal(await week.count(),0);await b('Close promise progress').tap();
 if(w===430){
  step='foreign result response rejected';
  await page.route(url=>url.pathname.endsWith('/rest/v1/promise_results')&&url.searchParams.has('promise_id'),async route=>{const response=await route.fetch();let data=await response.json();if(route.request().url().includes('promise_id=eq.'))data=data.map(r=>({...r,user_id:'foreign'}));return route.fulfill({response,json:data});},{times:1});
  await send('Show promise progress: Keep my quiet plan');await panel.getByText(/couldn’t verify this saved history/).waitFor();assert.equal(await week.count(),0);
  await b('Retry promise progress').tap();await week.getByRole('heading',{name:'1 of 7 days recorded kept',exact:true}).waitFor();await b('Close promise progress').tap();
 }
 step='same real summary inside ordinary Promises route';
 await send('Show promise progress: Keep my quiet plan');await week.waitFor();await panel.getByRole('button',{name:'Open Promises',exact:true}).tap();
 await page.getByRole('heading',{name:'Promises',exact:true}).waitFor();await b('View saved results for Keep my quiet plan').tap();
 const ordinary=page.getByTestId('promise-week-progress');await ordinary.getByText('1 broken · 1 corrected · 4 no result saved',{exact:true}).waitFor();
 await ordinary.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/promise-history-'+w+'.png'});
 await b('Chat').tap();await f('Message X').waitFor();
 if(w===430){
  step='other owner sees no saved promise';
  await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');
  await send('Show promise progress: Keep my quiet plan');await panel.getByText(/No saved promise matches/).waitFor();assert.equal(await week.count(),0);await b('Close promise progress').tap();
 }
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log('PASS: genuine credential exact promise progress / milestones '+w+'px');
 }catch(e){console.error('FAILED at '+step);await browser.contexts()[0]?.pages()[0]?.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
 finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
