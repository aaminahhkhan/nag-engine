const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-chat-learning-roadmap-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000496',today='2026-12-23',zone='Asia/Karachi',key='@lifequest/project-cards/v1/'+owner;
const user={id:owner,aud:'authenticated',role:'authenticated',email:'chat-roadmap@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
const auth={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const project=(id,title,dueDate,nextStep,extra={})=>({id,title,kind:'project',dueDate,nextStep,progress:[],...extra});
const original=project('course','Kotlin course','2027-01-30','Practice',{progress:[{id:'note',date:today,note:'Already learned'}],learningPath:[{id:'existing',kind:'skill',title:'Basics',minutes:null,prerequisites:[],completedOn:today},{id:'waiting',kind:'practice',title:'Existing exercise',minutes:25,prerequisites:['existing']}]});
const baseline=[original,project('dup1','Web project','2027-01-15','CSS'),project('dup2','Web project','2027-01-25','Testing'),project('closed','Closed project','','',{completed:true}),project('exam','Exam only','','',{kind:'exam'})];
const draft='Lesson: Collections for 25 min; Practice: Build a list; Milestone: Ship demo';
const command='Add learning steps to Kotlin course: '+draft;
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
     else if(/(uncomplete_occurrence|complete_occurrence|create_task|move_reviewed|adjust_trust|award|purchase|delete_task)/.test(action))writes.push(action);
    }else if(method==='PATCH'||method==='DELETE')writes.push(u.pathname);
    return route.fulfill({status:200,headers,json:data});
   });
   const b=name=>page.getByRole('button',{name,exact:true}),c=name=>page.getByRole('checkbox',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
   const choice=page.getByTestId('chat-learning-roadmap-choices'),editor=page.getByTestId('learning-roadmap-editor');
   const send=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
   const stored=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
   const ensureReady=async()=>{await f('Message X').waitFor();await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Draft learning roadmap').click({trial:true});await b('Close quick actions').tap();};
   const chat=async()=>{await page.goto(site+'#/chat');await ensureReady();};
   const goChat=async()=>{await b('Chat').tap();await ensureReady();};
   const open=async(cmd=command)=>{await send(cmd);await t('Learning roadmap from X').waitFor();};
   await chat();
   await send('Add learning steps to Kotlin course: Read stuff');await page.getByText(/Write two to eight steps/).waitFor();
   for(const title of ['Kotlin','Unknown','Closed project','Exam only']){await send('Add learning steps to '+title+': '+draft);await page.getByText(/couldn’t find an active project with that exact name/).last().waitFor();}
   assert.deepEqual(await stored(),baseline);
   if(w===320){
    await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Draft learning roadmap').tap();
    assert.equal(await f('Message X').inputValue(),'Add learning steps to ');assert.deepEqual(await stored(),baseline);
    await send('Add: Keep this draft');await f('Draft task title').waitFor();await send(command);
    await t('Finish or close your current review first. Nothing changed.').waitFor();assert.equal(await f('Draft task title').inputValue(),'Keep this draft');await b('Discard draft').tap();
   }
   await open();assert.equal(await f('Learning roadmap text').inputValue(),draft);assert.deepEqual(await stored(),baseline);
   await b('Review learning steps').tap();await t('Review learning roadmap').waitFor();assert.deepEqual(await stored(),baseline);
   await b('Cancel learning roadmap').tap();await t('Roadmap closed. Nothing was saved.').waitFor();assert.deepEqual(await stored(),baseline);await goChat();
   const dupCommand='Add learning steps to Web project: Skill: HTML; Practice: Build a page';
   await send(dupCommand);await choice.waitFor();assert.equal(await choice.getByRole('radio').count(),2);assert.equal(await b('Review selected project').isEnabled(),false);
   await send('yes');await t('Choose or close the project review before starting another one. Nothing changed.').waitFor();assert.deepEqual(await stored(),baseline);
   await choice.getByRole('radio',{name:'Project 2: Web project, 25 Jan 2027',exact:true}).tap();
   await choice.getByRole('heading',{name:'Which project did you mean?',exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/roadmap-choice-'+w+'.png'});
   if(w===390){
    const peer=await ctx.newPage();await peer.goto(site+'#/cards');await peer.evaluate(key=>{const rows=JSON.parse(localStorage.getItem(key));rows.find(card=>card.id==='dup2').nextStep='Peer edit';localStorage.setItem(key,JSON.stringify(rows));},key);await peer.close();
    await b('Review selected project').tap();await page.getByText(/saved project or calendar changed/).waitFor();assert.equal(await editor.count(),0);
    assert.equal((await stored()).find(row=>row.id==='dup2').nextStep,'Peer edit');await page.reload();await ensureReady();await send(dupCommand);await choice.waitFor();
    await choice.getByRole('radio',{name:'Project 2: Web project, 25 Jan 2027',exact:true}).tap();
   }
   await b('Review selected project').tap();await t('Learning roadmap for Web project').waitFor();
   assert.equal(await f('Learning roadmap text').inputValue(),'Skill: HTML; Practice: Build a page');
   assert.equal((await stored()).find(row=>row.id==='dup2').learningPath,undefined);
   await b('Review learning steps').tap();await b('Save selected learning steps').tap();await t('Learning roadmap saved. No tasks or rewards were added.').waitFor();
   const afterDup=await stored();assert.equal(afterDup.find(row=>row.id==='dup1').learningPath,undefined);
   assert.deepEqual(afterDup.find(row=>row.id==='dup2').learningPath.map(row=>row.title),['HTML','Build a page']);
   await goChat();await open();
   if(w===430){
    // The Chat seed keeps its original profile day even before the text is reviewed.
    await page.clock.fastForward(16*60*60*1000);await t('The saved path or profile calendar changed. Close this review and start again.').waitFor();
    assert.equal(await b('Review learning steps').isEnabled(),false);assert.deepEqual(await stored(),afterDup);
    await b('Cancel learning roadmap').tap();await goChat();await open();
   }
   if(w===390){
    // Storage changes after the Chat handoff cannot be overwritten at confirmation.
    const peer=await ctx.newPage();await peer.goto(site+'#/cards');await peer.evaluate(key=>{const rows=JSON.parse(localStorage.getItem(key));rows.find(card=>card.id==='course').nextStep='Updated in other tab';localStorage.setItem(key,JSON.stringify(rows));},key);await peer.close();
    await b('Review learning steps').tap();await b('Save selected learning steps').tap();await page.getByText(/Saved cards or the review changed/).waitFor();
    assert.deepEqual((await stored()).find(row=>row.id==='course'),{...original,nextStep:'Updated in other tab'});
    await page.goto(site+'#/chat');await page.reload();await ensureReady();await open();
   }
   await b('Review learning steps').tap();await c('Include Build a list').tap();await c('Require each selected step in order').tap();await t('Requires Collections').waitFor();
   await b('Save selected learning steps').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/roadmap-chat-review-'+w+'.png'});
   await b('Save selected learning steps').tap();await t('Learning roadmap saved. No tasks or rewards were added.').waitFor();
   const final=await stored(),course=final.find(row=>row.id==='course'),path=course.learningPath;assert.deepEqual(path.slice(0,2),original.learningPath);assert.equal(path.length,4);
   assert.equal(path[2].title,'Collections');assert.equal(path[2].minutes,25);assert.deepEqual(path[2].prerequisites,[]);assert.equal(path[3].title,'Ship demo');assert.equal(path[3].minutes,null);assert.deepEqual(path[3].prerequisites,[path[2].id]);
   assert(!path[2].completedOn&&!path[3].completedOn);assert.deepEqual(course.progress,original.progress);assert.equal(final.length,baseline.length);
   await t('Collections').waitFor();await t('Ship demo').waitFor();assert.equal(await b('Complete learning: Ship demo').isEnabled(),false);
   await page.reload();await t('Kotlin course').waitFor();assert.deepEqual(await stored(),final);
   if(w===430){
    await chat();await open();assert.equal(await f('Learning roadmap text').inputValue(),draft);
    const other={...user,id:'00000000-0000-4000-8000-000000000497',email:'other@example.invalid'},otherAuth={...auth,user:other,access_token:'other-qa-test-only',refresh_token:'other-qa-no-refresh'},otherKey='@lifequest/project-cards/v1/'+other.id,otherCard=project('other','Other project','','Private');
    currentUser=other;await page.evaluate(({otherAuth,otherKey,otherCard})=>{localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(otherAuth));localStorage.setItem(otherKey,JSON.stringify([otherCard]));},{otherAuth,otherKey,otherCard});
    await page.reload();await t('Other project').waitFor();assert.equal(await editor.count(),0);assert.equal(await t('Kotlin course').count(),0);
    assert.deepEqual(await stored(),final);assert.deepEqual(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),otherKey),[otherCard]);
   }
   assert.deepEqual(writes,[]);assert.deepEqual(ai,[]);assert.deepEqual(errors,[]);
   console.log('Chat learning roadmap '+w+'px: exact existing project, typed prefill, duplicate choice, no auto-save, preserved drafts/history, selected chain, stale peer/day/account refusal and cold restore PASS');
  }catch(error){await page.screenshot({path:out+'/roadmap-chat-failure-'+w+'.png'}).catch(()=>{});console.error(await page.locator('body').innerText().catch(()=>''));throw error;}finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
