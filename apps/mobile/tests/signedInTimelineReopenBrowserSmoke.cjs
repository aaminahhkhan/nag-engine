const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844;
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-reopen-timeline',clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true}),timeline=page.getByTestId('agenda-timeline'),filter=()=>timeline.getByRole('button',{name:'Filter timeline sources',exact:true}),errors=[],writes=[],external=[];
const send=async value=>{await f('Message X').fill(value);await b('Send message').tap();};
const ready=async()=>{await b('Quick actions').tap();await page.getByRole('tab',{name:'Today',exact:true}).tap();const check=b('Check open time');await check.waitFor();await page.waitForFunction(()=>document.querySelector('[aria-label="Check open time"]')?.getAttribute('aria-disabled')!=='true');await b('Close quick actions').tap();};
let fixtureNow=clock.toISOString().replace('.000Z','+00:00');
const advance=async seconds=>{
 const r=await fetch(fixture+'/qa/advance-calendar',{method:'POST',headers:{apikey:'local-signed-in-fixture-only','Content-Type':'application/json','X-LifeQuest-QA-Control':'local-fixture-clock'},body:JSON.stringify({expected_now:fixtureNow,seconds})});
 assert.equal(r.status,200,await r.clone().text());fixtureNow=(await r.json()).now;await page.clock.fastForward(seconds*1000);
};
await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}if(/\/rpc\/(create.*task|save_reviewed_task|complete_occurrence|uncomplete_occurrence|move_task|adjust_trust|claim_reward|purchase_reward)/.test(u.pathname))writes.push(u.pathname);return route.continue();});
try{
 await page.goto(site);await f('Email').fill('agenda@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Agenda Birch').waitFor();await b('Chat with X').tap();await f('Message X').waitFor();await ready();
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/protected-time/v1/'+owner,stored=()=>page.evaluate(k=>localStorage.getItem(k),key);
 if(process.env.LIFEQUEST_TIMELINE_PAST==='1'){
  const original=await stored();await send('What do I have today?');await page.getByTestId('dated-life-overview').waitFor();await b('Open Agenda timeline').tap();await heading('Agenda for 23 Dec 2026').waitFor();await filter().waitFor();
  await advance(5*60);await t('Calendar changed').waitFor();await timeline.getByTestId('timeline-stale-date').waitFor();
  await t('This date is outside your current seven-day Timeline. Show all dates to return to your plan.').waitFor();
  assert.equal(await b('Reopen 23 Dec 2026').count(),0);assert.equal(await b('Add task on selected date').isEnabled(),false);assert.equal(await filter().count(),0);
  await page.screenshot({path:out+'/past-date-refused-'+w+'.png'});await b('Show all dates').tap();await heading('Today and ahead').waitFor();
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(external,[]);assert.equal(await stored(),original);console.log('PASS '+w+' past date refused after independently confirmed rollover; current timeline restored');return;
 }
 await send('Protect time for rest tomorrow at 8 pm for 30 minutes');await heading('Review personal time').waitFor();const exactDay=await f('Window date').inputValue();assert.equal(exactDay,'2026-12-24');await f('Window name').fill('Rollover rest');await b('Save window').tap();await t('Rollover rest').waitFor();await b('Chat').tap();await f('Message X').waitFor();await ready();
 const original=await stored();assert(original.includes('Rollover rest'));
 await send('What do I have tomorrow?');await page.getByTestId('dated-life-overview').getByText(/Rollover rest/).waitFor();await b('Open Agenda timeline').tap();await heading('Agenda for 24 Dec 2026').waitFor();const rest=timeline.getByRole('button',{name:/^Open Rollover rest ·/});await rest.waitFor();
 await filter().tap();await timeline.getByRole('radio',{name:'Prayer',exact:true}).tap();await heading('No matching entries').waitFor();assert.equal(await rest.count(),0);
 await advance(5*60);await t('Calendar changed').waitFor();assert.equal(await filter().count(),0);assert.equal(await rest.count(),0);assert.equal(await b('Add task on selected date').isEnabled(),false);assert.equal(await stored(),original);
 await page.screenshot({path:out+'/stale-timeline-before-'+w+'.png'});
 const reopen=timeline.getByRole('button',{name:'Reopen 24 Dec 2026',exact:true});
 await reopen.waitFor({timeout:15000});assert.equal(await reopen.count(),1,'The exact date should be reopenable after refreshing the profile calendar');await page.waitForFunction(()=>document.querySelector('[aria-label="Reopen 24 Dec 2026"]')?.getAttribute('aria-disabled')!=='true');const box=await reopen.boundingBox();assert(box&&box.height>=44&&box.width>=44&&box.x>=0&&box.x+box.width<=w);
 await page.screenshot({path:out+'/stale-timeline-ready-'+w+'.png'});
 if(w===430){await reopen.focus();await page.keyboard.press('Enter');}else await reopen.tap();await heading('Agenda for 24 Dec 2026').waitFor();await filter().waitFor();await heading('No matching entries').waitFor();assert.equal(await rest.count(),0);
 await timeline.getByRole('button',{name:'Clear source filter',exact:true}).tap();await rest.waitFor();assert.equal(await b('Add task on selected date').isEnabled(),true);assert.equal(await stored(),original);
 await page.screenshot({path:out+'/reopened-timeline-'+w+'.png'});
 assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(external,[]);assert.equal(await stored(),original);console.log('PASS '+w+' authored protection, true rollover refusal, exact re-open, retained source filter and zero mutations');
}catch(e){console.error(e,(await page.locator('body').innerText().catch(()=>'' )).slice(-1600));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});process.exitCode=1;}
finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
