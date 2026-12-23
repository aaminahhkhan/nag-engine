const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8765/';
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  for(const [width,height] of [[320,700],[390,844],[430,932]]){
   const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true});
   const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
   try{
    const btn=name=>page.getByRole('button',{name,exact:true});
    const summary=count=>page.getByText(count?(count+' stroke'+(count===1?'':'s')+' kept'):'Trace the mist on the glass.',{exact:true});
    await page.goto(url);await btn('More room actions').click();await btn('Play with X').click();await btn('Draw on the rainy window').click();
    const glass=page.getByTestId('room-rain-window-glass');await summary(0).waitFor();await glass.focus();
    await page.keyboard.press('Enter');await page.keyboard.press('ArrowDown');await page.keyboard.press('Space');await summary(1).waitFor();
    await btn('Undo').click();await summary(0).waitFor();
    for(let i=0;i<3;i++){
      await btn('Zoom window').click();await page.getByTestId('rain-illustrated-frame').waitFor();
      const box=await glass.boundingBox();assert(box);
      // Start immediately from the painted zoomed pane and release a real mouse.
      await page.mouse.move(box.x+box.width*.22,box.y+box.height*.18);
      await page.mouse.down();await page.mouse.move(box.x+box.width*.37,box.y+box.height*.30,{steps:8});await page.mouse.up();
      await summary(i+1).waitFor();assert(await page.getByTestId('rain-saved-marks').locator('div').count()>0);
      await btn('Return to window').click();await summary(i+1).waitFor();
    }
    await btn('‹ Back').click();await btn('Draw on the rainy window').click();await summary(3).waitFor();
    // A mobile touch produces a dot and persists it, not a phantom drag.
    const b=await glass.boundingBox();assert(b);await page.touchscreen.tap(b.x+b.width*.22,b.y+b.height*.18);await summary(4).waitFor();
    await btn('Undo').click();await summary(3).waitFor();
    assert.deepEqual(errors,[]);
    console.log('Rain keyboard/real mouse/touch, repeated zoom and persistence PASS',width,height);
   }finally{await ctx.close();}
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
