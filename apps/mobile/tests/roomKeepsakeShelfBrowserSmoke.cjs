const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const url=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8765/';
const output=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-room-shots';
const key='@lifequest/room-activities/v1/offline-room-preview';
const earned={puzzle:{dials:[2,0,3],opened:true,attempts:1},
  hunt:{found:['ink-mark','rain-note','folded-page','loose-button','paper-moon'],finished:true},
  score:{wins:1,losses:0,draws:0},rounds:1,airplaneBest:60};
const items=[['brass-star','The brass star'],['first-win','First victory'],['room-explorer','Room explorer'],['paper-plane','Paper pilot']];

async function checkShelfSpacing(page) {
  const shelf = page.getByRole('dialog', {name:'Keepsake shelf', exact:true});
  const objects = [
    ['room-shelf-item-first-win', 'Inspect First victory'],
    ['room-shelf-item-brass-star', 'Inspect The brass star'],
    ['room-jar-art', 'Inspect paper star jar'],
    ['room-shelf-item-room-explorer', 'Inspect Room explorer'],
    ['room-shelf-item-paper-plane', 'Inspect Paper pilot'],
  ];
  let previous;
  for (const [id, label] of objects) {
    const art = await shelf.getByTestId(id).boundingBox();
    const target = shelf.getByRole('button', {name:label, exact:true});
    const hit = await target.boundingBox();
    assert(art && hit && hit.width >= 44 && hit.height >= 44, `${label} has a visible prop and 44px target`);
    if (previous) {
      assert(art.x > previous.art.x + previous.art.width, `${label} art clears ${previous.label}`);
      assert(hit.x >= previous.hit.x + previous.hit.width, `${label} touch area clears ${previous.label}`);
    }
    assert(await target.evaluate((element, {x,y}) => element.contains(document.elementFromPoint(x,y)), {
      x:art.x + art.width/2, y:art.y + art.height/2,
    }), `A finger on the painted center reaches ${label}`);
    previous = {art,hit,label};
  }
}

async function checkInspectionKeyboard(page) {
  const button = name => page.getByRole('button', {name, exact:true});
  const focused = target => target.evaluate(node => node === node.ownerDocument.activeElement);
  const back = button('Back to shelf');
  // The same keepsake is reachable from a physical prop and its fallback row.
  // Returning must restore the exact control that opened it.
  for (const label of ['View Paper pilot', 'Inspect Paper pilot']) {
    const opener = button(label);
    await opener.focus();
    await page.keyboard.press('Enter');
    await back.waitFor();
    assert(await focused(back), `Opening from ${label} puts focus on Back to shelf`);
    assert.equal(await button('View Paper pilot').count(), 0, 'The fallback row is hidden during inspection');
    assert.equal(await button('Inspect Paper pilot').count(), 0, 'The painted target is hidden during inspection');
    await page.keyboard.press(label.startsWith('View') ? 'Escape' : 'Enter');
    await opener.waitFor();
    assert(await focused(opener), `Returning restores ${label}`);
  }
}

