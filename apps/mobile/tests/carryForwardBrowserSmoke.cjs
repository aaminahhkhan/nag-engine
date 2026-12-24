const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-carry-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000481',other='00000000-0000-4000-8000-000000000482',today='2026-12-23',yesterday='2026-12-22',zone='Asia/Karachi';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'carry-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'};
const session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'});
 try{
 const page=await ctx.newPage(),errors=[],carryWrites=[],completeWrites=[],unexpected=[];
 let title='Finish old assignment',carried=false,completed=false,xp=10,coins=4,creates=0,first=true;
 page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(today+'T16:00:00+05:00')});
 await page.addInitScript(s=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s))},session);
 await ctx.route('https://lifequest-demo.invalid/**',async route=>{
 const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
 const reply=(data,status=200)=>route.fulfill({status,headers,json:data});
 if(method==='OPTIONS')return route.fulfill({status:200,headers});
 let data=[];
 if(u.pathname==='/auth/v1/user')data=user;
 if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
 if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:xp,coins,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
 if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine')data=carried?[{id:'successor-task',title,kind:'one_off',effort:2,important:true,schedule_time:null,duration_min:25}]:[];
 if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+today)data=carried?[{id:'successor-occ',task_id:'successor-task',occurrence_date:today,status:completed?'done':'pending',xp_awarded:completed?20:0,coins_awarded:completed?4:0,planned_clock:null,scheduled_at:null,clock_override:false}]:[];
 if(u.pathname.includes('/rpc/')){
  const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
  if(action==='recovery_day_snapshot'){
   assert.equal(args.expected_owner,owner);assert.equal(args.expected_zone,zone);
   data={owner_id:owner,profile_day:today,profile_timezone:zone,day:args.requested_day,closed:true,rows:args.requested_day===yesterday?[{id:'old-occ',task_id:'old-task',status:'pending',title,kind:'one_off',unavailable:carried,carried_on:carried?today:null,effort:2,important:true,duration_min:25,can_carry:!carried}]:[]};
  }else if(action==='carry_forward_one_off_task'){
   carryWrites.push(args);assert.deepEqual(args,{expected_owner:owner,expected_zone:zone,expected_today:today,source_id:'old-occ',expected_day:yesterday,expected_title:title,expected_effort:2,expected_important:true,expected_duration:25});
   if(w===390&&first){first=false;title='Finish revised assignment';return reply({outcome:'source_changed'});}
   if(!carried){carried=true;creates++;}
   assert.equal(xp,10);assert.equal(coins,4);
   if(w===320&&first){first=false;return reply({outcome:'unconfirmed'});}
   data={outcome:'carried',owner_id:owner,source_occurrence_id:'old-occ',successor_task_id:'successor-task',successor_occurrence_id:'successor-occ',target_day:today};
  }else if(action==='complete_occurrence'){
   completeWrites.push(args);assert.equal(args.p_occurrence_id,'successor-occ');assert(!completed);completed=true;xp=30;coins=8;
   data={occurrence_id:'successor-occ',xp_total:xp,coins,level:2,xp_awarded:20,coins_awarded:4};
  }else if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
  else if(/(uncomplete_occurrence|create_task|move_reviewed|adjust_trust|award|purchase|delete_task)/.test(action))unexpected.push(action);
 }
 return reply(data);
 });
 const b=name=>page.getByRole('button',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
 await page.goto(site+'#/chat');await page.getByRole('textbox',{name:'Message X'}).waitFor();await b('Quick actions').tap();await page.getByRole('tab',{name:'Today',exact:true}).tap();await b('Review yesterday').tap();
 const panel=page.getByTestId('previous-day-recovery');await panel.waitFor();
 await b('Bring forward: '+title).tap();const review=page.getByTestId('carry-forward-review');await review.waitFor();
 await review.getByText('No time set · Effort 2/5 · Important · 25 min',{exact:true}).waitFor();
 assert.equal(carryWrites.length,0);await page.screenshot({path:out+'/carry-review-'+w+'.png'});
 await b('Keep the old plan').tap();assert.equal(await review.count(),0);assert.equal(carryWrites.length,0);
 await b('Bring forward: '+title).tap();await b('Confirm bring forward').tap();
 if(w===320){
  await review.getByText(/Couldn’t confirm the change/).waitFor();
  assert.equal(creates,1);assert.equal(carryWrites.length,1);
  await b('Confirm bring forward').tap();
 }else if(w===390){
  await panel.getByText(/saved task or calendar changed/).waitFor();assert.equal(creates,0);
  await b('Bring forward: Finish revised assignment').tap();await b('Confirm bring forward').tap();
 }
 await panel.getByText('Brought forward to today with no time set. Your original history and rewards stayed unchanged.',{exact:true}).waitFor();
 await panel.getByText(/Already brought forward on/).waitFor();assert.equal(await b('Bring forward: '+title).count(),0);
 assert.equal(creates,1);assert.equal(xp,10);assert.equal(coins,4);
 if(w===320){assert.equal(carryWrites.length,2);assert.deepEqual(carryWrites[0],carryWrites[1]);}
 await page.screenshot({path:out+'/carry-saved-'+w+'.png'});
 await b('View today’s tasks').tap();await t(title).waitFor();
 const check=page.getByRole('checkbox',{name:new RegExp(title)});
 await check.waitFor();assert.equal(await check.isChecked(),false);await check.tap();
 await page.getByRole('checkbox',{name:new RegExp(title)}).waitFor();
 await page.waitForFunction(()=>Array.from(document.querySelectorAll('[role=checkbox]')).some(e=>e.getAttribute('aria-checked')==='true'));
 assert.equal(completeWrites.length,1);assert.equal(xp,30);assert.equal(coins,8);
 await page.reload();await t(title).waitFor();assert.equal(await page.getByRole('checkbox',{name:new RegExp(title)}).isChecked(),true);
 await b('Plan or rest').tap();await b('Review a previous day').tap();await panel.getByText(/Already brought forward on/).waitFor();
 assert.equal(await b('Bring forward: '+title).count(),0);assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
 console.log('Carry forward '+w+'px: explicit review/cancel, exact retry or stale refusal, one successor, actual Agenda completion, preserved prior history and reload PASS');
 }finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
