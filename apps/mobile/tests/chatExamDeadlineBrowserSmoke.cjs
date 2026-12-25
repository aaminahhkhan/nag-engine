const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-chat-exam-deadline-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000493',today='2026-12-23',zone='Asia/Karachi';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'exam-chat@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'};
const auth={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const key='@lifequest/project-cards/v1/'+owner;
const original={id:'exam',title:'Software testing',kind:'exam',dueDate:'2026-12-31',nextStep:'Practice',progress:[{id:'p',date:today,note:'Read'}],studyPlan:{targetMinutes:100,sessions:[
 {id:'one',day:'2026-12-29',minutes:30,topic:'Arrays',complete:false,onAgenda:true,plannedTime:'16:00',reminderTime:'16:00'},
 {id:'two',day:'2026-12-30',minutes:40,topic:'Queues',complete:false,onAgenda:false,plannedTime:'18:00',reminderTime:null},
 {id:'done',day:'2026-12-29',minutes:15,topic:'Already done',complete:true,completedOn:today,onAgenda:true},
 {id:'keep',day:'2026-12-24',minutes:15,topic:'Keep clock',complete:false,onAgenda:true,plannedTime:'09:00',reminderTime:'09:00'}]}};
const card=(id,title,dueDate,nextStep,extra={})=>({id,title,kind:'exam',dueDate,nextStep,progress:[],...extra});
const baseline=[original,card('dup1','Algorithms','2027-01-15','Arrays'),card('dup2','Algorithms','2027-01-25','Graphs'),card('undated','Network basics','','Review'),card('closed','Closed exam','2027-01-25','',{completed:true}),card('project','Software testing','2027-02-01','Project task',{kind:'project'})];
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.LIFEQUEST_CHROMIUM_PATH||undefined});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],writes=[],ai=[];
 let currentUser=user;
 try{
  page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(today+'T10:00:00+05:00')});
  await page.addInitScript(({auth,key,baseline})=>{
   if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(auth));
   if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(baseline));
  },{auth,key,baseline});
  await ctx.route('http://127.0.0.1:11434/**',route=>{ai.push(route.request().url());return route.abort()});
  await ctx.route('https://lifequest-demo.invalid/**',async route=>{
   const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
   if(method==='OPTIONS')return route.fulfill({status:200,headers});
   let data=[];
   if(u.pathname==='/auth/v1/user')data=currentUser;
   if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:currentUser.id,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
   if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
   if(u.pathname.includes('/rpc/')){
    const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
    if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
    else if(/(uncomplete_occurrence|complete_occurrence|create_task|move_reviewed|adjust_trust|award|purchase|delete_task)/.test(action))writes.push(action);
   }else if(method==='PATCH'||method==='DELETE')writes.push(u.pathname);
   return route.fulfill({status:200,headers,json:data});
  });
  const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
  const choice=page.getByTestId('chat-exam-deadline-choices');
  const send=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
  const stored=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
  const ensureReady=async()=>{await f('Message X').waitFor();await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();
   await b('Change exam date').click({trial:true});await b('Close quick actions').tap();};
  const chat=async()=>{await page.goto(site+'#/chat');await ensureReady();};
  const open=async command=>{await send(command);await t('Review exam date from Chat').waitFor();};
  const goChat=async()=>{await b('Chat').tap();await ensureReady();};
  await chat();
  await send('Move my Software testing exam to 26/12/2026');await page.getByText(/Tell me the exact exam name and a future date/).waitFor();
  await send('Move my nonexistent exam to tomorrow');await page.getByText(/couldn’t find an active exam with that exact name/).waitFor();
  await send('Move my Closed exam to tomorrow');await page.getByText(/couldn’t find an active exam with that exact name/).last().waitFor();assert.deepEqual(await stored(),baseline);
  if(w===320){
   await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Change exam date').tap();
   assert.equal(await f('Message X').inputValue(),'Move my ');assert.deepEqual(await stored(),baseline);
   await send('Add: Keep this draft');await f('Draft task title').waitFor();
   await send('Move my Software testing exam to 2026-12-26');await t('Finish or close your current review first. Nothing changed.').waitFor();
   assert.equal(await f('Draft task title').inputValue(),'Keep this draft');await b('Discard draft').tap();
  }
  await open('Move my Network basics exam to tomorrow');assert.equal(await f('Deadline').inputValue(),'2026-12-24');
  assert.equal(await f('Card name').inputValue(),'Network basics');assert.deepEqual(await stored(),baseline);
  await b('Cancel').tap();assert.deepEqual(await stored(),baseline);await goChat();
  await send('Move my Algorithms exam to 2027-01-20');await choice.waitFor();
  assert.equal(await choice.getByRole('radio').count(),2);assert.equal(await b('Review selected exam').isEnabled(),false);
  await send('yes');await t('Choose or close the exam review before starting another one. Nothing changed.').waitFor();assert.deepEqual(await stored(),baseline);
  await choice.getByRole('radio',{name:'Exam 2: Algorithms, 25 Jan 2027',exact:true}).tap();
  assert.equal(await choice.getByRole('radio',{name:'Exam 2: Algorithms, 25 Jan 2027',exact:true}).getAttribute('aria-checked'),'true');
  await choice.getByRole('heading',{name:'Which exam did you mean?',exact:true}).scrollIntoViewIfNeeded();
  await page.screenshot({path:out+'/exam-choice-'+w+'.png'});
  if(w===390){
   // Exact current storage read refuses a stale candidate before navigation.
   const peer=await ctx.newPage();await peer.goto(site+'#/cards');
   await peer.evaluate(key=>{const rows=JSON.parse(localStorage.getItem(key));rows.find(card=>card.id==='dup2').nextStep='Peer review';localStorage.setItem(key,JSON.stringify(rows));},key);
   await peer.close();await b('Review selected exam').tap();await page.getByText(/saved exam or calendar changed/).waitFor();assert.equal(await t('Review exam date from Chat').count(),0);
   assert.equal((await stored()).find(c=>c.id==='dup2').nextStep,'Peer review');await page.reload();await ensureReady();
   await send('Move my Algorithms exam to 2027-01-20');await choice.waitFor();await choice.getByRole('radio',{name:'Exam 2: Algorithms, 25 Jan 2027',exact:true}).tap();
  }
  await b('Review selected exam').tap();await t('Review exam date from Chat').waitFor();
  assert.equal(await f('Deadline').inputValue(),'2027-01-20');assert.equal(await f('Next step').inputValue(),w===390?'Peer review':'Graphs');
  assert.equal((await stored()).find(c=>c.id==='dup2').dueDate,'2027-01-25');
  await b('Save exam date').tap();await t('Deadline: 20 Jan 2027').waitFor();
  assert.equal((await stored()).find(c=>c.id==='dup1').dueDate,'2027-01-15');assert.equal((await stored()).find(c=>c.id==='dup2').dueDate,'2027-01-20');
  await goChat();
  await open('Move my Software testing exam to December 26, 2026');
  assert.equal(await f('Deadline').inputValue(),'2026-12-26');assert.equal(await f('Card name').inputValue(),'Software testing');
  assert.deepEqual((await stored()).find(c=>c.id==='exam'),original);
  await f('New date for Arrays on 2026-12-29').fill('2026-12-24');await b('Use exam date for Queues').tap();
  await b('Review exam and study moves').tap();await t('Review exam and study changes').waitFor();
  await b('Cancel').tap();assert.deepEqual((await stored()).find(c=>c.id==='exam'),original);await goChat();
  await open('Move my Software testing exam to 2026-12-26');
  if(w===430){
   // A review opened on another profile day must not be confirmed.
   await page.clock.fastForward(16*60*60*1000);await t('The saved exam or profile calendar changed. Cancel and open a fresh review. Nothing was saved.').waitFor();
   assert.equal(await b('Review exam and study moves').isEnabled(),false);assert.deepEqual((await stored()).find(c=>c.id==='exam'),original);
   await b('Cancel').tap();await goChat();await open('Move my Software testing exam to 2026-12-26');
  }
  if(w===390){
   // A competing tab change after navigation must not be overwritten by save.
   const peer=await ctx.newPage();await peer.goto(site+'#/cards');
   await peer.evaluate(key=>{const rows=JSON.parse(localStorage.getItem(key));rows.find(c=>c.id==='exam').nextStep='Peer changed';localStorage.setItem(key,JSON.stringify(rows));},key);
   await peer.close();await f('New date for Arrays on 2026-12-29').fill('2026-12-24');await b('Use exam date for Queues').tap();
   await b('Review exam and study moves').tap();await b('Confirm exam and study moves').tap();
   await page.getByText(/Saved cards or the review changed/).waitFor();assert.deepEqual((await stored()).find(c=>c.id==='exam'),{...original,nextStep:'Peer changed'});
   await page.goto(site+'#/chat');await page.reload();await ensureReady();await open('Move my Software testing exam to 2026-12-26');
  }
  await f('New date for Arrays on 2026-12-29').fill('2026-12-24');await b('Use exam date for Queues').tap();
  await b('Review exam and study moves').tap();await t('Review exam and study changes').waitFor();
  await b('Confirm exam and study moves').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/exam-chat-review-'+w+'.png'});
  await b('Confirm exam and study moves').tap();await t('Deadline: 26 Dec 2026').waitFor();
  const final=await stored(),exam=final.find(c=>c.id==='exam');assert.equal(final.length,baseline.length);
  assert.deepEqual(exam,{...original,dueDate:'2026-12-26',nextStep:w===390?'Peer changed':original.nextStep,studyPlan:{targetMinutes:100,sessions:[
   {...original.studyPlan.sessions[0],day:'2026-12-24',plannedTime:null,reminderTime:null},
   {...original.studyPlan.sessions[1],day:'2026-12-26',plannedTime:null,reminderTime:null},
   ...original.studyPlan.sessions.slice(2)]}});
  assert.equal(final.find(c=>c.id==='project').dueDate,'2027-02-01');assert.equal(final.find(c=>c.id==='undated').dueDate,'');
  await goChat();await send('Move my Software testing exam to 2026-12-26');await t('That exam already has 26 Dec 2026 saved. Nothing changed.').waitFor();assert.deepEqual(await stored(),final);
  await page.goto(site+'#/cards');await page.reload();await t('Deadline: 26 Dec 2026').waitFor();assert.deepEqual(await stored(),final);
  if(w===430){
   // A cold account switch while a Chat-seeded editor is open must not
   // expose or restore the former account's unsaved date.
   await chat();await open('Move my Software testing exam to 2026-12-27');
   assert.equal(await f('Deadline').inputValue(),'2026-12-27');
   const other={...user,id:'00000000-0000-4000-8000-000000000494',email:'other-exam@example.invalid'};
   const otherAuth={...auth,user:other,access_token:'other-qa-test-only',refresh_token:'other-qa-no-refresh'};
   const otherKey='@lifequest/project-cards/v1/'+other.id,otherCard=card('other','Other owner exam','2027-02-02','Private');
   currentUser=other;
   await page.evaluate(({otherAuth,otherKey,otherCard})=>{localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(otherAuth));localStorage.setItem(otherKey,JSON.stringify([otherCard]));},{otherAuth,otherKey,otherCard});
   await page.reload();await t('Other owner exam').waitFor();assert.equal(await t('Review exam date from Chat').count(),0);assert.equal(await t('Software testing').count(),0);
   assert.deepEqual(await stored(),final);assert.deepEqual(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),otherKey),[otherCard]);
  }
  assert.deepEqual(writes,[]);assert.deepEqual(ai,[]);assert.deepEqual(errors,[]);
  console.log('Chat exam deadline '+w+'px: invalid/missing/closed, review guard, no auto save, explicit duplicate choice, cancel, exact atomic moved slots, peer/day stale guard, cold restore, zero AI and business RPCs PASS');
 }catch(error){await page.screenshot({path:out+'/exam-chat-failure-'+w+'.png'}).catch(()=>{});console.error(await page.locator('body').innerText().catch(()=>''));throw error;}finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
