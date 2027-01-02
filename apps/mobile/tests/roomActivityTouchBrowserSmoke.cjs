const assert = require('node:assert/strict');
const {mkdirSync} = require('node:fs');
const {join} = require('node:path');
const { chromium } = require('playwright');
const url = process.env.LIFEQUEST_QA_URL || 'http://127.0.0.1:8765/';

async function checkCurtainConsent(browser,width,height) {
  const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  const page=await context.newPage(), peer=await context.newPage();
  const button=(surface,name)=>surface.getByRole('button',{name,exact:true});
  const key='@lifequest/room-living/v1/offline-room-preview';
  const saved=()=>page.evaluate(key=>localStorage.getItem(key),key);
  const play=async()=>{
    await button(page,'More room actions').tap();
    await button(page,'Play with X').tap();
  };
  try {
    await Promise.all([page.goto(url),peer.goto(url)]);
    await button(page,'Window curtains, Open').waitFor();
    await play();
    await button(page,'Draw on the rainy window').waitFor();
    await button(peer,'Window curtains, Open').tap();
    await button(peer,'Window curtains, Closed').waitFor();
    const closed=await saved();
    assert.equal(JSON.parse(closed).curtainsOpen,false);

    await button(page,'Draw on the rainy window').tap();
    await page.getByText('The curtains were closed. Choose whether to open them.',{exact:true}).waitFor();
    assert.equal(await button(page,'Zoom window').count(),0);
    assert.equal(await saved(),closed,'A stale activity entry must not move the curtains');
    await button(page,'✕').tap();
    await button(page,'Window curtains, Closed').waitFor();
    assert.equal(await saved(),closed,'Leaving the activity menu makes no change');

    await play();
    const draw=button(page,'Open curtains to draw');
    const hit=await draw.boundingBox();
    assert.ok(hit&&hit.width>=44&&hit.height>=44,'The explicit open-and-draw action is touchable');
    await draw.tap();
    await button(page,'Zoom window').waitFor();
    const opened=await saved();
    assert.deepEqual(JSON.parse(opened),{...JSON.parse(closed),curtainsOpen:true});
    await button(page,'‹ Back').tap();
    const drawer=button(page,'Drawer');
    const target=await drawer.boundingBox();
    assert.ok(target);
    const lock='lifequest:'+key;
    await peer.evaluate(lock=>new Promise(ready=>{
      void navigator.locks.request(lock,()=>new Promise(resolve=>{
        window.releaseCurtainLock=resolve;
        ready();
      }));
    }),lock);
    await button(page,'Watch for falling stars').tap();
    await page.waitForFunction(async lock=>(await navigator.locks.query()).pending.some(entry=>entry.name===lock),lock);
    await page.touchscreen.tap(target.x+target.width/2,target.y+target.height/2);
    assert.equal(await page.getByText('The drawer',{exact:true}).count(),0,'A pending window check protects the physical drawer from stray taps');
    assert.equal(await drawer.count(),0,'Background props stay out of the accessibility tree while the window opens');
    await page.getByText('Checking the window…',{exact:true}).waitFor();
    assert.equal(await saved(),opened,'Waiting for the window check must not change saved room settings');
    await peer.evaluate(()=>window.releaseCurtainLock());
    await button(page,'Start catching').waitFor();
    assert.equal(await saved(),opened,'An already open window requires only a read');
    await button(page,'‹ Back').tap();
    await button(page,'✕').tap();
    await button(page,'Window curtains, Open').tap();
    await button(page,'Window curtains, Closed').waitFor();
    await play();
    await button(page,'Open curtains to watch falling stars').tap();
    await button(page,'Start catching').waitFor();
    assert.deepEqual(JSON.parse(await saved()),JSON.parse(opened));
    await page.reload();
    await button(page,'Window curtains, Open').waitFor();
    console.log('PASS: '+width+'px stale window refusal, explicit drawing and stargazing, exact curtain persistence');
  } finally {
    await context.close();
  }
}

async function checkSharedStarBest(browser,width,height) {
  const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  const key='@lifequest/falling-stars/v1/offline-room-preview';
  const lock='lifequest:'+key;
  const page=await context.newPage(), peer=await context.newPage();
  const button=name=>page.getByRole('button',{name,exact:true});
  const saved=()=>page.evaluate(key=>localStorage.getItem(key),key);
  const openStars=async()=>{
    await page.goto(url);
    await button('More room actions').tap();
    await button('Play with X').tap();
    await button('Watch for falling stars').tap();
  };
  try {
    await Promise.all([openStars(),peer.goto(url)]);
    await button('Start catching').tap();
    await button('Catch glowing star').tap();
    await page.getByText('Caught 1',{exact:true}).waitFor();
    await peer.evaluate(({key,lock})=>new Promise(ready=>{
      void navigator.locks.request(lock,()=>new Promise(resolve=>{
        window.finishPeerScore=()=>{
          localStorage.setItem(key,'7');
          resolve();
        };
        ready();
      }));
    }),{key,lock});
    await button('Stop round').tap();
    await page.waitForFunction(async ({key,lock})=>{
      const state=await navigator.locks.query();
      return state.pending.some(entry=>entry.name===lock)||localStorage.getItem(key)!==null;
    },{key,lock});
    assert.equal(await saved(),null,'A completed round must wait while a peer is saving its score');
    await peer.evaluate(()=>window.finishPeerScore());
    await page.getByText('Best 7',{exact:true}).waitFor();
    assert.equal(await saved(),'7');
    await openStars();
    await page.getByText('Best 7',{exact:true}).waitFor();

    await peer.evaluate(key=>localStorage.setItem(key,'damaged'),key);
    await openStars();
    await page.getByText('Could not load your best score.',{exact:true}).waitFor();
    assert.equal(await button('Best score unavailable').isEnabled(),false);
    assert.equal(await saved(),'damaged','Existing unreadable bytes must stay intact');
    await button('Retry loading score').tap();
    await page.getByText('Could not load your best score.',{exact:true}).waitFor();
    assert.equal(await saved(),'damaged','A failed retry still preserves the original data');
    await peer.evaluate(key=>localStorage.setItem(key,'0'),key);
    await button('Retry loading score').tap();
    await button('Start catching').tap();
    await button('Catch glowing star').tap();
    await page.getByText('Caught 1',{exact:true}).waitFor();
    await page.evaluate(key=>{
      const original=Storage.prototype.setItem;
      Storage.prototype.setItem=function(name,value){
        if(name===key)throw Error('Simulated device storage interruption');
        return original.call(this,name,value);
      };
      window.restoreScoreWrites=()=>{Storage.prototype.setItem=original;};
    },key);
    await button('Stop round').tap();
    await page.getByText('Could not save your best score.',{exact:true}).waitFor();
    assert.equal(await saved(),'0','A refused save cannot replace the verified best');
    assert.equal(await button('Play again').count(),0,'A second round cannot discard the unsaved result');
    await page.evaluate(()=>window.restoreScoreWrites());
    await button('Retry saving score').tap();
    await page.getByText('Best 1',{exact:true}).waitFor();
    assert.equal(await saved(),'1');
    await openStars();
    await page.getByText('Best 1',{exact:true}).waitFor();
    console.log(width+' px: star score preserves peer and unreadable values, then recovers failed reads and saves across reload');
  }finally{await context.close();}
}

async function checkPausedStars(browser,width,height,reduceMotion) {
  const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,
    reducedMotion:reduceMotion?'reduce':'no-preference'});
  page.setDefaultTimeout(8000);
  const button=name=>page.getByRole('button',{name,exact:true});
  const key='@lifequest/falling-stars/v1/offline-room-preview';
  const visibility=state=>page.evaluate(state=>{
    Object.defineProperty(document,'visibilityState',{configurable:true,value:state});
    document.dispatchEvent(new Event('visibilitychange'));
  },state);
  try {
    await page.clock.install();
    await page.goto(url);
    await button('More room actions').tap();
    await button('Play with X').tap();
    await button('Watch for falling stars').tap();
    await button('Start catching').tap();
    const star=button('Catch glowing star');
    await star.tap();
    await page.getByText('Caught 1',{exact:true}).waitFor();
    await visibility('hidden');
    await page.evaluate(()=>new Promise(requestAnimationFrame));
    const remaining=page.getByText(/^\d+s$/);
    const pausedTime=await remaining.textContent();
    await page.clock.fastForward(30_000);
    await visibility('visible');
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),null,
      'Background time must not finish or save a round');
    await page.getByText('Round paused',{exact:true}).waitFor();
    assert.equal(await star.count(),0,'The paused board has no catch target');
    await page.clock.fastForward(8_000);
    assert.equal(await remaining.textContent(),pausedTime,'The visible countdown stays frozen while paused');
    await page.getByText('Caught 1',{exact:true}).waitFor();
    await button('Resume round').tap();
    assert.equal(await star.count(),0,'Resuming does not recreate a star already caught in this slot');
    // Keep the simulated clock still while measuring and pressing this
    // specific star, so a slow runner cannot roll into the next slot.
    await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now()) + 50));
    await page.clock.runFor(1_850);
    const next=page.getByTestId('room-falling-star-1');
    await next.waitFor();
    const target=await next.boundingBox();
    assert(target&&target.width>=44&&target.height>=44,'The next timed star has a real touch target');
    await next.press('Enter');
    await page.getByText('Caught 2',{exact:true}).waitFor();
    await page.clock.resume();
    await button('Stop round').tap();
    await page.getByText('Best 2',{exact:true}).waitFor();
    await page.reload();
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),'2');
    console.log(`PASS: ${width}px stars pause on backgrounding and resume without a duplicate catch`);
  }finally{await page.close();}
}

