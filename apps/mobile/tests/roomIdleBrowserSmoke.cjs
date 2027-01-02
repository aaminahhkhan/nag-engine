const assert = require('node:assert/strict');
const { mkdirSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');
const url = process.env.LIFEQUEST_QA_URL || 'http://127.0.0.1:8765/';

async function check(browser, width, height) {
  const page = await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  page.setDefaultTimeout(8000);
  const button = name => page.getByRole('button', {name,exact:true});
  const chair = page.getByTestId('x-chair');
  const rug = page.getByTestId('x-rug');
  const expectChair = async message => {
    assert.equal(await chair.count(), 1, message);
    assert.equal(await rug.count(), 0, message);
  };
  const visible = value => page.evaluate(state => {
    Object.defineProperty(document, 'visibilityState', {configurable:true,value:state});
    document.dispatchEvent(new Event('visibilitychange'));
  }, value);
  try {
    await page.clock.install();
    await page.goto(url);
    await chair.waitFor();
    await holdChairWithKeyboard(page, chair);
    await button('More room actions').tap();
    await button('Furniture').tap();
    await button('Back to room').waitFor();
    await page.clock.fastForward(41_000);
    await button('Back to room').tap();
    await chair.or(rug).waitFor();
    await expectChair('X changed poses while Furniture was open');
    await page.clock.fastForward(20_000);

    await visible('hidden');
    await page.clock.fastForward(80_000);
    await visible('visible');
    await expectChair('X moved while the tab was hidden');
    await page.clock.fastForward(20_000);
    await expectChair('X did not start a fresh quiet period after returning');

    await page.evaluate(() => {
      for (const value of ['hidden', 'visible']) {
        Object.defineProperty(document, 'visibilityState', {configurable:true,value});
        document.dispatchEvent(new Event('visibilitychange'));
      }
    });
    await page.clock.fastForward(20_000);
    await expectChair('A quick hide/show must cancel the previous quiet interval too');

    await button('More room actions').tap();
    await button('Play with X').tap();
    await button('Draw on the rainy window').tap();
    await page.getByTestId('room-rain-window-glass').waitFor();
    await page.clock.fastForward(41_000);
    await button('‹ Back').tap();
    await button('✕').tap();
    await chair.or(rug).waitFor();
    await expectChair('X changed poses during rain drawing');

    await page.clock.fastForward(39_000);
    await rug.waitFor();
    assert.equal(await chair.count(), 0, 'X should visibly change pose after a genuinely quiet visit');
    await page.clock.fastForward(30_000);
    await chair.waitFor();
    assert.equal(await rug.count(), 0, 'The next uninterrupted idle interval should return X to his chair');
    console.log(width + ' px: Furniture, rain and background hold X in place; quiet foreground still alternates poses');
  } finally {
    await page.close();
  }
}

async function holdChairWithKeyboard(page, chair) {
  for (let step = 0; step < 32; step++) {
    if (await chair.evaluate(element => element === document.activeElement)) break;
    await page.keyboard.press('Tab');
  }
  assert.equal(await chair.evaluate(element => element.matches(':focus-visible')), true,
    'A real Tab journey must reach the visible X interaction');
  await page.clock.fastForward(41_000);
  await page.clock.runFor(55);
  assert.equal(await chair.count(), 1, 'The quiet timer must not remove the keyboard-focused X');
  assert.equal(await chair.evaluate(element => element === document.activeElement), true,
    'Keyboard focus must stay on the actor across the quiet deadline');
  assert.equal(await page.getByTestId('room-idle-actor').count(), 0);
  await page.keyboard.press('Tab');
  assert.equal(await chair.evaluate(element => element === document.activeElement), false);
  await page.clock.fastForward(20_000);
  await page.clock.runFor(55);
  assert.equal(await chair.count(), 1, 'Moving focus starts a fresh quiet interval');
}

async function checkChairWalk(browser, width, height) {
  const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true,
    reducedMotion: 'no-preference' });
  page.setDefaultTimeout(8000);
  const button = name => page.getByRole('button', { name, exact: true });
  const chair = page.getByTestId('x-chair');
  const rug = page.getByTestId('x-rug');
  const actor = page.getByTestId('room-idle-actor');
  async function reachBeat(label) {
    for (let frames = 0; frames < 24; frames++) {
      if (await actor.getAttribute('aria-label') === label) return;
      await page.clock.runFor(25);
    }
    assert.equal(await actor.getAttribute('aria-label'), label);
  }
  try {
    const now = Date.now();
    await page.clock.install({ time: now });
    await page.clock.pauseAt(now + 1000);
    await page.goto(url);
    await chair.waitFor();
    await page.clock.runFor(250);
    await holdChairWithKeyboard(page, chair);
    await page.clock.fastForward(18_100);
    await page.clock.runFor(55);
    await actor.waitFor({ timeout: 2500 });
    assert.equal(await chair.count() + await rug.count(), 0, 'Only the moving X can own the scene');
    assert.equal(await actor.getAttribute('aria-label'), 'X is getting up from the chair');
    await reachBeat('X walks toward the rug');
    const first = await actor.boundingBox();
    await page.clock.runFor(430);
    const next = await actor.boundingBox();
    assert(first && next && first.x - next.x > 12 && next.y - first.y > 6,
      'X must move along the floor toward the rug');

    await page.clock.runFor(590);
    await rug.waitFor();
    assert.equal(await actor.count(), 0);
    await page.clock.fastForward(29_100);
    await page.clock.runFor(55);
    await actor.waitFor();
    assert.equal(await actor.getAttribute('aria-label'), 'X walks toward the chair');
    const backFirst = await actor.boundingBox();
    await page.clock.runFor(400);
    const backNext = await actor.boundingBox();
    assert(backFirst && backNext && backNext.x - backFirst.x > 12 && backFirst.y - backNext.y > 6,
      'X must walk back toward the chair');
    await page.clock.runFor(370);
    await reachBeat('X sits down in the chair');
    await page.clock.runFor(380);
    await chair.waitFor();
    assert.equal(await actor.count() + await rug.count(), 0);

    await page.clock.fastForward(38_100);
    await page.clock.runFor(55);
    await actor.waitFor();
    await button('Drawer').tap();
    await page.getByRole('heading', { name: 'The drawer' }).waitFor();
    await page.clock.runFor(1600);
    await button('Back to room').tap();
    await chair.waitFor();
    assert.equal(await rug.count() + await actor.count(), 0, 'Opening the drawer cancels movement and leaves one resting actor');
    await page.clock.fastForward(38_100);
    await page.clock.runFor(55);
    await actor.waitFor();
    await page.evaluate(() => {
      for (const state of ['hidden', 'visible']) {
        Object.defineProperty(document, 'visibilityState', { configurable: true, value: state });
        document.dispatchEvent(new Event('visibilitychange'));
      }
    });
    await page.clock.runFor(1500);
    await chair.waitFor();
    assert.equal(await rug.count() + await actor.count(), 0, 'A quick hide/show must cancel the old walk callback');
    console.log(width + ' px: keyboard focus held, chair rise, anchored walk both ways, sit, drawer interruption and cancel on hide/show');
  } finally {
    await page.close();
  }
}

