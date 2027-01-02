// Real credentials, real loopback server clock and normal task entry.
// No injected session, fake device time, or private production records.
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-quick-real';
const email='quick-check@example.invalid',rule='D5_quick_checkmarks';fs.mkdirSync(out,{recursive:true});
const result=async()=>{const r=await fetch(fixture+'/qa/passive-result',{method:'POST',headers:{apikey:'local-signed-in-fixture-only','Content-Type':'application/json','X-LifeQuest-QA-Control':'local-fixture-clock'},body:JSON.stringify({email})});assert.equal(r.status,200);return r.json()};
async function until(f,label){for(let i=0;i<175;i++){if(await f())return;await new Promise(r=>setTimeout(r,150))}throw Error(label)}
(async()=>{const browser=await chromium.launch({headless:true});try{const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'UTC'}),page=await ctx.newPage(),errors=[],external=[],claims=[],writes=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.method()!=='POST')return;if(r.url().endsWith('/rpc/claim_timed_completion_nag'))claims.push(r.postDataJSON().p_request);if(/\/rpc\/(save_reviewed_task_creation|complete_occurrence|uncomplete_occurrence|adjust_trust|claim_reward|purchase_reward|create_task)$/.test(r.url()))writes.push(r.url().split('/').at(-1));});
 await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===new URL(site).origin||u.origin===fixture)return r.continue();external.push(u.origin);return r.abort();});
 const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),dialog=page.getByRole('dialog'),caption=t('A little acknowledgment');
 const login=async address=>{await page.getByLabel('Email',{exact:true}).fill(address);await page.getByLabel('Email',{exact:true}).press('Enter');await page.getByLabel('Password',{exact:true}).pressSequentially('fixturepass123',{delay:18});await page.getByLabel('Password',{exact:true}).press('Enter');};
 const addMark=async title=>{await b('Add task').first().tap();await dialog.waitFor();await dialog.getByRole('textbox',{name:'Task title'}).fill(title);await dialog.getByRole('button',{name:'Add task',exact:true}).tap();await dialog.waitFor({state:'hidden'});const task=page.getByRole('checkbox',{name:new RegExp(title)});await task.waitFor();await task.tap();await until(async()=>await task.getAttribute('aria-checked')==='true','actual mark missing');return task;};
 try{
  await page.goto(site);await login(email);await t('Quick Rowan').waitFor();await t('0 Coins').waitFor();await b('Agenda').tap();
  assert.deepEqual(await result(),{attempts:0,claims:0,shown:[]});
  await addMark('Read one note');assert.equal((await result()).claims,0);await new Promise(r=>setTimeout(r,16000));const second=await addMark('Put notes away');
  await until(async()=>(await result()).shown.length===1,'real clock quick cue missing');await caption.waitFor();const state=await result(),claim=claims[0];assert.equal(state.claims,1);assert.equal(state.shown[0].rule_id,rule);assert.equal(state.shown[0].passive_claim_id,claim.claim_id);
  assert.equal(claim.target.mode,'instant');assert(claim.target.at_ms-claim.target.created_ms<=10000);assert(claim.target.prior_at_ms-claim.target.prior_created_ms<=10000);
  assert.deepEqual(writes,['save_reviewed_task_creation','complete_occurrence','save_reviewed_task_creation','complete_occurrence']);
  await page.screenshot({path:out+'/quick-real.png'});await page.reload();await second.waitFor();await until(async()=>(await result()).attempts>state.attempts,'cold duplicate not checked');assert.deepEqual((await result()).shown,state.shown);assert.equal(await caption.count(),0);
  await second.tap();await until(async()=>await second.getAttribute('aria-checked')==='false','actual undo missing');assert.deepEqual((await result()).shown,state.shown);await t('0 Coins').waitFor();await b('← Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid');await t('Returning River').waitFor();assert.equal(await t('Read one note').count(),0);assert.equal(await caption.count(),0);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(writes,['save_reviewed_task_creation','complete_occurrence','save_reviewed_task_creation','complete_occurrence','uncomplete_occurrence']);
  console.log('Real credential D5 PASS: independent owner, two ordinary creations and real-clock marks, one exact receipt/cold duplicate/undo and no extra reward.');
 }catch(e){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
