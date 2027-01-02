const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

async function verifyRoomActions(page, firstLabel, secondLabel) {
  const button = name => page.getByRole('button',{name,exact:true});
  const open = button('More room actions');
  const first = button(firstLabel);
  await open.focus();
  await page.keyboard.press('Enter');
  await first.waitFor();
  assert.equal(await first.evaluate(element=>element===document.activeElement),true,
    'Opening room actions with Enter should move focus to the first action');
  assert.equal(await button('Hide room actions').getAttribute('aria-expanded'),'true');
  await page.keyboard.press('Tab');
  assert.equal(await button(secondLabel).evaluate(element=>element===document.activeElement),true);
  await page.keyboard.press('Escape');
  await first.waitFor({state:'hidden'});
  assert.equal(await open.evaluate(element=>element===document.activeElement),true,
    'Escape should close room actions and restore the same opener');
  assert.equal(await open.getAttribute('aria-expanded'),'false');
}

async function verifyPlaneAiming(page, width) {
  const plane = page.getByRole('dialog', {name:'Paper airplane',exact:true});
  const button = name => plane.getByRole('button', {name,exact:true});
  const folded = button('Throw folded airplane into room');
  const pickup = button('Pick up airplane from the floor');
  const pickupAction = button('Pick it up and try again');
  const expectArrivalFocus = async (target, message) => {
    await target.waitFor();
    assert.equal(await target.evaluate(node=>node===node.ownerDocument.activeElement),true,message);
  };
  const activateFrom = async (target, message) => {
    await target.evaluate(node=>{
      if(node!==node.ownerDocument.activeElement)throw new Error('Expected the initiating control to own focus');
      const dialog=node.closest('[data-testid="room-plane-dialog"]');
      node.addEventListener('blur',event=>{
        dialog.dataset.planeFocusHandoff=event.relatedTarget===dialog?'scene':'lost';
      },{once:true});
      delete dialog.dataset.planeFocusHandoff;
    });
    await page.keyboard.press('Enter');
    assert.equal(await plane.getAttribute('data-plane-focus-handoff'),'scene',message);
  };
  const focusLabel = label => page.waitForFunction(label =>
    document.activeElement?.getAttribute('aria-label') === label,label,{timeout:3000});
  const landFraction = target => target.evaluate(node => {
    const {left,width} = node.closest('[data-testid="room-plane-dialog"]').getBoundingClientRect();
    const rect = node.getBoundingClientRect();
    return (rect.left + rect.width / 2 - left) / width;
  });
  await button('Fold the paper').focus();
  await page.keyboard.press('Enter');
  await folded.waitFor();
  const balanced = button('Aim: Balanced');
  assert.equal(await balanced.isVisible(), true, 'Non-gesture aim should be available once folded');
  assert((await balanced.boundingBox()).height >= 44,'Aim must have a full-size target');
  await focusLabel('Tap to throw · or flick the plane');
  await page.keyboard.press('Shift+Tab');
  await focusLabel('Aim: Balanced');
  await page.keyboard.press('Enter');
  await focusLabel('Aim: High arc');
  if (process.env.LIFEQUEST_PLANE_SHOTS) {
    await page.screenshot({path:path.join(process.env.LIFEQUEST_PLANE_SHOTS,`aim-high-${width}.png`)});
  }
  await page.keyboard.press('Tab');
  await activateFrom(button('Tap to throw · or flick the plane'),
    'Launching from the dock hands focus to the room before the throw control is removed');
  if (width!==430) {
    await plane.getByRole('img',{name:"Paper airplane flying across X's room"}).waitFor();
    assert.equal(await plane.evaluate(node=>node.contains(document.activeElement)),true);
    if (process.env.LIFEQUEST_PLANE_SHOTS) {
      await page.screenshot({path:path.join(process.env.LIFEQUEST_PLANE_SHOTS,`in-flight-${width}.png`)});
    }
  }
  await expectArrivalFocus(pickupAction,'Landing focuses the pickup control when it becomes available');
  const far = await landFraction(pickup);
  const activePickup = width===390 ? pickup : pickupAction;
  if(width===390)await activePickup.focus();
  await activateFrom(activePickup,'Pickup moves focus into the room before the initiating control disappears');
  await expectArrivalFocus(button('Tap to throw · or flick the plane'),
    'The returned throw control receives focus as soon as it is available');
  await page.keyboard.press('Shift+Tab');
  await focusLabel('Aim: High arc');
  await page.keyboard.press('Enter');
  await focusLabel('Aim: Low glide');
  await folded.focus();
  await activateFrom(folded,'Launching from X’s hand hands focus to the room before the plane is removed');
  await expectArrivalFocus(pickupAction,'A second landing focuses the pickup control');
  const near = await landFraction(pickup);
  if (process.env.LIFEQUEST_PLANE_SHOTS) {
    await page.screenshot({path:path.join(process.env.LIFEQUEST_PLANE_SHOTS,`landed-${width}.png`)});
  }
  assert(far > .78 && near < .72 && far - near > .07,
    'Keyboard trajectories must visibly land at different world positions: '+JSON.stringify({far,near}));
  await page.waitForFunction(()=>Object.keys(localStorage).some(key=>
    key.includes('/room-activities/v1/') && JSON.parse(localStorage.getItem(key)).airplaneBest===98));
}

