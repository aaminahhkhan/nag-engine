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

(async () => {
  const browser = await chromium.launch({headless:true});
  try {
    for (const [width,height] of [[360,780],[390,844],[430,900]]) {
      await check(browser,width,height);
      await checkCupboard(browser,width,height);
    }
    await checkCupboard(browser,390,844,'no-preference');
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
