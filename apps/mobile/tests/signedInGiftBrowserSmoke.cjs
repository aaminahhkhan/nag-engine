// Verify the same loopback fictional reward contract used by the installed
// evidence phase, with real credentials and no injected auth session.
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const width=Number(process.env.LIFEQUEST_QA_WIDTH||390);
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-signed-in-gift';
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,timezoneId:'UTC'});
  const page=await ctx.newPage(),claims=[],rewardWrites=[],errors=[],external=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{
   if(r.method()!=='POST'||!r.url().endsWith('/rpc/x_rewards_action'))return;
   const payload=r.postDataJSON();
   if(payload?.p_action!=='view')rewardWrites.push(payload);
   if(payload?.p_action==='gift')claims.push(payload);
  });
  await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===new URL(site).origin||u.origin===fixture)return r.continue();external.push(u.origin);return r.abort();});
  const b=name=>page.getByRole('button',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
  const login=async email=>{await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();};
  const logout=async()=>{await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();};
  const post=async()=>{await b('Daily gift').tap();await page.getByTestId('daily-gift-view').waitFor();};
  const keepsakes=async n=>{await b('Open keepsakes').tap();await page.getByTestId('gift-photo-fragments').getByText(n+'/3 pieces',{exact:true}).waitFor();};
  const back=()=>b('← Back to today’s post').tap();
  const roomGift=b('Daily gift on the shelf');
  const room=()=>b("X's room").tap();
  const discover=async()=>{
   const envelope=page.getByTestId('room-gift-envelope');
   await envelope.waitFor();
   const art=await envelope.boundingBox(), target=await roomGift.boundingBox();
   assert(art&&target&&target.width>=44&&target.height>=44);
   const trophy=page.getByTestId('room-wall-trophy-first_steps');
   await trophy.waitFor();
   const base=await trophy.boundingBox();
   assert(base&&art.x+art.width<=base.x,'The gift and earned trophy have separate shelf space');
   const center={x:art.x+art.width/2,y:art.y+art.height/2};
   assert(await roomGift.evaluate((node,{x,y})=>node.contains(document.elementFromPoint(x,y)),center),
    'The physical shelf envelope receives the touch');
   await page.touchscreen.tap(center.x,center.y);
   await page.getByTestId('daily-gift-view').waitFor();
   await b('Back to room').waitFor();
   assert.equal(claims.length,0,'Discovering the envelope only opens the review');
  };
  const inspectGiftPacket=async pieces=>{
   await b('Drawer').tap();
   const drawer=page.getByRole('dialog',{name:'The drawer'});
   const packet=b('Inspect gift keepsakes in the drawer');
   await packet.waitFor();
   const art=await drawer.getByTestId('room-drawer-photo-packet-art').boundingBox();
   const hit=await packet.boundingBox();
   assert(art&&hit&&hit.width>=44&&hit.height>=44);
   const center={x:art.x+art.width/2,y:art.y+art.height/2};
   assert(await packet.evaluate((node,{x,y})=>node.contains(document.elementFromPoint(x,y)),center));
   await page.touchscreen.tap(center.x,center.y);
   const contents=drawer.getByTestId('room-gift-keepsakes');
   await contents.waitFor();
   const choose=b('Gift pieces and pages');
   const choice=await choose.isVisible();
   assert.equal(choice,width===430,'The packet asks which collection only when both are available');
   if(choice){
    await b('X’s photo album').tap();
    await page.getByRole('heading',{name:'X’s photo album',exact:true}).waitFor();
    await t('Caught napping').waitFor();
    await b('Back to packet').tap();
    await choose.tap();
   }
   await contents.getByText(pieces+'/3 pieces',{exact:true}).waitFor();
   await contents.getByText('1/5 pages',{exact:true}).waitFor();
   assert.equal(await contents.getByTestId('gift-photo-revealed-'+pieces).count(),0);
   assert.equal(await b('Inspect the future-letter envelope').count(),0);
   assert.equal(await contents.getByRole('button',{name:/Read page/}).count(),1);
   await b('Read page 1: A small thing').tap();
   await contents.getByTestId('gift-note-open').getByText('A small thing',{exact:true}).waitFor();
   await page.screenshot({path:out+'/gift-in-drawer-'+width+'.png'});
   await b('Return to pages').tap();
   if(choice)await b('Back to packet').tap();
   await b('Back to drawer').tap();
   assert.equal(await packet.evaluate(node=>node===document.activeElement),true,'The drawer packet regains focus');
   await drawer.getByRole('button',{name:'Back to room',exact:true}).tap();
   assert.equal(rewardWrites.length,pieces-1,'Reading gift keepsakes does not write rewards');
  };
  const inspectTrophy=async()=>{
   const original=await page.getByTestId('room-wall-trophy-first_steps').evaluate(node=>{
    const box=node.getBoundingClientRect(), frame=node.offsetParent.getBoundingClientRect();
    return {x:(box.x-frame.x)/frame.width,y:(box.y-frame.y)/frame.height};
   });
   await b('Keepsakes').tap();
   const shelf=page.getByRole('dialog',{name:'Keepsake shelf'});
   await shelf.waitFor();
   const trophy=shelf.getByTestId('room-shelf-item-first_steps');
   assert.equal(await trophy.count(),1);
   assert.equal(await shelf.getByTestId('room-shelf-item-showed_up').count(),0,'An unearned trophy has no shelf prop');
   const prop=await trophy.boundingBox(), frame=await shelf.boundingBox();
   assert(prop&&frame);
   assert(Math.abs((prop.x-frame.x)/frame.width-(original.x*2.6-1.528))<.005 &&
    Math.abs((prop.y-frame.y)/frame.height-(original.y*2.6-.35))<.005,
    'The close-up places the same trophy at its shelf anchor');
   const target=shelf.getByRole('button',{name:'Inspect First steps',exact:true});
   const button=await target.boundingBox();
   assert(button&&button.width>=44&&button.height>=44);
   const center={x:prop.x+prop.width/2,y:prop.y+prop.height/2};
   assert(await target.evaluate((node,{x,y})=>node.contains(document.elementFromPoint(x,y)),center),
    'The trophy itself receives the touch');
   await page.touchscreen.tap(center.x,center.y);
   await t('First steps').waitFor();
   await t('“The first three count. That’s when it stopped being just a list.” — X').waitFor();
   assert.equal(await target.count(),0,'The trophy inspection keeps one active layer');
   await page.screenshot({path:out+'/trophy-inspection-'+width+'.png'});
   await b('Back to shelf').tap();
   assert.equal(await target.evaluate(node=>node===document.activeElement),true,'Returns focus to the inspected trophy');
   await page.keyboard.press('Enter');
   await t('First steps').waitFor();
   await page.keyboard.press('Escape');
   await target.waitFor();
   await shelf.getByRole('button',{name:'Back to room',exact:true}).tap();
   assert.equal(rewardWrites.length,0,'Inspecting an owned trophy never writes rewards');
  };
  try{
   await page.goto(site);
   const auth=page.waitForResponse(res=>res.url().includes('/auth/v1/token')&&res.ok());
   await login('gift@example.invalid');
   const {user:{id:owner}}=await (await auth).json();
   await t('Gift Rowan').waitFor();await t('40 Coins').waitFor();
   if(width===430){
    // Give this case one previously earned device photo so the packet
    // offers both the account gift collection and the existing Room album.
    await page.evaluate(owner=>localStorage.setItem('@lifequest/room-photos/v1/'+owner,
     JSON.stringify({earned:['nap'],viewed:['nap']})),owner);
   }
   await room();await page.getByTestId('room-wall-trophy-first_steps').waitFor();await inspectTrophy();await inspectGiftPacket(1);await discover();await b('Back to room').tap();await roomGift.waitFor();
   await page.screenshot({path:out+'/gift-shelf-'+width+'.png'});
   await discover();await t('40 Coins · Lv. 5').waitFor();
   await keepsakes(1);assert.equal(claims.length,0);await back();await b('Open gift · 15 Coins').tap();await t('Today’s gift is collected.').waitFor();await t('55 Coins · Lv. 5').waitFor();await keepsakes(2);await page.screenshot({path:out+'/gift-keepsakes-earned.png'});await back();assert.equal(await b('Open gift · 15 Coins').count(),0);assert.equal(claims.length,1);
   await b('Back to room').tap();
   await page.getByRole('heading',{name:'X’s room',exact:true}).waitFor();
   assert.equal(await page.getByTestId('room-gift-envelope').count(),0,'A confirmed claim removes the shelf envelope');
   await inspectGiftPacket(2);
   await b('‹ Home').tap();await post();
   await page.reload();await t('55 Coins · Lv. 5').waitFor();await keepsakes(2);await back();assert.equal(await b('Open gift · 15 Coins').count(),0);await b('Home').tap();await logout();
   await login('returning@example.invalid');await t('Returning River').waitFor();await t('0 Coins').waitFor();await post();await keepsakes(0);await back();await t('0 Coins · Lv. 1').waitFor();assert.equal(claims.length,1);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
   console.log('Real credential gift fixture, exact single receipt, cold restore and owner isolation PASS');
  }catch(e){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});throw e;}
  finally{await ctx.close();}
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
