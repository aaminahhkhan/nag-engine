const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const {openSettingsSection}=require('./settingsNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',origin='http://127.0.0.1:11500',model='fixture-local:3b',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,now=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-local-conversation';
assert(Number.isFinite(+now));fs.mkdirSync(out,{recursive:true});
const prompt='Talk with local AI: Tell me a tiny joke about debugging.',response='I tried to debug a duck, but it kept asking for more breadcrumbs.',bad='Talk with local AI: Say a short greeting.',delayed='Talk with local AI: Tell me about a quiet afternoon.',late='A quiet afternoon is a good time to put the kettle on.';
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 let step='sign in',remote=false,mode='normal',release=null,seen=null;const errors=[],external=[],mutations=[],plannerBodies=[],calls=[],posts=()=>calls.filter(x=>x.method==='POST');
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),panel=page.getByTestId('local-ai-conversation'),consent=page.getByTestId('local-ai-conversation-consent');
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const submit=async(message)=>{await f('Message X').fill(message);await b('Send message').tap();};
 const offer=async(message)=>{await submit(message);await consent.waitFor();await consent.getByText(message,{exact:true}).waitFor();await b('Ask local AI').waitFor();};
 const shot=async(name,where)=>{await where.scrollIntoViewIfNeeded();assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
 try{
  page.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}if(req.method()==='POST'&&u.pathname.includes('/rpc/')){plannerBodies.push(req.postData()||'');if(/complete_occurrence|uncomplete_occurrence|create_task|task_creation|adjust_trust|purchase|award|claim_reward|memory_sync/.test(u.pathname))mutations.push(u.pathname);}if(['PATCH','DELETE'].includes(req.method()))mutations.push(u.pathname);return route.continue();});
  await ctx.route(origin+'/**',async route=>{
   const req=route.request(),u=new URL(req.url()),method=req.method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
   if(method==='OPTIONS')return route.fulfill({status:200,headers});
   calls.push({method,path:u.pathname});
   assert.equal(req.headers().authorization,undefined);
   if(method==='GET'){assert.equal(u.pathname,'/api/tags');assert.equal(req.postData(),null);return route.fulfill({status:200,headers,json:{models:[{name:model,size:remote?0:400000000,...(remote?{remote_host:'cloud.invalid'}:{})}]}});}
   assert.equal(u.pathname,'/api/chat');const body=req.postDataJSON();assert.equal(body.model,model);assert.equal(body.messages.length,2);assert.equal(body.messages[0].role,'system');assert.equal(body.messages[1].role,'user');assert.equal(body.format.additionalProperties,false);assert.deepEqual(body.format.required,['kind','reply']);assert(!('tools'in body));
   const message=body.messages[1].content;calls.at(-1).message=message;assert([prompt,bad,delayed].includes(message));
   if(message===delayed){seen?.();await new Promise(resolve=>{release=resolve;});return route.fulfill({status:200,headers,json:{message:{content:JSON.stringify({kind:'reply',reply:late})}}}).catch(()=>{});}
   if(mode==='offline')return route.fulfill({status:503,headers});
   const result=message===bad?{kind:'reply',reply:'I have saved your task.',task:'Unexpected'}:{kind:'reply',reply:response};
   return route.fulfill({status:200,headers,json:{message:{content:JSON.stringify(result)}}});
  });
  await page.clock.install({time:now});await page.goto(site);await login('returning@example.invalid','Returning River');
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/device-chat-history/v1/'+owner;
  const local=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),key);
  step='actual profile settings and opt-in history';
  await b('Settings').tap();await openSettingsSection(page,'localAI');
  const setup=b('Set up local AI');await setup.waitFor();
  // The actual tap center must stay on the button after the committed scroll.
  // Sign-out must not be triggered by a late section-anchor adjustment.
  const setupBox=await setup.boundingBox();assert(setupBox&&setupBox.height>=44);
  await setup.tap();await f('Local Ollama server URL').waitFor();
  assert.equal(await b('Sign in').count(),0);assert.equal(await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),owner);
  await f('Local Ollama server URL').fill(origin);await f('Local Ollama model').fill(model);await b('Enable local AI on this device').tap();await t('Local AI configured. Each message still needs approval.').waitFor();assert.equal(calls.length,0);
  await b('Close settings').tap();await b('Chat with X').tap();await t('Rules · Local AI optional').waitFor();await b('Chat history').tap();await t('History is off').waitFor();await b('Keep future messages').tap();await t('History is on · Saved on this device').waitFor();await b('Back to chat').tap();
  await submit('Hello X');await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)||'null')?.messages.some(m=>m.text==='Hello X'),key);
  step='quick action, private input, precise preview, cancel';
  await b('Quick actions').tap();await page.getByRole('tab',{name:'X & me',exact:true}).tap();await b('Talk with local AI').tap();assert.equal(await f('Message X').inputValue(),'Talk with local AI: ');assert.equal(calls.length,0);
  await f('Message X').fill(prompt);await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)||'null')?.draft==='',key);assert(!JSON.stringify(await local()).includes(prompt));
  await b('Send message').tap();await consent.waitFor();await consent.getByText(prompt,{exact:true}).waitFor();assert.equal(calls.length,0);await shot('consent',consent);
  await b('Stay rule-based').tap();await consent.waitFor({state:'hidden'});assert.equal(calls.length,0);
  step='local reply is strictly ephemeral and no implicit action';
  await offer(prompt);await b('Ask local AI').tap();await panel.getByText(response,{exact:true}).waitFor();assert.equal(posts().length,1);assert.deepEqual(posts()[0].message,prompt);await shot('reply',panel);
  assert.equal(await f('Draft task title').count(),0);await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)||'null')?.messages.some(m=>m.text==='Private local AI conversation request'),key);assert(!JSON.stringify(await local()).includes(prompt));assert(!JSON.stringify(await local()).includes(response));assert(!JSON.stringify(await local()).includes(prompt.split(': ')[1]));
  await b('Ask another message').tap();assert.equal(await f('Message X').inputValue(),'Talk with local AI: ');assert.equal(posts().length,1);
  step='malformed output, protected command, model preflight and provider loss';
  await offer(bad);await b('Ask local AI').tap();await t('The local model did not return a valid conversational reply. Nothing was saved.').waitFor();assert.equal(await panel.count(),0);assert.equal(posts().length,2);
  await submit('Talk with local AI: Show my water log yesterday');await t('Keep that request in the private planner or memory review instead. Nothing was sent.').waitFor();assert.equal(await consent.count(),0);assert.equal(posts().length,2);
  await submit('Talk with local AI: ');await t('Try “Talk with local AI: [your message]”. Nothing was sent.').waitFor();assert.equal(posts().length,2);
  if(w===320){
   await submit('Add: QA planner remains open');await f('Draft task title').waitFor();const title=await f('Draft task title').inputValue();
   await submit(prompt);await t('Finish or close your current review first. Nothing was sent.').waitFor();assert.equal(await f('Draft task title').inputValue(),title);assert.equal(posts().length,2);await b('Discard draft').tap();
  }
  if(w===430){
   const sensitive='Talk with local AI: I want to hurt myself';
   await submit(sensitive);await page.getByText(/Are you in immediate danger right now/).waitFor();assert.equal(posts().length,2);assert.equal(await consent.count(),0);assert(!JSON.stringify(await local()).includes(sensitive));
  }
  remote=true;await offer(prompt);await b('Ask local AI').tap();await t('The local AI could not respond. You can still use every rule-based planner action without it. Nothing was saved.').waitFor();assert.equal(posts().length,2);remote=false;
  if(w===390){mode='offline';const prior=await t('The local AI could not respond. You can still use every rule-based planner action without it. Nothing was saved.').count();await offer(prompt);await b('Ask local AI').tap();await t('The local AI could not respond. You can still use every rule-based planner action without it. Nothing was saved.').nth(prior).waitFor();assert.equal(posts().length,3);mode='normal';}
  if(w===430){
   step='cancel in-flight response and verify stale reply never appears';
   const waiting=new Promise(resolve=>{seen=resolve;});
   await offer(delayed);await b('Ask local AI').tap();await Promise.race([waiting,new Promise((_,reject)=>setTimeout(()=>reject(Error('local request was not observed')),10000))]);await b('Cancel AI request').tap();release?.();await page.clock.runFor(500);assert.equal(await panel.count(),0);assert.equal(await t(late).count(),0);
  }
  step='cold reload and owner switch cannot restore exchange';await offer(prompt);await b('Ask local AI').tap();await panel.getByText(response,{exact:true}).waitFor();await page.reload();await f('Message X').waitFor();await t('Rules · Local AI optional').waitFor();assert.equal(await panel.count(),0);assert.equal(await page.getByText(response,{exact:true}).count(),0);assert(!JSON.stringify(await local()).includes(prompt));assert(!JSON.stringify(await local()).includes(response));
  await b('Home').tap();await b('Settings').tap();await openSettingsSection(page,'localAI');await b('Turn off local AI').tap();await t('Local AI turned off. Rules are still available.').waitFor();await b('Close settings').tap();await b('Chat with X').tap();const count=posts().length;await submit(prompt);await t('Local AI is off or not configured. We can still talk with rules. Nothing was sent.').waitFor();assert.equal(posts().length,count);
  if(w===430){await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('agenda@example.invalid','Agenda Birch');await b('Chat with X').tap();await t('Rules · No AI required').waitFor();assert.equal(await panel.count(),0);assert.equal(await page.getByText(response,{exact:true}).count(),0);}
  assert.deepEqual(errors,[]);assert.deepEqual(mutations,[]);assert.deepEqual(external,[]);assert(!plannerBodies.some(body=>body.includes(prompt)||body.includes(prompt.split(': ')[1])||body.includes(response)));console.log(w+'px actual credentials + fictional local-server conversation: per-message approval, no private history/context/action, malformed/cloud/off refusal, restart'+(w===430?', aborted request and actual owner switch':w===390?', provider failure':'')+' PASS');
 }catch(e){console.error('FAILED',step,(await page.locator('body').innerText().catch(()=>'' )).slice(-1800));await page.screenshot({path:out+'/failed-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
