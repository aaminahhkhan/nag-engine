const {cardSection}=require('./projectNavigation.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');

const url=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8765/';
const output=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-room-shots';
fs.mkdirSync(output,{recursive:true});

async function sampleCrossing(page){
  return page.evaluate(()=>new Promise(resolve=>{
      const samples=[]; const until=performance.now()+2600;
      const capture=()=>{
        const world=document.querySelector('[data-testid="room-crossing-world"]');
        const actor=document.querySelector('[data-testid="room-crossing-x"]');
        if(world&&actor){
          const room=world.parentElement.getBoundingClientRect();
          const view=world.getBoundingClientRect();
          const figure=actor.getBoundingClientRect();
          samples.push({pan:(room.x-view.x)/room.width,x:(figure.x+figure.width/2-view.x)/room.width,
            feet:(figure.bottom-view.top)/view.height});
        }
        if(performance.now()<until)requestAnimationFrame(capture);
        else resolve(samples);
      };
      capture();
    }));
}

function assertTableClearance(samples,prefix){
  const behind=samples.filter(f=>f.x>=.90&&f.x<=1.055);
  assert(behind.length>=4,prefix+' sampled feet behind the tabletop');
  assert(behind.every(f=>f.feet<.706),prefix+' feet stay on the far floor behind the table');
}

