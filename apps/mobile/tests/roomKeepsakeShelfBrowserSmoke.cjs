const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const url=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8765/';
const output=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-room-shots';
const key='@lifequest/room-activities/v1/offline-room-preview';
const earned={puzzle:{dials:[2,0,3],opened:true,attempts:1},
  hunt:{found:['ink-mark','rain-note','folded-page','loose-button','paper-moon'],finished:true},
  score:{wins:1,losses:0,draws:0},rounds:1,airplaneBest:60};
const items=[['brass-star','The brass star'],['first-win','First victory'],['room-explorer','Room explorer'],['paper-plane','Paper pilot']];
(async()=>{
  fs.mkdirSync(output,{recursive:true});
  const browser=await chromium.launch({headless:true});
  try{
    for(const [width,height] of [[320,640],[360,780],[390,844],[430,900]]){
      const context=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,reducedMotion:width===430?'reduce':'no-preference'});
      try{
        const page=await context.newPage(), errors=[];
        page.on('pageerror',e=>errors.push(e.message));
        await page.goto(url);
        const shelf=page.getByRole('button',{name:'Keepsakes',exact:true});
        await shelf.tap();
        await page.getByRole('heading',{name:'Keepsake shelf',exact:true}).waitFor();
        for(const [id] of items)assert.equal(await page.getByTestId('room-shelf-item-'+id).count(),0,'Unowned items are not drawn');
        await page.getByRole('button',{name:'Back to room',exact:true}).tap();
        await page.evaluate(({key,earned})=>localStorage.setItem(key,JSON.stringify(earned)),{key,earned});
        await page.reload();
        await shelf.waitFor();
        await page.getByTestId('room-shelf-item-brass-star').waitFor();
        await shelf.tap();
        await page.getByRole('heading',{name:'Keepsake shelf',exact:true}).waitFor();
        for(const [id,title] of items){
          const prop=page.getByTestId('room-shelf-item-'+id);
          await prop.waitFor();
          assert.equal(await prop.count(),1,'One physical item for each earned memory');
          const target=page.getByRole('button',{name:'Inspect '+title,exact:true});
          const box=await target.boundingBox();
          assert(box&&box.width>=44&&box.height>=44,'Inspectable object has a phone-sized target');
          await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
          await page.getByText(title,{exact:true}).waitFor();
          await page.getByRole('button',{name:'Back to shelf',exact:true}).tap();
        }
        await page.screenshot({path:path.join(output,width+'-physical-keepsake-shelf.png')});
        assert.deepEqual(JSON.parse(await page.evaluate(key=>localStorage.getItem(key),key)),earned,'Inspecting never changes ownership or progress');
        await page.reload();await shelf.tap();
        await page.getByTestId('room-shelf-item-paper-plane').waitFor();
        if(width===390){
          // A damaged existing save must not look like a brand-new collection
          // or be overwritten by a subsequent attempt to start a room game.
          const broken='{"puzzle":null,"unrecoverable":true}';
          await page.evaluate(({key,broken})=>localStorage.setItem(key,broken),{key,broken});
          await page.reload();await shelf.tap();
          await page.getByText('Could not read saved room keepsakes.',{exact:true}).waitFor();
          await page.getByRole('button',{name:'Retry collection',exact:true}).tap();
          await page.getByRole('button',{name:'Back to room',exact:true}).tap();
          await page.getByRole('button',{name:'More room actions',exact:true}).tap();
          await page.getByRole('button',{name:'Play with X',exact:true}).tap();
          const retry=page.getByRole('button',{name:'Retry saved memories',exact:true});
          await retry.waitFor();await retry.tap();await retry.waitFor();
          assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),broken,'Existing damaged bytes remain untouched');
          console.log('390px: damaged progress is surfaced and preserved across retry');
        }
        assert.deepEqual(errors,[]);
        console.log(width+'×'+height+': physical shelf opens all four earned props, preserves ownership after reload');
      }finally{await context.close();}
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
