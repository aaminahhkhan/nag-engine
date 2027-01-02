const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-memory-batch';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,timezoneId:'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const errors=[],external=[],writes=[],requests=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/rpc/')){const name=r.url().split('/').at(-1);requests.push(JSON.stringify(r.postDataJSON()));if(/memory_sync|save_reviewed|complete_occurrence|adjust_trust|create(?:_chat)?_task|x_rewards_action/.test(name)&&!(name==='x_rewards_action'&&r.postDataJSON()?.p_action==='view'))writes.push(name);}});
 await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===new URL(site).origin||u.origin==='http://127.0.0.1:18765')return route.continue();external.push(u.origin);return route.abort()});
 const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true});
 const card=n=>page.getByTestId('memory-batch-note-'+n),toggle=n=>page.getByRole('switch',{name:'Let X use note '+n+' in chat',exact:true}),include=n=>page.getByRole('checkbox',{name:'Include note '+n,exact:true});
 const review=page.getByTestId('memory-batch-review'),library=page.getByTestId('memory-library-intro'),records=page.getByTestId('saved-memory-note');
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const local=()=>page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('@lifequest/planner-memory/v1/')).map(k=>[k,localStorage.getItem(k)]));
 const history=()=>page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('@lifequest/device-chat-history/v1/')).map(k=>JSON.parse(localStorage.getItem(k))));
 const send=async text=>{await f('Message X').fill(text);await b('Send message').tap()};
 const message='Remember these: study: Cedar practice examples; rest: Cedar quiet after class; routine: Cedar excluded note';
 try{
  await page.clock.install({time:clock});await page.goto(site);
  await login('agenda@example.invalid','Agenda Birch');await t('Birch chat check').waitFor();
  await b('Chat with X').tap();await b('Chat history').tap();await t('History is off').waitFor();await b('Keep future messages').tap();await t('History is on · Saved on this device').waitFor();await b('Back to chat').tap();
  // Ordinary drafts are kept when opted in, but private memory capture is
  // deliberately excluded before the send button is even touched.
  await f('Message X').fill('Ordinary unsent draft');
  await page.waitForFunction(()=>Object.keys(localStorage).some(k=>k.startsWith('@lifequest/device-chat-history/v1/')&&JSON.parse(localStorage.getItem(k))?.draft==='Ordinary unsent draft'));
  await f('Message X').fill(message);
  await page.waitForFunction(()=>Object.keys(localStorage).some(k=>k.startsWith('@lifequest/device-chat-history/v1/')&&JSON.parse(localStorage.getItem(k))?.draft===''));
  assert(!(JSON.stringify(await history()).includes('Cedar practice examples')));
  await b('Send message').tap();await review.waitFor();
  assert.equal((await local()).length,0,'Opening the private review must not save anything');
  for(let n=1;n<=3;n++){assert.equal(await toggle(n).getAttribute('aria-checked'),'false');assert.equal(await include(n).getAttribute('aria-checked'),'true');for(const target of [toggle(n),include(n)]){await target.scrollIntoViewIfNeeded();const box=await target.boundingBox();assert(box&&box.height>=44&&box.x>=0&&box.x+box.width<=w,'Visible note target must be at least 44px: '+JSON.stringify(box));}}
  await f('Memory note 1').fill('Cedar edited practice examples');
  await toggle(1).tap();await include(3).tap();assert.equal(await f('Memory note 3').count(),0);
  await b('Cancel').tap();await page.getByTestId('memory-leave-review').waitFor();await b('Keep editing').tap();await review.waitFor();
  assert.equal(await f('Memory note 1').inputValue(),'Cedar edited practice examples');
  assert.equal(await toggle(1).getAttribute('aria-checked'),'true');assert.equal(await include(3).getAttribute('aria-checked'),'false');
  await card(1).scrollIntoViewIfNeeded();const footer=await Promise.all([b('Cancel').boundingBox(),b('Save 2 notes').boundingBox()]);
  assert(footer.every(r=>r&&r.height>=44&&r.x>=0&&r.x+r.width<=w));await page.screenshot({path:out+'/review-'+w+'.png'});
  await b('Save 2 notes').tap();await library.waitFor();await t('2 notes saved on this device. Chat consent follows your individual choices.').waitFor();
  const rows=await local();assert.equal(rows.length,1);const [key,bytes]=rows[0],saved=JSON.parse(bytes);
  assert.equal(saved.entries.length,2);assert.deepEqual(saved.entries.map(n=>[n.text,n.scope,n.useInChat,n.kind,n.plannerRestMinutes]),[
   ['Cedar edited practice examples','study',true,'preference',undefined],['Cedar quiet after class','rest',false,'preference',undefined]]);
  assert.deepEqual(saved.managedIds,[]);assert.equal(await page.getByTestId('memory-active-rest').count(),0);await page.screenshot({path:out+'/saved-'+w+'.png'});
  // A conflict (same note but different consent) blocks the entire batch.
  await b('Chat').tap();await send('Remember these: routine: Cedar new unrelated note; study: Cedar edited practice examples');await review.waitFor();
  await b('Save 2 notes').tap();await page.getByText(/matching note has different settings/).waitFor();assert.equal((await local())[0][1],bytes);
  await b('Cancel').tap();await b('Discard draft and continue').tap();await library.waitFor();assert.equal((await local())[0][1],bytes);
  await b('Chat').tap();await send('Remember for routine: Cedar single private note');
  await page.getByTestId('memory-note-editor').waitFor();
  assert.equal(await f('Memory note').inputValue(),'Cedar single private note');
  assert.equal(await page.getByRole('switch',{name:'Let X use this in chat',exact:true}).getAttribute('aria-checked'),'false');
  await b('Cancel').tap();await b('Discard draft and continue').tap();await library.waitFor();assert.equal((await local())[0][1],bytes);
  assert(!JSON.stringify(await history()).includes('Cedar single private note'));
  await b('Chat').tap();await send('Remember these: study: Cedar edited practice examples; rest: Cedar quiet after class');await review.waitFor();await toggle(1).tap();
  await b('Save 2 notes').tap();await t('0 notes saved on this device. 2 already saved. Chat consent follows your individual choices.').waitFor();assert.equal((await local())[0][1],bytes);
  await b('Chat').tap();await send('Remember these: study: Cedar malformed; add task: Please do homework');await page.getByText(/For several, try/).waitFor();assert.equal(await review.count(),0);assert.equal((await local())[0][1],bytes);
  // Verify per-note recall, actual persisted records and owner boundary.
  await send('What do you remember about my study?');await t('From your saved notes: Cedar edited practice examples').waitFor();
  await send('What do you remember about my rest?');await t('No current notes are enabled for chat in that selection.').waitFor();
  await b('X’s memory').tap();await library.waitFor();await page.reload();await records.getByText('Cedar quiet after class',{exact:true}).waitFor();assert.equal((await local())[0][1],bytes);
  assert(!JSON.stringify(await history()).includes('Cedar quiet after class'),'Private notes must not enter persisted chat');
  if(w===430){
    await b('Chat').tap();await send('Remember these: routine: Cedar peer race; rest: Cedar second peer race');await review.waitFor();
    const peer=await ctx.newPage();await ctx.route('**/batch-peer-fixture',r=>r.fulfill({status:200,contentType:'text/html',body:'<html>Fictional peer</html>'}));await peer.goto(new URL('/batch-peer-fixture',site).href);
    const edited=JSON.parse(bytes);edited.entries[0].text='Peer updated study example';
    await peer.evaluate(({key,value})=>localStorage.setItem(key,value),{key,value:JSON.stringify(edited)});
    await page.getByText(/Saved memory changed in another window/).waitFor();assert.equal(await b('Save 2 notes').isEnabled(),false);assert.equal((await local())[0][1],JSON.stringify(edited));
    await b('Cancel').tap();await b('Discard draft and continue').tap();await b('Reload saved memory').tap();await records.getByText('Peer updated study example',{exact:true}).waitFor();await peer.close();
  }
  await b('Chat').tap();await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();
  await login('returning@example.invalid','Returning River');await t('River private task').waitFor();await b('Chat with X').tap();await b('X’s memory').tap();await t('No saved memories yet.').waitFor();
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(writes,[]);assert(!requests.some(s=>/Cedar (?:practice|edited|quiet|new|peer|excluded|malformed)/.test(s)));
  console.log(w+'px real credentials: private batch, editing, exclusion, separate consent, discard, atomic conflict, retries, recall, reload and owner isolation PASS');
 }catch(e){await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});console.error(await page.locator('body').innerText().catch(()=>''));throw e;}finally{await ctx.close()}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
