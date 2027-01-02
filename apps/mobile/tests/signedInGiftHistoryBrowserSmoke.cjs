const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-gift-history';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?640:w===430?900:844;
const fixed=process.env.LIFEQUEST_QA_FIXED_NOW;if(!fixed)throw Error('Use matching fixed fixture clock');
const before=process.env.LIFEQUEST_QA_GIFT_HISTORY_BEFORE==='1',id=i=>'00000000-0000-4000-8000-'+String(4000-i).padStart(12,'0'),claimId='00000000-0000-4000-8000-000000004100';
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width:w,height:h},hasTouch:true,isMobile:true,timezoneId:'UTC',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const reads=[],writes=[],errors=[],external=[];let fault=null,owner;
 const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),history=page.getByTestId('gift-history');
 const snap=async n=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),w);await page.screenshot({path:out+'/'+n+'-'+w+'.png'});console.log('PASS',w,n);};
 const signIn=async(email,name)=>{await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');const auth=page.waitForResponse(r=>r.url().includes('/auth/v1/token')&&r.ok());await b('Sign in').tap();owner=(await(await auth).json()).user.id;await t(name).waitFor();};
 const goGift=async()=>{await b('Daily gift').tap();await page.getByTestId('daily-gift-view').waitFor();};
 const openHistory=async()=>{await b('View saved gift history').tap();await history.waitFor();};
 const rows=async expect=>{await history.getByTestId('gift-receipt-'+expect[0]).waitFor();assert.deepEqual(await history.locator('[data-testid^="gift-receipt-"]').evaluateAll(nodes=>nodes.map(x=>x.getAttribute('data-testid').replace('gift-receipt-',''))),expect);};
 try{
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/rpc/x_rewards_action')&&r.postDataJSON()?.p_action!=='view')writes.push(r.postDataJSON());});
  await ctx.route('**/*',async r=>{
   const u=new URL(r.request().url());if(u.origin!==new URL(site).origin&&u.origin!==fixture){external.push(u.origin);return r.abort();}
   if(u.origin===fixture&&u.pathname.endsWith('/coin_ledger')){
    assert.equal(r.request().method(),'GET');assert.equal(u.searchParams.get('user_id'),'eq.'+owner);assert.equal(u.searchParams.get('reason'),'eq.x_daily_gift');assert.equal(u.searchParams.get('limit'),'11');assert.equal(u.searchParams.get('order'),'created_at.desc,id.desc');assert.equal(u.searchParams.get('select'),'id,user_id,delta,reason,created_at');assert(!u.searchParams.has('offset'));reads.push({owner,cursor:u.searchParams.get('or')});
    if(fault){const kind=fault;fault=null;const response=await r.fetch();const values=await response.json();assert(values.length>0);values[values.length-1]={...values.at(-1),...(kind==='reason'?{reason:'x_room_purchase'}:{user_id:'00000000-0000-4000-8000-999999999999'})};return r.fulfill({response,json:values});}
   }
   return r.continue();
  });
  await page.clock.install({time:new Date(fixed)});await page.goto(site);await signIn('gift@example.invalid','Gift Rowan');await goGift();
  assert.equal(reads.length,0,'No receipt history fetched merely by opening the daily post');assert.equal(writes.length,0);await t('40 Coins · Lv. 5').waitFor();
  if(before){assert.equal(await b('View saved gift history').count(),0);await page.getByTestId('daily-gift-trail').scrollIntoViewIfNeeded();await snap('old-trail-only');return;}
  await b('View saved gift history').scrollIntoViewIfNeeded();await page.waitForFunction(()=>document.querySelector('[aria-label="View saved gift history"]')?.getAttribute('aria-disabled')!=='true');await snap('new-entry');await openHistory();
  const ids=Array.from({length:23},(_,i)=>id(i));await rows(ids.slice(0,10));assert.equal(reads.length,1);assert.equal(reads[0].cursor,null);
  await history.getByText('Saved gift Coin receipts · newest first',{exact:true}).waitFor();
  assert.equal(await history.getByText('Room shop purchase',{exact:true}).count(),0);assert.equal(await history.getByText('Focus session reward',{exact:true}).count(),0);
  const first=history.getByTestId('gift-receipt-'+id(0));assert((await first.innerText()).includes('22 Dec 2026'));
  for(const name of ['Older gift receipts','Close gift history','Refresh Gift history']){const bb=await b(name).boundingBox();assert(bb&&bb.height>=44&&bb.width>=44,name+' target');}
  await snap('first-page');
  const scroll=page.getByTestId('gift-list-scroll'),footer=page.getByTestId('gift-history-controls'),beforeFooter=await footer.boundingBox();
  assert(beforeFooter);await history.getByTestId('gift-receipt-'+id(9)).scrollIntoViewIfNeeded();
  const last=await history.getByTestId('gift-receipt-'+id(9)).boundingBox(),list=await scroll.boundingBox(),afterFooter=await footer.boundingBox();
  assert(last&&list&&afterFooter&&last.y>=list.y-2&&last.y+last.height<=list.y+list.height+2,'Tenth receipt is reachable inside the scrolling list');
  assert(Math.abs(beforeFooter.y-afterFooter.y)<2,'History controls stay fixed while receipts scroll');
  await scroll.evaluate(el=>el.scrollTop=0);
  if(w===390){fault='reason';await b('Older gift receipts').tap();await history.getByRole('alert').waitFor();await rows(ids.slice(0,10));assert.equal(await history.getByText('Room shop purchase',{exact:true}).count(),0);await snap('wrong-reason-refusal');await b('Retry gift receipt page').tap();}
  else await b('Older gift receipts').tap();
  await rows(ids.slice(10,20));assert(reads.at(-1).cursor.includes(id(9)));
  if(w===430){fault='foreign';await b('Older gift receipts').tap();await history.getByRole('alert').waitFor();await rows(ids.slice(10,20));await snap('foreign-refusal');await b('Retry gift receipt page').tap();}
  else await b('Older gift receipts').tap();
  await rows(ids.slice(20));await history.getByText('End of saved gift receipts.',{exact:true}).waitFor();assert.equal(await b('Older gift receipts').isEnabled(),false);await snap('oldest-page');
  await b('Newer gift receipts').tap();await rows(ids.slice(10,20));await b('Newer gift receipts').tap();await rows(ids.slice(0,10));const beforeRefresh=reads.length,refreshed=page.waitForResponse(r=>r.url().includes('/coin_ledger')&&r.ok());await b('Refresh Gift history').tap();await refreshed;await page.waitForFunction(()=>!document.querySelector('[aria-label="Refresh Gift history"]')?.matches('[aria-disabled="true"]'));await rows(ids.slice(0,10));assert.equal(reads.length,beforeRefresh+1);assert.equal(reads.at(-1).cursor,null);assert.equal(writes.length,0);
  if(w===430)await page.keyboard.press('Escape');else await b('Close gift history').tap();await page.getByTestId('daily-gift-view').waitFor();await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='View saved gift history');await b('Open gift · 15 Coins').tap();await t('Today’s gift is collected.').waitFor();await page.getByTestId('confirmed-reward-glint').waitFor();assert.equal(writes.length,1);assert.deepEqual(writes[0],{p_action:'gift',p_item:null,expected_owner:owner});await t('55 Coins · Lv. 5').waitFor();
  await openHistory();await rows([claimId,...ids.slice(0,9)]);const claim=history.getByTestId('gift-receipt-'+claimId);await claim.getByText('+15 Coins',{exact:true}).waitFor();assert((await claim.innerText()).includes('24 Dec 2026'),'Asia/Karachi displays actual receipt timestamp on next calendar day');await snap('new-actual-receipt');assert.equal(writes.length,1);
  await b('Close gift history').tap();await page.getByTestId('daily-gift-view').waitFor();assert.equal(await page.getByTestId('confirmed-reward-glint').count(),0,'Reading history must not replay the gift celebration');await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();const beforeOther=reads.length;await signIn('returning@example.invalid','Returning River');await goGift();assert.equal(reads.length,beforeOther);await openHistory();await history.getByText('No saved gift receipts yet.',{exact:true}).waitFor();assert.equal(await history.locator('[data-testid^="gift-receipt-"]').count(),0);await snap('separate-empty-owner');assert.equal(writes.length,1);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('GIFT HISTORY PASS',w);
 }catch(e){console.error('FAIL',w,await page.locator('body').innerText());await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
