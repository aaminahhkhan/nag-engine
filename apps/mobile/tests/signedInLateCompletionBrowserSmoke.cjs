// Exercise the actual signed-in UI against the same isolated, exact loopback
// contract as the native evidence phase. No injected auth, fake app clock,
// token or production connection. The real database tests prove source rules.
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-signed-in-late';
const email='late@example.invalid';
fs.mkdirSync(out,{recursive:true});
const result=async()=>{const r=await fetch(fixture+'/qa/passive-result',{method:'POST',headers:{apikey:'local-signed-in-fixture-only','Content-Type':'application/json','X-LifeQuest-QA-Control':'local-fixture-clock'},body:JSON.stringify({email})});assert.equal(r.status,200);return r.json()};
async function until(check,label){for(let i=0;i<140;i++){if(await check())return;await new Promise(r=>setTimeout(r,150));}throw Error(label)}
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'UTC'});
  const page=await ctx.newPage(),errors=[],external=[],claims=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{
   if(r.method()!=='POST')return;
   if(r.url().endsWith('/rpc/claim_late_completion_nag'))claims.push(r.postDataJSON().p_request);
   if(/\/rpc\/(complete_occurrence|uncomplete_occurrence|adjust_trust|claim_reward|purchase_reward|create_task)$/.test(r.url()))writes.push(r.url().split('/').at(-1));
  });
  await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===new URL(site).origin||u.origin===fixture)return r.continue();external.push(u.origin);return r.abort();});
  const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true});
  const login=async address=>{await page.getByLabel('Email',{exact:true}).fill(address);await page.getByLabel('Email',{exact:true}).press('Enter');await page.getByLabel('Password',{exact:true}).pressSequentially('fixturepass123',{delay:18});await page.getByLabel('Password',{exact:true}).press('Enter')};
  const logout=async()=>{await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor()};
  const caption=t('A late-night check-in');
  try{
   await page.goto(site);await login(email);await t('Night Cedar').waitFor();await t('0 Coins').waitFor();
   assert.deepEqual(await result(),{attempts:0,claims:0,shown:[]});await b('Agenda').tap();
   const task=page.getByRole('checkbox',{name:/Night notes/});await task.waitFor();await task.tap();
   await until(async()=>await task.getAttribute('aria-checked')==='true','actual task mark missing');
   await until(async()=>(await result()).shown.length===1,'actual late cue missing');
   await caption.waitFor();const first=await result();
   assert.equal(first.claims,1);assert.equal(first.shown[0].rule_id,'D6_late_pattern');assert.match(first.shown[0].line_text,/\?/);
   assert.equal(first.shown[0].passive_claim_id,claims[0].claim_id);assert.equal(claims[0].target.pattern,true);
   assert.deepEqual(writes,['complete_occurrence']);await page.screenshot({path:out+'/signed-in-late-pattern.png'});
   await page.reload();await task.waitFor();await until(async()=>(await result()).attempts>first.attempts,'fresh cold duplicate not exercised');
   const after=await result();assert.equal(after.claims,1);assert.deepEqual(after.shown,first.shown);
   assert(claims.some(c=>c.rule_id==='D6_late_completion'),'post-pattern ordinary cross-rule duplicate exercised');
   assert.equal(await caption.count(),0);await task.tap();await until(async()=>await task.getAttribute('aria-checked')==='false','actual undo missing');
   assert.deepEqual((await result()).shown,first.shown);assert.deepEqual(writes,['complete_occurrence','uncomplete_occurrence']);
   await b('← Home').tap();await t('0 Coins').waitFor();await logout();
   await login('returning@example.invalid');await t('Returning River').waitFor();await t('0 Coins').waitFor();
   assert.equal(await caption.count(),0);assert.equal(await t('Night notes').count(),0);
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
   console.log('Real credential fictional late-task contract: actual pattern claim, cold cross-rule duplicate, undo and separate owner PASS');
  }catch(e){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});throw e;}finally{await ctx.close()}
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
