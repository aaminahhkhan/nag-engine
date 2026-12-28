const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const url = process.env.LIFEQUEST_QA_URL || 'http://127.0.0.1:8765/';
const named = (page, name) => page.getByRole('button', { name, exact: true });
const overlap = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width &&
  a.y < b.y + b.height && b.y < a.y + a.height;

async function checkRoom(browser, width, height) {
  const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const choose = name => named(page, name);
  const ownerAtCenter = async button => button.evaluate(element => {
    const rect = element.getBoundingClientRect();
    return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
      ?.closest('[role="button"]')?.getAttribute('aria-label');
  });
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  try {
    await page.route('**/*x-room-crossing-furniture*.webp', async route => {
      await pending;
      await route.continue().catch(() => {});
    });
    await page.goto(url);
    const book = 'Read book';
    const paper = "Fold paper airplane on X's desk";
    const shelf = 'Keepsakes';
    const jar = 'Paper star jar on the shelf';
    await choose(book).waitFor();
    await choose(jar).waitFor();
    for (const name of [book, paper, shelf, jar]) {
      assert.equal(await ownerAtCenter(choose(name)), name, width + ' center taps must address the visible object');
      const bounds = await choose(name).boundingBox();
      assert(bounds.width >= 44 && bounds.height >= 44, name + ' must have a comfortable touch target');
    }
    for (const [a, b] of [[book, paper], [shelf, jar]]) {
      assert(!overlap(await choose(a).boundingBox(), await choose(b).boundingBox()), width + ' ' + a + ' and ' + b + ' overlap');
    }
    const jarArt = page.getByTestId('room-jar-art');
    const relativeJar = () => jarArt.evaluate(node => {
      const {x,y,width,height}=node.getBoundingClientRect();
      const parent=node.offsetParent.getBoundingClientRect();
      return [(x-parent.x)/parent.width,(y-parent.y)/parent.height,width/parent.width,height/parent.height];
    });
    const originalJar = await relativeJar();
    const art = await jarArt.boundingBox();
    assert(art);
    await page.touchscreen.tap(art.x+art.width/2,art.y+art.height/2);
    const shelfDialog=page.getByRole('dialog',{name:'Keepsake shelf',exact:true});
    await shelfDialog.waitFor();
    await shelfDialog.getByRole('button',{name:'Back to room',exact:true}).tap();
    await choose(jar).focus();
    await page.keyboard.press('Enter');
    await shelfDialog.waitFor();
    assert.equal(await jarArt.count(),1,'The close-up shows one physical jar');
    const closeJar=await relativeJar();
    const expectedJar=originalJar.map((value,index)=>value*2.6+([-1.528,-.35,0,0][index]));
    for(const [index,value] of closeJar.entries()){
      assert(Math.abs(value-expectedJar[index])<.005,'Jar geometry must be projected from the original shelf anchor');
    }
    await page.keyboard.press('Escape');
    await shelfDialog.waitFor({state:'hidden'});
    assert(await choose(jar).evaluate(node=>node===document.activeElement),'The jar that opened the close-up regains focus');
    await choose(shelf).tap();
    await shelfDialog.waitFor();
    await shelfDialog.getByRole('button',{name:'Back to room',exact:true}).tap();
    assert(await choose(shelf).evaluate(node=>node===document.activeElement),'The general shelf still regains its own focus');

    await choose('More room actions').tap();
    const hint = choose('Show labels');
    const box = await hint.boundingBox();
    assert(box.x >= 0 && box.x + box.width <= width, 'Show labels should not need horizontal scrolling');
    await hint.tap();
    assert(!overlap(await page.getByText('Read book', { exact: true }).boundingBox(),
      await page.getByText('Fold paper', { exact: true }).boundingBox()), 'book and paper labels should not overlap');
    await choose('Hide room actions').tap();

    await choose('Cupboard ›').tap();
    const stage = page.getByTestId('room-crossing-stage');
    await stage.waitFor({ state: 'attached' });
    assert.equal(await stage.evaluate(node => getComputedStyle(node).opacity), '0', 'Do not reveal partially loaded art');
    const retained = page.getByTestId('room-chair-art');
    assert(await retained.evaluate(el => {
      const image = el.matches('img') ? el : el.querySelector('img');
      return image?.complete && image.naturalWidth > 0 && el.getBoundingClientRect().width > 200;
    }), 'Keep the previous room painted until the mask and sprites are ready');
    release();
    await page.waitForFunction(() => {
      const stage = document.querySelector('[data-testid="room-crossing-stage"]');
      return stage && getComputedStyle(stage).opacity === '1';
    });
    const world = page.getByTestId('room-crossing-world');
    for (const prop of ['room-loose-desk-paper', 'room-jar-art', 'room-side-table-kettle-art']) {
      assert.equal(await world.getByTestId(prop).count(), 1, prop + ' must travel with furniture');
    }
    await choose("Open X's cupboard doors").waitFor();
    await choose('‹ Chair').tap();
    await choose(paper).waitFor();
    assert.equal(await page.getByTestId('room-crossing-stage').count(), 0, 'Return fully to the original room');
    console.log(width + ' px: painted handoff, prop continuity, distinct taps, visible labels and return passed');
  } finally {
    release();
    await context.close();
  }
}
// Resizing while the camera is moving (for example when rotating a
// phone) must reproject the current frame, not replay the crossing.
async function checkResize(browser) {
  const context = await browser.newContext({
    viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true,
    reducedMotion: 'no-preference',
  });
  const page = await context.newPage();
  const frame = () => {
    const world = document.querySelector('[data-testid="room-crossing-world"]');
    if (!world) return null;
    const stage = world.parentElement.getBoundingClientRect();
    return { width: stage.width, pan: (stage.left - world.getBoundingClientRect().left) / stage.width };
  };
  const afterLayout = async () => {
    // Let React Native Web deliver its measured layout and update the
    // interpolated transforms before comparing normalized world positions.
    await page.evaluate(() => new Promise(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))));
    return page.evaluate(frame);
  };
  try {
    await page.goto(url);
    await named(page, 'Cupboard ›').tap();
    await page.waitForFunction('(' + frame + ')()?.pan > 0.29');
    const departure = await page.evaluate(frame);
    await page.setViewportSize({ width: 430, height: 900 });
    await page.waitForFunction('(' + frame + ')()?.width > ' + (departure.width + 12));
    const outbound = await afterLayout();
    assert(outbound.pan >= departure.pan - 0.035, 'resize must not rewind the outbound walk');

    const chair = named(page, '‹ Chair');
    await chair.tap();
    await page.waitForFunction('(' + frame + ')()?.pan < 0.6');
    const returning = await page.evaluate(frame);
    await page.setViewportSize({ width: 360, height: 780 });
    await page.waitForFunction('(' + frame + ')()?.width < ' + (returning.width - 12));
    const inbound = await afterLayout();
    assert(inbound.pan <= returning.pan + 0.035, 'resize must not rewind the return walk');
    await named(page, 'Cupboard ›').waitFor({ state: 'visible' });
    assert.equal(await page.getByTestId('room-crossing-stage').count(), 0);
    console.log('Room crossing stays continuous through viewport changes in both directions');
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    await checkResize(browser);
    for (const [width, height] of [[320, 640], [390, 844], [430, 900]]) await checkRoom(browser, width, height);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
