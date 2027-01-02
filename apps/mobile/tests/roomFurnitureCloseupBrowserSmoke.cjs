// Verify the painted props themselves are the targets at compact phone widths.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');

const url = process.env.LIFEQUEST_QA_URL || 'http://127.0.0.1:8765/';
const screenshots=process.env.LIFEQUEST_QA_SHOTS;
if(screenshots)fs.mkdirSync(screenshots,{recursive:true});

async function tapArtCenter(page, target) {
  const box = await target.boundingBox();
  assert.ok(box && box.width >= 44 && box.height >= 44, 'Touch target should be at least 44×44');
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
}

async function checkLetterEnvelope(page, label, touchBottom) {
  const target = page.getByRole('button',{name:'Inspect the future-letter envelope',exact:true});
  // Measure containment and the actual hit in one layout. Rotation may
  // land between separate protocol reads even while layout observers are held.
  const geometry = await target.evaluate(node=>{
    const hit=node.getBoundingClientRect();
    const painted=node.querySelector('[data-testid="room-drawer-letter-art"]')?.getBoundingClientRect();
    if(!painted)return null;
    const x=hit.x+hit.width/2;
    const lowerEdge=hit.bottom-2;
    return {
      width:hit.width,height:hit.height,
      containsArt:painted.left>=hit.left && painted.right<=hit.right &&
        painted.top>=hit.top && painted.bottom<=hit.bottom,
      lowerEdgeHitsTarget:node.contains(document.elementFromPoint(x,lowerEdge)),
      x,lowerEdge,paintedTouchY:painted.top+2,
    };
  });
  assert(geometry && geometry.width>=44 && geometry.height>=44,`${label} has a 44×44 envelope target`);
  assert(geometry.containsArt,`${label} painted envelope must fit within its target`);
  assert(geometry.lowerEdgeHitsTarget,`${label} lower edge must remain touchable above the drawer information`);
  await page.touchscreen.tap(geometry.x,touchBottom ? geometry.lowerEdge : geometry.paintedTouchY);
  await page.getByRole('dialog',{name:'Letters to future you'}).waitFor();
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>document.activeElement?.getAttribute('data-testid')==='room-drawer-letters');
}

async function checkAdjacentControls(page) {
  const controls = [
    page.getByRole('button', {name:/^Candle,/}),
    page.getByRole('button', {name:'Read book',exact:true}),
    page.getByRole('button', {name:"Fold paper airplane on X's desk",exact:true}),
  ];
  let previousRight = 0;
  for (const control of controls) {
    await control.waitFor();
    const box = await control.boundingBox();
    const label = await control.getAttribute('aria-label');
    assert.ok(box && box.width >= 44 && box.height >= 44, label + ' touch target is smaller than 44×44');
    assert.ok(box.x >= previousRight - 0.05, label + ' overlaps the adjacent room control');
    previousRight = box.x + box.width;
  }
  const plane = await controls[2].boundingBox();
  const desk = await page.getByRole('button', {name:'Desk',exact:true}).boundingBox();
  assert.ok(desk && plane.y + plane.height <= desk.y + 0.05, 'Paper and desk must have distinct tap targets');
  const candle = controls[0];
  const box = await candle.boundingBox();
  // This lower-right region was covered by Read book. Tap it like a player.
  await page.touchscreen.tap(box.x + box.width - 3, box.y + box.height - 4);
  await page.getByTestId('room-candle-unlit').waitFor();
}

