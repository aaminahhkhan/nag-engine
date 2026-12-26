const {openSettingsSection}=require('./settingsNavigation.cjs');
const {passiveClaimFixture}=require('./passiveClaimFixture.cjs');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/';
const day='2026-12-23',zone='Asia/Karachi',owner='00000000-0000-4000-8000-000000000151';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'deferred@example.invalid',app_metadata:{},user_metadata:{},created_at:day+'T00:00:00Z'};
const session={access_token:'deferred-offline-test',refresh_token:'fixture-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const task=(id,title,time,duration)=>({id,title,time,duration,status:'pending'});
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),tid=id=>uuid(1000+id.charCodeAt(0)),oid=id=>uuid(2000+id.charCodeAt(0));
const wait=async predicate=>{for(let i=0;i<200;i++){if(predicate())return;await new Promise(resolve=>setTimeout(resolve,50));}throw Error('Expected real fixture request did not arrive');};
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.LIFEQUEST_QA_CHROMIUM?{executablePath:process.env.LIFEQUEST_QA_CHROMIUM}:{})});
 try{for(const [w,h] of [[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,locale:'en-GB'});
  try{
   const page=await ctx.newPage(),errors=[],external=[],shown=[],events=[],claimService=passiveClaimFixture(owner);
   let reads=0,historyReads=0,profile={display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:day+'T00:00:00Z',prayer_location:{enabled:false},nags_enabled:true,intensity:2,quiet_hours_start:null,quiet_hours_end:null};
   const tasks=[task('a','Chapter Alpha','07:00',20),task('b','Short worksheet','07:10',2),task('c','Moved lecture','07:25',10),task('d','Off reminder','07:35',null),task('e','Quiet study','07:45',null),task('f','Background reminder','08:05',null)];
   page.on('pageerror',e=>errors.push(e.message));
   await page.clock.install({time:new Date(day+'T11:59:00+05:00')});
   await page.addInitScript(s=>{if(location.hostname==='127.0.0.1')localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s));},session);
   await ctx.route('**/*',async route=>{
    const u=new URL(route.request().url());if(u.origin===new URL(site).origin)return route.continue();
    if(u.host!=='lifequest-demo.invalid'){external.push(u.host);return route.abort();}
    const method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    const reply=(json,status=200)=>route.fulfill({status,headers,json});
    if(method==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user;
    if(u.pathname.endsWith('/rest/v1/profiles')){
      if(method==='PATCH'){profile={...profile,...route.request().postDataJSON()};return reply({user_id:user.id});}
      data=profile;
    }
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:4,xp_total:0,coins:0,trust:20,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine')
      data=tasks.map(t=>({id:tid(t.id),title:t.title,kind:'one_off',effort:2,important:false,schedule_time:t.time,duration_min:t.duration}));
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+day){reads++;data=tasks.map(t=>({id:oid(t.id),task_id:tid(t.id),occurrence_date:day,status:t.status,xp_awarded:0,coins_awarded:0,scheduled_at:day+'T'+t.time+':00Z'}));}
    if(u.pathname.endsWith('/rest/v1/events')){
      historyReads++;data=events.slice().sort((a,b)=>b.received_at.localeCompare(a.received_at)||b.id.localeCompare(a.id));
    }
    if(u.pathname.includes('/rpc/')){
      const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON()??{};data={};
      if(action==='claim_passive_nag')data=claimService.claim(args);
      if(action==='log_owned_event'){
        if(!events.some(e=>e.client_event_id===args.p_client_event_id)){
          const event={id:args.p_client_event_id,client_event_id:args.p_client_event_id,type:args.p_type,screen:args.p_screen,payload:args.p_payload,occurred_at:args.p_occurred_at,received_at:args.p_occurred_at};
          events.push(event);if(event.type==='nag_shown'&&event.payload?.rule_id?.startsWith('B1_task_due'))shown.push(event);
        }
        data={client_event_id:args.p_client_event_id,logged:true};
      }
    }
    return reply(data);
   });
   const btn=name=>page.getByRole('button',{name,exact:true});
   const field=name=>page.getByRole('textbox',{name,exact:true});
   const go=async route=>page.evaluate(hash=>location.hash='#/'+hash,route);
   const forward=minutes=>page.clock.fastForward(minutes*60000);
   const readSnapshot=()=>page.getByText('Nora',{exact:true}).waitFor();
   await page.goto(site);await readSnapshot();await wait(()=>historyReads>0&&reads>0);
   await go('help');await page.getByRole('heading',{name:'Help',exact:true}).waitFor();
   await forward(1.5); // 12:00:30, observed due phase while Help protects the user.
   await forward(7); // 12:07:30, ordinary 5-minute window expired.
   assert.equal(shown.length,0,'Protected Help must never show task nag');
   const readsBefore=reads;
   await go('chat');await page.getByTestId('x-global-nag').getByText(/Chapter Alpha/).waitFor();
   await wait(()=>shown.length===1);
   assert(reads>readsBefore,'Deferred delivery must refresh canonical tasks before showing');
   assert.equal(shown[0].payload.rule_id,'B1_task_due_at_time');
   assert.equal(shown[0].payload.deferred_from_protected_moment,true);
   assert.equal(shown[0].payload.phase_due_at,day+'T07:00:00.000Z');
   assert(shown[0].payload.line_id.startsWith('B1_deferred_start'));
   await forward(.5);assert.equal(shown.length,1);
   // Hold both start and then check-in for a short task. Return after check-in
   // window; only the newer meaningful phase can speak.
   await go('home');await btn('Settings').tap();await page.getByRole('heading',{name:'Profile & Settings',exact:true}).waitFor();
   tasks[0].status='done';await forward(2.5);await forward(7);await forward(6); // 12:23:30
   assert.equal(shown.length,1);
   await btn('Close settings').tap();
   await wait(()=>shown.some(e=>e.payload.task_id===tid('b')));
   const b=shown.filter(e=>e.payload.task_id===tid('b'));assert.equal(b.length,1);assert.equal(b[0].payload.rule_id,'B1_task_due_unmarked');
   assert(b[0].payload.line_id.startsWith('B1_deferred_checkin'));
   assert.equal(b[0].payload.phase_due_at,day+'T07:17:00.000Z');
   // A schedule changed on another client while Help was open: exact receipt
   // identity is compared after fresh Agenda read and old reminder is discarded.
   tasks[1].status='done';await go('help');await page.getByRole('heading',{name:'Help',exact:true}).waitFor();
   await forward(2);tasks[2].time='08:30';await forward(7);
   const beforeMoveRefresh=reads;await go('chat');await page.getByRole('textbox',{name:'Message X',exact:true}).waitFor();await wait(()=>reads>beforeMoveRefresh);
   await forward(.5);assert(!shown.some(e=>e.payload.task_id===tid('c')));
   // Off switch while a held phase exists, then later back on; no stale replay.
   await go('home');await btn('Settings').tap();await page.getByRole('heading',{name:'Profile & Settings',exact:true}).waitFor();
   await forward(2.5);await forward(7);
   await openSettingsSection(page,'reminders');await page.getByRole('switch',{name:'X reminders',exact:true}).tap();await btn('Save changes').tap();
   await page.getByRole('heading',{name:'Profile & Settings',exact:true}).waitFor({state:'hidden'});assert.equal(profile.nags_enabled,false);
   await btn('Settings').tap();await openSettingsSection(page,'reminders');await page.getByRole('switch',{name:'X reminders',exact:true}).tap();
   await field('Quiet hours start').fill('12:44');await field('Quiet hours end').fill('13:00');
   await btn('Save changes').tap();await page.getByRole('heading',{name:'Profile & Settings',exact:true}).waitFor({state:'hidden'});assert.equal(profile.nags_enabled,true);
   await go('help');await page.getByRole('heading',{name:'Help',exact:true}).waitFor();
   await forward(3);await forward(17); // during quiet time and after 13:00
   await go('chat');await page.getByRole('textbox',{name:'Message X',exact:true}).waitFor();await forward(.5);
   assert(!shown.some(e=>['c','d','e'].map(tid).includes(e.payload.task_id)),'Moved, disabled, and quiet phases never replay');
   // Simulate the browser visibility event delivered when a foreground
   // session goes to background; no held bubble is replayed on return.
   await go('help');await page.getByRole('heading',{name:'Help',exact:true}).waitFor();
   await page.clock.setSystemTime(new Date(day+'T13:03:00+05:00'));await forward(2.5);
   await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'hidden'});document.dispatchEvent(new Event('visibilitychange'));});
   await forward(7);
   await page.evaluate(()=>{delete document.visibilityState;document.dispatchEvent(new Event('visibilitychange'));});
   await go('chat');await page.getByRole('textbox',{name:'Message X',exact:true}).waitFor();await forward(.5);
   assert(!shown.some(e=>e.payload.task_id===tid('f')),'Backgrounding invalidates the held foreground phase');
   assert.equal(shown.filter(e=>e.payload.task_id===tid('a')).length,1);assert.equal(shown.filter(e=>e.payload.task_id===tid('b')).length,1);
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   console.log(w+'px foreground deferred reminders: Help, Settings, fresh canonical move/status, latest phase, off/quiet/background/dedup PASS');
  }finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