async function checkCupboard(browser,width,height,reducedMotion='reduce') {
  const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion});
  page.setDefaultTimeout(8000);
  const button=name=>page.getByRole('button',{name,exact:true});
  const x=page.getByTestId('room-crossing-x');
  const coat=button('Old olive coat, free starter outfit');
  const visible=state=>page.evaluate(value=>{
    Object.defineProperty(document,'visibilityState',{configurable:true,value});
    document.dispatchEvent(new Event('visibilitychange'));
  },state);
  try {
    await page.clock.install();
    await page.goto(url);
    await button('Cupboard ›').tap();
    await button("Open X's cupboard doors").tap();
    await coat.waitFor();
    await coat.tap();
    await page.getByRole('dialog',{name:'X’s cupboard wardrobe'}).waitFor();
    await page.clock.fastForward(80_000);
    assert.equal(await x.count(),1,'X waits while trying on his clothes');
    await button('Back to cupboard').tap();
    await page.clock.fastForward(5_000);
    await x.waitFor();
    await visible('hidden');
    await page.clock.fastForward(80_000);
    await visible('visible');
    assert.equal(await x.count(),1,'X must stay while the app is hidden');
    await page.clock.fastForward(20_000);
    assert.equal(await x.count(),1,'Returning starts a fresh idle interval');
    await button('More room actions').tap();
    await button('Play with X').tap();
    await button('Challenge X by the cupboard').tap();
    await page.getByRole('dialog',{name:'Rock, paper, scissors'}).waitFor();
    await page.clock.fastForward(80_000);
    assert.equal(await x.count(),1,'X must stay for an active game');
    await button('Close hand duel').tap();
    await button('More room actions').tap();
    await button('Furniture').tap();
    await button('Back to room').waitFor();
    await page.clock.fastForward(80_000);
    assert.equal(await x.count(),1,'An open room interaction must prevent an idle departure');
    await button('Back to room').tap();
    await page.clock.fastForward(20_000);
    assert.equal(await x.count(),1,'Closing the interaction restarts the idle interval');
    const world=page.getByTestId('room-crossing-world');
    const camera=(await world.boundingBox()).x;
    await page.clock.fastForward(21_000);
    if(reducedMotion==='no-preference'){
      await page.clock.runFor(250);
      await x.waitFor();
      const first=await x.boundingBox();
      await page.clock.runFor(350);
      const next=await x.boundingBox();
      assert.ok(first.x-next.x>1,'X should actually walk away from the cupboard');
      assert.ok(Math.abs((await world.boundingBox()).x-camera)<1,'The camera must stay in the cupboard while X leaves');
      await coat.waitFor();
      await page.clock.runFor(1800);
    }
    await x.waitFor({state:'detached'});
    await coat.waitFor();
    await coat.tap();
    const wardrobe=page.getByRole('dialog',{name:'X’s cupboard wardrobe'});
    await wardrobe.getByTestId('wardrobe-physical-try-on').waitFor();
    assert.equal(await x.count(),0,'A preview after X leaves must not put him back in the room');
    await button('Back to cupboard').tap();
    await button('Inspect folded scarf').tap();
    await page.getByText(/Folded scarf. Patched near the end/).waitFor();
    assert.equal(await x.count(),0,'Inspecting the cupboard must not spawn a second X');
    if(width===390 && process.env.LIFEQUEST_QA_SHOTS) {
      await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/cupboard-x-away.png'});
    }
    await button('‹ Chair').tap();
    await page.getByTestId('x-rug').waitFor();
    assert.equal(await page.getByTestId('x-chair').count(),0,'X should be on the other side after he walks back');
    console.log(width+' px ('+reducedMotion+'): X waits through overlays/background, returns on a quiet visit, and the cupboard stays usable');
  } finally {await page.close();}
}

