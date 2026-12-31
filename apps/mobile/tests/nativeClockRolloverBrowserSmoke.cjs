// Diagnostic for the isolated *ticking* HTTP fixture. This uses real elapsed
// seconds and the same exact signed-in web export; it does not pretend to be
// installed Android evidence or replace the required native rollover phase.
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/native-clock-browser-check';
const offset=Number(process.env.LIFEQUEST_QA_NATIVE_CLOCK_OFFSET_SECONDS),width=Number(process.env.LIFEQUEST_AUTH_WIDTH||390);
assert(Number.isInteger(offset)&&Math.abs(offset)<=86400);fs.mkdirSync(out,{recursive:true});
const aligned=()=>Date.now()+offset*1000,day=ms=>new Date(ms).toISOString().slice(0,10);
(async()=>{const browser=await chromium.launch({headless:true});const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,timezoneId:'UTC'}),page=await ctx.newPage(),errors=[],external=[],writes=[];
const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),h=n=>page.getByRole('heading',{name:n,exact:true}),review=page.getByTestId('daily-review');let step='sign in';
const send=async s=>{await f('Message X').waitFor();await f('Message X').fill(s);await b('Send message').tap();};
const snap=async n=>page.screenshot({path:out+'/'+n+'.png'});
try{
 const initial=aligned(),oldDay=day(initial),nextDay=day(Date.parse(oldDay+'T00:00:00Z')+86400000),boundary=Date.parse(nextDay+'T00:00:00Z');
 assert(boundary-initial>=35000&&boundary-initial<=180000,'Start within bounded real minutes of fixture midnight');
 // Playwright's installed clock starts at the fixture-aligned origin and
 // runs at ordinary real speed. Never fastForward or setSystemTime here.
 await page.clock.install({time:new Date(initial)});page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',r=>{const req=r.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return r.continue();if(u.origin!==fixture){external.push(u.origin);return r.abort();}if(/\/rpc\/(.*(?:create.*task|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|claim_reward))/.test(u.pathname)||req.method()==='PATCH'||req.method()==='DELETE')writes.push(u.pathname);return r.continue();});
 await page.goto(site);await f('Email').fill('returning@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Returning River').waitFor();await t('River private task').waitFor();await t('0 Coins').waitFor();
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([key])=>/^sb-.*-auth-token$/.test(key))[1]).user.id),key='@lifequest/day-reviews/v1/'+owner,read=()=>page.evaluate(k=>localStorage.getItem(k),key);
 await b('Chat with X').tap();await send('Morning check-in');await review.waitFor();await t(oldDay+' · UTC').waitFor();await b('Save private check-in').waitFor();await f('Private check-in note').fill('Unconfirmed old-day diagnostic');const original=await read();assert.equal(day(aligned()),oldDay);await snap('before-real-midnight');
 step='real elapsed rollover';const waitStart=performance.now(),wallStart=await page.evaluate(()=>Date.now());await new Promise(resolve=>setTimeout(resolve,Math.max(0,boundary-aligned())+1200));const elapsed=performance.now()-waitStart,clientWall=await page.evaluate(()=>Date.now());assert(Math.abs((clientWall-wallStart)-elapsed)<3500,'Client clock must tick at actual elapsed speed');
 await t('Your profile day changed. Close this review and open the new day.').waitFor({timeout:90000});assert.equal(await b('Save private check-in').count(),0);assert.equal(await read(),original);await snap('actual-midnight-stale-refusal');
 step='explicit stale draft close and exact new day';await b('Close check-in').tap();await t('Leave this unfinished check-in?').waitFor();await b('Discard changes and close').tap();await send('Daily review history');await h('Your check-in history').waitFor();await t('No check-ins saved yet.').waitFor();await b('Close check-in').tap();await send('Morning check-in');await review.waitFor();await t(nextDay+' · UTC').waitFor();await b('Save private check-in').waitFor();assert.equal(await f('Private check-in note').inputValue(),'');assert.equal(await read(),original);await snap('exact-fresh-day');await b('Close check-in').tap();await b('Home').tap();await t('0 Coins').waitFor();
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log(`PASS: ticking aligned fictional HTTP fixture ${oldDay} → ${nextDay}, ${Math.round(elapsed/1000)} real seconds; stale unsaved check-in refused, exact new date reopened, wallet unchanged.`);
}catch(e){console.error('FAIL '+step,e,await page.locator('body').innerText().catch(()=>''),{errors,external,writes});await snap('failure').catch(()=>{});process.exitCode=1;}finally{await ctx.close();await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