async function checkSharedTea(browser, width, height) {
  const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true,
    reducedMotion: width === 430 ? 'reduce' : 'no-preference' });
  const key = '@lifequest/tea-with-x/v1/offline-room-preview';
  const lock = 'lifequest:' + key;
  const button = (tab, name) => tab.getByRole('button', { name, exact: true });
  const share = async (tab, serving) => {
    await tab.bringToFront();
    await button(tab, 'Kettle on the side table').tap();
    await button(tab, serving === 'tea' ? 'Pour tea' : 'Share biscuits').tap();
    await button(tab, serving === 'tea' ? 'Take your cup' : 'Take your plate').tap();
  };

  try {
    const page = await context.newPage();
    const peer = await context.newPage();
    await Promise.all([page.goto(url), peer.goto(url)]);
    await page.bringToFront();
    await button(page, 'Kettle on the side table').tap();
    if (width !== 430) {
      await page.evaluate(() => {
        const scene = document.querySelector('[aria-label="Tea with X"]');
        const observer = new MutationObserver(() => {
          if (!scene.querySelector('[aria-label="X reaches into the gap beside the desk"]')) return;
          observer.disconnect();
          Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
          document.dispatchEvent(new Event('visibilitychange'));
        });
        observer.observe(scene, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-label'] });
      });
    }
    await button(page, 'Pour tea').tap();
    if (width !== 430) {
      const reach = page.getByLabel('X reaches into the gap beside the desk', { exact: true });
      const table = page.getByTestId('tea-table-in-room');
      await reach.waitFor();
      await page.waitForFunction(() => document.visibilityState === 'hidden');
      await page.evaluate(() => new Promise(requestAnimationFrame));
      const paused = await reach.boundingBox();
      assert(paused, 'X stays visible in the reach pose when serving is interrupted');
      // Longer than the remaining sequence on an uninterrupted foreground page.
      await new Promise(resolve => setTimeout(resolve, 4_200));
      const still = await reach.boundingBox();
      assert(still, 'X must still be reaching after the app has been hidden');
      assert(Math.abs(still.x - paused.x) < .25 && Math.abs(still.y - paused.y) < .25,
        'The reach resumes from a fixed actor position');
      assert.equal(await table.count(), 0, 'The table stays behind the desk while X is paused');
      assert.equal(await button(page, 'Take your cup').count(), 0);
      await page.evaluate(() => {
        delete document.visibilityState;
        document.dispatchEvent(new Event('visibilitychange'));
      });
    }
    await button(page, 'Take your cup').tap();
    await share(peer, 'snack');

    await peer.evaluate(lock => new Promise(ready => {
      void navigator.locks.request(lock, () => new Promise(resolve => {
        window.releaseTeaSaves = resolve;
        ready();
      }));
    }), lock);
    const read = () => page.evaluate(key => localStorage.getItem(key), key);
    await page.bringToFront();
    await button(page, 'Finish the moment').tap();
    await page.waitForFunction(async ({ key, lock }) =>
      localStorage.getItem(key) !== null || (await navigator.locks.query()).pending.some(entry => entry.name === lock),
    { key, lock });
    assert.equal(await read(), null, 'A completed tea moment must wait for the account’s current save');
    const teaScene = page.getByRole('dialog',{name:'Tea with X',exact:true});
    const back = button(page,'Back to room');
    await page.keyboard.press('Escape');
    assert.equal(await teaScene.count(),1,'Escape must leave the tea save receipt in view');
    assert.equal(await back.isDisabled(),true);
    const target = await back.boundingBox();
    await page.touchscreen.tap(target.x+target.width/2,target.y+target.height/2);
    assert.equal(await teaScene.count(),1,'The visible exit cannot close a pending tea save either');
    await page.keyboard.press('Tab');
    assert.equal(await teaScene.evaluate(element => element===document.activeElement),true);
    await peer.bringToFront();
    await button(peer, 'Finish the moment').tap();
    await peer.waitForFunction(async lock => (await navigator.locks.query()).pending.filter(entry => entry.name === lock).length === 2, lock);
    assert.equal(await read(), null);
    await peer.evaluate(() => window.releaseTeaSaves());

    await page.getByText('Moments shared: 1', { exact: true }).waitFor();
    await page.bringToFront();
    await page.waitForFunction(()=>document.activeElement?.textContent==='Back to room');
    await page.keyboard.press('Escape');
    await teaScene.waitFor({state:'hidden'});
    await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Kettle on the side table');
    await peer.getByText('Moments shared: 2', { exact: true }).waitFor();
    assert.deepEqual(JSON.parse(await read()), { sessions: 2, lastServed: 'snack' });
    await page.reload();
    await share(page, 'tea');

    const peerBytes = await read();
    await peer.evaluate(key => localStorage.setItem(key, 'unreadable-tea-history'), key);
    await button(page, 'Finish the moment').tap();
    await page.getByText('This moment couldn’t be saved. Try again?', { exact: true }).waitFor();
    assert.equal(await read(), 'unreadable-tea-history', 'A save cannot overwrite unreadable history');
    await peer.evaluate(({ key, peerBytes }) => localStorage.setItem(key, peerBytes), { key, peerBytes });
    assert.equal(await back.isEnabled(),true,'A failed write can be dismissed or retried');
    assert.equal(await teaScene.evaluate(element=>element.contains(document.activeElement)),true);
    await button(page, 'Try saving again').tap();
    await page.getByText('Moments shared: 3', { exact: true }).waitFor();
    assert.deepEqual(JSON.parse(await read()), { sessions: 3, lastServed: 'tea' });

    const latestBytes = await read();
    await peer.evaluate(key => localStorage.setItem(key, 'unreadable-at-entry'), key);
    await back.tap();
    await button(page, 'Kettle on the side table').tap();
    const readWarning = teaScene.getByText('Couldn’t read saved moments.', { exact: false });
    const retryRead = button(page, 'Retry saved moments');
    await readWarning.waitFor();
    await retryRead.waitFor({timeout:2500});
    assert.equal(await button(page, 'Pour tea').count(), 0);
    assert.equal(await button(page, 'Share biscuits').count(), 0);
    await retryRead.tap();
    await readWarning.waitFor();
    assert.equal(await read(), 'unreadable-at-entry', 'Retrying an unreadable history cannot replace it');
    await peer.evaluate(({key, latestBytes}) => localStorage.setItem(key, latestBytes), {key, latestBytes});
    await page.bringToFront();
    await retryRead.focus();
    await page.keyboard.press('Enter');
    const biscuits = button(page, 'Share biscuits');
    await page.waitForFunction(() =>
      [...document.querySelectorAll('[role="button"]')].some(node =>
        node.textContent === 'Share biscuits' && node.getAttribute('aria-disabled') !== 'true'));
    assert.equal(await teaScene.evaluate(element=>element.contains(document.activeElement)),true);
    assert.equal(await read(), latestBytes, 'Recovery is a read until the user finishes a new moment');
    await biscuits.tap();
    await button(page, 'Take your plate').tap();
    await button(page, 'Finish the moment').tap();
    await page.getByText('Moments shared: 4', { exact: true }).waitFor();
    assert.deepEqual(JSON.parse(await read()), { sessions: 4, lastServed: 'snack' });

    await peer.goto(new URL('?fixture=room-photos-other', url).href);
    await share(peer, 'snack');
    await button(peer, 'Finish the moment').tap();
    await peer.getByText('Moments shared: 1', { exact: true }).waitFor();
    assert.deepEqual(JSON.parse(await read()), { sessions: 4, lastServed: 'snack' });
    console.log(width + ' px: real tea and biscuits finish in order across tabs, restore after reload, retry without clobbering history and isolate owners');
  } finally {
    await context.close();
  }
}

async function checkPaperStarJar(browser, width, height) {
  const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true,
    reducedMotion: width === 430 ? 'reduce' : 'no-preference' });
  const key = '@lifequest/paper-star-jar/v1/offline-room-preview';
  const lock = 'lifequest:' + key;
  const peerStar = '2026-12-08:7';
  const savedStars = { teaserSeen: true, kept: [peerStar, 'fold:2026-12-09'] };
  try {
    const page = await context.newPage();
    const peer = await context.newPage();
    const button = name => page.getByRole('button', { name, exact: true });
    const scene = page.getByTestId('paper-star-moment');
    const focused = locator => locator.evaluate(element => element===document.activeElement);
    const jarButton = button('Paper star jar on the shelf');
    const watch = button('Watch him finish');
    const hold = button('Hold the star');
    const read = () => page.evaluate(key => localStorage.getItem(key), key);
    const openJar = tab => tab.getByRole('button', { name: 'Paper star jar on the shelf', exact: true }).tap();

    await page.addInitScript(key => {
      window.addEventListener('storage', event => {
        if (!window.holdNextJarUpdate || event.key !== key) return;
        window.holdNextJarUpdate = false;
        event.stopImmediatePropagation();
      }, true);
    }, key);
    await Promise.all([page.goto(url), peer.goto(url)]);
    const desk = button('Desk');
    const pressEnter = async locator => {
      await locator.focus();
      await page.keyboard.press('Enter');
    };
    await pressEnter(desk);
    await pressEnter(button('More moments'));
    await pressEnter(button('Replay paper star'));
    await watch.waitFor();
    assert.equal(await focused(watch), true, 'The Desk replay puts keyboard focus on its first action');
    await page.getByRole('dialog',{name:'Paper star with X',exact:true}).waitFor();
    assert.equal(await button('‹ Home').count(), 0);
    await page.keyboard.press('Enter');
    await hold.waitFor();
    assert.equal(await focused(hold), true);
    await page.keyboard.press('Enter');
    const setDown = button('Set it down');
    await setDown.waitFor();
    assert.equal(await focused(setDown), true);
    await page.keyboard.press('Tab');
    assert.equal(await focused(setDown), true);
    assert.equal(await button('Keep in the jar').count(), 0);
    await page.keyboard.press('Escape');
    await scene.waitFor({state:'hidden'});
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Desk');
    assert.equal(await read(), null, 'The Desk replay cannot earn a star');

    await openJar(page);
    await button('Fold a paper star with X').tap();
    await watch.tap();
    await hold.tap();
    await page.getByLabel('Folded paper star in close-up', {exact:true}).waitFor();
    await page.keyboard.press('Escape');
    await scene.waitFor({state:'hidden'});
    assert.equal(await read(), null, 'Leaving an invited fold before Keep must leave the jar empty');

    await openJar(page);
    await button('Fold a paper star with X').tap();
    await watch.tap();
    await peer.evaluate(({ key, lock, peerStar }) => new Promise(ready => {
      void navigator.locks.request(lock, () => new Promise(resolve => {
        window.finishPeerFold = () => {
          localStorage.setItem(key, JSON.stringify({ teaserSeen: true, kept: [peerStar] }));
          resolve();
        };
        ready();
      }));
    }), { key, lock, peerStar });
    await page.bringToFront();
    await button('Keep in the jar').tap();
    await page.waitForFunction(async ({ key, lock }) =>
      localStorage.getItem(key) !== null || (await navigator.locks.query()).pending.some(entry => entry.name === lock),
    { key, lock });
    assert.equal(await read(), null, 'A fold must wait for an in-progress peer save');
    await page.keyboard.press('Tab');
    assert.equal(await focused(scene), true, 'While saving, keyboard focus pauses on the scene');
    await page.keyboard.press('Escape');
    assert.equal(await scene.count(), 1, 'Escape cannot dismiss the scene during the star write');
    assert.equal(await page.getByText('There. It can’t get crushed now.', { exact: true }).count(), 0);

    await peer.evaluate(() => window.finishPeerFold());
    await page.getByText('There. It can’t get crushed now.', { exact: true }).waitFor();
    assert.deepEqual(JSON.parse(await read()), savedStars);
    assert.equal(await focused(button('Back to room')), true);
    assert.equal(await button('‹ Home').count(), 0, 'The saved-star receipt remains focused inside the scene');
    await page.keyboard.press('Escape');
    await scene.waitFor({state:'hidden'});
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Paper star jar on the shelf');
    assert.equal(await focused(jarButton), true);
    await page.reload();
    await openJar(page);
    const inspectJar = button('Inspect paper star jar');
    const jarTarget = await inspectJar.boundingBox();
    assert(jarTarget && jarTarget.width >= 44 && jarTarget.height >= 44, 'The painted jar has a phone-sized touch target');
    await page.touchscreen.tap(jarTarget.x + jarTarget.width / 2, jarTarget.y + jarTarget.height / 2);
    const backToShelf = button('Back to shelf');
    await backToShelf.waitFor();
    assert.equal(await focused(backToShelf), true, 'Opening the physical jar moves focus to its return action');
    await page.getByText('2 stars kept', { exact: true }).waitFor();
    await page.getByText('You already folded one together today.', { exact: true }).waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await focused(inspectJar), true, 'Leaving the inspection restores focus to the painted jar');
    assert.deepEqual(JSON.parse(await read()), savedStars, 'Inspecting the jar never changes the saved stars');
    assert.equal(await button('Fold a paper star with X').count(), 0);

    await peer.goto(new URL('?fixture=room-photos-other', url).href);
    await openJar(peer);
    await peer.getByText('Empty for now. Fold one with X and keep it here.', { exact: true }).waitFor();
    assert.deepEqual(JSON.parse(await read()), savedStars, 'A separate room owner cannot see or change these stars');

    const laterStars = {...savedStars, kept: [...savedStars.kept, '2026-12-08:8']};
    await peer.evaluate(({key, laterStars}) => localStorage.setItem(key, JSON.stringify(laterStars)), {key, laterStars});
    await page.getByText('3 stars kept', { exact: true }).waitFor({timeout:3000});
    await peer.getByText('Empty for now. Fold one with X and keep it here.', { exact: true }).waitFor();
    await peer.evaluate(key => localStorage.setItem(key, 'unreadable-paper-stars'), key);
    const warning = page.getByText('Could not read your saved stars. Your jar was left untouched.', { exact: true });
    const retry = button('Retry saved stars');
    await warning.waitFor();
    await pressEnter(retry);
    await warning.waitFor();
    assert.equal(await button('Fold a paper star with X').count(), 0);
    assert.equal(await read(), 'unreadable-paper-stars');

    // Model a missed cross-tab notification so the actual retry control must
    // perform the read. Do not change the account storage implementation.
    await page.evaluate(() => { window.holdNextJarUpdate = true; });
    await peer.evaluate(({key, laterStars}) => localStorage.setItem(key, JSON.stringify(laterStars)), {key, laterStars});
    await page.waitForFunction(() => window.holdNextJarUpdate === false);
    await warning.waitFor();
    await pressEnter(retry);
    await page.getByText('3 stars kept', { exact: true }).waitFor();
    assert.equal(await button('Fold a paper star with X').count(), 0);
    assert.deepEqual(JSON.parse(await read()), laterStars, 'Retry reads saved stars without rewriting them');
    console.log(width + ' px: paper-star replay, concurrent fold, live same-owner updates, read retry and separate-owner isolation passed');

  } finally {
    await context.close();
  }
}