async function checkFurnitureNavigation(browser, width, height) {
  const page = await browser.newPage({
    viewport: {width, height}, isMobile: true, hasTouch: true, reducedMotion: 'reduce',
  });
  const button = name => page.getByRole('button', {name, exact: true});
  const key = '@lifequest/room-living/v1/offline-room-preview';
  const saved = () => page.evaluate(key => localStorage.getItem(key), key);
  try {
    await page.goto(url);
    for (const [side, escapeRoute, action] of [
      ['chair', '‹ Home', 'Wall lamp, Lit'],
      ['cupboard', '‹ Chair', 'Read by the rug, 0 pages read'],
    ]) {
      const toggle = button('More room actions');
      await toggle.focus();
      await page.keyboard.press('Enter');
      await button('Furniture').focus();
      await page.keyboard.press('Enter');
      await page.getByText('Touch an object', {exact: true}).waitFor();
      assert.equal(await button(escapeRoute).count(), 0, 'Background navigation is unavailable in the furniture panel');
      assert.equal(await toggle.count(), 0);
      if (side === 'cupboard') {
        assert.equal(await page.getByTestId('room-cupboard-navigation').count(), 0,
          'The inactive cupboard controls are removed from the painted scene');
      }
      const panel = page.getByRole('dialog', {name: 'Room object actions'});
      const before = await saved();
      await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Back to room');
      for (const key of ['Shift+Tab', 'Tab', 'Tab', 'Shift+Tab']) {
        await page.keyboard.press(key);
        assert(await panel.evaluate(node => node.contains(document.activeElement)), 'Furniture keyboard focus stays in the sheet');
      }
      await page.keyboard.press('Escape');
      await panel.waitFor({state: 'detached'});
      await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'More room actions');
      assert.equal(await saved(), before, 'Escape cannot change saved room furniture');
      await page.keyboard.press('Enter');
      await button('Furniture').tap();
      await panel.getByRole('button', {name: action, exact: true}).waitFor();
      await panel.getByRole('button', {name: 'Back to room', exact: true}).tap();
      await panel.waitFor({state: 'detached'});
      assert.equal(await saved(), before, 'Closing the sheet by touch cannot change saved room furniture');
      if (side === 'chair') {
        await button('Cupboard ›').tap();
        await button('‹ Chair').waitFor();
      }
    }
    console.log(`PASS: ${width}px furniture keyboard and touch stay on the same room side with no writes`);
  } finally {
    await page.close();
  }
}

