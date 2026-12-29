const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844;
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-care-rollover',clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),care=page.getByTestId('daily-care-screen'),water=page.getByTestId('water-total'),errors=[],writes=[],external=[];
await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}if(/\/rpc\/(create.*task|save_reviewed_task|complete_occurrence|uncomplete_occurrence|move_task|adjust_trust|claim_reward|purchase_reward)/.test(u.pathname))writes.push(u.pathname);return route.continue();});
try{
 await page.goto(site);await f('Email').fill('agenda@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Agenda Birch').waitFor();
 const helpCare=async()=>{await b('Help').tap();await b('Water & sleep log').tap();await care.waitFor();};
 await helpCare();await water.getByText('0 mL',{exact:true}).waitFor();await b('Record water').tap();const day=await f('Water date').inputValue();assert.equal(day,'2026-12-23');await b('250 mL').tap();await b('Save care record').tap();await water.getByText('250 mL',{exact:true}).waitFor();
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/daily-care/v1/'+owner,stored=()=>page.evaluate(k=>localStorage.getItem(k),key);const original=await stored();assert(original.includes(day));
 await b('Help').tap();await b('Home').tap();
 const r=await fetch(fixture+'/qa/advance-calendar',{method:'POST',headers:{apikey:'local-signed-in-fixture-only','Content-Type':'application/json','X-LifeQuest-QA-Control':'local-fixture-clock'},body:JSON.stringify({expected_now:clock.toISOString().replace('.000Z','+00:00'),seconds:300})});assert.equal(r.status,200);await page.clock.fastForward(300000);await helpCare();
 await water.getByText('0 mL',{exact:true}).waitFor();await b('Choose record date').tap();assert.equal(await f('View date').inputValue(),'2026-12-24');
 await f('View date').fill(day);await b('Show date').tap();await water.getByText('250 mL',{exact:true}).waitFor();await t('Water · 250 mL').waitFor();assert.equal(await stored(),original);
 await page.screenshot({path:out+'/care-original-day-'+w+'.png'});
 assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(external,[]);console.log('PASS '+w+' water recorded before midnight, new Help Today empty, exact original date recovered without mutation');
}catch(e){console.error(e,(await page.locator('body').innerText().catch(()=>'' )).slice(-1600));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});process.exitCode=1;}
finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
