const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const fixture='http://127.0.0.1:18765',site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/wallet-pages';
const id=i=>'00000000-0000-4000-8000-'+String(1000-i).padStart(12,'0');
const cursorId=i=>'id.lt.'+id(i);
(async()=>{
 const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},timezoneId:'Asia/Karachi',isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 fs.mkdirSync(out,{recursive:true});const reads=[],writes=[],errors=[],external=[];let fault='',first=null,releaseHeld=null,heldStarted=null,heldFinished=null,heldDelivered=null;
 const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),wallet=page.getByTestId('wallet-history'),receipt=i=>wallet.getByTestId('wallet-receipt-'+id(i));
 const snap=n=>page.screenshot({path:out+'/'+n+'-'+w+'.png'});
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.clock.install({time:new Date(process.env.LIFEQUEST_QA_FIXED_NOW||'2026-12-23T11:00:00Z')});
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
   if(req.method()==='PATCH'||req.method()==='DELETE'||/\/rpc\/.*(?:complete_occurrence|uncomplete_occurrence|create.*task|purchase_reward|claim_reward|adjust_trust)/.test(u.pathname))writes.push(u.pathname);
   if(u.pathname.endsWith('/coin_ledger')){
    assert.equal(req.method(),'GET');assert.equal(u.searchParams.get('order'),'created_at.desc,id.desc');assert.equal(u.searchParams.get('select'),'id,user_id,delta,reason,created_at');assert.equal(u.searchParams.has('offset'),false);
    reads.push({owner:u.searchParams.get('user_id'),cursor:u.searchParams.get('or'),limit:u.searchParams.get('limit')});
    const res=await route.fetch(),data=await res.json();assert(Array.isArray(data));if(!first&&data.length)first=data[0];
    if(fault==='foreign'){fault='';return route.fulfill({response:res,json:data.map((r,i)=>i? r:{...r,user_id:'00000000-0000-4000-8000-999999999999'})});}
    if(fault==='boundary'){fault='';return route.fulfill({response:res,json:[first,...data.slice(0,-1)]});}
    if(fault==='outage'){return route.fulfill({response:res,status:503,json:{message:'Fictional wallet history unavailable'}});}
    if(fault==='newer'){fault='';const newer={...first,id:'00000000-0000-4000-8000-000000009999',created_at:'2026-12-23T10:00:00Z',delta:99,reason:'x_daily_gift'};return route.fulfill({response:res,json:[newer,...data.slice(0,-1)]});}
    if(fault==='hold'){
     fault='';await new Promise(resolve=>{releaseHeld=resolve;heldStarted?.();});
     await route.fulfill({response:res,json:data}).catch(()=>{}); // unmounted reader may cancel the held request
     heldFinished?.();return;
    }
    return route.fulfill({response:res,json:data});
   }
   return route.continue();
  });
  const login=async(email,name)=>{await page.getByRole('textbox',{name:'Email',exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
  await page.goto(site);await login('agenda@example.invalid','Agenda Birch');await b('Progress journal').tap();assert.equal(reads.length,0);await page.getByRole('tab',{name:'Coin history'}).tap();await receipt(0).getByText('-1 Coins',{exact:true}).waitFor();await t('321 Coins').waitFor();
  if(process.env.LIFEQUEST_WALLET_BASELINE==='1'){
   await b('Show 10 more Coin receipts').tap();await receipt(19).waitFor();await b('Show 10 more Coin receipts').tap();await receipt(29).waitFor();await t('Available: latest 30 receipts. Earlier entries still count toward your balance.').waitFor();assert.equal(await receipt(30).count(),0);assert.equal(await wallet.locator('[data-testid^="wallet-receipt-"]').count(),30);assert.equal(reads.length,1);assert.equal(reads[0].limit,'31');await t('Available: latest 30 receipts. Earlier entries still count toward your balance.').scrollIntoViewIfNeeded();await snap('baseline-older-unavailable');console.log('REPRO: 47 actual fixture rows, 30 accessible; final 17 cannot be opened.');return;
  }
  const pageRows=async(start,count)=>{
   await receipt(start).waitFor();assert.deepEqual(await wallet.locator('[data-testid^="wallet-receipt-"]').evaluateAll(nodes=>nodes.map(el=>el.getAttribute('data-testid'))),Array.from({length:count},(_,i)=>'wallet-receipt-'+id(start+i)));
   await t('321 Coins').waitFor();assert.equal(await wallet.getByTestId('wallet-page-position').textContent(),'Page '+(Math.floor(start/10)+1)+' · '+count+' receipts');
  };
  await pageRows(0,10);assert.equal(reads[0].limit,'11');assert.equal(await b('Newer receipts').isDisabled(),true);await snap('first-page');
  const stableNav=async()=>{const items=await Promise.all([b('Older receipts').boundingBox(),b('Newer receipts').boundingBox(),b('Refresh Coin history').boundingBox(),page.getByRole('heading',{name:'321 Coins',exact:true}).boundingBox()]);
   assert(items.every(x=>x&&x.y>=0&&x.y+x.height<=h&&x.x>=0&&x.x+x.width<=w));assert(items.slice(0,3).every(x=>x.height>=44));return items.map(x=>[Math.round(x.x),Math.round(x.y),Math.round(x.width),Math.round(x.height)]);};
  const fixedBefore=await stableNav();await receipt(9).scrollIntoViewIfNeeded();assert.equal(await receipt(9).isVisible(),true);assert.deepEqual(await stableNav(),fixedBefore,'Receipt list scroll must not move balance, navigation, or refresh');await snap('first-page-bottom');
  if(w===390){fault='foreign';await b('Older receipts').tap();await wallet.getByRole('alert').waitFor();await pageRows(0,10);assert.equal(await wallet.getByTestId('wallet-receipt-00000000-0000-4000-8000-999999999999').count(),0);await snap('foreign-refusal');await b('Retry receipt page').tap();}
  else await b('Older receipts').tap();
  await pageRows(10,10);assert(reads.at(-1).cursor.includes(cursorId(9)));await snap('second-page');
  if(w===430){fault='boundary';await b('Older receipts').tap();await wallet.getByRole('alert').waitFor();await pageRows(10,10);await b('Retry receipt page').tap();}
  else await b('Older receipts').tap();
  await pageRows(20,10);assert(reads.at(-1).cursor.includes(cursorId(19)));await receipt(20).getByText('0 Coins',{exact:true}).waitFor();
  if(w===320){fault='outage';await b('Older receipts').tap();await wallet.getByRole('alert').waitFor();await pageRows(20,10);fault='';await b('Retry receipt page').tap();}
  else await b('Older receipts').tap();
  await pageRows(30,10);await receipt(30).getByText('Streak grace purchase',{exact:true}).waitFor();await snap('older-page');
  await b('Older receipts').tap();await pageRows(40,7);assert.equal(await b('Older receipts').isDisabled(),true);await snap('last-page');
  await b('Newer receipts').tap();await pageRows(30,10);await b('Newer receipts').tap();await pageRows(20,10);await b('Newer receipts').tap();await pageRows(10,10);await b('Newer receipts').tap();await pageRows(0,10);
  assert(reads.at(-1).cursor.includes('id.lte.'+id(0)),'First page return anchors original newest receipt');
  fault='newer';await b('Refresh Coin history').tap();await wallet.getByText('+99 Coins',{exact:true}).waitFor();assert.equal(reads.at(-1).cursor,null);assert.equal(await wallet.locator('[data-testid^="wallet-receipt-"]').count(),10);await t('321 Coins').waitFor();
  if(w===430){
   // Hold a real older-page HTTP response until a different credential
   // owner is in the actual history. Closing must not wait on a read.
   fault='hold';const started=new Promise(resolve=>{heldStarted=resolve;});heldDelivered=new Promise(resolve=>{heldFinished=resolve;});
   await b('Older receipts').tap();await started;await wallet.getByText('Checking the requested page…',{exact:true}).waitFor();
  }
  await b('Hide Coin history').tap();assert.equal(await wallet.count(),0);await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await login('returning@example.invalid','Returning River');await b('Progress journal').tap();await page.getByRole('tab',{name:'Coin history'}).tap();await wallet.getByText('+7 Coins',{exact:true}).waitFor();
  if(releaseHeld){releaseHeld();releaseHeld=null;await heldDelivered;await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));}
  assert.equal(await receipt(0).count(),0);assert.equal(await wallet.locator('[data-testid^="wallet-receipt-"]').count(),1);assert.equal(await b('Older receipts').isDisabled(),true);await snap('other-owner');
  assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert(reads.every(x=>x.limit==='11'));console.log('PASS '+w+' exact credential 47 receipt pages, tie/microsecond cursor, retry/refusal, anchor/refresh, canonical balance and isolated owner');
 }catch(e){await snap('failure').catch(()=>{});throw e;}finally{releaseHeld?.();await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