async function verifyFlightCancellation(page, opener) {
  const plane=page.getByRole('dialog',{name:'Paper airplane',exact:true});
  await opener.focus();
  await page.keyboard.press('Enter');
  await plane.getByRole('button',{name:'Fold the paper',exact:true}).focus();
  await page.keyboard.press('Enter');
  const held=plane.getByRole('button',{name:'Throw folded airplane into room',exact:true});
  await held.focus();
  await page.keyboard.press('Enter');
  const inFlight=plane.getByRole('img',{name:"Paper airplane flying across X's room",exact:true});
  await inFlight.waitFor();
  const storageKey='@lifequest/room-activities/v1/offline-room-preview';
  const savedBefore=await page.evaluate(key=>localStorage.getItem(key),storageKey);
  await page.keyboard.press('Escape');
  await inFlight.waitFor({state:'detached'});
  const returning=plane.getByTestId('x-walks-back-from-plane');
  await returning.waitFor();
  assert.equal(await plane.getByTestId('plane-waits-on-floor').count(),0,
    'Canceling in flight must not create a landed plane');
  await opener.waitFor();
  await page.waitForFunction(()=>document.activeElement?.getAttribute('data-testid')==='room-plane-opener');
  // Observe beyond the original flight timer, even if cancellation was early.
  await page.waitForTimeout(2400);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),storageKey),savedBefore,
    'Canceling in flight must keep the recorded best byte-for-byte');
}

async function verifyNapReplay(page, width) {
  const button = name => page.getByRole('button', {name,exact:true});
  const activate = async target => {
    await target.focus();
    await page.keyboard.press('Enter');
  };
  const replay = button('Replay mat nap');
  const desk = button('Desk');
  await activate(desk);
  if (!await replay.isVisible()) await activate(button('More moments'));
  await activate(replay);

  const nap = page.getByRole('dialog', {name:'X’s mat nap',exact:true});
  const back = nap.getByRole('button', {name:'Back to room',exact:true});
  const nudge = nap.getByRole('button', {name:'X is asleep on his back. Wake X gently',exact:true});
  await nudge.waitFor();
  assert.equal(await desk.count(),0,'Ordinary room actions stay behind the nap replay');
  const expectBack = () => back.evaluate(node=>node===node.ownerDocument.activeElement);
  const monitorHandoff = target => target.evaluate(node=>{
    if (node!==node.ownerDocument.activeElement) throw Error('Expected the nap action to own focus');
    const dialog = node.closest('[data-testid="rug-nap-moment"]');
    delete dialog.dataset.napFocusHandoff;
    node.addEventListener('blur',event=>{
      dialog.dataset.napFocusHandoff=event.relatedTarget?.getAttribute('data-testid')??'lost';
    },{once:true});
  });
  const expectHandoff = async () => {
    assert.equal(await nap.getAttribute('data-nap-focus-handoff'),'nap-replay-exit',
      'The disappearing nap action hands focus to Back before changing pose or controls');
    assert.equal(await expectBack(),true);
  };

  if (width===360) {
    await nudge.focus();
    await monitorHandoff(nudge);
  } else {
    const choice = width===390 ? nudge : nap.getByRole('button', {name:'Let him sleep',exact:true});
    await choice.focus();
    await monitorHandoff(choice);
    await page.keyboard.press('Enter');
    await expectHandoff();
    if (width!==390) await nap.getByText('Letting him sleep',{exact:true}).waitFor();
  }
  await nap.getByText(width===390 ? 'Oh. I was only going to close my eyes for a second.'
    : 'You were here the whole time? …Did I snore?',{exact:true}).waitFor();
  await nap.getByRole('img',{name:'X is awake and standing on the rug'}).waitFor();
  await expectHandoff();
  await page.keyboard.press('Tab');
  if (width===430) await page.keyboard.press('Tab');
  const reply = nap.getByRole('button',{name:width===430 ? 'I didn’t see a thing' : 'You looked comfy',exact:true});
  await monitorHandoff(reply);
  await page.keyboard.press('Enter');
  await expectHandoff();
  await nap.getByText(width===430 ? 'Good. Then you definitely didn’t hear me snore.' : 'I was. Might nap here again.',{exact:true}).waitFor();
  await page.keyboard.press(width===430 ? 'Escape' : 'Enter');
  await nap.waitFor({state:'detached'});
  await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Desk');
  console.log('PASS '+width+'px: nap choices, natural or gentle wake, reply and return keep keyboard focus in the room');
}

