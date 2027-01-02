const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const fixture='http://127.0.0.1:18765',site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-reward-explanation';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},timezoneId:w===430?'Asia/Karachi':'UTC',isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const writes=[],errors=[],external=[],walletOwners=[];let config='normal',stage='login';
 const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),h=n=>page.getByRole('heading',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),messages=page.getByTestId('chat-message-x'),wallet=page.getByTestId('wallet-history'),profile=page.getByTestId('player-profile');
 const ready=async()=>{await b('Quick actions').tap();await page.getByRole('tab',{name:'Tasks',exact:true}).tap();await b('Find tasks by status or priority').waitFor();await page.waitForFunction(()=>{const el=document.querySelector('[aria-label="Find tasks by status or priority"]');return el&&el.getAttribute('aria-disabled')!=='true'});await b('Close quick actions').tap();};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const chat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor();await ready();};
 const send=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
 const ask=async text=>{const n=await messages.count();await send(text);await messages.nth(n).waitFor();return messages.nth(n);};
 const snap=async name=>{assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
 const balance=async()=>{await b('Open player profile').tap();await h('Your journey').waitFor();await profile.getByText('125 total XP',{exact:true}).waitFor();await profile.getByText('20 Coins',{exact:true}).waitFor();await b('Home').tap();};
 const check=async name=>{const row=page.getByRole('checkbox',{name:new RegExp(name)});await row.waitFor();await row.tap();return row;};
 const assertFocus=async reply=>{const text=await reply.innerText();for(const phrase of ['0 XP and 0 Coins','no daily task-count cap','server-timed session','explicit claim','A timer doesn’t prove you worked','Earlier credits remain in your history'])assert(text.includes(phrase),text);assert.equal(await page.getByTestId('focus-reward-screen').count(),0);};
 try{
  await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
   if(u.pathname.endsWith('/config')&&u.search.includes('level_xp_base')&&config!=='normal'){
    const response=await route.fetch();let rows=await response.json();
    if(config==='unknown')rows=rows.filter(x=>x.key!=='task_earning_model');
    else if(config==='legacy')rows=rows.map(x=>x.key==='task_earning_model'?{...x,value:'legacy_capped'}:x.key==='focus_rewards_enabled'?{...x,value:false}:x);
    else if(config==='disabled')rows=rows.map(x=>x.key==='focus_rewards_enabled'?{...x,value:false}:x);
    return route.fulfill({response,json:rows});
   }
   if(u.pathname.endsWith('/coin_ledger'))walletOwners.push(u.searchParams.get('user_id'));
   const action=u.pathname.split('/rpc/')[1],body=req.method()==='POST'?req.postDataJSON():null;
   if(action&&/(complete_occurrence|uncomplete_occurrence|create.*task|save_reviewed_task|move.*task|archive.*task|delete.*task|adjust_trust|award|purchase|claim_reward)/.test(action)||['PATCH','DELETE'].includes(req.method()))writes.push({action:action||u.pathname,id:body?.p_occurrence_id});
   if(action==='reviewed_focus_reward_action'&&body?.p_action!=='view')writes.push({action:body?.p_action});
   return route.continue();
  });
  await page.goto(site);await login('agenda@example.invalid','Agenda Birch');await balance();await chat();
  stage='natural factual explanation without route, source or mutation';
  const first=await ask("Why didn't I get coins for finishing my tasks?");await assertFocus(first);await first.scrollIntoViewIfNeeded();await snap('explanation');
  await assertFocus(await ask('Can I earn by adding and ticking lots of tasks?'));await assertFocus(await ask('How can I earn coins?'));
  await assertFocus(await ask('If I keep adding tasks to my agenda and marking them all done, will I get coins?'));
  const quickBefore=await messages.count();await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('How task rewards work').tap();await messages.nth(quickBefore).waitFor();await assertFocus(messages.nth(quickBefore));
  assert.deepEqual(writes,[]);assert.equal(walletOwners.length,0);
  if(w===320){
   stage='informational answer preserves unsaved draft; wallet route does not displace it';
   await send('Add: A reward question draft');await f('Draft task title').waitFor();
   await assertFocus(await ask("Why didn't I get coins for finishing my tasks?"));assert.equal(await f('Draft task title').inputValue(),'A reward question draft');
   await send('Open Coin history');await t('Finish or close the current review first. Nothing changed.').waitFor();
   assert.equal(await f('Draft task title').inputValue(),'A reward question draft');assert.equal(walletOwners.length,0);assert.deepEqual(writes,[]);
   await b('Discard draft').tap();await f('Draft task title').waitFor({state:'hidden'});
  }
  stage='ordinary checkmarks and undo do not mint wallet credit';
  await b('Agenda').tap();await t('1 of 7 done').waitFor();
  for(const name of ['Spotlight prepare Grade 10','Spotlight print worksheets','Spotlight submit report']){const row=await check(name);await page.waitForFunction(n=>[...document.querySelectorAll('[role="checkbox"]')].some(x=>(x.getAttribute('aria-label')||'').includes(n)&&x.getAttribute('aria-checked')==='true'),name);assert.equal(await row.getAttribute('aria-checked'),'true');}
  await t('4 of 7 done').waitFor();await snap('checked');
  const undone=await check('Spotlight print worksheets');await t('3 of 7 done').waitFor();assert.equal(await undone.getAttribute('aria-checked'),'false');
  assert.deepEqual(writes.map(x=>x.action),['complete_occurrence','complete_occurrence','complete_occurrence','uncomplete_occurrence']);assert.equal(writes[1].id,writes[3].id);
  await b('← Home').tap();await balance();await chat();await assertFocus(await ask("Why didn't I get coins for finishing my tasks?"));
  stage='explicit wallet receipt route and existing explicit focus route, no implicit reward';
  const beforeWrites=JSON.stringify(writes);await send('Open Coin history');await h('Progress journal').waitFor();await wallet.getByText('+20 Coins',{exact:true}).waitFor();await t('20 Coins').waitFor();assert(walletOwners.length>0);
  const account=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);assert(walletOwners.every(v=>v==='eq.'+account));
  await snap('wallet');await b('Chat').tap();await f('Message X').waitFor();await send('Open Focus & earn');await page.getByTestId('focus-reward-screen').waitFor();await b('Start focus session').waitFor();await b('Chat').tap();await f('Message X').waitFor();assert.equal(JSON.stringify(writes),beforeWrites);
  if(w===390){
   stage='unverified, older capped, and disabled server rule reads';
   for(const mode of ['unknown','legacy','disabled']){
    config=mode;await page.reload();await f('Message X').waitFor();await ready();
    const reply=await ask("Why didn't I get coins for finishing my tasks?"),text=await reply.innerText();
    if(mode==='unknown'){assert(text.includes('can’t verify your current reward rules'));assert(!text.includes('0 XP'));assert(!text.includes('server-timed session'));}
    if(mode==='legacy'){assert(text.includes('older capped task-reward budget'));assert(text.includes('full, reduced or zero'));assert(text.includes('Focus earning is turned off'));assert(!text.includes('New task checkmarks alone earn 0'));}
    if(mode==='disabled'){assert(text.includes('0 XP and 0 Coins'));assert(text.includes('Focus earning is turned off'));assert(!text.includes('server-timed session'));}
    await reply.scrollIntoViewIfNeeded();await snap(mode);assert.equal(JSON.stringify(writes),beforeWrites);assert.equal(await page.getByTestId('focus-reward-screen').count(),0);
   }
   config='normal';await page.reload();await f('Message X').waitFor();await ready();await assertFocus(await ask('How do task rewards work?'));
  }
  if(w===430){
   stage='other account has own wallet and read-only explanation';
   await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await chat();await assertFocus(await ask('How do task rewards work?'));
   const own=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);assert.notEqual(own,account);const n=walletOwners.length;
   await send('Open Coin history');await wallet.getByText('No saved Coin receipts yet.',{exact:true}).waitFor();await t('0 Coins').waitFor();assert.equal(await wallet.getByText('+20 Coins',{exact:true}).count(),0);assert(walletOwners.length>n&&walletOwners.slice(n).every(v=>v==='eq.'+own));await snap('other-owner');
  }
  assert.equal(JSON.stringify(writes),beforeWrites);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log(w+'px reward explanation: real saved rules, 3 checks/1 undo, exact unaffected XP/Coins and owned receipt, explicit routes only, no claim/AI PASS');
 }catch(e){console.error('Reward explanation failure',stage,w,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-5000),{writes,errors,external,walletOwners});await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