async function checkSharedFurniture(browser,width,height) {
  const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  const key='@lifequest/room-living/v1/offline-room-preview';
  const stored=page=>page.evaluate(roomKey=>localStorage.getItem(roomKey),key);
  const button=(page,name)=>page.getByRole('button',{name,exact:true});
  const openObjects=async page=>{
    await button(page,'More room actions').tap();
    await button(page,'Furniture').tap();
    return page.getByLabel('Room object actions');
  };
  const waitForSaved=(page,expected)=>page.waitForFunction(({roomKey,expected})=>{
    const current=JSON.parse(localStorage.getItem(roomKey)||'null');
    return !!current&&Object.entries(expected).every(([field,value])=>current[field]===value);
  },{roomKey:key,expected});
  try {
    const first=await context.newPage();
    const second=await context.newPage();
    await Promise.all([first.goto(url),second.goto(url)]);
    await Promise.all([first.getByTestId('x-chair').waitFor(),second.getByTestId('x-chair').waitFor()]);
    for(const page of [first,second]) {
      const objects=await openObjects(page);
      await objects.getByRole('button',{name:'Wall lamp, Lit',exact:true}).tap({trial:true});
      await button(page,'Back to room').tap();
    }
    assert.equal(await stored(first),null,'Opening either room must leave local furniture storage alone');

    await button(first,'Wall lamp, Lit').tap();
    await first.getByTestId('room-wall-lamp-unlit').waitFor();
    await waitForSaved(first,{lampOn:false});
    await button(second,'Window plant, Needs water').tap();
    await second.getByTestId('window-plant-wet-soil').waitFor();
    const afterWater=JSON.parse(await stored(second));
    assert.match(afterWater.wateredOn,/^\d{4}-\d{2}-\d{2}$/);
    assert.equal(afterWater.lampOn,false,'A second room must carry forward the first room’s lamp setting');

    await Promise.all([button(first,'Read book').tap(),button(second,'Candle, Lit').tap()]);
    await waitForSaved(first,{lampOn:false,candleOn:false,bookPage:1,wateredOn:afterWater.wateredOn});
    // Save a history from a room where the player has already found the cupboard.
    // This keeps its first-visit unlock independent of the recovery under test.
    await button(first,'Cupboard ›').tap();
    await button(first,'‹ Chair').waitFor();
    await waitForSaved(first,{cupboardUnlocked:true});
    await button(first,'‹ Chair').tap();
    await button(first,'Cupboard ›').waitFor();
    const snapshot=await stored(first);
    await first.reload();
    await first.getByTestId('room-wall-lamp-unlit').waitFor();
    await first.getByTestId('room-candle-unlit').waitFor();
    await first.getByTestId('window-plant-wet-soil').waitFor();
    const objects=await openObjects(first);
    await objects.getByRole('button',{name:'Book, 1 page read',exact:true}).waitFor();
    assert.equal(await stored(first),snapshot,'A cold read must preserve the exact furniture bytes');
    await first.evaluate(roomKey=>localStorage.setItem(roomKey,'{invalid'),key);
    await first.reload();
    await first.getByTestId('x-chair').waitFor();
    const damaged=await openObjects(first);
    const errorPattern=/Could not load saved room settings\./;
    await damaged.getByText(errorPattern).waitFor();
    const retry=damaged.getByRole('button',{name:'Retry room settings',exact:true});
    await retry.waitFor({timeout:2500});
    assert.equal(await damaged.getByRole('button',{name:/Wall lamp|Curtains/}).count(),0,
      'The sheet must not guess furniture status before reading saved settings');
    const bounds=await retry.boundingBox();
    assert.ok(bounds && bounds.height>=44 && bounds.width>=44);
    await retry.tap();
    await damaged.getByText(errorPattern).waitFor();
    assert.equal(await stored(first),'{invalid','Retry must retain unreadable bytes');

    await button(first,'Back to room').tap();
    await button(first,'Cupboard ›').tap();
    await button(first,'‹ Chair').waitFor();
    const cupboard=await openObjects(first);
    await cupboard.getByText(errorPattern).waitFor();
    assert.equal(await cupboard.getByRole('button',{name:/Read by the rug|Blanket/}).count(),0);
    await second.evaluate(({key,snapshot})=>localStorage.setItem(key,snapshot),{key,snapshot});
    const cupboardRetry=cupboard.getByRole('button',{name:'Retry room settings',exact:true});
    await cupboardRetry.focus();
    await first.keyboard.press('Enter');
    const recoveredBook=cupboard.getByRole('button',{name:'Read by the rug, 1 page read',exact:true});
    await recoveredBook.waitFor();
    assert.ok(await recoveredBook.isEnabled(),'The recovered room offers its exact saved action');
    assert.ok(await cupboard.evaluate(node=>node.contains(document.activeElement)),'Focus stays in the cupboard sheet after retry');
    assert.equal(await stored(first),snapshot,'Successful recovery must preserve the exact saved settings');
    await recoveredBook.tap();
    await cupboard.waitFor({state:'hidden'});
    await waitForSaved(first,{lampOn:false,candleOn:false,bookPage:2,wateredOn:afterWater.wateredOn});
    await button(first,'‹ Chair').tap();
    await button(first,'Cupboard ›').waitFor();
    await first.getByTestId('room-crossing-world').waitFor({state:'detached'});
    await first.getByTestId('room-wall-lamp-unlit').waitFor();
    assert.equal(JSON.parse(await stored(first)).bookPage,2);
    console.log(width+' px: Furniture retry works on both sides and preserves the original unreadable or verified history');

  } finally {
    await context.close();
  }
}