async function checkLetterSaves(browser,width,height) {
  const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true});
  const key='@lifequest/future-letters/v1/offline-room-preview';
  try {
    const page=await context.newPage(), peer=await context.newPage();
    const button=(tab,name)=>tab.getByRole('button',{name,exact:true});
    const read=tab=>tab.evaluate(key=>localStorage.getItem(key),key);
    async function open(tab) {
      await tab.goto(url);
      await button(tab,'More room actions').click();
      await button(tab,'Letters').click();
      await button(tab,'Write a future letter').waitFor();
    }
    async function compose(tab,message,date) {
      await button(tab,'Write a future letter').click();
      await tab.getByLabel('Letter message',{exact:true}).fill(message);
      await tab.getByLabel('Opening date',{exact:true}).fill(date);
    }
    await open(page);
    assert.equal(await read(page),null,'Opening the letter drawer does not create a save');
    const date=await page.evaluate(()=>{
      const day=new Date();
      day.setDate(day.getDate()+2);
      return [day.getFullYear(),String(day.getMonth()+1).padStart(2,'0'),String(day.getDate()).padStart(2,'0')].join('-');
    });
    await compose(page,'First private test letter',date);
    await button(page,'Seal my letter').click();
    await page.getByText('✉ Sealed letter',{exact:true}).waitFor();
    const first=await read(page);
    assert.equal(JSON.parse(first).length,1);
    assert.equal(await page.getByText('First private test letter',{exact:true}).count(),0);
    await open(peer);
    assert.equal(await read(peer),first,'Reading a saved drawer leaves its exact bytes alone');
    await button(peer,'Delete letter').click();
    await page.bringToFront();
    await compose(page,'Second private test letter',date);
    await button(page,'Seal my letter').click();
    await button(page,'Write a future letter').waitFor();
    const second=await read(page);
    assert.equal(JSON.parse(second).length,2);
    await peer.bringToFront();
    await button(peer,'Confirm delete').click();
    await button(peer,'Reload saved letters').waitFor();
    assert.equal(await read(peer),second,'A stale confirmation cannot erase either letter');
    await button(peer,'Reload saved letters').click();
    await button(peer,'Write a future letter').waitFor();
    assert.equal(await read(peer),second);
    await open(page);
    await compose(page,'Draft retained after conflict',date);
    await compose(peer,'Third private test letter',date);
    await button(peer,'Seal my letter').click();
    await button(peer,'Write a future letter').waitFor();
    await page.bringToFront();
    await button(page,'Seal my letter').click();
    await button(page,'Reload saved letters').waitFor();
    assert.equal(await page.getByLabel('Letter message',{exact:true}).inputValue(),'Draft retained after conflict');
    assert.equal(await page.getByLabel('Opening date',{exact:true}).inputValue(),date);
    await button(page,'Reload saved letters').click();
    await button(page,'Seal my letter').click();
    await button(page,'Write a future letter').waitFor();
    await open(page);
    const saved=JSON.parse(await read(page));
    assert.deepEqual(saved.map(letter=>letter.message),[
      'Draft retained after conflict','Third private test letter','Second private test letter','First private test letter',
    ]);
    assert.equal(await page.getByRole('button',{name:'Open your letter',exact:true}).count(),0);
    await page.evaluate(({key,saved})=>localStorage.setItem(key,JSON.stringify([
      {id:'qa-due-letter',writtenAt:'2000-01-01',openOn:'2000-01-02',message:'An eligible letter still needs opening'},
      {id:'qa-opened-letter',writtenAt:'2000-02-01',openOn:'2000-02-02',openedAt:'2000-02-02',message:'A separate saved message'},
      ...saved,
    ])),{key,saved});
    await open(page);
    const dueText=page.getByText('An eligible letter still needs opening',{exact:true});
    const otherText=page.getByText('A separate saved message',{exact:true});
    const readDue=page.getByTestId('future-letter-read-qa-due-letter');
    const readOther=page.getByTestId('future-letter-read-qa-opened-letter');
    assert.equal(await dueText.count(),0,'A due sealed message still requires explicit opening');
    assert.equal(await otherText.count(),0,'Reopening the drawer does not reveal private messages');
    await button(page,'Open your letter').click();
    await dueText.waitFor();
    assert.equal(await otherText.count(),0,'Only one message appears in the reader');
    assert.equal(await button(page,'Write a future letter').count(),0);
    const back=await button(page,'Back to letters').boundingBox();
    assert(back&&back.width>=44&&back.height>=44&&back.y>=0&&back.y+back.height<=height);
    const afterOpening=await read(page);
    assert.ok(JSON.parse(afterOpening)[0].openedAt);
    await page.keyboard.press('Escape');
    await readDue.waitFor();
    await page.waitForFunction(()=>document.activeElement?.getAttribute('data-testid')==='future-letter-read-qa-due-letter');
    assert.equal(await dueText.count(),0);
    await readOther.tap();
    await otherText.waitFor();
    assert.equal(await dueText.count(),0);
    await button(page,'Delete letter').tap();
    await button(page,'Keep letter').tap();
    await otherText.waitFor();
    assert.equal(await read(page),afterOpening,'Reading or keeping an opened letter leaves its exact saved bytes alone');
    await button(page,'Back to letters').tap();
    await open(page);
    assert.equal(await dueText.count()+await otherText.count(),0,'Cold reopen shows envelope summaries only');
    await readDue.tap();
    await dueText.waitFor();
    const shots=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-room-shots';
    mkdirSync(shots,{recursive:true});
    await page.getByRole('dialog',{name:'Letters to future you'}).screenshot({path:join(shots,`future-letter-read-${width}.png`)});
    await button(page,'Delete letter').tap();
    await button(page,'Confirm delete').tap();
    await dueText.waitFor({state:'detached'});
    assert.deepEqual(JSON.parse(await read(page)),[JSON.parse(afterOpening)[1],...saved],
      'A fresh deletion only removes the selected letter');
    await readOther.tap();
    await otherText.waitFor();
    await button(page,'Delete letter').tap();
    await button(page,'Confirm delete').tap();
    await otherText.waitFor({state:'detached'});
    assert.deepEqual(JSON.parse(await read(page)),saved,'The remaining sealed letters stay intact');
    const dialog=page.getByRole('dialog',{name:'Letters to future you'});
    await dialog.waitFor();
    assert.equal(await button(page,'More room actions').count(),0,'Room controls stay behind the letter dialog');
    assert.equal(await button(page,'Chat').count(),0,'Chair footer cannot switch screens behind the letter dialog');
    assert.equal(await button(page,'‹ Home').count(),0,'Chair header cannot leave the letter dialog');
    await compose(page,'Unsealed personal draft',date);
    assert.equal(await page.getByText('✉ Sealed letter',{exact:true}).count(),0,'Saved rows stay out of the writing view');
    await page.getByLabel('Letter message',{exact:true}).focus();
    for(const key of ['Tab','Shift+Tab','Shift+Tab','Tab']){
      await page.keyboard.press(key);
      assert(await dialog.evaluate(node=>node.contains(document.activeElement)),'Letter dialog contains keyboard focus');
    }
    await page.getByLabel('Letter message',{exact:true}).focus();
    await page.keyboard.press('Escape');
    await button(page,'Keep writing').waitFor();
    await button(page,'Keep writing').click();
    assert.equal(await page.getByLabel('Letter message',{exact:true}).inputValue(),'Unsealed personal draft');
    await button(page,'Back to letters').click();
    await button(page,'Continue draft').click();
    assert.equal(await page.getByLabel('Opening date',{exact:true}).inputValue(),date);
    await page.getByLabel('Opening date',{exact:true}).focus();
    await page.keyboard.press('Escape');
    await button(page,'Keep writing').waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await page.getByLabel('Opening date',{exact:true}).inputValue(),date);
    const primary=await button(page,'Seal my letter').boundingBox();
    assert(primary&&primary.height>=44&&primary.width>=44,'The main letter action is touch-sized');
    await dialog.screenshot({path:join(shots,`future-letter-compose-${width}.png`)});
    await button(page,'Close').click();
    await button(page,'Discard draft and close').click();
    await dialog.waitFor({state:'detached'});
    await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='More room actions');
    assert.deepEqual(JSON.parse(await read(page)),saved,'Discarding a draft leaves saved letters alone');
    const damaged='[{"id":"damaged"}]';
    await page.evaluate(({key,damaged})=>localStorage.setItem(key,damaged),{key,damaged});
    await page.reload();
    await button(page,'More room actions').click();
    await button(page,'Letters').click();
    await button(page,'Reload saved letters').waitFor();
    assert.equal(await button(page,'Write a future letter').count(),0);
    assert.equal(await read(page),damaged,'An unreadable saved drawer stays untouched');
    if(width===390){
      await button(page,'Close').click();
      await button(page,'Cupboard ›').click();
      await button(page,'‹ Chair').waitFor();
      await button(page,'More room actions').click();
      await button(page,'Letters').click();
      await dialog.getByRole('button',{name:'Reload saved letters'}).waitFor();
      assert.equal(await button(page,'‹ Chair').count(),0,'The cupboard return stays behind the letter dialog');
      assert.equal(await button(page,'More room actions').count(),0,'Cupboard actions stay behind the letter dialog');
      await page.keyboard.press('Escape');
      await dialog.waitFor({state:'detached'});
      await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='More room actions');
      await button(page,'‹ Chair').waitFor();
      assert.equal(await read(page),damaged);
    }
    console.log(`PASS: ${width}px future letters preserve saved records and unsent drafts across two tabs`);
  } finally {
    await context.close();
  }
}

