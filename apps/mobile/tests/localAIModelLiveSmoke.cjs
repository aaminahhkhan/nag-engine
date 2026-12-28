const {openSettingsSection}=require('./settingsNavigation.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-live-ai-shots';
fs.mkdirSync(out,{recursive:true});
const A='00000000-0000-4000-8000-000000000581',B='00000000-0000-4000-8000-000000000582',zone='Asia/Karachi',today='2026-12-23';
const user=id=>({id,aud:'authenticated',role:'authenticated',email:'ai-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'});
const session=id=>({access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:user(id)});
const key=id=>'@lifequest/local-ai/v1/'+id,origin=process.env.LIFEQUEST_OLLAMA_ORIGIN||'http://127.0.0.1:11500',model=process.env.LIFEQUEST_OLLAMA_MODEL||'qwen2.5:1.5b';
assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(origin),'Use only a disposable loopback Ollama server for this synthetic QA');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'});
 try{
  const page=await ctx.newPage(),errors=[],network=[],mutations=[];let owner=A;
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

  // The application connects to a REAL loopback model. Only the unrelated
  // synthetic Supabase account is intercepted; Ollama is never mocked here.
  await ctx.route(origin+'/**',async route=>{
   const u=new URL(route.request().url()),method=route.request().method();
   if(method==='POST'){
    assert.equal(u.pathname,'/api/chat');
    const body=route.request().postDataJSON();assert.equal(body.model,model);
    assert.equal(body.messages.length,2);assert.equal(body.messages[0].role,'system');assert.equal(body.messages[1].role,'user');
    assert(['Today please help me prepare the slides for 20 minutes','Today please help me review arrays','Explain with local AI: recursion','Quiz me with local AI: databases','Talk with local AI: Tell me a tiny joke about debugging.'].includes(body.messages[1].content));
    assert.equal(body.stream,false);assert.equal(typeof body.format,'object');assert.equal(route.request().headers().authorization,undefined);
    network.push([method,u.pathname]);
   }else if(method==='GET'){assert.equal(u.pathname,'/api/tags');assert.equal(route.request().postData(),null);network.push([method,u.pathname]);}
   return route.continue();
  });
  const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
  const posts=()=>network.filter(x=>x[0]==='POST').length;
  await page.goto(site);await b('Settings').tap();await openSettingsSection(page,'localAI');await b('Set up local AI').tap();
  await f('Local Ollama server URL').fill(origin);await f('Local Ollama model').fill('qa-missing-local-model');
  await b('Test server and model').tap();await t('Server responded, but this exact model was not listed. Check the model name.').waitFor();assert.equal(posts(),0);await f('Local Ollama model').fill(model);
  await b('Test server and model').tap();await t('Server lists this model. A real response still needs your chat approval.').waitFor();
  assert.equal(posts(),0);await b('Enable local AI on this device').tap();await t('Local AI configured. Each message still needs approval.').waitFor();
  await b('Close settings').tap();await page.goto(site+'#/chat');await t('Rules · Local AI optional').waitFor();
  const send=async message=>{await f('Message X').fill(message);await b('Send message').tap();await b('Ask local AI').waitFor();};
  await send('Today please help me prepare the slides for 20 minutes');assert.equal(posts(),0);
  await b('Ask local AI').tap();await f('Draft task title').waitFor({timeout:25000});
  const draft=await f('Draft task title').inputValue();assert.match(draft,/slides/i);assert.equal(await f('Draft task minutes').inputValue(),'20');await f('Draft task minutes').fill('25');assert.equal(await f('Draft task minutes').inputValue(),'25');
  await b('Discard draft').tap();assert.equal(posts(),1);
  await send('Today please help me review arrays');await b('Ask local AI').tap();await f('Draft task title').waitFor({timeout:25000});assert.match(await f('Draft task title').inputValue(),/arrays/i);assert.equal(await f('Draft task minutes').inputValue(),'');await b('Discard draft').tap();assert.equal(posts(),2);
  await send('Explain with local AI: recursion');assert.equal(posts(),2);
  await b('Stay rule-based').tap();assert.equal(posts(),2);
  await send('Explain with local AI: recursion');await b('Ask local AI').tap();await page.getByText(/Local AI explanation.*unverified/s).waitFor({timeout:35000});
  assert.equal(posts(),3);await send('Quiz me with local AI: databases');await b('Ask local AI').tap();
  const quiz=page.getByTestId('local-ai-practice-question');await quiz.waitFor({timeout:35000});
  const choices=quiz.getByRole('radio');assert((await choices.count())>=2);
  await choices.first().tap();await b('Check local AI answer').tap();await quiz.getByText(/Model answer:/).waitFor();
  assert.equal(posts(),4);await page.screenshot({path:out+'/live-model-'+w+'.png'});
  await b('Close practice question').tap();await send('Talk with local AI: Tell me a tiny joke about debugging.');assert.equal(posts(),4);await b('Ask local AI').tap();
  const conversation=page.getByTestId('local-ai-conversation');await conversation.waitFor({timeout:35000});await conversation.getByText('Local AI reply · unverified',{exact:true}).waitFor();
  assert.equal(posts(),5);await page.screenshot({path:out+'/live-conversation-'+w+'.png'});await b('Close local AI reply').tap();
  await page.goto(site);await page.reload();await b('Settings').tap();await openSettingsSection(page,'localAI');await b('Turn off local AI').tap();await t('Local AI turned off. Rules are still available.').waitFor();await b('Close settings').tap();await page.goto(site+'#/chat');await page.reload();await t('Rules · No AI required').waitFor();
  await f('Message X').fill('Quiz me with local AI: databases');await b('Send message').tap();await t('Local AI is off or not configured. You can still practise your own saved questions in Cards.').waitFor();assert.equal(posts(),5);
  assert.deepEqual(mutations,[]);assert.deepEqual(errors,[]);
  console.log('LIVE Ollama '+model+' '+w+'px: metadata probe, real consented draft '+draft+', explanation, quiz, explicit local conversation, no account writes PASS');
 }catch(e){console.error('Live model UI failure',w,await ctx.pages()[0]?.locator('body').innerText().catch(()=>''));throw e;}finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