async function verifyMicReplay(page, width) {
  const button = name => page.getByRole('button', {name,exact:true});
  const activate = async target => {
    await target.focus();
    await page.keyboard.press('Enter');
  };
  await activate(button('More room actions'));
  const replay = button('Replay moment');
  await replay.waitFor();
  await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now()+500)));
  await activate(replay);
  const mic = page.getByRole('dialog',{name:'Microphone moment with X',exact:true});
  const dance = mic.getByTestId('mic-dancing-x');
  const caught = mic.getByTestId('mic-caught-x');
  const dash = mic.getByTestId('mic-dashing-x');
  const hiding = mic.getByTestId('mic-hiding-hands');
  const skip = mic.getByRole('button',{name:'Skip moment',exact:true});
  await dance.waitFor();
  assert.equal(await button('Desk').count(),0,'The replay keeps ordinary room actions behind the scene');

  // One overdue timer simulates a foreground runner that stopped delivering
  // animation callbacks. Only the next story beat should become visible.
  await page.clock.fastForward(12_000);
  assert.equal(await hiding.count(),0,'A delayed foreground callback cannot skip straight to hiding');
  await caught.waitFor({timeout:2_500});
  await page.evaluate(()=>{
    Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.runFor(6_000);
  assert.equal(await caught.count(),1,'The caught pose stays in place while backgrounded');
  await page.evaluate(()=>{
    delete document.visibilityState;
    document.dispatchEvent(new Event('visibilitychange'));
  });

  await page.clock.runFor(3_350);
  if(width===430) {
    assert.equal(await dash.count(),0,'Reduced motion skips the dash');
    await hiding.waitFor();
  } else {
    await dash.waitFor();
    await page.clock.runFor(550);
    await hiding.waitFor();
  }
  assert.equal(await mic.getByTestId('mic-chair-cuff').count(),2,'Both hands grip the chair');
  await page.clock.runFor(4_500);
  assert.equal(await skip.isVisible(),true,'The completed replay waits for an intentional exit');
  assert.equal(await skip.evaluate(node=>node===node.ownerDocument.activeElement),true);
  await page.keyboard.press(width===430?'Escape':'Enter');
  await mic.waitFor({state:'detached'});
  await page.clock.runFor(40);
  await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='More room actions');
  console.log('PASS '+width+'px: microphone replay keeps each beat, pauses in background and returns focus');
}

async function verifyDesktopPlane(browser) {
  const page = await browser.newPage({viewport:{width:1280,height:900}});
  try {
    await page.goto(process.env.LIFEQUEST_QA_URL ?? 'http://127.0.0.1:8765/');
    const opener=page.getByRole('button',{name:"Fold paper airplane on X's desk",exact:true});
    await verifyFlightCancellation(page,opener);
    await opener.focus();
    await page.keyboard.press('Enter');
    await verifyPlaneAiming(page,1280);
    await page.reload();
    await opener.waitFor();
    assert(await page.evaluate(()=>Object.keys(localStorage).some(key=>
      key.includes('/room-activities/v1/') && JSON.parse(localStorage.getItem(key)).airplaneBest===98)),
    'The exact best landing remains after a cold room return');
    console.log('PASS: desktop Escape cancels the flight without scoring, restores focus, and a later landing persists after reload');
  } finally {
    await page.close();
  }
}