async function checkFurniture(browser, width, height) {
  const context = await browser.newContext({ viewport: {width,height}, hasTouch:true, isMobile:true,
    reducedMotion:width===430 ? 'reduce' : 'no-preference' });
  await context.addInitScript(()=>{
    const NativeResizeObserver = window.ResizeObserver;
    window.ResizeObserver = class extends NativeResizeObserver {
      constructor(callback) {
        super((entries,observer)=>{
          if(window.holdDrawerLayout) window.resumeDrawerLayout.push(()=>callback(entries,observer));
          else callback(entries,observer);
        });
      }
    };
    window.resumeDrawerLayout = [];
  });
  const page = await context.newPage();
  const button = name => page.getByRole('button', {name,exact:true});
  const note = button('Inspect note in the drawer: When the room gets quiet');
  const drawerArt = page.getByTestId('room-drawer-open-art');
  const loadedArt = testId => page.waitForFunction(id => {
    const image=document.querySelector(`[data-testid="${id}"] img`);
    return image?.complete && image.naturalWidth>0;
  },testId);
  const artSource = async () => {
    await loadedArt('room-drawer-open-art');
    return drawerArt.locator('img').getAttribute('src');
  };
  const speech = page.getByTestId('cupboard-room-speech');
  try {
    await page.goto(url);
    await checkAdjacentControls(page);
    await button('Drawer').tap();
    await page.getByRole('heading',{name:'The drawer'}).waitFor();
    await drawerArt.waitFor();
    const emptyGeometry = await artSource();
    assert.equal(await drawerArt.evaluate(e=>getComputedStyle(e).imageRendering),'pixelated','Drawers use crisp pixel-art scaling');
    assert.equal(await note.count(),0);
    await button('Back to room').tap();
    await button('Pick up the folded note').tap();
    await button('Return unread').tap();
    await button('Drawer').tap();
    assert.equal(await artSource(),emptyGeometry,'Empty and filled drawers use identical open geometry');
    const noteArt=page.getByTestId('room-drawer-note-art');
    await loadedArt('room-drawer-note-art');
    const canvas=await noteArt.boundingBox();
    assert.ok(canvas);
    const envelope={x:canvas.x+canvas.width*((63+102)/2)/195,y:canvas.y+canvas.height*((166+183)/2)/400};
    const target=await note.boundingBox();
    assert.ok(target && target.height>=44 && target.width>=44 && envelope.x>=target.x && envelope.x<=target.x+target.width &&
      envelope.y>=target.y && envelope.y<=target.y+target.height, 'The painted envelope center must be inside its touch target');
    if(screenshots)await page.screenshot({path:path.join(screenshots,`${width}-drawer-geometry.png`)});
    await page.touchscreen.tap(envelope.x,envelope.y);
    const focusOn=id=>page.waitForFunction(id=>document.activeElement?.getAttribute('data-testid')===id,id);
    await focusOn('room-open-folded-note');
    await page.keyboard.press('Escape');
    await focusOn('room-drawer-note-opener');
    await page.keyboard.press('Enter');
    await focusOn('room-open-folded-note');
    await button('Open folded note').tap();
    await page.getByText(/I pretend not to notice when you come back/).waitFor();
    await focusOn('room-drawer-return');
    await button('Back to drawer').tap();
    await checkLetterEnvelope(page,`${width}px portrait`,false);
    // The native layout event can arrive after the viewport has already rotated.
    await page.evaluate(()=>{window.holdDrawerLayout=true;});
    await page.setViewportSize({width:height,height:width});
    await page.waitForFunction(expected=>window.innerHeight===expected,width);
    if(screenshots)await page.screenshot({path:path.join(screenshots,`${width}-drawer-landscape.png`)});
    await checkLetterEnvelope(page,`${width}px rotated`,true);
    await page.evaluate(()=>{
      window.holdDrawerLayout=false;
      window.resumeDrawerLayout.splice(0).forEach(deliver=>deliver());
    });
    await page.setViewportSize({width,height});
    await button('Back to room').tap();

    await button('Cupboard ›').tap();
    const open = button("Open X's cupboard doors");
    const coat = button('Old olive coat, free starter outfit');
    await open.focus();
    await page.keyboard.press('Enter');
    await coat.waitFor();
    assert.equal(await coat.evaluate(element=>element===document.activeElement),true,
      'Keyboard focus should move to the coat only once the opened cupboard shows it');
    await page.getByTestId('room-cupboard-open-art').waitFor();
    assert.equal(await page.getByTestId('room-cupboard-open-art').evaluate(e=>getComputedStyle(e).imageRendering),'pixelated','Cupboard frames use crisp pixel-art scaling');
    assert.equal(await page.getByText('Starter coat · Free',{exact:true}).count(),0,'No shop price printed into the scene');
    await tapArtCenter(page,coat);
    const wardrobe=page.getByRole('dialog',{name:'X’s cupboard wardrobe'});
    await wardrobe.getByText(/Free starter outfit/).waitFor();
    assert.equal(await wardrobe.getByRole('button',{name:/Try on/}).count(),1,'The cupboard shows only the earned inventory');
    await page.keyboard.press('Escape');
    await wardrobe.waitFor({state:'hidden'});
    await focusOn('room-cupboard-coat');
    for(const [name, response] of [
      ['Inspect folded scarf',/scarf/i],
      ['Inspect spare blanket',/Spare blanket/],
    ]){
      // Opening the doors can be a quiet action; only the inspection must respond.
      const before = await speech.count()?await speech.textContent():null;
      await tapArtCenter(page,button(name));
      await speech.waitFor({state:'visible'});
      await page.waitForFunction(({previous,pattern})=>{const value=document.querySelector('[data-testid="cupboard-room-speech"]')?.textContent;return !!value&&value!==previous&&new RegExp(pattern,'i').test(value);},{previous:before,pattern:response.source});
      assert.match(await speech.textContent(),response);
    }
    const close = await button('Close cupboard doors').boundingBox();
    assert.ok(close && close.y+close.height<height*.2,'Close action belongs in the room header');
    await button('Close cupboard doors').focus();
    await page.keyboard.press('Enter');
    await open.waitFor();
    assert.equal(await open.evaluate(element=>element===document.activeElement),true,
      'After closing, keyboard focus should return to the physical wardrobe');
    await page.keyboard.press('Enter');
    await coat.waitFor();
    await button('Close cupboard doors').tap();
    await open.waitFor();
    console.log(`PASS: ${width}×${height} separate candle, book and plane controls; drawer and cupboard objects`);
  }finally{
    await context.close();
  }
}
async function checkEarlierNotes(browser, width, height) {
  const context = await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true});
  const key = '@lifequest/room-notebook/v1/offline-room-preview';
  const saved = {lastEncounter:'2026-12-25',pages:[
    {id:'quiet-room',read:false},
    {id:'kept-place',read:true},
    {id:'rain',read:false},
  ]};
  await context.addInitScript(({key,saved})=>{
    if(localStorage.getItem(key)===null) localStorage.setItem(key,JSON.stringify(saved));
  },{key,saved});
  const page = await context.newPage();
  const button = name => page.getByRole('button',{name,exact:true});
  const read = () => page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
  const folded = button('Inspect earlier note: When the room gets quiet, folded');
  const opened = button('Inspect earlier note: A place kept, opened');
  const newest = button('Inspect note in the drawer: On a rainy day');
  try {
    await page.goto(url);
    await button('Drawer').tap();
    await folded.waitFor({timeout:5000});
    assert.equal(await newest.count(),1,'The newest note still has a physical drawer target');
    assert.equal(await page.getByText(/I left a bookmark right here/).count(),0,'The overview shows titles without revealing note text');
    assert.deepEqual(await read(),saved);
    const row = await opened.boundingBox();
    assert.ok(row && row.width>=44 && row.height>=44,'The saved note row has a 44×44 touch target');
    if(screenshots)await page.screenshot({path:path.join(screenshots,`${width}-drawer-earlier-notes.png`)});
    await opened.tap();
    await page.getByText(/I left a bookmark right here/).waitFor();
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>document.activeElement?.getAttribute('data-testid')==='room-drawer-history-kept-place');
    assert.deepEqual(await read(),saved,'Viewing a previously opened note leaves its saved bytes alone');
    await folded.focus();
    await page.keyboard.press('Enter');
    await button('Open folded note').waitFor();
    assert.equal(await page.getByText(/I pretend not to notice when you come back/).count(),0);
    assert.deepEqual(await read(),saved,'Inspecting a folded note does not open it');
    await button('Open folded note').tap();
    await page.getByText(/I pretend not to notice when you come back/).waitFor();
    await button('Back to drawer').tap();
    await page.waitForFunction(()=>document.activeElement?.getAttribute('data-testid')==='room-drawer-history-quiet-room');
    const updated={...saved,pages:saved.pages.map(note=>note.id==='quiet-room'?{...note,read:true}:note)};
    assert.deepEqual(await read(),updated,'Only the exact explicitly opened note is changed');
    await page.reload();
    await button('Drawer').tap();
    await button('Inspect earlier note: When the room gets quiet, opened').waitFor();
    await newest.tap();
    await button('Open folded note').waitFor();
    assert.deepEqual(await read(),updated,'The latest physical note remains folded after reload');
    console.log(`PASS: ${width}×${height} exact earlier notes, folded privacy, focus return and reload`);
  } finally {
    await context.close();
  }
}

