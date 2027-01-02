const {passiveClaimFixture}=require('./passiveClaimFixture.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-quiet-synthetic';
fs.mkdirSync(out,{recursive:true});
const day='2026-12-23',zone='Asia/Karachi',owner='00000000-0000-4000-8000-000000000151',key='@lifequest/in-app-quiet-pause/v1/'+owner;
const user={id:owner,aud:'authenticated',role:'authenticated',email:'quiet-pause@example.invalid',app_metadata:{},user_metadata:{},created_at:day+'T00:00:00Z'},session={access_token:'quiet-paused-test',refresh_token:'fixture-only',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const wait=async(pred,reason)=>{for(let i=0;i<200;i++){if(await pred())return;await new Promise(r=>setTimeout(r,50));}throw Error(reason)};
(async()=>{const browser=await chromium.launch({headless:true});try{for(const [w,h] of [[320,700],[390,844],[430,900]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const claimService=passiveClaimFixture(owner),shown=[],events=[],writes=[],external=[],errors=[];
 const profile={display_name:'Quiet Nora',gender:'unset',timezone:zone,onboarded_at:day+'T00:00:00Z',prayer_location:{enabled:false},nags_enabled:true,intensity:2,quiet_hours_start:null,quiet_hours_end:null};
 const tasks=[{id:uuid(1),occ:uuid(11),title:'Earlier lecture',clock:'12:00',at:day+'T07:00:00Z'},{id:uuid(2),occ:uuid(12),title:'Fresh reading',clock:'12:16',at:day+'T07:16:00Z'}];
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),strip=page.getByTestId('in-app-quiet-strip'),controls=page.getByTestId('in-app-quiet-controls'),sheet=page.getByRole('heading',{name:'Profile & Settings',exact:true});
 const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
 const go=route=>page.evaluate(r=>location.hash='#/'+r,route),forward=minutes=>page.clock.fastForward(minutes*60000);
 let stage='initial setup';
 try{
  await page.clock.install({time:new Date(day+'T11:59:00+05:00')});page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(s=>{if(!localStorage.getItem('quiet-pause-seeded')){localStorage.setItem('quiet-pause-seeded','1');localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s));}},session);
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.host!=='lifequest-demo.invalid'){external.push(u.host);return route.abort();}
   const method=req.method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'},reply=(json,status=200)=>route.fulfill({json,status,headers});
   if(method==='OPTIONS')return route.fulfill({status:200,headers});let data=[];
   if(u.pathname==='/auth/v1/user')data=user;
   if(u.pathname.endsWith('/rest/v1/profiles')){if(method==='PATCH')writes.push({profile:req.postDataJSON()});data=profile;}
   if(u.pathname.endsWith('/rest/v1/user_state'))data={level:4,xp_total:0,coins:0,trust:20,streak_current:0,streak_best:0,shutdowns_today:0};
   if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine')data=tasks.map(x=>({id:x.id,title:x.title,kind:'one_off',effort:2,important:false,schedule_time:x.clock,duration_min:null}));
   if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+day)data=tasks.map(x=>({id:x.occ,task_id:x.id,occurrence_date:day,status:'pending',xp_awarded:0,coins_awarded:0,scheduled_at:x.at,planned_clock:x.clock,clock_override:false}));
   if(u.pathname.endsWith('/rest/v1/events'))data=events.slice().sort((a,b)=>b.received_at.localeCompare(a.received_at)||b.id.localeCompare(a.id));
   if(u.pathname.includes('/rpc/')){const action=u.pathname.split('/').at(-1),args=req.postDataJSON()??{};data={};
    if(action==='claim_passive_nag')data=claimService.claim(args);
    if(action==='claim_overdue_nag'){writes.push(action);return reply({outcome:'ineligible',...args.p_request});}
    if(action==='log_owned_event'){
     if(!events.some(e=>e.client_event_id===args.p_client_event_id)){
      const ev={id:args.p_client_event_id,client_event_id:args.p_client_event_id,type:args.p_type,screen:args.p_screen,payload:args.p_payload,occurred_at:args.p_occurred_at,received_at:args.p_occurred_at};
      events.push(ev);if(ev.type==='nag_shown')shown.push(ev);
     }data={client_event_id:args.p_client_event_id,logged:true};
    }
    if(/complete_occurrence|uncomplete_occurrence|save_reviewed_task_creation|create_chat_task_batch|adjust_trust|purchase_reward|confirm_shutdown/.test(action))writes.push(action);
   }
   return reply(data);
  });
  await page.goto(site);await t('Quiet Nora').waitFor();await b('Chat with X').tap();await f('Message X').fill('Pause X for 15 minutes');await b('Send message').tap();await sheet.waitFor();await controls.waitFor();await controls.getByRole('button',{name:'Pause X for 15 min'}).tap();await controls.getByText(/X is quiet for about 15 min/).waitFor();const rec=await read();assert(rec&&rec.until-rec.startedAt===15*60000);await b('Close settings').tap();await strip.waitFor();
  stage='due phase occurs during a protected screen and the explicit pause; no deferred claim';
  await go('help');await page.getByRole('heading',{name:'Help',exact:true}).waitFor();await forward(2);assert.equal(claimService.requests.length,0);assert.equal(shown.length,0);
  await go('home');await t('Quiet Nora').waitFor();await strip.waitFor();await b('Poke X').tap();await page.clock.fastForward(2000);await wait(()=>shown.some(ev=>ev.payload.rule_id.startsWith('A1_poke_')),'direct poke should still get a reply');assert.equal(claimService.requests.length,0);assert.equal(shown.filter(ev=>ev.payload.rule_id.startsWith('B1_')).length,0);
  await go('chat');await f('Message X').waitFor();await forward(7);assert.equal(claimService.requests.length,0,'no held earlier due reminder during pause');
  stage='cold reload preserves the explicit pause and exact elapsed expiry';
  await page.reload();await f('Message X').waitFor();await strip.waitFor();assert.deepEqual(await read(),rec);assert.equal(claimService.requests.length,0);await strip.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/quiet-persisted-'+w+'.png'});
  await page.clock.setSystemTime(new Date(rec.until+1000));await page.clock.fastForward(31_000);await strip.waitFor({state:'hidden'});assert.deepEqual(await read(),rec);assert.equal(claimService.requests.length,0,'expired earlier phase must not be replayed');
  stage='fresh eligible normal due reminder after expiry only';
  await page.clock.setSystemTime(new Date(day+'T12:16:10+05:00'));await page.clock.fastForward(32_000);
  await page.getByTestId('x-global-nag').getByText(/Fresh reading/).waitFor();await wait(()=>shown.some(ev=>ev.payload.task_id===tasks[1].id&&ev.payload.rule_id==='B1_task_due_at_time'),'new due cue');
  assert.equal(claimService.requests.length,1);const event=shown.find(ev=>ev.payload.task_id===tasks[1].id);assert.equal(event.payload.rule_id,'B1_task_due_at_time');assert.notEqual(event.payload.deferred_from_protected_moment,true);assert(!shown.some(ev=>ev.payload.task_id===tasks[0].id));
  if(w===430){
   stage='damaged device record pauses unsolicited prompts until exact explicit reset';
   const damaged='{not-json';await page.evaluate(({key,damaged})=>{localStorage.setItem(key,damaged);window.dispatchEvent(new StorageEvent('storage',{key,newValue:damaged}));},{key,damaged});await strip.getByText('Quiet break needs checking',{exact:true}).waitFor();assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),damaged);
   await strip.getByRole('button',{name:'Review quiet break'}).tap();await controls.getByRole('button',{name:'Reset quiet break'}).waitFor();assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),damaged);await controls.getByRole('button',{name:'Reset quiet break'}).tap();await controls.getByRole('button',{name:'Close quiet break choices'}).waitFor();const cleared=await read();assert.equal(cleared.until,null);assert.equal(cleared.startedAt,null);await sheet.waitFor();await b('Close settings').tap();await strip.waitFor({state:'hidden'});
  }
  assert.deepEqual(writes,[]);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
  console.log('PASS '+w+' in-app quiet pause drops held reminders, direct poke responds, cold expiry, current new due only, explicit damaged preference recovery at 430');
 }catch(e){console.error('FAILED '+w+' '+stage,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-4000),{claims:claimService.requests,shown,writes,external,errors});await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
 finally{await ctx.close();}
}}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