async function playInTwoRooms(browser,width,height,reducedMotion) {
  const context=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,reducedMotion});
  const button=(page,name)=>page.getByRole('button',{name,exact:typeof name==='string'});
  const stored=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
  const openRoom=async page=>{
    await page.goto(url);
    await button(page,'More room actions').tap();
    await button(page,'Play with X').tap();
  };
  const waitForSave=(page,expected,timeout=8000)=>page.waitForFunction(({key,expected})=>{
    const state=JSON.parse(localStorage.getItem(key)||'null');
    return state&&Object.entries(expected).every(([field,value])=>state[field]===value);
  },{key,expected},{timeout});
  try {
    const first=await context.newPage();
    const second=await context.newPage();
    await Promise.all([openRoom(first),openRoom(second)]);
    for(const page of [first,second]){
      await button(page,'Inspect the secret box on the shelf').tap();
      await button(page,'Lift the brass latch').waitFor();
    }

    await button(first,/^Rotate puzzle dial 1:/).tap();
    await button(first,/^Rotate puzzle dial 1:/).tap();
    await button(first,/^Rotate puzzle dial 3:/).tap();
    await button(first,/^Rotate puzzle dial 3:/).tap();
    await button(first,/^Rotate puzzle dial 3:/).tap();
    await button(first,'Lift the brass latch').tap();
    await first.getByText('A brass star. Saved in Keepsakes.',{exact:true}).waitFor();
    await first.waitForFunction(key=>JSON.parse(localStorage.getItem(key)||'null')?.puzzle.opened,key);
    const solved=(await stored(first)).puzzle;
    await button(second,/^Rotate puzzle dial 1:/).tap();

    for(const page of [first,second]){
      await button(page,'‹ Back to room objects').tap();
      await button(page,'Challenge X by his chair').tap();
      await button(page,'Choose rock').waitFor();
    }
    await Promise.all([button(first,'Choose rock').tap(),button(second,'Choose paper').tap()]);
    await Promise.all([button(first,'Play another round').waitFor(),button(second,'Play another round').waitFor()]);
    await first.waitForFunction(key=>JSON.parse(localStorage.getItem(key)||'null')?.rounds>=1,key);
    const settled=await stored(first);
    assert.deepEqual(settled.puzzle,solved,'A stale dial must never remove the earned brass star');
    await waitForSave(first,{rounds:2});
    const final=await stored(first);
    assert.equal(Object.values(final.score).reduce((sum,count)=>sum+count,0),2,'Each played round contributes exactly one result');
    assert.equal(Object.values(final.score).filter(n=>n===1).length,2,'Both different results survive');
    await second.reload();
    await button(second,'Keepsakes').tap();
    await second.getByTestId('room-shelf-item-brass-star').waitFor();
    assert.deepEqual(await stored(second),final,'Reopening the shelf preserves exact game progress');
    console.log(width+' px: solved puzzle and both real duel results survive concurrent rooms and reload');
  } finally {
    await context.close();
  }
}

async function recoverPuzzleSave(browser,width,height){
  const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:width===390?'no-preference':'reduce'});
  const prior={...earned,puzzle:{dials:[2,0,2],opened:false,attempts:3},airplaneBest:35};
  await context.addInitScript(({key,prior})=>{
    if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(prior));
  },{key,prior});
  try {
    const page=await context.newPage();
    const button=name=>page.getByRole('button',{name,exact:typeof name==='string'});
    const saved=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
    const done=page.getByText('A brass star. Saved in Keepsakes.',{exact:true});
    await page.goto(url);
    await button('More room actions').tap();
    await button('Play with X').tap();
    await button('Inspect the secret box on the shelf').tap();
    await button('Lift the brass latch').waitFor();
    await page.evaluate(key=>{
      const write=Storage.prototype.setItem;
      Storage.prototype.setItem=function(name,value){
        if(name===key)throw Error('Simulated device storage interruption');
        return write.call(this,name,value);
      };
      window.restoreRoomGameWrites=()=>{Storage.prototype.setItem=write;};
    },key);
    await button(/^Rotate puzzle dial 3:/).tap();
    await page.getByText('Unable to save game progress.',{exact:true}).waitFor();
    await button('Lift the brass latch').tap();
    await page.getByTestId('puzzle-lid-open').waitFor();
    assert.equal(await done.count(),0,'An opened lid does not claim an uncommitted prize');
    assert.deepEqual(await saved(),prior,'Refused writes preserve the original progress bytes');
    const retry=button('Retry saving game progress');
    await retry.waitFor({timeout:5000});
    await page.evaluate(()=>window.restoreRoomGameWrites());
    const peer=await context.newPage();
    await peer.goto(url);
    const lock='lifequest:'+key;
    await peer.evaluate(({key,lock})=>new Promise(ready=>{
      void navigator.locks.request(lock,()=>new Promise(resolve=>{
        const latest=JSON.parse(localStorage.getItem(key));
        localStorage.setItem(key,JSON.stringify({...latest,airplaneBest:72}));
        window.releaseRoomGameLock=resolve;
        ready();
      }));
    }),{key,lock});
    if(width===390){await retry.focus();await page.keyboard.press('Enter');}
    else await retry.tap();
    await page.waitForFunction(async lock=>(await navigator.locks.query()).pending.some(entry=>entry.name===lock),lock);
    await page.getByText('A brass star. Saving to Keepsakes…',{exact:true}).waitFor();
    assert.equal(await done.count(),0);
    assert.equal((await saved()).puzzle.opened,false);
    await peer.evaluate(()=>window.releaseRoomGameLock());
    await done.waitFor();
    const committed={...prior,puzzle:{dials:[2,0,3],opened:true,attempts:4},airplaneBest:72};
    assert.deepEqual(await saved(),committed,'Retry commits exactly one puzzle attempt alongside peer progress');
    await page.reload();
    await button('Keepsakes').tap();
    await page.getByTestId('room-shelf-item-brass-star').waitFor();
    assert.deepEqual(await saved(),committed);
    console.log(`PASS: ${width}px failed puzzle write, one true retry, preserved peer progress and physical prize after reload`);
  } finally {
    await context.close();
  }
}