async function checkNoteReadingInLandscape(browser) {
  const context = await browser.newContext({viewport:{width:640,height:320},hasTouch:true,isMobile:true});
  await context.addInitScript(()=>{
    localStorage.setItem('@lifequest/room-notebook/v1/offline-room-preview',JSON.stringify({
      lastEncounter:'2026-12-25',pages:[
        {id:'quiet-room',read:true},{id:'kept-place',read:true},{id:'rain',read:false},
      ],
    }));
  });
  const page = await context.newPage();
  const button = name => page.getByRole('button',{name,exact:true});
  try {
    await page.goto(url);
    await button('Drawer').tap();
    await button('Inspect earlier note: When the room gets quiet, opened').tap();
    const back=button('Back to drawer');
    const note=page.getByText(/I pretend not to notice when you come back/);
    await note.waitFor();
    await page.waitForFunction(()=>document.activeElement?.getAttribute('data-testid')==='room-drawer-return');
    assert(await note.evaluate(node=>{
      const bounds=node.getBoundingClientRect();
      const x=bounds.x+bounds.width/2;
      return [bounds.top+2,bounds.bottom-2].every(y=>node.contains(document.elementFromPoint(x,y)));
    }),'Landscape must visibly show the opened note text when the Back button gets keyboard focus');
    await page.getByRole('heading',{name:'When the room gets quiet',exact:true}).waitFor();
    if(screenshots)await page.screenshot({path:path.join(screenshots,'320-rotated-readable-saved-note.png')});
    await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.activeElement?.getAttribute('data-testid')==='room-drawer-history-quiet-room');
    assert.equal(await back.count(),0);
    await checkLetterEnvelope(page,'Landscape with earlier saved notes',true);
    console.log('PASS: 640×320 previously opened note remains readable on focused Back, then exact note and envelope receive focus');
  } finally {
    await context.close();
  }
}