async function verify(browser, width, height) {
  const context = await browser.newContext({viewport:{width,height},reducedMotion:width===430?'reduce':'no-preference'});
  try {
    const page = await context.newPage();
    const button = name => page.getByRole('button', {name,exact:true});
    const focusId = async id => {try{await page.waitForFunction(id => document.activeElement?.getAttribute('data-testid')===id,id);}catch(error){
      console.error('Focus failure',width,id,await page.evaluate(()=>({activeId:document.activeElement?.getAttribute('data-testid'),activeLabel:document.activeElement?.getAttribute('aria-label'),activeTag:document.activeElement?.tagName,drawer:!!document.querySelector('[aria-label="The drawer"]'),envelope:!!document.querySelector('[data-testid="room-drawer-letters"]'),inert:!!document.querySelector('[data-testid="room-drawer-letters"]')?.closest('[inert]')})));
      if(process.env.LIFEQUEST_QA_SHOTS)await page.screenshot({path:path.join(process.env.LIFEQUEST_QA_SHOTS,'room-keyboard-failure-'+width+'.png')}).catch(()=>{});
      throw error;
    }};
    await page.goto(process.env.LIFEQUEST_QA_URL ?? 'http://127.0.0.1:8765/');
    await button('Cupboard ›').focus();
    await page.keyboard.press('Enter');
    await focusId('room-crossing-back');
    await verifyRoomActions(page, 'Play with X', 'Letters');
    for(let i=0;i<36;i++){
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(()=>!!document.activeElement?.closest('[aria-hidden=true]')), false,
        'Tab must never land in a retained but hidden room layer');
    }
    await button('‹ Chair').focus();
    await page.keyboard.press('Enter');
    await focusId('room-crossing-open');
    await verifyRoomActions(page, 'Show labels', 'Decorate the room');
    await button('More room actions').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    const decorations=page.getByRole('dialog',{name:'Make it yours',exact:true});
    await decorations.waitFor();
    assert.equal(await button('‹ Home').count(),0,'Home stays outside the active Decor panel');
    assert(await decorations.evaluate(node=>node.contains(document.activeElement)),
      'Opening Decor keeps keyboard focus inside the active panel');
    await page.keyboard.press('Escape');
    await decorations.waitFor({state:'hidden'});
    await focusId('room-actions-toggle');

    await button('Drawer').focus();
    await page.keyboard.press('Enter');
    await focusId('room-closeup-back');
    const drawer=page.getByRole('dialog',{name:'The drawer'});
    await drawer.waitFor();
    assert.equal(await button('Keepsakes').count(),0,'Room controls are outside the drawer dialog');
    // The exit must be first even when the first physical object is now an
    // interactive future-letter envelope. Reach it by Tab, not forced focus.
    await page.keyboard.press('Tab');
    await focusId('room-drawer-letters');
    await page.keyboard.press('Enter');
    const letters=page.getByRole('dialog',{name:'Letters to future you',exact:true});
    await letters.waitFor();
    assert.equal(await drawer.count(),0,'Drawer is hidden from accessibility while letters are open');
    await page.keyboard.press('Escape');
    await drawer.waitFor();
    await focusId('room-drawer-letters');
    // Verify the target survives trap setup and old requestAnimationFrame
    // cleanup. Repeated keyboard entry/exit catches delayed focus steals.
    for(let attempt=0;attempt<(width===320||width===430?3:1);attempt++){
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('data-testid')),'room-drawer-letters');
      await page.keyboard.press('Enter');
      await letters.waitFor();
      await page.keyboard.press('Escape');
      await drawer.waitFor();
      await focusId('room-drawer-letters');
    }
    await page.keyboard.press('Shift+Tab');
    await focusId('room-closeup-back');
    for(const key of ['Shift+Tab','Tab','Tab','Shift+Tab']){
      await page.keyboard.press(key);
      assert(await drawer.evaluate(node=>node.contains(document.activeElement)),'Tab stays inside the drawer');
    }
    await button('View photo unlocks').focus();
    await page.keyboard.press('Enter');
    await focusId('room-album-back');
    await page.keyboard.press('Escape');
    await focusId('room-photo-unlocks');
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Drawer');

    await button('Keepsakes').focus();
    await page.keyboard.press('Enter');
    await focusId('room-closeup-back');
    const shelf=page.getByRole('dialog',{name:'Keepsake shelf'});
    for(const key of ['Shift+Tab','Tab','Tab']){
      await page.keyboard.press(key);
      assert(await shelf.evaluate(node=>node.contains(document.activeElement)),'Tab stays inside the shelf');
    }
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Keepsakes');

    const plane = button("Fold paper airplane on X's desk");
    await plane.focus();
    await page.keyboard.press('Enter');
    await button('Fold the paper').waitFor();
    const focusInPlane = () => page.evaluate(() => !!document.activeElement?.closest('[data-testid="room-plane-dialog"]'));
    assert.equal(await focusInPlane(), true, 'Opening the plane must focus its controls');
    assert.equal(await button('Drawer').count(), 0, 'Room props must be hidden from assistive tech during the plane activity');
    for (const key of ['Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab']) {
      await page.keyboard.press(key);
      assert.equal(await focusInPlane(), true, 'Keyboard focus escaped the plane activity');
    }
    await verifyPlaneAiming(page,width);
    await page.keyboard.press('Escape');
    await focusId('room-plane-opener');
    await page.keyboard.press('Enter');
    await button('‹ Back').click();
    await focusId('room-plane-opener');
    if(width===320||width===390)await verifyFlightCancellation(page,plane);

    const kettle = button('Kettle on the side table');
    await kettle.focus();
    await page.keyboard.press('Enter');
    const tea = page.getByRole('dialog', {name:'Tea with X'});
    await tea.waitFor();
    const focusInTea = () => tea.evaluate(node => node.contains(document.activeElement));
    assert.equal(await focusInTea(), true, 'Opening the kettle must focus the tea controls');
    assert.equal(await button('Drawer').count(), 0, 'Room props must stay hidden behind tea');
    for (const key of ['Tab', 'Tab', 'Shift+Tab', 'Shift+Tab']) {
      await page.keyboard.press(key);
      assert.equal(await focusInTea(), true, 'Keyboard focus escaped the tea scene');
    }
    const pour = tea.getByRole('button',{name:'Pour tea',exact:true});
    await page.waitForFunction(node => node.getAttribute('aria-disabled') !== 'true', await pour.elementHandle());
    await pour.focus();
    await page.keyboard.press('Enter');
    await pour.waitFor({state:'detached'});
    await page.waitForFunction(() => !!document.activeElement?.closest('[aria-label="Tea with X"]'));
    await page.keyboard.press('Escape');
    await focusId('side-table-kettle');
    await page.keyboard.press('Enter');
    await tea.getByRole('button',{name:'Back to room',exact:true}).click();
    await focusId('side-table-kettle');

    if (width === 390) {
      await page.keyboard.press('Enter');
      const biscuits = tea.getByRole('button',{name:'Share biscuits',exact:true});
      await page.waitForFunction(node => node.getAttribute('aria-disabled') !== 'true', await biscuits.elementHandle());
      await biscuits.focus();
      await page.keyboard.press('Enter');
      const sit = tea.getByRole('button',{name:'Sit with X',exact:true});
      await sit.focus();
      await page.keyboard.press('Enter');
      await tea.getByRole('button',{name:'Finish the moment',exact:true}).focus();
      await page.keyboard.press('Enter');
      await tea.getByText('Moments shared: 1',{exact:true}).waitFor();
      await page.waitForFunction(() => document.activeElement?.textContent === 'Back to room');
      await page.keyboard.press('Enter');
      await focusId('side-table-kettle');
      console.log('PASS 390px: keyboard-only biscuits flow saves one moment and returns to the kettle');
    }

    await button('More room actions').focus();
    await page.keyboard.press('Enter');
    await button('Play with X').focus();
    await page.keyboard.press('Enter');
    const xIsOnRug = await page.getByTestId('x-rug').isVisible();
    const challenge = button(xIsOnRug ? 'Challenge X on the rug' : 'Challenge X by his chair');
    await challenge.focus();
    await page.keyboard.press('Enter');
    const duel = page.getByRole('dialog', {name:'Rock, paper, scissors'});
    await duel.waitFor();
    const focusInDuel = () => duel.evaluate(node => node.contains(document.activeElement));
    assert.equal(await focusInDuel(), true, 'Opening a hand duel must focus its controls');
    for (const key of ['Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab']) {
      await page.keyboard.press(key);
      assert.equal(await focusInDuel(), true, 'Keyboard focus escaped the hand duel');
    }
    for(const label of ['‹ Back to room objects','Close hand duel','Choose rock','Choose paper','Choose scissors']){
      const target=duel.getByRole('button',{name:label,exact:true});
      const bounds=await target.boundingBox();
      assert.ok(bounds && bounds.width>=44 && bounds.height>=44,`${label} must be a physical 44px target`);
    }
    const playerHand=duel.getByTestId('player-duel-hand');
    const xHand=page.getByTestId('x-duel-hand');
    assert.equal(await playerHand.count(),0,'The chosen hand stays hidden before reveal');
    await button('Choose rock').focus();
    await page.keyboard.press('Enter');
    await button('Play another round').waitFor();
    await playerHand.waitFor({state:'visible'});
    await xHand.waitFor({state:'visible'});
    assert.equal(await playerHand.getAttribute('aria-label'),'You show rock');
    assert.match(await xHand.getAttribute('aria-label'),/^X shows (rock|paper|scissors)$/);
    const [playerBounds,xBounds]=await Promise.all([playerHand.boundingBox(),xHand.boundingBox()]);
    assert.ok(playerBounds && xBounds && playerBounds.y>xBounds.y+xBounds.height,
      'The player hand is in the foreground below X’s hand');
    assert.equal(await focusInDuel(), true, 'Focus must survive the round reveal');
    await button('Play another round').focus();
    await page.keyboard.press('Enter');
    await button('Choose rock').waitFor();
    assert.equal(await playerHand.count(),0,'A new round clears the player gesture');
    assert.equal(await xHand.count(),0,'A new round clears X’s gesture');
    console.log(`PASS ${width}px: both duel gestures reveal in place, clear for replay, and controls meet 44px`);
    await page.keyboard.press('Escape');
    await focusId('room-duel-opener');
    await page.keyboard.press('Enter');
    await button('Close hand duel').focus();
    await page.keyboard.press('Enter');
    await focusId('room-actions-toggle');

    const enterWithKeyboard=async control=>{
      await control.focus();
      await page.keyboard.press('Enter');
    };
    const openActivityMenu=async()=>{
      await enterWithKeyboard(button('More room actions'));
      await enterWithKeyboard(button('Play with X'));
    };
    const assertPhysicalSearchTarget=async name=>{
      const target=button(name);
      await target.waitFor();
      assert.equal(await target.evaluate(node=>{
        const rect=node.getBoundingClientRect();
        return node.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2));
      }),true,'The activity dock must leave the center of the world search target touchable');
    };
    const puzzle=page.getByRole('dialog',{name:'X’s puzzle box',exact:true});
    await openActivityMenu();
    await assertPhysicalSearchTarget('Search this side of the room');
    await enterWithKeyboard(button('Inspect the secret box on the shelf'));
    await puzzle.waitFor();
    // Back is available throughout the approach. Puzzle controls mount only
    // when their actual touch targets have reached full size.
    await button('Lift the brass latch').waitFor();
    assert.equal(await button('Drawer').count(),0,'The drawer stays outside the puzzle accessibility tree');
    for(const key of ['Tab','Tab','Tab','Tab','Tab','Tab','Tab','Shift+Tab']){
      await page.keyboard.press(key);
      assert.equal(await puzzle.evaluate(node=>node.contains(document.activeElement)),true,'Puzzle focus stays in the box');
    }
    await enterWithKeyboard(button('Read a clue on the lid'));
    await puzzle.getByText(/The moon is halfway/).waitFor();
    const latch=button('Lift the brass latch');
    const latchBounds=await latch.boundingBox();
    assert(latchBounds&&latchBounds.width>=44&&latchBounds.height>=44,'The latch is a physical 44px target');
    await enterWithKeyboard(latch);
    await puzzle.getByText('Still locked. The dials haven’t moved.',{exact:true}).waitFor();
    for(const id of ['puzzle-dial-1-0','puzzle-dial-1-1','puzzle-dial-3-0','puzzle-dial-3-1','puzzle-dial-3-2']){
      await enterWithKeyboard(puzzle.getByTestId(id));
    }
    await page.evaluate(stressFrames=>{
      window.puzzleHingeSamples=[];
      const scheduleFrame=window.requestAnimationFrame.bind(window);
      if(stressFrames){
        // Simulate a delayed app animation callback while measuring real browser geometry.
        // Scheduling the observations separately still enforces the original hinge deadline.
        window.requestAnimationFrame=callback=>scheduleFrame(time=>{
          if(document.querySelector('[data-testid="puzzle-lid-open"]')){
            setTimeout(()=>callback(performance.now()),600);
          }else callback(time);
        });
      }
      const onOpen=new MutationObserver((_,observer)=>{
        const box=document.querySelector('[data-testid="puzzle-lid-open"]');
        const hinge=box?.querySelector('[data-testid="puzzle-open-hinge"]');
        if(!hinge)return;
        observer.disconnect();
        const sample=()=>window.puzzleHingeSamples.push(
          hinge.getBoundingClientRect().height/box.getBoundingClientRect().height);
        sample();
        const end=performance.now()+420;
        const frame=()=>{
          sample();
          if(performance.now()<end)scheduleFrame(frame);
          else if(stressFrames)window.requestAnimationFrame=scheduleFrame;
        };
        scheduleFrame(frame);
      });
      onOpen.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['data-testid']});
    },width===390);
    const openArt='**/*puzzle-box-open*.png';
    let releaseArt;
    const artHeld=new Promise(resolve=>{releaseArt=resolve;});
    await page.route(openArt,async route=>{
      await artHeld;
      await route.continue();
    });
    try{
      const artRequest=page.waitForRequest(openArt);
      await enterWithKeyboard(latch);
      await artRequest;
      // Hold a cold asset longer than the 380ms hinge animation. The real
      // folded box stays in place until both open pieces can be painted.
      await page.waitForTimeout(500);
      assert.equal(await puzzle.getByTestId('puzzle-lid-shut').isVisible(),true,
        'The closed box remains visible while its opening art loads');
      assert.equal(await puzzle.getByTestId('puzzle-lid-open').count(),0,
        'The opening animation cannot start with missing art');
    }finally{
      releaseArt();
    }
    await puzzle.getByTestId('puzzle-lid-open').waitFor();
    await puzzle.getByRole('img',{name:'Opened puzzle box with a brass star',exact:true}).waitFor();
    await page.unroute(openArt);
    await page.waitForFunction(()=>{
      const samples=window.puzzleHingeSamples??[];
      return samples.some(height=>height>.46);
    });
    const hingeSamples=await page.evaluate(()=>window.puzzleHingeSamples);
    if(width===430){
      assert.ok(hingeSamples.every(height=>height>.46),'Reduced motion starts with the hinge fully open');
    }else{
      assert.ok(hingeSamples[0]<.22,'The lid starts folded at the hinge');
    }
    await puzzle.getByText('A brass star. Saved in Keepsakes.',{exact:true}).waitFor();
    await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='‹ Back to room objects');
    await page.keyboard.press('Escape');
    await focusId('room-puzzle-opener');
    await page.keyboard.press('Enter');
    await puzzle.getByTestId('puzzle-lid-open').waitFor();
    await page.keyboard.press('Escape');
    await focusId('room-puzzle-opener');
    await enterWithKeyboard(button('✕'));
    await enterWithKeyboard(button('Cupboard ›'));
    await focusId('room-crossing-back');
    await openActivityMenu();
    await enterWithKeyboard(button('Inspect the secret box in the cupboard'));
    await puzzle.getByTestId('puzzle-lid-open').waitFor();
    assert.equal(await button('‹ Chair').count(),0,'Cupboard navigation stays outside the puzzle accessibility tree');
    assert.equal(await puzzle.evaluate(node=>node.contains(document.activeElement)),true);
    await page.keyboard.press('Escape');
    await focusId('room-puzzle-opener');
    console.log(`PASS ${width}px: puzzle focus, clue, failed latch, exact solution and shared cupboard prize`);

    const hunt=page.getByRole('dialog',{name:'Search for secrets in X’s room',exact:true});
    await assertPhysicalSearchTarget('Search the cupboard side');
    await enterWithKeyboard(button('Search the cupboard side'));
    await hunt.waitFor();
    const inHunt=()=>hunt.evaluate(node=>node.contains(document.activeElement));
    assert.equal(await button('‹ Chair').count(),0,'Cupboard controls stay outside the hunt');
    for(const key of ['Tab','Tab','Tab','Tab','Tab','Shift+Tab']){
      await page.keyboard.press(key);
      assert.equal(await inHunt(),true,'Hunt focus must stay within the active room search');
    }
    const wardrobe=hunt.getByRole('button',{name:'Search the wardrobe',exact:true});
    const wardrobeBefore=await wardrobe.boundingBox();
    await page.evaluate(()=>{
      window.wardrobeRevealOpacity=[];
      const observer=new MutationObserver(()=>{
        const art=document.querySelector('[data-testid="hunt-clue-art-wardrobe"]');
        if(!art)return;
        const opacity=Number(getComputedStyle(art).opacity);
        window.wardrobeRevealOpacity.push(opacity);
        if(opacity===1&&window.wardrobeRevealOpacity.length>1)observer.disconnect();
      });
      observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['style']});
    });
    await enterWithKeyboard(wardrobe);
    await hunt.getByTestId('hunt-clue-art-wardrobe').waitFor();
    const wardrobeAfter=await wardrobe.boundingBox();
    assert.deepEqual(wardrobeAfter,wardrobeBefore,'The reveal keeps the physical search target in place');
    await page.waitForFunction(()=>{
      const clue=document.querySelector('[data-testid="hunt-clue-art-wardrobe"]');
      return clue&&getComputedStyle(clue).opacity==='1'&&window.wardrobeRevealOpacity.length>0;
    });
    const wardrobeOpacity=await page.evaluate(()=>window.wardrobeRevealOpacity);
    if(width===430){
      assert.ok(wardrobeOpacity.every(value=>value===1),'Reduced motion reveals the clue immediately');
    }else{
      assert.ok(wardrobeOpacity.some(value=>value<.9),'The clue visibly fades in on its own prop');
    }
    await enterWithKeyboard(hunt.getByRole('button',{name:'Search the stool and blanket',exact:true}));
    await hunt.getByText('2 / 5 secrets',{exact:true}).waitFor();
    await enterWithKeyboard(hunt.getByRole('button',{name:'‹ Search chair side',exact:true}));
    await hunt.getByRole('button',{name:'Search the desk',exact:true}).waitFor({timeout:16000});
    assert.equal(await inHunt(),true,'Crossing restores focus inside the next half of the hunt');
    assert.equal(await button('Drawer').count(),0,'Chair controls stay outside the hunt');
    await hunt.getByText('2 / 5 secrets',{exact:true}).waitFor();
    const physicalClue=hunt.getByTestId('room-found-puzzle-clue');
    assert.equal(await physicalClue.count(),0,'Puzzle clues appear only after inspecting their physical object');
    for(const [name,source,hint] of [
      ['Search the desk','Open notebook on the desk','The beginning of the page is still blank.'],
      ['Search the rainy window','Etching on the window','The moon is halfway through its cycle.'],
      ['Search the bookshelf','Paper tucked between the books','Look for the small bright star with four points.'],
    ]){
      await enterWithKeyboard(hunt.getByRole('button',{name,exact:true}));
      await physicalClue.getByText(`Puzzle clue · ${source}`,{exact:true}).waitFor();
      await physicalClue.getByText(hint,{exact:true}).waitFor();
      assert.equal(await physicalClue.count(),1,'Only the current physical clue is shown');
    }
    await hunt.getByText('5 / 5 secrets',{exact:true}).waitFor();
    await hunt.getByText('Every secret found. Room Explorer is in Keepsakes.',{exact:true}).waitFor();
    await page.keyboard.press('Escape');
    await focusId('room-hunt-opener');
    await page.keyboard.press('Enter');
    await hunt.getByText('5 / 5 secrets',{exact:true}).waitFor();
    assert.equal(await physicalClue.count(),0,'Reopening leaves the puzzle hint hidden until an object is inspected');
    await enterWithKeyboard(hunt.getByRole('button',{name:'Search the bookshelf',exact:true}));
    await physicalClue.getByText('Look for the small bright star with four points.',{exact:true}).waitFor();
    await hunt.getByText('5 / 5 secrets',{exact:true}).waitFor();
    await page.keyboard.press('Escape');
    await focusId('room-hunt-opener');
    console.log(`PASS ${width}px: keyboard hunt contains focus, crosses rooms, discovers all five and restores the opener`);

    if(width===390||width===430){
      await enterWithKeyboard(button('Hide and seek with X'));
      const hideSeek=page.getByRole('dialog',{name:'Hide and seek with X',exact:true});
      await hideSeek.waitFor();
      await page.waitForFunction(()=>document.activeElement?.closest('[data-testid="room-hide-seek"]'));
      assert.equal(await button('Drawer').count(),0,'Room furniture controls stay out of the hide-and-seek focus order');
      await enterWithKeyboard(hideSeek.getByRole('button',{name:'Hide, X',exact:true}));
      const markers=hideSeek.getByRole('button',{name:/^Look behind the /});
      await markers.first().waitFor();
      await page.waitForFunction(()=>document.activeElement?.closest('[data-testid="room-hide-seek"]'));
      for(const key of ['Tab','Tab','Tab','Tab','Shift+Tab']){
        await page.keyboard.press(key);
        assert.equal(await hideSeek.evaluate(node=>node.contains(document.activeElement)),true,
          'Keyboard focus stays inside the world search');
      }
      const found=hideSeek.getByText('1 round found',{exact:true});
      // The target is chosen by the game. Search each remaining physical
      // prop until X appears, without replacing randomness or calling game state.
      for(let i=0;i<3;i++){
        if(await markers.count()===0)break;
        const marker=markers.and(page.locator(':not([aria-disabled="true"]):not(:disabled)')).first();
        const id=await marker.getAttribute('data-testid');
        await enterWithKeyboard(marker);
        await page.waitForFunction(id=>{
          const control=document.querySelector(`[data-testid="${id}"]`);
          return !control || control.matches('[aria-disabled="true"], :disabled');
        },id);
      }
      await found.waitFor();
      assert.equal(await hideSeek.getByTestId('hide-seek-actor').count(),1,'Only one X appears during play');
      await page.keyboard.press('Escape');
      await hideSeek.waitFor({state:'detached'});
      await focusId('room-actions-toggle');
      console.log(`PASS ${width}px: keyboard hide-and-seek follows animated phases and returns to room actions`);
    }

    if(width===390||width===430){
      await openActivityMenu();
      await enterWithKeyboard(button('Watch for falling stars'));
      const stars=page.getByRole('dialog',{name:'Catch falling stars inside X’s room',exact:true});
      await stars.waitFor();
      assert.equal(await button('Drawer').count(),0,'Background room controls stay out of the star round');
      await enterWithKeyboard(stars.getByRole('button',{name:'Start catching',exact:true}));
      await stars.getByRole('button',{name:'Catch glowing star',exact:true}).waitFor();
      await stars.getByRole('button',{name:'Stop round',exact:true}).focus();
      await page.keyboard.down('c');
      await page.keyboard.down('c');
      await page.keyboard.up('c');
      await stars.getByText('Caught 1',{exact:true}).waitFor();
      await page.keyboard.press('Escape');
      await stars.getByRole('button',{name:'Play again',exact:true}).waitFor();
      await stars.getByText('Best 1',{exact:true}).waitFor();
      await page.keyboard.press('Escape');
      await focusId('room-stars-opener');
      await page.keyboard.press('Enter');
      await stars.getByText('Best 1',{exact:true}).waitFor();
      await page.keyboard.press('Escape');
      await focusId('room-stars-opener');
      console.log(`PASS ${width}px: keyboard stars score once, stop safely, restore focus and reload best`);

      await enterWithKeyboard(button('Draw on the rainy window'));
      const rain=page.getByRole('dialog',{name:"Draw on X's rainy window",exact:true});
      const glass=rain.getByTestId('room-rain-window-glass');
      await rain.getByText('Trace the mist on the glass.',{exact:true}).waitFor();
      assert.equal(await button('Drawer').count(),0,'Room controls stay outside the window dialog');
      await enterWithKeyboard(rain.getByRole('button',{name:'Zoom window',exact:true}));
      await rain.getByTestId('rain-illustrated-frame').waitFor();
      await enterWithKeyboard(glass);
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Escape');
      await rain.getByTestId('rain-illustrated-frame').waitFor();
      await rain.getByText('Trace the mist on the glass.',{exact:true}).waitFor();
      await enterWithKeyboard(glass);
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('Enter');
      await rain.getByText('1 stroke kept',{exact:true}).waitFor();
      await enterWithKeyboard(rain.getByRole('button',{name:'Clear',exact:true}));
      await rain.getByRole('button',{name:'Confirm clear',exact:true}).waitFor();
      await page.keyboard.press('Escape');
      await rain.getByRole('button',{name:'Clear',exact:true}).waitFor();
      await rain.getByText('1 stroke kept',{exact:true}).waitFor();
      await page.keyboard.press('Escape');
      await rain.getByTestId('rain-illustrated-frame').waitFor({state:'detached'});
      await page.keyboard.press('Escape');
      await focusId('room-rain-opener');
      await page.keyboard.press('Enter');
      await rain.getByText('1 stroke kept',{exact:true}).waitFor();
      await page.keyboard.press('Escape');
      await focusId('room-rain-opener');
      console.log(`PASS ${width}px: rainy-window Escape cancels trace and clear, leaves zoom, restores focus and keeps saved art`);
    }

    console.log(`PASS ${width}px: cupboard crossing restores focus, hidden stops excluded, drawer, shelf, airplane, tea and hand duel return focus`);
  } finally {
    await context.close();
  }
}

