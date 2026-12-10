const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function firstRun(browser, width, height, prayers) {
  const context = await browser.newContext({viewport:{width,height}, isMobile:true, hasTouch:true});
  const page = await context.newPage();
  const url = new URL(process.env.LIFEQUEST_QA_URL || 'http://127.0.0.1:8765/');
  url.searchParams.set('fixture','onboarding');
  const errors = [], external = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    if (new URL(route.request().url()).origin === url.origin) return route.continue();
    external.push(route.request().url());
    return route.abort();
  });
  try {
    await page.goto(url.href);
    const name = page.getByRole('textbox',{name:'What X should call you'});
    assert.equal(await name.inputValue(),'Sample player');
    await name.fill('  River  ');
    const next = page.getByRole('button',{name:'Next',exact:true});
    await next.click();
    await page.getByRole('radio',{name:'Prefer not to say'}).waitFor();
    await page.getByRole('button',{name:'Back',exact:true}).click();
    assert.equal(await name.inputValue(),'  River  ');
    await next.click();
    await next.click();
    const start = page.getByRole('button',{name:'Start',exact:true});
    await start.waitFor();
    assert.ok(await start.isDisabled(), 'Should require an explicit choice, even with an existing name');
    await page.getByRole('radio',{name:prayers ? /Track daily prayers/ : /Tasks only for now/}).click();
    await start.evaluate(el => {el.click(); el.click();});
    await page.getByRole('alert').filter({hasText:'Offline test: save failed once.'}).waitFor();
    assert.equal(await start.isEnabled(),true);
    await start.click();
    await page.getByText(`Setup complete for River · unset · ${prayers ? 'prayers on' : 'tasks only'} · attempts 2`,{exact:true}).waitFor();
    await start.waitFor({state:'hidden'});
    assert.deepEqual(errors,[]);
    assert.deepEqual(external,[]);
    console.log(`PASS ${width}×${height}: prefilled name, optional gender, explicit prayer choice, failed save recovery and duplicate-tap guard`);
  } finally {
    await context.close();
  }
}

(async () => {
  const executablePath = process.env.LIFEQUEST_QA_CHROMIUM;
  const browser = await chromium.launch({headless:true,...(executablePath && {executablePath})});
  try {
    await firstRun(browser,360,780,false);
    await firstRun(browser,390,844,true);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode=1; });
