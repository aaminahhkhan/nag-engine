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
(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    for (const [width, height] of [[320, 640], [390, 844]]) await checkRoom(browser, width, height);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