async function checkRoom(browser,width,height){
  const context=await browser.newContext({viewport:{width,height},
    deviceScaleFactor:1,hasTouch:true,isMobile:true,timezoneId:'UTC'});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push('PAGEERROR: '+String(error)));
  page.on('requestfailed',request=>errors.push('REQUEST FAILED: '+request.url()+' '+(request.failure()?.errorText||'')));
  page.on('response',response=>{if(response.status()>=400) errors.push('HTTP '+response.status()+' '+response.url());});
  page.on('console',message=>{
    if(message.type()==='error') errors.push(message.text());
  });
  const prefix=width+'x'+height;
  try{
    await page.clock.install({time:new Date('2026-12-16T22:00:00Z')});
    await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
    await page.locator('[data-testid="lifequest-room-offline-preview"]').waitFor({timeout:12000});
    await page.getByText('X’s room',{exact:true}).waitFor({timeout:15000});
    await page.screenshot({path:path.join(output,prefix+'-chair.png')});

    // Games must start from visible objects inside the same physical room,
    // rather than an opaque, full-screen menu of unrelated cards.
    await page.getByRole('button',{name:'More room actions'}).click();
    await page.getByRole('button',{name:'Play with X',exact:true}).click();
    await page.getByRole('button',{name:'Challenge X by his chair'}).waitFor({state:'visible'});
    // Props must be drawn inside the world, not emoji labels in floating cards.
    assert.ok(await page.locator('[data-testid="room-activity-pixel-prop"]').count() >= 5,
      'Expected pixel art game props in the actual room');
    for(const [action,caption] of [['Challenge X by his chair','Challenge X'],['Draw on the rainy window','Trace the window'],['Inspect the secret box on the shelf','Puzzle box']]){
      await page.getByRole('button',{name:action}).getByText(caption,{exact:true}).waitFor({state:'visible'});
    }
    await page.screenshot({path:path.join(output,prefix+'-games-in-room.png')});
    await page.getByRole('button',{name:'Challenge X by his chair'}).click();
    await page.getByRole('button',{name:'Choose rock'}).click();
    await page.getByRole('button',{name:'Play another round'}).waitFor({state:'visible'});
    const seatedHand = page.getByTestId('x-chair').getByTestId('x-duel-hand');
    await seatedHand.waitFor({state:'visible'});
    assert.equal(await page.getByTestId('x-duel-hand').count(),1,prefix+' one X hand');
    const seatedCount = (await page.getByText(/You \d+ · X \d+ · Draws \d+/).innerText()).match(/\d+/g).map(Number);
    assert.equal(seatedCount.reduce((a,b)=>a+b,0),1,prefix+' one counted round');
    await page.screenshot({path:path.join(output,prefix+'-rock-paper-scissors.png')});
    await page.getByRole('button',{name:'‹ Back to room objects'}).click();

    await page.getByRole('button',{name:'Inspect the secret box on the shelf'}).click();
    const latch=page.getByRole('button',{name:'Lift the brass latch'});
    await page.getByTestId('puzzle-lid-shut').waitFor({state:'visible'});
    await page.getByRole('button',{name:'Read a clue on the lid'}).click();
    await page.getByText(/halfway through its cycle/).waitFor({state:'visible'});
    await page.getByTestId('puzzle-dial-1-0').click();
    await latch.click();
    await page.getByText(/Still locked/).waitFor({state:'visible'});
    await page.screenshot({path:path.join(output,prefix+'-puzzle-on-shelf.png')});
    await page.getByRole('button',{name:'‹ Back to room objects'}).click();
    await page.getByRole('button',{name:'Inspect the secret box on the shelf'}).click();
    await page.getByTestId('puzzle-dial-1-1').click();
    for(let n=0;n<3;n++) await page.getByTestId('puzzle-dial-3-'+n).click();
    await latch.click();
    await page.getByTestId('puzzle-lid-open').waitFor({state:'visible'});
    await page.getByTestId('puzzle-closeup-support-shelf').waitFor({state:'visible'});
    await page.screenshot({path:path.join(output,prefix+'-puzzle-open.png')});
    await page.getByRole('button',{name:'‹ Back to room objects'}).click();
    await page.getByRole('button',{name:'Open the keepsake collection on the shelf'}).click();
    assert.equal(await page.getByText('The brass star',{exact:true}).count(),1);
    await page.getByRole('button',{name:'‹ Back to room objects'}).click();

    await page.getByRole('button',{name:'Draw on the rainy window'}).click();
    const glass=page.getByTestId('room-rain-window-glass');
    await glass.waitFor({state:'visible'});
    await page.getByText('Trace the mist on the glass.',{exact:true}).waitFor({state:'visible'});
    await glass.focus();
    await page.getByTestId('rain-keyboard-cursor').waitFor({state:'visible'});
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Escape');
    assert.equal(await page.getByTestId('rain-saved-marks').locator('div').count(),0);
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Space');
    await page.getByText('1 stroke kept',{exact:true}).waitFor({state:'visible'});
    assert(await page.getByTestId('rain-saved-marks').locator('div').count()>0,prefix+' keyboard trace on glass');
    await page.getByRole('button',{name:'Undo',exact:true}).click();
    await page.getByText('Trace the mist on the glass.',{exact:true}).waitFor({state:'visible'});
    await page.getByTestId('rain-keyboard-cursor').waitFor({state:'hidden'});
    const naturalWindowBounds=await glass.boundingBox();
    await page.screenshot({path:path.join(output,prefix+'-rain-on-window.png')});
    await page.getByRole('button',{name:'Zoom window'}).click();
    await page.getByTestId('rain-illustrated-frame').waitFor({state:'visible'});
    assert.equal(await page.getByRole('button',{name:'‹ Back',exact:true}).count(),0,prefix+' only one exit from the close-up');
    assert.equal(await page.getByRole('button',{name:'‹ Home',exact:true}).count(),0,prefix+' room nav stays out of the drawing');
    const windowBounds=await glass.boundingBox();
    assert(windowBounds && naturalWindowBounds && windowBounds.width > naturalWindowBounds.width * 2.5,prefix+' zooms real window glass');
    await page.mouse.move(windowBounds.x+windowBounds.width*.22,windowBounds.y+windowBounds.height*.18);
    await page.mouse.down();
    await page.mouse.move(windowBounds.x+windowBounds.width*.37,windowBounds.y+windowBounds.height*.30,{steps:8});
    await page.mouse.up();
    await page.getByText('1 stroke kept',{exact:true}).waitFor({state:'visible'});
    assert(await page.getByTestId('rain-saved-marks').locator('div').count()>0,prefix+' visible mark on pane');
    await page.screenshot({path:path.join(output,prefix+'-rain-window-zoom.png')});
    await page.getByRole('button',{name:'Return to window'}).click();
    assert(await page.getByTestId('rain-saved-marks').locator('div').count()>0,prefix+' mark survives zoom');
    await page.getByRole('button',{name:'‹ Back'}).click();
    await page.getByRole('button',{name:'Draw on the rainy window'}).click();
    await page.getByText('1 stroke kept',{exact:true}).waitFor({state:'visible'});
    await page.getByRole('button',{name:'Clear',exact:true}).click();
    await page.getByRole('button',{name:'Keep it',exact:true}).click();
    await page.getByText('1 stroke kept',{exact:true}).waitFor({state:'visible'});
    await page.getByRole('button',{name:'Undo',exact:true}).click();
    await page.getByText('Trace the mist on the glass.',{exact:true}).waitFor({state:'visible'});
    assert.equal(await page.getByTestId('rain-saved-marks').locator('div').count(),0);
    await page.getByRole('button',{name:'‹ Back'}).click();

    async function observeTeaMovement() {
      await page.getByRole('dialog',{name:'Tea with X',exact:true}).waitFor();
      await page.evaluate(()=>{
        const scene = document.querySelector('[aria-label="Tea with X"]');
        if (!scene) throw new Error('Tea scene is missing');
        const frames = [];
        const sample = () => {
          const actor = scene.querySelector('[data-testid="x-fetching-tea-table"]');
          if (!actor) return;
          const label = actor.getAttribute('aria-label');
          const table = !!scene.querySelector('[data-testid="tea-table-in-room"]');
          const previous = frames.at(-1);
          if (!previous || previous.label !== label || previous.table !== table) frames.push({label,table});
        };
        const observer = new MutationObserver(sample);
        observer.observe(scene,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-label']});
        window.readTeaMovement = () => { observer.disconnect(); return frames; };
      });
    }
    async function assertTeaMovement() {
      const frames = await page.evaluate(()=>window.readTeaMovement());
      const reach = 'X reaches into the gap beside the desk';
      const pull = 'X pulls the table out';
      const reaching = frames.filter(frame=>frame.label===reach);
      assert(reaching.length>0,prefix+' X must show a reach pose before pulling');
      assert(reaching.every(frame=>!frame.table),prefix+' the table stays behind the desk throughout the reach');
      assert(frames.findIndex(frame=>frame.label===pull&&frame.table)>frames.findIndex(frame=>frame.label===reach),
        prefix+' the table appears on the subsequent pull');
    }
    await page.getByRole('button',{name:'Share tea at X’s desk'}).click();
    const table = page.getByTestId('tea-table-in-room');
    await observeTeaMovement();
    await page.getByRole('button',{name:'Pour tea'}).click();
    await page.getByRole('button',{name:'Take your cup'}).waitFor({state:'visible'});
    await assertTeaMovement();
    await table.getByTestId('tea-serving-cue').waitFor({state:'visible'});
    const teaBounds = await table.boundingBox();
    assert(teaBounds && teaBounds.x >= width * .4 && teaBounds.x <= width * .54,
      prefix+' tea table must be on the rug, not under the desk');
    await page.screenshot({path:path.join(output,prefix+'-tea-on-rug.png')});
    await page.getByRole('button',{name:'Take your cup'}).click();
    await page.getByRole('button',{name:'Finish the moment'}).click();
    await page.getByText('Moments shared: 1',{exact:true}).waitFor({state:'visible'});
    await page.getByRole('button',{name:'Back to room',exact:true}).click();

    await page.getByRole('button',{name:'Kettle on the side table'}).click();
    await observeTeaMovement();
    await page.getByRole('button',{name:'Share biscuits'}).click();
    await page.getByRole('button',{name:'Take your plate'}).click();
    await assertTeaMovement();
    await page.getByRole('button',{name:'Finish the moment'}).click();
    await page.getByText('Moments shared: 2',{exact:true}).waitFor({state:'visible'});
    await page.screenshot({path:path.join(output,prefix+'-biscuits-on-rug.png')});
    await page.getByRole('button',{name:'Back to room',exact:true}).click();
    await page.getByRole('button',{name:'More room actions'}).click();
    await page.getByRole('button',{name:'Play with X',exact:true}).click();

    await page.getByRole('button',{name:'Watch for falling stars'}).click();
    await page.getByRole('button',{name:'Start catching'}).click();
    const firstStar=page.getByTestId('room-falling-star-0');
    await firstStar.waitFor({state:'visible',timeout:3000});
    await firstStar.click({timeout:1600});
    await page.getByText('Caught 1',{exact:true}).waitFor({state:'visible'});
    assert.equal(await firstStar.count(),0,prefix+' the same star cannot be tapped twice');
    const nextStar=page.getByTestId('room-falling-star-1');
    await nextStar.waitFor({state:'visible',timeout:3000});
    const windowTop=(await nextStar.boundingBox()).y;
    await page.waitForFunction(start=>{
      const star=document.querySelector('[data-testid="room-falling-star-1"]');
      return star && star.getBoundingClientRect().y>start+45;
    },windowTop,{timeout:1800});
    await page.screenshot({path:path.join(output,prefix+'-stars-in-room.png')});
    await page.getByRole('button',{name:'Stop round'}).click();
    await page.getByText('Best 1',{exact:true}).waitFor({state:'visible'});
    await page.getByRole('button',{name:'‹ Back'}).click();
    await page.getByRole('button',{name:'Watch for falling stars'}).click();
    await page.getByText('Best 1',{exact:true}).waitFor({state:'visible'});
    await page.getByRole('button',{name:'‹ Back'}).click();

    await page.getByRole('button',{name:'Search this side of the room'}).click();
    const secrets=(n)=>page.getByText(n+' / 5 secrets',{exact:true});
    await page.getByRole('button',{name:'Search the desk'}).click();
    await page.getByTestId('hunt-desk-found').waitFor({state:'visible'});
    await page.getByRole('button',{name:'Search the desk'}).click();
    await secrets(1).waitFor({state:'visible'});
    await page.getByRole('button',{name:'Search the rainy window'}).click();
    await page.getByRole('button',{name:'Search the bookshelf'}).click();
    await secrets(3).waitFor({state:'visible'});
    await page.screenshot({path:path.join(output,prefix+'-hunt-on-furniture.png')});
    await page.getByRole('button',{name:'Search cupboard side ›'}).click();
    await page.getByRole('button',{name:'Search the wardrobe'})
      .waitFor({state:'visible',timeout:16000});
    assert.equal(await page.getByTestId('cupboard-room-speech').count(),0,
      'Ambient arrival speech must leave room for the hunt status');
    await secrets(3).waitFor({state:'visible'});
    // Two clicks in one browser event turn must both count.
    await page.getByRole('button',{name:'Search the wardrobe'}).evaluate(wardrobe=>{
      const stool=document.querySelector('[data-testid="hunt-bed-hidden"]');
      if (!(wardrobe instanceof HTMLElement) || !(stool instanceof HTMLElement)) {
        throw new Error('Expected both cupboard-side hunt targets');
      }
      wardrobe.click();
      stool.click();
    });
    await secrets(5).waitFor({state:'visible'});
    await page.getByText(/Room Explorer is in Keepsakes/).waitFor({state:'visible'});
    await page.screenshot({path:path.join(output,prefix+'-hunt-cupboard.png')});
    await page.getByRole('button',{name:'‹ Search chair side'}).click();
    await page.getByTestId('hunt-desk-found')
      .waitFor({state:'visible',timeout:16000});
    await secrets(5).waitFor({state:'visible'});
    await page.getByRole('button',{name:'Search the desk'}).click();
    await page.getByText(/Room Explorer is in Keepsakes/).waitFor({state:'visible'});
    await page.getByRole('button',{name:'✕',exact:true}).click();
    await page.getByRole('button',{name:'More room actions'}).click();
    await page.getByRole('button',{name:'Play with X',exact:true}).click();
    await page.getByRole('button',{name:'Open the keepsake collection on the shelf'}).click();
    assert.equal(await page.getByText('Room explorer',{exact:true}).count(),1);
    await page.getByRole('button',{name:'‹ Back to room objects'}).click();
    await page.getByRole('button',{name:'Challenge X on the rug'}).click();
    // The last completed round should survive closing and reopening the game.
    await page.getByText(/You \d+ · X \d+ · Draws \d+/).waitFor({state:'visible'});
    await page.getByRole('button',{name:'Close hand duel',exact:true}).click();


    // The airplane must visibly travel in the original room.
    await page.getByRole('button',{name:"Fold paper airplane on X's desk"}).click();
    await page.getByRole('button',{name:'Fold the paper'}).waitFor({state:'visible'});
    assert.equal(await page.getByRole('button',{name:'Tap X in the room'}).count(),0,
      prefix+' folding has one scene actor, not the regular room X as well');
    assert.equal(await page.getByRole('img',{name:'X is sitting in the corner facing the wall'}).count(),0);
    await page.getByRole('button',{name:'Fold the paper'}).click();
    await page.getByTestId('x-walks-to-paper').waitFor({state:'visible'});
    await page.getByRole('button',{name:/Tap to throw/}).waitFor({state:'visible'});
    await page.getByTestId('plane-hand-cue').waitFor({state:'visible'});
    const [actor, held]=await Promise.all([
      page.getByTestId('x-holds-plane').boundingBox(),
      page.getByRole('button',{name:'Throw folded airplane into room'}).boundingBox(),
    ]);
    if (!actor || !held || Math.abs(held.x+held.width/2-(actor.x+actor.width*73/80))>2 ||
        Math.abs(held.y+held.height/2-(actor.y+actor.height*53/112))>2) {
      throw new Error('The folded plane is not anchored to X’s palm');
    }
    await page.screenshot({path:path.join(output,prefix+'-plane-in-hand.png')});
    await page.getByRole('button',{name:/Tap to throw/}).click();
    await page.getByTestId('x-releases-plane').waitFor({state:'visible'});
    await page.getByRole('img',{name:/Paper airplane flying across X's room/})
      .waitFor({state:'visible',timeout:8000});
    await page.waitForTimeout(450);
    await page.screenshot({path:path.join(output,prefix+'-airborne.png')});
    await page.getByRole('button',{name:'Pick up airplane from the floor'})
      .waitFor({state:'visible',timeout:8000});
    await page.getByTestId('plane-landing-highlight').waitFor({state:'visible'});
    await page.screenshot({path:path.join(output,prefix+'-landed.png')});
    const onFloor=page.getByRole('button',{name:'Pick up airplane from the floor'});
    const floorBefore=await onFloor.boundingBox();
    assert.ok(floorBefore);
    await onFloor.click();
    const walkingToPlane=page.getByTestId('x-walks-to-landed-plane');
    await walkingToPlane.waitFor({state:'visible'});
    const initialWalk=await walkingToPlane.boundingBox();
    assert.ok(initialWalk);
    // Wait for an actual step rather than capturing the first render.
    await page.waitForFunction(start=>document.querySelector('[data-testid="x-walks-to-landed-plane"]')
      ?.getBoundingClientRect().left>start+9,initialWalk.x);
    const floorDuring=await page.getByTestId('plane-waits-on-floor').boundingBox();
    assert.deepEqual(floorDuring,floorBefore,'The floor plane must not slide with X');
    assert.equal(await page.getByRole('button',{name:/Tap to throw/}).count(),0);
    await page.screenshot({path:path.join(output,prefix+'-plane-retrieval.png')});
    await page.getByTestId('x-carries-plane-back').waitFor({state:'visible'});
    await page.getByTestId('plane-waits-on-floor').waitFor({state:'hidden'});
    await page.screenshot({path:path.join(output,prefix+'-plane-carried.png')});
    await page.getByRole('button',{name:/Tap to throw/}).waitFor({state:'visible'});
    await page.getByRole('button',{name:'‹ Back'}).click();
    // The physical throw itself, not an old menu simulation, grants the
    // local Paper Pilot keepsake. Never grant account Coins or XP here.
    await page.getByRole('button',{name:'More room actions'}).click();
    await page.getByRole('button',{name:'Play with X',exact:true}).click();
    await page.getByRole('button',{name:'Open the keepsake collection on the shelf'}).click();
    await page.getByText('Paper pilot',{exact:true}).waitFor({state:'visible',timeout:8000});
    await page.screenshot({path:path.join(output,prefix+'-physical-flight-keepsake.png')});
    await page.getByRole('button',{name:'✕',exact:true}).click();

    // Furniture controls must manipulate the real illustrated room and close
    // their compact sheet, not navigate to a second imitation diorama.
    await page.getByRole('button',{name:'More room actions'}).click();
    await page.getByRole('button',{name:'Furniture',exact:true}).click();
    const furnitureSheet=page.getByLabel('Room object actions');
    await furnitureSheet.getByRole('button',{name:/^Candle, (Lit|Unlit)$/}).click();
    await page.getByRole('button',{name:'Back to room'}).waitFor({state:'hidden'});
    await page.getByRole('button',{name:'Wall lamp, Lit',exact:true}).click();
    await page.getByTestId('room-wall-lamp-unlit').waitFor();
    await page.screenshot({path:path.join(output,prefix+'-furniture-in-real-room.png')});

    // Sample actual intermediate frames, not just each room endpoint.
    const outwardFrames=sampleCrossing(page);
    await page.getByRole('button',{name:'Cupboard ›'}).click();
    await page.waitForFunction(()=>{
      const world=document.querySelector('[data-testid="room-crossing-world"]');
      const actor=document.querySelector('[data-testid="room-crossing-x"]');
      const room=world?.parentElement?.getBoundingClientRect();
      return room&&actor&&(room.x-world.getBoundingClientRect().x)/room.width>.29;
    },{},{timeout:4000});
    assert.equal(await page.getByTestId('room-crossing-x').count(),1);
    const crossing=page.getByTestId('room-crossing-world');
    const dusk=crossing.getByTestId('room-world-dusk');
    const foregroundDusk=crossing.getByTestId('room-crossing-foreground-dusk');
    const [worldBounds,duskBounds]=await Promise.all([crossing.boundingBox(),dusk.boundingBox()]);
    assert(worldBounds&&duskBounds&&Math.abs(worldBounds.width-duskBounds.width)<1,
      prefix+' one shade covers the full panorama, never only the first viewport');
    assert.equal(await dusk.evaluate(el=>Number(getComputedStyle(el).opacity)),.23,prefix+' both lights off while crossing');
    assert.equal(await foregroundDusk.evaluate(el=>getComputedStyle(el).opacity),
      await dusk.evaluate(el=>getComputedStyle(el).opacity),prefix+' foreground shade matches the room');

    assert.equal(await crossing.getByTestId('room-jar-art').count(),1,prefix+' jar stays on its shelf');
    assert.equal(await crossing.getByTestId('room-side-table-kettle-art').count(),1,prefix+' kettle stays on its table');
    const tabletopLayer=crossing.getByTestId('room-crossing-tabletop-props');
    const foregroundLayer=crossing.getByTestId('room-crossing-foreground');
    assert(Number(await tabletopLayer.evaluate(el=>getComputedStyle(el).zIndex))>
      Number(await foregroundLayer.evaluate(el=>getComputedStyle(el).zIndex)),prefix+' kettle appears above its tabletop');
    assert.equal(await page.getByRole('button',{name:'Kettle on the side table'}).count(),0,
      prefix+' kettle cannot open tea while walking');
    await page.screenshot({path:path.join(output,prefix+'-room-mid-crossing.png')});
    const samples=await outwardFrames;
    assert(samples.length>=15,prefix+' recorded intermediate frames');
    assert(samples.some(f=>f.pan>.22&&f.pan<.65&&f.x>.87&&f.x<1.39),prefix+' X and camera cross together');
    assertTableClearance(samples,prefix+' chair to cupboard');
    assert(samples.every((f,i)=>!i||f.pan>=samples[i-1].pan-.01),prefix+' camera never jumps back mid-crossing');
    assert(samples.at(-1).pan>.86&&samples.at(-1).pan<.90,prefix+' shared art overlap is not shown twice');
    const layer=await page.getByTestId('room-crossing-foreground').evaluate(el=>Number(getComputedStyle(el).zIndex));
    const xLayer=await page.getByTestId('room-crossing-x').evaluate(el=>Number(getComputedStyle(el).zIndex));
    assert(layer>xLayer,prefix+' table and plant must render in front of the walking sprite');
    const doors=page.getByRole('button',{name:"Open X's cupboard doors"});
    await doors.waitFor({state:'visible',timeout:12000});
    await page.screenshot({path:path.join(output,prefix+'-cupboard-closed.png')});
    await doors.click();
    const coat=page.getByRole('button',{name:'Old olive coat, free starter outfit'});
    await coat.click();
    const wardrobe=page.getByRole('dialog',{name:'X’s cupboard wardrobe'});
    await wardrobe.getByText(/Free starter outfit. It’s the coat X started with/).waitFor({state:'visible'});
    await wardrobe.getByRole('button',{name:'Back to cupboard'}).click();
    await page.screenshot({path:path.join(output,prefix+'-cupboard-open.png')});
    await page.getByRole('button',{name:'More room actions'}).click();
    const returnFrames=sampleCrossing(page);
    await page.getByRole('button',{name:'Let X go back'}).click();
    assertTableClearance(await returnFrames,prefix+' cupboard to chair');
    await page.getByRole('img',{name:'X went back to the other side. You can still look inside.'}).waitFor({state:'hidden'});
    await page.getByRole('button',{name:'Inspect spare blanket'}).click();
    await page.getByText('Spare blanket. Kept for cold evenings.',{exact:true}).waitFor({state:'visible'});
    await page.getByRole('button',{name:'Close cupboard doors'}).click();
    await page.getByRole('button',{name:'‹ Chair'}).click();
    await page.getByRole('button',{name:"Fold paper airplane on X's desk"})
      .waitFor({state:'visible',timeout:12000});

    // A real room object leads to a saveable star, not a replay.
    const jar = page.getByRole('button',{name:'Paper star jar on the shelf'});
    await jar.click();
    await page.getByRole('button',{name:'Fold a paper star with X'}).click();
    await page.getByRole('button',{name:'Watch him finish'}).click();
    await page.getByRole('button',{name:'Keep in the jar'}).click();
    await page.getByText('There. It can’t get crushed now.',{exact:true}).waitFor({state:'visible'});
    await page.screenshot({path:path.join(output,prefix+'-paper-star-kept.png')});
    await page.getByRole('button',{name:'Back to room',exact:true}).click();
    await jar.click();
    await page.getByText('1 star kept',{exact:true}).waitFor({state:'visible'});
    assert.equal(await page.getByRole('button',{name:'Fold a paper star with X'}).count(),0);
    await page.getByRole('button',{name:'Back to room',exact:true}).click();

    await page.getByRole('button',{name:'Desk',exact:true}).click();
    assert.equal(await page.getByRole('button',{name:'Replay mat nap'}).count(),0);
    await page.getByRole('button',{name:'More moments'}).click();
    const simulateVisibility = state => page.evaluate(value => {
      if (value) Object.defineProperty(document,'visibilityState',{configurable:true,value});
      else delete document.visibilityState;
      document.dispatchEvent(new Event('visibilitychange'));
    }, state);
    if(width===430) await page.emulateMedia({reducedMotion:'reduce'});
    await page.getByRole('button',{name:'Replay mat nap'}).click();
    if(width===430){
      await page.getByRole('button',{name:/Wake X gently/}).click();
      const stirring = page.getByRole('button',{name:'X is sitting up on the rug'});
      await stirring.waitFor();
      await simulateVisibility('hidden');
      await page.waitForTimeout(1350);
      assert.equal(await stirring.isVisible(),true,prefix+' reduced-motion nap holds the stirring pose while backgrounded');
      await simulateVisibility(null);
      await page.getByText('Oh. I was only going to close my eyes for a second.',{exact:true})
        .waitFor({state:'visible'});
    } else {
      await page.getByRole('button',{name:'Let him sleep'}).click();
      await page.getByText('Letting him sleep',{exact:true}).waitFor({state:'visible'});
      // Pause while X is still asleep. A screenshot can take longer than
      // the remaining foreground nap on a busy runner.
      if(width===390) await simulateVisibility('hidden');
      await page.screenshot({path:path.join(output,prefix+'-quiet-nap.png')});
      if(width===390){
        await page.waitForTimeout(4050);
        await page.getByRole('button',{name:'X is asleep on his back',exact:true}).waitFor({timeout:500});
        assert.equal(await page.getByText('Letting him sleep',{exact:true}).isVisible(),true);
        await simulateVisibility(null);
      }
      await page.getByText('You were here the whole time? …Did I snore?',{exact:true})
        .waitFor({state:'visible'});
    }
    const awake = await page.getByRole('img',{name:'X is awake and standing on the rug'}).boundingBox();
    await page.getByRole('button',{name:'Back to room',exact:true}).click();
    const rug = page.locator('[data-testid="x-rug"]');
    await rug.waitFor({state:'visible'});
    const normal = await rug.boundingBox();
    // Native Web can trim a few pixels vertically during the button-to-image handoff.
    assert.ok(awake && normal && ['x','width','height'].every(key=>Math.abs(awake[key]-normal[key])<1.5) && Math.abs(awake.y-normal.y)<=6,
      prefix+' the same standing pose must stay anchored after the nap');
    await page.screenshot({path:path.join(output,prefix+'-awake-on-rug.png')});
    if(width===430) await page.emulateMedia({reducedMotion:'no-preference'});

    await page.getByRole('button',{name:'More room actions'}).click();
    await page.getByRole('button',{name:'Play with X',exact:true}).click();
    await page.getByRole('button',{name:'Challenge X on the rug'}).click();
    await page.getByRole('button',{name:'Choose scissors'}).click();
    await page.getByRole('button',{name:'Play another round'}).waitFor({state:'visible'});
    await rug.getByTestId('x-duel-hand').waitFor({state:'visible'});
    assert.equal(await page.getByTestId('x-chair').getByTestId('x-duel-hand').count(),0);
    const standingCount = (await page.getByText(/You \d+ · X \d+ · Draws \d+/).innerText()).match(/\d+/g).map(Number);
    assert.equal(standingCount.reduce((a,b)=>a+b,0),2,prefix+' both hands count exactly one round');
    await page.screenshot({path:path.join(output,prefix+'-rock-paper-scissors-rug.png')});
    await page.getByRole('button',{name:'‹ Back to room objects'}).click();
    await page.getByRole('button',{name:'✕',exact:true}).click();

    // A rapid series of pokes must not bury the final line in older speech.
    const poke = page.getByRole('button',{name:'Tap X in the room'});
    for(let tap=0;tap<10;tap++) await poke.click();
    if (width === 360) {
      // Even leaving via Home before the line ends starts the same cooldown.
      await page.getByRole('button',{name:'‹ Home',exact:true}).click();
    } else {
      await page.getByText('Out. I need a minute.',{exact:true})
        .waitFor({state:'visible',timeout:12000});
      await page.screenshot({path:path.join(output,prefix+'-room-exit-line.png')});
    }
    const returnToRoom = page.getByRole('button',{name:'Re-enter X’s room'});
    await returnToRoom.waitFor({state:'visible',timeout:12000});
    await returnToRoom.click();
    await page.getByRole('img',{name:'X is sitting in the corner facing the wall'})
      .waitFor({state:'visible'});
    assert.equal(await poke.count(),0,prefix+' room cooldown must disable pokes');
    assert.equal(await page.getByRole('button',{name:"Fold paper airplane on X's desk"}).count(),0,
      prefix+' airplane cannot be started while X is in the corner');
    assert.equal(await page.getByRole('button',{name:'Fold the paper'}).count(),0,
      prefix+' a corner X and a folding X cannot appear together');
    await page.screenshot({path:path.join(output,prefix+'-room-cooldown.png')});

    await page.reload({waitUntil:'domcontentloaded'});
    await page.getByTestId('lifequest-room-offline-preview').waitFor({timeout:12000});
    // These props must result from the real games played above, not a seeded
    // inventory fixture. Confirm physical room placement and inspection after reload.
    for(const id of ['brass-star','room-explorer','paper-plane'])
      await page.getByTestId('room-shelf-item-'+id).waitFor({state:'visible'});
    await page.getByRole('button',{name:'Keepsakes',exact:true}).click();
    await page.getByRole('heading',{name:'Keepsake shelf',exact:true}).waitFor();
    for(const [id,title] of [['brass-star','The brass star'],['room-explorer','Room explorer'],['paper-plane','Paper pilot']]){
      assert.equal(await page.getByTestId('room-shelf-item-'+id).count(),1);
      await page.getByRole('button',{name:'Inspect '+title,exact:true}).click();
      await page.getByText(title,{exact:true}).waitFor();
      await page.getByRole('button',{name:'Back to shelf',exact:true}).click();
    }
    await page.screenshot({path:path.join(output,prefix+'-earned-physical-collection.png')});
    await page.getByRole('button',{name:'Back to room',exact:true}).click();
    await page.getByRole('button',{name:'More room actions'}).click();
    await page.getByRole('button',{name:'Play with X',exact:true}).click();
    await page.getByRole('button',{name:'Open the keepsake collection on the shelf'}).click();
    const roomExplorer=page.getByText('Room explorer',{exact:true});
    await roomExplorer.waitFor();
    assert.equal(await roomExplorer.count(),1,'Room Explorer survives reload exactly once');
    assert.deepEqual(errors,[],prefix+' browser console errors');
    process.stdout.write('PASS: '+prefix+' chair → physical airplane flight → cupboard → exit and quiet re-entry\n');
  }catch(error){
    await page.screenshot({path:path.join(output,prefix+'-failure.png')}).catch(()=>{});
    console.error('Browser errors at '+prefix+':',errors);
    console.error('Final URL:',page.url());
    console.error('Page body:',(await page.locator('body').innerText().catch(()=>'' )).slice(0,1200));
    console.error('Document HTML:',(await page.content().catch(()=>'' )).slice(0,1000));
    throw error;
  }finally{await context.close();}
}
async function checkNoteThenAirplane(browser,width,height){
  const context=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true});
  const page=await context.newPage();
  const prefix=width+'x'+height;
  try{
    await page.clock.install();
    await page.goto(url);
    const corner=page.getByRole('img',{name:'X is sitting in the corner facing the wall'});
    const paper=page.getByRole('button',{name:"Fold paper airplane on X's desk"});
    const fold=page.getByRole('button',{name:'Fold the paper'});
    const note=page.getByRole('button',{name:'Pick up the folded note'});
    const kettle=page.getByRole('button',{name:'Kettle on the side table'});
    await note.waitFor({state:'visible'});
    const noteBounds=await note.boundingBox(), kettleBounds=await kettle.boundingBox();
    assert(noteBounds&&kettleBounds&&noteBounds.y+noteBounds.height<=kettleBounds.y,
      prefix+' kettle cannot cover the note');
    await page.screenshot({path:path.join(output,prefix+'-kettle-on-side-table.png')});
    await note.tap();
    await page.getByRole('button',{name:'Read note',exact:true}).tap();
    await page.getByRole('button',{name:'Give it back',exact:true}).tap();
    await corner.waitFor({state:'visible'});
    assert.equal(await paper.count(),0,prefix+' reading the note blocks folding during the cooldown');
    assert.equal(await fold.count(),0,prefix+' no extra seated X while the corner pose is showing');
    await page.screenshot({path:path.join(output,prefix+'-note-corner-no-duplicate.png')});
    await page.clock.fastForward(21000);
    await corner.waitFor({state:'detached'});
    await paper.tap();
    await fold.waitFor({state:'visible'});
    assert.equal(await corner.count(),0);
    assert.equal(await page.getByRole('button',{name:'Tap X in the room'}).count(),0);
    console.log(prefix+' reading the note → corner cooldown → airplane resumes with one X');
  }finally{await context.close();}
}

