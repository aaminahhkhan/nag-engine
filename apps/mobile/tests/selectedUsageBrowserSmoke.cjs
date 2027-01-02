const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8765/';
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-blue-hour-shots';
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true,channel:process.env.LIFEQUEST_QA_BROWSER_CHANNEL||undefined});
 try{
 for(const [width,height] of [[320,780],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,locale:'en-GB'});
  try {
   const page=await ctx.newPage();const errors=[],external=[];
   page.on('pageerror',e=>errors.push(e.message));
   const url=new URL(site);url.searchParams.set('fixture','usage-review');
   await page.route('**/*',route=>{
     if(new URL(route.request().url()).origin===url.origin)return route.continue();
     external.push(route.request().url());return route.abort();
   });
   await page.clock.install({time:new Date('2026-12-23T12:00:00Z')});
   const btn=name=>page.getByRole('button',{name,exact:true});
   const screen=page.getByTestId('selected-usage-screen');
   const reads=n=>page.getByText(new RegExp('Fictional usage fixture.*reads '+n+'$'));
   await page.goto(url.href);
   await page.getByRole('heading',{name:'App-use promise',exact:true}).waitFor();
   await reads(0).waitFor();
   assert.equal(await btn('Open Android Usage Access').isEnabled(),false);
   await btn('Other app package').tap();
   assert.equal(await btn('Other app package').getAttribute('aria-pressed'),'true');
   await page.getByRole('textbox',{name:'App package ID'}).fill('bad');
   assert.equal(await btn('Open Android Usage Access').isEnabled(),false);
   await page.getByRole('textbox',{name:'App package ID'}).fill('com.example.selected');
   await screen.screenshot({path:out+'/'+width+'-selected-app-choose.png'});
   await btn('Open Android Usage Access').tap();
   await page.getByText('Fictional permission settings opened').waitFor();
   await btn('Grant fictional permission').tap();
   await btn('Check permission again').tap();
   await btn('Start private session').tap();
   await page.getByRole('heading',{name:'Your private session'}).waitFor();
   await reads(0).waitFor();
   await page.getByText('Live status: off',{exact:true}).waitFor();
   await btn('Start live break reminders').tap();
   await page.getByText('Notifications are off. Enable them before starting live warnings.',{exact:true}).waitFor();
   await btn('Grant fictional notification permission').tap();
   await btn('Invalidate session during notification permission').tap();
   await btn('Start live break reminders').tap();
   await page.getByText('Private session changed while enabling notifications. Start a new session explicitly.').waitFor();
   await page.getByRole('heading',{name:'Choose one app'}).waitFor();
   assert.equal(await btn('Start live break reminders').count(),0);
   await reads(0).waitFor();
   await btn('Start private session').tap();
   await page.getByRole('heading',{name:'Your private session'}).waitFor();
   await btn('Start live break reminders').tap();
   await page.getByText('Live status: active',{exact:true}).waitFor();
   await screen.screenshot({path:out+'/'+width+'-selected-app-active.png'});
   await btn('Stop live break reminders').tap();
   await page.getByText('Live status: off',{exact:true}).waitFor();
   await reads(0).waitFor();
   // A manual read only; not a live warning or a trust outcome.
   await btn('Check selected app activity').tap();
   await page.getByText(/Android returned no closed activity events/).waitFor();
   await reads(1).waitFor();
   await page.clock.setSystemTime(new Date('2026-12-23T12:03:00Z'));
   await btn('Check selected app activity').tap();
   await page.getByLabel('Observed duration 2 min 0 sec',{exact:true}).waitFor();
   await reads(2).waitFor();
   // Only an explicit receipt review reads the separate local post history.
   // The fixture supplies synthetic posts, never real Android usage evidence.
   await page.getByText('Fictional receipt reads 0 · empty',{exact:true}).waitFor();
   await btn('Review posted reminders').tap();
   const receipts=page.getByTestId('usage-receipt-review');
   await receipts.getByText('No posted reminders recorded for this private session.',{exact:true}).waitFor();
   await reads(2).waitFor();
   await btn('Close reminder review').tap();assert.equal(await receipts.count(),0);
   await page.clock.setSystemTime(new Date('2026-12-23T12:35:00Z'));
   await btn('Cycle fictional receipt evidence').tap();
   await btn('Review posted reminders').tap();
   await receipts.getByRole('heading',{name:'2 posted reminders',exact:true}).waitFor();
   await receipts.getByText('Second break reminder posted',{exact:true}).waitFor();
   await receipts.getByText(/X posted a response after a verified break/).waitFor();
   await receipts.getByText('First break reminder posted',{exact:true}).waitFor();
   await receipts.getByText(/20 min 59 sec elapsed to post/).waitFor();
   await receipts.getByText(/30 min 59 sec elapsed to post/).waitFor();
   assert.equal(await page.getByLabel('Observed duration 2 min 0 sec',{exact:true}).count(),0,'Earlier manual snapshot is not mixed with receipt review');
   for(const label of ['Start live break reminders','Check live service status','Review posted reminders','Check selected app activity'])assert.equal(await btn(label).count(),0,'Focused review hides inactive session controls');
   for(const label of ['Close reminder review','Refresh reminder review']){const rect=await btn(label).boundingBox();assert(rect&&rect.height>=44&&rect.width>=44,label+' remains an accessible touch target');}
   await page.getByText('Fictional receipt reads 2 · posted',{exact:true}).waitFor();
   await reads(2).waitFor();
   await receipts.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/'+width+'-selected-app-receipts.png'});
   // Six distinct fictional posts across three episodes. The exact
   // older page is read from the same review snapshot, not another query.
   await page.clock.setSystemTime(new Date('2026-12-23T16:05:00Z'));
   await btn('Cycle fictional receipt evidence').tap();
   await btn('Refresh reminder review').tap();
   await receipts.getByRole('heading',{name:'6 posted reminders',exact:true}).waitFor();
   await receipts.getByText('Showing 1–5 of 6 posted reminders',{exact:true}).waitFor();
   assert.equal(await btn('Newer reminders').isEnabled(),false);
   await btn('Older reminders').tap();
   await receipts.getByText('Showing 6 of 6 posted reminders',{exact:true}).waitFor();
   assert.equal(await receipts.getByText('First break reminder posted',{exact:true}).count(),1);
   assert.equal(await receipts.getByText('Second break reminder posted',{exact:true}).count(),0);
   assert.equal(await btn('Older reminders').isEnabled(),false);
   await page.getByText('Fictional receipt reads 3 · many',{exact:true}).waitFor();
   await receipts.getByText('Showing 6 of 6 posted reminders',{exact:true}).scrollIntoViewIfNeeded();
   await page.screenshot({path:out+'/'+width+'-selected-app-older-receipts.png'});
   await btn('Newer reminders').tap();
   await receipts.getByText('Showing 1–5 of 6 posted reminders',{exact:true}).waitFor();
   await btn('Cycle fictional receipt evidence').tap();
   await btn('Refresh reminder review').tap();
   await receipts.getByText('Reminder history could not be verified. Nothing was scored.',{exact:true}).waitFor();
   assert.equal(await receipts.getByText(/posted a response after a verified break/).count(),0);
   await btn('Close reminder review').tap();
   await page.getByLabel('Observed duration 2 min 0 sec',{exact:true}).waitFor();
   await reads(2).waitFor();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   const targets=await Promise.all([btn('Check selected app activity').boundingBox(),btn('Start live break reminders').boundingBox(),btn('Stop and remove selection').boundingBox()]);
   assert(targets.every(r=>r&&r.width>=44&&r.height>=44),'Every real session action keeps 44px touch targets');
   const surface=async locator=>locator.evaluate(el=>getComputedStyle(el).backgroundColor);
   assert.notEqual(await surface(btn('Check selected app activity')),await surface(btn('Start live break reminders')),'Manual check is visually primary, live warnings secondary');
   await screen.screenshot({path:out+'/'+width+'-selected-app-review.png'});
   await btn('Start live break reminders').tap();
   await page.getByText('Live status: active',{exact:true}).waitFor();
   await btn('Cycle fictional receipt evidence').tap(); // foreign -> empty
   await btn('Review posted reminders').tap();
   await receipts.getByText('No posted reminders recorded for this private session.',{exact:true}).waitFor();
   assert.equal(await btn('Stop live break reminders').isEnabled(),true,'Active service has a visible stop control even while viewing receipts');
   // Actual native run showed a successful tray stop but the old active
   // label remained. The fixture simulates an external stop without a
   // React state change; status-only refresh must not query more receipts.
   await btn('Stop fictional service from tray').tap();
   await page.clock.runFor(2000);
   await page.getByText('Live status: off',{exact:true}).waitFor();
   assert.equal(await btn('Stop live break reminders').count(),0);
   await receipts.getByText('No posted reminders recorded for this private session.',{exact:true}).waitFor();
   await page.getByText('Fictional receipt reads 5 · empty',{exact:true}).waitFor();
   await page.getByText('Live status: off',{exact:true}).scrollIntoViewIfNeeded();
   await page.screenshot({path:out+'/'+width+'-selected-app-tray-stopped.png'});
   await reads(2).waitFor();
   await btn('Close reminder review').tap();
   await btn('Start live break reminders').tap();await page.getByText('Live status: active',{exact:true}).waitFor();
   await btn('Review posted reminders').tap();
   await receipts.getByText('No posted reminders recorded for this private session.',{exact:true}).waitFor();
   await btn('Revoke fictional permission').tap();
   await btn('Refresh reminder review').tap();await page.getByText('Session or permission changed. No reminder history was displayed.').waitFor();
   assert.equal(await receipts.count(),0);
   assert.equal(await page.getByLabel('Observed duration 2 min 0 sec',{exact:true}).count(),0);
   assert.equal(await btn('Check selected app activity').count(),0);
   await page.getByText('Live warnings off',{exact:true}).waitFor();
   await reads(2).waitFor();
   await btn('Grant fictional permission').tap();
   await btn('Check permission again').tap();
   await btn('Instagram').tap();await btn('Start private session').tap();
   await page.getByRole('heading',{name:'Your private session'}).waitFor();
   if(width===320){
     await btn('Revoke fictional permission').tap();await btn('Check selected app activity').tap();
     await page.getByText('Session or permission changed. No activity result was displayed.').waitFor();
     assert.equal(await btn('Check selected app activity').count(),0);
     await btn('Grant fictional permission').tap();await btn('Check permission again').tap();await btn('Instagram').tap();await btn('Start private session').tap();
     await page.getByRole('heading',{name:'Your private session'}).waitFor();
   }
   await btn('Switch fictional owner').tap();
   await page.getByRole('heading',{name:'Choose one app'}).waitFor();
   assert.equal(await btn('Check selected app activity').count(),0);
   assert.equal(await receipts.count(),0);
   assert.equal(await btn('Review posted reminders').count(),0);
   await btn('Switch fictional owner').tap();
   await page.getByRole('heading',{name:'Choose one app'}).waitFor();
   await btn('YouTube').tap();await btn('Start private session').tap();
   await btn('Stop and remove selection').tap();
   await page.getByText('Private session stopped. The saved selection is removed.').waitFor();
   await reads(2).waitFor();
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
   console.log(width+'px fictional native-shaped UI: explicit selection/permission, manual read, posted-only focused receipt review, foreign refusal, no additional activity read, revoke, owner switch and stop passed');
  }finally{await ctx.close();}
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
