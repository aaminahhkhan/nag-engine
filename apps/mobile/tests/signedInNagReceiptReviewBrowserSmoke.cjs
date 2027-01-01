const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-nag-receipts';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},timezoneId:w===430?'Asia/Karachi':'UTC',isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),messages=page.getByTestId('chat-message-x'),panel=page.getByTestId('nag-receipt-review'),detail=page.getByTestId('nag-receipt-explanation');
 const receipts=[],queries=[],business=[],patches=[],errors=[],external=[];let stage='login',fault=null;
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const ready=async()=>{await b('Quick actions').tap();await page.getByRole('tab',{name:'Today',exact:true}).tap();await page.waitForFunction(()=>!!document.querySelector('[aria-label="Check open time"]')&&document.querySelector('[aria-label="Check open time"]').getAttribute('aria-disabled')!=='true');await b('Close quick actions').tap();};
 const chat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor();await ready();};
 const send=async value=>{await f('Message X').fill(value);await b('Send message').tap();};
 const ask=async(value,...parts)=>{const n=await messages.count();await send(value);const reply=messages.nth(n);await reply.waitFor();const txt=await reply.innerText();for(const p of parts)assert(txt.includes(p),txt);return reply;};
 const close=async()=>{await b('Close nudge review').tap();await panel.waitFor({state:'hidden'});};
 const snap=async(name,target=panel)=>{await target.scrollIntoViewIfNeeded();assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
 const query=value=>new URL(value).pathname.endsWith('/events')&&new URL(value).searchParams.get('type')==='eq.nag_shown';
 const waitReceipt=async(n)=>{for(let i=0;i<40&&receipts.length<n;i++){await page.clock.fastForward(200);await new Promise(r=>setTimeout(r,25));}assert(receipts.length>=n,'actual nag_shown request missing');};
 const read=async(command='Explain my recent X nudges')=>{const response=page.waitForResponse(r=>query(r.url()));await send(command);await panel.waitFor();await response;await panel.getByText('Checking saved messages…',{exact:true}).waitFor({state:'hidden'});};
 try{
  await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
   if(req.method()==='PATCH'&&u.pathname.endsWith('/profiles'))patches.push(req.postDataJSON());
   if(/\/rpc\/.*(?:complete_occurrence|uncomplete_occurrence|create.*task|adjust_trust|purchase|award|claim_reward|claim_passive|apply_owned_shutdown)/.test(u.pathname))business.push(u.pathname);
   if(u.pathname.endsWith('/rpc/log_owned_event')&&req.postDataJSON()?.p_type==='nag_shown'){const p=req.postDataJSON();const res=await route.fetch();const payload=await res.json();if(payload.logged===true)receipts.push(p);return route.fulfill({response:res});}
   if(query(req.url())){queries.push(Object.fromEntries(u.searchParams));assert.equal(u.searchParams.get('limit'),'61');assert.equal(u.searchParams.get('order'),'occurred_at.desc,id.desc');const select=u.searchParams.get('select');assert(select.includes('rule_id:payload->>rule_id'));assert(!select.includes('line_text')&&!select.includes('task_id')&&!select.includes('prayer'));if(fault==='unavailable')return route.fulfill({status:503,json:{message:'Fictional receipt read unavailable'}});if(fault==='foreign'){const res=await route.fetch();const rows=await res.json();assert(rows.length);rows[0].user_id='00000000-0000-4000-8000-000000000999';return route.fulfill({status:200,json:rows});}}
   return route.continue();
  });
  await page.goto(site);await login('returning@example.invalid','Returning River');await chat();
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
  if(process.env.LIFEQUEST_QA_BEFORE!=='1'){
   stage='empty exact read and ambiguous follow-up';if(w===320){await b('Quick actions').tap();await page.getByRole('tab',{name:'Check-ins',exact:true}).tap();const response=page.waitForResponse(r=>query(r.url()));await b('Explain recent X nudges').tap();await panel.waitFor();await response;}else await read();await panel.getByText(/No confirmed saved in-app nudge/).waitFor();assert.equal(queries.length,1);assert.equal(queries[0].user_id,'eq.'+owner);await snap('empty');await close();
   await ask('Why did X say that?','Do you mean a previous in-app nudge');assert.equal(queries.length,1);assert.equal(await panel.count(),0);
   await ask('Why did you say that?');assert.equal(queries.length,1);assert.equal(await panel.count(),0);
  }
  stage='real owner enables X and pokes twice';await b('Home').tap();await b('Settings').tap();await b('Reminder settings').tap();await page.getByRole('switch',{name:'X reminders',exact:true}).tap();await b('Save changes').tap();await page.getByRole('heading',{name:'Profile & Settings',exact:true}).waitFor({state:'hidden'});assert.deepEqual(patches,[{nags_enabled:true}]);
  await b('Poke X').tap();await page.clock.fastForward(1500);await waitReceipt(1);if(w===320&&process.env.LIFEQUEST_QA_BEFORE!=='1'){stage='single actual receipt';await chat();await read();await detail.waitFor();assert((await detail.innerText()).includes('Poke response'));assert.equal(await panel.getByRole('button',{name:/^Review saved nudge /}).count(),0);assert.equal(receipts.length,1);await snap('single');await close();await b('Home').tap();}await page.clock.fastForward(2000);await b('Poke X').tap();await page.clock.fastForward(1500);await waitReceipt(2);assert(receipts.every(r=>r.p_expected_owner===owner&&r.p_type==='nag_shown'&&r.p_payload.rule_id.startsWith('A1_poke_')));assert.notEqual(receipts[0].p_payload.sequence_id,receipts[1].p_payload.sequence_id);
  await chat();const count=receipts.length;
  if(process.env.LIFEQUEST_QA_BEFORE==='1'){stage='baseline actual poke then unsupported receipt question';const reply=await ask('Why did you nag me?');assert.equal(await panel.count(),0);assert.equal(queries.length,0);assert.equal(receipts.length,count);await snap('baseline',reply);console.log(w+'px baseline missing receipt explanation after actual two recorded pokes: '+await reply.innerText());return;}
  stage='explicit list and exact choice';await read('Why did you nag me?');assert.equal(await detail.count(),0);const rows=panel.getByRole('button',{name:/^Review saved nudge /});assert.equal(await rows.count(),2);for(const row of await rows.all()){const box=await row.boundingBox();assert(box&&box.height>=44&&box.width>=44,'Saved nudge selection target');}await snap('list');
  await ask('yes','Choose a saved message');assert.equal(await detail.count(),0);
  const latest=rows.first();if(w===430){await latest.focus();await page.keyboard.press('Enter');}else await latest.tap();await detail.waitFor();assert((await detail.innerText()).includes('Poke response'));assert((await detail.innerText()).includes('not to an inferred feeling'));assert((await panel.innerText()).includes('do not prove you saw a message or that a phone alert arrived'));assert(!(await detail.innerText()).includes(receipts[1].p_payload.line_text));await snap('explanation');
  await b('Back to saved nudges').tap();await rows.nth(1).tap();await detail.waitFor();assert((await detail.innerText()).includes('1 saved beat'));assert.equal(receipts.length,count);assert.deepEqual(business,[]);
  stage='read-only refresh and unverified failures';await b('Refresh saved nudges').tap();await panel.getByText('Checking saved messages…',{exact:true}).waitFor({state:'hidden'});assert.equal(await rows.count(),2);assert.equal(receipts.length,count);await close();
  if(w===390){
   fault='unavailable';await read();await panel.getByText(/couldn’t verify saved X messages/).waitFor();assert.equal(await detail.count(),0);await snap('unavailable');fault=null;await b('Refresh saved nudges').tap();await rows.first().waitFor();await close();
  }
  if(w===430){
   fault='foreign';await read();await panel.getByText(/couldn’t verify saved X messages/).waitFor();assert.equal(await rows.count(),0);await close();fault=null;
  }
  if(w===320){
   stage='private draft and history clarification';await b('Chat history').tap();await b('Keep future messages').tap();await t('History is on · Saved on this device').waitFor();await b('Back to chat').tap();const key='@lifequest/device-chat-history/v1/'+owner,privateName='Fictional-private-name';const num=queries.length;
   await f('Message X').fill('Why did you nag me about '+privateName+'?');await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.draft==='',key);assert(!(await page.evaluate(k=>localStorage.getItem(k),key)).includes(privateName));await b('Send message').tap();await t('Review recent X nudges').last().waitFor();await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.messages.some(m=>m.text==='Review recent X nudges'),key);assert(!(await page.evaluate(k=>localStorage.getItem(k),key)).includes(privateName));assert.equal(queries.length,num);
  }
  stage='cold read';await page.reload();await f('Message X').waitFor();await ready();await read();await rows.first().waitFor();assert.equal(await rows.count(),2);await close();assert.equal(receipts.length,count);
  if(w===430){stage='separate owner';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('agenda@example.invalid','Agenda Birch');await chat();await read();await panel.getByText(/No confirmed saved in-app nudge/).waitFor();assert.equal(await rows.count(),0);assert.notEqual(queries.at(-1).user_id,'eq.'+owner);await snap('other-owner');await close();}
  assert.deepEqual(business,[]);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);assert.deepEqual(patches,[{nags_enabled:true}]);assert.equal(receipts.length,count);console.log(w+'px real posted nag receipts, exact read, private reason, empty/unavailable/owner refusal, cold read and no automatic writes PASS');
 }catch(e){console.error('Nag receipt review failure',stage,w,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-4000),{queries,patches,business,errors,external,receiptCount:receipts.length});await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
