const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs');
const url=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/';
const user={id:'00000000-0000-4000-8000-000000000061',aud:'authenticated',role:'authenticated',email:'shop@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'};
const session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
async function test(browser,width,height){
 const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true});
 const page=await ctx.newPage();const errors=[],purchases=[],equips=[];let level=4,coins=120,owned=['lamp'],failed=false,equipped='lamp';
 let wrongReceipt=width===320,failVest=width===390,failCupboard=false;
 let outfitOwned=['starter_coat','blue_hour_cardigan'],equippedOutfit='starter_coat';
 let releaseCalendar=()=>{};
 const calendarReady=width===430?new Promise(resolve=>{releaseCalendar=resolve;}):Promise.resolve();
 page.on('pageerror',e=>errors.push(e.message));
 try {
   await page.addInitScript(session=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session)),session);
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
     const u=new URL(route.request().url()),method=route.request().method();
     const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
     if(method==='OPTIONS')return route.fulfill({status:200,headers});
     let data=[];
     if(u.pathname==='/auth/v1/user')data=user;
     if(u.pathname.endsWith('/rest/v1/profiles'))data={display_name:'Nora',gender:'unset',timezone:'Asia/Karachi',onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:2,quiet_hours_start:null,quiet_hours_end:null,nags_enabled:false};
     if(u.pathname.endsWith('/rest/v1/user_state'))data={level,xp_total:10,coins,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
     if(u.pathname.includes('/rpc/')){
       data={};
       if(u.pathname.endsWith('/ensure_occurrences'))await calendarReady;
       if(u.pathname.endsWith('/x_rewards_action')){
         const args=route.request().postDataJSON();assert.equal(args.expected_owner,user.id);let outcome='view';
         if(args.p_action==='buy'){
           purchases.push(args.p_item);
           if(args.p_item==='plant'){
             if(!failed){failed=true;return route.fulfill({status:503,headers,json:{message:'Synthetic purchase failure'}});}
             assert.equal(level,6);assert.ok(coins>=30&&!owned.includes('plant'));
             coins-=30;owned.push('plant');outcome='purchased';
           }else{
             assert.equal(args.p_item,'moonlit_vest');assert.ok(coins>=60&&!outfitOwned.includes(args.p_item));
             if(failVest){failVest=false;return route.fulfill({status:503,headers,json:{message:'Synthetic outfit failure'}});}
             coins-=60;outfitOwned.push(args.p_item);outcome='purchased';
           }
         }
         if(args.p_action==='equip'){
           equips.push(args.p_item);
           if(failCupboard){
             failCupboard=false;
             return route.fulfill({status:503,headers,json:{message:'Synthetic equip failure'}});
           }
           if(outfitOwned.includes(args.p_item))equippedOutfit=args.p_item;
           else {assert.equal(args.p_item,'plant');assert.ok(owned.includes(args.p_item));equipped=args.p_item;}
           outcome='equipped';
         }
         data={owner_id:wrongReceipt?'00000000-0000-4000-8000-000000000099':user.id,coins,level,tasks:3,best_streak:1,gift_day:2,claimed_today:false,room_open:true,owned,claimed:[],equipped,
           outfit_owned:outfitOwned,equipped_outfit:equippedOutfit,star_jar_available:true,outcome};wrongReceipt=false;
       }
     }
     await route.fulfill({status:200,headers,json:data});
   });
   const btn=name=>page.getByRole('button',{name,exact:true});
   const panel=page.getByRole('dialog',{name:'Desk plant preview'});
   await page.goto(url+'#/shop');
   if(width===320){
     await page.getByText(/Rewards couldn’t load or save/).waitFor();
     assert.equal(await btn('Preview Desk plant').count(),0,'Wrong-account receipt must not paint shop data');
     await btn('Try again').tap();
   }
   const plantPreview=btn('Preview Desk plant');
   if(width===430){
     // A real touch straddles completion of the initial calendar load.
     // The independent grace-pass panel must not shift the catalog under it.
     const pass=btn('View grace pass');
     await pass.waitFor({state:'attached'});
     assert.equal(await pass.isDisabled(),true,'Fixture must start with the grace pass waiting for the calendar');
     await plantPreview.tap({trial:true});
     const before=await plantPreview.boundingBox();
     assert(before,'Desk plant is touchable before the calendar finishes');
     const device=await ctx.newCDPSession(page);
     await device.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{
       x:before.x+before.width/2,y:before.y+before.height/2,
     }]});
     try {
       releaseCalendar();
       await page.waitForFunction(()=>{
         const pass=document.querySelector('[data-testid="streak-grace-shop"] :is(button,[role="button"])');
         return pass&&!pass.hasAttribute('disabled')&&pass.getAttribute('aria-disabled')!=='true';
       });
       const after=await plantPreview.boundingBox();
       assert(after&&Math.abs(after.y-before.y)<1,'Calendar readiness must not shift the plant touch target');
     } finally {
       await device.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
       await device.detach();
     }
   }else await plantPreview.tap();
   await panel.waitFor();await panel.getByTestId('shop-room-placement-preview').waitFor();
   assert.equal(await btn('Confirm purchase').isDisabled(),true);
   assert.equal(purchases.length,0);
   await page.keyboard.press('Escape');await panel.waitFor({state:'hidden'});
   level=6;await page.reload();await btn('Preview Desk plant').tap();
   await panel.getByText(/90 Coins left/).waitFor();
   const shotRoot=process.env.LIFEQUEST_QA_SHOTS;
   if(shotRoot){fs.mkdirSync(shotRoot,{recursive:true});await page.waitForTimeout(350);await page.screenshot({path:shotRoot+'/shop-placement-'+width+'.png'});}
   await btn('Cancel purchase').tap();assert.equal(purchases.length,0);
   if(shotRoot){await page.waitForTimeout(350);await page.screenshot({path:shotRoot+'/shop-grid-'+width+'.png'});}
   for(const name of ['Study lamp','Book stack','Paper star jar']){
     await btn('Preview '+name).tap();
     await page.getByRole('dialog',{name:name+' preview'}).getByTestId('shop-room-placement-preview').waitFor();
     if(shotRoot){await page.waitForTimeout(350);await page.screenshot({path:shotRoot+'/placement-'+name.replace(/ /g,'-')+'-'+width+'.png'});}
     await btn(name==='Study lamp'?'Close preview':'Cancel purchase').tap();
   }
   await btn('Preview Desk plant').tap();
   await btn('Confirm purchase').tap();await panel.getByText(/Rewards couldn’t load or save/).waitFor();
   assert.equal(coins,120);
   await btn('Confirm purchase').tap();await panel.waitFor({state:'hidden'});
   await page.getByText('90 Coins · Lv. 6',{exact:true}).waitFor();
   await btn('Preview Desk plant').tap();await panel.getByText('Already in your collection.',{exact:true}).waitFor();
   assert.equal(await btn('Confirm purchase').count(),0);
   await btn('Close preview').tap();
   await btn('Preview Paper star jar').tap();
   assert.equal(await btn('Confirm purchase').isDisabled(),false);
   await btn('Cancel purchase').tap();
   assert.deepEqual(purchases,['plant','plant']);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await page.goto(url+'#/room');await page.getByLabel('lamp displayed',{exact:true}).waitFor();
   await btn('More room actions').tap();await btn('Decorate the room').tap();await btn('Equip Desk plant').tap();
   await btn('Desk plant equipped').waitFor();await btn('Close').tap();
   await page.getByLabel('plant displayed',{exact:true}).waitFor();assert.equal(coins,90);
   if(shotRoot)await page.screenshot({path:shotRoot+'/room-equipped-plant-'+width+'.png'});
   await page.goto(url+'#/shop');
   const cardiganOpener=btn('Try on Blue Hour cardigan');await cardiganOpener.focus();await page.keyboard.press('Enter');
   const keyboardVest=page.getByRole('dialog',{name:'Blue Hour cardigan try-on'});await keyboardVest.waitFor();
   await page.waitForFunction(()=>document.querySelector('[role="dialog"][aria-label="Blue Hour cardigan try-on"]')?.contains(document.activeElement));
   await page.keyboard.press('Tab');
   assert.equal(await keyboardVest.evaluate(e=>e.contains(document.activeElement)),true,'Wardrobe traps keyboard focus');
   await page.keyboard.press('Escape');await keyboardVest.waitFor({state:'hidden'});
   await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Try on Blue Hour cardigan');
   await cardiganOpener.tap();
   const earned=page.getByLabel('Blue Hour cardigan try-on');await earned.getByTestId('wardrobe-physical-try-on').waitFor();
   if(shotRoot)await page.screenshot({path:shotRoot+'/wardrobe-try-on-'+width+'.png'});
   await earned.getByRole('button',{name:'Equip Blue Hour cardigan',exact:true}).tap();
   await earned.getByText('X is wearing this now.',{exact:true}).waitFor();
   await earned.getByRole('button',{name:'Close try-on',exact:true}).tap();
   await btn('Try on Moonlit vest').tap();const vest=page.getByLabel('Moonlit vest try-on');
   await vest.getByTestId('wardrobe-physical-try-on').waitFor();await vest.getByRole('button',{name:'Confirm outfit purchase',exact:true}).tap();
   if(width===390){
     await vest.getByText(/Rewards couldn’t load or save/).waitFor();
     assert.equal(coins,90);assert.equal(outfitOwned.includes('moonlit_vest'),false);
     if(shotRoot)await page.screenshot({path:shotRoot+'/wardrobe-purchase-retry-'+width+'.png'});
     await vest.getByRole('button',{name:'Confirm outfit purchase',exact:true}).tap();
   }
   await btn('Try on Moonlit vest').tap();await page.getByLabel('Moonlit vest try-on').getByRole('button',{name:'Equip Moonlit vest',exact:true}).tap();
   await page.getByText('X is wearing this now.',{exact:true}).waitFor();assert.equal(equipped,'plant');assert.equal(coins,30);
   await page.goto(url+'#/room');await page.getByTestId('x-outfit-moonlit_vest').first().waitFor();
   if(width===390)await page.emulateMedia({reducedMotion:'reduce'});
   await btn('Cupboard ›').tap();
   await btn("Open X's cupboard doors").tap();
   const physicalCoat=btn('Old olive coat, free starter outfit');
   const wardrobe=page.getByRole('dialog',{name:'X’s cupboard wardrobe'});
   const standingX=page.getByTestId('room-crossing-x');
   const initialEquips=equips.length;
   await physicalCoat.focus();
   await page.keyboard.press('Enter');
   await wardrobe.getByText('X is wearing this now.',{exact:true}).waitFor();
   await wardrobe.getByRole('button',{name:'Try on Blue Hour cardigan',exact:true}).tap();
   await standingX.getByTestId('x-outfit-blue_hour_cardigan').waitFor();
   assert.equal(await standingX.count(),1,'Try-on uses the standing X already in the room');
   const [body,garment]=await Promise.all([
     standingX.getByTestId('x-outfit-body-image').boundingBox(),
     standingX.getByTestId('x-outfit-blue_hour_cardigan').boundingBox(),
   ]);
   assert(body&&garment&&['x','y','width','height'].every(key=>Math.abs(body[key]-garment[key])<1),
     'The real body fills the same frame as the garment so the coat cannot cover the boots');
   assert(Math.abs(body.width/body.height-80/112)<.01,'The standing sprite keeps its intrinsic proportions');
   assert.equal(equippedOutfit,'moonlit_vest');
   assert.equal(equips.length,initialEquips);
   for(const item of await wardrobe.getByRole('button').all()){
     const rect=await item.boundingBox();
     assert(rect&&rect.width>=44&&rect.height>=44,'Wardrobe actions must remain touchable');
   }
   if(shotRoot)await page.screenshot({path:shotRoot+'/cupboard-try-on-'+width+'.png'});
   await page.keyboard.press('Escape');
   await wardrobe.waitFor({state:'hidden'});
   await page.waitForFunction(()=>document.activeElement?.getAttribute('data-testid')==='room-cupboard-coat');
   await standingX.getByTestId('x-outfit-moonlit_vest').waitFor();
   assert.equal(equips.length,initialEquips);
   await physicalCoat.tap();
   await wardrobe.getByRole('button',{name:'Try on Blue Hour cardigan',exact:true}).tap();
   failCupboard=true;
   await wardrobe.getByRole('button',{name:'Equip Blue Hour cardigan',exact:true}).tap();
   await wardrobe.getByText(/Rewards couldn’t load or save/).waitFor();
   assert.equal(equippedOutfit,'moonlit_vest','A failed receipt cannot replace the equipped outfit');
   await wardrobe.getByRole('button',{name:'Equip Blue Hour cardigan',exact:true}).tap();
   await wardrobe.getByText('X is wearing this now.',{exact:true}).waitFor();
   await wardrobe.getByRole('button',{name:'Back to cupboard',exact:true}).tap();
   await standingX.getByTestId('x-outfit-blue_hour_cardigan').waitFor();
   assert.equal(equippedOutfit,'blue_hour_cardigan');
   await page.reload();
   await page.getByTestId('x-outfit-blue_hour_cardigan').first().waitFor();
   await btn('Cupboard ›').tap();
   const openDoors=btn("Open X's cupboard doors");
   await standingX.getByTestId('x-outfit-blue_hour_cardigan').waitFor();
   if(await openDoors.isVisible())await openDoors.tap();
   await physicalCoat.tap();
   await wardrobe.getByRole('button',{name:'Try on Moonlit vest',exact:true}).tap();
   await wardrobe.getByRole('button',{name:'Equip Moonlit vest',exact:true}).tap();
   await wardrobe.getByText('X is wearing this now.',{exact:true}).waitFor();
   assert.deepEqual(equips.slice(initialEquips),['blue_hour_cardigan','blue_hour_cardigan','moonlit_vest']);
   assert.equal(coins,30);assert.equal(equipped,'plant');assert.equal(new Set(outfitOwned).size,3);
   await wardrobe.getByRole('button',{name:'Back to cupboard',exact:true}).tap();
   await btn('‹ Chair').tap();
   await page.getByTestId('x-outfit-moonlit_vest').first().waitFor();
   await btn('Kettle on the side table').tap();
   const tea=page.getByRole('dialog',{name:'Tea with X'});await tea.waitFor();
   await tea.getByTestId('x-outfit-moonlit_vest').waitFor();
   await tea.getByRole('button',{name:'Pour tea',exact:true}).tap();
   if(width!==390){
     const fetching=tea.getByTestId('x-fetching-tea-table');await fetching.waitFor();
     await fetching.getByTestId('x-outfit-moonlit_vest').waitFor();
   }
   await tea.getByRole('button',{name:'Sit with X',exact:true}).waitFor();
   await tea.getByTestId('x-outfit-moonlit_vest').waitFor();
   await tea.getByRole('button',{name:'Back to room',exact:true}).tap();
   await btn('More room actions').tap();
   await btn('Replay moment').tap();
   const dancing=page.getByTestId('mic-dancing-x');
   await dancing.getByTestId('x-outfit-moonlit_vest').waitFor();
   if(width===390){
     const setVisibility=state=>page.evaluate(value=>{
       if(value) Object.defineProperty(document,'visibilityState',{configurable:true,value});
       else delete document.visibilityState;
       document.dispatchEvent(new Event('visibilitychange'));
     },state);
     await setVisibility('hidden');
     await page.waitForTimeout(2500);
     assert.equal(await dancing.isVisible(),true,'The microphone scene holds its pose without foreground time');
     await page.evaluate(()=>{
       const dashFrames=[];
       const observer=new MutationObserver(()=>{
         if(document.querySelector('[data-testid="mic-dashing-x"]'))dashFrames.push(1);
       });
       observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['data-testid']});
       window.finishMicMotionObservation=()=>{observer.disconnect();return dashFrames.length;};
     });
     await setVisibility(null);
   }
   await page.getByTestId('mic-caught-x').getByTestId('x-outfit-moonlit_vest').waitFor();
   if(width!==390){
     await page.getByTestId('mic-dashing-x').getByTestId('x-outfit-moonlit_vest').waitFor();
   }
   const hands=page.getByTestId('mic-hiding-hands');
   await hands.waitFor();
   if(width===390)assert.equal(await page.evaluate(()=>window.finishMicMotionObservation()),0,'Reduced motion skips the dash');
   assert.deepEqual(await hands.getByTestId('mic-chair-cuff').evaluateAll(nodes=>nodes.map(node=>getComputedStyle(node).backgroundColor)),
     ['rgb(111, 60, 98)','rgb(111, 60, 98)'],'Both chair grips keep the equipped vest cuffs');
   if(shotRoot)await page.screenshot({path:shotRoot+'/wardrobe-mic-cuffs-'+width+'.png'});
   await btn('Skip moment').tap();
   await hands.waitFor({state:'hidden'});
   const playHideAndSeek = async spots => {
     const game = page.getByTestId('room-hide-seek');
     const actor = game.getByTestId('hide-seek-actor');
     const outfit = actor.getByTestId('x-outfit-moonlit_vest');
     await btn('More room actions').tap();
     await btn('Play with X').tap();
     await btn('Hide and seek with X').tap();
     await outfit.waitFor();
     assert.equal(await page.getByTestId('x-outfit-moonlit_vest').count(), 1, 'Only the game actor wears the vest');
     await btn('Hide, X').tap();
     if (width !== 390) {
       await game.getByText('No peeking…', {exact:true}).waitFor();
       assert.equal(await outfit.count(), 1, 'X keeps the vest while walking to hide');
     }
     await game.getByTestId('hide-seek-search-'+spots[0]).waitFor();
     assert.equal(await outfit.count(), 0, 'The vest does not expose X while he is hidden');
     for (const spot of spots) {
       const target = game.getByTestId('hide-seek-search-'+spot);
       await target.tap();
       if (await target.count() === 0) break;
       assert.equal(await target.isDisabled(), true, 'A missed spot stays checked');
     }
     await btn('Play again').waitFor();
     await outfit.waitFor();
     assert.equal(await actor.count(), 1, 'The reveal keeps one outfitted actor');
     if (shotRoot) await page.screenshot({path:shotRoot+'/wardrobe-hide-seek-'+spots[0]+'-'+width+'.png'});
     await btn('End game').tap();
     await game.waitFor({state:'hidden'});
   };
   await playHideAndSeek(['desk','chair','table-plant']);
   await btn('Cupboard ›').tap();
   const cupboardActor = page.getByRole('img',{name:'X is standing beside the cupboard.',exact:true});
   await cupboardActor.waitFor();
   await playHideAndSeek(['wardrobe','blanket-stool','book-stack']);
   await cupboardActor.getByTestId('x-outfit-moonlit_vest').waitFor();
   assert.equal(coins,30,'Playing hide-and-seek does not affect the wallet');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   assert.deepEqual(errors,[]);
   console.log('Shop placement/consent browser PASS',width,height);
 }finally{releaseCalendar();await ctx.close();}
}
(async()=>{const browser=await chromium.launch({headless:true});try{for(const [w,h] of [[320,700],[390,844],[430,932]])await test(browser,w,h);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});