async function checkLetterDateRollover(browser, width, height) {
  const context = await browser.newContext({
    viewport: {width, height}, isMobile: true, hasTouch: true,
    reducedMotion: 'reduce', timezoneId: 'Asia/Karachi',
  });
  const key = '@lifequest/future-letters/v1/offline-room-preview';
  try {
    const page = await context.newPage();
    await page.clock.install({time: new Date('2027-01-12T18:55:00Z')});
    const button = name => page.getByRole('button', {name, exact: true});
    const read = () => page.evaluate(key => localStorage.getItem(key), key);
    await page.goto(url);
    await button('Drawer').tap();
    await button('Inspect the future-letter envelope').tap();
    for (const [date, message] of [
      ['2027-01-14', 'Later letter stays private'],
      ['2027-01-13', 'Midnight letter stays private until opened'],
    ]) {
      await button('Write a future letter').tap();
      await page.getByLabel('Letter message', {exact: true}).fill(message);
      await page.getByLabel('Opening date', {exact: true}).fill(date);
      await button('Seal my letter').tap();
      await button('Write a future letter').waitFor();
    }
    const ready = button('Open your letter');
    const dueMessage = page.getByText('Midnight letter stays private until opened', {exact: true});
    const laterMessage = page.getByText('Later letter stays private', {exact: true});
    const before = await read();
    assert.equal(JSON.parse(before).length, 2);
    assert.equal(await ready.count(), 0);
    assert.equal(await dueMessage.count() + await laterMessage.count(), 0);

    // Keep the physical drawer open through local midnight.
    await page.clock.fastForward('05:01');
    await ready.waitFor({timeout: 5000});
    assert.equal(await ready.count(), 1);
    assert.equal(await page.getByText('✉ Ready to open', {exact: true}).count(), 1);
    assert.equal(await page.getByText('✉ Sealed letter', {exact: true}).count(), 1);
    assert.equal(await dueMessage.count() + await laterMessage.count(), 0);
    assert.equal(await read(), before, 'The date change alone cannot open or rewrite a letter');

    await ready.tap();
    await dueMessage.waitFor();
    assert.equal(await laterMessage.count(), 0);
    const after = JSON.parse(await read());
    assert.deepEqual(after, [
      {...JSON.parse(before)[0], openedAt: '2027-01-13'},
      JSON.parse(before)[1],
    ]);
    await page.reload();
    await button('Drawer').tap();
    await button('Inspect the future-letter envelope').tap();
    await page.getByRole('button', {name: /^Read opened letter/}).waitFor();
    assert.equal(await ready.count(), 0);
    assert.equal(await dueMessage.count() + await laterMessage.count(), 0);
    const setVisibility = state => page.evaluate(state => {
      Object.defineProperty(document, 'visibilityState', {configurable: true, value: state});
      document.dispatchEvent(new Event('visibilitychange'));
    }, state);
    await setVisibility('hidden');
    await page.clock.setSystemTime(new Date('2027-01-14T03:00:00Z'));
    assert.equal(await ready.count(), 0);
    await setVisibility('visible');
    await ready.waitFor({timeout: 5000});
    assert.equal(await ready.count(), 1);
    assert.equal(await laterMessage.count(), 0);
    assert.deepEqual(JSON.parse(await read()), after);
    console.log(`PASS: ${width}px letters unlock on midnight and foreground without opening themselves or rewriting the drawer`);
  } finally {
    await context.close();
  }
}

async function checkPlaneApproach(browser,width,height,reduceMotion) {
  const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,
    reducedMotion:reduceMotion?'reduce':'no-preference'});
  const button=name=>page.getByRole('button',{name,exact:true});
  const open=button("Fold paper airplane on X's desk");
  const initial=page.getByTestId('x-before-folding-plane');
  const actorInRoom=actor=>actor.evaluate(node=>{
    const {x,y,width,height}=node.getBoundingClientRect();
    const backdrop=document.querySelector('[data-testid="room-chair-art"]').getBoundingClientRect();
    return {x:x-backdrop.x,y:y-backdrop.y,width,height};
  });
  const assertSamePosition=(before,after,spot)=>{
    assert.ok(before&&after, 'X must be painted on both sides of the handoff');
    for (const edge of ['x','y','width','height']) assert.ok(Math.abs(before[edge]-after[edge])<1,
      `Opening airplane should keep X on the ${spot}, with the same ${edge}: ${JSON.stringify({before,after})}`);
  };
  try {
    await page.goto(url);
    await open.waitFor();
    await page.evaluate(()=>{
      const beats='[data-testid="x-rises-for-paper"],[data-testid="x-walks-to-paper"],[data-testid="x-holds-plane"]';
      const returnBeats='[data-testid="x-walks-back-from-plane"],[data-testid="x-sits-after-plane"]';
      window.planeReturn=[];
      window.planeApproach=[];
      window.planeWalkStart=null;
      window.planeReturnStart=null;
      new MutationObserver(records=>{
        for(const {addedNodes} of records) for(const node of addedNodes){
          if(!(node instanceof HTMLElement))continue;
          for(const actor of node.matches(returnBeats)?[node]:node.querySelectorAll(returnBeats)){
            window.planeReturn.push(actor.dataset.testid);
            if(actor.dataset.testid==='x-walks-back-from-plane'){
              const art=document.querySelector('[data-testid="room-chair-art"]').getBoundingClientRect();
              window.planeReturnStart=actor.getBoundingClientRect().x-art.x;
            }
          }
          for(const actor of node.matches(beats)?[node]:node.querySelectorAll(beats)){
            window.planeApproach.push(actor.dataset.testid);
            if(actor.dataset.testid==='x-walks-to-paper'){
              const {x,y,width,height}=actor.getBoundingClientRect();
              const art=document.querySelector('[data-testid="room-chair-art"]').getBoundingClientRect();
              window.planeWalkStart={x:x-art.x,y:y-art.y,width,height};
            }
          }
        }
      }).observe(document.body,{subtree:true,childList:true});
    });
    const chair=await actorInRoom(page.getByTestId('x-chair'));
    await open.tap();
    await initial.waitFor();
    assertSamePosition(chair,await actorInRoom(initial),'chair');
    await button('Fold the paper').tap();
    await button('Throw folded airplane into room').waitFor();
    assert.deepEqual(await page.evaluate(()=>window.planeApproach),reduceMotion
      ? ['x-holds-plane'] : ['x-rises-for-paper','x-walks-to-paper','x-holds-plane']);
    await button('‹ Back').tap();
    const returnWalk=page.getByTestId('x-walks-back-from-plane');
    const dialog=page.getByTestId('room-plane-dialog');
    if(!reduceMotion){
      await returnWalk.waitFor();
      assert.equal(await open.count(),0,'Room props stay unavailable during the return walk');
      assert.equal(await button('Throw folded airplane into room').count(),0,'X cannot throw from the return route');
      await page.keyboard.press('Escape');
    }
    await dialog.waitFor({state:'detached'});
    assert.deepEqual(await page.evaluate(()=>window.planeReturn),reduceMotion
      ? [] : ['x-walks-back-from-plane','x-sits-after-plane']);
    assertSamePosition(chair,await actorInRoom(page.getByTestId('x-chair')),'chair after returning');

    const cancelFlight=width===390&&!reduceMotion;
    if(cancelFlight){
      await open.tap();
      await button('Fold the paper').tap();
      await button('Throw folded airplane into room').tap();
      await page.getByRole('img',{name:"Paper airplane flying across X's room",exact:true}).waitFor();
      await button('‹ Back').tap();
      await returnWalk.waitFor();
      assert.equal(await button('Pick up airplane from the floor').count(),0,'Canceling flight must never create a landing');
      await dialog.waitFor({state:'detached'});
    }

    await button('Cupboard ›').tap();
    await button('‹ Chair').tap();
    const rug=page.getByTestId('x-rug');
    await rug.waitFor();
    const rugPosition=await actorInRoom(rug);
    await open.tap();
    await initial.waitFor();
    assertSamePosition(rugPosition,await actorInRoom(initial),'rug');
    await button('‹ Back').tap();
    await rug.waitFor();
    assertSamePosition(rugPosition,await actorInRoom(rug),'rug');
    await open.tap();
    await initial.waitFor();
    const restingSprite=await actorInRoom(initial.locator(':scope > div').first());
    await page.evaluate(()=>{window.planeApproach.length=0;window.planeWalkStart=null;});
    await button('Fold the paper').tap();
    await button('Throw folded airplane into room').waitFor();
    assert.deepEqual(await page.evaluate(()=>window.planeApproach),reduceMotion
      ? ['x-holds-plane'] : ['x-walks-to-paper','x-holds-plane']);
    if(!reduceMotion) assertSamePosition(restingSprite,await page.evaluate(()=>window.planeWalkStart),'rug at the first step');
    if(cancelFlight){
      assert.equal(await page.evaluate(()=>localStorage.getItem('@lifequest/room-activities/v1/offline-room-preview')),null,
        'Canceling a flight must leave the saved best untouched even after the original landing time');
    }
    await button('Throw folded airplane into room').tap();
    await button('Pick up airplane from the floor').waitFor();
    const floor=page.getByTestId('plane-waits-on-floor');
    const landing=await actorInRoom(floor);
    const desk=await actorInRoom(page.getByTestId('x-holds-plane'));
    await page.evaluate(()=>{window.planeReturn.length=0;window.planeReturnStart=null;});
    await page.keyboard.press('Escape');
    if(!reduceMotion){
      await returnWalk.waitFor();
      assertSamePosition(landing,await actorInRoom(floor),'landing during return');
      assert.equal(await button('Pick up airplane from the floor').count(),0,'The floor plane is inert during return');
      const firstReturnX=await page.evaluate(()=>window.planeReturnStart);
      assert.ok(firstReturnX!==null&&Math.abs(firstReturnX-desk.x)<4,
        'Return starts at the desk: '+JSON.stringify({firstReturnX,deskX:desk.x}));
    }
    await dialog.waitFor({state:'detached'});
    assert.deepEqual(await page.evaluate(()=>window.planeReturn),reduceMotion ? [] : ['x-walks-back-from-plane']);
    assertSamePosition(rugPosition,await actorInRoom(rug),'rug after returning');
    await page.waitForFunction(()=>document.activeElement?.getAttribute('data-testid')==='room-plane-opener');
    console.log(`PASS: ${width}px ${reduceMotion?'reduced motion':'normal motion'} plane approaches and returns to X’s original chair or rug pose`);
  } finally {
    await page.close();
  }
}