async function checkDaylight(browser,width,height,reducedMotion) {
  const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion,timezoneId:'UTC'});
  const button=name=>page.getByRole('button',{name,exact:true});
  const shade=page.getByTestId('room-world-dusk');
  const windowLight=page.getByTestId('room-window-daylight');
  const opacity=(layer,value)=>page.waitForFunction(({id,value})=>{
    const element=document.querySelector('[data-testid="'+id+'"]');
    return element&&Number(getComputedStyle(element).opacity)===value;
  },{id:layer,value});
  const setVisibility=state=>page.evaluate(value=>{
    Object.defineProperty(document,'visibilityState',{configurable:true,value});
    document.dispatchEvent(new Event('visibilitychange'));
  },state);
  const savedSettings=()=>page.evaluate(()=>localStorage.getItem('@lifequest/room-living/v1/offline-room-preview'));
  const capture=async phase=>{
    if(width!==390)return;
    const output=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-room-shots';
    mkdirSync(output,{recursive:true});
    await page.screenshot({path:join(output,'390-room-light-'+phase+'.png')});
  };
  try {
    await page.clock.install({time:new Date('2026-12-16T12:00:00Z')});
    await page.goto(url);
    await shade.waitFor();
    await windowLight.waitFor();
    await opacity('room-window-daylight',.18);
    await opacity('room-world-dusk',.012);
    await capture('day');

    const curtainWidths=()=>page.getByTestId('room-window-curtains').evaluate(node=>
      Array.from(node.querySelectorAll('[data-testid^="room-curtain-"]'),layer=>layer.getBoundingClientRect().width));
    assert.deepEqual(await curtainWidths(),[0,0],'Open curtains show the original window art');
    await page.evaluate(()=>{
      window.curtainWidths=[];
      const sample=()=>{
        if(!window.curtainWidths)return;
        window.curtainWidths.push(Array.from(document.querySelectorAll('[data-testid^="room-curtain-"]'),
          node=>node.getBoundingClientRect().width));
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    const curtainButton=button('Window curtains, Open');
    const hit=await curtainButton.boundingBox();
    assert.ok(hit&&hit.height>=44&&hit.width>=44,'Window curtains have a 44px hit area');
    await curtainButton.tap();
    await button('Window curtains, Closed').waitFor();
    const waitForShut=()=>page.waitForFunction(()=>{
      const layers=[...document.querySelectorAll('[data-testid^="room-curtain-"]')];
      return layers.length===2&&layers.every(node=>node.getBoundingClientRect().width>30&&
        node.getBoundingClientRect().width===node.parentElement.getBoundingClientRect().width&&
        [...node.querySelectorAll('img')].every(img=>img.complete&&img.naturalWidth>0));
    });
    await waitForShut();
    const shut=await curtainWidths();
    const frames=await page.evaluate(()=>{
      const samples=window.curtainWidths;
      window.curtainWidths=null;
      return samples;
    });
    const intermediate=frames.filter(frame=>frame.length===2&&frame.every((n,i)=>n>1&&n<shut[i]-1));
    if(reducedMotion==='reduce')assert.equal(intermediate.length,0,'Reduced motion switches the fabric without a sweep');
    else assert.ok(intermediate.length>=3,'Both curtains unfold through multiple visible positions');
    assert.equal(await page.getByTestId('room-window-curtains').evaluate(el=>getComputedStyle(el).pointerEvents),'none');
    const ambientRain=page.getByTestId('room-window-ambient-rain');
    if(reducedMotion==='reduce') assert.equal(await ambientRain.count(),0);
    else assert.equal(await ambientRain.evaluate(rain=>
      rain.nextElementSibling?.getAttribute('data-testid')),'room-window-curtains',
      'Raindrops are painted beneath both curtain panels');
    await capture('curtains-closed');
    await opacity('room-window-daylight',.045);
    await button('Wall lamp, Lit').tap();
    await button('Candle, Lit').tap();
    await opacity('room-world-dusk',.025);
    const lastFurnitureWrite=await savedSettings();
    assert(lastFurnitureWrite&&JSON.parse(lastFurnitureWrite).curtainsOpen===false);

    await setVisibility('hidden');
    await ambientRain.waitFor({state:'detached'});
    await page.clock.setSystemTime(new Date('2026-12-16T18:45:00Z'));
    assert.equal(await windowLight.evaluate(el=>Number(getComputedStyle(el).opacity)),.045,
      'Hidden rooms must not refresh their lighting');
    await setVisibility('visible');
    if(reducedMotion!=='reduce')await ambientRain.waitFor();
    await opacity('room-window-daylight',.0225);
    await opacity('room-world-dusk',.128);
    await capture('dusk');

    await page.clock.fastForward(105*60_000);
    await opacity('room-window-daylight',0);
    await opacity('room-world-dusk',.23);
    await capture('night');
    assert.equal(await savedSettings(),lastFurnitureWrite,'Ambient light must not write furniture state');
    await page.reload();
    const closed=button('Window curtains, Closed');
    await closed.waitFor();
    await waitForShut();
    assert.deepEqual(await curtainWidths(),shut,'Reload restores the same closed fabric pose');
    await closed.tap();
    await button('Window curtains, Open').waitFor();
    await page.waitForFunction(()=>Array.from(document.querySelectorAll('[data-testid^="room-curtain-"]'))
      .every(layer=>layer.getBoundingClientRect().width===0));
    console.log(width+' px ('+reducedMotion+'): physical curtains, reload and reopen, daylight and dusk, no ambient storage write');
  } finally {
    await page.close();
  }
}

async function checkWindowReplay(browser, width, height, reducedMotion) {
  const page = await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,reducedMotion});
  const button = name => page.getByRole('button',{name,exact:true});
  const scene = page.getByTestId('window-moment');
  const desk = button('Desk');
  try {
    const now = Date.parse('2026-12-09T20:00:00Z');
    await page.clock.install({time:now});
    await page.clock.pauseAt(now+1000);
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await desk.waitFor();
    // Open the actual desk panel and activate its existing review-only replay.
    await desk.focus();
    await page.keyboard.press('Enter');
    await button('More moments').focus();
    await page.keyboard.press('Enter');
    await button('Replay window moment').focus();
    await page.keyboard.press('Enter');
    await scene.waitFor();
    await page.clock.fastForward(9_000);
    assert.equal(await scene.count(),1,'The selected window moment must stay until the player leaves');
    const dialog = page.getByRole('dialog',{name:'A quiet moment by the window',exact:true});
    const back = dialog.getByRole('button',{name:'Back to room',exact:true});
    assert.equal(await back.evaluate(el=>el===document.activeElement),true);
    assert.equal(await button('‹ Home').count(),0,'The main room action is behind the replay');
    assert.equal(await page.getByTestId('x-chair').count()+await page.getByTestId('x-rug').count(),0);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    assert.equal(await back.evaluate(el=>el===document.activeElement),true);
    assert((await back.boundingBox()).height>=44);
    await page.keyboard.press('Escape');
    await page.clock.runFor(100);
    assert.equal(await scene.count(),0);
    assert.equal(await desk.evaluate(el=>el===document.activeElement),true);
    await desk.tap();
    await button('More moments').tap();
    await button('Replay window moment').tap();
    await back.tap();
    await desk.waitFor();
    console.log(width+' px ('+reducedMotion+'): window replay holds one actor, allows time to read, and restores the Desk after Escape or touch');
  } finally {
    await page.close();
  }
}

