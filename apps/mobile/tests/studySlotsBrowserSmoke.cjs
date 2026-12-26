const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-study-slot-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000491',today='2026-12-23',tomorrow='2026-12-24',zone='Asia/Karachi';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'study-slot@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'};
const session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const cards=[{id:'exam',title:'Software testing',kind:'exam',dueDate:'2027-01-29',nextStep:'',progress:[],studyPlan:{targetMinutes:180,sessions:[
 {id:'a',day:today,topic:'Arrays',minutes:25,complete:false,onAgenda:true},
 {id:'b',day:today,topic:'Graphs',minutes:35,complete:false,onAgenda:true},
 {id:'c',day:today,topic:'Proofs',minutes:60,complete:false,onAgenda:true},
 {id:'future-a',day:tomorrow,topic:'Trees',minutes:30,complete:false,onAgenda:true},
 {id:'future-b',day:tomorrow,topic:'Networks',minutes:20,complete:false,onAgenda:true},
 {id:'fixed',day:today,topic:'Revision',minutes:15,complete:false,onAgenda:false,reminderTime:'17:40'},
]}}];
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.LIFEQUEST_CHROMIUM_PATH||undefined});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},timezoneId:w===430?'UTC':zone,isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'});
 try{
 const page=await ctx.newPage(),errors=[],unexpected=[],reads=[];
 let conflict=false,wrongOwner=false,futureConflict=false;
 page.on('pageerror',e=>errors.push(e.message));
 await page.clock.install({time:new Date(today+'T16:00:00+05:00')});
 await page.addInitScript(({session,cards,today,tomorrow})=>{
  if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session));
  const key='@lifequest/project-cards/v1/'+session.user.id;
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(cards));
  const protectedKey='@lifequest/protected-time/v1/'+session.user.id;
  if(!localStorage.getItem(protectedKey))localStorage.setItem(protectedKey,JSON.stringify({version:1,entries:[{id:'meal',title:'Dinner',kind:'meal',day:today,time:'18:00',minutes:30},{id:'future-meal',title:'Breakfast',kind:'meal',day:tomorrow,time:'08:45',minutes:15}]}));
 },{session,cards,today,tomorrow});
 const commitments=()=>[{id:'tuition',day:today,clock:'17:00',at:today+'T12:00:00Z',minutes:30},...(conflict?[{id:'conflict',day:today,clock:'16:30',at:today+'T11:30:00Z',minutes:25}]:[])];
 await ctx.route('https://lifequest-demo.invalid/**',async route=>{
  const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
  const reply=(data,status=200)=>route.fulfill({status,headers,json:data});
  if(method==='OPTIONS')return route.fulfill({status:200,headers});
  let data=[];
  if(u.pathname==='/auth/v1/user')data=user;
  if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
  if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
  if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine')data=commitments().map(c=>({id:c.id+'-task',title:c.id,kind:'one_off',effort:2,important:false,schedule_time:c.clock,duration_min:c.minutes}));
  if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+today)data=commitments().map(c=>({id:c.id,task_id:c.id+'-task',occurrence_date:today,status:'pending',xp_awarded:0,coins_awarded:0,planned_clock:c.clock,scheduled_at:c.at,clock_override:false}));
  if(u.pathname.includes('/rpc/')){
   const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
   if(action==='study_slot_snapshot'){
    reads.push(args);assert.deepEqual(args,{expected_owner:owner,expected_zone:zone,expected_day:today});
    data={owner_id:wrongOwner?'other':owner,day:today,zone,at:today+'T11:00:00Z',tasks:commitments()};
   }else if(action==='future_study_slot_snapshot'){
    reads.push(args);assert.deepEqual(args,{expected_owner:owner,expected_zone:zone,expected_day:today,target_day:tomorrow});
    data={owner_id:wrongOwner?'other':owner,today,day:tomorrow,zone,at:today+'T11:00:00Z',tasks:[{id:'virtual-routine',day:tomorrow,clock:'08:00',at:tomorrow+'T03:00Z',minutes:30},...(futureConflict?[{id:'new-task',day:tomorrow,clock:'07:30',at:tomorrow+'T02:30Z',minutes:30}]:[])]};
   }else if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
   else if(/(uncomplete_occurrence|complete_occurrence|create_task|move_reviewed|adjust_trust|award|purchase|delete_task)/.test(action))unexpected.push(action);
  }
  return reply(data);
 });
 const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
 const saved=()=>page.evaluate(owner=>JSON.parse(localStorage.getItem('@lifequest/project-cards/v1/'+owner))[0].studyPlan.sessions,owner);

 await page.goto(site+'#/chat');const composer=f('Message X');await composer.waitFor();
 const send=async value=>{await composer.fill(value);await b('Send message').tap()};
 if(w===390){
  await send('Add: Keep this draft');await t('Task draft').waitFor();
  await send('Plan my study today from 4:30 pm to 7:40PM');await t('Finish your open review first. Your study plan is unchanged.').waitFor();
  assert.equal(await f('Draft task title').inputValue(),'Keep this draft');assert.equal(reads.length,0);
  await b('Discard draft').tap();
 }
 if(w===430){
  await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Plan quiet study time').tap();await f('Free window start').fill('16:30');await f('Free window end').fill('19:40');
 }else{
  await send('Plan my study today from 4:30 pm to 7:40PM');
  await f('Free window start').waitFor();assert.equal(await f('Free window start').inputValue(),'16:30');assert.equal(await f('Free window end').inputValue(),'19:40');
 }
 assert.equal(reads.length,0);assert.equal((await saved())[0].plannedTime,undefined);

 if(w===430){wrongOwner=true;await b('Review study times').tap();await t('Couldn’t confirm today’s schedule. No changes saved. Refresh Agenda and try again.').waitFor();wrongOwner=false;}
 await b('Review study times').tap();
 const review=page.getByTestId('study-slot-review');await review.waitFor();
 await review.getByRole('checkbox',{name:'Choose Arrays at 16:30'}).waitFor();
 await review.getByRole('checkbox',{name:'Choose Graphs at 18:30'}).waitFor();
 assert.equal((await saved())[0].plannedTime,undefined);
 await review.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/review-'+w+'.png'});
 await b('Keep my plan as it is').tap();assert.equal((await saved())[0].plannedTime,undefined);
 await b('Review study times').tap();await review.waitFor();
 if(w===390){
  conflict=true;await b('Save selected study times').tap();await t('The schedule changed. Review the available times again; nothing was saved.').waitFor();
  assert.equal((await saved())[0].plannedTime,undefined);conflict=false;
  await b('Review study times').tap();await review.waitFor();
 }
 await review.getByRole('checkbox',{name:'Choose Graphs at 18:30'}).tap();
 await b('Save selected study times').tap();await t('Study times saved. No reminders were enabled.').waitFor();
 assert.equal((await saved())[0].plannedTime,'16:30');assert.equal((await saved())[0].reminderTime,null);assert.equal((await saved())[1].plannedTime,undefined);
 await t('Study time: 16:30 · No alert').waitFor();
 // A live priority reorder must not remount another row's unsaved edit.
 // The first focused hierarchy candidate lost this draft on completion.
 await b('Edit study: Graphs').tap();await f('Study topic').fill('Unsaved graph notes');
 const arraysCheck=page.getByRole('checkbox',{name:'Studied: Arrays',exact:true});
 await arraysCheck.tap();await page.getByTestId('study-priority-block').getByText('Graphs',{exact:true}).waitFor();
 assert.equal(await f('Study topic').inputValue(),'Unsaved graph notes');
 await arraysCheck.tap();await page.getByTestId('study-priority-block').getByText('Arrays',{exact:true}).waitFor();
 assert.equal(await f('Study topic').inputValue(),'Unsaved graph notes');
 await b('Cancel edit').tap();assert.equal((await saved())[1].topic,'Graphs');assert.equal((await saved())[0].complete,false);
 // Manual edit sets an optional alarm separately and turning it off keeps the clock.
 await b('Edit study: Arrays').tap();
 await page.getByRole('checkbox',{name:'Set a reminder',exact:true}).tap();
 await f('Study reminder time').waitFor();assert.equal(await f('Study reminder time').inputValue(),'16:30');
 await b('Save study changes').tap();await t('Reminder time: 16:30').waitFor();
 await b('Edit study: Arrays').tap();await page.getByRole('checkbox',{name:'Set a reminder',exact:true}).tap();
 await f('Study start time').waitFor();assert.equal(await f('Study start time').inputValue(),'16:30');
 await b('Save study changes').tap();await t('Study time: 16:30 · No alert').waitFor();
 await page.reload();await page.getByRole('tab',{name:'Study',exact:true}).tap();await t('Study time: 16:30 · No alert').waitFor();
 await page.getByRole('tab',{name:'Timeline',exact:true}).tap();
 const timeline=page.getByTestId('agenda-timeline');await timeline.getByRole('button',{name:/Open Arrays/}).getByText('16:30',{exact:true}).waitFor();
 await page.screenshot({path:out+'/timeline-'+w+'.png'});
 if(w===390){
  await page.goto(site+'#/chat');await page.reload();await f('Message X').waitFor();
  await send('Plan my study tomorrow from 7:30 am to 10 am');
  await t('Tomorrow').waitFor();assert.equal(await f('Free window start').inputValue(),'07:30');assert.equal(await f('Free window end').inputValue(),'10:00');
 }else{
  await page.getByRole('tab',{name:'Study',exact:true}).tap();
  await b('Plan quiet study time').tap();
  await b('Next study day').tap();await t('Tomorrow').waitFor();
  await f('Free window start').fill('07:30');await f('Free window end').fill('10:00');
 }
 await b('Review study times').tap();await review.waitFor();
 // A future recurring commitment and a protected meal are not overwritten.
 await review.getByRole('checkbox',{name:'Choose Trees at 07:30'}).waitFor();
 await review.getByRole('checkbox',{name:'Choose Networks at 09:00'}).waitFor();
 assert.equal((await saved()).find(s=>s.id==='future-a').plannedTime,undefined);
 await review.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/future-review-'+w+'.png'});
 await b('Edit availability').tap();await review.waitFor({state:'hidden'});await b('Previous study day').tap();
 await b('Next study day').tap();await b('Review study times').tap();await review.waitFor();
 futureConflict=true;await b('Save selected study times').tap();
 await t('The schedule changed. Review the available times again; nothing was saved.').waitFor();futureConflict=false;
 assert.equal((await saved()).find(s=>s.id==='future-b').plannedTime,undefined);
 await b('Review study times').tap();await review.waitFor();
 await review.getByRole('checkbox',{name:'Choose Networks at 09:00'}).tap();
 await review.getByText('1 untimed session will remain on 24 Dec 2026 if you save the selected times. Nothing moves until you save.',{exact:true}).waitFor();
 await b('Save selected study times').tap();await t('Study times saved. No reminders were enabled.').waitFor();
 assert.equal((await saved()).find(s=>s.id==='future-a').plannedTime,'07:30');
 assert.equal((await saved()).find(s=>s.id==='future-a').reminderTime,null);
 assert.equal((await saved()).find(s=>s.id==='future-b').plannedTime,undefined);
 await page.reload();await page.getByRole('tab',{name:'Study',exact:true}).tap();
 await t('Study time: 07:30 · No alert').waitFor();
 assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);assert(reads.length>=3);
 console.log('Quiet study slots '+w+'px: exact review/cancel, selective save, optional alarm, reload/timeline, chat handoff/open-review guard, owner/stale refusal and no server mutations PASS');
 }finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
