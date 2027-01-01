// Real credential entry, actual poke break, two ordinary marks on real time.
// No injected session, fake device time, fixture time acceleration or app bypass.
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-calm-return-real';
const email='calm-return@example.invalid',rule='F4_back_and_calm';fs.mkdirSync(out,{recursive:true});
const result=async(path='/qa/passive-result')=>{const r=await fetch(fixture+path,{method:'POST',headers:{apikey:'local-signed-in-fixture-only','Content-Type':'application/json','X-LifeQuest-QA-Control':'local-fixture-clock'},body:JSON.stringify({email})});assert.equal(r.status,200);return r.json()};
async function until(f,label,n=175){for(let i=0;i<n;i++){if(await f())return;await new Promise(r=>setTimeout(r,150))}throw Error(label)}
(async()=>{const browser=await chromium.launch({headless:true});try{const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'UTC'}),page=await ctx.newPage(),errors=[],external=[],claims=[],breaks=[],writes=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.method()!=='POST')return;if(r.url().endsWith('/rpc/claim_calm_return_nag'))claims.push(r.postDataJSON().p_request);if(r.url().endsWith('/rpc/apply_owned_shutdown_cooldown'))breaks.push(r.postDataJSON());if(/\/rpc\/(save_reviewed_task_creation|complete_occurrence|uncomplete_occurrence|adjust_trust|claim_reward|purchase_reward|create_task)$/.test(r.url()))writes.push(r.url().split('/').at(-1));});
 await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===new URL(site).origin||u.origin===fixture)return r.continue();external.push(u.origin);return r.abort();});
 const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),caption=page.getByTestId('calm-return-caption');
 const login=async address=>{await page.getByLabel('Email',{exact:true}).fill(address);await page.getByLabel('Email',{exact:true}).press('Enter');await page.getByLabel('Password',{exact:true}).pressSequentially('fixturepass123',{delay:18});await page.getByLabel('Password',{exact:true}).press('Enter');};
 const mark=async title=>{const task=page.getByRole('checkbox',{name:new RegExp(title)});await task.waitFor();await task.tap();await until(async()=>await task.getAttribute('aria-checked')==='true','actual mark missing');return task;};
 try{
  await page.goto(site);await login(email);await t('Returning Hazel').waitFor();await t('0 Coins').waitFor();assert.deepEqual(await result(),{attempts:0,claims:0,shown:[]});
  const poke=b('Poke X');await poke.waitFor();for(let i=0;i<16;i++)await poke.tap();await until(()=>breaks.length===1,'actual break not requested');
  await page.getByTestId('x-cooldown-notice').waitFor();
  await until(async()=>{const evidence=await result('/qa/return-break-result');return evidence.pokes===16&&evidence.started===1},'actual Home poke receipts missing');
  const evidence=await result('/qa/return-break-result');assert(evidence.span_ms<60000);assert.equal(evidence.duration_seconds,30);
  await b('Agenda').tap();await page.getByTestId('x-cooldown-notice').waitFor({state:'hidden',timeout:60000});
  assert.equal((await result()).claims,0);await mark('Review lecture notes');assert.equal((await result()).claims,0);
  // Observe two separately made marks at least two real minutes apart. Silence
  // during the wait is required; there is no inference of continuous use.
  await new Promise(r=>setTimeout(r,125000));assert.equal((await result()).claims,0);
  const second=await mark('Put away books');await until(async()=>(await result()).shown.length===1,'real return cue missing');await caption.waitFor();const state=await result(),claim=claims[0];
  assert.equal(state.claims,1);assert.equal(state.shown[0].rule_id,rule);assert.equal(state.shown[0].passive_claim_id,claim.claim_id);assert.equal(claim.target.shutdown_id,breaks[0].p_request_id);assert(claim.target.at_ms-claim.target.prior_at_ms>=120000);assert(claim.target.prior_at_ms>=claim.target.ended_ms);
  assert.deepEqual(writes,['complete_occurrence','complete_occurrence']);await page.screenshot({path:out+'/calm-return-real.png'});
  if(process.env.LIFEQUEST_QA_NAG_RECEIPT_REVIEW==='1'){
   await b('← Home').tap();await b('Chat with X').tap();const input=page.getByRole('textbox',{name:'Message X',exact:true}),panel=page.getByTestId('nag-receipt-review'),detail=page.getByTestId('nag-receipt-explanation');
   await input.waitFor();await b('Quick actions').tap();await page.getByRole('tab',{name:'Today',exact:true}).tap();await page.waitForFunction(()=>!!document.querySelector('[aria-label="Check open time"]')&&document.querySelector('[aria-label="Check open time"]').getAttribute('aria-disabled')!=='true');await b('Close quick actions').tap();
   const response=page.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/events')&&new URL(r.url()).searchParams.get('type')==='eq.nag_shown');await input.fill('Explain my recent X nudges');await b('Send message').tap();await panel.waitFor();assert((await response).ok());await panel.getByText('Checking saved messages…',{exact:true}).waitFor({state:'hidden'});
   const rows=panel.getByRole('button',{name:/^Review saved nudge /});if(await rows.count()){await panel.getByRole('button',{name:/^Review saved nudge 1: Welcome back,/}).tap();}await detail.waitFor();assert((await detail.innerText()).includes('The return-after-break rule was recorded'));assert((await panel.innerText()).includes('not prove you saw a message or that a phone alert arrived'));assert.deepEqual((await result()).shown,state.shown);assert.deepEqual(writes,['complete_occurrence','complete_occurrence']);await panel.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/actual-return-receipt.png'});
   await b('Close nudge review').tap();await b('Agenda').tap();await second.waitFor();console.log('Real F4 receipt explanation PASS: exact recorded return rule, no claim of delivery or extra writes.');
  }
  const attemptsBeforeReload=process.env.LIFEQUEST_QA_NAG_RECEIPT_REVIEW==='1'?(await result()).attempts:state.attempts;
  await page.reload();await second.waitFor();await until(async()=>(await result()).attempts>attemptsBeforeReload,'cold duplicate not checked');assert.deepEqual((await result()).shown,state.shown);assert.equal(await caption.count(),0);
  await second.tap();await until(async()=>await second.getAttribute('aria-checked')==='false','actual undo missing');assert.deepEqual((await result()).shown,state.shown);await t('0 Coins').waitFor();
  await b('← Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid');await t('Returning River').waitFor();assert.equal(await t('Review lecture notes').count(),0);assert.equal(await caption.count(),0);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(writes,['complete_occurrence','complete_occurrence','uncomplete_occurrence']);
  console.log('Real credential F4 PASS: actual 30s poke break, two real checks at least 2 minutes apart, exact claim/cold duplicate/undo, isolated owner, no reward or extra shutdown.');
 }catch(e){console.error({breaks:breaks.length,claims:claims.length,writes,errors});await page.screenshot({path:out+'/failure.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
