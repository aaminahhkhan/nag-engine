const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-d5-shots';fs.mkdirSync(out,{recursive:true});
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),owner=id(920),other=id(921),day='2026-12-25',zone='Asia/Karachi',base=Date.parse(day+'T10:05:00+05:00'),key='timed-completion/'+day,rule='D5_quick_checkmarks';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'quick-mark@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'};
const session={access_token:'quick-fixture',refresh_token:'quick-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
async function until(f,label){for(let i=0;i<180;i++){if(await f())return;await new Promise(r=>setTimeout(r,50));}throw Error(label)}
async function journey(browser,w,h,mode){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:'UTC',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const tasks=[],events=[],claims=[],shown=[],business=[],errors=[],receipts=new Map();
 let snapshots=0,hideEvents=false,reserved=false,release;
 const target=()=>{const rows=tasks.filter(r=>r.status==='done');if(rows.length!==2)return null;const [p,t]=rows;return {kind:'instant_completion',task_id:t.id,occurrence_id:t.occ,event_id:t.event,at_ms:t.at,created_ms:t.created,mode:'instant',prior_task_id:p.id,prior_occurrence_id:p.occ,prior_event_id:p.event,prior_at_ms:p.at,prior_created_ms:p.created};};
 try{
  page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(base)});
  await page.addInitScript(({session,owner,rest})=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session));if(rest&&!localStorage.getItem('@lifequest/protected-time/v1/'+owner))localStorage.setItem('@lifequest/protected-time/v1/'+owner,JSON.stringify({version:1,entries:[{id:'private-rest',kind:'sleep',title:'Rest',day:'2026-12-25',time:'10:00',minutes:60}]}));},{session,owner,rest:mode==='rest'});
  await ctx.route('https://lifequest-demo.invalid/**',async route=>{
   const req=route.request(),u=new URL(req.url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
   if(req.method()==='OPTIONS')return route.fulfill({status:200,headers});let data=[];
   if(u.pathname==='/auth/v1/user')data=user;
   else if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:'Nora',timezone:zone,gender:'unset',onboarded_at:'2026-12-01T00:00Z',prayer_location:null,intensity:2,nags_enabled:true,quiet_hours_start:mode==='quiet'?'09:00:00':null,quiet_hours_end:mode==='quiet'?'12:00:00':null};
   else if(u.pathname.endsWith('/rest/v1/user_state'))data={user_id:owner,level:1,xp_total:0,coins:0,trust:20,streak_current:0,streak_best:0,shutdowns_today:0};
   else if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine')data=tasks.map(t=>({id:t.id,title:t.title,kind:'one_off',effort:2,important:false,schedule_time:null,duration_min:null,quick_mark_created_at:new Date(t.created).toISOString()}));
   else if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+day)data=tasks.map(t=>({id:t.occ,task_id:t.id,occurrence_date:day,status:t.status,completed_at:t.status==='done'?new Date(t.at).toISOString():null,xp_awarded:0,coins_awarded:0,planned_clock:null,scheduled_at:null}));
   else if(u.pathname.endsWith('/rest/v1/events'))data=hideEvents?[]:[...events].reverse();
   else if(u.pathname.includes('/rpc/')){
    const a=req.postDataJSON(),action=u.pathname.split('/').at(-1);data={};
    if(action==='reviewed_task_creation_status')data=receipts.get(a.p_request_id)??{owner_id:owner,request_id:a.p_request_id,outcome:'none'};
    else if(action==='save_reviewed_task_creation'){
     assert.equal(a.expected_owner,owner);assert.equal(a.expected_today,day);assert.equal(a.expected_zone,zone);assert.equal(a.p_review.kind,'one_off');assert.equal(a.p_review.clock,null);
     if(receipts.has(a.p_request_id))data=receipts.get(a.p_request_id);else{
      const row={id:id(100+tasks.length),occ:id(200+tasks.length),title:a.p_review.title,status:'pending',created:await page.evaluate(()=>Date.now()),at:null,event:null};tasks.push(row);business.push(action);
      data={owner_id:owner,request_id:a.p_request_id,outcome:'saved',task_id:row.id,occurrence_id:row.occ,review:{zone:a.expected_zone,today:a.expected_today,task:a.p_review}};receipts.set(a.p_request_id,data);
     }
    }else if(action==='complete_occurrence'||action==='uncomplete_occurrence'){
     const row=tasks.find(t=>t.occ===a.p_occurrence_id);assert(row);business.push(action);row.status=action==='complete_occurrence'?'done':'pending';row.at=await page.evaluate(()=>Date.now());row.event=a.p_client_event_id;
     if(row.status==='done')assert(row.at-row.created<=10000,'Actual test must mark within 10 seconds of fixture creation');
     events.push({id:a.p_client_event_id,client_event_id:a.p_client_event_id,user_id:owner,type:row.status==='done'?'task_completed':'task_uncompleted',occurred_at:new Date(row.at).toISOString(),received_at:new Date(row.at).toISOString(),payload:{occurrence_id:row.occ}});
    }else if(action==='timed_completion_snapshot'){
     snapshots++;assert.deepEqual(a,{expected_owner:owner,expected_zone:zone,expected_today:day});data={owner_id:mode==='foreign'?other:owner,profile_day:day,profile_timezone:zone,target:target()};
    }else if(action==='claim_timed_completion_nag'){
     const r=a.p_request;assert.equal(r.owner_id,owner);assert.equal(r.day,day);assert.equal(r.zone,zone);assert.equal(r.rule_id,rule);assert.equal(r.reminder_key,key);assert.deepEqual(r.target,target());claims.push(r);const already=reserved;reserved=true;
     if(mode==='undo')await new Promise(resolve=>{release=resolve;});data={...r,outcome:already?'already_claimed':'claimed'};
    }else if(action==='log_owned_event'){
     events.push({id:a.p_client_event_id,client_event_id:a.p_client_event_id,user_id:owner,type:a.p_type,screen:a.p_screen,occurred_at:a.p_occurred_at,received_at:a.p_occurred_at,payload:a.p_payload});data={client_event_id:a.p_client_event_id,logged:true};if(a.p_type==='nag_shown'&&a.p_payload.rule_id===rule)shown.push(a.p_payload);
    }else if(action==='claim_passive_nag')data={...a.p_request,outcome:'ineligible'};
    else if(/adjust_trust|award|purchase|create_task|create_chat_task_batch|carry_forward|apply_owned/.test(action))business.push(action);
   }else if(req.method()==='PATCH')business.push(u.pathname);
   return route.fulfill({status:200,headers,json:data});
  });
  const b=name=>page.getByRole('button',{name,exact:true}),dialog=page.getByRole('dialog'),caption=page.getByText('A little acknowledgment',{exact:true});
  await page.goto(site+'#/agenda');await page.getByRole('heading',{name:'Agenda',exact:true}).waitFor();
  const addMark=async(title,at)=>{
   await page.clock.setSystemTime(new Date(at));await b('Add task').first().tap();await dialog.waitFor();await dialog.getByRole('textbox',{name:'Task title'}).fill(title);await dialog.getByRole('button',{name:'Add task',exact:true}).tap();await dialog.waitFor({state:'hidden'});
   const row=tasks.at(-1);assert.equal(row.title,title);await page.clock.setSystemTime(new Date(row.created+2000));const check=page.getByRole('checkbox',{name:new RegExp(title)});await check.waitFor();await check.tap();await until(()=>row.status==='done','no saved checked');await until(()=>snapshots>=tasks.length,'missing canonical snapshot');return check;
  };
  const first=await addMark('Finish reading',base);assert.equal(claims.length,0);assert.equal(await caption.count(),0);
  await addMark('Put away notes',base+30000);
  if(['quiet','rest','foreign'].includes(mode)){await page.clock.fastForward(10000);assert.equal(claims.length,0);assert.equal(shown.length,0);assert.equal(await caption.count(),0);}
  else if(mode==='undo'){await until(()=>!!release,'pending confirm');await first.tap();await until(()=>tasks[0].status==='pending','prior undone');release();await page.clock.fastForward(10000);assert.equal(shown.length,0);assert.equal(await caption.count(),0);}
  else{
   await until(()=>shown.length===1,'D5 no shown receipt');await caption.waitFor();assert.equal(claims.length,1);assert.equal(shown[0].passive_claim_id,claims[0].claim_id);
   assert.match(shown[0].line_text,/quick|checked|earlier/i);assert.doesNotMatch(shown[0].line_text,/cheat|fake|lying|punish/i);const appearance=await caption.evaluate(e=>({fg:getComputedStyle(e).color,bg:getComputedStyle(e.parentElement).backgroundColor}));assert.deepEqual(appearance,{fg:'rgb(36, 87, 71)',bg:'rgb(220, 238, 230)'});
   await page.screenshot({path:out+'/'+w+'-quick-checkmarks.png'});await b('Dismiss X messages').tap();hideEvents=true;await page.reload();await until(()=>claims.length>=2,'no cold exact duplicate refusal');assert.equal(shown.length,1);assert.equal(await caption.count(),0);
  }
  assert.deepEqual(business,['save_reviewed_task_creation','complete_occurrence','save_reviewed_task_creation','complete_occurrence',...(mode==='undo'?['uncomplete_occurrence']:[])]);assert.deepEqual(errors,[]);
  console.log('D5 '+mode+' '+w+'px PASS: actual reviewed creation, two rapid checks, '+(mode==='normal'?'one exact visible cue and cold duplicate refusal':'exact protected/foreign/undo silence')+', no reward mutation.');
 }catch(e){console.error({errors,snapshots,claims:claims.length,shown:shown.length,business});await page.screenshot({path:out+'/'+w+'-'+mode+'-failure.png'}).catch(()=>{});throw e;}finally{if(release)release();await ctx.close();}
}
(async()=>{const browser=await chromium.launch({headless:true});try{for(const[w,h,mode]of[[320,780,'normal'],[390,844,'normal'],[430,900,'normal'],[390,844,'quiet'],[390,844,'rest'],[390,844,'foreign'],[390,844,'undo']].filter(r=>!process.env.LIFEQUEST_QA_MODE||r[2]===process.env.LIFEQUEST_QA_MODE))await journey(browser,w,h,mode);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
