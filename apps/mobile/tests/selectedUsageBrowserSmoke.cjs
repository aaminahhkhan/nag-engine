const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8765/';
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-blue-hour-shots';
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true,channel:process.env.LIFEQUEST_QA_BROWSER_CHANNEL||undefined});
 try{
 for(const [width,height] of [[360,780],[390,844],[430,900]]){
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
   const reads=n=>page.getByText(new RegExp('Fictional usage fixture.*reads '+n+'$'));
   await page.goto(url.href);
   await page.getByRole('heading',{name:'App-use promise',exact:true}).waitFor();
   await reads(0).waitFor();
   assert.equal(await btn('Open Android Usage Access').isEnabled(),false);
   await btn('Other app package').tap();
   await page.getByRole('textbox',{name:'App package ID'}).fill('bad');
   assert.equal(await btn('Open Android Usage Access').isEnabled(),false);
   await page.getByRole('textbox',{name:'App package ID'}).fill('com.example.selected');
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
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await page.screenshot({path:out+'/'+width+'-selected-app-review.png'});
   await btn('Start live break reminders').tap();
   await page.getByText('Live status: active',{exact:true}).waitFor();
   await btn('Revoke fictional permission').tap();
   await btn('Check selected app activity').tap();
   await page.getByText('Session or permission changed. No activity result was displayed.').waitFor();
   assert.equal(await page.getByLabel('Observed duration 2 min 0 sec',{exact:true}).count(),0);
   assert.equal(await btn('Check selected app activity').count(),0);
   await page.getByText('Live warnings off',{exact:true}).waitFor();
   await reads(2).waitFor();
   await btn('Grant fictional permission').tap();
   await btn('Check permission again').tap();
   await btn('Instagram').tap();await btn('Start private session').tap();
   await page.getByRole('heading',{name:'Your private session'}).waitFor();
   await btn('Switch fictional owner').tap();
   await page.getByRole('heading',{name:'Choose one app'}).waitFor();
   assert.equal(await btn('Check selected app activity').count(),0);
   await btn('Switch fictional owner').tap();
   await page.getByRole('heading',{name:'Choose one app'}).waitFor();
   await btn('YouTube').tap();await btn('Start private session').tap();
   await btn('Stop and remove selection').tap();
   await page.getByText('Private session stopped. The saved selection is removed.').waitFor();
   await reads(2).waitFor();
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
   console.log(width+'px fictional native-shaped UI: explicit selection/permission, manual read, empty vs positive evidence, revoke, owner switch and stop passed');
  }finally{await ctx.close();}
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
