const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-timed-completion-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000981',other='00000000-0000-4000-8000-000000000982',task='00000000-0000-4000-8000-000000000983',occ='00000000-0000-4000-8000-000000000984',second='00000000-0000-4000-8000-000000000985',secondOcc='00000000-0000-4000-8000-000000000986',day='2026-12-25',zone='Asia/Karachi';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'late-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'};
const session={access_token:'late-qa-only',refresh_token:'late-qa-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const at_ms=Date.parse(day+'T10:05:00+05:00'),key='timed-completion/'+day;
async function until(f,label){for(let i=0;i<180;i++){if(await f())return;await new Promise(r=>setTimeout(r,50))}throw Error(label)}
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h,mode]of[[320,780,'early'],[390,844,'on_time'],[430,900,'early'],[430,900,'quiet'],[390,844,'rest'],[390,844,'foreign'],[390,844,'undo'],[390,844,'ordinary'],[390,844,'low_trust'],[390,844,'skew']]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'});
  const page=await ctx.newPage(),events=[],claims=[],shown=[],business=[],errors=[];
  let snapshots=0,markEvent=null,completed=false,hideEvents=false,reserved=false,release,firstSavedReadAt=null,markedAt=at_ms;
  const onTime=['on_time','ordinary','low_trust'].includes(mode),rule=onTime?'B6_task_marked_on_time':'B4_task_marked_early',start=onTime?'10:00':'11:00',start_ms=Date.parse(day+'T'+start+':00+05:00'),occurrence=mode==='ordinary'?'f'+occ.slice(1):occ;
  const target=()=>({kind:'timed_completion',task_id:task,occurrence_id:occurrence,event_id:markEvent,at_ms:markedAt,start_ms,duration:25,mode:onTime?'on_time':'early'});
  const profile={user_id:owner,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:2,nags_enabled:true,quiet_hours_start:mode==='quiet'?'09:00:00':null,quiet_hours_end:mode==='quiet'?'12:00:00':null,morning_review_time:null,evening_review_time:null};
  const protectedRows=mode==='rest'?[{id:'late-rest',kind:'sleep',title:'Rest',day,time:'10:00',minutes:60}]:[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.clock.install({time:new Date(at_ms+1000)});
   await page.addInitScript(({session,owner,protectedRows})=>{
    localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session));
    if(protectedRows.length&&!localStorage.getItem('@lifequest/protected-time/v1/'+owner))localStorage.setItem('@lifequest/protected-time/v1/'+owner,JSON.stringify({version:1,entries:protectedRows}));
   },{session,owner,protectedRows});
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(method==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user;
    if(u.pathname.endsWith('/rest/v1/profiles'))data=profile;
    if(u.pathname.endsWith('/rest/v1/user_state'))data={user_id:owner,level:3,xp_total:135,coins:22,trust:mode==='on_time'||mode==='ordinary'?75:30,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.endsWith('/rest/v1/day_closures'))data=Array.from({length:7},(_,i)=>({date:new Date(Date.parse(day+'T00:00:00Z')-(i+1)*86400000).toISOString().slice(0,10)}));
    if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine')data=[[task,'Prepare notes'],[second,'Review later']].map(([id,title])=>({id,user_id:owner,title,kind:'one_off',effort:2,important:false,schedule_time:id===task?start+':00':null,duration_min:25}));
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+day){
      if(mode==='skew'&&completed&&firstSavedReadAt===null)firstSavedReadAt=await page.evaluate(()=>Date.now());
      data=[{id:occurrence,task_id:task,user_id:owner,occurrence_date:day,status:completed?'done':'pending',completed_at:completed?new Date(markedAt).toISOString():null,xp_awarded:0,coins_awarded:0,planned_clock:start+':00',scheduled_at:new Date(start_ms).toISOString()},{id:secondOcc,task_id:second,user_id:owner,occurrence_date:day,status:'pending',xp_awarded:0,coins_awarded:0,planned_clock:null,scheduled_at:null}];
    }
    if(u.pathname.endsWith('/rest/v1/events'))data=hideEvents?[]:[...events].reverse();
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
     if(action==='complete_occurrence'||action==='uncomplete_occurrence'){
      assert.equal(args.p_occurrence_id,occurrence);business.push(action);completed=action==='complete_occurrence';
      if(completed){markEvent=args.p_client_event_id;if(mode==='skew')markedAt=await page.evaluate(()=>Date.now())+4500;}
      const e={id:args.p_client_event_id,client_event_id:args.p_client_event_id,user_id:owner,type:completed?'task_completed':'task_uncompleted',occurred_at:new Date(markedAt).toISOString(),received_at:new Date(markedAt).toISOString(),payload:{occurrence_id:occurrence}};
      events.push(e);
     }else if(action==='timed_completion_snapshot'){
      if(mode==='skew')assert(await page.evaluate(()=>Date.now())>=markedAt,'No snapshot before device reaches saved server mark');
      snapshots++;assert.deepEqual(args,{expected_owner:owner,expected_zone:zone,expected_today:day});
      data={owner_id:mode==='foreign'?other:owner,profile_day:day,profile_timezone:zone,target:completed?target():null};
     }else if(action==='claim_timed_completion_nag'){
      const r=args.p_request;assert.deepEqual(Object.keys(r).sort(),['owner_id','claim_id','day','zone','rule_id','reminder_key','target'].sort());
      assert.equal(r.owner_id,owner);assert.equal(r.day,day);assert.equal(r.zone,zone);assert.equal(r.rule_id,rule);assert.equal(r.reminder_key,key);assert.deepEqual(r.target,target());
      claims.push(r);
      const already=reserved;reserved=true;
      if(mode==='undo')await new Promise(resolve=>{release=resolve;});
      data={...r,outcome:already?'already_claimed':'claimed'};
     }else if(action==='log_owned_event'){
      data={client_event_id:args.p_client_event_id,logged:true};
      const e={id:args.p_client_event_id,client_event_id:args.p_client_event_id,user_id:owner,type:args.p_type,screen:args.p_screen,occurred_at:args.p_occurred_at,received_at:args.p_occurred_at,payload:args.p_payload};
      events.push(e);if(e.type==='nag_shown'&&['B4_task_marked_early','B6_task_marked_on_time'].includes(e.payload.rule_id))shown.push(e);
     }else if(action==='claim_passive_nag') data={...args.p_request,outcome:'ineligible'};
     else if(/adjust_trust|award|purchase|create_task|carry_forward|apply_owned/.test(action))business.push(action);
    }else if(method==='PATCH')business.push(u.pathname);
    return route.fulfill({status:200,headers,json:data});
   });
   const caption=page.getByText('A little acknowledgment',{exact:true}),dismiss=page.getByRole('button',{name:'Dismiss X messages',exact:true});
   await page.goto(site);await page.getByText('Nora',{exact:true}).waitFor();await page.getByTestId('home-x-companion').waitFor();
   assert.equal(snapshots,0,'No timed read before an actual mark');
   // Use the real Agenda task control, not a direct fixture-only mutation.
   await page.getByRole('button',{name:'Agenda',exact:true}).tap();
   const checkbox=page.getByRole('checkbox',{name:/Prepare notes/});await checkbox.waitFor();await checkbox.tap();
   await until(()=>completed&&snapshots>0,'no exact snapshot after task mark');
   if(mode==='skew')assert(firstSavedReadAt!==null&&firstSavedReadAt<markedAt,'Regression must exercise a genuinely ahead server receipt');
   if(['quiet','rest','foreign','ordinary','low_trust'].includes(mode)){
    await page.clock.fastForward(10_000);await page.waitForTimeout(200);
    assert.equal(claims.length,0);assert.equal(shown.length,0);assert.equal(await caption.count(),0);
    assert.deepEqual(business,['complete_occurrence']);assert.deepEqual(errors,[]);
    console.log('Timed '+mode+' PASS: no claim/display while protected or snapshot unverified.');continue;
   }
   if(mode==='undo'){
    await until(()=>!!release,'pending exact claim missing');await checkbox.tap();await until(()=>!completed,'undo missing');release();
    await page.clock.fastForward(10_000);await page.waitForTimeout(250);
    assert.equal(shown.length,0);assert.equal(await caption.count(),0);assert.deepEqual(business,['complete_occurrence','uncomplete_occurrence']);assert.deepEqual(errors,[]);
    console.log('Timed undo PASS: pending old claim withheld after actual undo.');continue;
   }
   await until(()=>shown.length===1,'exact timed shown receipt missing');await caption.waitFor();
   assert.equal(claims.length,1);assert.equal(shown[0].payload.reminder_key,key);assert.equal(shown[0].payload.passive_claim_id,claims[0].claim_id);
   assert.match(shown[0].payload.line_text,onTime?/time|schedule/i:/early|ahead/i);
   const appearance=await caption.evaluate(e=>({fg:getComputedStyle(e).color,bg:getComputedStyle(e.parentElement).backgroundColor}));
   assert.equal(appearance.bg,'rgb(220, 238, 230)');assert.equal(appearance.fg,'rgb(36, 87, 71)');
   const rect=await dismiss.boundingBox();assert(rect&&rect.width>=44&&rect.height>=44);
   await page.screenshot({path:out+'/timed-'+w+'-'+mode+'.png'});
   await dismiss.tap();await caption.waitFor({state:'hidden'});
   hideEvents=true;await page.reload();await page.getByRole('heading',{name:'Agenda',exact:true}).waitFor();
   await until(()=>claims.length>=2,'cross-device reservation refusal not exercised');
   assert.equal(shown.length,1);assert.equal(await caption.count(),0);assert.deepEqual(business,['complete_occurrence']);assert.deepEqual(errors,[]);
   console.log('Timed '+mode+' '+w+'px PASS: actual mark, exact timing mode, one sage bubble, lost-history duplicate refusal, no added rewards.');
  }catch(e){await page.screenshot({path:out+'/timed-failure-'+w+'-'+mode+'.png'}).catch(()=>{});console.log({errors,snapshots,claims:claims.length,shown:shown.length,business});throw e;}finally{if(release)release();await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
