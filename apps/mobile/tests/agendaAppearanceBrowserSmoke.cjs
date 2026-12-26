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
    await control('Add task').tap();
    const fixtureEditor=page.getByRole('dialog');
    await fixtureEditor.getByRole('textbox',{name:'Task title'}).fill('Sample task');
    await fixtureEditor.getByRole('button',{name:'Add task',exact:true}).tap();
    await control('Edit Sample task').tap();
    await fixtureEditor.getByRole('textbox',{name:'Task title'}).fill('Edited sample task');
    await fixtureEditor.getByRole('button',{name:'Save changes',exact:true}).tap();
    await page.getByRole('checkbox',{name:/Edited sample task/}).waitFor();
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
    const first = await task.boundingBox();
    assert(first && first.y>=0 && first.y+first.height<dock.y,'first task stays above the dock');
    assert.match(await page.getByTestId('agenda-next-commitment').innerText(),/Next scheduled · .*Tuition class/);
    const actions = control('Actions for Draft the Grade 10 test');
    assert.equal(await control('Edit Draft the Grade 10 test').count(),0);
    await actions.tap();
    await control('Edit Draft the Grade 10 test').waitFor();
    await control('Move Draft the Grade 10 test').waitFor();
    await control('Delete Draft the Grade 10 test').waitFor();
    await actions.tap();
    assert.equal(await control('Delete Draft the Grade 10 test').count(),0);
    await task.tap();
    assert.equal(await task.getAttribute('aria-checked'),'true');
    await page.getByText('1 of 5 done',{exact:true}).waitFor();
    assert.deepEqual(await add.boundingBox(),dock,'sticky Add task button does not move while the list scrolls');
    await shot('task-done');
    await task.tap();
    assert.equal(await task.getAttribute('aria-checked'),'false');
    await control('Plan or rest').tap();
    assert.equal(await task.count(),0,'planning does not push tasks down the page');
    await control('Suggest work for 15 minutes').tap();
    await control('Try a longer window').waitFor();
    await control('Keep this time free').tap();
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
    await save.focus();
    await page.keyboard.press('Enter');
    const dialog=page.getByRole('dialog',{name:'Review suggested time'});
    const cancel=dialog.getByRole('button',{name:'Cancel review'});
    const confirm=dialog.getByRole('button',{name:'Save suggested time'});
    await dialog.waitFor();
    await page.waitForFunction(()=>document.activeElement?.textContent==='Cancel review');
    await page.keyboard.press('Shift+Tab');
    await page.waitForFunction(()=>document.activeElement?.textContent==='Save suggested time');
    await page.keyboard.press('Tab');
    await page.waitForFunction(()=>document.activeElement?.textContent==='Cancel review');
    const buttonColor=locator=>locator.evaluate(el=>getComputedStyle(el).backgroundColor);
    assert.notEqual(await buttonColor(confirm),await buttonColor(cancel),'Save is the primary action');
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Review time for Draft the Grade 10 test');
    await control('Back to tasks').tap();
    assert(!/16:25/.test(await task.innerText()),'Escape must leave the task unchanged');
    await control('Plan or rest').tap();
    await control('Plan the rest of today').tap();
    await control('Keep the next 25 min free').tap();
    await save.tap();
    await confirm.tap();
    await task.getByText('16:25',{exact:true}).waitFor();
    await page.getByRole('checkbox',{name:/Tuition class 16:45/}).waitFor();
    await page.getByText('Scheduled for 16:25 today.',{exact:true}).waitFor();
    await page.waitForFunction(()=>document.activeElement?.getAttribute('data-testid')==='agenda-planner-toggle');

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
    await control('Plan or rest').tap();
    await control('Plan the rest of today').tap();
    const mealRow=plan.getByText('Meal break',{exact:true}).locator('..');
    await mealRow.getByText(/18:00.*18:25.*Already scheduled/).waitFor();
    await control('Back to tasks').tap();

    await tab('Coming up').tap();
    await page.getByText('Review tomorrow’s lesson',{exact:true}).waitFor();
    assert.equal(await page.getByRole('checkbox',{name:/Read two pages/}).count(),0);
    await shot('coming-up');
    await tab('Timeline').tap();
    const timeline=page.getByTestId('agenda-timeline');
    await timeline.getByText('Drink water',{exact:true}).waitFor();
    await timeline.getByText('Arrays',{exact:true}).waitFor();
    await timeline.getByText('Review tomorrow’s lesson',{exact:true}).waitFor();
    const timelineLabels=await timeline.getByRole('button').allTextContents();
    assert(timelineLabels.findIndex(label=>label.includes('Arrays')) < timelineLabels.findIndex(label=>label.includes('Drink water')),
      'Timed study and tasks appear in chronological order');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await shot('timeline-overview');
    // These are the same canonical controls as Today and Study, not a
    // separate timeline checklist. Future tasks must never be marked here.
    assert.equal(await timeline.getByRole('checkbox',{name:'Complete task: Review tomorrow’s lesson',exact:true}).count(),0);
    await timeline.getByRole('checkbox',{name:'Complete task: Tuition class',exact:true}).tap();
    await timeline.getByRole('checkbox',{name:'Undo task: Tuition class',exact:true}).waitFor();
    await tab('Today').tap();
    assert.equal(await page.getByRole('checkbox',{name:/Tuition class/}).getAttribute('aria-checked'),'true');
    await tab('Timeline').tap();
    await timeline.getByRole('checkbox',{name:'Undo task: Tuition class',exact:true}).tap();
    await timeline.getByRole('checkbox',{name:'Complete task: Tuition class',exact:true}).waitFor();
    await timeline.getByRole('checkbox',{name:'Complete study: Arrays',exact:true}).tap();
    await timeline.getByRole('checkbox',{name:'Undo study: Arrays',exact:true}).waitFor();
    await tab('Study').tap();
    assert.equal(await page.getByRole('checkbox',{name:'Studied: Arrays',exact:true}).getAttribute('aria-checked'),'true');
    await tab('Timeline').tap();
    await timeline.getByRole('checkbox',{name:'Undo study: Arrays',exact:true}).tap();
    await timeline.getByRole('checkbox',{name:'Complete study: Arrays',exact:true}).waitFor();
    await timeline.getByRole('button',{name:/Open Review tomorrow’s lesson/}).tap();
    const moveDialog=page.getByRole('dialog',{name:'Move task',exact:true});
    await moveDialog.waitFor();
    // React Native Web exposes both the host Modal and its named child.
    // They are one UI; additional independent dialogs would be a real bug.
    assert(await moveDialog.evaluate(panel=>[...document.querySelectorAll('[role="dialog"]')]
      .filter(node=>node.getClientRects().length&&!node.closest('[aria-hidden="true"]'))
      .every(node=>node===panel||node.contains(panel)||panel.contains(node))),
      'Move task must be the only independent visible dialog');
    await moveDialog.getByRole('button',{name:'Cancel move',exact:true}).tap();
    await moveDialog.waitFor({state:'hidden'});
    await shot('timeline');
    await timeline.getByRole('button',{name:/Open Recursion/}).tap();
    await page.getByRole('heading',{name:'Study sessions'}).waitFor();
    await page.getByText('Recursion',{exact:true}).waitFor();
    assert.equal(await page.getByText('Arrays',{exact:true}).count(),0);
    assert.equal(await page.getByRole('checkbox',{name:'Studied: Recursion',exact:true}).getAttribute('aria-disabled'),'true');
    await control('All study sessions').tap();
    await page.getByText('Arrays',{exact:true}).waitFor();
    await tab('Timeline').tap();
    await timeline.getByRole('button',{name:/Open Term project/}).tap();
    await page.getByRole('heading',{name:'Term project',exact:true}).waitFor();
    assert.equal(await page.getByRole('heading',{name:'NCST sample exam',exact:true}).count(),0);
    await control('Show all cards').tap();
    await page.getByRole('button',{name:'Open card: NCST sample exam',exact:true}).waitFor();
    assert.equal(await page.getByTestId('project-card-detail').count(),0);
    await control('Back to Timeline').tap();
    await timeline.getByText('Term project',{exact:true}).waitFor();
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
