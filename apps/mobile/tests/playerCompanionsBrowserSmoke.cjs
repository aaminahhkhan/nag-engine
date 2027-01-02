const assert=require('node:assert/strict'),fs=require('node:fs');const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-companion-shots';fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000601',user={id:owner,aud:'authenticated',role:'authenticated',email:'companion-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'},session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
async function openDuringIdentityLoad(page, context, releaseState, stateRequested) {
 const achievement = page.getByRole('button',{name:'Achievements',exact:true});
 await stateRequested;
 await achievement.scrollIntoViewIfNeeded();
 const box = await achievement.boundingBox();
 assert(box&&box.width>=44&&box.height>=44,'Achievements must have a full touch target');
 const point = {x:box.x+box.width/2,y:box.y+10};
 const hit = () => page.evaluate(({x,y}) =>
   document.elementFromPoint(x,y)?.closest('[role="button"]')?.getAttribute('aria-label'),point);
 assert.equal(await hit(),'Achievements');
 const touch = await context.newCDPSession(page);
 await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
 releaseState();
 await page.getByTestId('home-player-character').waitFor();
 await page.getByText('Steady Steps',{exact:true}).waitFor();
 await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
 const after = await achievement.boundingBox();
 assert(after&&Math.abs(after.y-box.y)<=1,'The loaded identity must not move the held destination');
 assert.equal(await hit(),'Achievements','The same finger must still hit Achievements');
 await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await touch.detach();
 await page.waitForURL(/#\/achievements$/);
}

async function greetRoomCompanion(page,name,keyboard=false) {
 const greet=page.getByRole('button',{name:'Greet '+name,exact:true});
 const response=page.getByText(name+(name==='Mochi'?' purrs.':' croaks softly.'),{exact:true});
 const pet=page.getByTestId('room-study-companion');
 const first=await pet.boundingBox();
 const appearance=()=>page.getByTestId('room-study-companion-body').evaluate(node=>node.innerHTML);
 const restingArt=await appearance();
 const target=await greet.boundingBox();
 assert.ok(target&&target.width>=44&&target.height>=44,'Companion greeting has a 44px target');
 const point={x:target.x+target.width/2,y:target.y+target.height-4};
 assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[role="button"]')?.getAttribute('aria-label'),point),'Greet '+name);
 if(keyboard){
  await greet.focus();
  await page.keyboard.press('Enter');
 }else{
  await page.touchscreen.tap(point.x,point.y);
 }
 await response.waitFor();
 assert.notEqual(await appearance(),restingArt,'The companion changes expression in the room');
 assert.deepEqual(await pet.boundingBox(),first,'Greeting keeps the same floor position');
 await response.waitFor({state:'hidden'});
 assert.equal(await appearance(),restingArt,'The companion returns to its resting expression');
}

async function checkCompanionCrossing(page,width,name) {
 const companion=page.getByTestId('room-study-companion');
 const begin=await companion.boundingBox();
 const record=()=>page.evaluate(() => {
  const state={samples:[],duplicates:false,active:true};
  window.companionCrossing=state;
  function frame(){
   if(!state.active)return;
   const actors=document.querySelectorAll('[data-testid="room-study-companion"]');
   state.duplicates ||= actors.length>1;
   const world=document.querySelector('[data-testid="room-crossing-world"]');
   if(world && actors.length===1){
    const origin=world.getBoundingClientRect(), pet=actors[0].getBoundingClientRect();
    state.samples.push({x:pet.x-origin.x,y:pet.y-origin.y});
   }
   requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
 });
 const end=()=>page.evaluate(()=>{
  window.companionCrossing.active=false;
  return window.companionCrossing;
 });
 const enter=page.getByTestId('room-crossing-open');
 const chair=page.getByTestId('room-crossing-back');
 await record();
 await enter.tap();
 await chair.waitFor();
 await page.waitForFunction(()=>!document.querySelector('[data-testid="room-crossing-back"]')?.hasAttribute('disabled')
   && document.querySelector('[data-testid="room-crossing-back"]')?.getAttribute('aria-disabled')!=='true');
 await page.getByRole('img',{name:name+' in X’s room',exact:true}).waitFor();
 const outward=await end();
 await greetRoomCompanion(page,name,width===390);
 const room=await page.getByTestId('room-crossing-stage').boundingBox();
 const arrived=await companion.boundingBox();
 assert.ok(begin&&room&&arrived);
 assert.equal(outward.duplicates,false,'Only one companion renders during the outbound pan');
 assert.ok(arrived.x>room.x+room.width*.37 && arrived.x<room.x+room.width*.46);
 assert.ok(arrived.y+arrived.height>room.y+room.height*.79 && arrived.y+arrived.height<room.y+room.height*.83);
 const travelFrames=samples=>samples.filter(p=>p.x>room.width*.73&&p.x<room.width*1.24).length;
 if(width!==430){
  assert.ok(travelFrames(outward.samples)>=4,'The pet traverses the shared floor and passage across multiple frames');
 }else{
  assert.equal(travelFrames(outward.samples),0,'Reduce Motion changes floor marks without traveling frames');
 }
 await page.screenshot({path:out+'/companion-cupboard-'+name.toLowerCase()+'-'+width+'.png'});
 // X may leave independently. The companion stays with the player.
 if(name==='Mochi'){
  await page.getByRole('button',{name:'More room actions',exact:true}).tap();
  await page.getByRole('button',{name:'Let X go back',exact:true}).tap();
  await page.waitForFunction(()=>!document.querySelector('[data-testid="room-crossing-x"]'));
  assert.deepEqual(await companion.boundingBox(),arrived);
 }
 await record();
 await chair.tap();
 await page.getByTestId('room-crossing-stage').waitFor({state:'detached'});
 await enter.waitFor();
 await companion.waitFor();
 const returning=await end();
 const returned=await companion.boundingBox();
 assert.equal(returning.duplicates,false,'Only one companion renders during the return pan');
 assert.ok(Math.abs(returned.x-begin.x)<1&&Math.abs(returned.y-begin.y)<1,'The return meets the original chair-side floor position ' + JSON.stringify({begin,returned,last:returning.samples.at(-1)}));
 if(width!==430)assert.ok(travelFrames(returning.samples)>=4);
 else assert.equal(travelFrames(returning.samples),0);
}

async function checkRoomCompanion(page, width, name, verifyMotion) {
 const room = page.getByRole('button', {name:"X's room", exact:true});
 const companion = page.getByTestId('room-study-companion');
 const body = page.getByTestId('room-study-companion-body');
 const back = page.getByRole('button', {name:'‹ Home', exact:true});
 await room.tap();
 await page.getByTestId('room-chair-art').waitFor();
 await back.waitFor();
 if (!name) {
  await companion.waitFor({state:'hidden'});
  if(width===390) {
   const enter=page.getByTestId('room-crossing-open');
   const chair=page.getByTestId('room-crossing-back');
   await enter.tap();
   await page.getByRole('img',{name:'X is standing beside the cupboard.',exact:true}).waitFor();
   assert.equal(await companion.count(),0);
   await chair.tap();
   await page.getByTestId('room-crossing-stage').waitFor({state:'detached'});
   await enter.waitFor();
  }
  await back.tap();
  return;
 }
 await page.getByRole('img', {name:name+' in X’s room', exact:true}).waitFor();
 assert.equal(await companion.count(), 1);
 const before = await companion.boundingBox();
 assert.ok(before && before.x >= width*.59 && before.x+before.width < width*.74);
 assert.equal(await companion.evaluate(node => getComputedStyle(node).pointerEvents), 'none');
 if (verifyMotion) {
  if (width === 430) {
   // Sample the real scene past the ordinary movement deadline.
   await page.waitForTimeout(6300);
   assert.deepEqual(await companion.boundingBox(), before, 'Reduce motion keeps the companion on its original floor mark');
  } else {
   const frame = await page.evaluate(({x,y}) => new Promise(resolve => {
    const anchor = document.querySelector('[data-testid="room-study-companion"]');
    const sprite = document.querySelector('[data-testid="room-study-companion-body"]');
    const start = performance.now();
    const samples = [];
    function sample() {
     const floor = anchor.getBoundingClientRect(), actor = sprite.getBoundingClientRect();
     if (Math.abs(floor.x-x) > 2) samples.push([floor.x,floor.y,actor.y-floor.y]);
     if ((floor.x < x-20 && samples.at(-1)[2] === 0) || performance.now()-start > 9000) {
      return resolve({samples, end:{x:floor.x, y:floor.y}, startY:y});
     }
     requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
   }), {x:before.x,y:before.y});
   assert.ok(frame.samples.length >= 4, 'The companion must cross the floor across multiple frames');
   assert.ok(frame.end.x < before.x-20 && frame.end.y < frame.startY-3, 'Movement follows the floor perspective');
   assert.ok(frame.samples.some(row=>row[2] < -1), 'The sprite lifts above its moving floor mark');
   assert.equal(frame.samples.at(-1)[2], 0, 'The sprite settles back on the floor');
  }
  await greetRoomCompanion(page,name,width===390);
  await page.screenshot({path:out+'/companion-in-room-'+name.toLowerCase()+'-'+width+'.png'});
  await page.getByRole('button',{name:'Drawer',exact:true}).tap();
  await companion.waitFor({state:'hidden'});
  assert.equal(await page.getByRole('button',{name:'Greet '+name,exact:true}).count(),0);
  await page.getByRole('button',{name:'Back to room',exact:true}).tap();
  await body.waitFor();
  await checkCompanionCrossing(page,width,name);
 }
 await back.tap();
}

(async()=>{const browser=await chromium.launch({headless:true});try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'});
 let releaseState,markStateRequested;
 const stateGate=new Promise(resolve=>releaseState=resolve);
 const stateRequested=new Promise(resolve=>markStateRequested=resolve);
 try{
 const page=await ctx.newPage(),errors=[],writes=[];page.on('pageerror',e=>errors.push(e.message));let state={user_id:owner,level:9,xp_total:500,coins:4,trust:3,streak_current:0,streak_best:0,shutdowns_today:0,title_level_reached:9,equipped_title:'steady_steps',equipped_character:'violet_traveler',equipped_companion:null},fail=false,wrongOwner=false,compete=false;
 await page.addInitScript(s=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s))},session);
 await ctx.route('https://lifequest-demo.invalid/**',async r=>{const u=new URL(r.request().url()),method=r.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};const reply=(data,status=200)=>r.fulfill({status,headers,json:data});if(method==='OPTIONS')return r.fulfill({status:200,headers});let data=[];
 if(u.pathname==='/auth/v1/user')data=user;
 if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:'Nora',gender:'unset',timezone:'UTC',onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
 if(u.pathname.endsWith('/rest/v1/user_state')){markStateRequested();await stateGate;data=state;}
 if(u.pathname.includes('/rpc/')){const action=u.pathname.split('/').at(-1),args=r.request().postDataJSON();data={};
 if(action==='x_rewards_action')data={owner_id:owner,coins:4,level:state.level,tasks:0,best_streak:0,gift_day:1,claimed_today:false,room_open:true,owned:[],claimed:[],equipped:null,outcome:'view'};
 else if(action==='equip_lifequest_companion'){
 assert.equal(args.expected_owner,owner);writes.push(args);if(fail){fail=false;return reply({message:'offline'},503)}
 if(wrongOwner){wrongOwner=false;return reply({owner_id:'different',outcome:'equipped',equipped_companion:args.p_companion,title_level_reached:10})}
 if(compete){compete=false;assert.equal(args.p_expected_companion,'mochi');assert.equal(args.p_companion,null);state={...state,equipped_companion:'moss'};}
 const outcome=args.p_expected_companion!==state.equipped_companion?'changed':'equipped';if(outcome==='equipped')state={...state,equipped_companion:args.p_companion};data={owner_id:owner,outcome,equipped_companion:state.equipped_companion,title_level_reached:state.title_level_reached};
 }else if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};}
 return reply(data);});
 const b=name=>page.getByRole('button',{name,exact:true}),t=text=>page.getByText(text,{exact:true}),shelf=page.getByTestId('player-companion-shelf');
 const styleTab=async name=>{await page.getByRole('tab',{name:'My styles',exact:true}).tap();await page.getByRole('tab',{name,exact:true}).tap();};
 await page.goto(site);await t('Nora').waitFor();await openDuringIdentityLoad(page,ctx,releaseState,stateRequested);await styleTab('Companions');await shelf.waitFor();assert.equal(await b('Choose companion Mochi').count(),0);assert.equal(writes.length,0);await shelf.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/companions-locked-'+w+'.png'});
 await b('Home').tap();state={...state,level:10,title_level_reached:10};await b('Refresh').tap();await t('Lv.10').waitFor();await b('Achievements').tap();await styleTab('Companions');await b('Choose companion Mochi').waitFor();await shelf.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/companions-unlocked-'+w+'.png'});
 fail=true;await b('Choose companion Mochi').tap();await t('Couldn’t confirm your companion. Refresh and try again.').waitFor();assert.equal(state.equipped_companion,null);
 wrongOwner=true;await b('Choose companion Mochi').tap();await t('Couldn’t confirm your companion. Refresh and try again.').waitFor();assert.equal(state.equipped_companion,null);
 await b('Choose companion Mochi').tap();await t('Study companion selected. X is still here.').waitFor();assert.equal(state.equipped_companion,'mochi');await b('Home').tap();await page.getByTestId('home-study-companion').waitFor();await page.getByTestId('home-player-character').waitFor();await t('Steady Steps').waitFor();await page.screenshot({path:out+'/companion-home-'+w+'.png'});await checkRoomCompanion(page,w,'Mochi',true);await b('Progress journal').scrollIntoViewIfNeeded();await b('Progress journal').tap();await page.getByTestId('progress-journal').waitFor();await b('Home').tap();await page.getByTestId('home-study-companion').waitFor();
 await page.reload();await page.getByTestId('home-study-companion').waitFor();await checkRoomCompanion(page,w,'Mochi',false);state={...state,level:2};await b('Refresh').tap();await t('Lv.2').waitFor();await b('Achievements').tap();await styleTab('Companions');await b('Turn off companion').waitFor();compete=true;await b('Turn off companion').tap();await t('Your companion changed elsewhere. Choose again.').waitFor();assert.equal(state.equipped_companion,'moss');
 if(w===390){
  await b('Home').tap();
  await page.locator('[aria-label="Study companion: Moss"]').waitFor();
  await checkRoomCompanion(page,w,'Moss',true);
  await b('Achievements').tap();
  await styleTab('Companions');
 }
 await b('Turn off companion').tap();await t('Study companion turned off.').waitFor();assert.equal(state.equipped_companion,null);await b('Home').tap();await page.getByTestId('home-study-companion').waitFor({state:'hidden'});await checkRoomCompanion(page,w,null,false);assert.equal(state.coins,4);assert.equal(state.trust,3);assert.equal(state.equipped_title,'steady_steps');assert.equal(state.equipped_character,'violet_traveler');assert.equal(writes.length,5);assert.deepEqual(errors,[]);console.log('Study companions '+w+'px: locked, failure, wrong owner, confirmed selection, Home, grounded two-sided room movement and quiet mode, reload, stale conflict and disable PASS');
 }finally{releaseState();await ctx.close()}
 }}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