async function checkRecycleBin(browser,width,height) {
  const context = await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true});
  const page = await context.newPage();
  const opener=page.getByRole('button',{name:'Inspect X’s recycle bin',exact:true});
  const panel=page.getByRole('dialog',{name:'Recycle bin',exact:true});
  const empty=panel.getByText(/The basket is empty/);
  const scrap=panel.getByRole('button',{name:'Crossed-out draft',exact:true});
  const quote=panel.getByText(/I didn’t notice you were gone/);
  const back=page.getByRole('button',{name:'Back to room',exact:true});
  const button=name=>page.getByRole('button',{name,exact:true});
  const key='@lifequest/room-notebook/v1/offline-room-preview';
  const bytes=()=>page.evaluate(key=>localStorage.getItem(key),key);

  async function enter(){
    await opener.waitFor();
    const tap=await opener.evaluate(node=>{
      const hit=node.getBoundingClientRect();
      const art=node.ownerDocument.querySelector('[data-testid="room-recycle-bin-art"]').getBoundingClientRect();
      const x=art.x+art.width/2,y=art.y+art.height/2;
      return {x,y,width:hit.width,height:hit.height,matched:node.contains(document.elementFromPoint(x,y))};
    });
    assert.ok(tap.width>=44 && tap.height>=44 && tap.matched,'Painted basket is inside a distinct 44×44 touch target');
    await page.touchscreen.tap(tap.x,tap.y);
    await panel.waitFor();
    assert.equal(await page.getByRole('button',{name:'Drawer',exact:true}).count(),0,'Background room controls stay outside the close-up');
  }
  try {
    await page.goto(url);
    await enter();
    await empty.waitFor();
    assert.equal(await bytes(),null);
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>document.activeElement?.getAttribute('data-testid')==='room-recycle-bin-opener');
    await button('Pick up the folded note').tap();
    await button('Return unread').tap();
    await enter();
    await empty.waitFor();
    assert.equal(await scrap.count(),0,'A folded note does not expose its discarded draft');
    assert.equal(JSON.parse(await bytes()).pages[0].read,false);
    await back.tap();
    await button('Drawer').tap();
    await button('Inspect note in the drawer: When the room gets quiet').tap();
    await button('Open folded note').tap();
    await page.getByText(/I pretend not to notice when you come back/).waitFor();
    await back.tap();
    const opened=await bytes();
    assert.equal(JSON.parse(opened).pages[0].read,true);
    await enter();
    await scrap.waitFor();
    assert.equal(await quote.count(),0,'Draft text appears only on explicit inspection');
    await scrap.tap();
    await quote.waitFor();
    assert.equal(await scrap.getAttribute('aria-expanded'),'true');
    assert.equal(await bytes(),opened,'Reading a scrap makes no notebook writes');
    await scrap.tap();
    await quote.waitFor({state:'hidden'});
    assert.equal(await scrap.getAttribute('aria-expanded'),'false');
    await scrap.tap();
    await quote.waitFor();
    if(screenshots)await page.screenshot({path:path.join(screenshots,`${width}-recycle-bin.png`)});
    await page.reload();
    await enter();
    await scrap.tap();
    await quote.waitFor();
    assert.equal(await bytes(),opened);
    if(width===390){
      const other = new URL(url);
      other.searchParams.set('fixture','room-photos-other');
      await page.goto(other.href);
      await enter();
      await empty.waitFor();
      assert.equal(await scrap.count(),0,'The second owner cannot see the first owner’s scraps');
      assert.equal(await bytes(),opened);
    }
    console.log(`PASS: ${width}×${height} physical basket, folded note privacy, exact scrap, reload and keyboard return`);
  } finally {
    await context.close();
  }
}

