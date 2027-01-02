const {openSettingsSection}=require('./settingsNavigation.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const {passiveClaimFixture}=require('./passiveClaimFixture.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-passive-claims';
fs.mkdirSync(out,{recursive:true});
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const owner=uuid(720),other=uuid(721),zone='Asia/Karachi',day='2026-12-24',start=new Date(day+'T07:00:00Z');
const at=offset=>new Date(start.getTime()+offset*60000).toISOString();
const task=(i,title,offset=0,duration=10)=>({id:uuid(730+i),occ:uuid(740+i),title,at:at(offset),clock:new Date(Date.parse(at(offset))+5*3600000).toISOString().slice(11,16),duration,status:'pending'});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function wait(pred,label='Expected real fixture action') {for(let i=0;i<220;i++){if(await pred())return;await pause(40);}throw Error(label);}
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
function service(id=owner,rows=[task(1,'First workshop')]){
 return {id,rows,profile:{user_id:id,display_name:id===owner?'Nora':'Other Willow',gender:'unset',timezone:zone,onboarded_at:day+'T00:00:00Z',prayer_location:null,intensity:2,nags_enabled:true,quiet_hours_start:null,quiet_hours_end:null},claims:passiveClaimFixture(id),attempts:[],shown:[],allEvents:[],reads:0};
}
async function client(browser,initial,w,h,{mode='normal',hold=null,hideHistory=true,switchTo=null}={}){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],localEvents=[];
 page.on('pageerror',e=>errors.push(e.message));
 const userFor=s=>({id:s.id,aud:'authenticated',role:'authenticated',email:s.id===owner?'claim-fixture@example.invalid':'other-fixture@example.invalid',app_metadata:{},user_metadata:{},created_at:day+'T00:00:00Z'});
 const sessionFor=s=>({access_token:'synthetic-claim-token-'+s.id,refresh_token:'synthetic-claim-refresh-'+s.id,expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:userFor(s)});
 const session=sessionFor(initial);
 await page.clock.install({time:new Date(at(1))});
 await page.addInitScript(token=>{if(location.hostname==='127.0.0.1'&&!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(token));},session);
 await ctx.route('https://lifequest-demo.invalid/**',async route=>{
  const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
  const reply=(data,status=200)=>route.fulfill({status,headers,json:data});
  if(method==='OPTIONS')return route.fulfill({status:200,headers});
  if(u.pathname==='/auth/v1/logout'&&method==='POST')return reply({});
  if(u.pathname==='/auth/v1/token'&&method==='POST'&&switchTo){
   const args=route.request().postDataJSON();assert.equal(args.email,userFor(switchTo).email);assert.equal(args.password,'fixturepass123');
   return reply(sessionFor(switchTo));
  }
  const s=switchTo&&route.request().headers()['authorization']==='Bearer '+sessionFor(switchTo).access_token?switchTo:initial;
  let data=[];
  if(u.pathname==='/auth/v1/user')data=userFor(s);
  if(u.pathname.endsWith('/rest/v1/profiles')){
   if(method==='PATCH'){s.profile={...s.profile,...route.request().postDataJSON()};data={user_id:s.id};}
   else data=s.profile;
  }
  if(u.pathname.endsWith('/rest/v1/user_state'))data={user_id:s.id,level:2,xp_total:0,coins:0,trust:20,streak_current:0,streak_best:0,shutdowns_today:0};
  if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine')data=s.rows.map(t=>({id:t.id,title:t.title,kind:'one_off',effort:2,important:false,schedule_time:t.clock,duration_min:t.duration}));
  if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+day){
   s.reads++;data=s.rows.map(t=>({id:t.occ,task_id:t.id,occurrence_date:day,status:t.status,xp_awarded:0,coins_awarded:0,scheduled_at:t.at,planned_clock:t.clock}));
  }
  if(u.pathname.endsWith('/rest/v1/events'))data=(hideHistory?localEvents.filter(e=>e.user_id===s.id):s.allEvents).slice().sort((a,b)=>b.received_at.localeCompare(a.received_at)||b.id.localeCompare(a.id));
  if(u.pathname.includes('/rpc/')){
   const name=u.pathname.split('/').at(-1),args=route.request().postDataJSON()??{};data={};
   if(name==='claim_passive_nag'){
    // One shared canonical service for independent browsers. The decision is
    // committed before the response is delayed/lost; event history need not
    // have synced to either device.
    const decision=s.claims.claim(args);s.attempts.push({decision,client:page});
    if(s===initial&&mode==='hold'&&hold)await hold.promise;
    if(mode==='drop'&&decision.outcome==='claimed')return route.abort('failed').catch(()=>{});
    if(mode==='foreign'&&decision.outcome==='claimed')data={...decision,owner_id:other};
    else data=decision;
   }
   if(name==='log_owned_event'){
    const e={id:args.p_client_event_id,client_event_id:args.p_client_event_id,received_at:args.p_occurred_at,occurred_at:args.p_occurred_at,user_id:s.id,type:args.p_type,payload:args.p_payload,screen:args.p_screen};
    if(!localEvents.some(row=>row.id===e.id)){
     localEvents.push(e);s.allEvents.push(e);
     if(e.type==='nag_shown')s.shown.push({event:e,client:page});
    }
    data={client_event_id:args.p_client_event_id,logged:true};
   }
  }
  return reply(data).catch(()=>{});
 });
 return {ctx,page,errors,localEvents};
}
const passive=s=>s.shown.filter(x=>x.event.payload.rule_id.startsWith('B1_')||['B3_evening_review','B6_morning_review'].includes(x.event.payload.rule_id));
const go=(page,route)=>page.evaluate(hash=>location.hash='#/'+hash,route);
const goChat=async page=>{await go(page,'chat');await page.getByRole('textbox',{name:'Message X',exact:true}).waitFor();};
const chatReady=page=>page.getByRole('textbox',{name:'Message X',exact:true}).waitFor();
const show=page=>page.getByTestId('x-global-nag');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  for(const [w,h] of [[320,700],[390,844],[430,900]]){
   const s=service(owner,[task(1,'First workshop'),task(2,'Second workshop',0,15)]);
   const a=await client(browser,s,w,h),b=await client(browser,s,w,h);
   try{
    // Both browsers load independent auth and event history. They contend
    // for the same first occurrence before either history is shared.
    await Promise.all([a.page.goto(site+'#/chat'),b.page.goto(site+'#/chat')]);
    await Promise.all([chatReady(a.page),chatReady(b.page)]);
    await wait(()=>s.attempts.length>=2,'Both independent devices must claim');
    const first=s.attempts.filter(x=>x.decision.target.task_id===s.rows[0].id);
    assert.equal(first.length,2);assert.deepEqual(first.map(x=>x.decision.outcome).sort(),['already_claimed','claimed']);
    await wait(()=>passive(s).length===1,'Exactly one actual first beat');
    const winner=passive(s)[0].client,loser=winner===a.page?b.page:a.page;
    await show(winner).getByText(/First workshop/).waitFor();assert.equal(await show(loser).count(),0);
    assert.equal(passive(s)[0].event.payload.passive_claim_id,first.find(x=>x.decision.outcome==='claimed').decision.claim_id);
    await winner.screenshot({path:out+'/cross-device-claim-'+w+'.png'});
    // A refusal must not block the next distinct pending target.
    await Promise.all([a.page.clock.fastForward(30_000),b.page.clock.fastForward(30_000)]);
    await wait(()=>passive(s).some(x=>x.event.payload.task_id===s.rows[1].id),'The next due task must still speak');
    assert.equal(passive(s).filter(x=>x.event.payload.task_id===s.rows[0].id).length,1);
    assert.equal(passive(s).filter(x=>x.event.payload.task_id===s.rows[1].id).length,1);
    await a.page.reload();await chatReady(a.page);await a.page.clock.fastForward(30_000);
    await pause(200);assert.equal(passive(s).length,2);
    assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
    console.log(w+'px two independent app contexts: one first phase, exact displayed receipt, second task not starved and reload does not duplicate PASS');
   }finally{await a.ctx.close();await b.ctx.close();}
  }
  for(const scenario of ['navigate','disabled','quiet','completed','hidden','timeout','drop','foreign']){
   const s=service(),gate=deferred();
   const a=await client(browser,s,390,844,{mode:scenario==='drop'||scenario==='foreign'?scenario:'hold',hold:gate});
   try{
    await a.page.goto(site+'#/chat');await chatReady(a.page);
    await wait(()=>s.attempts.length===1,'Exact first claim sent');
    assert.equal(s.attempts[0].decision.outcome,'claimed');
    const p=a.page;
    if(scenario==='navigate'){
     await go(p,'help');await p.getByRole('heading',{name:'Help',exact:true}).waitFor();
     await goChat(p);
    }else if(scenario==='disabled'||scenario==='quiet'){
     await go(p,'home');await p.getByRole('button',{name:'Settings',exact:true}).tap();
     await p.getByRole('heading',{name:'Profile & Settings',exact:true}).waitFor();
     await openSettingsSection(p,'reminders');if(scenario==='disabled')await p.getByRole('switch',{name:'X reminders',exact:true}).tap();
     else{
      await p.getByRole('textbox',{name:'Quiet hours start',exact:true}).fill('12:00');
      await p.getByRole('textbox',{name:'Quiet hours end',exact:true}).fill('13:00');
     }
     await p.getByRole('button',{name:'Save changes',exact:true}).tap();
     await p.getByRole('heading',{name:'Profile & Settings',exact:true}).waitFor({state:'hidden'});await goChat(p);
    }else if(scenario==='completed'){
     s.rows[0].status='done';const before=s.reads;
     await go(p,'agenda');await p.getByRole('button',{name:'Refresh',exact:true}).tap();
     await wait(()=>s.reads>before,'Changed canonical row was re-read');await goChat(p);
    }else if(scenario==='timeout'){
     await p.clock.fastForward(9000);
    }else if(scenario==='hidden'){
     await p.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'hidden'});document.dispatchEvent(new Event('visibilitychange'));});
     await p.evaluate(()=>{delete document.visibilityState;document.dispatchEvent(new Event('visibilitychange'));});
    }
    gate.resolve();await pause(300);
    assert.equal(passive(s).length,0,scenario+' must not log an unseen beat');
    assert.equal(await show(p).getByText(/First workshop/).count(),0);
    // A lost or late positive receipt cannot speak on a second session.
    await p.reload();await chatReady(p);
    await p.clock.fastForward(30_000);await pause(150);
    assert.equal(passive(s).length,0,scenario+' must never replay an ambiguous reservation');
    assert.deepEqual(a.errors,[]);
    console.log('Late/uncertain claim '+scenario+': no bubble, no fake history, no replay PASS');
   }finally{gate.resolve();await a.ctx.close();}
  }
  for(const review of ['morning','evening']){
   const rows=review==='morning'?[]:[{...task(1,'Open note'),at:null,clock:null},{...task(2,'Open sketch'),at:null,clock:null}];
   const r=service(owner,rows);r.profile[review+'_review_time']='12:00:00';
   const a=await client(browser,r,320,700),b=await client(browser,r,430,900);
   try{
    const url=review==='morning'?site:site+'#/chat';
    await Promise.all([a.page.goto(url),b.page.goto(url)]);
    await wait(()=>r.attempts.length===2,'Both devices must claim the daily '+review+' slot');
    await wait(()=>passive(r).length===1);
    const first=passive(r)[0],loser=first.client===a.page?b.page:a.page;
    assert.deepEqual(r.attempts.map(x=>x.decision.outcome).sort(),['already_claimed','claimed']);
    assert.equal(first.event.payload.reminder_key,review+'-review/'+day);
    if(review==='morning'){
     await first.client.getByRole('button',{name:'Open morning check-in',exact:true}).waitFor();
     assert.equal(await loser.getByRole('button',{name:'Open morning check-in',exact:true}).count(),0);
    }else{
     await show(first.client).getByText(first.event.payload.line_text,{exact:true}).waitFor();
     assert.equal(await show(loser).getByText(first.event.payload.line_text,{exact:true}).count(),0);
    }
    assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);console.log('Two devices: one '+review+' review per profile day PASS');
   }finally{await a.ctx.close();await b.ctx.close();}
  }
  // Actual sign-out and sign-in while the previous account's network request
  // is outstanding, rather than merely substituting a forged receipt.
  {
   const old=service(owner),next=service(other,[task(3,'Other account study')]),gate=deferred();
   const a=await client(browser,old,390,844,{mode:'hold',hold:gate,switchTo:next});
   try{
    const p=a.page,b=name=>p.getByRole('button',{name,exact:true});
    await p.goto(site+'#/chat');await chatReady(p);await wait(()=>old.attempts.length===1);
    await go(p,'home');await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();
    await p.getByRole('textbox',{name:'Email',exact:true}).fill('other-fixture@example.invalid');
    await p.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();
    await p.getByText('Other Willow',{exact:true}).waitFor();
    gate.resolve();
    await wait(()=>passive(next).length===1,'New signed-in owner can claim independently');
    assert.equal(passive(old).length,0,'Late response cannot survive sign-out');
    assert.equal(passive(next)[0].event.payload.line_text.includes('Other account study'),true);
    assert.equal(await p.getByText(/First workshop/).count(),0);
    assert.deepEqual(a.errors,[]);console.log('Actual account switch during pending claim: old response discarded, new owner functional PASS');
   }finally{gate.resolve();await a.ctx.close();}
  }
  // Distinct phase for the same owner and occurrence after a documented block.
  const s=service(owner,[task(1,'Phase workshop',0,2)]);
  const a=await client(browser,s,390,844);
  try{
   await a.page.goto(site+'#/chat');await chatReady(a.page);await wait(()=>passive(s).length===1);
   await a.page.clock.fastForward(6*60000+30_000);await wait(()=>passive(s).length===2,'A distinct unmarked phase can speak');
   assert.deepEqual(passive(s).map(x=>x.event.payload.rule_id),['B1_task_due_at_time','B1_task_due_unmarked']);
   assert.equal(passive(s)[0].event.payload.reminder_key,passive(s)[1].event.payload.reminder_key);
   const claimsBefore=s.claims.requests.length;
   await go(a.page,'home');const poke=a.page.getByRole('button',{name:'Poke X',exact:true});await poke.waitFor();
   await poke.tap();await wait(()=>s.allEvents.some(e=>e.type==='x_poked'),'Deliberate poke must still be recorded');
   assert.equal(s.claims.requests.length,claimsBefore,'A deliberate poke has no claim dependency');
   assert.deepEqual(a.errors,[]);console.log('Distinct task phase and deliberate poke remain functional PASS');
  }finally{await a.ctx.close();}
  // Same synthetic target IDs in another signed-in account do not share a claim.
  {const s1=service(owner),s2=service(other),a=await client(browser,s1,320,700),b=await client(browser,s2,320,700);
  try{
   await Promise.all([a.page.goto(site+'#/chat'),b.page.goto(site+'#/chat')]);
   await wait(()=>passive(s1).length===1&&passive(s2).length===1);
   assert.notEqual(s1.claims.requests[0].owner_id,s2.claims.requests[0].owner_id);
   assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);console.log('Separate signed-in owners remain isolated PASS');
  }finally{await a.ctx.close();await b.ctx.close();}}
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
