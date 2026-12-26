const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-plan-shots';
const baseline=process.env.LIFEQUEST_EXPECT_PLAN_GAP==='1',day='2026-12-24',zone='Asia/Karachi';
const owner='00000000-0000-4000-8000-000000000594',user={id:owner,aud:'authenticated',role:'authenticated',email:'timing-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:day+'T00:00Z'};
const session={access_token:'timing-fixture-only',refresh_token:'no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const rows=[{id:'past',title:'Draft assignment',clock:'14:30',minutes:30},{id:'unknown',title:'Read notes',clock:'15:00',minutes:null},{id:'now',title:'Practice algorithms',clock:'15:45',minutes:30},{id:'later',title:'Review arrays',clock:'16:30',minutes:20},{id:'unresolved',title:'Check clock',clock:'17:00',minutes:15,missing:true},{id:'done',title:'Finished earlier',clock:'14:00',minutes:20,status:'done'},{id:'skipped',title:'Skipped earlier',clock:'13:00',minutes:15,status:'skipped'},{id:'wrong',title:'Mismatched clock',clock:'18:00',actual:'18:30',minutes:15},{id:'any',title:'Read anything',clock:null,minutes:null}];
const labels={past:'Planned time passed',unknown:'Start time reached',now:'Planned now',later:'Later today'};
const bg={past:'rgb(247, 228, 186)',unknown:'rgb(247, 228, 186)',now:'rgb(220, 238, 230)',later:'rgb(224, 234, 241)'};
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{for(const w of baseline?[390]:[320,390,430]){
 const ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===390?844:900},timezoneId:w===430?'UTC':zone,isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'}),p=await ctx.newPage(),writes=[],errors=[];
 try{
  p.on('pageerror',e=>errors.push(e.message));await p.clock.install({time:new Date(day+'T16:00:00+05:00')});
  await p.addInitScript(s=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s));},session);
  await ctx.route('https://lifequest-demo.invalid/**',async route=>{
   const u=new URL(route.request().url()),m=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};if(m==='OPTIONS')return route.fulfill({status:200,headers});let data=[];
   if(u.pathname==='/auth/v1/user')data=user;
   if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:day+'T00:00Z',prayer_location:{enabled:false},intensity:2,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
   if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:0,coins:0,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
   if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine')data=rows.map(t=>({id:t.id,title:t.title,kind:'one_off',effort:2,important:false,schedule_time:t.clock,duration_min:t.minutes}));
   if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+day)data=rows.map(t=>({id:'occ-'+t.id,task_id:t.id,occurrence_date:day,status:t.status??'pending',xp_awarded:0,coins_awarded:0,planned_clock:t.clock,scheduled_at:t.clock&&!t.missing?new Date(day+'T'+(t.actual??t.clock)+':00+05:00').toISOString():null}));
   if(u.pathname.includes('/rpc/')){const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};if(/^(complete_occurrence|uncomplete_occurrence|create_reviewed_task|reviewed_focus_reward_action|mark_prayer)$/.test(action))writes.push(action);}
   return route.fulfill({status:200,headers,json:data});
  });
  const checkbox=id=>p.getByRole('checkbox',{name:new RegExp(rows.find(t=>t.id===id).title)});
  const verify=async(id,label,color)=>{const check=checkbox(id),tag=check.getByText(label,{exact:true});await tag.waitFor();assert.equal(await tag.evaluate(el=>getComputedStyle(el).backgroundColor),color);let b=await check.boundingBox();assert(b&&b.height>=44&&b.width>=44);};
  await p.goto(site);await checkbox('now').waitFor();
  if(baseline){await checkbox('now').getByText('Due',{exact:true}).waitFor();await checkbox('now').scrollIntoViewIfNeeded();await p.screenshot({path:out+'/home-before.png'});}
  else{for(const id of Object.keys(labels))await verify(id,labels[id],bg[id]);await checkbox('now').scrollIntoViewIfNeeded();await p.screenshot({path:out+'/home-'+w+'.png'});}
  await p.getByRole('button',{name:'Agenda',exact:true}).tap();await checkbox('now').waitFor();
  if(baseline){await checkbox('now').getByText('Overdue',{exact:true}).waitFor();await checkbox('now').scrollIntoViewIfNeeded();await p.screenshot({path:out+'/agenda-before.png'});console.log('BASELINE: same active planned window says Due on Home and Overdue in Agenda');continue;}
  for(const id of Object.keys(labels))await verify(id,labels[id],bg[id]);
  await checkbox('unresolved').getByText('Time needs review · no alarm',{exact:true}).waitFor();await checkbox('wrong').getByText('Check saved time',{exact:true}).waitFor();
  for(const id of ['done','skipped','any','wrong','unresolved'])for(const label of Object.values(labels))assert.equal(await checkbox(id).getByText(label,{exact:true}).count(),0);
  await checkbox('now').scrollIntoViewIfNeeded();await p.screenshot({path:out+'/agenda-'+w+'.png'});
  // Existing 30-second foreground clock tick, not a refresh or task mutation.
  await p.clock.fastForward(16*60000);await verify('now','Planned time passed',bg.past);await verify('later','Later today',bg.later);
  await p.clock.fastForward(15*60000);await verify('later','Planned now',bg.now);
  await p.clock.fastForward(20*60000);await verify('later','Planned time passed',bg.past);
  assert.equal(await p.getByTestId('agenda-next-commitment').count(),0,'Mismatched saved clock must not be presented as next scheduled');
  assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  console.log('Actual Home and Agenda planned window states, exact clock refusal, settled/untimed silence, live boundary transition, no writes PASS',w);
 }catch(e){await p.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
