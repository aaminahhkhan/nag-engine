const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const origin = process.env.LIFEQUEST_QA_URL || 'http://127.0.0.1:8765/';
const agenda = new URL(origin);
agenda.searchParams.set('fixture', 'agenda');

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    for (const timezoneId of ['Asia/Karachi', 'UTC', 'America/Los_Angeles']) {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
        locale: 'en-GB', timezoneId,
      });
      try {
        const page = await context.newPage();
        await page.goto(agenda.href);
        assert.equal(await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone), timezoneId);
        await page.getByRole('button', { name: 'Plan the rest of today', exact: true }).tap();
        const plan = page.getByTestId('agenda-day-preview');
        await plan.getByText('NCST sample exam', { exact: true }).waitFor();
        assert.match(await plan.innerText(), /NCST sample exam\s+16:46\s*–\s*17:16/u);
        assert.equal(await plan.getByText('Tuition class and NCST sample exam', { exact: true }).count(), 1);
        assert.equal(await plan.getByText(/21:46.*22:16/).count(), 0);
        console.log('PASS: ' + timezoneId + ' browser honours Karachi study times and overlap');
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
