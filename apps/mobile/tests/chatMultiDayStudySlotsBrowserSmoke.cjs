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
 const page=await ctx.newPage(),errors=[],unexpected=[],reads=[],aiRequests=[];
 let conflict=false,wrongOwner=false,wrongCalendar=false,futureConflict=false;
 page.on('pageerror',e=>errors.push(e.message));
 await page.clock.install({time:new Date(today+'T16:00:00+05:00')});
 await page.addInitScript(({session,cards,today,tomorrow})=>{
  if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session));
  const aiKey='@lifequest/local-ai/v1/'+session.user.id;if(!localStorage.getItem(aiKey))localStorage.setItem(aiKey,JSON.stringify({version:1,enabled:true,origin:'http://127.0.0.1:11500',model:'fixture-local:3b'}));
  const key='@lifequest/project-cards/v1/'+session.user.id;
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(cards));
  const protectedKey='@lifequest/protected-time/v1/'+session.user.id;
  if(!localStorage.getItem(protectedKey))localStorage.setItem(protectedKey,JSON.stringify({version:1,entries:[{id:'meal',title:'Dinner',kind:'meal',day:today,time:'18:00',minutes:30},{id:'future-meal',title:'Breakfast',kind:'meal',day:tomorrow,time:'08:45',minutes:15}]}));
 },{session,cards,today,tomorrow});
 const commitments=()=>[{id:'tuition',day:today,clock:'17:00',at:today+'T12:00:00Z',minutes:30},...(conflict?[{id:'conflict',day:today,clock:'16:30',at:today+'T11:30:00Z',minutes:25}]:[])];
 await ctx.route('http://127.0.0.1:11500/**',route=>{aiRequests.push(route.request().url());return route.abort();});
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
   }else if(action==='multi_day_study_slot_snapshot'){
    reads.push(args);assert.deepEqual(args,{expected_owner:owner,expected_zone:zone,expected_day:today,target_days:[today,tomorrow]});
    data={owner_id:wrongOwner?'other':owner,today:wrongCalendar?tomorrow:today,zone,snapshots:[{owner_id:owner,day:today,zone,at:today+'T11:00:00Z',tasks:commitments()},{owner_id:owner,today,day:tomorrow,zone,at:today+'T11:00:00Z',tasks:futureConflict?[{id:'new-task',day:tomorrow,clock:'08:00',at:tomorrow+'T03:00Z',minutes:30}]:[]}]};
   }else if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
   else if(/(uncomplete_occurrence|complete_occurrence|create_task|move_reviewed|adjust_trust|award|purchase|delete_task)/.test(action))unexpected.push(action);
  }
  return reply(data);
 });
 const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
 const saved=()=>page.evaluate(owner=>JSON.parse(localStorage.getItem('@lifequest/project-cards/v1/'+owner))[0].studyPlan.sessions,owner);

 await page.goto(site+'#/chat');const composer=f('Message X');await composer.waitFor();await t('Rules · Local AI optional').waitFor();
 const send=async value=>{await composer.fill(value);await b('Send message').tap();};
 const command='Plan my study today from 16:30 to 19:40 and tomorrow from 8 am to 10 am';
 await send('Plan study today from 3 to 5 and tomorrow from 8 am to 10 am');await page.getByText(/Tell me both times with AM or PM/).waitFor();
 await send('Plan study today from 16:30 to 19:40 and on 2026-12-23 from 08:00 to 10:00');await page.getByText(/Choose two to seven different dates/).waitFor();assert.equal(reads.length,0);
 if(w===390){await send('Add: Keep this draft');await t('Task draft').waitFor();await send(command);await t('Finish your open review first. Your study plan is unchanged.').waitFor();assert.equal(await f('Draft task title').inputValue(),'Keep this draft');await b('Discard draft').tap();}
 await send(command);await f('Free window start for '+today).waitFor();
 const dayCheck=d=>page.getByRole('checkbox',{name:'Study day '+d,exact:true});
 const baseline=await saved();assert.equal(await dayCheck(today).getAttribute('aria-checked'),'true');assert.equal(await dayCheck(tomorrow).getAttribute('aria-checked'),'true');
 const editHours=async()=>{await b('Use different hours by day').tap();await f('Free window start for '+tomorrow).fill('08:00');await f('Free window end for '+tomorrow).fill('10:00');};
 assert.equal(await f('Free window start for '+today).inputValue(),'16:30');assert.equal(await f('Free window end for '+today).inputValue(),'19:40');assert.equal(await f('Free window start for '+tomorrow).inputValue(),'08:00');assert.equal(await f('Free window end for '+tomorrow).inputValue(),'10:00');
 assert.equal(reads.length,0);await page.screenshot({path:out+'/chat-prefilled-windows-'+w+'.png'});
 const review=page.getByTestId('study-slot-review');
 if(w===320){wrongOwner=true;await b('Review study times').tap();await t('Couldn’t confirm all selected days. No changes saved. Refresh Agenda and try again.').waitFor();wrongOwner=false;wrongCalendar=true;await b('Review study times').tap();await t('Couldn’t confirm all selected days. No changes saved. Refresh Agenda and try again.').waitFor();wrongCalendar=false;await f('Free window start for '+tomorrow).fill('');await b('Review study times').tap();await page.getByText(/24 Dec 2026: Choose a future start and end/).waitFor();assert.deepEqual(await saved(),baseline);await f('Free window start for '+tomorrow).fill('08:00');}
 await b('Review study times').tap();await review.waitFor();
 await review.getByRole('checkbox',{name:'Choose Arrays at 16:30 on '+today,exact:true}).waitFor();
 await review.getByRole('checkbox',{name:'Choose Trees at 08:00 on '+tomorrow,exact:true}).waitFor();
 assert.deepEqual(await saved(),baseline);await review.getByText('Free window: 16:30 – 19:40',{exact:true}).waitFor();await review.getByText('Free window: 08:00 – 10:00',{exact:true}).waitFor();
 await review.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/per-day-review-'+w+'.png'});
 if(w===320){await b('Keep my plan as it is').tap();assert.deepEqual(await saved(),baseline);await b('Review study times').tap();await review.waitFor();}
 if(w===390){
  futureConflict=true;await b('Save selected study times').tap();await t('The schedule changed. Review the available times again; nothing was saved.').waitFor();
  assert.deepEqual(await saved(),baseline);futureConflict=false;await b('Review study times').tap();await review.waitFor();
 }
 if(w===430){
  const key='@lifequest/protected-time/v1/'+owner;
  const prior=await page.evaluate(k=>localStorage.getItem(k),key);
  const peer=await ctx.newPage();await peer.goto(site);await peer.evaluate(({key,tomorrow})=>{const x=JSON.parse(localStorage.getItem(key));x.entries.push({id:'peer-rest',title:'New private rest',kind:'rest',day:tomorrow,time:'08:00',minutes:45});localStorage.setItem(key,JSON.stringify(x));},{key,tomorrow});
  await b('Save selected study times').tap();
  await page.getByText(/Saved study or protected-time records changed|The schedule changed|Couldn’t save the slots|Your saved plan or calendar changed/).waitFor();
  assert.deepEqual(await saved(),baseline);
  await peer.evaluate(({key,prior})=>localStorage.setItem(key,prior),{key,prior});await peer.close();
  await page.reload();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Plan quiet study time').tap();await b('Plan several study days').tap();await dayCheck(today).tap();await dayCheck(tomorrow).tap();
  await f('Free window start').fill('16:30');await f('Free window end').fill('19:40');await editHours();await b('Review study times').tap();await review.waitFor();
 }
 // Keep one on each day; do not reserve every free minute.
 const choices=await review.getByRole('checkbox').all();
 for(const row of choices){const label=await row.getAttribute('aria-label');if(!label?.startsWith('Choose Arrays')&&!label?.startsWith('Choose Trees'))await row.tap();}
 await b('Save selected study times').tap();await t('Study times saved. No reminders were enabled.').waitFor();
 const result=await saved();assert.equal(result.find(s=>s.id==='a').plannedTime,'16:30');assert.equal(result.find(s=>s.id==='future-a').plannedTime,'08:00');
 assert.equal(result.find(s=>s.id==='a').reminderTime,null);assert.equal(result.find(s=>s.id==='future-a').reminderTime,null);
 for(const id of ['b','c','future-b'])assert.equal(result.find(s=>s.id===id).plannedTime,undefined);
 assert.equal(result.find(s=>s.id==='fixed').reminderTime,'17:40');
 await page.reload();await page.getByRole('tab',{name:'Study',exact:true}).tap();
 await t('Study time: 16:30 · No alert').first().waitFor();assert.deepEqual(await saved(),result);
 assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);assert.deepEqual(aiRequests,[]);assert(reads.length>=2);
 await page.screenshot({path:out+'/per-day-saved-'+w+'.png'});
 console.log('X chat distinct-day quiet study '+w+'px: real chat handoff and exact prefilled separate clocks per date, exact read, cancel/stale owner/private-peer refusal, selective atomic save across two days and no alarm, restart PASS');
 }finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
