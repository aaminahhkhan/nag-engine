const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {chromium}=require('playwright');
const url=process.env.LIFEQUEST_QA_URL || 'http://127.0.0.1:8765/';
const proof=path.resolve(__dirname,'../assets/room-props/x-room-crossing-panorama.webp');
const today='2026-12-10';
const makeUser=id=>({id,aud:'authenticated',role:'authenticated',email:'test-'+id.slice(-1)+'@example.invalid',
  app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'});
const sessionFor=user=>({access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,
  expires_in:999999999,token_type:'bearer',user});
const first=makeUser('00000000-0000-4000-8000-000000000001');
const second=makeUser('00000000-0000-4000-8000-000000000002');
const storageKey='sb-lifequest-demo-auth-token';
async function run(browser,width,height){
  const ctx=await browser.newContext({viewport:{width,height},timezoneId:'Asia/Karachi',isMobile:true,hasTouch:true,
    reducedMotion:width===430?'reduce':'no-preference'});
  const page=await ctx.newPage();
  let user=first;
  const writes=[];
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
    await page.addInitScript(({key,session})=>{if(location.hostname==='127.0.0.1'&&!localStorage.getItem(key))
      localStorage.setItem(key,JSON.stringify(session));},{key:storageKey,session:sessionFor(first)});
    await ctx.route('https://lifequest-demo.invalid/**',async route=>{
      const u=new URL(route.request().url()), method=route.request().method();
      const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
      if(method==='OPTIONS')return route.fulfill({status:200,headers});
      let data=[];
      if(u.pathname==='/auth/v1/user')data=user;
      if(u.pathname.endsWith('/rest/v1/profiles'))data={display_name:'Nora',gender:'unset',timezone:'Asia/Karachi',
        onboarded_at:today+'T00:00:00Z',prayer_location:null,intensity:2,quiet_hours_start:null,quiet_hours_end:null,nags_enabled:false};
      if(u.pathname.endsWith('/rest/v1/user_state'))data={level:6,xp_total:20,coins:45,trust:30,streak_current:0,streak_best:0,shutdowns_today:0};
      if(u.pathname.includes('/rpc/')){
        const rpc=u.pathname.split('/').at(-1);
        data={};
        if(rpc==='x_rewards_action'){
          const args=route.request().postDataJSON();assert.equal(args.expected_owner,user.id);
          if(args.p_action!=='view')writes.push(args.p_action);
          data={owner_id:user.id,coins:45,level:6,tasks:2,best_streak:1,gift_day:2,claimed_today:false,
            room_open:true,owned:['lamp'],claimed:[],equipped:'lamp',star_jar_available:true,outcome:'view'};
        }
      }
      if(method==='POST'&&/iVBORw0KGgo|\/9j\//.test(route.request().postData()||''))throw Error('A proof photo must never leave the device');
      await route.fulfill({json:data,headers,status:200});
    });
    const button=name=>page.getByRole('button',{name,exact:true});
    const title=page.getByRole('textbox',{name:'Achievement title'});
    const note=page.getByRole('textbox',{name:'Achievement note'});
    const card=page.getByTestId('personal-achievement-card');
    const tab=name=>page.getByRole('tab',{name,exact:true});
    const openMemories=async()=>{await tab('My memories').tap();await page.getByRole('heading',{name:'Personal achievements'}).waitFor();};
    await page.goto(url+'#/achievements');
    await tab('Milestones').waitFor();assert.equal(await page.getByTestId('achievement-proof-shelf').count(),0);
    assert.equal(await page.getByTestId('player-theme-shelf').count(),0);
    if(width===430){await tab('Milestones').focus();await page.keyboard.press('ArrowRight');await page.getByRole('heading',{name:'Personal achievements'}).waitFor();}else await openMemories();
    await button('New achievement').tap();
    await title.fill('Do not save this draft');await tab('Milestones').tap();await page.getByTestId('achievement-leave-review').waitFor();await button('Discard and continue').tap();
    await page.getByRole('heading',{name:'Earned milestones'}).waitFor();await openMemories();assert.equal(await card.count(),0);
    await button('New achievement').tap();
    await title.fill('Finished my demo');
    await note.fill('I tested all three screens.');
    await tab('Milestones').tap();await page.getByTestId('achievement-leave-review').waitFor();await button('Keep working').tap();
    assert.equal(await title.inputValue(),'Finished my demo');assert.equal(await note.inputValue(),'I tested all three screens.');
    await button('Review achievement').tap();
    await page.getByText('Add a readable photo before saving this achievement.',{exact:true}).waitFor();
    assert.equal(await card.count(),0);
    const chooserPromise=page.waitForEvent('filechooser');
    await button('Choose photo').tap();
    const chooser=await chooserPromise;
    await chooser.setFiles(proof);
    await page.waitForFunction(()=>{const node=document.querySelector('[data-testid="achievement-draft-photo"]');
      const img=node?.matches('img')?node:node?.querySelector('img');
      return img?.complete&&img.naturalWidth>0;});
    const dimensions=await page.getByTestId('achievement-draft-photo').evaluate(node=>{
      const image=node.matches('img')?node:node.querySelector('img');return [image.naturalWidth,image.naturalHeight];});
    assert.ok(dimensions[0]<=1024&&dimensions[1]<=1024,'Large selected photos are resized before storage');
    await button('Review achievement').tap();
    await button('Keep as memory').waitFor();
    assert.equal(await card.count(),0,'Review does not save a card');
    await page.evaluate(()=>{location.hash='#/shop'});await page.getByTestId('achievement-leave-review').waitFor();
    assert.equal(new URL(page.url()).hash,'#/achievements');await button('Keep working').tap();await button('Keep as memory').waitFor();
    assert.equal(await card.count(),0,'Leaving review never saves a card');
    await button('Edit achievement').tap();
    await note.fill('I tested all four screens.');
    await button('Review achievement').tap();
    await button('Keep as memory').tap();
    await card.getByText('Finished my demo',{exact:true}).waitFor();
    await card.getByText('I tested all four screens.',{exact:true}).waitFor();
    assert.equal(await card.count(),1);
    const actions=await Promise.all(['New achievement','Manage private backups'].map(name=>button(name).boundingBox()));
    assert(actions.every(r=>r&&r.height>=44));assert(Math.abs(actions[0].y-actions[1].y)<2,'Primary local and private backup actions stay in one usable row');
    await page.getByText('45 Coins · Lv. 6',{exact:true}).waitFor();
    if(process.env.LIFEQUEST_QA_SHOTS){
      fs.mkdirSync(process.env.LIFEQUEST_QA_SHOTS,{recursive:true});
      await card.scrollIntoViewIfNeeded();
      await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/achievement-'+width+'.png'});
    }
    await page.reload();
    await openMemories();await card.waitFor();
    await page.waitForFunction(()=>{const node=document.querySelector('[data-testid="achievement-proof-photo"]');
      const img=node?.matches('img')?node:node?.querySelector('img');return img?.complete&&img.naturalWidth>0;});
    assert.equal(await card.count(),1);
    if(width===390){
      user=second;
      await page.evaluate(({key,session})=>localStorage.setItem(key,JSON.stringify(session)),{key:storageKey,session:sessionFor(second)});
      await page.reload();
      await openMemories();await button('New achievement').waitFor();
      assert.equal(await card.count(),0,'Another account may not see this photo');
      user=first;
      await page.evaluate(({key,session})=>localStorage.setItem(key,JSON.stringify(session)),{key:storageKey,session:sessionFor(first)});
      await page.reload();await openMemories();await card.waitFor();
      const prefix='@lifequest/achievement-proof/v1/'+encodeURIComponent(first.id)+'/';
      const saved=await page.evaluate(prefix=>Object.entries(localStorage).filter(([key])=>key.startsWith(prefix)),prefix);
      assert.equal(saved.length,1);
      const stored=JSON.parse(saved[0][1]);
      assert.equal(stored.photo.mime,'image/jpeg');
      assert.ok(stored.photo.base64.startsWith('/9j/'),'Store the re-encoded photo, not source metadata');
      const damaged=prefix+'damaged';
      await page.evaluate(key=>localStorage.setItem(key,'unreadable-test-record'),damaged);
      await page.reload();await openMemories();await card.waitFor();
      await page.getByText(/Some saved memories couldn’t be opened/).waitFor();
      assert.equal(await page.evaluate(key=>localStorage.getItem(key),damaged),'unreadable-test-record');
    }
    await button('Open memory: Finished my demo').tap();await page.getByTestId('personal-achievement-detail').waitFor();
    await button('Remove memory').tap();
    await button('Keep memory').tap();
    await page.getByTestId('personal-achievement-detail').getByText('Finished my demo',{exact:true}).waitFor();
    await button('Remove memory').tap();
    const proofPrefix='@lifequest/achievement-proof/v1/'+encodeURIComponent(first.id)+'/';
    const exactSavedKey=await page.evaluate(prefix=>Object.entries(localStorage).find(([k,v])=>k.startsWith(prefix)&&v.includes('Finished my demo'))?.[0],proofPrefix);
    assert(exactSavedKey,'The exact saved proof still exists before explicit removal');
    await button('Confirm remove memory').tap();
    // The card is already unmounted while the detail/review is open. Its
    // detachment is not proof that the async local deletion finished.
    await page.getByText('A little shelf for your first achievement.',{exact:true}).waitFor();
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),exactSavedKey),null);
    await card.waitFor({state:'detached'});
    await page.reload();
    await openMemories();await button('New achievement').waitFor();
    await page.getByText('A little shelf for your first achievement.',{exact:true}).waitFor();
    assert.equal(await card.count(),0,'Deleted photo does not return after reload');
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),exactSavedKey),null);
    assert.deepEqual(writes,[],'Personal achievements never call the rewards write API');
    assert.deepEqual(errors,[]);
    console.log(width+' px: actual photo selection, validation, review, account-scoped persistence and deletion passed');
  }finally{await ctx.close();}
}
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const [w,h] of [[320,640],[390,844],[430,900]])await run(browser,w,h);}
 finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
