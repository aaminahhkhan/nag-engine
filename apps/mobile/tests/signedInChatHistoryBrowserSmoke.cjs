const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-saved-chat-search';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,timezoneId:'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage(),errors=[],external=[],writes=[],requests=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/rpc/')){const name=r.url().split('/').at(-1);requests.push(JSON.stringify(r.postDataJSON()));if(/memory_sync|save_reviewed|complete_occurrence|reward|adjust_trust|create_task|purchase/.test(name)&&!(name==='x_rewards_action'&&r.postDataJSON()?.p_action==='view'))writes.push(name);}});
 await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===new URL(site).origin||u.origin==='http://127.0.0.1:18765')return route.continue();external.push(u.origin);return route.abort()});
 const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),panel=page.getByTestId('device-chat-history'),browse=page.getByTestId('saved-chat-browser'),review=page.getByTestId('saved-chat-selected-review');
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const local=()=>page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('@lifequest/device-chat-history/v1/')).map(k=>[k,localStorage.getItem(k)]));
 const one=async()=>{const rows=await local();assert.equal(rows.length,1);return rows[0]};
 const send=async text=>{await f('Message X').fill(text);await b('Send message').tap()};
 const open=async()=>{await b('Chat history').tap();await panel.waitFor();await b('Browse saved messages').tap();await browse.waitFor();};
 const rows=()=>browse.locator('[data-testid^="saved-chat-row-"]');
 const row=id=>browse.getByTestId('saved-chat-row-'+id);
 const search=async text=>{await f('Search saved messages').fill(text);};
 try{
  await page.clock.install({time:clock});await page.goto(site);await login('returning@example.invalid','Returning River');await t('River private task').waitFor();
  await b('Chat with X').tap();await b('Chat history').tap();await t('History is off').waitFor();await b('Keep future messages').tap();await t('History is on · Saved on this device').waitFor();await b('Back to chat').tap();
  await send('Hello X');await t('Hello X').waitFor();await send('I am bored');await t('I am bored').waitFor();
  await f('Message X').fill('Private saved-chat draft QA');await page.waitForFunction(()=>Object.keys(localStorage).some(k=>k.startsWith('@lifequest/device-chat-history/v1/')&&JSON.parse(localStorage.getItem(k))?.draft==='Private saved-chat draft QA'&&JSON.parse(localStorage.getItem(k)).messages.some(m=>m.text==='I am bored')));
  const [key,before]=await one(),original=JSON.parse(before),target=original.messages.find(m=>m.text==='Hello X'&&m.from==='you');assert(target);
  await open();await search('hello x');await page.getByRole('radio',{name:'You',exact:true}).tap();await row(target.id).waitFor();assert.equal(await rows().count(),1);
  await b('Select messages to remove').tap();await row(target.id).getByRole('checkbox').tap();await b('Review selected removal (1)').tap();await review.waitFor();assert.equal(await rows().count(),1);assert.equal((await one())[1],before);await review.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/exact-review-'+w+'.png'});
  await b('Keep selected messages').tap();assert.equal((await one())[1],before);await b('Review selected removal (1)').tap();await b('Confirm remove selected messages').tap();await t('Selected saved messages removed. Other messages and your draft stay.').waitFor();
  const after=JSON.parse((await one())[1]);assert.deepEqual(after,{...original,messages:original.messages.filter(m=>m.id!==target.id)});
  await b('Back to history settings').tap();await b('Back to chat').tap();await t('Hello X').waitFor();assert.equal(await f('Message X').inputValue(),'Private saved-chat draft QA');
  await page.reload();await f('Message X').waitFor();await t('Earlier saved messages · read-only').waitFor();assert.equal(await t('Hello X').count(),0);await t('I am bored').waitFor();assert.equal(await f('Message X').inputValue(),'Private saved-chat draft QA');
  // Fictional second browser window authors distinguishable exact copies.
  const peer=await ctx.newPage();await ctx.route('**/saved-chat-peer-fixture',r=>r.fulfill({status:200,contentType:'text/html',body:'<html>Fictional peer</html>'}));await peer.goto(new URL('/saved-chat-peer-fixture',site).href);
  const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
  const extra=Array.from({length:12},(_,i)=>({id:id(700+i),from:i%2?'x':'you',text:i<2?'Private duplicate [QA]':'Private entry '+i,at:i===0?'2026-12-22T23:30:00.000Z':'2026-12-23T00:'+String(i).padStart(2,'0')+':00.000Z'}));
  const copied={...after,messages:[...after.messages,...extra]};
  await peer.evaluate(({key,value})=>localStorage.setItem(key,JSON.stringify(value)),{key,value:copied});
  await b('Chat history').tap();await t('Local copy needs review').waitFor();await b('Reload saved chat').tap();await b('Browse saved messages').tap();await browse.waitFor();
  assert.equal(await rows().count(),8);await b('Show more saved messages').tap();assert.equal(await rows().count(),copied.messages.length);
  await search('[qa]');assert.equal(await rows().count(),2);await b('Filter by saved date').tap();await f('Saved message date').fill('2026-02-30');await t('Enter a valid date in YYYY-MM-DD, or leave it blank.').waitFor();assert.equal(await rows().count(),0);
  await f('Saved message date').fill('2026-12-23');assert.equal(await rows().count(),1);await row(id(701)).waitFor();await page.screenshot({path:out+'/date-filter-'+w+'.png'});
  await b('Hide date filter').tap();await b('Select messages to remove').tap();await row(id(700)).getByRole('checkbox').tap();await row(id(701)).getByRole('checkbox').tap();await b('Review selected removal (2)').tap();await review.waitFor();
  // Exact confirmation must expire if the peer changes a selected copy.
  const changed={...copied,messages:copied.messages.map(m=>m.id===id(700)?{...m,text:'Private duplicate [QA] edited'}:m)};
  await peer.evaluate(({key,value})=>localStorage.setItem(key,JSON.stringify(value)),{key,value:changed});
  await t('Local copy needs review').waitFor();assert.equal(await b('Confirm remove selected messages').count(),0);assert.equal((await one())[1],JSON.stringify(changed));
  await b('Reload saved chat').tap();await b('Browse saved messages').tap();await search('[qa]');assert.equal(await rows().count(),2);
  await b('Select messages to remove').tap();await row(id(700)).getByRole('checkbox').tap();await row(id(701)).getByRole('checkbox').tap();await b('Review selected removal (2)').tap();await b('Confirm remove selected messages').tap();await t('Selected saved messages removed. Other messages and your draft stay.').waitFor();
  const final={...changed,messages:changed.messages.filter(m=>![id(700),id(701)].includes(m.id))};assert.deepEqual(JSON.parse((await one())[1]),final);await peer.close();
  await b('Back to history settings').tap();await b('Back to chat').tap();await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();
  await login('agenda@example.invalid','Agenda Birch');await t('Birch chat check').waitFor();await b('Chat with X').tap();await b('Chat history').tap();await t('History is off').waitFor();assert.equal(await b('Browse saved messages').count(),0);assert.equal(await f('Message X').inputValue(),'');
  assert.equal((await one())[1],JSON.stringify(final));assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert(!requests.some(s=>/Private saved-chat draft QA|Private duplicate|Private entry/i.test(s)));
  console.log(w+'px real credentials: local exact search/date/filter/pagination, selected cancellation/delete, draft and live messages, cold reload, peer refusal, owner isolation PASS');
 }catch(e){await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});console.error(await page.locator('body').innerText().catch(()=>''));throw e;}finally{await ctx.close()}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
