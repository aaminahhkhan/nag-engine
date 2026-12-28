const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const url=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8765/';
const output=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-room-shots';
const spots=['desk','chair','table-plant'];
const labels=['Look behind the desk','Look behind the armchair','Look behind the table plant'];

(async()=>{
  fs.mkdirSync(output,{recursive:true});
  const browser=await chromium.launch({headless:true});
  try{
    for(const [width,height] of [[320,640],[390,844],[430,900]]){
      const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:width===430?'reduce':'no-preference'});
      try{
        const page=await context.newPage(),errors=[];
        page.on('pageerror',e=>errors.push(e.message));
        const button=name=>page.getByRole('button',{name,exact:true});
        await page.goto(url);
        const enterGame=async()=>{
          await button('More room actions').tap();
          await button('Play with X').tap();
          await button('Hide and seek with X').tap();
        };
        const game=page.getByTestId('room-hide-seek'),actor=game.getByTestId('hide-seek-actor');
        await page.getByTestId('x-chair').waitFor();
        await enterGame();
        await game.waitFor();await actor.waitFor();
        await page.keyboard.press('Escape');
        await game.waitFor({state:'detached'});
        assert.equal(await page.getByTestId('x-chair').count(),1,'Exiting the invitation must leave X seated');
        assert.equal(await page.getByTestId('x-rug').count(),0);
        await enterGame();
        await game.waitFor();await actor.waitFor();
        assert.equal(await page.getByTestId('x-chair').count()+await page.getByTestId('x-rug').count(),0,'Ordinary X is not drawn alongside the game X');
        let previous;
        for(let r=0;r<2;r++){
          await button(r===0?'Hide, X':'Play again').tap();
          await button(labels[0]).waitFor({state:'visible'});
          assert.equal(await actor.count(),1);
          const hidden=await actor.boundingBox();assert(hidden,'X retains a room position while hidden');
          // Check all real furniture targets before tapping any. No missed/ghost taps.
          for(const [i,id] of spots.entries()){
            const target=game.getByTestId('hide-seek-search-'+id),box=await target.boundingBox();
            assert(box&&box.width>=44&&box.height>=44&&box.x>=0&&box.x+box.width<=width,'Comfortable physical touch target: '+id);
            assert.equal(await target.getAttribute('aria-label'),labels[i]);
          }
          let found;
          // Search last round's actual target first: the second round must miss.
          const order=previous?[previous,...spots.filter(id=>id!==previous)]:spots;
          let misses=0;
          for(const id of order){
            const target=game.getByTestId('hide-seek-search-'+id),box=await target.boundingBox();
            await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
            await page.waitForFunction(id=>{
              const node=document.querySelector('[data-testid="hide-seek-search-'+id+'"]');
              return !node||node.getAttribute('aria-disabled')==='true';
            },id);
            if(await target.count()===0){found=id;await button('Play again').waitFor();break;}
            misses++;
            await game.getByText(misses+' / 3 places checked',{exact:true}).waitFor();
            await game.getByTestId('hide-seek-peek').waitFor();
            await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
            assert.equal(await game.getByText(misses+' / 3 places checked',{exact:true}).count(),1,'Repeated inspection has no new result');
          }
          assert(found&&found!==previous,'X changes hiding places between rounds');
          previous=found;
          assert.equal(await actor.count(),1,'Only one X is rendered after reveal');
          const seen=await actor.boundingBox();
          assert(seen&&Math.hypot(seen.x-hidden.x,seen.y-hidden.y)>12,'X comes out of the physical hiding location');
          await game.getByText((r+1)+' '+(r===0?'round':'rounds')+' found',{exact:true}).waitFor();
          await page.screenshot({path:path.join(output,width+'-hide-seek-round-'+(r+1)+'.png')});
        }
        await button('Play again').tap();await button(labels[0]).waitFor();
        await button('End game').tap();await game.waitFor({state:'hidden'});
        await page.getByTestId('x-rug').waitFor({state:'visible'});
        assert.equal(await page.getByTestId('hide-seek-actor').count(),0,'X returns to a single normal rug pose');
        assert.equal(await page.getByRole('heading',{name:'The drawer',exact:true}).count(),0);
        await enterGame();
        await button('Hide, X').tap();
        if(width!==430){
          await game.getByText('No peeking…',{exact:true}).waitFor();
          assert.equal(await button('End game').isEnabled(),true,'Exit remains available while X walks to hide');
        }
        await page.keyboard.press('Escape');
        await game.waitFor({state:'detached'});
        await page.getByTestId('x-rug').waitFor();
        assert.equal(await actor.count(),0,'Interrupted hiding returns to one ordinary X');
        // Enter the connected cupboard exactly as a real player would. Its
        // painted props and single walking X must stay in the same room.
        await button('Cupboard ›').tap();
        await page.getByRole('img',{name:'X is standing beside the cupboard.',exact:true}).waitFor({timeout:12000});
        await button('More room actions').tap();await button('Play with X').tap();await button('Hide and seek with X').tap();
        await game.waitFor();await actor.waitFor();
        assert.equal(await page.getByTestId('room-crossing-x').count(),0,'No ordinary cupboard actor during the game');
        await button('Hide, X').tap();
        const cupboardSpots=['wardrobe','blanket-stool','book-stack'];
        await game.getByTestId('hide-seek-search-wardrobe').waitFor();
        assert.equal(await game.getByTestId('hide-seek-search-desk').count(),0,'Only furniture on this room side is searchable');
        const hidingAt=await actor.boundingBox();
        let revealed=false;
        for(const id of cupboardSpots){
          const target=game.getByTestId('hide-seek-search-'+id),box=await target.boundingBox();
          assert(box&&box.width>=44&&box.height>=44,'Cupboard furniture touch is usable: '+id);
          await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
          await page.waitForFunction(id=>{
            const node=document.querySelector('[data-testid="hide-seek-search-'+id+'"]');
            return !node||node.getAttribute('aria-disabled')==='true';
          },id);
          if(await target.count()===0){revealed=true;await button('Play again').waitFor();break;}
        }
        assert(revealed,'X is found behind a physical cupboard-side object');
        const revealAt=await actor.boundingBox();
        assert(hidingAt&&revealAt&&Math.hypot(revealAt.x-hidingAt.x,revealAt.y-hidingAt.y)>12);
        assert.equal(await actor.count(),1);await page.screenshot({path:path.join(output,width+'-hide-seek-cupboard.png')});
        await button('End game').tap();await game.waitFor({state:'hidden'});
        await page.getByRole('img',{name:'X is standing beside the cupboard.',exact:true}).waitFor();
        assert.equal(await page.getByTestId('room-crossing-x').count(),1,'X returns to his cupboard-side position');
        await button('‹ Chair').tap();await page.getByTestId('x-rug').waitFor({state:'visible'});
        assert.deepEqual(errors,[]);
        console.log(width+'×'+height+': actual furniture search on both sides, unique guesses, different hiding spots, one reveal, and quiet return');
      }finally{await context.close();}
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
