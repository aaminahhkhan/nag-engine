const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-memory-consent';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,timezoneId:'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage(),errors=[],external=[],writes=[],requests=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/rpc/')){const name=r.url().split('/').at(-1);requests.push(JSON.stringify(r.postDataJSON()));if(/memory_sync|save_reviewed|complete_occurrence|reward|adjust_trust/.test(name)&&!(name==='x_rewards_action'&&r.postDataJSON()?.p_action==='view'))writes.push(name);}});
 await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===new URL(site).origin||u.origin==='http://127.0.0.1:18765')return route.continue();external.push(u.origin);return route.abort()});
 const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),sw=page.getByRole('switch',{name:'Let X use this in chat'}),library=page.getByTestId('memory-library-intro'),review=page.getByTestId('memory-chat-pause-review'),records=page.getByTestId('saved-memory-note');
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const local=()=>page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('@lifequest/planner-memory/v1/')).map(k=>[k,localStorage.getItem(k)]));
 const one=async()=>{const rows=await local();assert.equal(rows.length,1);return rows[0]};
 const send=async text=>{await f('Message X').fill(text);await b('Send message').tap()};
 const save=async(text,scope,consent,minutes)=>{await b('Add memory').tap();await f('Memory note').fill(text);await b(scope).tap();if(minutes)await f('Minutes to keep for rest').fill(String(minutes));if(consent)await sw.tap();await b('Save memory').tap();await records.getByText(text,{exact:true}).waitFor()};
 try{
  await page.clock.install({time:clock});await page.goto(site);await login('agenda@example.invalid','Agenda Birch');await t('Birch chat check').waitFor();await b('Chat with X').tap();await b('X’s memory').tap();await library.waitFor();
  await save('Private study consent QA','Study',true);await save('Old consent rest QA','Rest',true,50);await save('Latest quiet buffer QA','Rest',false,15);
  const [key,baseline]=await one();const before=JSON.parse(baseline).entries;assert.equal(before.length,3);assert.equal(before.filter(n=>n.useInChat).length,2);
  await b('Chat').tap();await send('What do you remember about my study?');await t('From your saved notes: Private study consent QA').waitFor();await b('X’s memory').tap();await library.waitFor();
  await b('Turn off all chat access').tap();await review.waitFor();await review.getByText('Private study consent QA',{exact:true}).waitFor();assert.equal(await review.getByText('Latest quiet buffer QA',{exact:true}).count(),0);assert.equal(await records.count(),0);assert.equal((await one())[1],baseline);
  const footer=await Promise.all([b('Keep chat access').boundingBox(),b('Turn off chat access').boundingBox()]);assert(footer.every(r=>r&&r.height>=44&&r.x>=0&&r.x+r.width<=w));assert(Math.abs(footer[0].height-footer[1].height)<2);await page.screenshot({path:out+'/review-'+w+'.png'});await b('Keep chat access').tap();await library.waitFor();assert.equal((await one())[1],baseline);
  // In-flight review must not overwrite another tab's newly authored bytes.
  if(w===430){await b('Turn off all chat access').tap();await review.waitFor();const peer=await ctx.newPage();await peer.goto(site);
   const changed=JSON.parse(baseline);changed.entries[0].text='Peer edited consent QA';await peer.evaluate(({key,value})=>localStorage.setItem(key,value),{key,value:JSON.stringify(changed)});
   await page.getByText(/Saved memory changed in another window/).waitFor();assert.equal(await b('Turn off chat access').isEnabled(),false);assert.equal((await one())[1],JSON.stringify(changed));
   await b('Keep chat access').tap();await b('Reload saved memory').tap();await records.getByText('Peer edited consent QA',{exact:true}).waitFor();await peer.close();
  }
  const expected=JSON.parse((await one())[1]);await b('Turn off all chat access').tap();await review.waitFor();await b('Turn off chat access').tap();await t('Chat access is off for all device notes. Your notes and rest settings are still saved.').waitFor();
  const after=JSON.parse((await one())[1]);assert.deepEqual(after,{...expected,entries:expected.entries.map(n=>({...n,useInChat:false}))});
  await page.getByTestId('memory-active-rest').getByText('15 min',{exact:true}).waitFor();assert.equal(await b('Turn off all chat access').count(),0);await page.screenshot({path:out+'/paused-'+w+'.png'});
  await b('Chat').tap();await send('What do you remember about my study?');await t('No current notes are enabled for chat in that selection.').waitFor();assert.equal(await t('From your saved notes: Private study consent QA').count(),0);
  await b('X’s memory').tap();await library.waitFor();await page.reload();await records.getByText('Latest quiet buffer QA',{exact:true}).waitFor();assert.deepEqual(JSON.parse((await one())[1]),after);
  await b('Chat').tap();await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();
  await login('returning@example.invalid','Returning River');await t('River private task').waitFor();await b('Chat with X').tap();await b('X’s memory').tap();await t('No saved memories yet.').waitFor();assert.equal(await b('Turn off all chat access').count(),0);
  assert.equal((await local()).find(x=>x[0]===key)[1],JSON.stringify(after));assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert(!requests.some(s=>/consent QA|buffer QA/i.test(s)));
  console.log(w+'px real credentials: authored notes, exact consent batch, cancellation, preservation, recall silence, reload and independent owner PASS');
 }catch(e){await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});console.error(await page.locator('body').innerText().catch(()=>''));throw e;}finally{await ctx.close()}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
