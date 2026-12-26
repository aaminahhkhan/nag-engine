const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-f4-shots';fs.mkdirSync(out,{recursive:true});
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),owner=id(940),other=id(941),day='2026-12-26',zone='Asia/Karachi',base=Date.parse(day+'T10:00:00+05:00'),rule='F4_back_and_calm';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'calm-return@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'};
const session={access_token:'calm-fixture',refresh_token:'calm-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
async function until(f,label){for(let i=0;i<180;i++){if(await f())return;await new Promise(r=>setTimeout(r,50));}throw Error(label)}
async function journey(browser,w,h,mode){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:'UTC',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const tasks=[{id:id(100),occ:id(200),title:'Review lecture notes',status:'pending'},{id:id(101),occ:id(201),title:'Put away books',status:'pending'}],events=[],claims=[],shown=[],business=[],errors=[],breaks=[];
 let shutdownId=mode==='normal'?null:id(300),ended=mode==='normal'?null:base+30000,snapshots=0,hideEvents=false,reserved=false,release;
 const target=()=>{if(!shutdownId||!ended||tasks.some(t=>t.status!=='done'))return null;const[p,t]=tasks;if(p.at<ended||t.at-p.at<120000||t.at>=ended+600000)return null;return {kind:'calm_return',shutdown_id:shutdownId,ended_ms:ended,task_id:t.id,occurrence_id:t.occ,event_id:t.event,at_ms:t.at,prior_task_id:p.id,prior_occurrence_id:p.occ,prior_event_id:p.event,prior_at_ms:p.at};};
 try{
  page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(base)});
  await page.addInitScript(({session,owner,rest})=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session));if(rest&&!localStorage.getItem('@lifequest/protected-time/v1/'+owner))localStorage.setItem('@lifequest/protected-time/v1/'+owner,JSON.stringify({version:1,entries:[{id:'private-rest',kind:'sleep',title:'Rest',day:'2026-12-26',time:'10:00',minutes:60}]}));},{session,owner,rest:mode==='rest'});
  await ctx.route('https://lifequest-demo.invalid/**',async route=>{
   const req=route.request(),u=new URL(req.url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};if(req.method()==='OPTIONS')return route.fulfill({status:200,headers});let data=[];
   if(u.pathname==='/auth/v1/user')data=user;
   else if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:'Nora',timezone:zone,gender:'unset',onboarded_at:'2026-12-01T00:00Z',prayer_location:null,intensity:2,nags_enabled:mode!=='off',quiet_hours_start:mode==='quiet'?'09:00:00':null,quiet_hours_end:mode==='quiet'?'12:00:00':null};
   else if(u.pathname.endsWith('/rest/v1/user_state'))data={user_id:owner,level:1,xp_total:0,coins:0,trust:20,streak_current:0,streak_best:0,shutdowns_today:shutdownId?1:0,cooldown_until:ended?new Date(ended).toISOString():null};
   else if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine')data=tasks.map(t=>({id:t.id,title:t.title,kind:'one_off',effort:2,important:false,schedule_time:null,duration_min:null,quick_mark_created_at:new Date(base-3600000).toISOString()}));
   else if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+day)data=tasks.map(t=>({id:t.occ,task_id:t.id,occurrence_date:day,status:t.status,completed_at:t.status==='done'?new Date(t.at).toISOString():null,xp_awarded:0,coins_awarded:0,planned_clock:null,scheduled_at:null}));
   else if(u.pathname.endsWith('/rest/v1/events'))data=hideEvents?[]:[...events].reverse();
   else if(u.pathname.includes('/rpc/')){
    const a=req.postDataJSON(),action=u.pathname.split('/').at(-1);data={};
    if(action==='apply_owned_shutdown_cooldown'){
     assert.equal(a.p_expected_owner,owner);assert.equal(a.p_reason,'poke_spam');assert(!shutdownId);shutdownId=a.p_request_id;ended=Date.parse(a.p_requested_at)+30000;breaks.push(a);
     data={outcome:'started',request_id:shutdownId,server_now:a.p_requested_at,cooldown_until:new Date(ended).toISOString(),shutdowns_today:1,duration_seconds:30};events.push({id:shutdownId,client_event_id:shutdownId,user_id:owner,type:'shutdown_started',occurred_at:a.p_requested_at,received_at:a.p_requested_at,payload:{cooldown_until:data.cooldown_until}});
    }else if(action==='complete_occurrence'||action==='uncomplete_occurrence'){
     const row=tasks.find(t=>t.occ===a.p_occurrence_id);assert(row);business.push(action);row.status=action==='complete_occurrence'?'done':'pending';row.at=await page.evaluate(()=>Date.now());row.event=a.p_client_event_id;
     events.push({id:row.event,client_event_id:row.event,user_id:owner,type:row.status==='done'?'task_completed':'task_uncompleted',occurred_at:new Date(row.at).toISOString(),received_at:new Date(row.at).toISOString(),payload:{occurrence_id:row.occ}});
    }else if(action==='timed_completion_snapshot'){
     snapshots++;assert.deepEqual(a,{expected_owner:owner,expected_zone:zone,expected_today:day});data={owner_id:mode==='foreign'?other:owner,profile_day:day,profile_timezone:zone,target:null,return_target:target()};
    }else if(action==='claim_calm_return_nag'){
     const r=a.p_request;assert.equal(r.owner_id,owner);assert.equal(r.day,day);assert.equal(r.zone,zone);assert.equal(r.rule_id,rule);assert.equal(r.reminder_key,'calm-return/'+shutdownId);assert.deepEqual(r.target,target());claims.push(r);const already=reserved;reserved=true;
     if(mode==='undo')await new Promise(resolve=>{release=resolve;});data={...r,outcome:already?'already_claimed':'claimed'};
    }else if(action==='log_owned_event'){
     events.push({id:a.p_client_event_id,client_event_id:a.p_client_event_id,user_id:owner,type:a.p_type,screen:a.p_screen,occurred_at:a.p_occurred_at,received_at:a.p_occurred_at,payload:a.p_payload});data={client_event_id:a.p_client_event_id,logged:true};if(a.p_type==='nag_shown'&&a.p_payload.rule_id===rule)shown.push(a.p_payload);
    }else if(action==='claim_passive_nag'||action==='claim_timed_completion_nag')data={...a.p_request,outcome:'ineligible'};
    else if(/adjust_trust|award|purchase|create_task|create_chat_task_batch|carry_forward|apply_owned/.test(action))business.push(action);
   }else if(req.method()==='PATCH')business.push(u.pathname);
   return route.fulfill({status:200,headers,json:data});
  });
  const b=name=>page.getByRole('button',{name,exact:true}),caption=page.getByTestId('calm-return-caption'),check=i=>page.getByRole('checkbox',{name:new RegExp(tasks[i].title)});
  if(mode==='normal'){
   await page.goto(site);await check(0).waitFor();const poke=b('Poke X');await poke.waitFor();for(let i=0;i<16;i++)await poke.tap();await page.clock.fastForward(1000);await until(()=>breaks.length===1,'no actual poke break');await page.getByTestId('x-cooldown-notice').waitFor();
   await b('Agenda').tap();await page.getByRole('heading',{name:'Agenda',exact:true}).waitFor();
  }else{await page.goto(site+'#/agenda');await check(0).waitFor();if(mode==='off')assert.equal(await page.getByTestId('x-cooldown-notice').count(),0,'Disabled X must not show a break banner');else await page.getByTestId('x-cooldown-notice').waitFor();}
  await page.clock.fastForward(31000);await page.getByTestId('x-cooldown-notice').waitFor({state:'hidden'});
  // Mere clock passage after the break does not trigger a return cue.
  await page.clock.fastForward(30000);assert.equal(claims.length,0);assert.equal(snapshots,0);assert.equal(await caption.count(),0);
  if(mode==='idle'){await page.clock.fastForward(180000);assert.equal(snapshots,0);assert.equal(claims.length,0);assert.deepEqual(business,[]);console.log('F4 idle '+w+' PASS: no marks, no cue');return;}
  await check(0).tap();await until(()=>tasks[0].status==='done','no first mark');assert.equal(claims.length,0);assert.equal(await caption.count(),0);
  await page.clock.fastForward(mode==='short'?30000:130000);await check(1).tap();await until(()=>tasks[1].status==='done','no second mark');
  if(['quiet','rest','foreign','off','short'].includes(mode)){
   await page.clock.fastForward(10000);assert.equal(claims.length,0);assert.equal(shown.length,0);assert.equal(await caption.count(),0);if(mode==='short'||mode==='off')assert.equal(snapshots,0);
  }else if(mode==='undo'){
   await until(()=>!!release,'pending claim');await check(0).tap();await until(()=>tasks[0].status==='pending','prior undone');release();await page.clock.fastForward(10000);assert.equal(shown.length,0);assert.equal(await caption.count(),0);
  }else{
   await until(()=>shown.length===1,'return cue missing');await caption.waitFor();assert.equal(claims.length,1);assert.equal(shown[0].passive_claim_id,claims[0].claim_id);
   assert.doesNotMatch(shown[0].line_text,/behave|cheat|punish|fake|you were bad|do your work/i);const appearance=await caption.evaluate(e=>({fg:getComputedStyle(e).color,bg:getComputedStyle(e.parentElement).backgroundColor}));assert.deepEqual(appearance,{fg:'rgb(36, 87, 71)',bg:'rgb(220, 238, 230)'});
   await page.screenshot({path:out+'/'+w+'-calm-return.png'});await b('Dismiss X messages').tap();hideEvents=true;await page.reload();await until(()=>claims.length>=2,'no cold exact duplicate refusal');assert.equal(shown.length,1);assert.equal(await caption.count(),0);
  }
  assert.deepEqual(business,['complete_occurrence','complete_occurrence',...(mode==='undo'?['uncomplete_occurrence']:[])]);assert.deepEqual(errors,[]);
  console.log('F4 '+mode+' '+w+'px PASS: real checkmarks after break, '+(mode==='normal'?'one exact cue and cold duplicate refusal':'protected/foreign/short/undo silence')+', no ladder or reward mutation.');
 }catch(e){console.error({errors,snapshots,claims:claims.length,shown:shown.length,business,breaks:breaks.length});await page.screenshot({path:out+'/'+w+'-'+mode+'-failure.png'}).catch(()=>{});throw e;}finally{if(release)release();await ctx.close();}
}
(async()=>{const browser=await chromium.launch({headless:true});try{for(const[w,h,mode]of[[320,780,'normal'],[390,844,'normal'],[430,900,'normal'],[390,844,'quiet'],[390,844,'rest'],[390,844,'foreign'],[390,844,'undo'],[390,844,'short'],[390,844,'off'],[390,844,'idle']].filter(r=>!process.env.LIFEQUEST_QA_MODE||r[2]===process.env.LIFEQUEST_QA_MODE))await journey(browser,w,h,mode);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
