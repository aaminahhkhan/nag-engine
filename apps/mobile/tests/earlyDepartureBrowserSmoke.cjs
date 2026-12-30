const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-early-departure-shots';
fs.mkdirSync(out,{recursive:true});
const today='2026-12-23',A='00000000-0000-4000-8000-000000000071',B='00000000-0000-4000-8000-000000000072',key=id=>'@lifequest/protected-time/v1/'+id;
const baseRows=[{id:'uni',kind:'class',title:'University',day:today,time:'09:00',minutes:480,days:[3,5]},{id:'tuition',kind:'work',title:'Tuition',day:today,time:'17:30',minutes:60,days:[3,5]},{id:'lunch-a',kind:'meal',title:'Lunch',day:today,time:'13:00',minutes:30,reminderEnabled:true}];
const user={id:A,aud:'authenticated',role:'authenticated',email:'time-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
const fixture={access_token:'offline-test-only',refresh_token:'fixture-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const [w,h] of [[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':'Asia/Karachi'});
  const page=await ctx.newPage(),errors=[],writes=[];
  try{
   page.on('pageerror',e=>errors.push(e.message));
   await page.clock.install({time:new Date(today+'T16:00:00+05:00')});
   await page.addInitScript(({fixture,otherKey,today,ownKey,baseRows})=>{
    if(localStorage.getItem('protected-fixture'))return;
    localStorage.setItem('protected-fixture','yes');localStorage.setItem(ownKey,JSON.stringify({version:1,entries:baseRows}));localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(fixture));
    localStorage.setItem(otherKey,JSON.stringify({version:1,entries:[{id:'other-private',kind:'class',title:'Other account private',day:today,time:'16:00',minutes:120}]}));
   },{fixture,otherKey:key(B),today,ownKey:key(A),baseRows});
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user;
    if(u.pathname.endsWith('/rest/v1/profiles'))data={display_name:'Nora',gender:'unset',timezone:'Asia/Karachi',onboarded_at:today+'T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:20,coins:5,trust:20,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.endsWith('/rest/v1/tasks'))data=[{id:'fictional-task',title:'Review lecture',kind:'one_off',effort:2,important:false,schedule_time:null,duration_min:15}];
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+today)data=[{id:'fictional-occurrence',task_id:'fictional-task',occurrence_date:today,status:'pending',xp_awarded:0,coins_awarded:0,scheduled_at:null}];
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')?.startsWith('gt.'))data=[{id:'tomorrow-occurrence',task_id:'tomorrow-task',occurrence_date:'2026-12-24',status:'pending',xp_awarded:0,coins_awarded:0,scheduled_at:null}];
    if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('id')?.includes('tomorrow-task'))data.push({id:'tomorrow-task',title:'Prepare tomorrow’s lesson',kind:'one_off',effort:2,important:false,schedule_time:null,duration_min:25});
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),req=route.request().postDataJSON();data={};
     if(action==='log_owned_event')data={client_event_id:req.p_client_event_id,logged:true};
     if(/complete_occurrence|create_task|create_reviewed_task|create_chat_task_batch|move_task|move_reviewed_one_off_task|x_rewards_action/.test(action))writes.push(action);
    }
    return route.fulfill({status:200,headers,json:data});
   });
   const btn=name=>page.getByRole('button',{name,exact:true});
   const field=name=>page.getByRole('textbox',{name,exact:true});
   const read=async()=>JSON.parse(await page.evaluate(k=>localStorage.getItem(k),key(A))).entries;
   const send=async text=>{await field('Message X').fill(text);await btn('Send message').tap();};
   const panel=page.getByTestId('early-departure-review');
   const leaving=async()=>{await send('I am leaving uni right now');await page.getByRole('heading',{name:'Leaving check-in',exact:true}).waitFor();await panel.waitFor();};
   const choose=async()=>{await panel.getByRole('button',{name:/^Review early finish: University/}).tap();await panel.getByRole('heading',{name:'Review early finish',exact:true}).waitFor();};
   const estimates=async()=>{await field('Travel minutes').fill('10');await field('Rest minutes').fill('10');await field('Free minutes after rest').fill('90');await btn('See what fits').tap();};
   await page.goto(site+'#/chat');await field('Message X').waitFor();
   await send('I might leave uni early today');await page.getByText('Nothing moves for a maybe.',{exact:false}).waitFor();assert.equal(await panel.count(),0);assert.deepEqual(await read(),baseRows);await btn('Keep my plan').tap();
   await send('I might leave tuition early today');await btn('Leaving now').tap();await page.getByRole('heading',{name:'Leaving check-in',exact:true}).waitFor();assert.equal(await panel.count(),0,'Confirming tentative departure retains the reported place');assert.deepEqual(await read(),baseRows);await btn('Cancel check-in').tap();
   await send('I just left tuition. 15 minutes to get home, 5 minutes rest and 60 minutes free after rest');await page.getByRole('heading',{name:'Leaving check-in',exact:true}).waitFor();assert.equal(await panel.count(),0);assert.equal(await field('Travel minutes').inputValue(),'15');assert.equal(await field('Rest minutes').inputValue(),'5');assert.equal(await field('Free minutes after rest').inputValue(),'60');assert.deepEqual(await read(),baseRows);await btn('Cancel check-in').tap();
   await leaving();assert.equal(await panel.getByRole('button',{name:/^Review early finish:/}).count(),1);assert.equal(await panel.getByText('Other account private',{exact:true}).count(),0);
   // Long chat / native keyboard obstruction has an explicit same-check-in jump.
   const feed=page.getByTestId('chat-conversation-feed'),checkin=page.getByTestId('chat-check-in-anchor'),jump=btn('Go to check-in review');
   await field('Message X').focus();await feed.evaluate(node=>node.scrollTop=0);await jump.tap();
   const head=page.getByRole('heading',{name:'Leaving check-in',exact:true});
   await page.waitForFunction(()=>{const f=document.querySelector('[data-testid="chat-conversation-feed"]'),a=document.querySelector('[data-testid="chat-check-in-anchor"]');if(!f||!a)return false;const r=f.getBoundingClientRect(),b=a.getBoundingClientRect();return b.top>=r.top-10&&b.top<r.bottom-44&&document.activeElement?.getAttribute('aria-label')!=='Message X';});
   const box=await head.boundingBox();assert(box&&box.height>0&&await checkin.count()===1);assert.deepEqual(await read(),baseRows);await page.screenshot({path:out+'/check-in-jump-'+w+'.png'});
   await choose();await panel.getByText(/Future days keep their usual times/).waitFor();assert.deepEqual(await read(),baseRows);await btn('Keep original time').tap();assert.deepEqual(await read(),baseRows);
   if(w===320){await estimates();await page.getByText(/University.*conflicts with that plan/).waitFor();assert.deepEqual(await read(),baseRows);await leaving();}
   await choose();await page.screenshot({path:out+'/departure-review-'+w+'.png'});
   let before=baseRows;
   if(w===390){
     before=baseRows.map(r=>r.id==='uni'?{...r,minutes:510}:r);await page.evaluate(({key,rows})=>localStorage.setItem(key,JSON.stringify({version:1,entries:rows})),{key:key(A),rows:before});await btn('Confirm early finish').tap();await panel.getByText(/I couldn’t verify that exact finish time/).waitFor();assert.deepEqual(await read(),before);await page.reload();await field('Message X').waitFor();await leaving();await choose();
   }
   await btn('Confirm early finish').tap();await page.getByText(/Saved your early finish for “University” for this date only/).waitFor();
   const current=await read(),record=current[0].earlyEnds?.[0];assert.equal(current.length,before.length);assert.deepEqual({...current[0],earlyEnds:undefined},{...before[0],earlyEnds:undefined});assert.deepEqual(current.slice(1),before.slice(1));assert.equal(current[0].earlyEnds.length,1);assert.equal(record.date,today);assert.equal(record.clock,'09:00');assert.equal(record.plannedMinutes,before[0].minutes);assert.equal(record.kind,'class');assert.equal(record.zone,'Asia/Karachi');assert.ok(record.elapsedMs>=7*3600000&&record.elapsedMs<7*3600000+180000,'record actual leaving time within short check-in');assert.equal(await panel.count(),0);
   await estimates();await page.getByText(/After rest,.*Review lecture.*fits/).waitFor();assert.deepEqual(await read(),current);assert.deepEqual(writes,[]);
   await page.reload();await field('Message X').waitFor();await btn('Agenda').tap();await page.getByRole('tab',{name:'Timeline',exact:true}).tap();await page.getByText(/Protected · Class \/ university · ended early \(this date only\)/).waitFor();await page.getByRole('button',{name:'Open University · Protected · Class / university',exact:true}).waitFor();
   await page.screenshot({path:out+'/departure-timeline-'+w+'.png'});assert.deepEqual(await read(),current);
   {await page.getByRole('button',{name:/Open University · Protected · Class \/ university · ended early/}).tap();await page.getByTestId('protected-time-editor').waitFor();await btn('Cancel').tap();await btn('Review restore for '+today).tap();await page.getByText(/This could overlap later plans/).waitFor();await page.screenshot({path:out+'/departure-restore-'+w+'.png'});await btn('Keep early finish').tap();assert.deepEqual(await read(),current);await btn('Review restore for '+today).tap();await btn('Restore original finish').tap();await page.getByText('Original finish restored for '+today+'. No tasks or reminders were moved.',{exact:true}).waitFor();assert.deepEqual(await read(),before);}
   // Now the actual Tuition occurrence is active. It is the only candidate
   // for the named report, and still needs an independent confirmation.
   await page.clock.setFixedTime(new Date(today+'T18:00:00+05:00'));
   await page.goto(site+'#/chat');await field('Message X').waitFor();
   await send('I just left tuition. 10 minutes to get home, 15 minutes rest and 25 minutes free after rest');await panel.waitFor();
   assert.equal(await panel.getByRole('button',{name:/^Review early finish:/}).count(),1);
   await panel.getByRole('button',{name:/^Review early finish: Tuition/}).tap();await panel.getByRole('heading',{name:'Review early finish',exact:true}).waitFor();assert.deepEqual(await read(),before);
   await btn('Keep original time').tap();assert.deepEqual(await read(),before);
   await page.screenshot({path:out+'/tuition-prefill-'+w+'.png'});
   await panel.getByRole('button',{name:/^Review early finish: Tuition/}).tap();await btn('Confirm early finish').tap();await page.getByText(/Saved your early finish for “Tuition” for this date only/).waitFor();
   const tuitionSaved=await read(),tuitionProof=tuitionSaved[1].earlyEnds?.[0];
   assert.deepEqual(tuitionSaved[0],before[0]);assert.deepEqual(tuitionSaved[2],before[2]);assert.deepEqual({...tuitionSaved[1],earlyEnds:undefined},{...before[1],earlyEnds:undefined});assert.equal(tuitionSaved[1].earlyEnds.length,1);
   assert.equal(tuitionProof.date,today);assert.equal(tuitionProof.kind,'work');assert.equal(tuitionProof.clock,'17:30');assert.equal(tuitionProof.plannedMinutes,60);assert.equal(tuitionProof.zone,'Asia/Karachi');assert.equal(tuitionProof.elapsedMs,30*60000);
   await btn('Cancel check-in').tap();assert.deepEqual(await read(),tuitionSaved);
   await page.reload();await field('Message X').waitFor();assert.deepEqual(await read(),tuitionSaved);
   assert.equal(JSON.parse(await page.evaluate(k=>localStorage.getItem(k),key(B))).entries[0].title,'Other account private');assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);console.log(w+'px leaving early: tentative/cancel, exact one-date save, stale guard, actual free-time suggestion, future recurrence, reload, exact restore review/cancel/save, isolated tuition finish PASS');
  }catch(e){console.error('Observed page errors',errors);await page.screenshot({path:out+'/departure-failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
