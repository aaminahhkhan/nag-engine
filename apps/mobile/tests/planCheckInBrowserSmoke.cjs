const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-plan-checkin-shots';
const baseline=process.env.LQ_PLAN_BASELINE==='1';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000911',other='00000000-0000-4000-8000-000000000912',task='00000000-0000-4000-8000-000000000913',occ='00000000-0000-4000-8000-000000000914',day='2026-12-25',zone='Asia/Karachi';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'plan-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'};
const session={access_token:'plan-qa-only',refresh_token:'plan-qa-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const at_ms=Date.parse(day+'T16:00:00+05:00'),target={kind:'plan',clock:'16:00',at_ms};
const rule='C5_plan_checkin',key='plan-checkin/'+day;
async function until(f,label){for(let i=0;i<150;i++){if(f())return;await new Promise(r=>setTimeout(r,50))}throw Error(label)}
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h,mode]of[[320,700,"foreign"],[390,844,"rest"],[430,900,"quiet"],...(!baseline?[[390,844,"reviewed"],[390,844,"chosen"],[390,844,"evening"],[390,844,"active"],[390,844,"changed"]]:[])]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'});
  const page=await ctx.newPage(),events=[],claims=[],shown=[],writes=[],errors=[];
  let snapshots=0,wrong=mode==="foreign",claimReserved=false,hideEvents=false,releaseSnapshot;
  const profile={user_id:owner,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:2,nags_enabled:true,quiet_hours_start:mode==="quiet"?'15:45:00':null,quiet_hours_end:mode==="quiet"?'16:15:00':null,morning_review_time:mode==="chosen"?"08:00:00":null,evening_review_time:mode==='evening'?'16:30:00':null};
  const protectedRows=mode==="rest"?[{id:'plan-rest',kind:'rest',title:'Rest',day,time:'15:50',minutes:25}]:[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.clock.install({time:new Date(day+'T15:55:00+05:00')});
   await page.addInitScript(({session,owner,protectedRows,mode,day})=>{
    localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session));
    if(protectedRows.length&&!localStorage.getItem('@lifequest/protected-time/v1/'+owner))localStorage.setItem('@lifequest/protected-time/v1/'+owner,JSON.stringify({version:1,entries:protectedRows}));
    if(mode==="reviewed")localStorage.setItem('@lifequest/day-reviews/v1/'+owner,JSON.stringify([{day,stage:"morning",energy:"low",note:"Private local note",focusTitle:null,counts:{done:0,pending:1,skipped:0,studyDoneMinutes:0,studyPendingMinutes:0},updatedAt:day+"T05:00:00Z"}]));
   },{session,owner,protectedRows,mode,day});
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(method==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user;
    if(u.pathname.endsWith('/rest/v1/profiles'))data=profile;
    if(u.pathname.endsWith('/rest/v1/user_state'))data={user_id:owner,level:3,xp_total:135,coins:22,trust:30,streak_current:3,streak_best:3,shutdowns_today:0};
    if(u.pathname.endsWith('/rest/v1/day_closures'))data=Array.from({length:7},(_,i)=>({date:new Date(Date.parse(day+'T00:00:00Z')-(i+1)*86400000).toISOString().slice(0,10)}));
    if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine'&&mode!=='rest')data=[{id:task,user_id:owner,title:'Prepare notes',kind:'one_off',effort:2,important:false,schedule_time:null,duration_min:mode==='active'?60:25}];
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+day&&mode!=='rest')data=[{id:occ,task_id:task,user_id:owner,occurrence_date:day,status:'pending',xp_awarded:0,coins_awarded:0,planned_clock:mode==='active'?'15:30':null,scheduled_at:mode==='active'?day+'T10:30:00Z':null}];
    if(u.pathname.endsWith('/rest/v1/events'))data=hideEvents?[]:[...events,...(mode==='changed'?[{id:'00000000-0000-4000-8000-000000000915',client_event_id:'00000000-0000-4000-8000-000000000915',user_id:owner,type:'task_created',occurred_at:day+'T10:30:00Z',received_at:day+'T10:30:00Z',payload:{}}]:[])].reverse();
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
     if(action==='rhythm_checkin_snapshot'){
      snapshots++;assert.deepEqual(args,{expected_owner:owner,expected_zone:zone,expected_today:day});
      if(mode==="foreign"&&snapshots===1)await new Promise(resolve=>{releaseSnapshot=resolve;});
      data={owner_id:wrong?other:owner,profile_day:day,profile_timezone:zone,target:null,plan_target:target};
     }else if(action==='claim_passive_nag'){
      const r=args.p_request;assert.deepEqual(Object.keys(r).sort(),['owner_id','claim_id','day','zone','rule_id','reminder_key','target'].sort());
      assert.equal(r.owner_id,owner);assert.equal(r.day,day);assert.equal(r.zone,zone);assert.equal(r.rule_id,rule);assert.equal(r.reminder_key,key);assert.deepEqual(r.target,target);
      claims.push(r);data={...r,outcome:claimReserved?'already_claimed':'claimed'};claimReserved=true;
     }else if(action==='log_owned_event'){
      data={client_event_id:args.p_client_event_id,logged:true};
      const e={id:args.p_client_event_id,client_event_id:args.p_client_event_id,user_id:owner,type:args.p_type,screen:args.p_screen,occurred_at:args.p_occurred_at,received_at:args.p_occurred_at,payload:args.p_payload};
      events.push(e);if(e.type==='nag_shown'&&e.payload.rule_id===rule)shown.push(e);
     }else if(/complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|close_day|create_task|carry_forward|apply_owned/.test(action))writes.push(action);
    }else if(method==='PATCH')writes.push(u.pathname);
    return route.fulfill({status:200,headers,json:data});
   });
   const caption=page.getByText('A little planning nudge',{exact:true}),dismiss=page.getByRole('button',{name:'Dismiss X messages',exact:true});
   await page.goto(site);await page.getByText('Nora',{exact:true}).waitFor();await page.getByTestId('home-x-companion').waitFor();
   if(!baseline&&mode!=='chosen')await until(()=>snapshots>0,'snapshot not read');
   if(!baseline&&mode==="foreign"){
    // An optional delayed planning read must never hold actual Agenda task UI.
    await page.getByText('Prepare notes',{exact:true}).waitFor({timeout:4000});
    assert.equal(typeof releaseSnapshot,'function');releaseSnapshot();
   }
   await page.clock.fastForward(6*60000);await page.waitForTimeout(200);assert.equal(shown.length,0);
   assert.equal(claims.length,0,'foreign aggregate, active rest, quiet hours or baseline suppress');
   await page.screenshot({path:out+'/without-plan-'+w+'-'+mode+'.png'});
   if(baseline){assert.equal(snapshots,0);continue;}
   if(['reviewed','chosen','evening','active','changed'].includes(mode)){
    await page.clock.fastForward(15*60000);await page.waitForTimeout(400);
    assert.equal(claims.length,0);assert.equal(shown.length,0);assert.equal(await caption.count(),0);
    if(mode==="chosen")assert.equal(snapshots,0,'chosen check-in should not start care read');
    assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
    console.log('Plan '+mode+' PASS: protected review, changed plan or underway task suppresses extra cue.');continue;
   }
   if(mode==='foreign'){
     wrong=false;await page.reload();await page.getByText('Nora',{exact:true}).waitFor();await until(()=>snapshots>1,'fresh exact read missing');
   }else await page.clock.fastForward(15*60000);
   await until(()=>shown.length===1,'exact C5 shown receipt missing');
   await caption.waitFor();assert.equal(claims.length,1);assert.equal(shown[0].payload.reminder_key,key);assert.equal(shown[0].payload.beat_index,0);
   assert.equal(shown[0].payload.passive_claim_id,claims[0].claim_id);
   const appearance=await caption.evaluate(e=>({fg:getComputedStyle(e).color,bg:getComputedStyle(e.parentElement).backgroundColor}));
   assert.equal(appearance.bg,'rgb(248, 231, 193)');assert.equal(appearance.fg,'rgb(109, 78, 34)');
   const lum=s=>{const [r,g,b]=s.match(/\d+/g).slice(0,3).map(v=>{const x=Number(v)/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4});return .2126*r+.7152*g+.0722*b};
   assert.ok((lum(appearance.bg)+.05)/(lum(appearance.fg)+.05)>=4.5);
   const rect=await dismiss.boundingBox();assert(rect&&rect.width>=44&&rect.height>=44);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await page.screenshot({path:out+'/planning-nudge-'+w+'.png'});
   await dismiss.tap();await caption.waitFor({state:'hidden'});
   if(w===320)hideEvents=true; // exact server claim protects a new installation with no local delivery history
   await page.reload();await page.getByText('Nora',{exact:true}).waitFor();await page.clock.fastForward(60_000);await page.waitForTimeout(300);
   if(w===320)await until(()=>claims.length>=2,'cross-device reservation refusal not exercised');
   assert.equal(shown.length,1);assert.equal(await caption.count(),0);
   assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
   console.log('Plan '+w+'px PASS: exact owner/calendar; '+(w===320?'foreign result and lost-history duplicate refused':w===390?'protected rest respected':'quiet hours/profile zone respected')+', single gold planning bubble, dismissal and reload, no writes.');
  }catch(e){await page.screenshot({path:out+'/plan-failure-'+w+'.png'}).catch(()=>{});console.log('pageerrors',errors,'snapshots',snapshots,'claims',claims.length,'shown',shown.length);throw e;}finally{if(releaseSnapshot)releaseSnapshot();await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
