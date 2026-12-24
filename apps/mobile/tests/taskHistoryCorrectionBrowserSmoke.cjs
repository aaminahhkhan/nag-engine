const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-correction-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000481',other='00000000-0000-4000-8000-000000000482',today='2026-12-23',yesterday='2026-12-22',zone='Asia/Karachi';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'correction-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'};
const session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'});
 try{
 const page=await ctx.newPage(),errors=[],writes=[],unexpected=[];
 let title='Finish old assignment',receipt=null,revision=0,reported=null,first=true,requests=new Map();
 page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(today+'T16:00:00+05:00')});
 await page.addInitScript(s=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s))},session);
 await ctx.route('https://lifequest-demo.invalid/**',async route=>{
 const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
 const reply=(data,status=200)=>route.fulfill({status,headers,json:data});
 if(method==='OPTIONS')return route.fulfill({status:200,headers});
 let data=[];
 if(u.pathname==='/auth/v1/user')data=user;
 if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
 if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
 if(u.pathname.includes('/rpc/')){
  const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
  if(action==='recovery_day_snapshot'){
   assert.equal(args.expected_owner,owner);assert.equal(args.expected_zone,zone);
   data={owner_id:owner,profile_day:today,profile_timezone:zone,day:args.requested_day,closed:true,rows:args.requested_day===yesterday?[{id:'old-occ',task_id:'old-task',status:'pending',title,kind:'one_off',unavailable:false,carried_on:null,effort:2,important:true,duration_min:25,can_correct:true,correction_revision:revision||null,corrected_status:reported,corrected_on:revision?today:null,can_carry:reported!=='done'&&reported!=='skipped'}]:[]};
  }else if(action==='correct_closed_task_history'){
   writes.push(args);
   assert.equal(args.expected_owner,owner);assert.equal(args.expected_today,today);assert.equal(args.expected_day,yesterday);
   assert.equal(args.expected_zone,zone);assert.equal(args.source_id,'old-occ');assert.equal(args.expected_original,'pending');
   if(requests.has(args.request_id)){assert.deepEqual(requests.get(args.request_id).args,args);return reply({outcome:'saved',receipt:requests.get(args.request_id).receipt});}
   if(w===390&&first){first=false;title='Finish revised assignment';return reply({outcome:'source_changed'});}
   assert.equal(args.expected_title,title);assert.equal(args.expected_revision,revision);
   revision++;reported=args.reported;
   receipt={id:args.request_id,user_id:owner,occurrence_id:'old-occ',review_zone:zone,review_day:today,source_day:yesterday,reviewed_title:title,original_status:'pending',reported_status:reported,revision};
   requests.set(args.request_id,{args,receipt});
   if(first){first=false;if(w===320)return reply({outcome:'unconfirmed'});if(w===430)return reply({outcome:'saved',receipt:{...receipt,user_id:other}});}
   data={outcome:'saved',receipt};
  }else if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
  else if(/(complete_occurrence|uncomplete_occurrence|carry_forward_one_off_task|create_task|move_reviewed|adjust_trust|award|purchase|delete_task)/.test(action))unexpected.push(action);
 }
 return reply(data);
 });
 const b=name=>page.getByRole('button',{name,exact:true});
 const open=async()=>{await page.goto(site+'#/chat');await page.getByRole('textbox',{name:'Message X'}).waitFor();await b('Quick actions').tap();await page.getByRole('tab',{name:'Today',exact:true}).tap();await b('Review yesterday').tap();};
 await open();
 const panel=page.getByTestId('previous-day-recovery');await panel.waitFor();
 const choose=async()=>{await b('Correct history: '+title).tap();await b('I finished this task').tap();};
 await choose();const review=page.getByTestId('history-correction-review');await review.waitFor();
 await review.getByText('This is your report, not verified evidence. It won’t change XP, Coins, Trust, streaks or the original day result.',{exact:true}).waitFor();
 await page.screenshot({path:out+'/review-'+w+'.png'});
 assert.equal(writes.length,0);await b('Cancel correction').tap();assert.equal(await review.count(),0);
 await choose();await b('Confirm history correction').tap();
 if(w===320||w===430){
  await review.getByText(/Couldn’t confirm the correction/).waitFor();assert.equal(revision,1);
  await b('Confirm history correction').tap();
 }else{
  await panel.getByText(/saved history changed/).waitFor();assert.equal(revision,0);
  await choose();await b('Confirm history correction').tap();
 }
 await panel.getByText('Your correction: Done',{exact:true}).waitFor();
 await panel.getByText('Your correction is saved separately. Original rewards and day results stayed the same.',{exact:true}).waitFor();
 assert.equal(await b('Bring forward: '+title).count(),0);assert.equal(revision,1);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.screenshot({path:out+'/saved-'+w+'.png'});
 if(w!==390)assert.deepEqual(writes[0],writes[1]);
 await page.goto(site+'#/agenda');await page.reload();
 await b('Plan or rest').waitFor();await b('Plan or rest').tap();await b('Review a previous day').tap();
 await panel.getByText('Your correction: Done',{exact:true}).waitFor();
 await b('Correct history: '+title).tap();await b('I left this task unfinished').tap();await b('Confirm history correction').tap();
 await panel.getByText('Your correction: Left open',{exact:true}).waitFor();await b('Bring forward: '+title).waitFor();
 assert.equal(revision,2);assert.equal(requests.size,2);
 assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
 console.log('History correction '+w+'px: reviewed actual UI, cancellation, retry/stale/wrong-owner handling, saved correction and revised report, no reward mutations PASS');
 }catch(e){console.error('Correction failure',w,await ctx.pages()[0]?.locator('body').innerText().catch(()=>''));throw e;}finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
