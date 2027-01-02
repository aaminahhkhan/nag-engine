const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-chat-copy';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,timezoneId:'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference',acceptDownloads:true});
 const page=await ctx.newPage(),errors=[],external=[],rpc=[],downloads=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('download',d=>downloads.push(d));
 page.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/rpc/'))rpc.push([r.url().split('/').at(-1),r.postDataJSON()]);});
 await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===new URL(site).origin||u.origin==='http://127.0.0.1:18765')return route.continue();external.push(u.origin);return route.abort()});
 const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),browse=page.getByTestId('saved-chat-browser'),review=page.getByTestId('saved-chat-copy-review');
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const get=()=>page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('@lifequest/device-chat-history/v1/')).map(k=>[k,localStorage.getItem(k)]));
 const one=async()=>{const rows=await get();assert.equal(rows.length,1);return rows[0]};
 const send=async text=>{await f('Message X').fill(text);await b('Send message').tap();await t(text).waitFor();};
 const open=async()=>{await b('Chat history').tap();await b('Browse saved messages').tap();await browse.waitFor();};
 const row=id=>browse.getByTestId('saved-chat-row-'+id);
 const select=async ids=>{await b('Choose messages to save').tap();for(const id of ids){const selection=row(id).getByRole('checkbox');await selection.scrollIntoViewIfNeeded();const box=await selection.boundingBox();assert(box.height>=44);await selection.tap();}await b('Review private copy ('+ids.length+')').tap();await review.waitFor();};
 const shot=async(name,control)=>{await control.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
 try{
  await page.clock.install({time:clock});await page.goto(site);await login('returning@example.invalid','Returning River');await t('River private task').waitFor();await b('Chat with X').tap();
  await b('Chat history').tap();await t('History is off').waitFor();assert.equal(await b('Browse saved messages').count(),0);
  await b('Keep future messages').tap();await t('History is on · Saved on this device').waitFor();await b('Back to chat').tap();
  await send('Hello X');await send('I am bored');await b('Not now').tap();
  await f('Message X').fill('Draft must stay outside the private copy');
  await page.waitForFunction(()=>Object.keys(localStorage).some(k=>k.startsWith('@lifequest/device-chat-history/v1/')&&JSON.parse(localStorage.getItem(k))?.draft==='Draft must stay outside the private copy'&&JSON.parse(localStorage.getItem(k)).messages.some(m=>m.text==='I am bored')));
  const [key,before]=await one(),original=JSON.parse(before),hello=original.messages.find(m=>m.text==='Hello X'&&m.from==='you'),bored=original.messages.find(m=>m.text==='I am bored'&&m.from==='you');assert(hello&&bored);
  await open();await shot('browse',b('Choose messages to save'));assert.equal(await f('Message X').count(),0,'Focused history must not expose the live unsent composer');
  // Select two independently authored messages out of order; export orders the reviewed saved instants.
  await select([bored.id,hello.id]);assert.equal(await review.locator('[data-testid^="saved-chat-row-"]').count(),2);assert.equal(await review.getByText('Hello X',{exact:true}).count(),1);assert.equal(await review.getByText('I am bored',{exact:true}).count(),1);
  assert.deepEqual(await review.locator('[data-testid^="saved-chat-row-"]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('data-testid'))),[hello,bored].sort((a,c)=>a.at.localeCompare(c.at)||original.messages.indexOf(a)-original.messages.indexOf(c)).map(m=>'saved-chat-row-'+m.id));
  await shot('review',review.getByRole('heading',{name:'2 selected · private text copy'}));await shot('save',b('Save private text file'));const buttonBox=await b('Save private text file').boundingBox();assert(buttonBox.height>=44&&buttonBox.y>=0&&buttonBox.y+buttonBox.height<=page.viewportSize().height);assert(await b('Save private text file').evaluate(el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return hit===el||el.contains(hit)}),'Visible copy action must be reachable');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await b('Change selected messages').tap();await t('Nothing saved.').waitFor();assert.equal(downloads.length,0);assert.equal((await one())[1],before);
  await b('Review private copy (2)').tap();const dl=page.waitForEvent('download');await b('Save private text file').tap();const download=await dl;
  await t('Private chat download started. Saved messages and your draft stay.').waitFor();const filename=download.suggestedFilename();assert.match(filename,/^lifequest-saved-chat-\d{4}-\d{2}-\d{2}\.txt$/);const path=out+'/actual-copy-'+w+'.txt';await download.saveAs(path);const content=fs.readFileSync(path,'utf8');
  assert(content.includes('2 selected messages')&&content.includes('Hello X')&&content.includes('I am bored')&&content.includes(hello.at)&&content.includes(bored.at));
  assert(!content.includes(original.draft)&&!content.includes(hello.id)&&!content.includes(bored.id)&&!content.includes(original.owner));assert.equal((await one())[1],before);await shot('saved',t('Private chat download started. Saved messages and your draft stay.'));
  // A peer edit invalidates the exact entire reviewed copy, not just its current visible text.
  await select([hello.id]);const peer=await ctx.newPage();await ctx.route('**/chat-copy-peer-fixture',r=>r.fulfill({status:200,contentType:'text/html',body:'<html>Fictional peer</html>'}));await peer.goto(new URL('/chat-copy-peer-fixture',site).href);
  const changed={...original,messages:original.messages.map(m=>m.id===hello.id?{...m,text:'Hello X changed in peer'}:m)};
  await peer.evaluate(({key,value})=>localStorage.setItem(key,JSON.stringify(value)),{key,value:changed});await t('Local copy needs review').waitFor();assert.equal(await b('Save private text file').count(),0);assert.equal(downloads.length,1);assert.equal((await one())[1],JSON.stringify(changed));await peer.close();
  await b('Reload saved chat').tap();await b('Browse saved messages').tap();await select([bored.id]);
  // Same-window mutable storage does not emit a StorageEvent. The actual bytes must still be checked.
  const changedAgain={...changed,messages:changed.messages.map(m=>m.id===bored.id?{...m,text:'Bored changed before save'}:m)};
  await page.evaluate(({key,value})=>localStorage.setItem(key,JSON.stringify(value)),{key,value:changedAgain});await b('Save private text file').tap();await t('Local copy needs review').waitFor();assert.equal(downloads.length,1);assert.equal((await one())[1],JSON.stringify(changedAgain));await shot('stale',b('Reload saved chat'));
  await b('Reload saved chat').tap();await b('Browse saved messages').tap();await b('Back to history settings').tap();await b('Back to chat').tap();assert.equal(await f('Message X').inputValue(),original.draft);await t('Hello X').waitFor();
  await page.reload();await f('Message X').waitFor();await t('Hello X changed in peer').waitFor();assert.equal(await f('Message X').inputValue(),original.draft);
  await b('Home').tap();await b('Settings').tap();await b('Your data & privacy').tap();await b('Privacy checkup').tap();await b('Manage saved chat').tap();await page.getByTestId('privacy-saved-chat').waitFor();await b('Browse saved messages').tap();await select([hello.id]);await review.getByText('Hello X changed in peer',{exact:true}).waitFor();assert.equal(await f('Message X').count(),0);await shot('privacy-review',b('Save private text file'));
  await b('Change selected messages').tap();await b('Back to history settings').tap();await b('Privacy').first().tap();await page.getByTestId('privacy-checkup').waitFor();await b('Your data').tap();await b('Settings').tap();await b('Done').tap();
  assert.equal(downloads.length,1);assert.equal((await one())[1],JSON.stringify(changedAgain));
  await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('agenda@example.invalid','Agenda Birch');await t('Birch chat check').waitFor();await b('Chat with X').tap();await b('Chat history').tap();await t('History is off').waitFor();assert.equal(await b('Browse saved messages').count(),0);
  assert.equal((await one())[1],JSON.stringify(changedAgain));assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  assert(!rpc.some(([name,body])=>/memory_sync|save_reviewed|complete_occurrence|adjust_trust|create_task|purchase/.test(name)||name==='x_rewards_action'&&body?.p_action!=='view'||/Draft must stay|Hello X changed|Bored changed before save/.test(JSON.stringify(body))));
  console.log(w+'px genuine credentials: selected private copy, ordered exact file/cancel, focused draft, two stale-refusal modes, cold reload and owner separation PASS');
 }catch(e){await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});console.error(await page.locator('body').innerText().catch(()=>''));throw e;}finally{await ctx.close()}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
