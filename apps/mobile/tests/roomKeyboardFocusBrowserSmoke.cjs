const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function verify(browser, width, height) {
  const context = await browser.newContext({viewport:{width,height},reducedMotion:width===430?'reduce':'no-preference'});
  try {
    const page = await context.newPage();
    const button = name => page.getByRole('button', {name,exact:true});
    const focusId = id => page.waitForFunction(id => document.activeElement?.getAttribute('data-testid')===id,id);
    await page.goto(process.env.LIFEQUEST_QA_URL ?? 'http://127.0.0.1:8765/');
    await button('Cupboard ›').focus();
    await page.keyboard.press('Enter');
    await focusId('room-crossing-back');
    for(let i=0;i<36;i++){
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(()=>!!document.activeElement?.closest('[aria-hidden=true]')), false,
        'Tab must never land in a retained but hidden room layer');
    }
    await button('‹ Chair').focus();
    await page.keyboard.press('Enter');
    await focusId('room-crossing-open');

    await button('Drawer').focus();
    await page.keyboard.press('Enter');
    await focusId('room-closeup-back');
    await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Drawer');

    await button('Keepsakes').focus();
    await page.keyboard.press('Enter');
    await focusId('room-closeup-back');
    await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Keepsakes');

    const plane = button("Fold paper airplane on X's desk");
    await plane.focus();
    await page.keyboard.press('Enter');
    await button('Fold the paper').waitFor();
    const focusInPlane = () => page.evaluate(() => !!document.activeElement?.closest('[data-testid="room-plane-dialog"]'));
    assert.equal(await focusInPlane(), true, 'Opening the plane must focus its controls');
    assert.equal(await button('Drawer').count(), 0, 'Room props must be hidden from assistive tech during the plane activity');
    for (const key of ['Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab']) {
      await page.keyboard.press(key);
      assert.equal(await focusInPlane(), true, 'Keyboard focus escaped the plane activity');
    }
    await page.keyboard.press('Escape');
    await focusId('room-plane-opener');
    await page.keyboard.press('Enter');
    await button('‹ Back').click();
    await focusId('room-plane-opener');

    console.log(`PASS ${width}px: cupboard crossing restores focus, hidden stops excluded, drawer, shelf and paper airplane return focus`);
  } finally {
    await context.close();
  }
}

async function retryMissingRoomArt(browser) {
  const context = await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
  const page = await context.newPage();
  const asset = '**/*x-room-crossing-furniture*.webp';
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  const failOnce = async route => { await pending; await route.abort(); };
  try {
    await page.route(asset, failOnce);
    await page.goto(process.env.LIFEQUEST_QA_URL ?? 'http://127.0.0.1:8765/');
    const cupboard = page.getByRole('button', {name:'Cupboard ›',exact:true});
    const stage = page.getByTestId('room-crossing-stage');
    await cupboard.focus();
    await page.keyboard.press('Enter');
    await stage.waitFor({state:'attached'});
    assert.equal(await stage.evaluate(node => node.inert && getComputedStyle(node).opacity==='0'),true,
      'Partially loaded room must be invisible and excluded from keyboard focus');
    assert.equal(await page.getByTestId('room-chair-art').evaluate(node => {
      const image = node.matches('img') ? node : node.querySelector('img');
      return image?.complete && image.naturalWidth>0;
    }), true, 'Original chair art must remain painted');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(()=>!!document.activeElement?.closest('[aria-hidden=true]')),false);
    // The error should restore the original action when the user has not
    // moved focus to another visible control.
    release();
    await stage.waitFor({state:'detached'});
    await page.waitForFunction(()=>document.activeElement?.getAttribute('data-testid')==='room-crossing-open');
    await page.getByText('The other side didn’t load. Try again.', {exact:false}).waitFor();
    await page.unroute(asset, failOnce);
    await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.activeElement?.getAttribute('data-testid')==='room-crossing-back');
    await page.getByRole('button',{name:"Open X's cupboard doors",exact:true}).waitFor();
    console.log('PASS: failed cupboard art preserves chair, reports error, and retries via the restored keyboard control');
  } finally {
    release();
    await context.close();
  }
}

(async()=>{
  const browser = await chromium.launch({headless:true});
  try {
    for(const [width,height] of [[320,640],[360,780],[390,844],[430,900]]) await verify(browser,width,height);
    await retryMissingRoomArt(browser);
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