async function watchPlaneLift(page) {
  await page.evaluate(()=>{
    const room=document.querySelector('[data-testid="room-plane-dialog"]');
    const samples=[];
    const center=node=>{
      const scene=room.getBoundingClientRect();
      const rect=node.getBoundingClientRect();
      return {x:(rect.x+rect.width/2-scene.x)/scene.width,y:(rect.y+rect.height/2-scene.y)/scene.height};
    };
    const start=center(room.querySelector('[data-testid="plane-waits-on-floor"]'));
    window.planeLiftTrace={start,samples,hand:null};
    const observer=new MutationObserver(()=>{
      const hand=room.querySelector('[data-testid="plane-in-carrying-hand"]');
      if(!hand)return;
      window.planeLiftTrace.hand=center(hand);
      observer.disconnect();
    });
    observer.observe(room,{childList:true,subtree:true});
    const frame=()=>{
      const paper=room.querySelector('[data-testid="plane-being-lifted"]');
      if(paper)samples.push(center(paper));
      if(!window.planeLiftTrace.hand)requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
}

async function assertPlaneLift(page) {
  await page.waitForFunction(()=>window.planeLiftTrace.hand!==null);
  const {start,samples,hand}=await page.evaluate(()=>window.planeLiftTrace);
  assert(samples.length>=4,'Actual rendered frames show the plane being lifted');
  assert(Math.hypot(samples[0].x-start.x,samples[0].y-start.y)<.015,
    'The lift begins where the plane landed');
  assert(samples.some(p=>p.y<start.y-.025&&p.y>hand.y+.025),
    'The plane visibly rises between the surface and X’s hand');
  assert(Math.hypot(samples.at(-1).x-hand.x,samples.at(-1).y-hand.y)<.015,
    'The lifted plane joins the carried plane without a jump');
}

async function checkInterruptedPlane(browser,width,height,interruptRelease) {
  const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:'no-preference'});
  page.setDefaultTimeout(9000);
  const button=name=>page.getByRole('button',{name,exact:true});
  const key='@lifequest/room-activities/v1/offline-room-preview';
  const readSave=()=>page.evaluate(key=>localStorage.getItem(key),key);
  const held=button('Throw folded airplane into room');
  const flight=page.getByTestId('plane-in-flight');
  const pickup=button('Pick up airplane from the floor');
  try {
    await page.clock.install();
    await page.goto(url);
    await button("Fold paper airplane on X's desk").tap();
    await button('Fold the paper').tap();
    await held.waitFor();
    await button('Aim: Balanced').tap();
    const before=await readSave();
    await page.evaluate(interruptRelease=>{
      const selector=interruptRelease?'[data-testid="x-releases-plane"]':'[data-testid="plane-in-flight"]';
      const observer=new MutationObserver(()=>{
        if(!document.querySelector(selector))return;
        observer.disconnect();
        Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});
        document.dispatchEvent(new Event('visibilitychange'));
      });
      observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['data-testid']});
    },interruptRelease);
    await held.tap();
    await page.waitForFunction(()=>document.visibilityState==='hidden');
    await page.clock.runFor(3_000);
    assert.equal(await readSave(),before,'A hidden throw never saves a landing');
    assert.equal(await pickup.count(),0,'No plane lands while the room is hidden');
    await page.evaluate(()=>{
      delete document.visibilityState;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.getByText('X held on to the plane. Throw again when you’re ready.',{exact:true}).waitFor();
    await button('Aim: High arc').waitFor();
    await held.waitFor();
    await page.clock.runFor(3_000);
    assert.equal(await flight.count(),0,'Returning to the room does not automatically rethrow');
    assert.equal(await readSave(),before);
    await held.tap();
    await flight.waitFor();
    await pickup.waitFor();
    await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key))?.airplaneBest>0,key);
    const landed=await readSave();
    await page.reload();
    assert.equal(await readSave(),landed,'Only the explicit foreground throw earns a persistent landing');
    console.log(`PASS: ${width}px ${interruptRelease?'release':'flight'} interruption retains the held plane and aim with no hidden landing`);
  } finally {
    await page.close();
  }
}

async function checkPlaneTableShot(browser,width,height,reduceMotion) {
  const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,
    reducedMotion:reduceMotion?'reduce':'no-preference'});
  page.setDefaultTimeout(9000);
  const button=name=>page.getByRole('button',{name,exact:true});
  const held=button('Throw folded airplane into room');
  const tablePickup=button('Pick up airplane from the side table');
  const floorPickup=button('Pick up airplane from the floor');
  const flight=page.getByTestId('plane-in-flight');
  const readSave=()=>page.evaluate(()=>localStorage.getItem('@lifequest/room-activities/v1/offline-room-preview'));
  const inspectLayer=async()=>{
    await flight.waitFor();
    return flight.evaluate(plane=>{
      const furniture=document.querySelector('[data-testid="plane-flight-furniture"]');
      const world=plane.closest('[data-testid="room-plane-dialog"]').getBoundingClientRect();
      const crop=furniture.getBoundingClientRect();
      return {plane:Number(getComputedStyle(plane).zIndex),furniture:Number(getComputedStyle(furniture).zIndex),
        left:(crop.left-world.left)/world.width,top:(crop.top-world.top)/world.height,
        touch:getComputedStyle(furniture).pointerEvents,
        artwork:furniture.querySelector('img')?.currentSrc};
    });
  };
  try{
    await page.goto(url);
    await button("Fold paper airplane on X's desk").tap();
    await button('Fold the paper').tap();
    await held.waitFor();
    for(const label of ['Balanced','High arc','Low glide'])await button('Aim: '+label).tap();
    await button('Aim: Side table').waitFor();
    if(!reduceMotion)await page.evaluate(()=>{
      const samples=[];
      let appeared=false;
      const capture=()=>{
        const glance=document.querySelector('[data-testid="x-airplane-flight-glance"]');
        if(glance){
          appeared=true;
          samples.push(Number(getComputedStyle(glance).opacity));
        }
        if(glance||!appeared)requestAnimationFrame(capture);
      };
      window.airplaneGlanceSamples=samples;
      requestAnimationFrame(capture);
    });
    await held.tap();
    if(!reduceMotion){
      const layers=await inspectLayer();
      assert.ok(layers.plane>layers.furniture,'The table shot approaches in front of the furniture');
      assert.ok(Math.abs(layers.left-294/390)<.002&&Math.abs(layers.top-318/520)<.002,'Foreground is registered to the room art');
      assert.ok(layers.artwork?.includes('x-room-crossing-furniture'),'Uses the original painted foreground cutout');
      assert.equal(layers.touch,'none');
    }
    await tablePickup.waitFor();
    await page.getByText('X: “It landed on the side table.”',{exact:true}).waitFor();
    const expression=page.getByTestId('x-holds-plane').getByTestId('x-airplane-landing-expression');
    await expression.waitFor();
    assert.equal(await expression.getAttribute('aria-hidden'),'true','The face does not add an accessibility stop');
    assert.equal(await page.getByTestId('x-airplane-flight-glance').count(),0,'The flight glance ends at landing');
    if(!reduceMotion){
      const glance=await page.evaluate(()=>window.airplaneGlanceSamples);
      assert(glance.some(opacity=>opacity<.15)&&glance.some(opacity=>opacity>.65),
        'X raises his eyes during the arc and looks down as it lands');
    }
    assert.equal(await floorPickup.count(),0,'A table landing never draws a duplicate on the floor');
    assert.equal(await readSave(),null,'A table shot does not award a rug score');
    const tabletop=await tablePickup.evaluate(node=>{
      const pickup=node.getBoundingClientRect();
      const room=node.closest('[data-testid="room-plane-dialog"]').getBoundingClientRect();
      return {x:(pickup.left+pickup.width/2-room.left)/room.width,
        y:(pickup.top+pickup.height/2-room.top)/room.height,w:pickup.width,h:pickup.height};
    });
    assert.ok(Math.abs(tabletop.x-320/390)<.002&&Math.abs(tabletop.y-371/520)<.002&&tabletop.w>=44&&tabletop.h>=44,
      'The 44px pickup is on the exposed tabletop before the clay pot: '+JSON.stringify(tabletop));
    if(!reduceMotion)await watchPlaneLift(page);
    await tablePickup.tap();
    if(!reduceMotion)await assertPlaneLift(page);
    await held.waitFor();
    assert.equal(await expression.count(),0,'The landing expression clears when the plane is back in his hand');
    await button('Aim: Side table').tap();
    await button('Aim: Balanced').waitFor();
    await held.tap();
    if(!reduceMotion){
      const layers=await inspectLayer();
      assert.ok(layers.plane<layers.furniture,'A rug shot crosses behind the foreground');
    }
    await floorPickup.waitFor();
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('@lifequest/room-activities/v1/offline-room-preview'))?.airplaneBest>0);
    await button('‹ Back').tap();
    await button("Fold paper airplane on X's desk").waitFor();
    await page.reload();
    assert.ok(JSON.parse(await readSave()).airplaneBest>0,'The real rug score remains after reload');
    console.log(`PASS: ${width}px ${reduceMotion?'reduced':'normal'} table landing and pickup, separate rug depth and score`);
  }finally{await page.close();}
}

