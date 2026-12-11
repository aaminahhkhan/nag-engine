const assert = require('node:assert/strict');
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

(async () => {
  const browser = await chromium.launch({headless:true});
  try {
    for (const [width,height] of [[360,780],[390,844],[430,900]]) await check(browser,width,height);
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