async function checkSharedNotebook(browser,width,height){
  const context=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  const key='@lifequest/room-notebook/v1/offline-room-preview';
  const button=(page,name)=>page.getByRole('button',{name,exact:true});
  const first=await context.newPage();
  const second=await context.newPage();
  const raw=page=>page.evaluate(key=>localStorage.getItem(key),key);
  const openSavedNote=async page=>{
    await button(page,'Drawer').tap();
    await button(page,'Inspect note in the drawer: When the room gets quiet').tap();
  };
  try{
    await Promise.all([first.goto(url),second.goto(url)]);
    for(const page of [first,second]) await button(page,'Pick up the folded note').tap();
    await button(second,'Return unread').tap();
    await button(second,'Return unread').waitFor({state:'hidden'});
    await openSavedNote(second);
    await button(second,'Open folded note').tap();
    const quote=second.getByText(/I pretend not to notice when you come back/);
    await quote.waitFor();
    await second.waitForFunction(key=>JSON.parse(localStorage.getItem(key)||'null')?.pages[0]?.read,key);
    const readNotebook=await raw(second);

    await button(first,'Return unread').tap();
    await button(first,'Return unread').waitFor({state:'hidden'});
    assert.equal(await raw(first),readNotebook,'Returning a held copy must preserve the other tab’s exact opened note');
    await first.reload();
    await openSavedNote(first);
    await first.getByText(/I pretend not to notice when you come back/).waitFor();
    assert.equal(await button(first,'Open folded note').count(),0);
    if(width===390){
      const damaged='{broken';
      await first.evaluate(({key,damaged})=>localStorage.setItem(key,damaged),{key,damaged});
      await first.reload();
      await button(first,'Drawer').tap();
      const unreadable=first.getByText('Could not read saved notes.',{exact:true});
      await unreadable.waitFor();
      const retry=button(first,'Retry saved notes');
      await retry.tap();
      await unreadable.waitFor();
      assert.equal(await raw(first),damaged,'A refused reread keeps the damaged bytes untouched');
      await second.evaluate(({key,readNotebook})=>localStorage.setItem(key,readNotebook),{key,readNotebook});
      await retry.tap();
      await button(first,'Inspect note in the drawer: When the room gets quiet').tap();
      await first.getByText(/I pretend not to notice when you come back/).waitFor();
      assert.equal(await raw(first),readNotebook,'Retry restores the opened note without writing the notebook');
    }
    console.log(width+' px: another tab’s opened note stays read after stale return and reload');
  }finally{await context.close();}
}

