const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-delay-study-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000491',today='2026-12-23',tomorrow='2026-12-24',zone='Asia/Karachi';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'study-slot@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'};
const session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const cards=[{id:'exam',title:'Software testing',kind:'exam',dueDate:'2027-01-29',nextStep:'',progress:[],studyPlan:{targetMinutes:180,sessions:[
 {id:'a',day:today,topic:'Arrays',minutes:25,complete:false,onAgenda:true,plannedTime:'16:10',reminderTime:'16:10'},
 {id:'b',day:today,topic:'Graphs',minutes:35,complete:false,onAgenda:true},
 {id:'c',day:today,topic:'Proofs',minutes:60,complete:false,onAgenda:true},
 {id:'future-a',day:tomorrow,topic:'Trees',minutes:30,complete:false,onAgenda:true},
 {id:'future-b',day:tomorrow,topic:'Networks',minutes:20,complete:false,onAgenda:true},
 {id:'fixed',day:today,topic:'Revision',minutes:15,complete:false,onAgenda:false,reminderTime:'18:35'},
]}}];
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.LIFEQUEST_CHROMIUM_PATH||undefined});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},timezoneId:w===430?'UTC':zone,isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],unexpected=[],reads=[];
 try{
 let conflict=false,wrongOwner=false,futureConflict=false;
 page.on('pageerror',e=>errors.push(e.message));
 await page.clock.install({time:new Date(today+'T16:00:00+05:00')});
 await page.addInitScript(({session,cards,today,tomorrow})=>{
  if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session));
  const key='@lifequest/project-cards/v1/'+session.user.id;
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(cards));
  const protectedKey='@lifequest/protected-time/v1/'+session.user.id;
  const meds='@lifequest/medications/v1/'+session.user.id;
  if(!localStorage.getItem(meds))localStorage.setItem(meds,JSON.stringify({version:1,reminders:[{id:'dose',name:'PRIVATE QA NAME',dose:'QA DOSE',unit:'QA UNIT',instructions:'QA PRIVATE NOTES',source:'QA SOURCE',times:['16:40'],startDate:today,endDate:null,createdAt:today+'T00:00Z',active:true,timeZone:'Asia/Karachi'}],records:[]}));
  if(!localStorage.getItem(protectedKey))localStorage.setItem(protectedKey,JSON.stringify({version:1,entries:[{id:'class',title:'Class',kind:'class',day:today,time:'15:00',minutes:90},{id:'meal',title:'Dinner',kind:'meal',day:today,time:'18:00',minutes:30},{id:'future-meal',title:'Breakfast',kind:'meal',day:tomorrow,time:'08:45',minutes:15}]}));
 },{session,cards,today,tomorrow});
 const commitments=()=>[{id:'tuition',day:today,clock:'17:00',at:today+'T12:00:00Z',minutes:30},...(conflict?[{id:'conflict',day:today,clock:'17:30',at:today+'T12:30:00Z',minutes:25}]:[])];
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
 const cardKey='@lifequest/project-cards/v1/'+owner,protectedKey='@lifequest/protected-time/v1/'+owner,medKey='@lifequest/medications/v1/'+owner;
 const bytes=()=>page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),[cardKey,protectedKey,medKey]);
 const send=async value=>{await f('Message X').fill(value);await b('Send message').tap()};
 await page.goto(site+'#/chat');await f('Message X').waitFor();
 await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await page.waitForFunction(()=>Array.from(document.querySelectorAll('[role=button]')).some(el=>el.getAttribute('aria-label')==='Study delayed'&&el.getAttribute('aria-disabled')!=='true'));await b('Close quick actions').tap();const before=await bytes();
 await send(w===320?"I'm late leaving tuition":w===390?"Class is running late. I'm free from 4:20 pm to 7:40 pm":"Tuition is running late. I'm free from 4:20 pm to 7:40 pm");
 await t('Review delayed study').waitFor();assert.equal(reads.length,0);
 const choose=page.getByRole('radio',{name:'Move Arrays from 16:10',exact:true});await choose.waitFor();
 assert.equal(await page.getByRole('radio').count(),1);
 assert.equal(await b('Review study times').isDisabled(),true);
 if(w===320){assert.equal(await f('Free window start').inputValue(),'');await f('Free window start').fill('16:20');await f('Free window end').fill('19:40');}
 else{assert.equal(await f('Free window start').inputValue(),'16:20');assert.equal(await f('Free window end').inputValue(),'19:40');}
 await choose.tap();assert.deepEqual(await bytes(),before);const rect=await choose.boundingBox();assert(rect&&rect.height>=44);
 await choose.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/delay-choice-'+w+'.png'});
 if(w===430){wrongOwner=true;await b('Review study times').tap();await t('Couldn’t confirm today’s schedule. No changes saved. Refresh Agenda and try again.').waitFor();assert.deepEqual(await bytes(),before);wrongOwner=false;}
 await b('Review study times').tap();const review=page.getByTestId('study-slot-review');await review.waitFor();
 await review.getByRole('checkbox',{name:'Choose Arrays at 17:30',exact:true}).waitFor();
 await review.getByText('The old study alert at 16:10 will be turned off. You can set a new one from the saved block.',{exact:true}).waitFor();
 assert.equal(await review.getByRole('checkbox').count(),1);assert.deepEqual(await bytes(),before);
 assert.equal(await page.getByText(/PRIVATE QA NAME|QA PRIVATE NOTES/).count(),0);
 await review.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/delay-review-'+w+'.png'});
 await b('Cancel suggested move').tap();assert.deepEqual(await bytes(),before);
 await b('Review study times').tap();await review.waitFor();
 if(w===390){conflict=true;await b('Save selected study times').tap();await t('The schedule changed. Review the available times again; nothing was saved.').waitFor();assert.deepEqual(await bytes(),before);conflict=false;await b('Review study times').tap();await review.getByRole('checkbox',{name:'Choose Arrays at 17:30',exact:true}).waitFor();}
 if(w===430){
  const stale=await page.evaluate(k=>{const current=JSON.parse(localStorage.getItem(k));current[0].studyPlan.sessions[0].topic='Edited in another tab';const next=JSON.stringify(current);localStorage.setItem(k,next);return next;},cardKey);
  await b('Save selected study times').tap();await t('Saved study or protected-time records changed. Reload them before planning.').waitFor();await review.waitFor({state:'hidden'});assert.equal((await bytes())[0],stale);
  await page.evaluate(({k,value})=>localStorage.setItem(k,value),{k:cardKey,value:before[0]});await b('Retry study plans').tap();await choose.tap();await b('Review study times').tap();await review.getByRole('checkbox',{name:'Choose Arrays at 17:30',exact:true}).waitFor();
 }
 await b('Save selected study times').tap();await t('Study times saved. No reminders were enabled.').waitFor();
 const after=await bytes(),old=JSON.parse(before[0]);const expected=structuredClone(old);Object.assign(expected[0].studyPlan.sessions[0],{plannedTime:'17:30',reminderTime:null});assert.deepEqual(JSON.parse(after[0]),expected);assert.deepEqual(after.slice(1),before.slice(1));
 await page.reload();await page.getByRole('tab',{name:'Study',exact:true}).tap();await t('Study time: 17:30 · No alert').waitFor();assert.deepEqual(await bytes(),after);
 // Move the exact same pending session to an explicit next day, around
 // the actual future virtual routine and protected breakfast.
 await b('← Home').tap();await b('Chat with X').tap();await f('Message X').waitFor();
 await send(w===320?'Move my delayed study session tomorrow':'Move my delayed study session to tomorrow from 7:30 am to 10 am');
 await t('Review delayed study').waitFor();await t('Tomorrow').waitFor();
 const futureChoice=page.getByRole('radio',{name:'Move Arrays from 17:30',exact:true});await futureChoice.tap();
 if(w===320){assert.equal(await f('Free window start').inputValue(),'');await f('Free window start').fill('07:30');await f('Free window end').fill('10:00');}
 else{assert.equal(await f('Free window start').inputValue(),'07:30');assert.equal(await f('Free window end').inputValue(),'10:00');}
 assert.deepEqual(await bytes(),after);
 await b('Review study times').tap();await review.getByRole('checkbox',{name:'Choose Arrays at 07:30',exact:true}).waitFor();
 // 07:30–07:55 is the first actual free gap; adding a conflicting fixed
 // future task must invalidate the reviewed proposal, not move it silently.
 await review.getByText('New date: 24 Dec 2026',{exact:true}).waitFor();
 await review.getByText('Previously: 23 Dec 2026 · 17:30',{exact:true}).waitFor();
 await review.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/delay-tomorrow-review-'+w+'.png'});
 await b('Cancel suggested move').tap();assert.deepEqual(await bytes(),after);
 await b('Review study times').tap();await review.getByRole('checkbox',{name:'Choose Arrays at 07:30',exact:true}).waitFor();
 futureConflict=true;await b('Save selected study times').tap();await t('The schedule changed. Review the available times again; nothing was saved.').waitFor();assert.deepEqual(await bytes(),after);
 await b('Review study times').tap();await review.getByRole('checkbox',{name:'Choose Arrays at 09:00',exact:true}).waitFor();
 await review.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/delay-tomorrow-conflict-review-'+w+'.png'});
 await b('Save selected study times').tap();await t('Study times saved. No reminders were enabled.').waitFor();
 const futureAfter=await bytes(),futureExpected=structuredClone(expected);Object.assign(futureExpected[0].studyPlan.sessions[0],{day:tomorrow,plannedTime:'09:00',reminderTime:null});assert.deepEqual(JSON.parse(futureAfter[0]),futureExpected);assert.deepEqual(futureAfter.slice(1),after.slice(1));
 await page.reload();await page.getByRole('tab',{name:'Study',exact:true}).tap();assert.deepEqual(await bytes(),futureAfter);
 assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
 console.log('SAME-DAY AND TOMORROW DELAYED STUDY PASS '+w);
 }catch(e){console.error(await page.locator('body').innerText().catch(()=>''));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
