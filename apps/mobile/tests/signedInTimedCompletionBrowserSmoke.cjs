// Actual signed-in UI, same loopback fictional service as installed native.
// No injected auth/token, no fake device clock, no production access.
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-signed-in-timed';
fs.mkdirSync(out,{recursive:true});
const result=async email=>{const r=await fetch(fixture+'/qa/passive-result',{method:'POST',headers:{apikey:'local-signed-in-fixture-only','Content-Type':'application/json','X-LifeQuest-QA-Control':'local-fixture-clock'},body:JSON.stringify({email})});assert.equal(r.status,200);return r.json()};
async function until(check,label){for(let i=0;i<175;i++){if(await check())return;await new Promise(r=>setTimeout(r,150))}throw Error(label)}
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'UTC'});
  const page=await ctx.newPage(),errors=[],external=[],claims=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{
   if(r.method()!=='POST')return;
   if(r.url().endsWith('/rpc/claim_timed_completion_nag'))claims.push(r.postDataJSON().p_request);
   if(/\/rpc\/(complete_occurrence|uncomplete_occurrence|adjust_trust|claim_reward|purchase_reward|create_task)$/.test(r.url()))writes.push(r.url().split('/').at(-1));
  });
  await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===new URL(site).origin||u.origin===fixture)return r.continue();external.push(u.origin);return r.abort();});
  const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true});
  const login=async address=>{await page.getByLabel('Email',{exact:true}).fill(address);await page.getByLabel('Email',{exact:true}).press('Enter');await page.getByLabel('Password',{exact:true}).pressSequentially('fixturepass123',{delay:18});await page.getByLabel('Password',{exact:true}).press('Enter')};
  const logout=async()=>{await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor()};
  const caption=t('A little acknowledgment'),owners=[];
  try{
   await page.goto(site);
   for(const [email,name,label,other,rule,mode] of [
    ['early@example.invalid','Early Alder','Early notes','Scheduled notes','B4_task_marked_early','early'],
    ['on-time@example.invalid','On-time Ash','Scheduled notes','Early notes','B6_task_marked_on_time','on_time']
   ]){
    const fromWrites=writes.length,fromClaims=claims.length;
    await login(email);await t(name).waitFor();await t('0 Coins').waitFor();
    assert.deepEqual(await result(email),{attempts:0,claims:0,shown:[]});
    assert.equal(await caption.count(),0);await b('Agenda').tap();
    const task=page.getByRole('checkbox',{name:new RegExp(label)});await task.waitFor();assert.equal(await t(other).count(),0);await task.tap();
    await until(async()=>await task.getAttribute('aria-checked')==='true','actual task mark missing');
    await until(async()=>(await result(email)).shown.length===1,'actual timed cue missing');
    await caption.waitFor();const first=await result(email),own=claims[fromClaims];
    assert.equal(first.claims,1);assert.equal(first.shown[0].rule_id,rule);
    assert.match(first.shown[0].line_text,mode==='early'?/early|ahead/i:/time|schedule/i);
    assert.equal(first.shown[0].passive_claim_id,own.claim_id);assert.equal(own.rule_id,rule);assert.equal(own.target.mode,mode);
    assert.equal(own.target.kind,'timed_completion');assert.equal(own.reminder_key,'timed-completion/'+own.day);
    owners.push(own.owner_id);assert.deepEqual(writes.slice(fromWrites),['complete_occurrence']);
    await t('0 Coins').waitFor();await page.screenshot({path:out+'/'+mode+'-actual.png'});
    await page.reload();await task.waitFor();await until(async()=>(await result(email)).attempts>first.attempts,'fresh cold duplicate not exercised');
    const after=await result(email);assert.equal(after.claims,1);assert.deepEqual(after.shown,first.shown);
    assert.equal(claims[fromClaims+1].owner_id,own.owner_id);assert.deepEqual(claims[fromClaims+1].target,own.target);
    assert.notEqual(claims[fromClaims+1].claim_id,own.claim_id);assert.equal(await caption.count(),0);
    await task.tap();await until(async()=>await task.getAttribute('aria-checked')==='false','actual undo missing');
    assert.deepEqual((await result(email)).shown,first.shown);assert.deepEqual(writes.slice(fromWrites),['complete_occurrence','uncomplete_occurrence']);
    await b('← Home').tap();await t('0 Coins').waitFor();await logout();
    console.log('Real credential '+rule+' PASS: exact actual mark, cold duplicate refusal, owner isolation, undo and no extra rewards');
   }
   assert.notEqual(...owners);await login('returning@example.invalid');await t('Returning River').waitFor();await t('0 Coins').waitFor();
   assert.equal(await caption.count(),0);assert.equal(await t('Early notes').count(),0);assert.equal(await t('Scheduled notes').count(),0);
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  }catch(e){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});throw e;}finally{await ctx.close()}
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
