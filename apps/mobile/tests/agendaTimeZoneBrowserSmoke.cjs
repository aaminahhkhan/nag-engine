const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const origin = process.env.LIFEQUEST_QA_URL || 'http://127.0.0.1:8765/';
const agenda = new URL(origin);
agenda.searchParams.set('fixture', 'agenda');

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    for (const timezoneId of ['UTC', 'Asia/Karachi', 'America/Los_Angeles']) {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
        locale: 'en-GB', timezoneId,
      });
      try {
        const page = await context.newPage();
        await page.clock.setFixedTime(new Date('2026-12-10T11:00:20Z'));
        await page.goto(agenda.href);
        assert.equal(await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone), timezoneId);
        await page.getByRole('button', { name: 'Plan the rest of today', exact: true }).tap();
        const plan = page.getByTestId('agenda-day-preview');
        await plan.getByText('NCST sample exam', { exact: true }).waitFor();
        assert.match(await plan.innerText(), /NCST sample exam\s+16:46\s*–\s*17:16/u);
        assert.equal(await plan.getByText('Tuition class and NCST sample exam', { exact: true }).count(), 1);
        assert.equal(await plan.getByText(/21:46.*22:16/).count(), 0);
        await page.goto(agenda.href);
        await page.getByRole('button', { name: 'Add task', exact: true }).tap();
        const time = page.getByRole('textbox', { name: 'Schedule time' });
        const quick = page.getByRole('button', { name: '+2 min', exact: true });
        await quick.tap();
        assert.equal(await time.inputValue(), '16:02', 'Use profile time for the real Add Task shortcut');
        await page.getByRole('textbox', { name: 'Task title' }).fill('Sample reminder');
        await page.clock.setFixedTime(new Date('2026-12-10T11:03:00Z'));
        await page.getByRole('dialog').getByRole('button', { name: 'Add task', exact: true }).tap();
        await page.getByText('That quick reminder time has passed. Choose a fresh time.', { exact: true }).waitFor();
        await time.fill('18:04');
        await page.clock.setFixedTime(new Date('2026-12-10T18:59:20Z'));
        await quick.tap();
        assert.equal(await time.inputValue(), '18:04', 'Next-day shortcuts must not overwrite a chosen time');
        await page.getByText('The shortcut would fall tomorrow in your LifeQuest time zone.', { exact: true }).waitFor();
        await page.clock.setFixedTime(new Date('2026-12-10T11:04:00Z'));
        await quick.tap();
        await page.getByRole('dialog').getByRole('button', { name: 'Add task', exact: true }).tap();
        await page.getByRole('checkbox', { name: /Sample reminder 16:06/ }).waitFor();
        console.log('PASS: ' + timezoneId + ' honours Karachi study overlap, +2-minute shortcut, expiry and midnight');
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
