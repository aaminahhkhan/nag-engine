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
  const page=await ctx.newPage(),errors=[],network=[],mutations=[];let owner=A,modelPresent=true;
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
   if(u.pathname==='/api/tags'){assert.equal(method,'GET');assert.equal(route.request().postData(),null);return route.fulfill({status:200,headers,json:{models:modelPresent?[{name:model}]:[]}});}
   assert.equal(u.pathname,'/api/chat');const body=route.request().postDataJSON();assert.equal(body.model,model);assert.equal(body.messages.length,2);assert.equal(body.messages[1].content,'Today please help me prepare the slides for 20 minutes');
   return route.fulfill({status:200,headers,json:{message:{content:JSON.stringify({kind:'draft',title:'Prepare the slides',durationMinutes:20})}}});
  });
  const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
  const saved=id=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key(id));
  await page.goto(site);await b('Settings').tap();await t('Profile & Settings').waitFor();
  await b('Set up local AI').tap();await f('Local Ollama server URL').fill('https://public.example');await f('Local Ollama model').fill(model);
  assert.equal(await b('Enable local AI on this device').isEnabled(),false);assert.equal(network.length,0);
  await f('Local Ollama server URL').fill(origin);modelPresent=false;await b('Test server and model').tap();await t('Server responded, but this exact model was not listed. Check the model name.').waitFor();
  modelPresent=true;await b('Test server and model').tap();await t('Server lists this model. A real response still needs your chat approval.').waitFor();
  assert.deepEqual(network,[['GET','/api/tags'],['GET','/api/tags']]);
  await page.screenshot({path:out+'/local-ai-settings-'+w+'.png'});
  await b('Enable local AI on this device').tap();await t('Local AI configured. Each message still needs approval.').waitFor();
  assert.deepEqual(await saved(A),{version:1,enabled:true,origin,model});assert.deepEqual(await saved(B),{version:1,enabled:false});
  await b('Close settings').tap();await page.goto(site+'#/chat');await page.reload();await t('Rules · Local AI optional').waitFor();
  await f('Message X').fill('Today please help me prepare the slides for 20 minutes');await b('Send message').tap();await b('Ask local AI').waitFor();
  assert.equal(network.length,2);await b('Ask local AI').tap();await f('Draft task title').waitFor();
  assert.equal(await f('Draft task title').inputValue(),'Prepare the slides');await b('Discard draft').tap();assert.equal(network.length,3);
  await page.goto(site);await page.reload();await b('Settings').tap();await b('Turn off local AI').tap();
  await t('Local AI turned off. Rules are still available.').waitFor();assert.deepEqual(await saved(A),{version:1,enabled:false});
  await b('Close settings').tap();await page.goto(site+'#/chat');await page.reload();await t('Rules · No AI required').waitFor();
  await f('Message X').fill('Today please help me prepare the slides for 20 minutes');await b('Send message').tap();
  assert.equal(await b('Ask local AI').count(),0);assert.equal(network.length,3);
  owner=B;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),session(B));await page.reload();await t('Rules · No AI required').waitFor();
  assert.deepEqual(await saved(B),{version:1,enabled:false});assert.deepEqual(mutations,[]);assert.deepEqual(errors,[]);
  console.log('Local AI '+w+'px: invalid public URL, metadata-only probe, explicit setup, real per-message approval, off/reload and separate account PASS');
 }finally{await ctx.close();}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