async function checkPlaneFlick(browser, width, height, touch) {
  const page = await browser.newPage({
    viewport:{width,height}, isMobile:touch, hasTouch:touch, reducedMotion:'reduce',
  });
  page.setDefaultTimeout(6500);
  try {
    const button = name => page.getByRole('button',{name,exact:true});
    const held = button('Throw folded airplane into room');
    const floor = button('Pick up airplane from the floor');
    const aim = button('Aim: Low glide');
    await page.goto(url);
    await button("Fold paper airplane on X's desk").click();
    await button('Fold the paper').click();
    await held.waitFor();
    await button('Aim: Balanced').click();
    await button('Aim: High arc').click();
    await aim.waitFor();
    const rect = await held.boundingBox();
    assert(rect,'The gesture starts on the real plane in X’s hand');
    const x = Math.round(rect.x + rect.width/2);
    const y = Math.round(rect.y + rect.height/2);
    const start = {x,y};
    const middle = {x:x+54,y:y-67};
    const end = {x:x+104,y:y-154};
    assert(end.x < width && end.y > 0 && end.x > rect.x + rect.width);
    const client = touch ? await page.context().newCDPSession(page) : null;
    if (client) {
      const send = (type,point) => client.send('Input.dispatchTouchEvent',{
        type,touchPoints:point?[{...point,id:0}]:[],
      });
      await send('touchStart',start);
      await send('touchMove',middle);
      await send('touchCancel');
      assert(await held.isVisible(),'Cancel must leave the folded plane and aim intact');
      assert.equal(await floor.count(),0,'Cancel must not land the plane');
      await send('touchStart',start);
      await send('touchMove',{x:x+3,y:y-60});
      await send('touchEnd');
      assert(await held.isVisible(),'A mostly vertical drag must not turn into a throw');
      await send('touchStart',start);
      await send('touchMove',middle);
      await send('touchMove',end);
      await send('touchEnd');
    } else {
      await page.mouse.move(start.x,start.y);
      await page.mouse.down();
      await page.mouse.move(x+3,y-60,{steps:4});
      await page.mouse.up();
      assert(await held.isVisible(),'A mostly vertical drag must not turn into a throw');
      await page.mouse.move(start.x,start.y);
      await page.mouse.down();
      await page.mouse.move(end.x,end.y,{steps:6});
      await page.mouse.up();
    }
    const measure = target => target.evaluate(node => {
      const room = node.closest('[data-testid="room-plane-dialog"]').getBoundingClientRect();
      const box = node.getBoundingClientRect();
      return (box.left + box.width/2 - room.left)/room.width;
    });
    await floor.waitFor();
    assert(Math.abs(await measure(floor)-.7928)<.004,
      'The release outside X’s hand must use the real gesture distance, independent of the low preset');
    await floor.click();
    await held.waitFor();
    await aim.waitFor();
    if(touch) await held.tap();
    else await held.click();
    await floor.waitFor();
    assert(Math.abs(await measure(floor)-.7118)<.004,
      'A normal activation after the flick must still use the selected low preset');
    console.log(`PASS: ${width}px ${touch?'touch':'mouse'} airplane flick releases outside the hand; tap preserves the preset`);
  } finally {
    await page.close();
  }
}

async function delayPlaneLayout(page,holdViewportResize=false) {
  await page.addInitScript(holdViewportResize=>{
    const Original=window.ResizeObserver;
    let paused=false;
    let latestLayout;
    let latestViewportResize;
    if(holdViewportResize){
      const viewport=window.visualViewport;
      const addListener=viewport.addEventListener.bind(viewport);
      viewport.addEventListener=(type,listener,options)=>{
        addListener(type,type==='resize'?event=>{
          if(paused) latestViewportResize=()=>listener.call(viewport,event);
          else listener.call(viewport,event);
        }:listener,options);
      };
    }
    window.pausePlaneLayout=()=>{paused=true;};
    window.releaseViewportResize=()=>{latestViewportResize?.();latestViewportResize=undefined;};
    window.releasePlaneLayout=()=>{
      paused=false;
      latestLayout?.();
      latestLayout=undefined;
    };
    window.ResizeObserver=class extends Original{
      constructor(callback){
        super((entries,observer)=>{
          const isPlane=entries.some(entry=>entry.target.getAttribute('data-testid')==='room-plane-dialog');
          if(paused&&isPlane)latestLayout=()=>callback(entries,observer);
          else callback(entries,observer);
        });
      }
    };
  },holdViewportResize);
}

async function checkRotatedPlaneApproach(browser,width,height,reduceMotion) {
  const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,
    reducedMotion:reduceMotion?'reduce':'no-preference'});
  const button=name=>page.getByRole('button',{name,exact:true});
  const held=button('Throw folded airplane into room');
  const dialog=page.getByTestId('room-plane-dialog');
  try {
    await delayPlaneLayout(page);
    await page.goto(url);
    await button("Fold paper airplane on X's desk").tap();
    const paper=button('Fold the paper');
    await page.getByTestId('x-before-folding-plane').waitFor();
    await paper.waitFor();
    await page.evaluate(()=>{
      const scene=document.querySelector('[data-testid="room-plane-dialog"]');
      const observer=new MutationObserver(()=>{
        const node=scene.querySelector('[data-testid="x-walks-to-paper"]');
        if(!node)return;
        observer.disconnect();
        const room=scene.getBoundingClientRect();
        const actor=node.getBoundingClientRect();
        window.planeApproachFoot={
          x:(actor.x+actor.width/2-room.x)/room.width,
          y:(actor.bottom-room.y)/room.height,
        };
      });
      observer.observe(scene,{subtree:true,childList:true});
      window.pausePlaneLayout();
    });
    await page.setViewportSize({width:height,height:width});
    await page.waitForFunction(shortSide=>document.querySelector('[data-testid="room-plane-dialog"]')
      .getBoundingClientRect().height<=shortSide,width);
    await paper.tap();
    if(!reduceMotion){
      await page.waitForFunction(()=>window.planeApproachFoot);
      const foot=await page.evaluate(()=>window.planeApproachFoot);
      assert(Math.abs(foot.x-.815)<.005&&Math.abs(foot.y-.68)<.005,
        'The first approach frame starts by the chair after rotation: '+JSON.stringify(foot));
    }
    await held.waitFor();
    const checkHand=async()=>{
      const {foot,x,y,w,h,hits}=await held.evaluate(plane=>{
        const dialog=plane.closest('[data-testid="room-plane-dialog"]');
        const frame=dialog.getBoundingClientRect();
        const actor=dialog.querySelector('[data-testid="x-holds-plane"]').getBoundingClientRect();
        const prop=plane.getBoundingClientRect();
        const centerX=prop.left+prop.width/2;
        const centerY=prop.top+prop.height/2;
        return {foot:{x:(actor.left+actor.width/2-frame.left)/frame.width,y:(actor.bottom-frame.top)/frame.height},
          x:Math.abs(centerX-(actor.left+actor.width*73/80)),
          y:Math.abs(centerY-(actor.top+actor.height*53/112)),
          w:prop.width,h:prop.height,hits:plane.contains(document.elementFromPoint(centerX,centerY))};
      });
      assert(Math.abs(foot.x-.5)<.005&&Math.abs(foot.y-.694)<.005,
        'X stands at the desk before and after layout catches up: '+JSON.stringify(foot));
      assert(x<1&&y<1&&w>=44&&h>=44&&hits,'The real folded plane is reachable in X’s hand: '+JSON.stringify({x,y,w,h,hits}));
    };
    await checkHand();
    const actor=page.getByTestId('x-holds-plane');
    const beforeLayout=await actor.boundingBox();
    assert(beforeLayout);
    await page.evaluate(()=>window.releasePlaneLayout());
    await page.waitForFunction(previousWidth=>Math.abs(document.querySelector('[data-testid="x-holds-plane"]')
      .getBoundingClientRect().width-previousWidth)>1,beforeLayout.width);
    await checkHand();
    await held.tap();
    await button('Pick up airplane from the floor').waitFor();
    await button('‹ Back').tap();
    await dialog.waitFor({state:'detached'});
    await page.getByTestId('x-chair').waitFor();
    console.log(`PASS: ${width}px rotated ${reduceMotion?'reduced':'animated'} approach, desk handoff and throw`);
  } finally {
    await page.close();
  }
}

async function checkRotatedPlaneRelease(browser,width,height,tableShot) {
  const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true});
  const button=name=>page.getByRole('button',{name,exact:true});
  try {
    await delayPlaneLayout(page);
    await page.goto(url);
    await button("Fold paper airplane on X's desk").tap();
    await button('Fold the paper').tap();
    const held=button('Throw folded airplane into room');
    await held.waitFor();
    if(tableShot){
      for(const label of ['Balanced','High arc','Low glide'])await button('Aim: '+label).tap();
      await button('Aim: Side table').waitFor();
    }
    await page.evaluate(()=>{
      window.releaseTrace={};
      const scene=document.querySelector('[data-testid="room-plane-dialog"]');
      const observer=new MutationObserver(()=>{
        const actor=scene.querySelector('[data-testid="x-releases-plane"]');
        const plane=scene.querySelector('img[src*="paper-airplane-folded"]');
        if(!actor||!plane)return;
        const flying=scene.querySelector('[data-testid="plane-in-flight"]');
        const stage=flying?'flight':'release';
        if(window.releaseTrace[stage])return;
        const body=actor.getBoundingClientRect();
        const prop=(flying??plane).getBoundingClientRect();
        window.releaseTrace[stage]={
          x:prop.left+prop.width/2-(body.left+body.width*75/80),
          y:prop.top+prop.height/2-(body.top+body.height*39/112),
        };
        if(flying)observer.disconnect();
      });
      observer.observe(scene,{subtree:true,childList:true});
      window.pausePlaneLayout();
    });
    await page.setViewportSize({width:height,height:width});
    await page.waitForFunction(shortSide=>document.querySelector('[data-testid="room-plane-dialog"]')
      .getBoundingClientRect().height<=shortSide,width);
    await held.tap();
    await page.waitForFunction(()=>window.releaseTrace.flight);
    const {release,flight}=await page.evaluate(()=>window.releaseTrace);
    assert(release&&Math.hypot(release.x,release.y)<1,
      'During aim the plane stays in the release hand after rotation: '+JSON.stringify(release));
    assert(Math.hypot(flight.x,flight.y)<1,
      'The first flight frame starts from the rendered release hand: '+JSON.stringify(flight));
    await button(tableShot?'Pick up airplane from the side table':'Pick up airplane from the floor').waitFor();
    const key='@lifequest/room-activities/v1/offline-room-preview';
    if(!tableShot)await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key))?.airplaneBest>0,key);
    await page.evaluate(()=>window.releasePlaneLayout());
    await button('‹ Back').tap();
    await page.getByTestId('room-plane-dialog').waitFor({state:'detached'});
    await page.reload();
    assert.equal(await page.evaluate(key=>Boolean(JSON.parse(localStorage.getItem(key))?.airplaneBest),key),
      !tableShot,'Only a floor landing keeps its score after reload');
    console.log(`PASS: ${width}px rotated ${tableShot?'table':'rug'} launch starts in X’s hand and keeps the expected score`);
  } finally {
    await page.close();
  }
}

