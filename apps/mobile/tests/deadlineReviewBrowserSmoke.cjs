const {openProjectCard}=require('./projectNavigation.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-deadline-review-shots';
fs.mkdirSync(out,{recursive:true});
const signed=process.env.LIFEQUEST_QA_SIGNED_IN==='1';
const signedOwner='00000000-0000-4000-8000-000000000492',zone='Asia/Karachi';
const user={id:signedOwner,aud:'authenticated',role:'authenticated',email:'deadline@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'};
const session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const key='@lifequest/project-cards/v1/'+(signed?signedOwner:'offline-android-study-owner-a');
const target=site+(signed?'#/cards':'?fixture=study-cards-qa');
const sessions=[
 {id:'one',day:'2026-12-29',minutes:30,topic:'Arrays',complete:false,onAgenda:true,plannedTime:'16:00',reminderTime:'16:00'},
 {id:'two',day:'2026-12-30',minutes:40,topic:'Queues',complete:false,onAgenda:false,plannedTime:'18:00',reminderTime:null},
 {id:'done',day:'2026-12-29',minutes:15,topic:'Already done',complete:true,completedOn:'2026-12-23',onAgenda:true},
 {id:'keep',day:'2026-12-24',minutes:15,topic:'Keep old clock',complete:false,onAgenda:true,plannedTime:'09:00',reminderTime:'09:00'}
];
const original={id:'exam',title:'Sample deadline exam',kind:'exam',dueDate:'2026-12-31',nextStep:'Practice',progress:[{id:'p',date:'2026-12-23',note:'Read'}],studyPlan:{targetMinutes:100,sessions}};
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:'UTC',reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],network=[];
 try{
 page.on('pageerror',e=>errors.push(e.message));await ctx.route('https://lifequest-demo.invalid/**',async route=>{
  if(!signed){network.push(route.request().url());return route.abort();}
  const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
  if(method==='OPTIONS')return route.fulfill({status:200,headers});
  let data=[];
  if(u.pathname==='/auth/v1/user')data=user;
  if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:signedOwner,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
  if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
  if(u.pathname.includes('/rpc/')){
   const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
   if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
   else if(/(uncomplete_occurrence|complete_occurrence|create_task|move_reviewed|adjust_trust|award|purchase|delete_task)/.test(action))network.push(action);
  }else if(method==='PATCH'||method==='DELETE')network.push(u.pathname);
  return route.fulfill({status:200,headers,json:data});
 });
 const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
 await page.clock.install({time:new Date('2026-12-23T10:00:00+05:00')});
 await page.addInitScript(({key,card,signed,session})=>{
  if(signed&&!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session));
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify([card]));
 },{key,card:original,signed,session});
 await page.goto(target);await t(original.title).waitFor();
 const stored=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key))[0],key);
 const open=async()=>{await openProjectCard(page,original.title);await b('Edit '+original.title).tap();await f('Deadline').fill('2026-12-26');};
 const setDates=async()=>{await f('New date for Arrays on 2026-12-29').fill('2026-12-24');await b('Use exam date for Queues').tap();};
 const review=async()=>{await setDates();await b('Review exam and study moves').tap();await t('Review exam and study changes').waitFor();assert.equal(await f('Deadline').count(),0);assert.equal(await f('New date for Arrays on 2026-12-29').count(),0);};
 await open();await b('Review exam and study moves').tap();await t('Choose a new date for every listed session, and only those sessions.').waitFor();
 await f('New date for Arrays on 2026-12-29').fill('2026-12-27');await b('Use exam date for Queues').tap();await b('Review exam and study moves').tap();await t('Choose today or a future date on or before the exam for every session.').waitFor();
 await review();assert.deepEqual(await stored(),original);await b('Back to date choices').tap();assert.equal(await f('New date for Arrays on 2026-12-29').inputValue(),'2026-12-24');
 await b('Review exam and study moves').tap();await b('Cancel').tap();assert.deepEqual(await stored(),original);await page.reload();await t('Deadline: 31 Dec 2026').waitFor();
 await open();await review();
 if(w===390){
   const peer=await ctx.newPage();await peer.goto(target);await peer.evaluate(({key})=>{let rows=JSON.parse(localStorage.getItem(key));rows[0].nextStep='Peer edit';localStorage.setItem(key,JSON.stringify(rows));},{key});
   await peer.close();await b('Confirm exam and study moves').tap();await page.getByText(/Saved cards or the review changed/).waitFor();assert.deepEqual(await stored(),{...original,nextStep:'Peer edit'});
   await page.reload();await t('Next: Peer edit').waitFor();await open();await review();
 }
 if(w===430){
   await page.clock.fastForward(16*60*60*1000);
   await t('The profile day or time zone changed. Cancel this draft and start again.').waitFor();
   const stalePanel=page.getByTestId('stale-ordinary-card-banner');await stalePanel.waitFor();
   const cancelTarget=await stalePanel.getByRole('button',{name:'Cancel',exact:true}).boundingBox();
   assert(cancelTarget&&cancelTarget.height>=44&&cancelTarget.y>=0&&cancelTarget.y+cancelTarget.height<=h,'Cancel stays visible above the stale move review');
   assert.equal(await b('Confirm exam and study moves').isEnabled(),false);
   assert.equal(await f('New date for Arrays on 2026-12-29').count(),0);
   assert.equal(await b('Back to date choices').isEnabled(),false);
   assert.deepEqual(await stored(),original);
   await page.screenshot({path:out+'/exam-moves-stale-midnight-'+w+'.png'});
   await b('Cancel').tap();await open();await review();assert.deepEqual(await stored(),original);
   if(!signed){await b('Switch fictional study owner').tap();await t('No cards yet. Add an exam or ongoing project when you’re ready.').waitFor();assert.equal(await b('Confirm exam and study moves').count(),0);
   await b('Switch fictional study owner').tap();await t(original.title).waitFor();await open();await review();}
 }
 await b('Confirm exam and study moves').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/exam-moves-review-'+w+'.png'});
 await b('Confirm exam and study moves').tap();await t('Deadline: 26 Dec 2026').waitFor();
 const final=await stored();assert.equal(final.dueDate,'2026-12-26');
 assert.deepEqual(final.studyPlan,{targetMinutes:100,sessions:[{...sessions[0],day:'2026-12-24',plannedTime:null,reminderTime:null},{...sessions[1],day:'2026-12-26',plannedTime:null,reminderTime:null},sessions[2],sessions[3]]});
 assert.deepEqual(final.progress,original.progress);assert.equal(final.nextStep,w===390?'Peer edit':original.nextStep);
 await page.reload();await t('Deadline: 26 Dec 2026').waitFor();assert.deepEqual(await stored(),final);
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);console.log((signed?'Signed-in ':'Offline ')+'Deadline review '+w+'px: invalid choice, review and cancel, exact atomic saved dates and removed clocks, completed history, owner/peer/day guard, cold restart PASS');
 }catch(error){await page.screenshot({path:out+'/exam-moves-failure-'+w+'.png'}).catch(()=>{});console.error(await page.locator('body').innerText().catch(()=>''));throw error;}finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