async function retryMissingRoomArt(browser) {
  const context = await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
  const page = await context.newPage();
  const asset = '**/*x-room-crossing-furniture*.webp';
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  const failOnce = async route => { await pending; await route.abort(); };
  try {
    await page.route(asset, failOnce);
    await page.goto(process.env.LIFEQUEST_QA_URL ?? 'http://127.0.0.1:8765/');
    const cupboard = page.getByRole('button', {name:'Cupboard ›',exact:true});
    const stage = page.getByTestId('room-crossing-stage');
    await cupboard.focus();
    await page.keyboard.press('Enter');
    await stage.waitFor({state:'attached'});
    assert.equal(await stage.evaluate(node => node.inert && getComputedStyle(node).opacity==='0'),true,
      'Partially loaded room must be invisible and excluded from keyboard focus');
    assert.equal(await page.getByTestId('room-chair-art').evaluate(node => {
      const image = node.matches('img') ? node : node.querySelector('img');
      return image?.complete && image.naturalWidth>0;
    }), true, 'Original chair art must remain painted');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(()=>!!document.activeElement?.closest('[aria-hidden=true]')),false);
    // The error should restore the original action when the user has not
    // moved focus to another visible control.
    release();
    await stage.waitFor({state:'detached'});
    await page.waitForFunction(()=>document.activeElement?.getAttribute('data-testid')==='room-crossing-open');
    await page.getByText('The other side didn’t load. Try again.', {exact:false}).waitFor();
    await page.unroute(asset, failOnce);
    await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.activeElement?.getAttribute('data-testid')==='room-crossing-back');
    await page.getByRole('button',{name:"Open X's cupboard doors",exact:true}).waitFor();
    console.log('PASS: failed cupboard art preserves chair, reports error, and retries via the restored keyboard control');
  } finally {
    release();
    await context.close();
  }
}

(async()=>{
  const browser = await chromium.launch({headless:true});
  try {
    for(const [width,height] of [[320,640],[360,780],[390,844],[430,900]]) {
      const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,
        reducedMotion:width===430?'reduce':'no-preference'});
      try {
        await page.clock.install();
        await page.goto(process.env.LIFEQUEST_QA_URL ?? 'http://127.0.0.1:8765/');
        await verifyNapReplay(page,width);
        await verifyMicReplay(page,width);
      } finally {
        await page.close();
      }
      await verify(browser,width,height);
    }
    await verifyDesktopPlane(browser);
    await retryMissingRoomArt(browser);
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
