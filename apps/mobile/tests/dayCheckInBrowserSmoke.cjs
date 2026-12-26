const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function checkDayCheckIn(browser,width,height) {
  const context = await browser.newContext({ viewport:{width,height}, deviceScaleFactor:1,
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
    const composer=page.getByRole('textbox',{name:'Message X'});
    async function send(text){
      await composer.fill(text);
      await composer.press('Enter');
      // Rapid consecutive keyboard submissions must retain focus. React Native
      // Web otherwise schedules an asynchronous blur of the previous submit.
      assert.equal(await composer.evaluate(node=>document.activeElement===node),true,'Composer keeps focus after Enter');
    }
    await send('25');
    await page.getByText('Which minutes are for travel, rest, or free time after rest? I’m keeping your estimates until you tell me.',{exact:true}).waitFor();
    assert.equal(await page.getByRole('textbox',{name:'Travel minutes'}).inputValue(),'');
    await send('25 minutes to get home, then I need half an hour to rest');
    await page.getByText('Got it. I still need free time after rest.',{exact:true}).waitFor();
    assert.equal(await page.getByRole('textbox',{name:'Travel minutes'}).inputValue(),'25');
    assert.equal(await page.getByRole('textbox',{name:'Rest minutes'}).inputValue(),'30');
    await send('60 minutes free after rest');
    await page.getByText('Got it. Check the estimates below, then ask me to see what fits.',{exact:true}).waitFor();
    assert.equal(await page.getByRole('textbox',{name:'Free minutes after rest'}).inputValue(),'60');
    await send('see what fits');
    await page.getByText(/Estimated home at 16:25.*“Sample exam prep” conflicts.*won’t move it or add another task/).waitFor();

    await leave();
    await send('just rest');
    await page.getByText('Take the time to rest. Nothing moved and no reminder was added.',{exact:true}).waitFor();
    await page.getByRole('heading',{name:'Leaving check-in'}).waitFor({state:'hidden'});
    assert.deepEqual(errors,[]);
    assert.deepEqual(external,[]);
    console.log('PASS '+width+'x'+height+': typed check-in follow-up, travel/rest, cutoff before study, overlap, Just rest; no page errors or external requests');
  } catch(error) {
    console.error("Day check-in failure at "+width+"px:",await page.locator("body").innerText().catch(()=>"unavailable"));
    throw error;
  } finally {
    await context.close();
  }
}

(async () => {
  const executablePath = process.env.LIFEQUEST_QA_CHROMIUM;
  const browser = await chromium.launch({headless:true,...(executablePath && {executablePath})});
  try { for(const [w,h] of [[320,700],[390,844],[430,932]]) await checkDayCheckIn(browser,w,h); }
  finally { await browser.close(); }
})().catch(error => { console.error(error);process.exitCode=1; });
