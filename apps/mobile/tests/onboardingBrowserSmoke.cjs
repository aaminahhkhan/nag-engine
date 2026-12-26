const assert = require('node:assert/strict');
const fs=require('node:fs');
const { chromium } = require('playwright');

async function firstRun(browser, width, height, prayers) {
  const context = await browser.newContext({viewport:{width,height}, isMobile:true, hasTouch:true,reducedMotion:width===430?'reduce':'no-preference'});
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
    const guide=page.getByTestId('onboarding-x-guide');await guide.waitFor();await page.getByTestId('onboarding-x-portrait').waitFor();
    assert.equal(await guide.getByRole('progressbar',{name:'Setup progress'}).getAttribute('aria-valuenow'),'1');
    const paint=loc=>loc.evaluate(el=>({bg:getComputedStyle(el).backgroundColor,fg:getComputedStyle(el.querySelector('div')||el).color}));
    const contrast=({bg,fg})=>{const lum=c=>c.match(/\d+/g).slice(0,3).map(n=>{const v=+n/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);const a=lum(bg),b=lum(fg);return(Math.max(a,b)+.05)/(Math.min(a,b)+.05);};
    assert.equal((await paint(guide)).bg,'rgb(220, 238, 230)');
    const name = page.getByRole('textbox',{name:'What X should call you'});
    assert.equal(await name.inputValue(),'Sample player');
    await name.fill('  River  ');
    const next = page.getByRole('button',{name:'Next',exact:true});
    await next.click();
    const unset=page.getByRole('radio',{name:'Prefer not to say'});await unset.waitFor();assert.equal(await unset.getAttribute('aria-checked'),'true');assert.match(await unset.textContent(),/✓/);assert.equal((await paint(unset)).bg,'rgb(224, 234, 241)');assert(contrast(await paint(unset))>=4.5);assert.equal(await guide.getByRole('progressbar',{name:'Setup progress'}).getAttribute('aria-valuenow'),'2');
    await page.getByRole('button',{name:'Back',exact:true}).click();
    assert.equal(await name.inputValue(),'  River  ');
    await next.click();
    await next.click();
    assert.ok(await next.isDisabled(), 'Should require an explicit prayer choice, even with an existing name');
    const yes=page.getByRole('radio',{name:/Track daily prayers/}),no=page.getByRole('radio',{name:/Tasks only for now/});
    assert.equal(await yes.getAttribute('aria-checked'),'false');assert.equal(await no.getAttribute('aria-checked'),'false');assert.equal((await paint(yes)).bg,(await paint(no)).bg);assert.equal((await paint(next)).bg,'rgb(233, 225, 239)');assert(contrast(await paint(next))>=4.5);
    const choice=prayers?yes:no;await choice.click();assert.equal(await choice.getAttribute('aria-checked'),'true');assert.match(await choice.textContent(),/✓/);assert.equal((await paint(choice)).bg,prayers?'rgb(248, 231, 193)':'rgb(224, 234, 241)');assert(contrast(await paint(choice))>=4.5);assert.equal((await paint(next)).bg,'rgb(129, 63, 72)');
    if(process.env.LIFEQUEST_QA_SHOTS){fs.mkdirSync(process.env.LIFEQUEST_QA_SHOTS,{recursive:true});await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+`/setup-choice-${width}.png`});}
    await next.click();
    await page.getByRole('heading',{name:'Make the day yours.'}).waitFor();
    await page.reload();
    await page.getByRole('heading',{name:'Make the day yours.'}).waitFor();
    const tz=page.getByRole('textbox',{name:'LifeQuest time zone'});
    await tz.fill('Not/A_Zone');
    const start=page.getByRole('button',{name:'Start',exact:true});
    await start.click();
    await page.getByRole('alert').filter({hasText:'Enter a valid time zone'}).waitFor();
    await tz.fill('Asia/Karachi');
    const quietToggle=page.getByRole('button',{name:'Quiet hours (optional)',exact:true});
    assert.equal(await quietToggle.getAttribute('aria-expanded'),'false');
    assert.equal(await page.getByRole('textbox',{name:'Setup quiet hours start'}).count(),0);
    await quietToggle.click();
    const quietStart=page.getByRole('textbox',{name:'Setup quiet hours start'});
    const quietEnd=page.getByRole('textbox',{name:'Setup quiet hours end'});
    await quietStart.fill('22:00');await start.click();
    await page.getByRole('alert').filter({hasText:'Set both quiet-hours'}).waitFor();
    await quietEnd.fill('22:00');await start.click();
    await page.getByRole('alert').filter({hasText:'Quiet hours need different start and end times'}).waitFor();
    await page.getByTestId('setup-quiet-hours-summary').getByText('No quiet time · identical clocks').waitFor();
    await quietEnd.fill('07:00');
    await page.getByTestId('setup-quiet-hours-summary').getByText('9h quiet time · overnight',{exact:true}).waitFor();
    await quietToggle.click();assert.equal(await quietStart.count(),0);await quietToggle.click();assert.equal(await quietStart.inputValue(),'22:00');assert.equal(await quietEnd.inputValue(),'07:00');
    assert.equal(await page.getByRole('radio',{name:'Keep reminders off'}).getAttribute('aria-checked'),'true');
    if(prayers)await page.getByRole('radio',{name:'Enable X reminders'}).click();
    await quietEnd.scrollIntoViewIfNeeded();const startBounds=await quietStart.boundingBox(),endBounds=await quietEnd.boundingBox();
    assert(startBounds&&endBounds&&startBounds.x>=0&&endBounds.x+endBounds.width<=width&&endBounds.width>=72,'Both quiet-hour controls fit inside the phone');
    const footer=page.getByTestId('onboarding-actions');await footer.waitFor();const primary=await start.boundingBox();assert(primary&&primary.height>=44&&primary.y>=0&&primary.y+primary.height<=height,'Start remains fixed and touchable while optional details scroll');
    const shots=process.env.LIFEQUEST_QA_SHOTS;if(shots){fs.mkdirSync(shots,{recursive:true});await page.screenshot({path:shots+'/onboarding-'+width+'.png'});}
    await start.evaluate(el => {el.click(); el.click();});
    await page.getByRole('alert').filter({hasText:'Offline test: save failed once.'}).waitFor();
    assert.equal(await start.isEnabled(),true);
    await start.click();
    await page.getByText(`Setup complete for River · unset · ${prayers ? 'prayers on' : 'tasks only'} · Asia/Karachi · ${prayers ? 'reminders on' : 'reminders off'} · attempts 2`,{exact:true}).waitFor();
    await start.waitFor({state:'hidden'});
    assert.deepEqual(errors,[]);
    assert.deepEqual(external,[]);
    console.log(`PASS ${width}×${height}: resumable steps, time zone, quiet hours, explicit reminders, failed save recovery and duplicate-tap guard`);
  } finally {
    await context.close();
  }
}

(async () => {
  const executablePath = process.env.LIFEQUEST_QA_CHROMIUM;
  const browser = await chromium.launch({headless:true,...(executablePath && {executablePath})});
  try {
    await firstRun(browser,320,700,false);
    await firstRun(browser,360,780,false);
    await firstRun(browser,390,844,true);
    await firstRun(browser,430,932,true);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode=1; });
