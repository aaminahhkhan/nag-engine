const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-private-reminder-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000541',other='00000000-0000-4000-8000-000000000542',today='2026-12-23',zone='Asia/Karachi';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'private-planning@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
const session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const key='@lifequest/medications/v1/'+owner,otherKey='@lifequest/medications/v1/'+other,cardKey='@lifequest/project-cards/v1/'+owner;
const cards=[{id:'exam',kind:'exam',title:'Sample exam',dueDate:'2027-01-22',nextStep:'',progress:[],studyPlan:{targetMinutes:25,sessions:[{id:'study',day:today,topic:'Arrays',minutes:25,complete:false,onAgenda:true}]}}];
const make=(id,time,more={})=>({id,name:'PRIVATE-NAME-'+id,dose:'PRIVATE-DOSE',unit:'PRIVATE-UNIT',instructions:'PRIVATE-INSTRUCTIONS',source:'PRIVATE-SOURCE',times:[time],
 startDate:today,endDate:null,createdAt:today+'T00:00Z',active:true,timeZone:'UTC',...more});
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'America/Los_Angeles':'UTC',reducedMotion:w===430?'reduce':'no-preference'});
  try{
   const page=await ctx.newPage(),errors=[],moves=[],unexpected=[],network=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.clock.install({time:new Date(today+'T16:00:00+05:00')});
   const otherStore=JSON.stringify({version:1,reminders:[make('OTHER-ACCOUNT','11:00')],records:[]});
   await page.addInitScript(({session,key,otherKey,otherStore,cardKey,cards})=>{
    if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session));
    if(!localStorage.getItem(cardKey))localStorage.setItem(cardKey,JSON.stringify(cards));
    if(!localStorage.getItem(otherKey))localStorage.setItem(otherKey,otherStore);
   },{session,key,otherKey,otherStore,cardKey,cards});
   let clock=null,at=null;
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(method==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    const body=route.request().postData();if(body)network.push(body);
    if(u.pathname==='/auth/v1/user')data=user;
    if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:today+'T00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:1,xp_total:0,coins:1,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine')data=[{id:'task',title:'Prepare lecture',kind:'one_off',effort:2,important:false,schedule_time:clock,duration_min:25}];
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+today)data=[{id:'occ',task_id:'task',occurrence_date:today,status:'pending',xp_awarded:0,coins_awarded:0,scheduled_at:at,planned_clock:clock}];
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
     if(action==='study_slot_snapshot')data={owner_id:owner,day:today,zone,at:today+'T11:00:00Z',tasks:at?[{id:'occ',day:today,clock,at,minutes:25}]:[]};
     else if(action==='move_reviewed_one_off_task'){
      moves.push(args);assert.deepEqual(args.p_study_blocks,[],'Private health times must stay local');
      clock=args.p_time;at=new Date(today+'T'+clock+':00+05:00').toISOString();data={outcome:'moved',scheduled_at:at,occurrence_date:today};
     }else if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
     else if(/complete_occurrence|create_task|reward|purchase|mark_|delete_task/.test(action)&&action!=='x_rewards_action')unexpected.push(action);
    }else if(u.pathname.includes('/rest/v1/')&&method!=='GET')unexpected.push(u.pathname);
    return route.fulfill({status:200,headers,json:data});
   });
   const btn=name=>page.getByRole('button',{name,exact:true}),field=name=>page.getByRole('textbox',{name,exact:true});
   const t=name=>page.getByText(name,{exact:true});
   const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
   const savedStudy=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k))[0].studyPlan.sessions[0],cardKey);
   await page.goto(site+'#/medications');await btn('Add reminder').waitFor();await btn('Add reminder').tap();
   await field('Medication name').fill('PRIVATE-NAME');
   await field('Dose as written').fill('PRIVATE-DOSE');await field('Dose unit').fill('PRIVATE-UNIT');
   await btn('Reminder timezone and optional notes').tap();
   await field('Saved instructions').fill('PRIVATE-INSTRUCTIONS');
   await field('Medication instruction source').fill('PRIVATE-SOURCE');
   await field('Medication reminder timezone').fill('UTC');
   await field('Medication reminder time').fill('11:10');
   await btn('Save reminder').tap();await page.getByText('Schedule timezone: UTC · 2026-12-23',{exact:true}).waitFor();
   const original=await read();assert.equal(original.reminders.length,1);assert.equal(original.reminders[0].timeZone,'UTC');
   assert.equal(original.records.length,0);
   await page.evaluate(()=>location.hash='#/agenda');
   await page.getByRole('checkbox',{name:/Prepare lecture/}).waitFor();
   await btn('Plan or rest').tap();await btn('Suggest work for 25 minutes').tap();
   await t('Time is set aside for Private reminder. Keep the gap free.').waitFor();
   await btn('Plan the rest of today').tap();const preview=page.getByTestId('agenda-day-preview');
   await preview.getByText(/16:10|4:10/).waitFor();await preview.getByText(/Fixed reminder \(not a duration\)/).waitFor();
   assert.equal(await preview.getByText(/PRIVATE-/).count(),0);
   await page.getByRole('tab',{name:'Timeline',exact:true}).tap();
   const entry=page.getByRole('button',{name:'Open Private reminder · Fixed reminder · schedule only',exact:true}).first();
   await entry.getByText('16:10',{exact:true}).waitFor();
   assert.equal(await page.getByRole('checkbox',{name:/Private reminder/}).count(),0);
   assert.equal(await page.getByText(/PRIVATE-/).count(),0);
   await entry.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/timeline-'+w+'.png'});
   await entry.tap();await page.getByText('Schedule timezone: UTC · 2026-12-23',{exact:true}).waitFor();
   await btn('Agenda').tap();await page.getByTestId('agenda-timeline').waitFor();

   await page.evaluate(()=>location.hash='#/chat');
   await btn('I have 25 minutes free').tap();await btn('Suggest a task').tap();
   await t('You’ve set aside time for “Private reminder”. Nothing else fits around it right now.').waitFor();
   const send=async value=>{await field('Message X').fill(value);await btn('Send message').tap();};
   await send("What do I have today?");
   const recap=page.getByTestId('dated-life-overview');await recap.getByText('16:10 · Private reminder',{exact:true}).waitFor();
   assert.equal(await recap.getByText(/PRIVATE-/).count(),0);
   await btn('Close day overview').tap();
   await page.evaluate(()=>location.hash='#/agenda');
   await page.getByRole('tab',{name:'Today',exact:true}).tap();
   // Existing move path must refuse overlap before any network request.
   await btn('Actions for Prepare lecture').tap();await btn('Move Prepare lecture').tap();
   const dialog=page.getByRole('dialog',{name:'Move task'});await dialog.waitFor();
   await dialog.getByRole('textbox',{name:'New task time'}).fill('16:05');
   await dialog.getByRole('button',{name:'Save new time',exact:true}).tap();
   await t('That time overlaps a private reminder. Pick another time.').waitFor();assert.equal(moves.length,0);
   await dialog.getByRole('textbox',{name:'New task time'}).fill('18:00');
   await dialog.getByRole('button',{name:'Save new time',exact:true}).tap();await dialog.waitFor({state:'hidden'});
   assert.equal(moves.length,1);

   await page.getByRole('tab',{name:'Study',exact:true}).tap();await btn('Plan quiet study time').tap();
   await field('Free window start').fill('16:05');await field('Free window end').fill('17:30');
   await btn('Review study times').tap();const review=page.getByTestId('study-slot-review');
   await review.getByRole('checkbox',{name:'Choose Arrays at 16:11',exact:true}).waitFor();
   assert.equal((await savedStudy()).plannedTime,undefined);
   await review.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/study-'+w+'.png'});
   // Another local window adds a conflicting reminder while a review is open.
   const peerUrl=site+'private-reminder-peer-qa.html';await ctx.route(peerUrl,r=>r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Private fixture peer</title>'}));
   const peer=await ctx.newPage();await peer.goto(peerUrl);
   await peer.evaluate(({key,reminder})=>{const value=JSON.parse(localStorage.getItem(key));value.reminders.push(reminder);localStorage.setItem(key,JSON.stringify(value));},{key,reminder:make('NEW','11:20')});
   await page.getByText('Private reminder needs review',{exact:true}).waitFor();
   await btn('Save selected study times').tap();await t('Your saved plan or calendar changed or is unavailable. No study times were saved. Reload before reviewing again.').waitFor();
   assert.equal((await savedStudy()).plannedTime,undefined);assert.equal((await read()).reminders.length,2);
   await btn('Review private reminders').tap();await btn('Retry records').tap();
   await page.getByText('Schedule timezone: UTC · 2026-12-23',{exact:true}).first().waitFor();
   await btn('Agenda').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();
   await btn('Plan quiet study time').tap();await field('Free window start').fill('16:05');await field('Free window end').fill('17:30');
   await btn('Review study times').tap();await review.getByRole('checkbox',{name:'Choose Arrays at 16:21',exact:true}).waitFor();
   await btn('Save selected study times').tap();await t('Study times saved. No reminders were enabled.').waitFor();
   assert.equal((await savedStudy()).plannedTime,'16:21');assert.equal((await savedStudy()).reminderTime,null);
   assert.deepEqual((await read()).reminders[0],original.reminders[0]);assert.deepEqual((await read()).records,[]);
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),otherKey),otherStore);
   assert.equal(network.some(body=>/PRIVATE-|OTHER-ACCOUNT|private-reminder:|2026-12-23T11:10:00/.test(body)),false,'No health data or private scheduling point sent to server');
   if(w===430){
    // DST: never guess a skipped saved wall-clock, and show an actionable
    // route to the original local reminder. Pausing here only affects this
    // fictional reminder and must restore planner availability.
    await peer.evaluate(({key,reminder})=>{const value=JSON.parse(localStorage.getItem(key));value.reminders.push(reminder);localStorage.setItem(key,JSON.stringify(value));},
      {key,reminder:make('CLOCK','02:30',{timeZone:'America/Los_Angeles',startDate:'2027-03-14',endDate:'2027-03-14'})});
    await page.clock.setSystemTime(new Date('2027-03-14T12:00Z'));
    await page.goto(site+'#/agenda');await page.reload();
    await t('Private reminder needs review').waitFor();
    await btn('Plan or rest').tap();
    assert.equal(await btn('Suggest work for 25 minutes').isDisabled(),true);
    await btn('Review private reminders').tap();
    await page.getByText('PRIVATE-NAME-CLOCK · 2027-03-14 02:30 · America/Los_Angeles',{exact:true}).waitFor();
    await page.getByRole('tab',{name:'Saved schedules',exact:true}).tap();
    await btn('Pause reminder: PRIVATE-NAME-CLOCK').tap();
    await t('Reminder paused. Your records are unchanged.').waitFor();
    await btn('Agenda').tap();await btn('Plan or rest').tap();
    await btn('Suggest work for 25 minutes').waitFor();
    assert.equal(await btn('Suggest work for 25 minutes').isEnabled(),true);
    const state=await read();assert.deepEqual(state.records,[]);assert.equal(state.reminders.find(r=>r.id==='CLOCK').active,false);
   }
   assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
   await peer.close();
   console.log(w+'px private reminders: actual creation, redacted timeline/recap, free-time, blocked move, safe private RPC, cross-window stale refusal and reviewed study save PASS');
  }finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