async function checkNotebookRetry(browser,width,height) {
  const context=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true});
  const key='@lifequest/room-notebook/v1/offline-room-preview';
  const broken='{"lastEncounter":';
  const saved=JSON.stringify({lastEncounter:'2026-12-25',pages:[
    {id:'quiet-room',read:true},{id:'kept-place',read:false},
  ]});
  await context.addInitScript(({key,broken})=>{
    if(localStorage.getItem(key)===null)localStorage.setItem(key,broken);
  },{key,broken});
  const page=await context.newPage();
  const button=name=>page.getByRole('button',{name,exact:true});
  const error=page.getByText('Could not read saved notes.',{exact:true});
  const retry=button('Retry saved notes');
  const scrap=button('Crossed-out draft');
  const quote=page.getByText(/I didn’t notice you were gone/);
  const savedBytes=()=>page.evaluate(key=>localStorage.getItem(key),key);
  const replaceBytes=value=>page.evaluate(({key,value})=>localStorage.setItem(key,value),{key,value});
  try {
    await page.goto(url);
    await button('Drawer').tap();
    const drawer=page.getByRole('dialog',{name:'The drawer',exact:true});
    await drawer.waitFor();
    await retry.waitFor({timeout:5000});
    assert.equal(await drawer.getByText('Notes X puts away will stay here.').count(),0);
    assert.equal(await savedBytes(),broken);
    await retry.tap();
    await error.waitFor();
    assert.equal(await savedBytes(),broken,'Retry cannot replace invalid saved bytes');
    await replaceBytes(saved);
    await retry.focus();
    await page.keyboard.press('Enter');
    await button('Inspect earlier note: When the room gets quiet, opened').waitFor();
    await button('Inspect note in the drawer: A place kept').tap();
    await button('Open folded note').waitFor();
    assert.equal(await page.getByText(/I left a bookmark right here/).count(),0);
    assert.equal(await savedBytes(),saved,'Reading the notebook keeps recovered bytes and folded status');
    await button('Back to room').tap();
    await replaceBytes(broken);
    await page.reload();
    await button('Inspect X’s recycle bin').tap();
    const basket=page.getByRole('dialog',{name:'Recycle bin',exact:true});
    await basket.waitFor();
    await retry.waitFor();
    assert.equal(await basket.getByText(/The basket is empty/).count(),0);
    assert.equal(await scrap.count(),0);
    if(screenshots)await page.screenshot({path:path.join(screenshots,`${width}-notebook-retry.png`)});
    await replaceBytes(saved);
    await retry.tap();
    await scrap.waitFor();
    assert.equal(await button('Scrap with a bookmark sketch').count(),0);
    assert.equal(await quote.count(),0);
    await scrap.tap();
    await quote.waitFor();
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>document.activeElement?.getAttribute('data-testid')==='room-recycle-bin-opener');
    assert.equal(await savedBytes(),saved);
    console.log(`PASS: ${width}×${height} drawer and bin retry, exact bytes, folded privacy and physical focus return`);
  } finally {
    await context.close();
  }
}

(async()=>{
  const browser=await chromium.launch({headless:true});
  try{
    await checkNoteReadingInLandscape(browser);
    for(const [width,height] of [[320,640],[360,780],[390,844],[430,900]]) {
      await checkNotebookRetry(browser,width,height);
      await checkRecycleBin(browser,width,height);
      await checkEarlierNotes(browser,width,height);
      await checkFurniture(browser,width,height);
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
