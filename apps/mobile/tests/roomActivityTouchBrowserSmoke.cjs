const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const url = process.env.LIFEQUEST_QA_URL || 'http://127.0.0.1:8765/';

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
    console.log(width+' px: repeated immediate zoom drags keep one real trace even during a delayed layout');
  }finally{await page.close();}
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    await checkPlaneResize(browser, [360, 780], [430, 900]);
    await checkPlaneResize(browser, [430, 900], [360, 780]);
    for(const [width,height] of [[320,640],[390,844],[430,900]])await checkRainZoomLayout(browser,width,height);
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
        await button('Return to window').click();
        await page.getByText('1 stroke kept', { exact: true }).waitFor();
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
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