async function checkNapReplay(browser, width, height, reducedMotion) {
  const page = await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,reducedMotion});
  const button = name => page.getByRole('button',{name,exact:true});
  const desk = button('Desk');
  const scene = page.getByTestId('rug-nap-moment');
  const sleep = button('Let him sleep');
  const back = button('Back to room');
  const awake = scene.getByRole('img',{name:'X is awake and standing on the rug'});
  const focused = locator => locator.evaluate(el=>el===document.activeElement);

  async function openReplay(touch) {
    for (const target of [desk,button('More moments'),button('Replay mat nap')]) {
      if (touch) await target.tap();
      else {
        await target.focus();
        await page.keyboard.press('Enter');
      }
    }
    await scene.waitFor();
  }

  try {
    const now = Date.parse('2026-12-09T20:00:00Z');
    await page.clock.install({time:now});
    await page.clock.pauseAt(now+1000);
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await openReplay(false);
    await page.keyboard.press('Escape');
    await scene.waitFor({state:'detached'});
    await page.clock.runFor(100);
    assert.equal(await page.getByTestId('x-chair').count(),1,'Leaving before X wakes restores the original chair pose');
    assert.equal(await page.getByTestId('x-rug').count(),0);
    assert.equal(await focused(desk),true);

    await openReplay(false);
    await sleep.focus();
    await page.keyboard.press('Enter');
    await scene.getByText('Letting him sleep',{exact:true}).waitFor();
    assert(await page.evaluate(()=>document.querySelector('[data-testid="rug-nap-moment"]').contains(document.activeElement)),
      'Choosing to let X sleep must keep keyboard focus inside the nap');
    await page.getByRole('dialog',{name:'X’s mat nap',exact:true}).waitFor();
    assert.equal(await button('‹ Home').count(),0);
    assert.equal(await page.getByTestId('x-chair').count()+await page.getByTestId('x-rug').count(),0);
    assert.equal(await focused(back),true);
    assert((await back.boundingBox()).height>=44);
    await page.clock.runFor(3_850);
    await scene.getByLabel('X is sitting up on the rug',{exact:true}).waitFor();
    assert.equal(await focused(back),true);
    await page.clock.runFor(1_100);
    await awake.waitFor();
    assert.equal(await focused(back),true);
    await page.keyboard.press('Tab');
    const reply = button('You looked comfy');
    assert.equal(await focused(reply),true);
    await page.keyboard.press('Enter');
    await scene.getByText('I was. Might nap here again.',{exact:true}).waitFor();
    assert.equal(await focused(back),true);
    await page.keyboard.press('Escape');
    await page.clock.runFor(100);
    assert.equal(await scene.count(),0);
    assert.equal(await focused(desk),true);
    await page.getByTestId('x-rug').waitFor();

    await openReplay(true);
    await scene.getByRole('button',{name:'X is asleep on his back. Wake X gently',exact:true}).tap();
    await scene.getByText('Mm. I’m up…',{exact:true}).waitFor();
    await back.tap();
    await desk.waitFor();
    assert.equal(await scene.count(),0,'Leaving the replay returns to the room during the sit-up beat');
    console.log(width+' px ('+reducedMotion+'): mat nap retains focus through sleep, sit-up and reply, then restores the Desk');
  } finally {
    await page.close();
  }
}

