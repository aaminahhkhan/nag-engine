const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-device-chat-history';
fs.mkdirSync(out,{recursive:true});
const day='2026-12-24',A='00000000-0000-4000-8000-000000000071',B='00000000-0000-4000-8000-000000000072';
const session=owner=>({access_token:'chat-history-'+owner,refresh_token:'fixture-only',expires_at:4102444800,expires_in:999999999,user:{id:owner,aud:'authenticated',role:'authenticated',email:'chat-history@example.invalid',app_metadata:{},user_metadata:{},created_at:day+'T00:00:00Z'}});
const key=owner=>'@lifequest/device-chat-history/v1/'+owner,auth='sb-lifequest-demo-auth-token';
async function check(browser,w,h){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],writes=[],network=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.clock.install({time:new Date(day+'T12:00:00+05:00')});
  await page.addInitScript(({key,s})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(s));},{key:auth,s:session(A)});
  await ctx.route('**/*',async route=>{
   const u=new URL(route.request().url());if(u.origin===new URL(site).origin)return route.continue();
   const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
   if(u.hostname!=='lifequest-demo.invalid'){network.push(u.href);return route.abort();}
   if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});
   const owner=route.request().headers().authorization?.includes(B)?B:A;let data=[];
   if(u.pathname==='/auth/v1/user')data=session(owner).user;
   if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:owner===A?'Nora':'Cedar',gender:'unset',timezone:'Asia/Karachi',onboarded_at:day+'T00:00:00Z',prayer_location:null,intensity:2,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
   if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0};
   if(u.pathname.includes('/rpc/')){
    const name=u.pathname.split('/').at(-1),args=route.request().postDataJSON()??{};data={};
    assert(!JSON.stringify(args).includes('My unsent private draft'));assert(!JSON.stringify(args).includes('Private peer draft'));
    if(name==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
    if(/(create_task|save_reviewed_task|create_chat_task|complete_occurrence|uncomplete_occurrence|purchase|adjust_trust|award|claim_passive)/.test(name))writes.push(name);
   }
   return route.fulfill({status:200,headers,json:data});
  });
  const b=name=>page.getByRole('button',{name,exact:true}),input=page.getByRole('textbox',{name:'Message X',exact:true}),panel=page.getByTestId('device-chat-history');
  const send=async text=>{await input.fill(text);await b('Send message').tap();};
  const get=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key(A));
  const waitStore=async predicate=>{await page.waitForFunction(({k,source})=>{let raw=localStorage.getItem(k);return raw&&new Function('s',source)(JSON.parse(raw));},{k:key(A),source:predicate});};
  const open=async()=>{await b('Chat history').tap();await panel.waitFor();assert.equal(await page.getByTestId('chat-thread-content').isVisible(),false,'Privacy controls must have their own reading surface');};
  await page.goto(site+'#/chat');await input.waitFor();await page.waitForFunction(()=>!document.querySelector('[aria-label="Message X"]').disabled);
  await send('Hey X');await page.getByText('Hey X',{exact:true}).waitFor();assert.equal(await get(),null);
  await open();await panel.getByText('History is off',{exact:true}).waitFor();await b('Keep future messages').tap();await panel.getByText('History is on · Saved on this device',{exact:true}).waitFor();
  assert.deepEqual((await get()).messages,[]);
  await page.screenshot({path:out+'/chat-history-on-'+w+'.png'});
  await b('Back to chat').tap();
  await send('I am bored');await waitStore('return s.messages.some(m=>m.from==="you"&&m.text==="I am bored")&&s.messages.some(m=>m.from==="x")');
  await input.fill('My unsent private draft');await waitStore('return s.draft==="My unsent private draft"');
  assert(!(await get()).messages.some(m=>m.text==='Hey X'));
  await page.reload();await input.waitFor();
  await page.getByText('Earlier saved messages · read-only',{exact:true}).waitFor();
  await page.getByText('I am bored',{exact:true}).waitFor();assert.equal(await input.inputValue(),'My unsent private draft');
  assert.equal(await page.getByText('Hey X',{exact:true}).count(),0);assert.equal(await page.getByText('My unsent private draft',{exact:true}).count(),0);
  await page.screenshot({path:out+'/chat-history-restored-'+w+'.png'});
  // Peer changes a saved copy. Never overwrite it with the current input.
  const prior=await get(),peer={...prior,draft:'Private peer draft'};
  await page.evaluate(({k,v})=>localStorage.setItem(k,JSON.stringify(v)),{k:key(A),v:peer});
  await input.fill('Local unsent draft after peer edit');
  await open();await panel.getByText('Local copy needs review',{exact:true}).waitFor();
  assert.deepEqual(await get(),peer);await b('Reload saved chat').tap();await panel.getByText('History is on · Current draft not saved. Edit it to save your changes.',{exact:true}).waitFor();
  assert.equal(await input.inputValue(),'Local unsent draft after peer edit');assert.deepEqual(await get(),peer);
  // Real second same-origin window changes the saved copy after a
  // destructive review opened. Reload may never revive that confirmation.
  const oldReview=page.getByTestId('chat-history-removal-review'),summary=page.getByTestId('chat-saved-summary');
  await b('Turn off and delete saved chat').tap();await oldReview.getByRole('heading',{name:'Turn off saved chat?'}).waitFor();
  await oldReview.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/chat-history-removal-review-'+w+'.png'});
  const other=await ctx.newPage();await ctx.route('**/history-peer-fixture',r=>r.fulfill({status:200,contentType:'text/html',body:'<html>Fictional peer</html>'}));await other.goto(new URL('/history-peer-fixture',site).href);
  const copied={...peer,draft:'Private peer draft v2',messages:[...peer.messages,{id:'00000000-0000-4000-8000-000000000099',from:'you',text:'New peer saved message',at:'2026-12-24T07:01:00.000Z'}]};
  await other.evaluate(({k,v})=>localStorage.setItem(k,JSON.stringify(v)),{k:key(A),v:copied});await panel.getByText('Local copy needs review',{exact:true}).waitFor();
  assert.equal(await b('Confirm remove saved copy').count(),0);assert.deepEqual(await get(),copied);
  await b('Reload saved chat').tap();await summary.getByText(copied.messages.length+' saved messages · Saved draft',{exact:true}).waitFor();
  assert.equal(await oldReview.count(),0);assert.deepEqual(await get(),copied);
  await panel.getByText('The saved copy changed. Start a new removal review.',{exact:true}).waitFor();
  await panel.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/chat-history-review-expired-'+w+'.png'});
  // Even a confirmation waiting on the real cross-window Web Lock cannot
  // delete a newer copy written by the holder while that action is waiting.
  await b('Clear saved messages').tap();await oldReview.waitFor();
  await other.evaluate(async k=>{await new Promise(resolve=>{navigator.locks.request('lifequest:'+k,()=>new Promise(done=>{window.releaseHistoryReview=done;resolve();}));});},key(A));
  await b('Confirm remove saved copy').tap();
  const latestCopy={...copied,draft:'Private peer draft v3',messages:[...copied.messages,{id:'00000000-0000-4000-8000-000000000098',from:'x',text:'Newer peer reply',at:'2026-12-24T07:02:00.000Z'}]};
  await other.evaluate(({k,v})=>{localStorage.setItem(k,JSON.stringify(v));window.releaseHistoryReview();},{k:key(A),v:latestCopy});
  await panel.getByText('Local copy needs review',{exact:true}).waitFor();assert.equal(await b('Confirm remove saved copy').count(),0);
  await b('Reload saved chat').tap();await summary.getByText(latestCopy.messages.length+' saved messages · Saved draft',{exact:true}).waitFor();assert.equal(await oldReview.count(),0);
  assert.deepEqual(await get(),latestCopy);await other.close();
  // Selectively clear saved messages, retaining the saved draft.
  await b('Clear saved messages').tap();await b('Keep saved copy').tap();assert.deepEqual(await get(),latestCopy);
  await b('Clear saved messages').tap();await b('Confirm remove saved copy').tap();await waitStore('return s.messages.length===0');
  assert.equal((await get()).draft,'Private peer draft v3');
  await b('Turn off and delete saved chat').tap();await b('Confirm remove saved copy').tap();await panel.getByText('History is off',{exact:true}).waitFor();
  assert.equal(await get(),null);
  await page.reload();await input.waitFor();assert.equal(await input.inputValue(),'');assert.equal(await page.getByText('I am bored',{exact:true}).count(),0);
  // Damaged data is never overwritten, even if the new chat is used.
  await page.evaluate(k=>localStorage.setItem(k,'damaged transcript'),key(A));await page.reload();await input.waitFor();await open();
  await panel.getByText('Saved copy needs review',{exact:true}).waitFor();assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),'damaged transcript');
  await b('Remove unreadable saved copy').tap();await b('Confirm remove saved copy').tap();await panel.getByText('History is off',{exact:true}).waitFor();
  await b('Keep future messages').tap();await panel.getByText('History is on · Saved on this device',{exact:true}).waitFor();await b('Back to chat').tap();
  await send('I am bored');await input.fill('A private local draft');await waitStore('return s.draft==="A private local draft"&&s.messages.length>0');
  const homeA=await get();
  await page.evaluate(({auth,s})=>localStorage.setItem(auth,JSON.stringify(s)),{auth,s:session(B)});
  await page.reload();await input.waitFor();await open();await panel.getByText('History is off',{exact:true}).waitFor();
  assert.equal(await input.inputValue(),'');assert.equal(await page.getByText('I am bored',{exact:true}).count(),0);assert.deepEqual(await get(),homeA);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(B)),null);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.deepEqual(writes,[]);assert.deepEqual(network,[]);assert.deepEqual(errors,[]);
  console.log('Device chat history explicit opt-in, cold restore, peer CAS, clear, disabled/damaged, separate owner, no model/write PASS',w,h);
 }catch(e){await page.screenshot({path:out+'/chat-history-failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}
(async()=>{const browser=await chromium.launch({headless:true});try{for(const [w,h] of [[320,640],[390,844],[430,932]])await check(browser,w,h);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
