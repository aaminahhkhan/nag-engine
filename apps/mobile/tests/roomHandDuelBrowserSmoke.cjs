const assert = require('node:assert/strict');
const { mkdirSync } = require('node:fs');
const { chromium } = require('playwright');
const url = process.env.LIFEQUEST_QA_URL || 'http://127.0.0.1:8765/';

(async () => {
  mkdirSync('/tmp/lifequest-room-shots', { recursive: true });
  const browser = await chromium.launch();
  try {
    for (const [width, height] of [[360, 780], [390, 844], [430, 900]]) {
      const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true, reducedMotion: 'no-preference' });
      page.setDefaultTimeout(8000);
      try {
        const button = name => page.getByRole('button', { name, exact: true });
        const next = button('Play another round');
        const rock = button('Choose rock');
        const xHand = page.getByTestId('x-duel-hand');
        const score = async () => (await page.getByText(/You \d+ · X \d+ · Draws \d+/).innerText())
          .match(/\d+/g).reduce((total, entry) => total + Number(entry), 0);
        const start = async () => {
          await button('Challenge X by his chair').tap();
          await rock.tap();
          await xHand.waitFor();
        };
        await page.goto(url);
        await button('More room actions').tap();
        await button('Play with X').tap();
        await start();
        // Test both an ordinary visibility change and a hide/show pair batched
        // into one React render.
        await page.evaluate(() => {
          const setVisibility = state => {
            Object.defineProperty(document, 'visibilityState', { configurable: true, value: state });
            document.dispatchEvent(new Event('visibilitychange'));
          };
          setVisibility('hidden');
          setVisibility('visible');
        });
        await page.waitForTimeout(850);
        assert.equal(await score(), 0, 'Leaving mid-countdown must not record a round');
        assert.equal(await xHand.count(), 0, 'A cancelled round must clear the gesture');
        assert.equal(await next.count(), 0, 'A cancelled round must not reveal a result');

        await rock.tap();
        await next.waitFor();
        await page.getByTestId('x-chair').getByTestId('x-duel-hand').waitFor();
        assert.equal(await xHand.count(), 1);
        assert.equal(await score(), 1);
        await page.screenshot({ path: '/tmp/lifequest-room-shots/duel-' + width + '.png' });
        await next.tap();
        await button('Choose paper').tap();
        await button('‹ Back to room objects').tap();
        await start();
        await next.waitFor();
        assert.equal(await score(), 2, 'Back cancels only the unfinished round');
        console.log(width + ' px: interruption leaves score unchanged; two deliberate rounds score once each');
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