async function checkLights(browser,width,height){
  const context=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true});
  const page=await context.newPage();
  const prefix=width+'x'+height;
  const lampLit=page.getByRole('button',{name:'Wall lamp, Lit',exact:true});
  const lampOff=page.getByRole('button',{name:'Wall lamp, Unlit',exact:true});
  const candleLit=page.getByRole('button',{name:'Candle, Lit',exact:true});
  const candleOff=page.getByRole('button',{name:'Candle, Unlit',exact:true});
  try{
    await page.goto(url);
    await lampLit.tap();
    await page.getByTestId('room-wall-lamp-unlit').waitFor();
    await page.getByTestId('room-candle-lit').waitFor();
    await candleLit.tap();
    await page.getByTestId('room-candle-unlit').waitFor();
    await page.getByTestId('room-wall-lamp-unlit').waitFor();
    await page.screenshot({path:path.join(output,prefix+'-both-lights-off.png')});
    await lampOff.tap();
    await page.getByTestId('room-wall-lamp-lit').waitFor();
    await page.getByTestId('room-candle-unlit').waitFor();
    await page.reload();
    await lampLit.waitFor();
    await candleOff.waitFor();
    await page.getByTestId('room-wall-lamp-lit').waitFor();
    await page.getByTestId('room-candle-unlit').waitFor();
    await candleOff.tap();
    await page.getByTestId('room-candle-lit').waitFor();
    console.log(prefix+' candle and wall lamp independently toggle and survive reload');
  }finally{await context.close();}
}