async function checkMicReplay(browser, width, height, reducedMotion) {
  const page = await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,reducedMotion});
  const button = name => page.getByRole('button',{name,exact:true});
  const menu = button('More room actions');
  const skip = button('Skip moment');
  const hands = page.getByTestId('mic-hiding-hands');
  try {
    const now = Date.parse('2026-12-09T14:00:00Z');
    await page.clock.install({time:now});
    await page.clock.pauseAt(now+1000);
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await menu.focus();
    await page.keyboard.press('Enter');
    await button('Replay moment').focus();
    await page.keyboard.press('Enter');
    await page.getByTestId('mic-dancing-x').waitFor();
    await page.clock.runFor(2_250);
    await page.getByTestId('mic-caught-x').waitFor();
    await page.clock.runFor(3_350);
    if (reducedMotion==='reduce') {
      assert.equal(await page.getByTestId('mic-dashing-x').count(),0);
    } else {
      await page.getByTestId('mic-dashing-x').waitFor();
    }
    await page.clock.runFor(550);
    await hands.waitFor();
    assert.equal(await hands.getByTestId('mic-chair-cuff').count(),2);

    // A player can spend longer inspecting the final in-room beat.
    await page.clock.fastForward(6_000);
    assert.equal(await skip.count(),1,'The selected microphone replay must remain dismissible after its last beat');
    assert.equal(await hands.count(),1,'Hold the same two chair grips without respawning the actor');
    assert.equal(await page.getByTestId('x-chair').count()+await page.getByTestId('x-rug').count(),0);
    await page.getByRole('dialog',{name:'Microphone moment with X',exact:true}).waitFor();
    assert.equal(await button('‹ Home').count(),0);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    assert.equal(await skip.evaluate(el=>el===document.activeElement),true);
    assert((await skip.boundingBox()).height>=44);
    await page.keyboard.press('Escape');
    await page.clock.runFor(100);
    assert.equal(await hands.count(),0);
    assert.equal(await menu.evaluate(el=>el===document.activeElement),true);
    await menu.tap();
    await button('Replay moment').tap();
    await page.getByTestId('mic-dancing-x').waitFor();
    await page.clock.fastForward(10_150);
    await page.getByTestId('mic-caught-x').waitFor();
    await skip.tap();
    await menu.waitFor();
    console.log(width+' px ('+reducedMotion+'): microphone replay keeps the chair grips after its final beat and returns with keyboard or touch');
  } finally {
    await page.close();
  }
}

async function checkNaturalMic(browser, width, height, backgrounded) {
  const page = await browser.newPage({
    viewport:{width,height},timezoneId:'UTC',isMobile:true,hasTouch:true,
    reducedMotion:backgrounded?'reduce':'no-preference',
  });
  const source = new URL(url);
  source.searchParams.set('fixture','room-photos-earned');
  const key = '@lifequest/room-surprise/v1/offline-room-photo-review';
  const visibility = state => page.evaluate(value => {
    Object.defineProperty(document,'visibilityState',{configurable:true,value});
    document.dispatchEvent(new Event('visibilitychange'));
  },state);
  try {
    await page.addInitScript(storageKey => {
      if (!localStorage.getItem(storageKey)) localStorage.setItem(storageKey,JSON.stringify({visits:12,shownAtVisit:0,shownOn:''}));
    },key);
    const now = Date.parse('2026-12-09T14:00:00Z');
    await page.clock.install({time:now});
    await page.clock.pauseAt(now+1000);
    await page.goto(source.href,{waitUntil:'domcontentloaded'});
    await page.getByTestId('mic-dancing-x').waitFor();
    assert.equal(await page.getByRole('dialog',{name:'Microphone moment with X'}).count(),0);
    if (backgrounded) {
      await page.clock.runFor(1_000);
      await visibility('hidden');
      await page.clock.fastForward(30_000);
      await visibility('visible');
      await page.getByTestId('mic-dancing-x').waitFor();
      await page.clock.runFor(1_250);
      await page.getByTestId('mic-caught-x').waitFor();
      await page.clock.runFor(3_350);
      assert.equal(await page.getByTestId('mic-dashing-x').count(),0);
      await page.getByTestId('mic-hiding-hands').waitFor();
      await page.clock.runFor(4_350);
      assert.equal(await page.getByTestId('mic-hiding-hands').count(),1);
      await page.clock.runFor(150);
    } else {
      await page.clock.fastForward(10_150);
    }
    await page.getByTestId('x-chair').waitFor();
    assert.deepEqual(await page.evaluate(storageKey=>JSON.parse(localStorage.getItem(storageKey)),key),
      {visits:13,shownAtVisit:13,shownOn:'2026-12-09',lastMoment:'mic'});
    await page.reload({waitUntil:'domcontentloaded'});
    await page.getByTestId('x-chair').waitFor();
    await page.waitForFunction(storageKey=>JSON.parse(localStorage.getItem(storageKey)).visits===14,key);
    assert.equal(await page.getByTestId('mic-dancing-x').count(),0);
    console.log(width+' px: the natural microphone scene settles on foreground time and keeps the exact rare-visit receipt');
  } finally {
    await page.close();
  }
}

