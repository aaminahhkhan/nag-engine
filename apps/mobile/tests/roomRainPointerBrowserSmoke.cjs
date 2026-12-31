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
    await page.addInitScript(()=>{
     const NativeResizeObserver=window.ResizeObserver;
     const held=[];
     window.releaseRainLayout=()=>{
      window.holdRainLayout=false;
      while(held.length)held.shift()();
     };
     window.ResizeObserver=class extends NativeResizeObserver {
      constructor(callback){
       super((entries,observer)=>{
        const ready=entries.filter(entry=>{
         if(!window.holdRainLayout||entry.target.dataset.testid!=='room-rain-window-glass')return true;
         held.push(()=>callback([entry],observer));
         return false;
        });
        if(ready.length)callback(ready,observer);
       });
      }
     };
     window.rainLayoutIsHeld=()=>held.length>0;
    });
    const btn=name=>page.getByRole('button',{name,exact:true});
    const summary=count=>page.getByText(count?(count+' stroke'+(count===1?'':'s')+' kept'):'Trace the mist on the glass.',{exact:true});
    const openRain=async tab=>{
     await tab.goto(url);
     for(const name of ['More room actions','Play with X','Draw on the rainy window']){
      await tab.getByRole('button',{name,exact:true}).click();
     }
    };
    const readDrawings=tab=>tab.evaluate(()=>Object.entries(localStorage)
     .filter(([key])=>key.startsWith('@lifequest/rain-drawing/v1/')));
    await openRain(page);
    const glass=page.getByTestId('room-rain-window-glass');await summary(0).waitFor();await glass.focus();
    assert.deepEqual(await readDrawings(page),[],'Opening an empty pane does not create a saved drawing');
    await page.keyboard.press('Enter');await page.keyboard.press('ArrowDown');await page.keyboard.press('Space');await summary(1).waitFor();
    await btn('Undo').click();await summary(0).waitFor();
    const beforeCancelled=await readDrawings(page);
    await btn('Zoom window').click();
    const zoomFrame=page.getByTestId('rain-illustrated-frame');
    await zoomFrame.waitFor();
    const start=await glass.boundingBox();assert(start);
    await page.mouse.move(start.x+start.width*.22,start.y+start.height*.18);
    await page.mouse.down();
    await page.mouse.move(start.x+start.width*.37,start.y+start.height*.30,{steps:6});
    await page.keyboard.press('Escape');
    assert(await zoomFrame.isVisible(),'Escape cancels the held trace before leaving the zoomed glass');
    await page.mouse.up();
    await summary(0).waitFor();
    assert.deepEqual(await readDrawings(page),beforeCancelled,'Releasing a cancelled trace cannot save it');

    const touch=await ctx.newCDPSession(page);
    await glass.evaluate(node=>node.addEventListener('gotpointercapture',event=>{
     if(event.pointerType==='touch')node.dataset.qaTouchCaptured='true';
    },{once:true}));
    await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{
     x:Math.round(start.x+start.width*.22),y:Math.round(start.y+start.height*.18),
    }]});
    await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{
     x:Math.round(start.x+start.width*.37),y:Math.round(start.y+start.height*.30),
    }]});
    assert.equal(await glass.getAttribute('data-qa-touch-captured'),'true','The real finger began a captured trace before rotation');
    await page.setViewportSize({width:height,height:width});
    await page.waitForFunction(before=>{
     const after=document.querySelector('[data-testid="room-rain-window-glass"]').getBoundingClientRect();
     return after.x!==before.x||after.y!==before.y||
      after.width!==before.width||after.height!==before.height;
    },start);
    await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await page.setViewportSize({width,height});
    await summary(0).waitFor();
    assert.deepEqual(await readDrawings(page),beforeCancelled,'Rotating while touching glass cannot save a distorted trace');
    await touch.detach();
    await btn('Return to window').click();
    for(let i=0;i<3;i++){
      if(i===0)await page.evaluate(()=>{window.holdRainLayout=true;});
      await btn('Zoom window').click();await page.getByTestId('rain-illustrated-frame').waitFor();
      const box=await glass.boundingBox();assert(box);
      // Start immediately from the painted zoomed pane and release a real mouse.
      await page.mouse.move(box.x+box.width*.22,box.y+box.height*.18);
      await page.mouse.down();
      await page.mouse.move(box.x+box.width*.37,box.y+box.height*.30,{steps:8});
      if(i===0){
       await page.waitForFunction(()=>window.rainLayoutIsHeld());
       // Deliver the real zoom notification during the active mouse stroke.
       await page.evaluate(async()=>{
        window.releaseRainLayout();
        for(let frame=0;frame<3;frame++)await new Promise(requestAnimationFrame);
       });
      }
      await page.mouse.up();
      await summary(i+1).waitFor();assert(await page.getByTestId('rain-saved-marks').locator('div').count()>0);
      await btn('Return to window').click();await summary(i+1).waitFor();
    }
    await btn('‹ Back').click();await btn('Draw on the rainy window').click();await summary(3).waitFor();
    // A mobile touch produces a dot and persists it, not a phantom drag.
    const b=await glass.boundingBox();assert(b);await page.touchscreen.tap(b.x+b.width*.22,b.y+b.height*.18);await summary(4).waitFor();
    await btn('Undo').click();await summary(3).waitFor();
    const beforePeer=await readDrawings(page);
    assert.equal(beforePeer.length,1);
    const peer=await ctx.newPage();
    peer.on('pageerror',e=>errors.push(e.message));
    await openRain(peer);
    await peer.getByText('3 strokes kept',{exact:true}).waitFor();
    assert.deepEqual(await readDrawings(peer),beforePeer,'Opening a saved pane leaves its exact bytes alone');
    await peer.getByRole('button',{name:'Clear',exact:true}).click();
    await page.bringToFront();
    const bounds=await glass.boundingBox();assert(bounds);
    await page.touchscreen.tap(bounds.x+bounds.width*.23,bounds.y+bounds.height*.19);
    await summary(4).waitFor();
    const newer=await readDrawings(page);
    assert.equal(JSON.parse(newer[0][1]).strokes.length,4);
    await peer.bringToFront();
    await peer.getByRole('button',{name:'Confirm clear',exact:true}).click();
    await peer.getByText('The saved drawing changed in another window. Reload it before drawing again.').waitFor();
    assert.deepEqual(await readDrawings(peer),newer,'A stale confirmation cannot wipe a newer trace');
    await peer.getByRole('button',{name:'Reload drawing',exact:true}).click();
    await peer.getByText('4 strokes kept',{exact:true}).waitFor();
    assert.deepEqual(await readDrawings(peer),newer,'Reloading is read-only');
    await peer.getByRole('button',{name:'Undo',exact:true}).click();
    await peer.getByText('3 strokes kept',{exact:true}).waitFor();
    const afterUndo=await readDrawings(peer);
    await openRain(page);
    await summary(3).waitFor();
    assert.deepEqual(await readDrawings(page),afterUndo,'A fresh edit persists across a cold room load');
    await btn('Clear').click();await btn('Confirm clear').click();
    await summary(0).waitFor();
    assert.equal(JSON.parse((await readDrawings(page))[0][1]).strokes.length,0);
    assert.deepEqual(errors,[]);
    console.log('Rain keyboard/real mouse/touch, zoom, persistence and stale clear refusal PASS',width,height);
   }finally{await ctx.close();}
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