async function checkPlant(browser,width,height){
  const context=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,
    reducedMotion:width===430?'reduce':'no-preference',timezoneId:'Asia/Karachi'});
  const page=await context.newPage();
  const prefix=width+'x'+height;
  const wet=page.getByTestId('window-plant-wet-soil');
  const drops=page.getByTestId('window-plant-water-drops');
  const dryPlant=page.getByRole('button',{name:'Window plant, Needs water'});
  const wetPlant=page.getByRole('button',{name:'Window plant, Watered today'});
  const start=new Date('2026-12-10T12:00:00+05:00');
  try{
    await page.clock.install({time:start});
    await page.goto(url);
    await dryPlant.waitFor({state:'visible'});
    assert.equal(await wet.count(),0);
    if(width!==430) await page.evaluate(()=>{
      window.sawMovingWater=false;
      window.waterFrame=null;
      function detectPour(){
        const drops=document.querySelector('[data-testid="window-plant-water-drops"]');
        const soil=document.querySelector('[data-testid="window-plant-wet-soil"]');
        // The real pour lasts 580ms. Read both visible boxes in the same
        // animation frame rather than racing the end between two remote calls.
        if(drops&&soil){
          const water=drops.getBoundingClientRect(),pot=soil.getBoundingClientRect();
          if(water.width>0&&water.height>0&&pot.width>0&&pot.height>0)
            window.waterFrame={water:{x:water.x,y:water.y},pot:{x:pot.x,y:pot.y}};
        }
        if(drops&&Array.from(drops.children).some(node=>{
          const style=getComputedStyle(node);
          return Number(style.opacity)>.35 && style.transform!=='none' &&
            style.transform!=='matrix(1, 0, 0, 1, 0, -22)';
        }))window.sawMovingWater=true;
        if(!window.sawMovingWater||!window.waterFrame)requestAnimationFrame(detectPour);
      }
      requestAnimationFrame(detectPour);
    });
    await dryPlant.tap();
    await wetPlant.waitFor({state:'visible'});
    await wet.waitFor({state:'visible'});
    if(width===430) assert.equal(await drops.count(),0,prefix+' reduced motion keeps just the soil');
    else {
      await page.waitForFunction(()=>window.sawMovingWater&&window.waterFrame,{},{timeout:2000});
      const {pot,water}=await page.evaluate(()=>window.waterFrame);
      assert(pot&&water&&Math.abs(pot.y-water.y)<1&&Math.abs(pot.x-water.x)<1,
        prefix+' water ends in the actual pot');
      await drops.waitFor({state:'hidden'});
    }
    await page.screenshot({path:path.join(output,prefix+'-plant-watered.png')});
    await wetPlant.tap();
    await page.getByText(/had enough water today/).waitFor({state:'visible'});
    assert.equal(await drops.count(),0,prefix+' repeat watering does not replay drops');
    await page.reload();
    await wetPlant.waitFor({state:'visible'});
    await wet.waitFor({state:'visible'});
    assert.equal(await drops.count(),0,prefix+' saved state does not replay drops');
    await page.clock.setSystemTime(new Date('2026-12-11T12:00:00+05:00'));
    await page.reload();
    await dryPlant.waitFor({state:'visible'});
    assert.equal(await wet.count(),0,prefix+' next local day the plant can be watered again');
    console.log(prefix+' Window Plant: first pour, same-day repeat, persisted look and next-day reset passed');
  }finally{await context.close();}
}

