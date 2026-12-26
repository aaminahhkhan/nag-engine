const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const {chromium}=require('playwright');
const url=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8765/';
const output=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-room-shots';
const key='@lifequest/room-photos/v1/offline-room-photo-review';
const fixture=name=>{const u=new URL(url);u.searchParams.set('fixture','room-photos-'+name);return u.href;};
const names=['Caught napping','Private rehearsal','Definitely not embarrassed'];
const ids=['nap','mic','caught'];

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
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
