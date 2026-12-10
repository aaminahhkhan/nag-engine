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
async function checkRevision(browser, width, height) {
  const context = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: 1, hasTouch: true, isMobile: true,
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  try {
    await page.clock.install({ time: new Date('2026-12-10T09:00:00Z') });
    const preview = new URL(url);
    preview.searchParams.set('preview', 'cards');
    await page.goto(preview.href, { waitUntil: 'domcontentloaded' });
    const button = name => page.getByRole('button', { name, exact: true });
    await button('New card').click();
    await page.getByRole('textbox', { name: 'Card name', exact: true }).fill('Cell biology exam');
    await button('Save card').click();
    await page.getByRole('heading', { name: 'Cell biology exam', exact: true }).waitFor();
    await button('Open revision practice').click();
    async function saveQuestion(question, answer) {
      await page.getByRole('textbox', { name: 'Revision question', exact: true }).fill(question);
      await page.getByRole('textbox', { name: 'Revision answer', exact: true }).fill(answer);
      await button('Save question').click();
      await button('Edit question: ' + question).waitFor();
    }
    const first = 'What is the main role of mitochondria?';
    const second = 'What structure controls entry into a cell?';
    await button('Add question').click();
    await saveQuestion(first, 'Produce ATP.');
    await button('Add question').click();
    await saveQuestion(second, 'The cell membrane.');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await button('Open revision practice').click();
    await button('Start revision').click();
    await page.getByRole('heading', { name: first, exact: true }).waitFor();
    assert.equal(await page.getByText('Produce ATP.', { exact: true }).count(), 0);
    await button('Reveal answer').click();
    await page.getByText('Produce ATP.', { exact: true }).waitFor();
    await button('I remembered').click();
    await page.getByRole('heading', { name: second, exact: true }).waitFor();
    await button('Reveal answer').click();
    await button('Practise again').click();
    await page.getByRole('heading', { name: '1 of 2 recalled', exact: true }).waitFor();
    await button('Log revision result').click();
    await button('Revision result saved').waitFor();
    await page.screenshot({ path: path.join(output, width + 'x' + height + '-revision-result.png') });
    await button('Retry missed questions').click();
    await page.getByRole('heading', { name: second, exact: true }).waitFor();
    await button('Reveal answer').click();
    await button('I remembered').click();
    await page.getByRole('heading', { name: '1 of 1 recalled', exact: true }).waitFor();
    await button('Back to questions').click();
    await button('Edit question: ' + first).click();
    await saveQuestion(first, 'Generate cellular ATP.');
    await button('Remove question: ' + second).click();
    await button('Confirm remove question').click();
    await button('Edit question: ' + second).waitFor({ state: 'detached' });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await button('Open revision practice').click();
    await button('Start revision').click();
    await page.getByText('Question 1 of 1', { exact: true }).waitFor();
    await button('Reveal answer').click();
    await page.getByText('Generate cellular ATP.', { exact: true }).waitFor();
    await page.getByText('Revision practice: 1 of 2 recalled.', { exact: true }).waitFor();
    await button('Focus for 15 min').click();
    await button('Pause focus').waitFor();
    await page.clock.fastForward(5 * 60_000);
    await button('Pause focus').click();
    await button('Resume focus').waitFor();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await button('Resume focus').waitFor();
    await button('Resume focus').click();
    await button('Pause focus').waitFor();
    await page.clock.fastForward(10 * 60_000);
    await button('Log focus session').click();
    await page.getByText('Focus session: 15 min.', { exact: true }).waitFor();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await button('Focus for 15 min').waitFor();
    assert.equal(await page.getByText('Focus session: 15 min.', { exact: true }).count(), 1);
    assert.deepEqual(errors, []);
    console.log('PASS: ' + width + 'x' + height + ' revision and focus session authoring, pause, retry and reload');
  } finally {
    await context.close();
  }
}

(async()=>{
  // Use the Chromium bundle installed by Playwright CI, not a system Chrome channel.
  const browser=await chromium.launch({headless:true, channel:process.env.LIFEQUEST_QA_BROWSER_CHANNEL || undefined});
  try{
    for(const [width,height] of [[360,780],[390,844],[430,900]]) {
      await checkRevision(browser, width, height);
      await checkRoom(browser,width,height);
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
