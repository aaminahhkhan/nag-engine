const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function checkDayCheckIn(browser) {
  const context = await browser.newContext({ viewport:{width:390,height:844}, deviceScaleFactor:1,
    isMobile:true, hasTouch:true, locale:'en-GB', timezoneId:'Asia/Karachi' });
  const page = await context.newPage();
  const errors = [], external = [];
  page.on('pageerror', error => errors.push(error.message));
  const url = new URL(process.env.LIFEQUEST_QA_URL || 'http://127.0.0.1:8765/');
  url.searchParams.set('fixture','day-check-in');
  await page.route('**/*', route => {
    const request = new URL(route.request().url());
    if (request.origin === url.origin) return route.continue();
    external.push(request.origin);
    return route.abort();
  });
  try {
    await page.clock.setFixedTime(new Date('2026-12-10T11:00:00Z'));
    await page.goto(url.href);
    async function leave() {
      await page.getByRole('textbox',{name:'Message X'}).fill('I’m leaving uni right now');
      await page.getByRole('button',{name:'Send message'}).click();
      await page.getByRole('heading',{name:'Leaving check-in'}).waitFor();
    }
    async function estimates(travel,rest,window) {
      await page.getByRole('textbox',{name:'Travel minutes'}).fill(travel);
      await page.getByRole('textbox',{name:'Rest minutes'}).fill(rest);
      await page.getByRole('textbox',{name:'Free minutes after rest'}).fill(window);
      await page.getByRole('button',{name:'See what fits'}).click();
    }
    await leave();
    await estimates('15','5','60');
    await page.getByText(/Estimated home at 16:15.*16:20 to 16:45 is open before “Sample exam prep”.*“Outline a practice test” fits/).waitFor();

    await leave();
    await estimates('25','30','60');
    await page.getByText(/Estimated home at 16:25.*“Sample exam prep” conflicts.*won’t move it or add another task/).waitFor();

    await leave();
    await page.getByRole('button',{name:'Just rest'}).click();
    await page.getByText('Take the time to rest. Nothing moved and no reminder was added.',{exact:true}).waitFor();
    await page.getByRole('heading',{name:'Leaving check-in'}).waitFor({state:'hidden'});
    assert.deepEqual(errors,[]);
    assert.deepEqual(external,[]);
    console.log('PASS 390×844: typed leaving intent, travel/rest, cutoff before study, overlap, Just rest; no page errors or external requests');
  } finally {
    await context.close();
  }
}

(async () => {
  const executablePath = process.env.LIFEQUEST_QA_CHROMIUM;
  const browser = await chromium.launch({headless:true,...(executablePath && {executablePath})});
  try { await checkDayCheckIn(browser); }
  finally { await browser.close(); }
})().catch(error => { console.error(error);process.exitCode=1; });
