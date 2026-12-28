const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8765/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-room-quiet-habits';
fs.mkdirSync(out,{recursive:true});
async function check(browser,w,h){
 const reduced=w===430;
 const page=await browser.newPage({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:reduced?'reduce':'no-preference'});
 page.setDefaultTimeout(10000);
 const b=n=>page.getByRole('button',{name:n,exact:true}), chair=page.getByTestId('x-chair'),rug=page.getByTestId('x-rug'),walk=page.getByTestId('room-idle-actor');
 const reading=page.getByTestId('x-chair-reading'),lift=page.getByTestId('x-chair-page-lift'),settle=page.getByTestId('x-chair-page-settle'),gaze=page.getByTestId('x-rug-window-gaze');
 const beats=()=>Promise.all([reading.count(),lift.count(),settle.count(),gaze.count()]);
 const advance=async n=>{await page.clock.fastForward(n);await page.clock.runFor(55)};
 const visibility=async state=>page.evaluate(value=>{Object.defineProperty(document,'visibilityState',{configurable:true,value});document.dispatchEvent(new Event('visibilitychange'));},state);
 try{
  const initial=Date.now();await page.clock.install({time:initial});await page.clock.pauseAt(initial+1000);
  await page.goto(site);await chair.waitFor();await page.clock.runFor(300);
  assert.deepEqual(await beats(),[0,0,0,0]);
  const first=await chair.boundingBox();
  await advance(12_100);await reading.waitFor();assert.equal(await chair.count()+await rug.count()+await walk.count(),1);
  const sprite=await reading.boundingBox();const seated=await chair.boundingBox();const art=await page.getByTestId('x-chair-sprite-image').boundingBox();
  assert(sprite&&seated&&Math.abs(sprite.width/sprite.height-73/116)<.015,'Pixel overlays must match the source aspect ratio');
  assert(art&&Math.abs((sprite.x+sprite.width/2)-(art.x+art.width/2))<1&&Math.abs((sprite.y+sprite.height/2)-(art.y+art.height/2))<1,'Open pages align with the actual sprite, not the taller/narrower hit target');
  assert.deepEqual(seated,first,'A reading habit may not slide X off his seat');
  await page.screenshot({path:path.join(out,'reading-'+w+'.png')});
  if(!reduced){
   await advance(4_300);
   async function reach(stage,maxSteps){for(let i=0;i<maxSteps;i++){if(await stage.count())return;await page.clock.runFor(25);}assert.equal(await stage.count(),1,'Expected the distinct pixel animation beat');}
   await reach(lift,35);assert.equal(await reading.count(),0);
   await page.screenshot({path:path.join(out,'turn-'+w+'.png')});
   await reach(settle,20);await reach(reading,20);
  }else{
   await advance(5_100);assert.equal(await reading.count(),1);assert.equal(await lift.count()+await settle.count(),0);
  }
  // One poke interrupts the real reading state; only the existing seated
  // actor and the contextual reply survive, never a second character.
  await chair.tap();
  await page.clock.runFor(100);
  assert.deepEqual(await beats(),[0,0,0,0]);assert.equal(await chair.count(),1);
  const line=page.getByText(/Oh\. One sec, let me finish this line\.|I was in the middle of a page\.|book down\. What is it\?|I nearly lost my place\.|I was just reading\./);
  await line.waitFor();await page.screenshot({path:path.join(out,'interrupted-'+w+'.png')});
  // End the current speech then hold a full quiet interval before the next cue.
  await page.clock.runFor(6_100);await advance(12_100);await reading.waitFor();
  await b('Drawer').tap();await page.getByRole('dialog',{name:'The drawer'}).waitFor();assert.deepEqual(await beats(),[0,0,0,0]);
  await advance(80_000);await b('Back to room').tap();await chair.waitFor();assert.deepEqual(await beats(),[0,0,0,0]);
  await advance(11_000);assert.deepEqual(await beats(),[0,0,0,0]);
  await advance(1_100);await reading.waitFor();
  await visibility('hidden');await advance(80_000);assert.deepEqual(await beats(),[0,0,0,0]);await visibility('visible');await page.clock.runFor(100);
  await advance(11_000);assert.deepEqual(await beats(),[0,0,0,0]);await advance(1_100);await reading.waitFor();
  // Wrapped visibility events have to invalidate the old interval even if React
  // batches both values before paint.
  await page.evaluate(()=>{for(const state of ['hidden','visible']){Object.defineProperty(document,'visibilityState',{configurable:true,value:state});document.dispatchEvent(new Event('visibilitychange'));}});
  await page.clock.runFor(100);assert.deepEqual(await beats(),[0,0,0,0]);
  await advance(38_100);
  if(!reduced){
   await walk.waitFor();
   // React commits the rise→walk animation on a separate frame. A long
   // single fake-clock jump can finish before the second effect starts on a
   // loaded runner. Advance bounded frames, requiring a real arrival and
   // never bypassing the one-actor walk.
   for(let i=0;i<60&&!(await rug.count());i++){
    assert.equal(await chair.count()+await rug.count()+await walk.count(),1);
    await page.clock.runFor(50);
   }
   assert.equal(await rug.count(),1,'X must finish the complete walk within three simulated seconds');
  }
  await rug.waitFor();const standing=await rug.boundingBox();
  await advance(10_100);await gaze.waitFor();assert.equal(await chair.count()+await rug.count()+await walk.count(),1);
  assert.deepEqual(await rug.boundingBox(),standing,'Turning toward the window must retain the floor anchor');
  assert.equal(await gaze.evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).a),-1);
  await page.screenshot({path:path.join(out,'gaze-'+w+'.png')});
  await advance(6_000);assert.equal(await gaze.count(),0);assert.deepEqual(await rug.boundingBox(),standing);
  // A real user-controlled desk focus has the same visible open book, and
  // pausing keeps the original closed-book pose; no autonomous walk overrides it.
  const desk=page.getByRole('dialog',{name:'On the desk',exact:true});
  await b('Desk').tap();
  await desk.waitFor();
  assert.equal(await b('‹ Home').count(),0,'Home stays outside the active Desk panel');
  await page.keyboard.press('Escape');
  await desk.waitFor({state:'hidden'});
  await b('Desk').tap();
  await b('Start 10 min').tap();await page.getByRole('img',{name:'X is reading alongside you',exact:true}).waitFor();await page.clock.runFor(150);await reading.waitFor();
  await advance(39_000);assert.equal(await reading.count(),1);assert.equal(await walk.count()+await gaze.count(),0);
  await page.screenshot({path:path.join(out,'focus-reading-'+w+'.png')});
  await b('Open desk timer').tap();await b('Pause study').tap();await b('Resume study').waitFor();
  const clock=desk.getByLabel(/^Time remaining /);
  const pausedTime=await clock.innerText();
  await b('End study early').tap();await b('End and bookmark').waitFor();
  await page.keyboard.press('Escape');
  await desk.waitFor({state:'hidden'});assert.equal(await reading.count(),0);
  await page.clock.runFor(3000);
  await b('Open desk timer').tap();await b('Resume study').waitFor();
  assert.equal(await clock.innerText(),pausedTime,'Closing the panel preserves the exact paused time');
  assert.equal(await b('End and bookmark').count(),0,'Reopening does not revive the dismissed stop confirmation');
  await b('Close').tap();
  await b('Open desk timer').tap();await b('Resume study').tap();await b('Pause study').waitFor();await b('Close').tap();await page.clock.runFor(150);await reading.waitFor();assert.equal(await gaze.count(),0);
  console.log(w+'px quiet book/page, contextual poke, physical window gaze, interruption/reset, reading focus and reduced-motion policy PASS');
 }catch(e){console.error('stage:',await page.locator('body').innerText().catch(()=>''));await page.screenshot({path:path.join(out,'failure-'+w+'.png')}).catch(()=>{});throw e;}
 finally{await page.close();}
}
(async()=>{const browser=await chromium.launch({headless:true});try{for(const [w,h] of [[320,640],[390,844],[430,900]])await check(browser,w,h);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
