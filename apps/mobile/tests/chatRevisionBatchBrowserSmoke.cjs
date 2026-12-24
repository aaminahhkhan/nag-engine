const {cardSection}=require('./projectNavigation.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-recall-batch-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000841',today='2026-12-23',zone='Asia/Karachi',key='@lifequest/project-cards/v1/'+owner;
const user={id:owner,aud:'authenticated',role:'authenticated',email:'recall-batch@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
const auth={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const card=(id,title,kind='project',extra={})=>({id,title,kind,dueDate:'2027-01-30',nextStep:'Practice',progress:[],...extra});
const oldQuestion={id:'old-q',prompt:'Old question',answer:'Old answer',schedule:{stage:1,dueOn:'2027-01-01',lastReviewedOn:'2026-12-22'}};
const exam=card('exam','Software testing','exam',{progress:[{id:'note',date:today,note:'Earlier study'}],revisionQuestions:[oldQuestion],chapters:[{id:'regression',subject:'QA',title:'Regression',estimatedMinutes:45,difficulty:'medium',status:'learning'}]});
const baseline=[exam,card('dup1','Shared course','exam',{dueDate:'2027-01-15'}),card('dup2','Shared course','project',{dueDate:'2027-01-25'}),card('closed','Closed course','project',{completed:true})];
const text='Q: What is regression? | A: Rechecking existing behavior | Why: Changes can break code; Q: What is a boundary? | A: An edge of an input range; Q: Skip this question | A: Not selected';
const command='Add recall cards to Software testing: '+text;
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.LIFEQUEST_CHROMIUM_PATH||undefined});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'});
  const page=await ctx.newPage(),errors=[],writes=[],ai=[];let currentUser=user;
  try{
   page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(today+'T10:00:00+05:00')});
   await page.addInitScript(({auth,key,baseline})=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(auth));if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(baseline));},{auth,key,baseline});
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
     else if(/(uncomplete_occurrence|complete_occurrence|create_task|move_reviewed|adjust_trust|award|purchase|delete_task|create_chat_task_batch)/.test(action))writes.push(action);
    }else if(method==='PATCH'||method==='DELETE')writes.push(u.pathname);
    return route.fulfill({status:200,headers,json:data});
   });
   const b=name=>page.getByRole('button',{name,exact:true}),c=name=>page.getByRole('checkbox',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
   const editor=page.getByTestId('revision-batch-editor'),choice=page.getByTestId('chat-revision-card-choices');
   const send=async value=>{await f('Message X').fill(value);await b('Send message').tap();};
   const stored=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
   const ensureReady=async()=>{await f('Message X').waitFor();await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Draft recall cards').click({trial:true});await b('Close quick actions').tap();};
   const chat=async()=>{await page.goto(site+'#/chat');await ensureReady();};
   const goChat=async()=>{await b('Chat').tap();await ensureReady();};
   const open=async(cmd=command)=>{await send(cmd);await t('Recall cards from X').waitFor();};
   await chat();
   await send('Add recall cards to Software testing: Q: No answer');await page.getByText(/Use Q: question/).last().waitFor();
   for(const title of ['Testing','Unknown','Closed course']){await send('Add recall cards to '+title+': '+text);await page.getByText(/couldn’t find an active project or exam/).last().waitFor();}
   assert.deepEqual(await stored(),baseline);
   if(w===320){
    await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Draft recall cards').tap();
    assert.equal(await f('Message X').inputValue(),'Add recall cards to ');
    await send('Add: Keep this draft');await f('Draft task title').waitFor();await send(command);
    await t('Finish or close your current review first. Nothing changed.').waitFor();assert.equal(await f('Draft task title').inputValue(),'Keep this draft');await b('Discard draft').tap();
   }
   await open();assert.equal(await f('Recall card list').inputValue(),text);assert.deepEqual(await stored(),baseline);
   await b('Review recall cards').tap();await t('Answer: Rechecking existing behavior').waitFor();assert.deepEqual(await stored(),baseline);
   await b('Cancel recall card review').tap();await t('Recall card review closed. Nothing was saved.').waitFor();assert.deepEqual(await stored(),baseline);await goChat();
   const dup='Draft flashcards for Shared course: Q: A saved project question | A: A saved answer';
   await send(dup);await choice.waitFor();assert.equal(await choice.getByRole('radio').count(),2);assert.equal(await b('Review selected card').isEnabled(),false);
   await send('yes');await t('Choose or close the recall card review before starting another one. Nothing changed.').waitFor();
   const choose=()=>choice.getByRole('radio',{name:'Project 2: Shared course, 25 Jan 2027',exact:true}).tap();
   await choose();await choice.getByRole('heading',{name:'Which card did you mean?',exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/recall-choice-'+w+'.png'});
   if(w===390){
    const peer=await ctx.newPage();await peer.goto(site+'#/cards');await peer.evaluate(key=>{const rows=JSON.parse(localStorage.getItem(key));rows.find(card=>card.id==='dup2').nextStep='Peer edit';localStorage.setItem(key,JSON.stringify(rows));},key);await peer.close();
    await b('Review selected card').tap();await page.getByText(/saved card or calendar changed/).waitFor();assert.equal(await editor.count(),0);assert.equal((await stored()).find(row=>row.id==='dup2').nextStep,'Peer edit');
    await page.reload();await ensureReady();await send(dup);await choice.waitFor();await choose();
   }
   await b('Review selected card').tap();await t('Recall cards for Shared course').waitFor();assert.equal((await stored()).find(row=>row.id==='dup2').revisionQuestions,undefined);
   await b('Review recall cards').tap();await b('Save selected recall cards').tap();await t('Recall cards saved. Start a practice round whenever you like.').waitFor();
   const afterDup=await stored();assert.equal(afterDup.find(row=>row.id==='dup1').revisionQuestions,undefined);assert.equal(afterDup.find(row=>row.id==='dup2').revisionQuestions[0].prompt,'A saved project question');
   await goChat();await open();
   if(w===430){
    await page.clock.fastForward(16*60*60*1000);await t('The saved card or profile calendar changed. Close this review and start again.').waitFor();assert.equal(await b('Review recall cards').isEnabled(),false);
    assert.deepEqual(await stored(),afterDup);await b('Cancel recall card review').tap();await goChat();await open();
   }
   if(w===390){
    const peer=await ctx.newPage();await peer.goto(site+'#/cards');await peer.evaluate(key=>{const rows=JSON.parse(localStorage.getItem(key));rows.find(card=>card.id==='exam').nextStep='Updated in other tab';localStorage.setItem(key,JSON.stringify(rows));},key);await peer.close();
    await b('Review recall cards').tap();await b('Save selected recall cards').tap();await page.getByText(/Saved cards or the review changed/).waitFor();
    assert.deepEqual((await stored()).find(row=>row.id==='exam'),{...exam,nextStep:'Updated in other tab'});
    await page.goto(site+'#/chat');await page.reload();await ensureReady();await open();
   }
   await b('Review recall cards').tap();await c('Include Skip this question').tap();await page.getByRole('radio',{name:'Recall batch QA: Regression',exact:true}).tap();
   await b('Save selected recall cards').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/recall-review-'+w+'.png'});await b('Save selected recall cards').tap();
   await t('Recall cards saved. Start a practice round whenever you like.').waitFor();await t('Your recall cards').waitFor();await t('2 due · 3 total').waitFor();
   const after=(await stored()).find(row=>row.id==='exam');assert.equal(after.revisionQuestions.length,3);assert.deepEqual(after.revisionQuestions[0],oldQuestion);
   assert.deepEqual(after.revisionQuestions.slice(1).map(({id,...rest})=>rest),[{prompt:'What is regression?',answer:'Rechecking existing behavior',explanation:'Changes can break code',chapterId:'regression'},{prompt:'What is a boundary?',answer:'An edge of an input range',chapterId:'regression'}]);assert.deepEqual(after.progress,exam.progress);
   // Exercise the new cards through the actual existing recall and schedule engine.
   await b('Review due cards').tap();await t('What is regression?').waitFor();assert.equal(await t('Rechecking existing behavior').count(),0);await b('Reveal answer').tap();await t('Changes can break code').waitFor();await b('I remembered').tap();
   await t('What is a boundary?').waitFor();await b('Reveal answer').tap();await b('Practise again').tap();await t('1 of 2 recalled').waitFor();await b('Log revision result').tap();await b('Revision result saved').waitFor();
   const practised=(await stored()).find(row=>row.id==='exam');assert.deepEqual(practised.revisionQuestions[0],oldQuestion);assert.equal(practised.progress[0].revisionRound.answers.length,2);assert.equal(practised.revisionQuestions[1].schedule.stage,1);assert.equal(practised.revisionQuestions[2].schedule.stage,0);assert.deepEqual(practised.progress.slice(1),exam.progress);
   await b('Back to questions').tap();
   if(w===320){
    await cardSection(page,'Overview');await b('Log progress').tap();await f('Progress note').fill('Unsaved important note');
    assert.equal(await b('Add several recall cards').count(),0);assert.equal(await page.getByTestId('project-card-detail').isVisible(),false);assert.equal(await f('Progress note').inputValue(),'Unsaved important note');await b('Cancel note').tap();await cardSection(page,'Practice');if(await b('Open revision practice').isVisible())await b('Open revision practice').tap();
   }
   await b('Add several recall cards').tap();await t('Draft several recall cards').waitFor();
   await f('Recall card list').fill('Q: Unique draft | A: Good; Q: Old question | A: not a replacement');await b('Review recall cards').tap();await b('Save selected recall cards').tap();await page.getByText(/question or card ID is already saved/).waitFor();assert.deepEqual((await stored()).find(row=>row.id==='exam'),practised);
   await b('Back to recall card text').tap();await f('Recall card list').fill('Q: Manual recall | A: Explicit answer');await b('Review recall cards').tap();await b('Save selected recall cards').tap();
   await t('Recall cards saved. Start a practice round whenever you like.').waitFor();const final=await stored();assert.equal(final.find(row=>row.id==='exam').revisionQuestions.at(-1).prompt,'Manual recall');
   await page.reload();await t('Software testing').waitFor();assert.deepEqual(await stored(),final);
   if(w===430){
    await chat();await open();const other={...user,id:'00000000-0000-4000-8000-000000000842',email:'other@example.invalid'},otherAuth={...auth,user:other,access_token:'other-qa-test-only',refresh_token:'other-qa-no-refresh'},otherKey='@lifequest/project-cards/v1/'+other.id,otherCard=card('other','Other project');
    currentUser=other;await page.evaluate(({otherAuth,otherKey,otherCard})=>{localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(otherAuth));localStorage.setItem(otherKey,JSON.stringify([otherCard]));},{otherAuth,otherKey,otherCard});
    await page.reload();await t('Other project').waitFor();assert.equal(await editor.count(),0);assert.equal(await t('Software testing').count(),0);assert.deepEqual(await stored(),final);
   }
   assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(ai,[]);
   console.log(w+'px recall batches: exact Chat and manual editor, cancellation, selection, optional chapter, duplicate and stale refusal, actual recall schedules, reload, isolation, no model or reward PASS');
  }catch(error){console.error('Recall batch '+w+'px:',await page.locator('body').innerText().catch(()=>''));throw error;}
  finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
