const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-phone-queue-preview';fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();let step='fixture';
 const errors=[],external=[];const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),result=page.getByTestId('phone-queue-result'),summary=page.getByTestId('phone-queue-summary'),rows=page.getByTestId('phone-queue-row');
 try{
  page.on('pageerror',e=>errors.push(e.message));await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===new URL(site).origin)return route.continue();external.push(u.origin);return route.abort();});
  await page.clock.install({time:new Date('2026-12-23T11:00:00Z')});const url=new URL(site);url.searchParams.set('fixture','phone-queue-review');await page.goto(url.toString());
  await t('Fictional Android-shaped queue · visual QA only').waitFor();await t('Queue reads: 0').waitFor();assert.equal(await result.count(),0);
  step='explicit read exact fictional native trigger queue';
  await b('Review pending Android alerts').tap();await summary.getByText('5 verified queued alerts',{exact:true}).waitFor();
  await t('Queue reads: 1').waitFor();assert.equal(await rows.count(),5);assert.deepEqual(await rows.evaluateAll(n=>n.map(x=>x.textContent.match(/Task start|Task check-in|Study session|Meal\/water window|Prayer start/)[0])),['Task start','Task check-in','Study session','Meal/water window','Prayer start']);
  for(const clock of ['12:00','12:15','12:30','13:00','13:15'])await rows.getByText('23 Dec 2026 · '+clock,{exact:true}).waitFor();
  assert.equal(await result.getByText(/Some app requests could not be matched/).count(),0);
  assert(!/PRIVATE TITLE|PRIVATE BODY|MEDICATION SECRET|foreign-secret/.test(await result.innerText()));
  await summary.scrollIntoViewIfNeeded();assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:out+'/queue-preview-'+w+'.png'});
  const refresh=b('Check pending Android alerts');await refresh.scrollIntoViewIfNeeded();const box=await refresh.boundingBox();assert(box&&box.height>=44&&box.x>=0&&box.x+box.width<=w);
  if(w===390){
   step='actual changes invalidate previous snapshot and surface paused mismatch';
   await b('Fixture controls').tap();await b('Include unverified fixture request').tap();await refresh.tap();await result.getByText(/Some app requests could not be matched/).waitFor();assert.equal(await rows.count(),5);
   await b('Pause fixture task category').tap();await result.getByText('Saved alert settings changed. Check the pending queue again.',{exact:true}).waitFor();assert.equal(await rows.count(),0);
   await refresh.tap();await summary.waitFor();await result.getByText(/2 queued requests remain for a paused saved setting/).waitFor();assert.equal(await rows.getByText('Saved setting paused',{exact:true}).count(),2);
   await b('Pause fixture prayer category').tap();await result.getByText('Saved alert settings changed. Check the pending queue again.',{exact:true}).waitFor();await refresh.tap();await result.getByText(/3 queued requests remain for a paused saved setting/).waitFor();assert.equal(await rows.filter({hasText:'Prayer start'}).getByText('Saved setting paused',{exact:true}).count(),1);
   await b('Hide fixture controls').tap();await summary.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/paused-queue-'+w+'.png'});
   await rows.filter({hasText:'Prayer start'}).evaluate(el=>el.scrollIntoView({block:'center'}));await page.screenshot({path:out+'/prayer-queue-'+w+'.png'});
   await b('Fixture controls').tap();
   await b('Use empty fixture queue').tap();await refresh.tap();await summary.getByText('No verified pending task, study, prayer or meal/water alerts',{exact:true}).waitFor();assert.equal(await rows.count(),0);
   await b('Fail fixture read').tap();await refresh.tap();await result.getByText('Could not verify the pending Android queue. Check again.',{exact:true}).waitFor();assert.equal(await summary.count(),0);
  }
  if(w===430){
   step='other owner never receives prior snapshot; exact expiry and recheck';
   await b('Fixture controls').tap();await b('Switch fixture owner').tap();await b('Hide fixture controls').tap();await result.getByText('Saved alert settings changed. Check the pending queue again.',{exact:true}).waitFor();assert.equal(await rows.count(),0);
   await refresh.tap();await summary.getByText('1 verified queued alert',{exact:true}).waitFor();assert.equal(await rows.count(),1);await rows.getByText('23 Dec 2026 · 13:30',{exact:true}).waitFor();
   await page.clock.fastForward(121000);await result.getByText('This check expired. Check the pending queue again.',{exact:true}).waitFor();assert.equal(await rows.count(),0);
   await refresh.tap();await summary.getByText('1 verified queued alert',{exact:true}).waitFor();
  }
  await b('Close pending alert review').tap();assert.equal(await result.count(),0);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log(w+'px fictional Android-shaped pending queue, exact projection, stale/paused/empty/error/owner handling, no network PASS');
 }catch(e){console.error('FAILED',w,step,(await page.locator('body').innerText().catch(()=>'' )).slice(-2400));await page.screenshot({path:out+'/failure-preview-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
