const {openSettingsSection}=require('./settingsNavigation.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-local-ai-shots';
fs.mkdirSync(out,{recursive:true});
const A='00000000-0000-4000-8000-000000000581',B='00000000-0000-4000-8000-000000000582',zone='Asia/Karachi',today='2026-12-23';
const user=id=>({id,aud:'authenticated',role:'authenticated',email:'ai-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'});
const session=id=>({access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:user(id)});
const key=id=>'@lifequest/local-ai/v1/'+id,origin='http://127.0.0.1:11500',model='fixture-local:3b';
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'});
 try{
  const page=await ctx.newPage(),errors=[],network=[],mutations=[];let owner=A,modelPresent=true,remoteModel=false;
  page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(today+'T16:00:00+05:00')});
  await page.addInitScript(({a,b,session})=>{
   if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session));
   const key='@lifequest/local-ai/v1/'+a; if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({version:1,enabled:false}));
   const other='@lifequest/local-ai/v1/'+b;if(!localStorage.getItem(other))localStorage.setItem(other,JSON.stringify({version:1,enabled:false}));
  },{a:A,b:B,session:session(A)});
  await ctx.route('https://lifequest-demo.invalid/**',async route=>{
   const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
   if(method==='OPTIONS')return route.fulfill({status:200,headers});
   let d=[];
   if(u.pathname==='/auth/v1/user')d=user(owner);
   if(u.pathname.endsWith('/rest/v1/profiles'))d={user_id:owner,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
   if(u.pathname.endsWith('/rest/v1/user_state'))d={level:2,xp_total:10,coins:4,trust:20,streak_current:0,streak_best:0,shutdowns_today:0};
   if(u.pathname.includes('/rpc/')){const a=u.pathname.split('/').at(-1),args=route.request().postDataJSON();d={};
    if(a==='log_owned_event')d={client_event_id:args.p_client_event_id,logged:true};
    else if(/(create_task|complete_occurrence|award|purchase|correct_vow)/.test(a))mutations.push(a);
   }else if(method==='PATCH')mutations.push(u.pathname);
   return route.fulfill({status:200,headers,json:d});
  });
  await ctx.route(origin+'/**',async route=>{
   const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
   if(method==='OPTIONS')return route.fulfill({status:200,headers});
   network.push([method,u.pathname]);
   if(u.pathname==='/api/tags'){assert.equal(method,'GET');assert.equal(route.request().postData(),null);return route.fulfill({status:200,headers,json:{models:modelPresent?[{name:model,size:remoteModel?0:398000000,...(remoteModel?{remote_host:'ollama.com',remote_model:'cloud'}:{})}]:[]}});}
   assert.equal(u.pathname,'/api/chat');const body=route.request().postDataJSON();assert.equal(body.model,model);assert.equal(body.messages.length,2);const msg=body.messages[1].content;let result;
   if(msg==='Today please help me prepare the slides for 20 minutes')result={kind:'draft',title:'Prepare the slides',durationMinutes:20};
   else if(msg==='Explain with local AI: recursion')result={kind:'explanation',explanation:'A recursive function calls itself with a smaller input until a base case.'};
   else if(msg==='Quiz me with local AI: databases')result={kind:'quiz',question:'What does a primary key identify?',choices:['A row','A column'],correctChoice:0,explanation:'A primary key uniquely identifies a row.'};
   else assert.fail('Unexpected local-model message: '+msg);
   return route.fulfill({status:200,headers,json:{message:{content:JSON.stringify(result)}}});
  });
  const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
  const saved=id=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key(id));
  await page.goto(site);await b('Settings').tap();await t('Profile & Settings').waitFor();
  await openSettingsSection(page,'localAI');await b('Set up local AI').tap();await f('Local Ollama server URL').fill('https://public.example');await f('Local Ollama model').fill(model);
  assert.equal(await b('Enable local AI on this device').isEnabled(),false);assert.equal(network.length,0);
  await f('Local Ollama server URL').fill(origin);await f('Local Ollama model').fill('gemma4:cloud');assert.equal(await b('Enable local AI on this device').isEnabled(),false);await f('Local Ollama model').fill(model);modelPresent=false;await b('Test server and model').tap();await t('Server responded, but this exact model was not listed. Check the model name.').waitFor();
  modelPresent=true;remoteModel=true;await b('Test server and model').tap();await t('That model is remote or cloud-hosted. Choose a downloaded local model.').waitFor();
  remoteModel=false;await b('Test server and model').tap();await t('Server lists this model. A real response still needs your chat approval.').waitFor();
  assert.deepEqual(network,[['GET','/api/tags'],['GET','/api/tags'],['GET','/api/tags']]);
  await page.screenshot({path:out+'/local-ai-settings-'+w+'.png'});
  await b('Enable local AI on this device').tap();await t('Local AI configured. Each message still needs approval.').waitFor();
  assert.deepEqual(await saved(A),{version:1,enabled:true,origin,model});assert.deepEqual(await saved(B),{version:1,enabled:false});
  await b('Close settings').tap();await page.goto(site+'#/chat');await page.reload();await t('Rules · Local AI optional').waitFor();
  // Private written keepsakes cannot be smuggled into an enabled model
  // using any of the explicit conversation/education wrappers.
  const beforePrivate=network.slice();for(const [i,prefix] of ['Talk with local AI: ','Explain with local AI: ','Quiz me with local AI: '].entries()){
   const secret='Private written achievement QA '+i;
   await f('Message X').fill(prefix+'Keep a written memory: '+secret+' | Keep these words private');await b('Send message').tap();
   await t('That belongs in your private written memories. Nothing was sent to AI.').last().waitFor();assert.equal(await page.getByText(new RegExp(secret)).count(),0);assert.equal(await b('Ask local AI').count(),0);
  }assert.deepEqual(network,beforePrivate);assert.equal(await page.evaluate(id=>localStorage.getItem('@lifequest/achievement-notes/v1/'+id),A),null);
  await b('Quick actions').tap();await page.getByRole('tab',{name:'X & me',exact:true}).tap();
  const hint=page.getByText(/Local AI is optional. X asks before sending only your current message/);await hint.waitFor();
  const hintPaint=await hint.evaluate(e=>{let p=e;while(p&&['rgba(0, 0, 0, 0)','transparent'].includes(getComputedStyle(p).backgroundColor))p=p.parentElement;return {ink:getComputedStyle(e).color,surface:getComputedStyle(p).backgroundColor};});
  const luminance=s=>s.match(/\d+/g).slice(0,3).map(v=>{const c=Number(v)/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
  assert.deepEqual(hintPaint,{ink:'rgb(81, 68, 103)',surface:'rgb(246, 237, 214)'},'AI help follows the paper quick-actions panel');
  const l=[luminance(hintPaint.ink),luminance(hintPaint.surface)];assert((Math.max(...l)+.05)/(Math.min(...l)+.05)>=4.5,'AI help contrast is readable');
  await b('Ask local AI to explain').tap();assert.equal(await f('Message X').inputValue(),'Explain with local AI: ');assert.equal(network.filter(n=>n[0]==='POST').length,0);
  await f('Message X').fill('Today please help me prepare the slides for 20 minutes');await b('Send message').tap();await b('Ask local AI').waitFor();
  assert.equal(network.filter(n=>n[0]==='POST').length,0);
  remoteModel=true;await b('Ask local AI').tap();await t('The local AI could not respond. You can still use every rule-based planner action without it. Nothing was saved.').waitFor();
  assert.equal(network.filter(n=>n[0]==='POST').length,0);
  remoteModel=false;await f('Message X').fill('Today please help me prepare the slides for 20 minutes');await b('Send message').tap();await b('Ask local AI').tap();await f('Draft task title').waitFor();
  assert.equal(await f('Draft task title').inputValue(),'Prepare the slides');await b('Discard draft').tap();assert.equal(network.filter(n=>n[0]==='POST').length,1);
  // Optional education has the same per-message consent, no account data,
  // and never creates a saved question, task, result or reward.
  const send=async(message)=>{await f('Message X').fill(message);await b('Send message').tap();await b('Ask local AI').waitFor();};
  await send('Explain with local AI: recursion');assert.equal(network.filter(n=>n[0]==='POST').length,1);
  await b('Stay rule-based').tap();assert.equal(network.filter(n=>n[0]==='POST').length,1);
  await send('Explain with local AI: recursion');await b('Ask local AI').tap();await page.getByText(/Local AI explanation.*unverified.*A recursive function calls itself/s).waitFor();assert.equal(network.filter(n=>n[0]==='POST').length,2);
  await send('Quiz me with local AI: databases');assert.equal(network.filter(n=>n[0]==='POST').length,2);await b('Ask local AI').tap();
  const quiz=page.getByTestId('local-ai-practice-question');await quiz.waitFor();
  await quiz.getByText('What does a primary key identify?',{exact:true}).waitFor();assert.equal(await quiz.getByText('Model answer: A row',{exact:true}).count(),0);
  assert.equal(await b('Check local AI answer').isEnabled(),false);
  // The new card can still be moving to the bottom of the conversation.
  // Bring the real choice into view, then assert that the one tap selected it.
  const wrong=quiz.getByRole('radio',{name:'Option 2: A column',exact:true});await wrong.scrollIntoViewIfNeeded();await wrong.tap();await page.waitForFunction(()=>document.querySelector('[aria-label="Option 2: A column"]')?.getAttribute('aria-checked')==='true');await b('Check local AI answer').tap();await quiz.getByText('Model answer: A row',{exact:true}).waitFor();
  await quiz.getByText('The model expected a different answer.',{exact:true}).waitFor();assert.equal(network.filter(n=>n[0]==='POST').length,3);
  await page.screenshot({path:out+'/local-ai-study-quiz-'+w+'.png'});await b('Close practice question').tap();await quiz.waitFor({state:'detached'});
  await page.goto(site);await page.reload();await b('Settings').tap();await openSettingsSection(page,'localAI');await b('Turn off local AI').tap();
  await t('Local AI turned off. Rules are still available.').waitFor();assert.deepEqual(await saved(A),{version:1,enabled:false});
  await b('Close settings').tap();await page.goto(site+'#/chat');await page.reload();await t('Rules · No AI required').waitFor();
  await f('Message X').fill('Today please help me prepare the slides for 20 minutes');await b('Send message').tap();
  assert.equal(await b('Ask local AI').count(),0);assert.equal(network.filter(n=>n[0]==='POST').length,3);
  await f('Message X').fill('Quiz me with local AI: databases');await b('Send message').tap();await t('Local AI is off or not configured. You can still practise your own saved questions in Cards.').waitFor();assert.equal(network.filter(n=>n[0]==='POST').length,3);
  owner=B;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),session(B));await page.reload();await t('Rules · No AI required').waitFor();
  assert.deepEqual(await saved(B),{version:1,enabled:false});assert.deepEqual(mutations,[]);assert.deepEqual(errors,[]);
  console.log('Local AI '+w+'px: invalid public URL, metadata-only probe, explicit setup, real per-message approval, bounded education explanation and unverified practice quiz, cancel/off/reload and separate account PASS');
 }catch(e){console.error("Local AI QA failure",w,await ctx.pages()[0]?.locator("body").innerText().catch(()=>""));await ctx.pages()[0]?.screenshot({path:out+"/local-ai-failed-"+w+".png"}).catch(()=>{});throw e;}finally{await ctx.close();}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
