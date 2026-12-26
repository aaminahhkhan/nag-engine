const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-chat-card-next-step-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000493',today='2026-12-23',zone='Asia/Karachi';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'project-chat@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'};
const auth={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const key='@lifequest/project-cards/v1/'+owner;
const card=(id,title,dueDate,nextStep,extra={})=>({id,title,kind:'project',dueDate,nextStep,progress:[],...extra});
const original=card('project','Software testing','2027-02-01','  Project task  ',{progress:[{id:'p',date:today,note:'Read'}],learningPath:[{id:'existing',kind:'skill',title:'Basics',minutes:null,prerequisites:[],completedOn:today},{id:'waiting',kind:'practice',title:'Existing exercise',minutes:25,prerequisites:['existing']}]});
const baseline=[original,card('dup1','Portfolio','2027-01-15','Draft'),card('dup2','Portfolio project','2027-01-25','Review'),card('undated','Network basics','','Review'),card('closed','Closed project','2027-01-25','',{completed:true}),card('exam','Software testing','2027-02-03','Exam task',{kind:'exam'})];
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.LIFEQUEST_CHROMIUM_PATH||undefined});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],writes=[],ai=[],taskLookups=[];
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
    if(action==='review_chat_move_sources')taskLookups.push(args.p_title);
    if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
    else if(/(uncomplete_occurrence|complete_occurrence|create_task|move_reviewed|adjust_trust|award|purchase|delete_task)/.test(action))writes.push(action);
   }else if(method==='PATCH'||method==='DELETE')writes.push(u.pathname);
   return route.fulfill({status:200,headers,json:data});
  });
  const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
  const choice=page.getByTestId('chat-card-next-step-choices'),editor=page.getByTestId('card-next-step-review');
  const send=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
  const stored=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
  const ensureReady=async()=>{await f('Message X').waitFor();await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();
   await b('Change next step').click({trial:true});await b('Close quick actions').tap();};
  const chat=async()=>{await page.goto(site+'#/chat');await ensureReady();};
  const open=async command=>{await send(command);await editor.waitFor();await editor.getByRole('heading',{name:'Review next step from Chat'}).waitFor();};
  const goChat=async()=>{await b('Chat').tap();await ensureReady();};
  await chat();
  await send('Set project next step to Review');await page.getByText(/Tell me the saved card and next step/).waitFor();
  await send('Set project nonexistent next step to Review');await page.getByText(/couldn’t find an active project with that exact name/).waitFor();
  await send('Set project Closed project next step to Review');await page.getByText(/couldn’t find an active project with that exact name/).last().waitFor();
  assert.deepEqual(await stored(),baseline);
  if(w===320){
   await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Change next step').tap();
   assert.equal(await f('Message X').inputValue(),'Set project ');assert.deepEqual(await stored(),baseline);
   await send('Add: Keep this draft');await f('Draft task title').waitFor();
   await send('Set project Software testing next step to Draft a case study');await t('Finish or close your current review first. Nothing changed.').waitFor();
   assert.equal(await f('Draft task title').inputValue(),'Keep this draft');await b('Discard draft').tap();
  }
  await open('Set project Network basics next step to Read the notes');
  assert.equal(await f('Next step').inputValue(),'Read the notes');await editor.getByText('Network basics',{exact:true}).waitFor();
  assert.deepEqual(await stored(),baseline);await b('Cancel').tap();assert.deepEqual(await stored(),baseline);await goChat();
  await send('Set my Portfolio project next step to Draft slides');await choice.waitFor();
  assert.equal(await choice.getByRole('radio').count(),2);assert.equal(await b('Review selected card').isEnabled(),false);
  await send('yes');await t('Choose or close the card review before starting another one. Nothing changed.').waitFor();assert.deepEqual(await stored(),baseline);
  await choice.getByRole('radio',{name:'Project 2: Portfolio project, 25 Jan 2027',exact:true}).tap();
  if(w===390){
   const peer=await ctx.newPage();await peer.goto(site+'#/cards');
   await peer.evaluate(key=>{const rows=JSON.parse(localStorage.getItem(key));rows.find(card=>card.id==='dup2').nextStep='Peer review';localStorage.setItem(key,JSON.stringify(rows));},key);
   await peer.close();await b('Review selected card').tap();await page.getByText(/saved card or calendar changed/).waitFor();assert.equal(await editor.count(),0);
   assert.equal((await stored()).find(c=>c.id==='dup2').nextStep,'Peer review');await page.reload();await ensureReady();
   await send('Set my Portfolio project next step to Draft slides');await choice.waitFor();await choice.getByRole('radio',{name:'Project 2: Portfolio project, 25 Jan 2027',exact:true}).tap();
  }
  await b('Review selected card').tap();await editor.waitFor();
  assert.equal(await f('Next step').inputValue(),'Draft slides');await editor.getByText('Current next step: '+(w===390?'Peer review':'Review'),{exact:true}).waitFor();
  assert.equal((await stored()).find(c=>c.id==='dup2').dueDate,'2027-01-25');
  await b('Save next step').tap();await t('Next: Draft slides').waitFor();
  assert.equal((await stored()).find(c=>c.id==='dup1').nextStep,'Draft');assert.equal((await stored()).find(c=>c.id==='dup2').nextStep,'Draft slides');
  await goChat();await open('Set project Software testing next step to Draft a case study.');
  assert.equal(await f('Next step').inputValue(),'Draft a case study.');assert.equal(await editor.getByRole('textbox').count(),1);
  assert.deepEqual((await stored()).find(c=>c.id==='project'),original);
  await f('Next step').fill('');await b('Save next step').tap();await editor.getByText(/Enter a next step of up to 200 characters/).waitFor();
  await b('Cancel').tap();assert.deepEqual((await stored()).find(c=>c.id==='project'),original);await goChat();await open('Set project Software testing next step to Draft a case study.');
  if(w===430){
   await page.clock.fastForward(16*60*60*1000);await t('The saved project or profile calendar changed. Cancel and open a fresh review. Nothing was saved.').waitFor();
   assert.equal(await b('Save next step').isEnabled(),false);assert.deepEqual((await stored()).find(c=>c.id==='project'),original);
   await b('Cancel').tap();await goChat();await open('Set project Software testing next step to Draft a case study.');
  }
  if(w===390){
   const peer=await ctx.newPage();await peer.goto(site+'#/cards');
   await peer.evaluate(key=>{const rows=JSON.parse(localStorage.getItem(key));rows.find(card=>card.id==='project').dueDate='2027-02-02';localStorage.setItem(key,JSON.stringify(rows));},key);
   await peer.close();await b('Save next step').tap();await page.getByText(/Saved cards or the review changed|The saved project.*changed/).first().waitFor();
   assert.deepEqual((await stored()).find(c=>c.id==='project'),{...original,dueDate:'2027-02-02'});
   await page.goto(site+'#/chat');await page.reload();await ensureReady();await open('Set project Software testing next step to Draft a case study.');
  }
  await f('Next step').fill('Review  the revised case study.');
  await editor.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/card-next-step-review-'+w+'.png'});
  await b('Save next step').tap();await t('Next: Review  the revised case study.').waitFor();
  const final=await stored();assert.equal(final.length,baseline.length);
  assert.deepEqual(final.find(c=>c.id==='project'),{...original,dueDate:w===390?'2027-02-02':original.dueDate,nextStep:'Review  the revised case study.'});
  assert.deepEqual(final.find(c=>c.id==='exam'),baseline.find(c=>c.id==='exam'));
  await goChat();await send('Set project Software testing next step to Review  the revised case study.');await t('That next step is already saved. Nothing changed.').waitFor();assert.deepEqual(await stored(),final);
  await open('Set exam Software testing next step to Practise MCQs');
  await b('Save next step').tap();await t('Next: Practise MCQs').waitFor();assert.deepEqual((await stored()).find(c=>c.id==='exam'),{...baseline.find(c=>c.id==='exam'),nextStep:'Practise MCQs'});
  const saved=await stored();await page.goto(site+'#/cards');await page.reload();await page.getByTestId('project-library-card-project').tap();await t('Next: Review  the revised case study.').waitFor();
  assert.deepEqual(await stored(),saved);
  if(w===430){
   await chat();await open('Set project Software testing next step to Another draft');
   const other={...user,id:'00000000-0000-4000-8000-000000000494',email:'other-project@example.invalid'};
   const otherAuth={...auth,user:other,access_token:'other-qa-test-only',refresh_token:'other-qa-no-refresh'};
   const otherKey='@lifequest/project-cards/v1/'+other.id,otherCard=card('other','Other owner project','2027-02-02','Private');
   currentUser=other;
   await page.evaluate(({otherAuth,otherKey,otherCard})=>{localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(otherAuth));localStorage.setItem(otherKey,JSON.stringify([otherCard]));},{otherAuth,otherKey,otherCard});
   await page.reload();await t('Other owner project').waitFor();assert.equal(await editor.count(),0);assert.equal(await t('Software testing').count(),0);
   assert.deepEqual(await stored(),saved);assert.deepEqual(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),otherKey),[otherCard]);
  }
  assert.deepEqual(taskLookups,[]);
  assert.deepEqual(writes,[]);assert.deepEqual(ai,[]);assert.deepEqual(errors,[]);
  console.log('Chat card next step '+w+'px: invalid/missing/closed, review guard, no auto save, explicit duplicate choice, cancel, exact only-step update, preserved learning path, peer/day stale guard, cold restore, exam/project separation, zero AI and business RPCs PASS');
 }catch(error){await page.screenshot({path:out+'/card-next-step-failure-'+w+'.png'}).catch(()=>{});console.error(await page.locator('body').innerText().catch(()=>''));throw error;}finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
