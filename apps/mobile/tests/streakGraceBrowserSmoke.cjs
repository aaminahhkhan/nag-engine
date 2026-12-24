const assert=require('node:assert/strict'),fs=require('node:fs');const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-grace-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000791',other='00000000-0000-4000-8000-000000000792',giftToken='00000000-0000-4000-8000-000000000793',day0='2026-12-23',day1='2026-12-24';
const uid=id=>({id,aud:'authenticated',role:'authenticated',email:'grace-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'}),ses=id=>({access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:uid(id)});
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference',timezoneId:'UTC'}),page=await ctx.newPage();
  const writes=[],errors=[],graceReads=[],receipts=new Map();let day=day0,coins=50,claimed=false,token=null,used=false,stale=true,lostUse=w===390,lostBuy=w===430,current=owner,monthlyToken=null,lostMonthly=w===390,holdState=null,releaseState=null,holdShop=null,releaseShop=null;
  try{
   page.on('pageerror',e=>errors.push(e.message));await page.clock.setFixedTime(new Date(day+'T12:00:00Z'));
   await page.addInitScript(s=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s))},ses(owner));
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'},reply=(data,status=200)=>route.fulfill({status,headers,json:data});
    if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});
    if(u.pathname==='/auth/v1/user')return reply(uid(current));
    if(u.pathname.endsWith('/rest/v1/profiles'))return reply({user_id:current,display_name:current===owner?'Nora':'Other account',gender:'unset',timezone:'UTC',onboarded_at:'2026-12-01T00:00:00Z',prayer_location:{enabled:false},intensity:1,nags_enabled:false});
    if(u.pathname.endsWith('/rest/v1/user_state')){if(holdState)await holdState;return reply({user_id:current,level:current===owner?5:10,xp_total:20,coins,trust:22,streak_current:0,streak_best:3,shutdowns_today:0,title_level_reached:current===owner?5:10});}
    if(u.pathname.includes('/rpc/')){
     const a=route.request().postDataJSON(),name=u.pathname.split('/').at(-1);
     if(name==='x_rewards_action'){
      if(holdShop&&a.p_action==='view')await holdShop;
      if(a.p_action==='gift'&&!claimed){claimed=true;coins+=10;token={id:giftToken,source:'gift'};writes.push('gift');}
      return reply({owner_id:current,coins,level:current===owner?5:10,tasks:2,best_streak:3,gift_day:3,claimed_today:claimed,room_open:true,owned:[],claimed:[],equipped:null,star_jar_available:true,outcome:a.p_action==='gift'?'gift_claimed':'view'});
     }
     if(name==='get_streak_grace'){
      graceReads.push({expected:a.expected_today,day,owner:a.expected_owner,zone:a.expected_zone,token:token?.source??null});
      assert.equal(a.expected_owner,current);assert.equal(a.expected_today,day);assert.equal(a.expected_zone,'UTC');
      return reply({owner_id:current,profile_day:day,zone:'UTC',coins,level:5,price:25,factual_streak:0,token_id:current===owner?token?.id??null:monthlyToken,token_source:current===owner?token?.source??null:monthlyToken?'monthly':null,monthly:{month:day.slice(0,7)+'-01',status:current===owner?'locked':monthlyToken?'claimed':'available'},run:{known:true,good_days:used?2:0,protected_days:used?1:0,history_limited:false},candidate:current===owner&&day===day1&&token?.source==='gift'?{day:day0,good_days:2,protected_days:1}:null});
     }
     if(name==='claim_monthly_streak_grace'){
      assert.equal(current,other);assert.equal(a.expected_owner,other);assert.equal(a.expected_today,day1);assert.equal(a.expected_month,'2026-12-01');
      const prior=receipts.get(a.request_id);if(prior)return reply({...prior,replayed:true});
      assert.equal(monthlyToken,null);monthlyToken=a.request_id;writes.push('monthly');
      const result={owner_id:other,request_id:a.request_id,outcome:'claimed',month:a.expected_month,token_id:monthlyToken,replayed:false};
      receipts.set(a.request_id,result);if(lostMonthly){lostMonthly=false;return reply({message:'Lost response'},503);}return reply(result);
     }
     if(name==='use_streak_grace'||name==='buy_streak_grace'){
      assert.equal(a.expected_owner,owner);assert.equal(a.expected_today,day1);const prior=receipts.get(a.request_id);
      if(prior)return reply({...prior,replayed:true});
      if(name==='use_streak_grace'){
       assert.equal(a.expected_token,giftToken);assert.equal(a.expected_good,2);assert.equal(a.expected_protected,1);assert.equal(a.expected_day,day0);
       const res={owner_id:owner,request_id:a.request_id,outcome:'used',token_id:giftToken,day:day0,good_days:2,protected_days:1,replayed:false};
       receipts.set(a.request_id,res);token=null;used=true;writes.push('use');if(lostUse){lostUse=false;return reply({message:'Lost response'},503);}return reply(res);
      }
      assert.equal(a.expected_price,25);
      if(stale){stale=false;coins-=1;return reply({owner_id:owner,request_id:a.request_id,outcome:'wallet_changed',price:25,coins_after:coins});}
      assert.equal(a.expected_coins,coins);coins-=25;token={id:a.request_id,source:'shop'};const res={owner_id:owner,request_id:a.request_id,outcome:'purchased',price:25,coins_after:coins,replayed:false};receipts.set(a.request_id,res);writes.push('buy');if(lostBuy){lostBuy=false;return reply({message:'Lost response'},503);}return reply(res);
     }
     if(name==='log_owned_event')return reply({client_event_id:a.p_client_event_id,logged:true});
     return reply({});
    }
    return reply([]);
   });
   const b=name=>page.getByRole('button',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
   await page.goto(site+'#/gift');await t('A little grace from X').waitFor();await page.getByRole('button',{name:'Open gift · 10 Coins'}).tap();await t('Today’s gift is collected.').waitFor();assert.deepEqual(writes,['gift']);
   await b('Open streak grace').tap();await b('View streak grace').tap();await t('One grace pass available').waitFor();assert.equal(await b('Review grace day').count(),0);
   day=day1;await page.clock.setFixedTime(new Date(day+'T12:00:00Z'));holdState=new Promise(resolve=>{releaseState=resolve;});await page.reload({waitUntil:'domcontentloaded'}); // The fixture deliberately holds profile state; assert the actual disabled control before releasing it.
   try{
    await b('View streak grace').waitFor();
    assert.equal(await b('View streak grace').isEnabled(),false,'Grace must wait for the loaded profile and wallet so this tap cannot land on moving content');
    assert.equal(graceReads.filter(r=>r.day===day1).length,0,'No grace read before verified calendar');
   }finally{releaseState();holdState=null;}
   await b('View streak grace').tap();try{await b('Review grace day').tap();}catch(e){console.error('Grace state after day rollover:',graceReads,await page.locator('body').innerText());await page.screenshot({path:out+'/grace-rollover-failure-'+w+'.png'});throw e;}await t('Review protected day').waitFor();
   await page.getByRole('tab',{name:'Day by day',exact:true}).tap();assert.equal(await b('Use one grace pass').count(),0);assert.deepEqual(writes,['gift']);
   await page.getByRole('tab',{name:'Overview',exact:true}).tap();await t('Review protected day').waitFor();await b('Use one grace pass').waitFor();assert.deepEqual(writes,['gift']);
   await b('Cancel grace review').tap();assert.deepEqual(writes,['gift']);await b('Review grace day').tap();await b('Use one grace pass').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/grace-review-'+w+'.png'});await b('Use one grace pass').tap();
   if(w===390){await t('Could not confirm the result. Retry the same review or refresh your saved pass.').waitFor();await b('Retry exact grace review').tap();}
   await t('Protected continuity: 2 good days · 1 protected day.').waitFor();await t('Actual streak: 0').waitFor();assert.deepEqual(writes,['gift','use']);
   const readsBeforeShop=graceReads.length;holdShop=new Promise(resolve=>{releaseShop=resolve;});await page.goto(site+'#/shop');
   try{
    await b('View grace pass').waitFor();
    assert.equal(await b('View grace pass').isEnabled(),false,'Shop grace waits until rewards and calendar are loaded');
    assert.equal(graceReads.length,readsBeforeShop);
   }finally{releaseShop();holdShop=null;}
   await b('View grace pass').tap();await b('Review grace pass · 25 Coins').tap();await t('Review grace purchase').waitFor();
   await b('Confirm grace purchase').tap();await t('Your saved wallet or available pass changed. Review again.').waitFor();assert.deepEqual(writes,['gift','use']);
   await b('Review grace pass · 25 Coins').tap();await b('Confirm grace purchase').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/grace-buy-'+w+'.png'});await b('Confirm grace purchase').tap();
   if(w===430){await t('Could not confirm the result. Retry the same review or refresh your saved pass.').waitFor();await b('Retry exact grace review').tap();}
   await t('One grace pass available').waitFor();await t('Purchased with virtual Coins.').waitFor();assert.deepEqual(writes,['gift','use','buy']);assert.equal(coins,34);assert.equal(await b('Review grace pass · 25 Coins').isEnabled(),false);
   await page.reload();await b('View grace pass').tap();await t('One grace pass available').waitFor();
   current=other;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),ses(other));await page.reload();await b('View grace pass').tap();await t('No unused grace pass').waitFor();
   await t('A free pass is ready. No Coins needed.').waitFor();assert.equal(await b('Review grace pass · 25 Coins').isEnabled(),false);
   await b('Review free monthly pass').tap();await t('Free monthly pass available').waitFor();await b('Claim free pass').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/monthly-pass-review-'+w+'.png'});
   await b('Cancel grace review').tap();assert.deepEqual(writes,['gift','use','buy']);
   await b('Review free monthly pass').tap();await b('Claim free pass').tap();
   if(w===390){await t('Could not confirm the result. Retry the same review or refresh your saved pass.').waitFor();await b('Retry exact grace review').tap();}
   await t('From your level-10 monthly perk.').waitFor();await t('Your free pass has already been claimed this month.').waitFor();assert.equal(coins,34);
   await page.reload();await b('View grace pass').tap();await t('From your level-10 monthly perk.').waitFor();
   assert.equal(await b('Review free monthly pass').count(),0);assert.deepEqual(writes,['gift','use','buy','monthly']);
   current=owner;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),ses(owner));await page.reload();await b('View grace pass').tap();await t('Purchased with virtual Coins.').waitFor();
   assert.deepEqual(errors,[]);console.log('Streak grace '+w+'px: actual gift, explicit protected day, exact wallet/stale review/retry, no extra mutations, reload and account isolation PASS');
  }catch(e){await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
