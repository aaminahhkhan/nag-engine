const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');

const url = process.env.LIFEQUEST_QA_URL || 'http://127.0.0.1:8765/';
const output = process.env.LIFEQUEST_QA_SHOTS || '/tmp/lifequest-room-shots';
const sizes = [[320,640],[360,780],[390,844],[430,900]];
const address = fixture => {
  const u = new URL(url);
  u.searchParams.set('fixture', fixture);
  return u.href;
};

async function check(browser,width,height) {
  const context = await browser.newContext({viewport:{width,height},deviceScaleFactor:1,isMobile:true,
    hasTouch:true,locale:'en-GB',timezoneId:'Asia/Karachi'});
  const page = await context.newPage();
  const errors=[];
  page.on('pageerror', error=>errors.push(error.message));
  const prefix=width+'x'+height;
  const shot=key=>page.screenshot({path:path.join(output,prefix+'-agenda-design-'+key+'.png')});
  const control=(name,exact=true)=>page.getByRole('button',{name,exact});
  try {
    await page.goto(address('agenda'));
    await page.getByRole('heading',{name:'Agenda',exact:true}).waitFor();
    assert.equal(await page.getByTestId('agenda-blue-hour-review').count(),0,'normal fixture has no experimental appearance');
    await shot('before');
    await page.goto(address('agenda-ui-review'));
    const review = page.getByTestId('agenda-blue-hour-review');
    await review.waitFor();
    const tab=name=>page.getByRole('tab',{name,exact:true});
    await tab('Today').waitFor();
    assert.equal(await tab('Today').getAttribute('aria-selected'),'true');
    assert.equal(await page.getByRole('heading',{name:'Study sessions'}).count(),0);
    assert.equal(await page.getByText('Review tomorrow’s lesson',{exact:true}).count(),0);
    const add = control('Add task');
    const dock=await add.boundingBox();
    assert(dock && dock.height>=44 && dock.y+dock.height<=height,prefix+' Add task must fit above viewport bottom');
    assert.equal(await review.evaluate(node=>node.scrollWidth>node.clientWidth),false,'review must not overflow horizontally');
    await shot('overview');

    const task = page.getByRole('checkbox',{name:/Draft the Grade 10 test/});
    await task.tap();
    assert.equal(await task.getAttribute('aria-checked'),'true');
    await page.getByText('1 of 5 done',{exact:true}).waitFor();
    assert.deepEqual(await add.boundingBox(),dock,'sticky Add task button does not move while the list scrolls');
    await shot('task-done');
    await task.tap();
    assert.equal(await task.getAttribute('aria-checked'),'false');
    await control('Plan or rest').tap();
    await control('Rest').tap();
    const restReply=page.getByText('Take a break. Your tasks will still be here.',{exact:true});
    await restReply.waitFor();
    const replyBox=await restReply.boundingBox();
    assert(replyBox && replyBox.y>=0 && replyBox.y+replyBox.height<dock.y,
      prefix+' rest confirmation must be readable immediately without scrolling under the dock');
    await control('Clear suggestion').tap();
    await control('Plan the rest of today').tap();
    const plan=page.getByTestId('agenda-day-preview');
    await plan.getByText(/Tuition class and School call/).waitFor();
    await plan.getByText(/16:05.*16:25.*Suggestion/).waitFor();
    assert(await plan.getByText(/Already scheduled/).count()>0);
    await control('Keep the next 25 min free').tap();
    await plan.getByText(/First 25 min/).waitFor();
    await plan.getByText(/16:25.*16:45.*Suggestion/).waitFor();
    await plan.getByText('Rest of today',{exact:true}).scrollIntoViewIfNeeded();
    await shot('protected-time');
    const save=control('Review time for Draft the Grade 10 test');
    await save.tap();
    await control('Cancel review').tap();
    assert(!/16:25/.test(await task.innerText()),'cancel must leave the task unchanged');
    await save.tap();
    await control('Save suggested time').tap();
    await task.getByText('16:25',{exact:true}).waitFor();
    await page.getByRole('checkbox',{name:/Tuition class 16:45/}).waitFor();
    await control('Hide day preview').tap();

    await add.tap();
    await page.getByRole('textbox',{name:'Task title'}).fill('Read two pages');
    const addDialog=page.getByRole('dialog');
    const submit=addDialog.getByRole('button',{name:'Add task',exact:true});
    if(await submit.count()) await submit.tap();
    else await page.getByText('Add task',{exact:true}).last().tap();
    await page.getByRole('checkbox',{name:/Read two pages/}).waitFor();
    await add.tap();
    await addDialog.getByRole('button',{name:'Meal or hydration templates',exact:true}).tap();
    await addDialog.getByRole('button',{name:'Meal window',exact:true}).tap();
    assert.equal(await addDialog.getByRole('textbox',{name:'Task title'}).inputValue(),'Meal break');
    assert.equal(await addDialog.getByRole('radio',{name:'Routine',exact:true}).getAttribute('aria-checked'),'true');
    await addDialog.getByRole('textbox',{name:'Schedule time'}).fill('24:00');
    await submit.tap();
    await addDialog.getByText(/Enter a valid time/).waitFor();
    await addDialog.getByRole('textbox',{name:'Schedule time'}).fill('18:00');
    await submit.tap();
    await addDialog.getByText(/Enter the length of your break/).waitFor();
    await addDialog.getByRole('textbox',{name:'Break length in minutes'}).fill('25');
    await submit.tap();
    const meal=review.getByRole('checkbox',{name:/Meal break/});
    await meal.getByText('18:00',{exact:true}).waitFor();
    await meal.getByText('25 min',{exact:true}).waitFor();

    await add.tap();
    await addDialog.getByRole('button',{name:'Meal or hydration templates',exact:true}).tap();
    await addDialog.getByRole('button',{name:'Hydration reminder',exact:true}).tap();
    assert.equal(await addDialog.getByRole('textbox',{name:'Task title'}).inputValue(),'Drink water');
    assert.equal(await addDialog.getByRole('textbox',{name:'Break length in minutes'}).inputValue(),'1');
    await addDialog.getByRole('textbox',{name:'Schedule time'}).fill('17:25');
    await shot('hydration-template');
    await submit.tap();
    const water=review.getByRole('checkbox',{name:/Drink water/});
    await water.getByText('17:25',{exact:true}).waitFor();
    await water.getByText('1 min',{exact:true}).waitFor();
    await control('Plan the rest of today').tap();
    const mealRow=plan.getByText('Meal break',{exact:true}).locator('..');
    await mealRow.getByText(/18:00.*18:25.*Already scheduled/).waitFor();
    await control('Hide day preview').tap();

    await tab('Coming up').tap();
    await page.getByText('Review tomorrow’s lesson',{exact:true}).waitFor();
    assert.equal(await page.getByRole('checkbox',{name:/Read two pages/}).count(),0);
    await shot('coming-up');
    await tab('Study').tap();
    await page.getByRole('heading',{name:'Study sessions'}).waitFor();
    await shot('study');
    await control('Open project cards').tap();
    await page.getByText('NCST sample exam',{exact:true}).waitFor();
    await control('Open Agenda').tap();
    await page.getByRole('checkbox',{name:/Read two pages/}).waitFor();
    assert.deepEqual(errors,[]);
    console.log(prefix+' Blue Hour Agenda: fixture isolation, narrow dock, completion/undo, rest, review/save, meal window, hydration template and cards round trip passed');
  } finally { await context.close(); }
}
(async()=>{
  fs.mkdirSync(output,{recursive:true});
  const browser=await chromium.launch({headless:true,channel:process.env.LIFEQUEST_QA_BROWSER_CHANNEL || undefined});
  try {for(const [w,h] of sizes) await check(browser,w,h);}
  finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
