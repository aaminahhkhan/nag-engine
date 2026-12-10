const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');

const url=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8765/';
const output=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-room-shots';
fs.mkdirSync(output,{recursive:true});

async function checkRoom(browser,width,height){
  const context=await browser.newContext({viewport:{width,height},
    deviceScaleFactor:1,hasTouch:true,isMobile:true});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push('PAGEERROR: '+String(error)));
  page.on('requestfailed',request=>errors.push('REQUEST FAILED: '+request.url()+' '+(request.failure()?.errorText||'')));
  page.on('response',response=>{if(response.status()>=400) errors.push('HTTP '+response.status()+' '+response.url());});
  page.on('console',message=>{
    if(message.type()==='error') errors.push(message.text());
  });
  const prefix=width+'x'+height;
  try{
    await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
    await page.locator('[data-testid="lifequest-room-offline-preview"]').waitFor({timeout:12000});
    await page.getByText('X’s room',{exact:true}).waitFor({timeout:15000});
    await page.screenshot({path:path.join(output,prefix+'-chair.png')});

    // Games must start from visible objects inside the same physical room,
    // rather than an opaque, full-screen menu of unrelated cards.
    await page.getByRole('button',{name:'More room actions'}).click();
    await page.getByRole('button',{name:'Play with X',exact:true}).click();
    await page.getByRole('button',{name:'Challenge X by his chair'}).waitFor({state:'visible'});
    // Props must be drawn inside the world, not emoji labels in floating cards.
    assert.ok(await page.locator('[data-testid="room-activity-pixel-prop"]').count() >= 5,
      'Expected pixel art game props in the actual room');
    assert.equal((await page.getByRole('button',{name:'Challenge X by his chair'}).innerText()).trim(), '',
      'The physical X room game hotspot must not be a text or emoji menu item');
    await page.screenshot({path:path.join(output,prefix+'-games-in-room.png')});
    await page.getByRole('button',{name:'Challenge X by his chair'}).click();
    await page.getByRole('button',{name:'Choose rock'}).click();
    await page.getByText(/You \d+ · X \d+ · Draws \d+/).waitFor({state:'visible'});
    await page.screenshot({path:path.join(output,prefix+'-rock-paper-scissors.png')});
    await page.getByRole('button',{name:'‹ Back to room objects'}).click();

    await page.getByRole('button',{name:'Inspect the secret box on the shelf'}).click();
    await page.getByRole('button',{name:/Rotate puzzle dial 1/}).click();
    await page.getByRole('button',{name:'Find a clue'}).click();
    await page.screenshot({path:path.join(output,prefix+'-puzzle-on-shelf.png')});
    await page.getByRole('button',{name:'‹ Back to room objects'}).click();

    await page.getByRole('button',{name:'Draw on the rainy window'}).click();
    await page.locator('[data-testid="room-rain-window-glass"]').waitFor({state:'visible'});
    await page.screenshot({path:path.join(output,prefix+'-rain-on-window.png')});
    await page.getByRole('button',{name:'Zoom window'}).click();
    await page.screenshot({path:path.join(output,prefix+'-rain-window-zoom.png')});
    await page.getByRole('button',{name:'Return to window'}).click();
    await page.getByRole('button',{name:'‹ Back'}).click();

    await page.getByRole('button',{name:'Share tea at X’s desk'}).click();
    await page.getByRole('button',{name:'Make tea'}).click();
    await page.getByRole('img',{name:'Two cups of tea resting on the room furniture'})
      .waitFor({state:'visible'});
    // Give the serving motion time to settle: an immediate capture can show
    // an empty desk before the cups have visibly arrived.
    await page.waitForTimeout(850);
    const teaBounds = await page.getByRole('img', {name:'Two cups of tea resting on the room furniture'}).boundingBox();
    assert(teaBounds && teaBounds.x < width * .12 && teaBounds.y >= height * .46 && teaBounds.y < height * .62,
      prefix + ' tea tray must rest on the desk, not hover by the window');
    await page.screenshot({path:path.join(output,prefix+'-tea-on-desk.png')});
    await page.getByRole('button',{name:'Sit beside X'}).click();
    await page.getByText('X takes the other serving.').waitFor({state:'visible'});
    await page.waitForTimeout(980);
    await page.screenshot({path:path.join(output,prefix+'-tea-sharing-in-room.png')});
    await page.getByRole('button',{name:'Finish together'}).click();
    await page.getByText(/You've shared 1 little moment\./).waitFor({state:'visible'});
    await page.getByRole('button',{name:'‹ Back'}).click();

    await page.getByRole('button',{name:'Watch for falling stars'}).click();
    await page.getByRole('button',{name:'Start catching'}).click();
    await page.getByRole('button',{name:'Catch glowing star'}).click();
    await page.getByText('Caught 1',{exact:true}).waitFor({state:'visible'});
    await page.screenshot({path:path.join(output,prefix+'-stars-in-room.png')});
    await page.getByRole('button',{name:'Stop round'}).click();
    await page.getByRole('button',{name:'‹ Back'}).click();

    await page.getByRole('button',{name:'Search this side of the room'}).click();
    await page.getByRole('button',{name:'Search the desk'}).click();
    await page.screenshot({path:path.join(output,prefix+'-hunt-on-furniture.png')});
    await page.getByRole('button',{name:'Search cupboard side ›'}).click();
    await page.getByRole('button',{name:'Search the wardrobe'})
      .waitFor({state:'visible',timeout:16000});
    await page.getByRole('button',{name:'Search the wardrobe'}).click();
    await page.screenshot({path:path.join(output,prefix+'-hunt-cupboard.png')});
    await page.getByRole('button',{name:'‹ Search chair side'}).click();
    await page.getByRole('button',{name:'Search the desk'})
      .waitFor({state:'visible',timeout:16000});
    await page.getByRole('button',{name:'✕',exact:true}).click();
    await page.getByRole('button',{name:'More room actions'}).click();
    await page.getByRole('button',{name:'Play with X',exact:true}).click();
    await page.getByRole('button',{name:'Challenge X by his chair'}).click();
    // The last completed round should survive closing and reopening the game.
    await page.getByText(/You \d+ · X \d+ · Draws \d+/).waitFor({state:'visible'});
    await page.getByRole('button',{name:'✕',exact:true}).click();


    // The airplane must visibly travel in the original room.
    await page.getByRole('button',{name:"Fold paper airplane on X's desk"}).click();
    await page.getByRole('button',{name:'Fold the paper'}).click();
    await page.getByRole('button',{name:/Tap to throw/}).click();
    await page.getByRole('img',{name:/Paper airplane flying across X's room/})
      .waitFor({state:'visible',timeout:8000});
    await page.waitForTimeout(450);
    await page.screenshot({path:path.join(output,prefix+'-airborne.png')});
    await page.getByRole('button',{name:'Pick up airplane from the floor'})
      .waitFor({state:'visible',timeout:8000});
    await page.screenshot({path:path.join(output,prefix+'-landed.png')});
    await page.getByRole('button',{name:'‹ Back'}).click();
    // The physical throw itself, not an old menu simulation, grants the
    // local Paper Pilot keepsake. Never grant account Coins or XP here.
    await page.getByRole('button',{name:'More room actions'}).click();
    await page.getByRole('button',{name:'Play with X',exact:true}).click();
    await page.getByRole('button',{name:'Open the keepsake collection on the shelf'}).click();
    await page.getByText('Paper pilot',{exact:true}).waitFor({state:'visible',timeout:8000});
    await page.screenshot({path:path.join(output,prefix+'-physical-flight-keepsake.png')});
    await page.getByRole('button',{name:'✕',exact:true}).click();

    // Furniture controls must manipulate the real illustrated room and close
    // their compact sheet, not navigate to a second imitation diorama.
    await page.getByRole('button',{name:'More room actions'}).click();
    await page.getByRole('button',{name:'Furniture',exact:true}).click();
    await page.getByRole('button',{name:/^Candle, (Lit|Unlit)$/}).click();
    await page.getByRole('button',{name:'Back to room'}).waitFor({state:'hidden'});
    await page.screenshot({path:path.join(output,prefix+'-furniture-in-real-room.png')});

    // Navigate without a menu-modal changing routes behind the user's back.
    await page.getByRole('button',{name:'Cupboard ›'}).click();
    await page.getByRole('button',{name:"Open X's cupboard doors"})
      .waitFor({state:'visible',timeout:12000});
    await page.screenshot({path:path.join(output,prefix+'-cupboard-closed.png')});
    await page.getByRole('button',{name:"Open X's cupboard doors"}).click();
    await page.getByRole('button',{name:'Close cupboard doors'}).waitFor({state:'visible',timeout:5000});
    await page.waitForTimeout(550);
    await page.screenshot({path:path.join(output,prefix+'-cupboard-open.png')});
    await page.getByRole('button',{name:'Close cupboard doors'}).click();
    await page.getByRole('button',{name:'‹ Chair'}).click();
    await page.getByRole('button',{name:"Fold paper airplane on X's desk"})
      .waitFor({state:'visible',timeout:12000});

    assert.deepEqual(errors,[],prefix+' browser console errors');
    process.stdout.write('PASS: '+prefix+' chair → physical airplane flight → cupboard → chair\n');
  }catch(error){
    await page.screenshot({path:path.join(output,prefix+'-failure.png')}).catch(()=>{});
    console.error('Browser errors at '+prefix+':',errors);
    console.error('Final URL:',page.url());
    console.error('Page body:',(await page.locator('body').innerText().catch(()=>'' )).slice(0,1200));
    console.error('Document HTML:',(await page.content().catch(()=>'' )).slice(0,1000));
    throw error;
  }finally{await context.close();}
}
async function checkAgenda(browser, width, height) {
  const context = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: 1, hasTouch: true, isMobile: true,
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  const prefix = width + 'x' + height;

  try {
    const agendaUrl = new URL(url);
    agendaUrl.searchParams.set('preview', 'agenda');
    await page.goto(agendaUrl.href, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Agenda', exact: true }).waitFor();
    const today = page.getByRole('tab', { name: 'Today' });
    const upcoming = page.getByRole('tab', { name: 'Coming up' });
    const study = page.getByRole('tab', { name: 'Study' });
    const taskTitle = 'Review lecture notes and outline the remaining practice questions';
    const task = page.getByRole('checkbox', { name: taskTitle });
    const add = page.getByRole('button', { name: 'Add task', exact: true });
    await today.waitFor();
    assert.equal(await today.getAttribute('aria-selected'), 'true');

    // On a small phone the first task and the dock must both be usable without scrolling.
    for (const target of [task, add]) {
      const bounds = await target.boundingBox();
      assert.ok(bounds && bounds.x >= 0 && bounds.x + bounds.width <= width
        && bounds.y >= 0 && bounds.y + bounds.height <= height, 'Agenda control is outside the phone viewport');
    }
    await page.getByText('Overdue', { exact: true }).waitFor();
    await page.screenshot({ path: path.join(output, prefix + '-agenda-today.png') });
    assert.equal(await page.getByRole('checkbox', { name: 'Go for a walk' }).isDisabled(), true);
    await task.click();
    await page.getByText('2 of 2 complete', { exact: true }).waitFor();
    assert.equal(await task.getAttribute('aria-checked'), 'true');
    await task.click();
    await page.getByText('1 of 2 complete', { exact: true }).waitFor();

    const freeTime = page.getByRole('button', { name: /Find a task or take a break/ });
    await freeTime.click();
    await page.getByRole('button', { name: 'Rest', exact: true }).click();
    await page.getByText('Take a break. Your tasks will still be here.').waitFor();
    await freeTime.click();

    await upcoming.click();
    assert.equal(await upcoming.getAttribute('aria-selected'), 'true');
    await page.getByText('Return library books', { exact: true }).waitFor();
    assert.equal(await task.count(), 0);
    await page.getByRole('button', { name: 'Move upcoming Return library books' }).click();
    await page.getByText('Move selected for Return library books.', { exact: true }).waitFor();
    await study.click();
    await page.getByRole('heading', { name: 'Study sessions' }).waitFor();
    await page.getByText(/No linked study sessions/).waitFor();
    assert.equal(await page.getByText('Move selected for Return library books.').count(), 0);

    await add.click();
    await page.getByPlaceholder('e.g. gym, read 20 pages').fill('Pack a notebook');
    await page.getByRole('dialog').getByRole('button', { name: 'Add task', exact: true }).click();
    assert.equal(await today.getAttribute('aria-selected'), 'true');
    await page.getByRole('checkbox', { name: 'Pack a notebook' }).waitFor();
    await page.getByRole('button', { name: 'Edit Pack a notebook' }).click();
    await page.getByPlaceholder('e.g. gym, read 20 pages').fill('Pack two notebooks');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await page.getByRole('checkbox', { name: 'Pack two notebooks' }).waitFor();
    await page.getByRole('button', { name: 'Delete Pack two notebooks' }).click();
    await page.getByRole('checkbox', { name: 'Pack two notebooks' }).waitFor({ state: 'detached' });
    for (const name of [taskTitle, 'Write a journal entry', 'Go for a walk']) {
      await page.getByRole('button', { name: 'Delete ' + name, exact: true }).click();
    }
    await page.getByText('No tasks today', { exact: true }).waitFor();
    await page.screenshot({ path: path.join(output, prefix + '-agenda-empty.png') });
    assert.deepEqual(errors, [], prefix + ' Agenda browser errors');
    process.stdout.write('PASS: ' + prefix + ' Agenda sections, completion and task editing\n');
  } catch (error) {
    await page.screenshot({ path: path.join(output, prefix + '-agenda-failure.png') }).catch(() => {});
    throw error;
  } finally {
    await context.close();
  }
}

(async()=>{
  // Use the Chromium bundle installed by Playwright CI, not a system Chrome channel.
  const browser=await chromium.launch({headless:true, channel:process.env.LIFEQUEST_QA_BROWSER_CHANNEL || undefined});
  try{
    for(const [width,height] of [[360,780],[390,844],[430,900]]) {
      await checkAgenda(browser, width, height);
      await checkRoom(browser,width,height);
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