async function checkPlaneLandingVisibility(browser,width,height,rotate,reduceMotion=true,returnFromDesk=false) {
  const framePaddingChanges=rotate&&!reduceMotion&&!returnFromDesk&&height>824;
  const page=await browser.newPage({
    viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:reduceMotion?'reduce':'no-preference',
  });
  page.setDefaultTimeout(8000);
  try {
    if(rotate) await delayPlaneLayout(page,framePaddingChanges);
    const button=name=>page.getByRole('button',{name,exact:true});
    const floor=button('Pick up airplane from the floor');
    const reaction=page.getByText('X: “It actually flew. Do you want it back?”',{exact:true});
    await page.goto(url);
    await button("Fold paper airplane on X's desk").tap();
    await button('Fold the paper').tap();
    await button('Throw folded airplane into room').tap();
    await reaction.waitFor();
    const landingInRoom=()=>floor.evaluate(node=>{
      const room=node.closest('[data-testid="room-plane-dialog"]').getBoundingClientRect();
      const prop=node.getBoundingClientRect();
      return {x:(prop.x+prop.width/2-room.x)/room.width,y:(prop.y+prop.height/2-room.y)/room.height};
    });
    const before=await landingInRoom();
    if(rotate) {
      await page.evaluate(()=>window.pausePlaneLayout());
      await page.setViewportSize({width:height,height:width});
      await page.waitForFunction(shortSide=>document.querySelector('[data-testid="room-plane-dialog"]')
        .getBoundingClientRect().height<=shortSide,width);
    }
    // Read the room, actor and controls in the same rendered frame.
    const {prop,dialogue,action,room,actor,back}=await reaction.evaluate(text=>{
      const scene=text.closest('[data-testid="room-plane-dialog"]');
      const rect=node=>node.getBoundingClientRect().toJSON();
      return {prop:rect(scene.querySelector('[data-testid="plane-waits-on-floor"]')),
        dialogue:rect(text),action:rect(scene.querySelector('[data-testid="plane-next-action"]')),
        room:rect(scene),actor:rect(scene.querySelector('[data-testid="x-holds-plane"]')),
        back:rect(scene.querySelector('[aria-label="‹ Back"]'))};
    });
    const overlaps=(a,b)=>a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;
    assert(!overlaps(prop,dialogue)&&!overlaps(prop,action),
      'Speech and the alternate action must leave the actual plane visible: '+JSON.stringify({prop,dialogue,action}));
    assert(action.height>=44&&prop.height>=44,'Both ways to pick up the plane must be touchable');
    const target={x:prop.x+prop.width/2,y:prop.y+prop.height-4};
    assert(await floor.evaluate((node,{x,y})=>node.contains(document.elementFromPoint(x,y)),target),
      'The lower part of the plane must receive a real finger tap');
    assert(dialogue.y>=room.y&&dialogue.bottom<=room.bottom&&dialogue.x>=room.x&&dialogue.right<=room.right,
      'The landing reaction stays visible while the room layout catches up: '+JSON.stringify({dialogue,room}));
    assert(!overlaps(dialogue,actor)&&!overlaps(dialogue,back),
      'The landing line leaves X’s reaction and Back visible: '+JSON.stringify({dialogue,actor,back}));
    if(process.env.LIFEQUEST_LANDING_SHOTS) {
      await page.screenshot({path:join(process.env.LIFEQUEST_LANDING_SHOTS,
        `landing-${width}${rotate?'-rotated':''}${reduceMotion?'':'-animated'}.png`)});
    }
    const after=await landingInRoom();
    assert(Math.abs(after.x-before.x)<.005&&Math.abs(after.y-before.y)<.005,
      'The landing stays in the same part of the room: '+JSON.stringify({before,after}));
    if(!reduceMotion){
      assert(Math.abs(actor.x+actor.width/2-(room.x+room.width*.5))<1&&
        Math.abs(actor.bottom-(room.y+room.height*.694))<1,
      'X stays at the desk before pickup, even while the layout callback is delayed: '+JSON.stringify({actor,room}));
    }
    if(returnFromDesk){
      await page.evaluate(()=>{
        const scene=document.querySelector('[data-testid="room-plane-dialog"]');
        const observer=new MutationObserver(()=>{
          const returning=scene.querySelector('[data-testid="x-walks-back-from-plane"]');
          if(!returning)return;
          observer.disconnect();
          const room=scene.getBoundingClientRect();
          const actor=returning.getBoundingClientRect();
          window.planeRotatedReturnStart={
            x:(actor.x+actor.width/2-room.x)/room.width,
            y:(actor.y+actor.height-room.y)/room.height,
          };
        });
        observer.observe(scene,{subtree:true,childList:true});
      });
      await page.keyboard.press('Escape');
      await page.waitForFunction(()=>window.planeRotatedReturnStart);
      const foot=await page.evaluate(()=>window.planeRotatedReturnStart);
      assert(Math.abs(foot.x-.5)<.005&&Math.abs(foot.y-.694)<.005,
        'The first return frame starts at the resized desk: '+JSON.stringify(foot));
      await page.evaluate(()=>window.releasePlaneLayout());
      await page.getByTestId('room-plane-dialog').waitFor({state:'detached'});
      await page.getByTestId('x-chair').waitFor();
      console.log(`PASS: ${width}px rotated return starts at the desk and reaches the original chair`);
      return;
    }
    if(!reduceMotion)await watchPlaneLift(page);
    await page.touchscreen.tap(target.x,target.y);
    const groundPlane=page.getByTestId('plane-waits-on-floor');
    if(!reduceMotion){
      const walk=page.getByTestId('x-walks-to-landed-plane');
      await walk.waitFor();
      if(framePaddingChanges){
        // Let the real phone-frame padding update during the walk while the
        // airplane's ResizeObserver still holds its own layout notification.
        await page.evaluate(()=>window.releaseViewportResize());
        await page.waitForFunction(previousHeight=>document.querySelector('[data-testid="room-plane-dialog"]')
          .getBoundingClientRect().height>previousHeight,room.height);
      }
      const {foot,waitingPlane,currentRoom}=await walk.evaluate(node=>{
        const actor=node.getBoundingClientRect();
        const dialog=node.closest('[data-testid="room-plane-dialog"]');
        const room=dialog.getBoundingClientRect();
        return {
          foot:{x:(actor.x+actor.width/2-room.x)/room.width,y:(actor.y+actor.height-room.y)/room.height},
          waitingPlane:dialog.querySelector('[data-testid="plane-waits-on-floor"]').getBoundingClientRect().toJSON(),
          currentRoom:room.toJSON(),
        };
      });
      assert(foot.x>=.49&&foot.x<=.59&&foot.y>=.66&&foot.y<=.76,
        'X starts the pickup at the desk in the resized room: '+JSON.stringify(foot));
      assert(Math.abs(waitingPlane.x+waitingPlane.width/2-(currentRoom.x+after.x*currentRoom.width))<1&&
        Math.abs(waitingPlane.y+waitingPlane.height/2-(currentRoom.y+after.y*currentRoom.height))<1,
      'The airplane stays at its landing point in the moving room while X walks');
    }
    if(rotate) await page.evaluate(()=>window.releasePlaneLayout());
    if(!reduceMotion){
      await assertPlaneLift(page);
      await page.getByTestId('x-carries-plane-back').waitFor();
      assert.equal(await groundPlane.count(),0,'X lifts the airplane before carrying it back');
    }
    await button('Throw folded airplane into room').waitFor();
    console.log(`PASS: ${width}px${rotate?' rotated':''} floor plane is visible and directly touchable (${reduceMotion?'reduced motion':'animated pickup'})`);
  } finally {
    await page.close();
  }
}

async function checkPlaneResize(browser, from, to) {
  const page = await browser.newPage({
    viewport: { width: from[0], height: from[1] }, isMobile: true, hasTouch: true,
    reducedMotion: 'no-preference',
  });
  page.setDefaultTimeout(8000);
  const button = name => page.getByRole('button', { name, exact: true });
  const flight = () => {
    const plane = document.querySelector('[aria-label^="Paper airplane flying across"]');
    if (!plane) return null;
    const world = plane.parentElement.getBoundingClientRect();
    const rect = plane.getBoundingClientRect();
    return { width: world.width, fraction: (rect.left + rect.width / 2 - world.left) / world.width };
  };
  try {
    await page.goto(url);
    await button("Fold paper airplane on X's desk").tap();
    await button('Fold the paper').tap();
    await button('Throw folded airplane into room').tap();
    await page.waitForFunction('(' + flight + ')()?.fraction > 0.67');
    const before = await page.evaluate(flight);
    await page.setViewportSize({ width: to[0], height: to[1] });
    await page.waitForFunction('Math.abs(((' + flight + ')()?.width ?? ' + before.width + ') - ' + before.width + ') > 12');
    // Track several frames: React Native Web may deliver the measured layout
    // later than the browser changes the overlay's bounding box.
    const after = await page.evaluate(`new Promise(resolve => {
      const measure = ${flight};
      const until = performance.now() + 450;
      let minimum = Infinity;
      const sample = () => {
        const current = measure();
        if (current) minimum = Math.min(minimum, current.fraction);
        if (performance.now() >= until || !current) resolve(minimum);
        else requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    })`);
    assert(Number.isFinite(after) && after >= before.fraction - .035,
      'The airplane must not jump back toward X during a resize: ' + JSON.stringify({ before, after }));
    const landed = button('Pick up airplane from the floor');
    await landed.waitFor();
    assert.equal(await landed.count(), 1, 'Flight should end with one retrievable plane');
    await landed.tap();
    await page.getByTestId('x-walks-to-landed-plane').waitFor();
    await button('Throw folded airplane into room').waitFor();
    console.log(from[0] + ' to ' + to[0] + ' px: one uninterrupted flight, landing and pickup');
  } finally {
    await page.close();
  }
}

