const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-promise-recap-shots',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);
const baseline=process.env.LIFEQUEST_QA_PROMISE_RECAP_BASELINE==='1',dense=process.env.LIFEQUEST_QA_PROMISE_RECAP_DENSE==='1';
fs.mkdirSync(out,{recursive:true});assert(Number.isFinite(+clock));
(async()=>{
 const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?640:w===360?780:w===430?900:844},isMobile:true,hasTouch:true,timezoneId:w===430||w===360?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),panel=page.getByTestId('promise-chat-recap'),progress=page.getByTestId('promise-chat-progress');
 const errors=[],writes=[],external=[],exactReads=[],historyReads=[];let stage='login',mutate='',mutations=0,held,release;
 const send=async value=>{await f('Message X').fill(value);await b('Send message').tap();};
 const ready=async()=>{await b('Quick actions').tap();await page.getByRole('tab',{name:'X & me',exact:true}).tap();await b('Check promise progress').waitFor();await page.waitForFunction(()=>document.querySelector('[aria-label="Check promise progress"]')?.getAttribute('aria-disabled')!=='true');await b('Close quick actions').tap();};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();await b('Chat with X').tap();await f('Message X').waitFor();await ready();};
 const snap=async name=>{assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
 const readyRecap=async n=>{await panel.getByText(n+' saved active promise'+(n===1?'':'s')+'.',{exact:true}).waitFor();};
 const row=label=>panel.getByTestId('active-promise-recap-row').filter({hasText:label});
 const inFeed=async (target,minHeight=0)=>{await target.waitFor();const box=await target.boundingBox(),feed=await page.getByTestId('chat-conversation-feed').boundingBox();assert(box&&feed&&box.height>=minHeight&&box.y>=feed.y-1&&box.y+box.height<=feed.y+feed.height+1,JSON.stringify({box,feed}));};

 const review=async label=>{const target=row(label).getByRole('button',{name:/Review saved results/});assert.equal(await target.count(),1);await target.tap();await progress.getByRole('heading',{name:'Saved promise progress',exact:true}).waitFor();};
 const back=async n=>{await b('Back to saved promises').tap();await readyRecap(n);};
 await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
  if(u.pathname.endsWith('/promises')&&u.searchParams.get('status')==='eq.active'&&!u.searchParams.has('id')&&mutate==='held-list'&&mutations===0){
   mutations++;held?.();await new Promise(resolve=>release=resolve);return route.continue();
  }
  if(u.pathname.endsWith('/promises')&&u.searchParams.get('status')==='eq.active'&&!u.searchParams.has('id')&&mutate==='partial-list'&&mutations===0){
   mutations++;const res=await route.fetch(),data=await res.json();assert(data.length===4);return route.fulfill({response:res,json:data.slice(0,-1)});
  }
  if(u.pathname.endsWith('/promises')&&u.searchParams.has('id')){
   exactReads.push({id:u.searchParams.get('id'),owner:u.searchParams.get('user_id')});
   if(mutate==='foreign'&&mutations===0){mutations++;const res=await route.fetch(),data=await res.json();return route.fulfill({response:res,json:data.map(r=>({...r,user_id:crypto.randomUUID()}))});}
   if(mutate==='changed'&&mutations===1){mutations++;const res=await route.fetch(),data=await res.json();return route.fulfill({response:res,json:data.map(r=>({...r,params:{...r.params,private_variant:'changed'}}))});}
   if(mutate==='changed')mutations++;
   if(mutate==='held'&&mutations===0){mutations++;held?.();await new Promise(resolve=>release=resolve);return route.continue().catch(()=>{});}
  }
  if(u.pathname.endsWith('/promise_results')&&u.searchParams.has('promise_id'))historyReads.push(u.searchParams.get('promise_id'));
  if(req.method()==='PATCH'||req.method()==='DELETE'||u.pathname.includes('/rpc/')&&/create.*promise|end.*promise|reviewed_vow_checkin|correct.*result|adjust_trust|claim_reward|complete_occurrence/.test(u.pathname))writes.push(u.pathname);
  return route.continue();
 });
 try{
  await page.goto(site);await login('promise-progress@example.invalid','Promise Juniper');
  stage='ordinary recap';
  if(w===390&&!dense&&!baseline){mutate='partial-list';mutations=0;await send('What did I promise?');await panel.getByText(/couldn’t verify your saved promises/).waitFor();assert.equal(await panel.getByTestId('active-promise-recap-row').count(),0);assert.equal(mutations,1);await snap('partial-list-refused');mutate='';await b('Retry promise recap').tap();await panel.getByText('Read 20 minutes',{exact:true}).waitFor();}
  else{await send('What did I promise?');if(dense)await panel.getByRole('heading',{name:'Your saved promises'}).waitFor();else await panel.getByText('Read 20 minutes',{exact:true}).waitFor();}
  if(baseline){
   assert.equal(await panel.getByRole('button',{name:/Review saved results/}).count(),0);assert.equal(await panel.getByRole('button',{name:'Open Promises',exact:true}).count(),1);await panel.getByRole('heading',{name:'Your saved promises'}).scrollIntoViewIfNeeded();await snap('before-recap');
   await b('Close promise recap').tap();await send('Show promise progress: Read 20 minutes');await progress.getByText('SAME WORDING · CHOOSE ONE',{exact:true}).waitFor();await snap('before-typed-duplicate');assert.deepEqual(writes,[]);console.log('BASELINE direct review missing at '+w);return;
  }
  await readyRecap(dense?12:4);
  if(w===320){await page.waitForTimeout(350);await inFeed(panel.getByRole('heading',{name:'Your saved promises',exact:true}));await inFeed(panel.getByTestId('active-promise-recap-row').first().getByRole('button',{name:/Review saved results/}),44);}
  await snap('recap');
  if(dense){
   stage='dense legacy saved promises with duplicate wording';
   await panel.getByText('Showing 1–4 of 12',{exact:true}).waitFor();
   await panel.getByRole('button',{name:'Next promises'}).tap();await panel.getByText('Showing 5–8 of 12',{exact:true}).waitFor();
   await f('Find a saved promise').fill('Legacy shared promise');await panel.getByText('Showing 1–2 of 2',{exact:true}).waitFor();
   const matches=row('Legacy shared promise');assert.equal(await matches.count(),2);
   await matches.nth(1).getByRole('button',{name:/Review saved results/}).tap();await progress.getByText(/Active promise/).waitFor();await progress.getByText(/Broken/).first().waitFor();assert.equal(await progress.getByText('SAME WORDING · CHOOSE ONE').count(),0);await snap('dense-exact');await b('Back to saved promises').tap();await panel.getByText('Showing 1–2 of 2',{exact:true}).waitFor();assert.equal(await f('Find a saved promise').inputValue(),'Legacy shared promise');await snap('dense-return');
   await f('Find a saved promise').fill('nonexistent');await panel.getByText('No active promises match that search.',{exact:true}).waitFor();await b('Clear promise search').tap();await readyRecap(12);
   assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS dense exact same-wording selection and search return');return;
  }
  stage='direct exact active row, despite ended row with identical title';
  await review('Read 20 minutes');await progress.getByTestId('promise-week-progress').getByRole('heading',{name:'Seven recorded days kept',exact:true}).waitFor();assert.equal(await progress.getByText('SAME WORDING · CHOOSE ONE').count(),0);
  assert(exactReads.length>=2);assert.equal(exactReads.at(-1).id,exactReads.at(-2).id);assert(historyReads.includes(exactReads.at(-1).id));if(w===320){await page.waitForTimeout(350);await inFeed(b('Back to saved promises'),44);await snap('exact-focused-header');}await snap('exact-seven');
  if(w===360){
   stage='selected review crosses the actual UTC profile midnight';assert.equal(clock.toISOString(),'2026-12-23T23:55:00.000Z');
   const moved=await fetch(fixture+'/qa/advance-calendar',{method:'POST',headers:{apikey:'local-signed-in-fixture-only','Content-Type':'application/json','X-LifeQuest-QA-Control':'local-fixture-clock'},body:JSON.stringify({expected_now:clock.toISOString().replace('.000Z','+00:00'),seconds:360})});assert.equal(moved.status,200,await moved.clone().text());await page.clock.fastForward(360000);
   await progress.waitFor({state:'hidden'});await readyRecap(4);await snap('midnight-recap');
   await review('Read 20 minutes');await progress.getByTestId('promise-week-progress').getByRole('heading',{name:'6 of 7 days recorded kept',exact:true}).waitFor();
   await progress.getByText('17 Dec 2026 – 23 Dec 2026',{exact:true}).waitFor();await snap('midnight-fresh-week');
   assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS 360 exact calendar rollover and fresh six-record week');return;
  }
  await back(4);
  stage='corrected result preserved and separate weekly result';
  await review('Keep my quiet plan');await progress.getByText(/Corrected to Broken; original retained/).waitFor();await snap('corrected');await back(4);
  await review('Practice weekly');await progress.getByText(/Week ending/).waitFor();await snap('weekly');await back(4);
  if(w===320){
   stage='optional free-time choice is replaced by explicitly requested recap';await b('Close promise recap').tap();await send('I have 25 minutes free');
   const choice=page.getByTestId('chat-free-time-choice');await choice.waitFor();
   await send('What did I promise?');await readyRecap(4);assert.equal(await choice.count(),0);await snap('focused-recap-after-choice');
  }
  if(w===390){
   stage='same selected record now changed during second exact read';mutate='changed';mutations=0;await review('Read 20 minutes');await progress.getByText(/couldn’t verify this saved history/).waitFor();assert.equal(await progress.getByTestId('promise-week-progress').count(),0);assert.equal(mutations,2);await snap('changed-refused');mutate='';await b('Back to saved promises').tap();await readyRecap(4);
   stage='foreign exact selected row';mutate='foreign';mutations=0;await review('Read 20 minutes');await progress.getByText(/couldn’t verify this saved history/).waitFor();assert.equal(await progress.getByTestId('promise-week-progress').count(),0);assert.equal(mutations,1);mutate='';await back(4);
   stage='held selected read cancelled by Back';mutate='held';mutations=0;const wait=new Promise(resolve=>held=resolve);await review('Read 20 minutes');await wait;await b('Back to saved promises').tap();release?.();mutate='';await readyRecap(4);assert.equal(await progress.count(),0);
   stage='held recap cannot steal unsent composer focus';await b('Close promise recap').tap();mutate='held-list';mutations=0;const waiting=new Promise(resolve=>held=resolve);await send('What did I promise?');await waiting;
   await f('Message X').fill('My unsent thought');await f('Message X').focus();assert(await f('Message X').evaluate(el=>document.activeElement===el));release?.();mutate='';await readyRecap(4);await page.waitForTimeout(450);assert.equal(await f('Message X').inputValue(),'My unsent thought');assert(await f('Message X').evaluate(el=>document.activeElement===el),'Saved review must not blur unsent composer');await snap('unsent-focus-preserved');await f('Message X').fill('');await b('Close promise recap').tap();
  }
  if(w===430){
   stage='normal Promises route and other account';
   await b('Open Promises').tap();await page.getByRole('heading',{name:'Promises',exact:true}).waitFor();await b('Chat').tap();await f('Message X').waitFor();
   await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');
   await send('What did I promise?');await panel.getByText('No saved active promises.',{exact:true}).waitFor();assert.equal(await panel.getByText('Read 20 minutes').count(),0);await snap('other-owner');
  }
  assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS '+w+' exact recap row, original corrected and weekly results, guarded back, no writes');
 }catch(e){console.error('FAILED',stage,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-4000),{writes,errors,external,exactReads,historyReads});await snap('failure').catch(()=>{});throw e;}finally{release?.();await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
