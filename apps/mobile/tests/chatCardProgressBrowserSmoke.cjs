const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-chat-card-progress-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000493',today='2026-12-23',zone='Asia/Karachi';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'project-chat@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'};
const auth={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const key='@lifequest/project-cards/v1/'+owner;
const card=(id,title,dueDate,nextStep,extra={})=>({id,title,kind:'project',dueDate,nextStep,progress:[],...extra});
const original=card('project','Software testing','2027-02-01','  Project task  ',{progress:[{id:'p',date:today,note:'Read'}],learningPath:[{id:'existing',kind:'skill',title:'Basics',minutes:null,prerequisites:[],completedOn:today},{id:'waiting',kind:'practice',title:'Existing exercise',minutes:25,prerequisites:['existing']}]});
const baseline=[original,card('dup1','Portfolio','2027-01-15','Draft'),card('dup2','Portfolio project','2027-01-25','Review'),card('undated','Network basics','','Review'),card('closed','Closed project','2027-01-25','',{completed:true}),card('exam','Software testing','2027-02-03','Exam task',{kind:'exam'}),card('filedup1','Notes duplicate','2027-01-17','Draft'),card('filedup2','Notes duplicate','2027-01-19','Review')];
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.LIFEQUEST_CHROMIUM_PATH||undefined});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],writes=[],ai=[],taskLookups=[];
 let currentUser=user,holdProfile=false,releaseProfile;
 const profileGate=new Promise(resolve=>{releaseProfile=resolve});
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
   if(u.pathname.endsWith('/rest/v1/profiles')){if(holdProfile)await profileGate;data={user_id:currentUser.id,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};}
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
  const choice=page.getByTestId('chat-card-progress-choices'),editor=page.getByTestId('chat-card-progress-review');
  const send=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
  const stored=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
  const ensureReady=async()=>{await f('Message X').waitFor();await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();
   await b('Log card progress').click({trial:true});await b('Close quick actions').tap();};
  const chat=async()=>{await page.goto(site+'#/chat');await ensureReady();};
  const open=async command=>{await send(command);await editor.waitFor();await editor.getByRole('heading',{name:'Review progress note from Chat'}).waitFor();};
  const goChat=async()=>{await b('Chat').tap();await ensureReady();};
  const note='Finished the report outline.';
  await chat();
  await send('Log progress for project: Review');await page.getByText(/Tell me the saved project or exam and your note/).waitFor();
  await send('Log progress for project nonexistent: Review');await page.getByText(/couldn’t find an active project with that exact name/).waitFor();
  await send('Log progress for project Closed project: Review');await page.getByText(/couldn’t find an active project with that exact name/).last().waitFor();
  assert.deepEqual(await stored(),baseline);
  await send('Review a text file for project Notes duplicate');
  const fileChoice=page.getByTestId('chat-card-file-choices');
  await fileChoice.waitFor();assert.equal(await b('Review selected card').isDisabled(),true);
  await fileChoice.getByRole('radio',{name:/Project 2: Notes duplicate/}).tap();await b('Review selected card').tap();
  await page.getByRole('heading',{name:'Review file for saved card',exact:true}).waitFor();
  await page.getByRole('heading',{name:'Review a local text file',exact:true}).waitFor();
  assert.equal(await b('Save progress').count(),0);assert.deepEqual(await stored(),baseline);
  await b('Cancel file review').tap();await b('Cancel note').tap();await goChat();
  assert.deepEqual(await stored(),baseline);
  if(w===320){
   await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Log card progress').tap();
   assert.equal(await f('Message X').inputValue(),'Log progress for project ');
   await send('Add: Keep this draft');await f('Draft task title').waitFor();
   await send('Log progress for project Software testing: '+note);await t('Finish or close your current review first. Nothing changed.').waitFor();
   assert.equal(await f('Draft task title').inputValue(),'Keep this draft');await b('Discard draft').tap();
  }
  await open('Log progress for project Network basics: Read the notes');
  assert.equal(await f('Progress note').inputValue(),'Read the notes');await editor.getByText('Network basics',{exact:true}).waitFor();
  assert.deepEqual(await stored(),baseline);await b('Cancel note').tap();assert.deepEqual(await stored(),baseline);await goChat();
  await send('Log progress on my Portfolio project: Drafted slides');await choice.waitFor();
  assert.equal(await choice.getByRole('radio').count(),2);assert.equal(await b('Review selected card').isEnabled(),false);
  await send('yes');await t('Choose or close the card review before starting another one. Nothing changed.').waitFor();assert.deepEqual(await stored(),baseline);
  await choice.getByRole('radio',{name:'Project 2: Portfolio project, 25 Jan 2027',exact:true}).tap();
  if(w===390){
   const peer=await ctx.newPage();await peer.goto(site+'#/cards');
   await peer.evaluate(key=>{const rows=JSON.parse(localStorage.getItem(key));rows.find(card=>card.id==='dup2').nextStep='Peer review';localStorage.setItem(key,JSON.stringify(rows));},key);
   await peer.close();await b('Review selected card').tap();await page.getByText(/saved card or calendar changed/).waitFor();assert.equal(await editor.count(),0);
   assert.equal((await stored()).find(c=>c.id==='dup2').nextStep,'Peer review');await page.reload();await ensureReady();
   await send('Log progress on my Portfolio project: Drafted slides');await choice.waitFor();await choice.getByRole('radio',{name:'Project 2: Portfolio project, 25 Jan 2027',exact:true}).tap();
  }
  await b('Review selected card').tap();await editor.waitFor();
  assert.equal(await f('Progress note').inputValue(),'Drafted slides');assert.equal((await stored()).find(c=>c.id==='dup2').progress.length,0);
  await b('Save progress').tap();await t('Progress note saved for 23 Dec 2026. No tasks or rewards changed.').waitFor();await editor.waitFor({state:'detached'});await t('Drafted slides').waitFor();
  const afterDup=await stored();
  assert.equal(afterDup.find(c=>c.id==='dup1').progress.length,0);assert.equal(afterDup.find(c=>c.id==='dup2').progress.length,1);
  assert.equal(afterDup.find(c=>c.id==='dup2').progress[0].date,today);assert.equal(afterDup.find(c=>c.id==='dup2').progress[0].note,'Drafted slides');
  await goChat();await send('Log progress for project Software testing: Read');await t('That progress note is already saved for today. Nothing changed.').waitFor();
  assert.deepEqual(await stored(),afterDup);
  await open('Log progress for project Software testing: '+note);
  assert.equal(await f('Progress note').inputValue(),note);assert.equal(await editor.getByRole('textbox').count(),1);
  assert.deepEqual((await stored()).find(c=>c.id==='project'),original);
  await f('Progress note').fill('');assert.equal(await b('Save progress').isEnabled(),false);
  await f('Progress note').fill(' Read ');await b('Save progress').tap();await t('This progress note is already saved for today.').waitFor();assert.deepEqual(await stored(),afterDup);
  await b('Cancel note').tap();assert.deepEqual(await stored(),afterDup);await goChat();await open('Log progress for project Software testing: '+note);
  if(w===430){
   await page.clock.fastForward(16*60*60*1000);await t('The saved card or profile calendar changed. Cancel and open a fresh review. Nothing was saved.').waitFor();
   assert.equal(await b('Save progress').isEnabled(),false);assert.deepEqual((await stored()).find(c=>c.id==='project'),original);
   await b('Cancel note').tap();await goChat();await open('Log progress for project Software testing: '+note);
  }
  if(w===390){
   const peer=await ctx.newPage();await peer.goto(site+'#/cards');
   await peer.evaluate(key=>{const rows=JSON.parse(localStorage.getItem(key));rows.find(card=>card.id==='project').dueDate='2027-02-02';localStorage.setItem(key,JSON.stringify(rows));},key);
   await peer.close();await b('Save progress').tap();await page.getByText(/Saved cards or the review changed|The saved card.*changed/).first().waitFor();
   assert.deepEqual((await stored()).find(c=>c.id==='project'),{...original,dueDate:'2027-02-02'});
   await page.goto(site+'#/chat');await page.reload();await ensureReady();await open('Log progress for project Software testing: '+note);
  }
  const authored=`Revised  case study outline.
Next discussion: testing scope.`;
  await f('Progress note').fill(authored);
  await editor.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/card-progress-review-'+w+'.png'});
  await b('Save progress').tap();await page.getByText(/Progress note saved for /).waitFor();await t(authored).waitFor();
  assert.equal(await page.getByRole('tab',{name:'Card records',exact:true}).getAttribute('aria-selected'),'true');
  const final=await stored(),savedProject=final.find(c=>c.id==='project'),entry=savedProject.progress[0];
  assert.equal(final.length,baseline.length);assert.ok(entry.id);assert.equal(entry.note,authored);assert.equal(entry.date,w===430?'2026-12-24':today);
  assert.deepEqual(savedProject,{...original,dueDate:w===390?'2027-02-02':original.dueDate,progress:[entry,...original.progress]});
  assert.deepEqual(final.find(c=>c.id==='exam'),baseline.find(c=>c.id==='exam'));assert.equal(final.find(c=>c.id==='dup2').progress.length,1);
  await t(authored).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/card-progress-saved-'+w+'.png'});
  await goChat();await send('Show project Software testing');
  await b('Saved history for Software testing, card 1').tap();
  await page.getByText(/Most recent: .*Revised\s+case study outline/).waitFor();await b('Close card overview').tap();
  const repeatReply=t('That progress note is already saved for today. Nothing changed.'),priorRepeats=await repeatReply.count();
  await send('Log progress for project Software testing: '+authored);await repeatReply.nth(priorRepeats).waitFor();assert.equal(await repeatReply.count(),priorRepeats+1);assert.equal(await editor.count(),0);assert.deepEqual(await stored(),final);
  await open('Log progress for exam Software testing: Practised MCQs');
  await b('Save progress').tap();await page.getByText(/Progress note saved for /).waitFor();await editor.waitFor({state:'detached'});await t('Practised MCQs').waitFor();const examSaved=await stored(),examEntry=examSaved.find(c=>c.id==='exam').progress[0];
  assert.equal(examEntry.note,'Practised MCQs');assert.deepEqual(examSaved.find(c=>c.id==='exam'),{...baseline.find(c=>c.id==='exam'),progress:[examEntry]});
  assert.deepEqual(examSaved.find(c=>c.id==='project'),savedProject);
  await page.goto(site+'#/cards');if(w===390)holdProfile=true;await page.reload();
  const exactProject=page.getByTestId('project-library-card-project');
  if(w===390){
   try{await exactProject.waitFor();assert(await exactProject.isDisabled(),'Rows must not respond during profile/calendar layout hydration');await t('Preparing saved cards…').waitFor();await page.screenshot({path:out+'/card-library-hydrating-'+w+'.png'});}
   finally{holdProfile=false;releaseProfile();}
  }
  await exactProject.tap();await page.getByTestId('project-card-detail').filter({hasText:'Software testing'}).waitFor();
  await page.getByTestId('project-card-detail').getByText('Project',{exact:true}).waitFor();
  await page.getByRole('tab',{name:'Card records',exact:true}).tap();await t(authored).waitFor();assert.deepEqual(await stored(),examSaved);await t(authored).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/card-exact-reload-'+w+'.png'});
  // Existing manual path remains real and can add a separate note.
  await page.getByRole('tab',{name:'Card overview',exact:true}).tap();await b('Log progress').tap();await page.getByTestId('project-progress-editor').waitFor();
  await f('Progress note').fill('Manual follow-up');await b('Save progress').tap();await page.getByText(/Progress note saved for /).waitFor();await page.getByTestId('project-progress-editor').waitFor({state:'detached'});await t('Manual follow-up').waitFor();
  const saved=await stored(),manual=saved.find(c=>c.id==='project').progress[0];
  assert.deepEqual(saved.find(c=>c.id==='project'),{...savedProject,progress:[manual,...savedProject.progress]});assert.equal(manual.note,'Manual follow-up');
  // Retrospective study uses the same exact-card selector (including
  // duplicate names) and does not write until its ordinary editor confirms.
  await chat();
  await send('I studied 40 minutes for project Notes duplicate yesterday - Private duplicate study');
  await choice.waitFor();assert.equal(await choice.getByRole('radio').count(),2);
  assert.equal(await b('Review selected card').isDisabled(),true);
  await send('yes');await t('Choose or close the card review before starting another one. Nothing changed.').last().waitFor();
  assert.deepEqual(await stored(),saved);
  await choice.getByRole('radio',{name:'Project 2: Notes duplicate, 19 Jan 2027',exact:true}).tap();
  await choice.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/reported-study-choice-'+w+'.png'});
  await b('Review selected card').tap();
  const studyEditor=page.getByTestId('project-progress-editor');await studyEditor.waitFor();
  assert.equal(await f('Self-reported study minutes').inputValue(),'40');
  assert.equal(await f('Date studied').inputValue(),w===430?'2026-12-23':'2026-12-22');
  await f('Date studied').fill('2027-03-01');assert.equal(await b('Save self-reported study').isDisabled(),true);
  await f('Date studied').fill('2026-12-20');assert.equal(await b('Save self-reported study').isEnabled(),true);
  await b('Cancel study log').tap();assert.deepEqual(await stored(),saved);await goChat();
  if(w===430){
   await chat();await open('Log progress for project Software testing: Another draft');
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
  console.log('Chat card progress '+w+'px: invalid/missing/closed, review guard, no auto save, explicit duplicate choice, cancel, exact dated note and duplicate refusal, preserved learning path, peer/day stale guard, cold restore, exam/project separation, zero AI and business RPCs PASS');
 }catch(error){await page.screenshot({path:out+'/card-progress-failure-'+w+'.png'}).catch(()=>{});console.error(await page.locator('body').innerText().catch(()=>''));throw error;}finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
