const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844;
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-exact-date',clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true}),errors=[],writes=[],external=[],reads=[];
const send=async v=>{await f('Message X').fill(v);await b('Send message').tap();};
const ready=async()=>{await b('Quick actions').tap();await page.getByRole('tab',{name:'Today',exact:true}).tap();await b('Check open time').waitFor();await page.waitForFunction(()=>document.querySelector('[aria-label="Check open time"]')?.getAttribute('aria-disabled')!=='true');await b('Close quick actions').tap();};
await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
 if(/\/rpc\/reviewed_agenda_plan_snapshot$/.test(u.pathname))reads.push(route.request().postDataJSON());
 if(/\/rpc\/(create.*task|save_reviewed_task|complete_occurrence|uncomplete_occurrence|move_task|adjust_trust|claim_reward|purchase_reward|save_agenda)/.test(u.pathname))writes.push(u.pathname);
 return route.continue();});
try{
 await page.goto(site);await f('Email').fill('agenda@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Agenda Birch').waitFor();await b('Chat with X').tap();await f('Message X').waitFor();await ready();
 await send('When am I free on 2026-12-31?');await page.getByText(/Choose today, tomorrow or an exact date in the next seven days/).waitFor();assert.equal(await reads.length,0);
 await send('Check my free time on December 29, 2026 from 6 am to 8:30 am');await t('Check open time').waitFor();await t('29 Dec 2026').waitFor();assert.equal(await f('Window start').inputValue(),'06:00');assert.equal(await f('Window end').inputValue(),'08:30');await b('Chat').tap();await f('Message X').waitFor();await ready();
 const query='Check my free time on 2026-12-24 from 6 am to 8:30 am';
 await send(query);await t('Tomorrow · 24 Dec 2026').waitFor();assert.equal(await f('Window start').inputValue(),'06:00');assert.equal(await f('Window end').inputValue(),'08:30');
 const rr=await fetch(fixture+'/qa/advance-calendar',{method:'POST',headers:{apikey:'local-signed-in-fixture-only','Content-Type':'application/json','X-LifeQuest-QA-Control':'local-fixture-clock'},body:JSON.stringify({expected_now:clock.toISOString().replace('.000Z','+00:00'),seconds:300})});assert.equal(rr.status,200);
 await page.clock.fastForward(300000);const stale=page.getByTestId('planning-calendar-reselect');await stale.waitFor();assert.equal(await f('Window start').inputValue(),'');assert.equal(await f('Window end').inputValue(),'');
 await f('Window start').fill('06:00');await f('Window end').fill('08:30');assert.equal(await b('Check unassigned time').isEnabled(),false);assert.equal(await b('Review time overlaps').isEnabled(),false);assert.equal(reads.length,0);
 await page.waitForFunction(()=>[...document.querySelectorAll('[role=button]')].some(e=>e.textContent==='Use 24 Dec 2026'&&e.getAttribute('aria-disabled')!=='true'));
 const noticeBounds=await stale.boundingBox();assert(noticeBounds&&noticeBounds.y>=0&&noticeBounds.y+noticeBounds.height<=h);
 await page.screenshot({path:out+'/exact-date-stale-'+w+'.png'});
 if(w===430){await b('Use 24 Dec 2026').focus();await page.keyboard.press('Enter');}else await b('Use 24 Dec 2026').tap();
 await stale.waitFor({state:'detached'});await f('Rest minutes at start').fill('5');await b('Check unassigned time').tap();await heading('145 min unassigned').waitFor();await page.getByText(/24 Dec 2026 · 06:00–08:30 · UTC/).waitFor();assert.equal(reads.at(-1).target_day,'2026-12-24');
 await page.screenshot({path:out+'/exact-date-open-'+w+'.png'});
 await b('Keep time free').tap();await f('Message X').waitFor();await ready();
 await send('Plan my day on 2026-12-24');await t('Plan your day').waitFor();await t('Today · 24 Dec 2026').waitFor();assert.equal(await f('Window start').inputValue(),'');assert.equal(await f('Window end').inputValue(),'');assert.equal(await page.getByRole('radio',{name:'Study first',exact:true}).getAttribute('aria-checked'),'true');
 await f('Window start').fill('06:00');await f('Window end').fill('08:30');await f('Rest minutes at start').fill('5');await b('Review tasks and study').tap();await page.getByText(/Cedar|Birch read chapter|Birch write notes/).last().waitFor();assert.equal(reads.at(-1).target_day,'2026-12-24');await page.screenshot({path:out+'/exact-date-mixed-'+w+'.png'});
 assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(external,[]);console.log('PASS '+w+' exact future/named date, invalid refusal, actual rollover draft reconfirmation, no implicit reads/writes and exact mixed day');
}catch(e){console.error(e,(await page.locator('body').innerText().catch(()=>'' )).slice(-2000));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});process.exitCode=1;}
finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