async function checkNaturalWindow(browser) {
  const page = await browser.newPage({viewport:{width:390,height:844},timezoneId:'UTC'});
  const source = new URL(url);
  source.searchParams.set('fixture','room-photos-earned');
  const key = '@lifequest/room-surprise/v1/offline-room-photo-review';
  const moment = page.getByTestId('window-moment');
  const visibility = state => page.evaluate(value => {
    Object.defineProperty(document,'visibilityState',{configurable:true,value});
    document.dispatchEvent(new Event('visibilitychange'));
  },state);
  try {
    await page.addInitScript(storageKey => {
      if (!localStorage.getItem(storageKey)) localStorage.setItem(storageKey,JSON.stringify({visits:12,shownAtVisit:0,shownOn:''}));
    },key);
    const now = Date.parse('2026-12-09T20:00:00Z');
    await page.clock.install({time:now});
    await page.clock.pauseAt(now+1000);
    await page.goto(source.href,{waitUntil:'domcontentloaded'});
    await moment.waitFor();
    assert.equal(await page.getByRole('dialog',{name:'A quiet moment by the window'}).count(),0);
    await page.clock.runFor(2_000);
    await visibility('hidden');
    await page.clock.fastForward(30_000);
    await visibility('visible');
    assert.equal(await moment.count(),1,'A natural moment keeps its remaining visible time while backgrounded');
    await page.clock.runFor(5_800);
    assert.equal(await moment.count(),1,'Returning must retain the remaining narration time');
    await page.clock.runFor(250);
    await moment.waitFor({state:'detached'});
    assert.deepEqual(await page.evaluate(storageKey=>JSON.parse(localStorage.getItem(storageKey)),key),
      {visits:13,shownAtVisit:13,shownOn:'2026-12-09',lastMoment:'window'});
    await page.reload({waitUntil:'domcontentloaded'});
    await page.getByTestId('x-chair').waitFor();
    await page.waitForFunction(storageKey=>JSON.parse(localStorage.getItem(storageKey)).visits===14,key);
    assert.equal(await moment.count(),0,'The same saved visit must not replay after reload');
    console.log('390 px: naturally earned window gaze pauses in the background and retains the same exact visit after reload');
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch({headless:true});
  try {
    await checkNapReplay(browser,320,720,'no-preference');
    await checkNapReplay(browser,390,844,'no-preference');
    await checkNapReplay(browser,430,900,'reduce');
    await checkMicReplay(browser,320,720,'no-preference');
    await checkMicReplay(browser,390,844,'no-preference');
    await checkMicReplay(browser,430,900,'reduce');
    await checkNaturalMic(browser,390,844,false);
    await checkNaturalMic(browser,430,900,true);
    await checkWindowReplay(browser,320,720,'no-preference');
    await checkWindowReplay(browser,390,844,'no-preference');
    await checkWindowReplay(browser,430,900,'reduce');
    await checkNaturalWindow(browser);
    await checkChairWalk(browser,320,720);
    for (const [width,height] of [[320,720],[390,844],[430,900]]) {
      await checkFurnitureNavigation(browser,width,height);
    }
    for (const [width,height] of [[360,780],[390,844],[430,900]]) {
      await check(browser,width,height);
      await checkChairWalk(browser,width,height);
      await checkCupboard(browser,width,height);
      await checkSharedFurniture(browser,width,height);
      await checkDaylight(browser,width,height,width===390?'no-preference':'reduce');
    }
    await checkDaylight(browser,320,720,'no-preference');
    await checkCupboard(browser,390,844,'no-preference');
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
