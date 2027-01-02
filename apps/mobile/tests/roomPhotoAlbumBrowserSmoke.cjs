const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const {chromium}=require('playwright');
const url=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8765/';
const output=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-room-shots';
const key='@lifequest/room-photos/v1/offline-room-photo-review';
const fixture=name=>{const u=new URL(url);u.searchParams.set('fixture','room-photos-'+name);return u.href;};
const names=['Caught napping','Private rehearsal','Definitely not embarrassed'];
const ids=['nap','mic','caught'];

async function checkSharedAlbum(browser,width,height){
  const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true});
  try{
    const a=await context.newPage(),b=await context.newPage();
    const button=(page,name)=>page.getByRole('button',{name,exact:true});
    const album=page=>page.getByTestId('room-photo-album');
    async function open(page){
      await page.goto(fixture('earned'));
      const note=button(page,'Pick up the folded note');
      const drawer=button(page,'Drawer');
      await note.or(drawer).first().waitFor();
      if(await note.isVisible()){
        await note.tap();
        await button(page,'Return unread').tap();
      }
      await drawer.tap();
      await page.getByTestId('room-drawer-photo-packet').tap();
      await album(page).getByText('3 of 3 photos earned',{exact:true}).waitFor();
    }
    await open(a);
    await open(b);
    const read=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
    const lock='lifequest:'+key;
    const holdAlbum=()=>a.evaluate(lock=>new Promise(held=>{
      void navigator.locks.request(lock,()=>new Promise(release=>{
        window.releaseAlbumLock=release;
        held();
      }));
    }),lock);
    async function openTogether(first,second,previousViews){
      await holdAlbum();
      await button(a,'Inspect photo: '+first).tap();
      await button(b,'Inspect photo: '+second).tap();
      assert.deepEqual(new Set((await read(a)).viewed),new Set(previousViews),'Both opens wait for the shared album write lock');
      const pending=await a.evaluate(async lock=>{
        const deadline=performance.now()+5000;
        let count=0;
        while(performance.now()<deadline){
          count=(await navigator.locks.query()).pending.filter(item=>item.name===lock).length;
          if(count===2)return count;
          await new Promise(next=>setTimeout(next,50));
        }
        return count;
      },lock);
      assert.equal(pending,2,'Both already-tapped photos queued against the exact owner album');
      assert.deepEqual(new Set((await read(a)).viewed),new Set(previousViews));
      await a.evaluate(()=>window.releaseAlbumLock());
    }
    const packet=a.getByTestId('room-drawer-photo-packet');
    const back=button(a,'Back to drawer');
    const beforeCancel=await read(a);
    await holdAlbum();
    await button(a,'Inspect photo: '+names[0]).tap();
    await a.waitForFunction(async lock=>(await navigator.locks.query()).pending.some(entry=>entry.name===lock),lock);
    assert.equal(await back.isEnabled(),true,'A pending local photo read must leave Back available');
    await album(a).getByText('Opening photo…',{exact:true}).waitFor();
    if(width===390) await a.keyboard.press('Escape');
    else await back.tap();
    await packet.waitFor();
    await a.waitForFunction(async lock=>!(await navigator.locks.query()).pending.some(entry=>entry.name===lock),lock);
    await a.evaluate(()=>window.releaseAlbumLock());
    assert.deepEqual(await read(a),beforeCancel,'Leaving ends the queued inspection without a viewed receipt');
    await packet.tap();
    await album(a).getByText('3 of 3 photos earned',{exact:true}).waitFor();
    assert.equal(await album(a).getByTestId('room-photo-art-nap').count(),0,'An abandoned inspection cannot open after reentry');
    await openTogether(names[0],names[1],[]);
    for(const page of [a,b]){
      await album(page).getByText('X: “why did you see them?!”',{exact:true}).waitFor();
    }
    assert.deepEqual(new Set((await read(b)).viewed),new Set(['nap','mic']),'Both concurrent views survive');
    for(const page of [a,b])await button(page,'Return photo to album').tap();
    await openTogether(names[2],names[2],['nap','mic']);
    const firstLine='X: “why did you see them?!”',repeatLine='X: “again? really?”';
    await album(a).getByText(firstLine,{exact:true}).or(album(a).getByText(repeatLine,{exact:true})).waitFor();
    await album(b).getByText(firstLine,{exact:true}).or(album(b).getByText(repeatLine,{exact:true})).waitFor();
    assert.equal(await album(a).getByText(firstLine,{exact:true}).count()+await album(b).getByText(firstLine,{exact:true}).count(),1,'A concurrently opened photo gets one first-view reaction');
    assert.deepEqual(new Set((await read(b)).viewed),new Set(ids));
    await open(b);
    await button(b,'Inspect photo: Caught napping').tap();
    await album(b).getByText('X: “again? really?”',{exact:true}).waitFor();
    await button(b,'Return photo to album').tap();
    await button(b,'Inspect photo: Private rehearsal').tap();
    await album(b).getByText('X: “again? really?”',{exact:true}).waitFor();
    console.log(width+'px: two independent tabs keep distinct views, share one first-view reaction, and reload saved views');
  }finally{await context.close();}
}