// A real mouse drag immediately after the zoom switch must use the pane's
// painted bounds even if the browser has not delivered the next onLayout.
async function checkRainZoomLayout(browser,width,height) {
  const page=await browser.newPage({viewport:{width,height}});
  page.setDefaultTimeout(8000);
  try{
    await page.addInitScript(()=>{
      let pending=[];
      const Original=window.ResizeObserver;
      window.holdGlassLayout=false;
      window.releaseGlassLayout=()=>{
        window.holdGlassLayout=false;
        const callbacks=pending;pending=[];callbacks.forEach(callback=>callback());
      };
      window.ResizeObserver=class extends Original{
        constructor(callback){
          super((entries,observer)=>{
            if(window.holdGlassLayout)pending.push(()=>callback(entries,observer));
            else callback(entries,observer);
          });
        }
      };
    });
    const button=name=>page.getByRole('button',{name,exact:true});
    const empty=page.getByText('Trace the mist on the glass.',{exact:true});
    const kept=page.getByText('1 stroke kept',{exact:true});
    await page.goto(url);
    await button('More room actions').click();
    await button('Play with X').click();
    await button('Draw on the rainy window').click();
    const glass=page.getByTestId('room-rain-window-glass');
    await empty.waitFor();
    for(let i=0;i<3;i++){
      await glass.focus();
      await page.getByTestId('rain-keyboard-cursor').waitFor();
      await page.keyboard.press('Enter');
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      await kept.waitFor();
      await button('Undo').click();
      await empty.waitFor();
      await page.evaluate(()=>window.holdGlassLayout=true);
      await button('Zoom window').click();
      await page.getByTestId('rain-illustrated-frame').waitFor();
      const bounds=await glass.boundingBox();
      await page.mouse.move(bounds.x+bounds.width*.22,bounds.y+bounds.height*.18);
      await page.mouse.down();
      await page.mouse.move(bounds.x+bounds.width*.37,bounds.y+bounds.height*.30,{steps:8});
      await page.mouse.up();
      await page.evaluate(()=>window.releaseGlassLayout());
      await kept.waitFor();
      assert.ok(await page.getByTestId('rain-saved-marks').locator('div').count()>0);
      await button('Return to window').click();
      await button('Undo').click();
      await empty.waitFor();
    }
    await button('Zoom window').click();
    await page.getByTestId('rain-illustrated-frame').waitFor();
    const reviewPane=await glass.boundingBox();
    assert.ok(reviewPane);
    await page.mouse.move(reviewPane.x+reviewPane.width*.22,reviewPane.y+reviewPane.height*.18);
    await page.mouse.down();
    await page.mouse.move(reviewPane.x+reviewPane.width*.37,reviewPane.y+reviewPane.height*.30,{steps:8});
    await page.mouse.up();
    await kept.waitFor();
    await button('Clear').click();
    await button('Keep it').waitFor();
    await page.keyboard.press('Enter');
    await kept.waitFor();
    await button('Confirm clear').waitFor({state:'hidden'});
    await button('Clear').click();
    await button('Confirm clear').click();
    await empty.waitFor();
    await page.reload();
    await page.getByTestId('lifequest-room-offline-preview').waitFor();
    await button('More room actions').click();
    await button('Play with X').click();
    await button('Draw on the rainy window').click();
    await empty.waitFor();
    console.log(width+' px: repeated zoom drags survive delayed layout, and only a separate clear review erases the drawing after reload');
  }finally{await page.close();}
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    for (const [width,height] of [[320,640],[390,844],[430,900]]) {
      for (const reduceMotion of [false,true]) await checkPlaneApproach(browser,width,height,reduceMotion);
    }
    for(const [width,height] of [[320,640],[390,844],[430,900]]) {
      for(const reduceMotion of [false,true])await checkRotatedPlaneApproach(browser,width,height,reduceMotion);
    }
    for(const [w,h] of [[320,640],[390,844],[430,900]])await checkRotatedPlaneRelease(browser,w,h,false);
    await checkRotatedPlaneRelease(browser,390,844,true);
    for(const [width,height,reduceMotion] of [[320,640,false],[390,844,false],[430,900,true],[640,320,false]]) {
      await checkPlaneTableShot(browser,width,height,reduceMotion);
    }
    await checkPlaneFlick(browser,320,640,true);
    await checkPlaneFlick(browser,390,844,true);
    await checkPlaneFlick(browser,430,900,true);
    await checkPlaneFlick(browser,1280,900,false);
    for(const [w,h] of [[320,640],[390,844],[430,900]]) {
      for(const rotate of [false,true])await checkPlaneLandingVisibility(browser,w,h,rotate);
      await checkPlaneLandingVisibility(browser,w,h,true,false);
      await checkPlaneLandingVisibility(browser,w,h,true,false,true);
    }
    await checkInterruptedPlane(browser,320,640,true);
    await checkInterruptedPlane(browser,390,844,false);
    await checkInterruptedPlane(browser,430,900,false);
    await checkPausedStars(browser,320,640,false);
    await checkPausedStars(browser,390,844,false);
    await checkPausedStars(browser,430,900,true);
    await checkPlaneResize(browser, [360, 780], [430, 900]);
    await checkPlaneResize(browser, [430, 900], [360, 780]);
    for(const [width,height] of [[320,640],[390,844],[430,900]])await checkRainZoomLayout(browser,width,height);
    for(const [width,height] of [[320,640],[390,844],[430,900]])await checkLetterDateRollover(browser,width,height);
    for (const [width, height] of [[320, 640], [390, 844], [430, 900]]) {
      const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true });
      page.setDefaultTimeout(8000);
      const button = name => page.getByRole('button', { name, exact: true });
      const drawerTitle = page.getByText('The drawer', { exact: true });
      try {
        await page.goto(url, { waitUntil: 'domcontentloaded' });
        await page.getByTestId('lifequest-room-offline-preview').waitFor();
        const drawer = button('Drawer');
        await drawer.waitFor();
        const box = await drawer.boundingBox();
        assert.ok(box);
        const tapDrawerPosition = () => page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);

        await button('More room actions').click();
        await button('Play with X').click();
        await button('Draw on the rainy window').click();
        await page.getByText('Trace the mist on the glass.', { exact: true }).waitFor();
        await tapDrawerPosition();
        assert.equal(await drawerTitle.count(), 0, 'Tapping through the rainy window must not open the drawer');

        await button('Zoom window').click();
        const glass = page.getByTestId('room-rain-window-glass');
        await glass.waitFor();
        const pane = await glass.boundingBox();
        assert.ok(pane);
        const start = { x: pane.x + pane.width * .22, y: pane.y + pane.height * .18 };
        const end = { x: pane.x + pane.width * .37, y: pane.y + pane.height * .30 };
        const touch = (type, point) => cdp.send('Input.dispatchTouchEvent', {
          type, touchPoints: point ? [point] : [],
        });
        const cdp = await page.context().newCDPSession(page);
        await touch('touchStart', start);
        for (let i = 1; i <= 6; i++) {
          await touch('touchMove', { x: start.x + (end.x - start.x) * i / 6, y: start.y + (end.y - start.y) * i / 6 });
        }
        await touch('touchEnd');
        await page.getByText('1 stroke kept', { exact: true }).waitFor();
        const clearTarget = await button('Clear').boundingBox();
        assert.ok(clearTarget && clearTarget.width >= 44 && clearTarget.height >= 44);
        const clearPoint = { x: clearTarget.x + clearTarget.width / 2, y: clearTarget.y + clearTarget.height / 2 };
        await touch('touchStart', clearPoint);
        await touch('touchEnd');
        await button('Confirm clear').waitFor();
        assert.equal(await button('Clear').isDisabled(), true, 'Clear is held during the separate review');
        assert.equal(await button('Keep it').evaluate(element => element === document.activeElement), true,
          'The safe choice receives focus first');
        await touch('touchStart', clearPoint);
        await touch('touchEnd');
        await button('Confirm clear').waitFor();
        await page.getByText('1 stroke kept', { exact: true }).waitFor();
        await button('Return to window').tap();
        await button('Clear').waitFor();
        await page.getByTestId('rain-illustrated-frame').waitFor();
        await page.getByText('1 stroke kept', { exact: true }).waitFor();

        // Some browsers omit the compatibility click after a recent drag.
        // Exercise the actual touch sequence with that click suppressed.
        await button('Clear').evaluate(element => {
          window.addEventListener('click', event => {
            if (element.contains(event.target)) event.stopImmediatePropagation();
          }, { capture: true, once: true });
        });
        await touch('touchStart', clearPoint);
        await touch('touchEnd');
        const confirm = button('Confirm clear');
        await confirm.waitFor();
        const confirmTarget = await confirm.boundingBox();
        assert.ok(confirmTarget);
        const confirmPoint = { x: confirmTarget.x + confirmTarget.width / 2, y: confirmTarget.y + confirmTarget.height / 2 };
        await touch('touchStart', confirmPoint);
        await touch('touchCancel');
        await touch('touchStart', confirmPoint);
        await touch('touchMove', { x: confirmPoint.x + 24, y: confirmPoint.y });
        await touch('touchMove', confirmPoint);
        await touch('touchEnd');
        await confirm.waitFor();
        await page.getByText('1 stroke kept', { exact: true }).waitFor();
        await button('Return to window').tap();
        await confirm.waitFor({ state: 'hidden' });
        await button('Return to window').click();
        await page.getByText('1 stroke kept', { exact: true }).waitFor();
        await button('Clear').tap();
        await confirm.tap();
        await page.getByText('Trace the mist on the glass.', { exact: true }).waitFor();
        await button('‹ Back').click();
        // The activity chooser's back returns to ordinary room interactions.
        await button('✕').click();
        await page.getByRole('heading', { name: 'Play in the room' }).waitFor({ state: 'hidden' });
        await drawer.click();
        await drawerTitle.waitFor();
        await button('Back to room').click();

        // The airplane has its own exit. A stray tap shouldn't open the drawer
        // on top of the folded paper, or leave the scene while X fetches it.
        await button("Fold paper airplane on X's desk").click();
        await button('Fold the paper').waitFor();
        assert.equal(await button('‹ Home').count(), 0, 'Paper plane should have one visible exit');
        await tapDrawerPosition();
        assert.equal(await drawerTitle.count(), 0, 'Drawer tap leaked through the airplane scene');
        await button('Fold the paper').click();
        const throwPlane = button('Throw folded airplane into room');
        await throwPlane.waitFor();
        const planeBack = button('‹ Back');
        const frame = await page.getByTestId('lifequest-room-offline-preview').boundingBox();
        const back = await planeBack.boundingBox();
        assert.ok(frame && back && back.x >= frame.x + 4 && back.y >= frame.y &&
          back.x + back.width <= frame.x + frame.width && back.height >= 44,
          'The airplane back button must fit inside the room with a 44px hit area');
        await throwPlane.tap();
        await page.getByRole('img', { name: /Paper airplane flying across X's room/ }).waitFor();
        await button('Pick up airplane from the floor').tap();
        await page.getByTestId('x-walks-to-landed-plane').waitFor();
        await tapDrawerPosition();
        assert.equal(await drawerTitle.count(), 0, 'Drawer opened while X was retrieving the plane');
        await page.getByTestId('x-carries-plane-back').waitFor();
        await button('‹ Back').click();
        await button('‹ Home').waitFor();

        await button('More room actions').click();
        await button('Play with X').click();
        await button('Watch for falling stars').click();
        await tapDrawerPosition();
        assert.equal(await drawerTitle.count(), 0, 'Drawer tap leaked through the start of stars');
        await button('Start catching').click();
        await tapDrawerPosition();
        assert.equal(await drawerTitle.count(), 0, 'Drawer tap leaked through the active stars round');
        const star = page.getByRole('button', { name: 'Catch glowing star', exact: true });
        // Timed star has a moving hit area. Tap via its currently rendered center.
        await star.waitFor();
        const token = await star.boundingBox();
        assert.ok(token, 'No tappable star in the active round');
        await page.touchscreen.tap(token.x + token.width / 2, token.y + token.height / 2);
        await page.getByText('Caught 1', { exact: true }).waitFor();
        await button('Stop round').click();
        await page.getByText('Best 1', { exact: true }).waitFor();
        await button('‹ Back').click();
        await button('✕').click();
        await page.getByRole('heading', { name: 'Play in the room' }).waitFor({ state: 'hidden' });
        await drawer.click();
        await drawerTitle.waitFor();
        console.log('PASS: ' + width + '×' + height + ' rain trace, plane flight/retrieval, and caught star stay in their scene');
        await checkLetterSaves(browser,width,height);
        await checkSharedStarBest(browser,width,height);
        await checkCurtainConsent(browser,width,height);
        await checkPaperStarJar(browser,width,height);
        await checkSharedTea(browser,width,height);
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