(async()=>{
  fs.mkdirSync(output,{recursive:true});
  const browser=await chromium.launch({headless:true});
  try{
    for(const [width,height] of [[320,640],[390,844],[430,900]])await recoverPuzzleSave(browser,width,height);
    for(const [width,height] of [[360,780],[390,844],[430,900]])
      await playInTwoRooms(browser,width,height,width===390?'no-preference':'reduce');
    for(const [width,height] of [[320,640],[360,780],[390,844],[430,900]]){
      const context=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,reducedMotion:width===430?'reduce':'no-preference'});
      try{
        const page=await context.newPage(), errors=[];
        page.on('pageerror',e=>errors.push(e.message));
        await page.goto(url);
        const shelf=page.getByRole('button',{name:'Keepsakes',exact:true});
        await shelf.tap();
        await page.getByRole('heading',{name:'Keepsake shelf',exact:true}).waitFor();
        for(const [id] of items)assert.equal(await page.getByTestId('room-shelf-item-'+id).count(),0,'Unowned items are not drawn');
        await page.getByRole('button',{name:'Back to room',exact:true}).tap();
        await page.evaluate(({key,earned})=>localStorage.setItem(key,JSON.stringify(earned)),{key,earned});
        await page.reload();
        await shelf.waitFor();
        await page.getByTestId('room-shelf-item-brass-star').waitFor();
        await shelf.tap();
        await page.getByRole('heading',{name:'Keepsake shelf',exact:true}).waitFor();
        await page.screenshot({path:path.join(output,width+'-physical-keepsake-shelf.png')});
        await checkShelfSpacing(page);
        await checkInspectionKeyboard(page);
        const closeUp = page.getByRole('dialog', {name:'Keepsake shelf', exact:true});
        const jar = await closeUp.getByTestId('room-jar-art').boundingBox();
        await page.touchscreen.tap(jar.x + jar.width/2, jar.y + jar.height/2);
        await page.getByText('Empty for now. Fold one with X and keep it here.', {exact:true}).waitFor();
        await page.getByRole('button',{name:'Back to shelf',exact:true}).tap();
        for(const [id,title] of items){
          const prop=page.getByTestId('room-shelf-item-'+id);
          await prop.waitFor();
          assert.equal(await prop.count(),1,'One physical item for each earned memory');
          const target=page.getByRole('button',{name:'Inspect '+title,exact:true});
          const box=await target.boundingBox();
          assert(box&&box.width>=44&&box.height>=44,'Inspectable object has a phone-sized target');
          await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
          await page.getByText(title,{exact:true}).waitFor();
          await page.getByRole('button',{name:'Back to shelf',exact:true}).tap();
        }
        assert.deepEqual(JSON.parse(await page.evaluate(key=>localStorage.getItem(key),key)),earned,'Inspecting never changes ownership or progress');
        await page.reload();await shelf.tap();
        await page.getByTestId('room-shelf-item-paper-plane').waitFor();
        if(width===390){
          // A damaged existing save must not look like a brand-new collection
          // or be overwritten by a subsequent attempt to start a room game.
          const broken='{"puzzle":null,"unrecoverable":true}';
          await page.evaluate(({key,broken})=>localStorage.setItem(key,broken),{key,broken});
          await page.reload();await shelf.tap();
          await page.getByText('Could not read saved room keepsakes.',{exact:true}).waitFor();
          await page.getByRole('button',{name:'Retry collection',exact:true}).tap();
          await page.getByRole('button',{name:'Back to room',exact:true}).tap();
          await page.getByRole('button',{name:'More room actions',exact:true}).tap();
          await page.getByRole('button',{name:'Play with X',exact:true}).tap();
          const retry=page.getByRole('button',{name:'Retry saved memories',exact:true});
          await retry.waitFor();await retry.tap();await retry.waitFor();
          assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),broken,'Existing damaged bytes remain untouched');
          console.log('390px: damaged progress is surfaced and preserved across retry');
        }
        assert.deepEqual(errors,[]);
        console.log(width+'×'+height+': physical shelf opens all four earned props, preserves ownership after reload');
      }finally{await context.close();}
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