(async()=>{
  fs.mkdirSync(output,{recursive:true});const browser=await chromium.launch({headless:true});
  try{
    for(const [width,height] of [[320,640],[390,844],[430,900]]){
      const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:width===430?'reduce':'no-preference'});
      try{
        const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
        const button=name=>page.getByRole('button',{name,exact:true});
        const album=page.getByTestId('room-photo-album');
        const packet=page.getByTestId('room-drawer-photo-packet');
        async function openDrawer(){await button('Drawer').tap();await page.getByRole('heading',{name:'The drawer',exact:true}).waitFor();}
        async function assertLocked(){
          await openDrawer();assert.equal(await packet.count(),0,'No unearned physical packet');
          await button('View photo unlocks').tap();await album.waitFor();await album.getByText('0 of 3 photos earned',{exact:true}).waitFor();
          for(const id of ids)assert.equal(await album.getByTestId('locked-room-photo-'+id).count(),1);
          assert.equal(await album.getByRole('button',{name:/Inspect photo:/}).count(),0);
        }
        await page.goto(fixture('locked'));await assertLocked();
        await page.goto(fixture('earned'));
        await button('Pick up the folded note').tap();await button('Return unread').tap();
        await openDrawer();await packet.waitFor();
        const note=page.getByRole('button',{name:/Inspect note in the drawer:/});await note.waitFor();
        const [a,b]=await Promise.all([packet.boundingBox(),note.boundingBox()]);
        assert(a&&b&&a.width>=44&&a.height>=44&&b.width>=44&&b.height>=44,'Two real drawer objects remain accessible');
        assert(a.x>=b.x+b.width||b.x>=a.x+a.width||a.y>=b.y+b.height||b.y>=a.y+a.height,'Photo and note targets must not overlap');
        const envelope=button('Inspect the future-letter envelope');
        const letterArt=page.getByTestId('room-drawer-letter-art');
        assert.equal(await envelope.count(),1,'The drawer exposes a physical future-letter envelope');
        const hit=await envelope.boundingBox(),physical=await letterArt.boundingBox();
        assert(hit&&physical&&hit.width>=44&&hit.height>=44,'The letter envelope has a 44×44 target');
        for(const other of [a,b]){
          assert(hit.x>=other.x+other.width||other.x>=hit.x+hit.width||
            hit.y>=other.y+other.height||other.y>=hit.y+hit.height,'Envelope does not cover the note or photo target');
        }
        const center={x:physical.x+physical.width/2,y:physical.y+physical.height/2};
        assert(center.x>=hit.x&&center.x<=hit.x+hit.width&&center.y>=hit.y&&center.y<=hit.y+hit.height);
        const letterKey='@lifequest/future-letters/v1/offline-room-photo-review';
        const savedLetters=()=>page.evaluate(storageKey=>localStorage.getItem(storageKey),letterKey);
        await page.screenshot({path:path.join(output,width+'-drawer-letters.png')});
        await page.touchscreen.tap(center.x,center.y);
        const letters=page.getByRole('dialog',{name:'Letters to future you'});
        await letters.waitFor();
        assert.equal(await page.getByRole('dialog',{name:'The drawer',exact:true}).count(),0);
        assert.equal(await button('Inspect X’s photo packet').count(),0);
        assert.equal(await page.getByRole('button',{name:/Inspect note in the drawer:/}).count(),0);
        assert.equal(await savedLetters(),null,'Looking at the envelope does not save a letter');
        await button('Write a future letter').tap();
        await page.getByLabel('Letter message',{exact:true}).fill('A private test message for later.');
        const future=await page.evaluate(()=>{
          const day=new Date();
          day.setDate(day.getDate()+2);
          return [day.getFullYear(),String(day.getMonth()+1).padStart(2,'0'),String(day.getDate()).padStart(2,'0')].join('-');
        });
        await page.getByLabel('Opening date',{exact:true}).fill(future);
        await button('Seal my letter').tap();
        await letters.getByText('✉ Sealed letter',{exact:true}).waitFor();
        const sealedBytes=await savedLetters();
        assert.equal(JSON.parse(sealedBytes)[0].openOn,future);
        await button('Back to drawer').tap();
        await page.waitForFunction(()=>document.activeElement?.getAttribute('data-testid')==='room-drawer-letters');
        await page.keyboard.press('Enter');
        await letters.getByText('✉ Sealed letter',{exact:true}).waitFor();
        assert.equal(await letters.getByText('A private test message for later.',{exact:true}).count(),0);
        await page.keyboard.press('Escape');
        await page.waitForFunction(()=>document.activeElement?.getAttribute('data-testid')==='room-drawer-letters');
        assert.equal(await savedLetters(),sealedBytes);
        await note.tap();
        await button('Open folded note').waitFor();
        await button('Back to drawer').tap();
        await page.touchscreen.tap(a.x+a.width/2,a.y+a.height/2);
        await album.getByText('3 of 3 photos earned',{exact:true}).waitFor();
        for(const [i,name] of names.entries()){
          await button('Inspect photo: '+name).tap();await album.getByTestId('room-photo-art-'+ids[i]).waitFor();
          await album.getByText('X: “why did you see them?!”',{exact:true}).waitFor();
          await album.getByTestId('room-photo-loaded-'+ids[i]).waitFor();
          // Assert both actual art images were decoded and have a painted
          // nonzero image layer; a labeled empty rectangle is not a photo.
          for(const part of ['background','figure']){
            const art=album.getByTestId('photo-'+part+'-'+ids[i]);
            await art.waitFor();
            await page.waitForFunction(testID=>{
              const root=document.querySelector('[data-testid="'+testID+'"]');
              return !!root&&[root,...root.querySelectorAll('div,img')].some(node=>{
                const box=node.getBoundingClientRect(),style=getComputedStyle(node);
                return box.width>0&&box.height>0&&style.display!=='none'&&style.visibility!=='hidden'&&
                  (style.backgroundImage.startsWith('url(')||(node.tagName==='IMG'&&node.complete&&node.naturalWidth>0&&style.opacity!=='0'));
              });
            },'photo-'+part+'-'+ids[i]);
          }
          const title=await album.getByRole('heading',{name,exact:true}).boundingBox();
          const back=await button('Return photo to album').boundingBox();
          assert(title&&back&&back.height>=44&&title.y>=0&&back.y+back.height<=height,'Photo title and return control fit the phone viewport');
          await page.screenshot({path:path.join(output,width+'-earned-photo-'+ids[i]+'.png')});
          await button('Return photo to album').tap();
        }
        // Android failure artifact showed the header painted but the drawer
        // art still intercepted its tap after the tab-order correction.
        await button('Back to drawer').tap();await packet.waitFor();
        const header=button('Back to room'),headerBox=await header.boundingBox();
        assert(headerBox&&headerBox.height>=44);
        const headerCenter={x:headerBox.x+headerBox.width/2,y:headerBox.y+headerBox.height/2};
        assert(await header.evaluate((element,p)=>element.contains(document.elementFromPoint(p.x,p.y)),headerCenter),'Real header must be above the drawer art at its painted touch location');
        await page.touchscreen.tap(headerCenter.x,headerCenter.y);
        await button('Kettle on the side table').waitFor();
        assert.equal(await page.getByRole('dialog',{name:'The drawer',exact:true}).count(),0);
        const saved=JSON.parse(await page.evaluate(key=>localStorage.getItem(key),key));
        assert.deepEqual(saved.earned,ids);assert.deepEqual(saved.viewed,ids);
        // A new low-trust/low-level session on the same account retains earned
        // content, then another account in that browser must not see it.
        await page.goto(fixture('locked'));await openDrawer();await packet.tap();
        await album.getByText('3 of 3 photos earned',{exact:true}).waitFor();
        await button('Inspect photo: Caught napping').tap();await album.getByText('X: “again? really?”',{exact:true}).waitFor();
        const focusOn=id=>page.waitForFunction(id=>document.activeElement?.getAttribute('data-testid')===id,id);
        await focusOn('room-photo-return');
        assert.equal(await packet.count(),0,'The drawer packet is not interactive behind an open photo');
        await page.keyboard.press('Escape');await focusOn('room-album-photo-nap');
        await page.keyboard.press('Escape');await focusOn('room-drawer-photo-packet');
        await page.keyboard.press('Escape');
        await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Drawer');
        assert.deepEqual(JSON.parse(await page.evaluate(key=>localStorage.getItem(key),key)),saved);
        await page.goto(fixture('other'));await assertLocked();
        assert.deepEqual(errors,[]);console.log(width+'×'+height+': earned physical photos, view reactions, retained unlocked album and separate account storage');
      }finally{await context.close();}
      await checkSharedAlbum(browser,width,height);
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
