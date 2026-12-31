const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const width=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-natural-care',baseline=process.env.LIFEQUEST_NATURAL_CARE_BASELINE==='1';
const fixed=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);assert(Number.isFinite(+fixed));fs.mkdirSync(out,{recursive:true});
const day='2026-12-23',yesterday='2026-12-22';
const waterText='I drank 283 mL of water at 9:17 am today.';
const sleepText='I slept from yesterday at 11:13 pm to today at 7:41 am.';
const mealText='I had lunch at 10:37 am today.';
const readText='How much water did I drink today?';
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width,height:width===320?700:width===430?900:844},isMobile:true,hasTouch:true,timezoneId:width===430?'America/Los_Angeles':'Asia/Karachi',reducedMotion:width===430?'reduce':'no-preference'}),page=await ctx.newPage();
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),care=page.getByTestId('daily-care-screen'),editor=care.getByTestId('daily-care-editor'),errors=[],external=[],writes=[],network=[];
const hint='Private request. Details stay out of the saved chat draft and open separately for review.';
const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
const chat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor();};
const back=async()=>{await care.getByRole('button',{name:'Chat',exact:true}).tap();await f('Message X').waitFor();};
const send=async(msg,privateRequest=true)=>{await f('Message X').fill(msg);if(privateRequest)await t(hint).waitFor();await b('Send message').tap();};
const shot=async name=>{assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:out+'/'+name+'-'+width+'.png'});};
try{
 await page.clock.install({time:fixed});page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.postData())network.push(r.postData());if(r.method()==='POST'&&/\/rpc\/(create.*task|save_reviewed|complete_occurrence|uncomplete_occurrence|mark_prayer|x_rewards_action|adjust_trust|claim_reward|purchase_reward)/.test(new URL(r.url()).pathname)){if(r.postDataJSON()?.action!=='view')writes.push(r.url());}});
 await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===new URL(site).origin||u.origin===fixture)return r.continue();external.push(u.origin);return r.abort();});
 await page.goto(site);await login('agenda@example.invalid','Agenda Birch');await chat();await b('Chat history').tap();await b('Keep future messages').tap();await t('History is on · Saved on this device').waitFor();await b('Back to chat').tap();
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
 const key='@lifequest/daily-care/v1/'+owner,chatKey='@lifequest/device-chat-history/v1/'+owner;
 const read=()=>page.evaluate(k=>localStorage.getItem(k),key);
 if(baseline){
  await f('Message X').fill(waterText);assert.equal(await t(hint).count(),0);await b('Send message').tap();await t(waterText).waitFor();assert.equal(await care.count(),0);assert.equal(await read(),null);await shot('baseline-no-private-review');console.log('Confirmed previous natural record was ordinary chat, not private care review');return;
 }
 // A plain first-person report opens the existing private editor, never saves on Send.
 await send(waterText);await editor.waitFor();assert.equal(await f('Amount (mL)').inputValue(),'283');assert.equal(await f('Water date').inputValue(),day);assert.equal(await f('Water time').inputValue(),'09:17');assert.equal(await read(),null);await shot('water-review');await b('Cancel care record').tap();assert.equal(await read(),null);await back();
 await send(waterText);await editor.waitFor();await b('Save care record').tap();await t('Water · 283 mL').waitFor();await back();const first=await read();assert.equal(JSON.parse(first).entries.length,1);
 await send(waterText);await editor.waitFor();await b('Save care record').tap();await t('This identical care record is already saved. Nothing was added.').waitFor();assert.equal(await read(),first);await b('Cancel care record').tap();await back();
 await send(sleepText);await editor.waitFor();assert.equal(await f('Sleep start date').inputValue(),yesterday);assert.equal(await f('Sleep start time').inputValue(),'23:13');assert.equal(await f('Wake date').inputValue(),day);assert.equal(await f('Wake time').inputValue(),'07:41');assert.equal(await read(),first);await shot('sleep-review');await b('Save care record').tap();await t('Sleep · 8h 28m').waitFor();await back();
 await send(mealText);await editor.waitFor();assert.equal(await f('Meal date').inputValue(),day);assert.equal(await f('Meal time').inputValue(),'10:37');assert.equal(await b('Lunch').getAttribute('aria-pressed'),'true');await shot('meal-review');await b('Save care record').tap();await t('Lunch').waitFor();await back();
 const all=await read();assert.equal(JSON.parse(all).entries.length,3);
 await send('I had dinner at 8 pm today.');await editor.waitFor();await b('Save care record').tap();await t('Record a meal you actually had, not a future time.').first().waitFor();assert.equal(await read(),all);await b('Cancel care record').tap();await back();
 // Ambiguous natural report is blank, not a guessed clock or amount.
 await send('I drank 2 cups of water at 9 today.');await editor.waitFor();assert.equal(await f('Amount (mL)').inputValue(),'');assert.equal(await f('Water date').inputValue(),'');assert.equal(await f('Water time').inputValue(),'');await b('Cancel care record').tap();assert.equal(await read(),all);await back();
 await send(readText);await care.waitFor();await t('Water · 283 mL').waitFor();assert.equal(await care.getByRole('tab',{name:'Water',exact:true}).getAttribute('aria-selected'),'true');assert.equal(await t('Sleep · 8h 28m').count(),0);assert.equal(await editor.count(),0);await shot('saved-water-read');await back();
 await send('How long did I sleep today?');await care.waitFor();await t('Sleep · 8h 28m').waitFor();await back();
 await send('How many meals did I eat today?');await care.waitFor();await t('Lunch').waitFor();await back();
 await send('I slept badly',false);await t('I slept badly').waitFor();assert.equal(await care.count(),0);
 await page.waitForFunction(k=>{const r=localStorage.getItem(k);return r&&JSON.parse(r).draft==='';},chatKey);
 const transcript=await page.evaluate(k=>localStorage.getItem(k),chatKey);
 const sensitive=/283 mL|9:17 am|11:13 pm|7:41 am|10:37 am|2 cups of water|How much water did I drink|How long did I sleep|How many meals did I eat/i;
 assert(!sensitive.test(transcript));assert(!network.some(body=>sensitive.test(body)));assert.equal(await read(),all);
 await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await chat();await send(readText);await care.waitFor();await care.getByTestId('water-total').getByText('0 mL',{exact:true}).waitFor();assert.equal(await t('Water · 283 mL').count(),0);assert.equal(await read(),all);
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('Natural private care: reviewed water, overnight sleep and meal, ambiguity, readback, transcript and owner isolation PASS '+width);
}catch(e){await page.screenshot({path:out+'/failure-'+width+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
