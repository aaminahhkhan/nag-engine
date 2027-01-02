const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-learning-task-shots';
fs.mkdirSync(out,{recursive:true});
const A='00000000-0000-4000-8000-000000000498',B='00000000-0000-4000-8000-000000000499',today='2026-12-23',zone='Asia/Karachi',authKey='sb-lifequest-demo-auth-token';
const user=id=>({id,aud:'authenticated',role:'authenticated',email:'learning-task@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'});
const session=id=>({access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:user(id)});
const key=id=>'@lifequest/project-cards/v1/'+id;
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.LIFEQUEST_CHROMIUM_PATH||undefined});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'});
  const page=await ctx.newPage(),errors=[],attempts=[],canonical=[],unwanted=[],ai=[];let actor=A;
  const original={id:'course',title:'Kotlin course',kind:'project',dueDate:'2027-01-30',nextStep:'Practice',progress:[],learningPath:[
   {id:'a',kind:'skill',title:'Basics',minutes:null,prerequisites:[],completedOn:today},
   {id:'b',kind:'practice',title:'Build a list',minutes:w===430?null:25,prerequisites:['a']},
   {id:'c',kind:'milestone',title:'Ship demo',minutes:30,prerequisites:['b']}]};
  try{
   page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(today+'T10:00:00+05:00')});
   await page.addInitScript(({auth,key,original})=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(auth));if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify([original]));},{auth:session(A),key:key(A),original});
   await ctx.route('http://127.0.0.1:11434/**',route=>{ai.push(route.request().url());return route.abort()});
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(method==='OPTIONS')return route.fulfill({status:200,headers});let data=[];
    if(u.pathname==='/auth/v1/user')data=user(actor);
    if(u.pathname.endsWith('/rest/v1/profiles'))data={display_name:actor===A?'Nora':'Mira',user_id:actor,gender:'unset',timezone:zone,onboarded_at:today+'T00:00Z',prayer_location:null,intensity:1,nags_enabled:false};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.endsWith('/rest/v1/tasks')&&actor===A&&u.searchParams.get('kind')!=='eq.routine')data=canonical.map(r=>({id:r.id,title:r.title,kind:'one_off',effort:r.effort,important:r.important,schedule_time:null,duration_min:r.durationMinutes}));
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&actor===A)data=canonical.filter(r=>u.searchParams.getAll('occurrence_date').every(q=>q.startsWith('eq.')?r.day===q.slice(3):q.startsWith('gt.')?r.day>q.slice(3):q.startsWith('lte.')?r.day<=q.slice(4):true)).map(r=>({id:'occ-'+r.id,task_id:r.id,occurrence_date:r.day,status:'pending',xp_awarded:0,coins_awarded:0,scheduled_at:null}));
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),req=route.request().postDataJSON();data={};
     if(action==='create_chat_task_batch'){
      assert.equal(actor,A);assert.equal(req.p_expected_owner,A);
      assert.deepEqual(req.p_rows,[{title:'Build a list',day:w===430?'2026-12-24':today,effort:2,important:false,durationMinutes:w===430?null:25}]);
      attempts.push(req);if(!canonical.length)canonical.push({...req.p_rows[0],id:'task-1'});data={task_ids:['task-1']};
     }else if(action==='log_owned_event')data={client_event_id:req.p_client_event_id,logged:true};
     else if(/create_task|create_reviewed_task|complete_occurrence|uncomplete_occurrence|reward|adjust_trust|purchase/.test(action))unwanted.push(action);
    }else if(method==='PATCH'||method==='DELETE')unwanted.push(u.pathname);
    return route.fulfill({status:200,headers,json:data});
   });
   const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
   const send=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
   const stored=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key(A));
   const ensureReady=async()=>{await f('Message X').waitFor();await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Draft next learning task').click({trial:true});await b('Close quick actions').tap();};
   await page.goto(site+'#/chat');await ensureReady();
   await send('Add: Keep this draft');await f('Draft task title').waitFor();await send('Draft my next learning task');
   await t('Finish or close your current review first. Nothing changed.').waitFor();assert.equal(await f('Draft task title').inputValue(),'Keep this draft');await b('Discard draft').tap();
   if(w===320){
    await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Draft next learning task').tap();
   }else await send('Plan my next learning step');
   await f('Draft task title').waitFor();assert.equal(await f('Draft task title').inputValue(),'Build a list');assert.equal(await f('Draft task minutes').inputValue(),w===430?'':'25');assert.equal(attempts.length,0);
   await page.getByText(/This task is separate from your learning progress/).waitFor();await b('Discard draft').tap();assert.deepEqual(await stored(),[original]);assert.equal(attempts.length,0);
   if(w===390){
    const peer=await ctx.newPage();await peer.goto(site+'#/cards');await peer.evaluate(key=>{const rows=JSON.parse(localStorage.getItem(key));rows[0].nextStep='Peer review';localStorage.setItem(key,JSON.stringify(rows));},key(A));await peer.close();
    await send('Draft my next learning task');await page.getByText(/saved path or Agenda changed/).waitFor();assert.equal(await f('Draft task title').count(),0);assert.equal(attempts.length,0);
    await page.reload();await ensureReady();
   }
   await send('Draft my next learning task');await f('Draft task title').waitFor();
   if(w===430){
    await page.clock.fastForward(16*60*60*1000);await page.waitForFunction(()=>document.body.innerText.includes('profile day changed'));
    assert.equal(await b('Add to Agenda').isEnabled(),false);assert.equal(attempts.length,0);await b('Discard draft').tap();
    await ensureReady();await send('Draft my next learning task');await f('Draft task title').waitFor();
   }
   await f('Draft task title').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/learning-task-draft-'+w+'.png'});
   assert.equal(attempts.length,0);await b('Add to Agenda').tap();await f('Draft task title').waitFor({state:'detached'});
   await page.waitForFunction(()=>!document.querySelector('[data-testid="chat-task-batch"]'));
   assert.equal(attempts.length,1);assert.equal(canonical.length,1);
   await b('Agenda').tap();await page.getByRole('checkbox',{name:/Build a list/}).waitFor();assert.equal(await page.getByRole('checkbox',{name:/Build a list/}).count(),1);
   await page.goto(site+'#/chat');await ensureReady();await send('Draft my next learning task');await page.getByText(/already have “Build a list” in today’s Agenda/).waitFor();
   assert.equal(await f('Draft task title').count(),0);assert.equal(attempts.length,1);
   const final=await stored();assert.deepEqual(final,[{...original,nextStep:w===390?'Peer review':original.nextStep}]);assert.deepEqual(unwanted,[]);assert.deepEqual(ai,[]);assert.deepEqual(errors,[]);
   await page.reload();await ensureReady();await send('Draft my next learning task');await page.getByText(/already have “Build a list” in today’s Agenda/).waitFor();assert.equal(attempts.length,1);
   console.log('Learning task draft '+w+'px: exact ready step, optional estimate, protected draft/cancel, stale peer/day, explicit canonical save, duplicate refusal/restart, unchanged learning progress and zero rewards/AI PASS');
  }catch(error){await page.screenshot({path:out+'/learning-task-failure-'+w+'.png'}).catch(()=>{});console.error(await page.locator('body').innerText().catch(()=>''));throw error;}finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