async function checkAgenda(browser,width,height){
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,isMobile:true,
    hasTouch:true,locale:'en-GB',timezoneId:'Asia/Karachi'});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const address=new URL(url);
  address.searchParams.set('fixture','agenda');
  try{
    await page.goto(address.href);
    const before=page.getByRole('checkbox',{name:/Draft the Grade 10 test/});
    const beforeText=await before.innerText();
    await page.getByRole('button',{name:'Plan the rest of today'}).click();
    const plan=page.getByTestId('agenda-day-preview');
    await plan.getByText('Tuition class and School call',{exact:true}).waitFor();
    await plan.getByText('NCST sample exam',{exact:true}).waitFor();
    await plan.getByRole('heading',{name:'Needs an estimate'}).waitFor();
    await plan.getByText('Family visit',{exact:true}).waitFor();
    await plan.getByText(/16:05.*16:25.*Suggestion/).waitFor();
    await page.getByRole('button',{name:'Keep the next 25 min free'}).click();
    await plan.getByText(/First 25 min/).waitFor();
    await plan.getByText(/16:25.*16:45.*Suggestion/).waitFor();
    assert.equal(await before.innerText(),beforeText,'Preview does not change the Agenda task');
    await page.screenshot({path:path.join(output,width+'x'+height+'-agenda-day-preview.png')});
    await page.getByRole('button',{name:'Hide day preview'}).click();
    await plan.waitFor({state:'hidden'});
    await page.getByRole('button',{name:'Plan the rest of today'}).click();
    await plan.getByText(/16:05.*16:25.*Suggestion/).waitFor();
    await page.getByRole('button',{name:'Keep the next 25 min free'}).click();
    const review=page.getByRole('button',{name:'Review time for Draft the Grade 10 test'});
    await review.click();
    await page.getByRole('heading',{name:'Review suggested time'}).waitFor();
    await page.getByText(/today at 16:25/).waitFor();
    await page.screenshot({path:path.join(output,width+'x'+height+'-agenda-review.png')});
    await page.getByRole('button',{name:'Cancel review'}).click();
    assert.equal(await before.innerText(),beforeText,'Cancel must leave the task untouched');
    await review.click();
    await page.getByRole('button',{name:'Save suggested time'}).click();
    await page.getByText('Scheduled for 16:25 today.',{exact:true}).waitFor();
    await before.getByText('16:25',{exact:true}).waitFor();
    await page.getByRole('checkbox',{name:/Tuition class 16:45/}).waitFor();
    assert.equal(await review.count(),0,'Already scheduled tasks cannot be applied again');
    assert.deepEqual(errors,[]);
    process.stdout.write('PASS: '+width+'x'+height+' Agenda keeps rest, study, and commitments intact\n');
  }finally{await context.close();}
}
async function checkRevision(browser, width, height) {
  const context = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: 1, hasTouch: true, isMobile: true,
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  try {
    await page.clock.install({ time: new Date('2026-12-10T09:00:00Z') });
    const preview = new URL(url);
    preview.searchParams.set('fixture', 'cards');
    await page.goto(preview.href, { waitUntil: 'domcontentloaded' });
    const button = name => page.getByRole('button', { name, exact: true });
    await button('New card').click();
    await page.getByRole('textbox', { name: 'Card name', exact: true }).fill('Cell biology exam');
    await button('Save card').click();
    await page.getByRole('heading', { name: 'Cell biology exam', exact: true }).waitFor();
    await cardSection(page,'Practice');await button('Open revision practice').click();
    async function saveQuestion(question, answer) {
      await page.getByRole('textbox', { name: 'Revision question', exact: true }).fill(question);
      await page.getByRole('textbox', { name: 'Revision answer', exact: true }).fill(answer);
      await button('Save question').click();
      await button('Edit question: ' + question).waitFor();
    }
    const first = 'What is the main role of mitochondria?';
    const second = 'What structure controls entry into a cell?';
    await button('Add question').click();
    await saveQuestion(first, 'Produce ATP.');
    await button('Add question').click();
    await saveQuestion(second, 'The cell membrane.');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await button('Open card: Cell biology exam').click();
    await cardSection(page,'Practice');await button('Open revision practice').click();
    await button('Start revision').click();
    await page.getByRole('heading', { name: first, exact: true }).waitFor();
    assert.equal(await page.getByText('Produce ATP.', { exact: true }).count(), 0);
    await button('Reveal answer').click();
    await page.getByText('Produce ATP.', { exact: true }).waitFor();
    await button('I remembered').click();
    await page.getByRole('heading', { name: second, exact: true }).waitFor();
    await button('Reveal answer').click();
    await button('Practise again').click();
    await page.getByRole('heading', { name: '1 of 2 recalled', exact: true }).waitFor();
    await button('Log revision result').click();
    await button('Revision result saved').waitFor();
    await page.screenshot({ path: path.join(output, width + 'x' + height + '-revision-result.png') });
    await button('Retry missed questions').click();
    await page.getByRole('heading', { name: second, exact: true }).waitFor();
    await button('Reveal answer').click();
    await button('I remembered').click();
    await page.getByRole('heading', { name: '1 of 1 recalled', exact: true }).waitFor();
    await button('Back to questions').click();
    await button('Edit question: ' + first).click();
    await saveQuestion(first, 'Generate cellular ATP.');
    await button('Remove question: ' + second).click();
    await button('Confirm remove question').click();
    // The edit button is already hidden while removal is being reviewed;
    // wait for the actual queued device write, not that premature condition.
    await button('Confirm remove question').waitFor({ state: 'detached' });
    await page.waitForFunction(({first,second})=>{const raw=localStorage.getItem('@lifequest/project-cards/v1/offline-revision-preview');
      const card=raw&&JSON.parse(raw).find(c=>c.title==='Cell biology exam');
      return card?.revisionQuestions?.length===1&&card.revisionQuestions[0].prompt===first&&card.revisionQuestions[0].answer==='Generate cellular ATP.'&&!card.revisionQuestions.some(q=>q.prompt===second);},{first,second});
    await button('Edit question: ' + second).waitFor({ state: 'detached' });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await button('Open card: Cell biology exam').click();
    await cardSection(page,'Records');await page.getByText('Revision practice: 1 of 2 recalled.', { exact: true }).waitFor();
    await cardSection(page,'Practice');await button('Open revision practice').click();
    await button('Start revision').click();
    await page.getByText('Question 1 of 1', { exact: true }).waitFor();
    await button('Reveal answer').click();
    await page.getByText('Generate cellular ATP.', { exact: true }).waitFor();

    // Recall is now deliberately focused: a running, unanswered round
    // must be ended explicitly before the inactive timer becomes available.
    assert.equal(await button('Focus for 15 min').count(),0);
    await button('End round').click();await button('Close revision practice').click();
    await cardSection(page,'Practice');await button('Focus for 15 min').click();
    await button('Pause focus').waitFor();
    await page.clock.fastForward(5 * 60_000);
    await button('Pause focus').click();
    await cardSection(page,'Practice');await button('Resume focus').waitFor();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await button('Open card: Cell biology exam').click();
    await cardSection(page,'Practice');await button('Resume focus').waitFor();
    await cardSection(page,'Practice');await button('Resume focus').click();
    await button('Pause focus').waitFor();
    await page.clock.fastForward(10 * 60_000);
    await button('Log focus session').click();
    await page.getByRole('heading',{name:'Review completed focus',exact:true}).waitFor();
    assert.equal(await page.getByText('Focus session: 15 min.',{exact:true}).count(),0);
    await button('Confirm focus log').click();
    await cardSection(page,'Records');await page.getByText('Focus session: 15 min.', { exact: true }).waitFor();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await button('Open card: Cell biology exam').click();
    await cardSection(page,'Practice');await button('Focus for 15 min').waitFor();
    await cardSection(page,'Records');assert.equal(await page.getByText('Focus session: 15 min.', { exact: true }).count(), 1);
    assert.deepEqual(errors, []);
    console.log('PASS: ' + width + 'x' + height + ' revision and focus session authoring, pause, retry and reload');
  } finally {
    await context.close();
  }
}

(async()=>{
  // Use the Chromium bundle installed by Playwright CI, not a system Chrome channel.
  const browser=await chromium.launch({headless:true, channel:process.env.LIFEQUEST_QA_BROWSER_CHANNEL || undefined});
  try{
    for(const [width,height] of [[360,780],[390,844],[430,900]]) {
      await checkAgenda(browser,width,height);
      await checkRevision(browser, width, height);
      if(process.env.LIFEQUEST_QA_CARDS_ONLY==="1")continue; // Explicit focused regression mode; CI still runs the full room suite.
      await checkRoom(browser,width,height);
      await checkPlant(browser,width,height);
      await checkNoteThenAirplane(browser,width,height);
      await checkSharedNotebook(browser,width,height);
      await checkLights(browser,width,height);
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
