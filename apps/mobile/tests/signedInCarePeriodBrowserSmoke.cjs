const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const width=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-care-period';
const fixed=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);assert(Number.isFinite(+fixed));fs.mkdirSync(out,{recursive:true});
const day='2026-12-23',shift=n=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width,height:width===320?700:width===430?900:844},isMobile:true,hasTouch:true,timezoneId:width===430?'America/Los_Angeles':'Asia/Karachi',reducedMotion:width===430?'reduce':'no-preference'}),page=await ctx.newPage();
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),care=page.getByTestId('daily-care-screen'),history=care.getByTestId('care-history'),editor=care.getByTestId('daily-care-editor'),errors=[],external=[],writes=[],network=[];
const ht=n=>history.getByText(n,{exact:true}),row=d=>history.getByTestId('care-history-day-'+d),tab=n=>history.getByRole('tab',{name:n,exact:true});
const range=history.getByTestId('care-history-range'),water=history.getByTestId('care-week-water-total'),sleep=history.getByTestId('care-week-sleep-total'),meal=history.getByTestId('care-week-meal-total');
const open=async msg=>{await f('Message X').fill(msg);await t('Private request. Details stay out of the saved chat draft and open separately for review.').waitFor();await b('Send message').tap();await care.waitFor();};
const back=async()=>{await care.getByRole('button',{name:'Chat',exact:true}).tap();await f('Message X').waitFor();};
const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
const signout=async()=>{await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();};
const countRows=async expected=>assert.equal(await history.locator('[data-testid^="care-history-day-"]').count(),expected);
const record=async(msg,value)=>{await open(msg);await editor.waitFor();await b('Save care record').tap();await t(value).waitFor();await back();};
const assertTotals=async(w,s,m)=>{await water.getByText(w,{exact:true}).waitFor();await sleep.getByText(s,{exact:true}).waitFor();await meal.getByText(m,{exact:true}).waitFor();};
const stored=key=>page.evaluate(k=>localStorage.getItem(k),key);
try{
 await page.clock.install({time:fixed});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(r.postData())network.push(r.postData());if(r.method()==='POST'&&/\/rpc\/(create.*task|save_reviewed|complete_occurrence|uncomplete_occurrence|mark_prayer|x_rewards_action|adjust_trust|claim_reward|purchase_reward)/.test(new URL(r.url()).pathname)){const data=r.postDataJSON()??{};if(data.action==='view')return;writes.push(r.url());}});
 await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===new URL(site).origin||u.origin===fixture)return r.continue();external.push(u.origin);return r.abort();});
 await page.goto(site);await login('agenda@example.invalid','Agenda Birch');await b('Chat with X').tap();await f('Message X').waitFor();
 await b('Chat history').tap();await b('Keep future messages').tap();await t('History is on · Saved on this device').waitFor();await b('Back to chat').tap();
 // Create records through the real private UI, with an excluded boundary and an actual overnight interval.
 await record('Log water: 137 mL at 08:23 today','Water · 137 mL');
 await record('Log water: 241 mL at 08:23 on '+shift(-13),'Water · 241 mL');
 await record('Log water: 389 mL at 08:23 on '+shift(-29),'Water · 389 mL');
 await record('Log water: 997 mL at 08:23 on '+shift(-30),'Water · 997 mL');
 await record('Log sleep: on '+shift(-2)+' at 11 pm to on '+shift(-1)+' at 7 am','Sleep · 8h 0m');
 await record('Log meal: Lunch at 12:37 on '+shift(-15),'Lunch');
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
 const key='@lifequest/daily-care/v1/'+owner,chatKey='@lifequest/device-chat-history/v1/'+owner;
 const before=await stored(key);assert.equal(JSON.parse(before).entries.length,6);
 // Ordinary Help entry: compare original 7-day overview, then the full 14 and 30-day ranges.
 await b('Home').tap();await b('Help').tap();await b('Water & sleep log').tap();await care.waitFor();
 await care.getByRole('tab',{name:'7-day history',exact:true}).tap();await ht('Your 7-day history').waitFor();
 await assertTotals('137 mL','8h 0m','Not logged');await countRows(7);
 await page.screenshot({path:out+'/period-7-'+width+'.png'});
 for(const label of ['7 days','14 days','30 days']){const box=await tab(label).boundingBox();assert(box&&box.width>=44&&box.height>=44&&box.x>=0&&box.x+box.width<=width);}
 if(width===390){await tab('7 days').focus();await page.keyboard.press('ArrowRight');}else await tab('14 days').tap();
 await ht('Your 14-day history').waitFor();assert.equal(await tab('14 days').getAttribute('aria-selected'),'true');await assertTotals('378 mL','8h 0m','Not logged');
 assert.equal(await range.innerText(),'10 Dec 2026 – 23 Dec 2026');await countRows(7);await ht('Dates 1–7 of 14').waitFor();
 await b('Older dates in this period').tap();await ht('Dates 8–14 of 14').waitFor();await row(shift(-13)).getByText('241 mL',{exact:true}).waitFor();assert.equal(await row(day).count(),0);
 await row(shift(-13)).tap();await care.getByText('Water · 241 mL',{exact:true}).waitFor();await b('Return to care history').tap();await ht('Dates 8–14 of 14').waitFor();await row(shift(-13)).getByText('241 mL',{exact:true}).waitFor();assert.equal(await range.innerText(),'10 Dec 2026 – 23 Dec 2026');
 await tab('30 days').tap();await ht('Your 30-day history').waitFor();await assertTotals('767 mL','8h 0m','1 saved · 1 of 30 dates');
 assert.equal(await range.innerText(),'24 Nov 2026 – 23 Dec 2026');await ht('Dates 1–7 of 30').waitFor();await countRows(7);
 for(const label of ['Newer dates in this period','Older dates in this period']){const box=await b(label).boundingBox();assert(box&&box.width>=44&&box.height>=44&&box.x>=0&&box.x+box.width<=width);}
 const first=await row(day).boundingBox();assert(first&&first.y< (width===320?700:width===430?900:844)-44,'First saved date must start within the viewport');
 await page.screenshot({path:out+'/period-30-'+width+'.png'});
 await b('Older dates in this period').tap();await ht('Dates 8–14 of 30').waitFor();await b('Older dates in this period').tap();await ht('Dates 15–21 of 30').waitFor();await row(shift(-15)).getByText('1 meal recorded',{exact:true}).waitFor();
 await b('Older dates in this period').tap();await ht('Dates 22–28 of 30').waitFor();await b('Older dates in this period').tap();await ht('Dates 29–30 of 30').waitFor();await countRows(2);await row(shift(-29)).getByText('389 mL',{exact:true}).waitFor();assert.equal(await row(shift(-30)).count(),0);assert.equal(await b('Older dates in this period').isEnabled(),false);
 await row(shift(-29)).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/period-30-boundary-'+width+'.png'});
 await b('Earlier 30 days').tap();await ht('Dates 1–7 of 30').waitFor();await assertTotals('997 mL','Not logged','Not logged');await row(shift(-30)).getByText('997 mL',{exact:true}).waitFor();
 await b('Latest 30 days').tap();await assertTotals('767 mL','8h 0m','1 saved · 1 of 30 dates');assert.equal(await stored(key),before);
 if(width===390){
  // Another browser tab invalidates the open private snapshot; no partial/stale total survives.
  const peerUrl=new URL('care-period-peer-qa.html',site).href;
  await ctx.route(peerUrl,r=>r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Private care fixture peer</title>'}));
  const peer=await ctx.newPage();await peer.goto(peerUrl);
  const changed=await peer.evaluate(k=>{const origin=JSON.parse(localStorage.getItem(k));const row=origin.entries.find(e=>e.kind==='water'&&e.ml===137);origin.entries.push({...row,id:'fixture-peer-water',ml:53});const bytes=JSON.stringify(origin);localStorage.setItem(k,bytes);return bytes;},key);
  await t('Daily care records changed. Reload before making changes. Nothing was overwritten.').waitFor();assert.equal(await history.count(),0);assert.equal(await stored(key),changed);
  await b('Retry daily care').tap();await assertTotals('820 mL','8h 0m','1 saved · 1 of 30 dates');
  await peer.evaluate(({key,before})=>localStorage.setItem(key,before),{key,before});await t('Daily care records changed. Reload before making changes. Nothing was overwritten.').waitFor();await b('Retry daily care').tap();await assertTotals('767 mL','8h 0m','1 saved · 1 of 30 dates');await peer.close();assert.equal(await stored(key),before);
 }
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await b('Help').tap();await b('Home').tap();await b('Chat with X').tap();
 const query='How many meals did I log for the last 30 days ending on '+shift(-1)+'?';
 await open(query);await ht('Your 30-day history').waitFor();assert.equal(await range.innerText(),'23 Nov 2026 – 22 Dec 2026');await assertTotals('1,627 mL','8h 0m','1 saved · 1 of 30 dates');
 assert.equal(await editor.count(),0);assert.equal(await b('Record meal').count(),0);await page.screenshot({path:out+'/period-chat-'+width+'.png'});await back();
 await f('Message X').fill('Show my daily care history for the last 60 days');await b('Send message').tap();await page.getByText(/Which saved day do you want\?/).last().waitFor();assert.equal(await care.count(),0);
 await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).draft==='',chatKey);
 const chat=await stored(chatKey);assert(chat.includes('Open private care log'));assert(!/137 mL|241 mL|389 mL|997 mL|12:37|How many meals did I log|last 60 days/i.test(chat));
 assert.equal(await stored(key),before);
 await b('Home').tap();await signout();await login('returning@example.invalid','Returning River');await b('Chat with X').tap();await open('Show my daily care history for the last 30 days');await ht('Your 30-day history').waitFor();await assertTotals('Not logged','Not logged','Not logged');await back();assert.equal(await stored(key),before);
 await b('Home').tap();await signout();await login('agenda@example.invalid','Agenda Birch');await page.reload();await t('Agenda Birch').waitFor();await b('Chat with X').tap();await open('Show my daily care history for the last 30 days');await assertTotals('767 mL','8h 0m','1 saved · 1 of 30 dates');assert.equal(await stored(key),before);
 assert(!network.some(body=>/137 mL|241 mL|389 mL|997 mL|12:37|How many meals did I log|last 60 days/i.test(body)));
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(writes,[]);
 console.log('PASS '+width+' real credential care 7/14/30 exact day totals, all bounded pages, selected date return, private X period, foreign owner and cold reload, no writes');
}catch(e){console.error(e,(await page.locator('body').innerText().catch(()=>'' )).slice(-2500));await page.screenshot({path:out+'/failure-'+width+'.png'}).catch(()=>{});process.exitCode=1;}
finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
