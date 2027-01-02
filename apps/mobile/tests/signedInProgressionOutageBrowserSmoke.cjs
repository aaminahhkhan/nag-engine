const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/progression-outage',baseline=process.env.LIFEQUEST_PROGRESSION_OUTAGE_BASELINE==='1';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),home=page.getByTestId('home-blue-hour'),stats=home.getByTestId('home-header-flow'),errors=[],writes=[],external=[];
let fault='outage',reads=0,track=false,step='sign in';
const screenshot=async label=>{await page.clock.runFor(150);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/'+label+'-'+w+'.png'});};
const status=async()=>{await t('Progression unavailable. Refresh to check your saved balance.').waitFor();await stats.getByText('— Coins',{exact:true}).waitFor();await stats.getByText('— XP',{exact:true}).waitFor();await stats.getByText('Lv.—',{exact:true}).waitFor();assert.equal(await stats.getByText('0 Coins',{exact:true}).count(),0);assert.equal(await stats.getByTestId('trust-meter-fill').count(),0);assert.equal(await stats.getByText('0d',{exact:true}).count(),0);};
const verified=async()=>{await stats.getByText('20 Coins',{exact:true}).waitFor();await stats.getByText('125 XP',{exact:true}).waitFor();await stats.getByText('Lv.2',{exact:true}).waitFor();await stats.getByTestId('trust-meter-fill').waitFor();assert.equal(await t('Progression unavailable. Refresh to check your saved balance.').count(),0);};
try{
 await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',async route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
  if(track&&(['PATCH','DELETE'].includes(req.method())||/\/rpc\/(.*(?:create.*task|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|claim_reward|record_prayer|mark_prayer|claim_passive_nag))/.test(u.pathname)))writes.push(u.pathname);
  if(u.pathname.endsWith('/rest/v1/user_state')&&req.method()==='GET'){
   reads++;if(fault==='outage')return route.fulfill({status:503,headers:{'access-control-allow-origin':'*'},json:{message:'Fictional progression read unavailable'}});
   if(fault==='foreign'||fault==='malformed'){const response=await route.fetch(),row=await response.json();return route.fulfill({response,json:fault==='foreign'?{...row,user_id:'00000000-0000-4000-8000-000000009999',coins:9999}:{...row,coins:null}});}
  }
  return route.continue();
 });
 await page.goto(site);await f('Email').fill('agenda@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Agenda Birch').waitFor();await t('Fictional progression read unavailable').waitFor();track=true;
 if(baseline){await stats.getByText('0 Coins',{exact:true}).waitFor();await stats.getByText('0 XP',{exact:true}).waitFor();await stats.getByText('Lv.1',{exact:true}).waitFor();await screenshot('cold-false-zero');fault='ok';await b('Refresh').tap();await verified();fault='outage';await b('Refresh').tap();await t('Fictional progression read unavailable').waitFor();await stats.getByText('20 Coins',{exact:true}).waitFor();await screenshot('warm-stale-balance');console.log('BASELINE: cold fake zero; warm last balance shown as verified despite failure');return;}
 await status();await screenshot('cold-unavailable');
 // Planner remains available independently of the progression read.
 await b('Agenda').tap();await t('Birch chat check').waitFor();await t('— Coins').waitFor();await t('— XP').waitFor();await b('← Home').tap();await status();
 step='reconnect confirmed progression';fault='ok';await b('Refresh').tap();await verified();await screenshot('confirmed');
 step='warm failure';fault='outage';await b('Refresh').tap();await t('Fictional progression read unavailable').waitFor();await status();await screenshot('warm-unavailable');
 await b('Open player profile').tap();await t('Waiting for verified saved progression. No level or balance is assumed.').waitFor();assert.equal(await t('20 Coins').count(),0);await b('Home').tap();await status();await b('Progress journal').tap();await t('Waiting for your saved progression.').waitFor();assert.equal(await t('Wallet Coins').count(),0);await b('Home').tap();await status();
 step='foreign and malformed responses';for(const mode of ['foreign','malformed']){fault=mode;const before=reads;await Promise.all([page.waitForResponse(r=>r.url().includes('/rest/v1/user_state')),b('Refresh').tap()]);assert(reads>before);await t('Could not verify saved progression. Nothing was changed.').waitFor();await status();assert.equal(await stats.getByText('9999 Coins',{exact:true}).count(),0);fault='ok';await b('Refresh').tap();await verified();}
 fault='ok';await b('Refresh').tap();await verified();await page.reload();await t('Agenda Birch').waitFor();await verified();
 assert.deepEqual(writes,[]);
 step='independent real timed reminder while progression unavailable';
 track=false;await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();
 fault='outage';await f('Email').fill('passive@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Reminder Birch').waitFor();await status();
 const receipt=async()=>{const r=await page.request.post(fixture+'/qa/passive-result',{headers:{apikey:'local-signed-in-fixture-only','X-LifeQuest-QA-Control':'local-fixture-clock'},data:{email:'passive@example.invalid'}});assert(r.ok());return r.json();};
 await page.clock.fastForward(32_000);assert.equal((await receipt()).attempts,0,'No passive claim from default progression');assert.equal((await receipt()).shown.length,0);
 fault='ok';await b('Refresh').tap();await stats.getByText('0 Coins',{exact:true}).waitFor();let recorded;
 for(let i=0;i<80;i++){recorded=await receipt();if(recorded.shown.length)break;await page.clock.runFor(250);}
 assert.equal(recorded.claims,1);assert.equal(recorded.shown.length,1);assert.match(recorded.shown[0].line_text,/Birch timed stretch/);
 await screenshot('recovered-timed-reminder');assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log(w+'px progression: cold/warm outage and malformed/foreign state refused, real recovery and planner intact PASS');
}catch(e){console.error('FAIL',step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(0,5000),{errors,writes,external});await screenshot('failure').catch(()=>{});process.exitCode=1;}finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
