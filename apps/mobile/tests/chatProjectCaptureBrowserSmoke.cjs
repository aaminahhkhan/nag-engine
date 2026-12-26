const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-project-capture-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000876',today='2026-12-24',zone='Asia/Karachi',key='@lifequest/project-cards/v1/'+owner;
const user={id:owner,aud:'authenticated',role:'authenticated',email:'project-capture@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
const auth={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const card=(id,title,kind='exam',extra={})=>({id,title,kind,dueDate:'',nextStep:'Read notes',progress:[],...extra});
const baseline=[card('existing','Existing project','project',{dueDate:'2027-01-15',progress:[{id:'note',date:today,note:'Started'}]}),card('done','Finished work','project',{completed:true}),card('exam','Software testing','exam'),card('d1','Shared project','project'),card('d2',' Shared  project ','project')];
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.LIFEQUEST_CHROMIUM_PATH||undefined});
 try{for(const[w,h]of(process.env.LIFEQUEST_QA_WIDTH?[[+process.env.LIFEQUEST_QA_WIDTH,+process.env.LIFEQUEST_QA_HEIGHT]]:[[320,700],[390,844],[430,900]])){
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

   const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
   const review=page.getByRole('heading',{name:'Review what’s on your plate',exact:true}),save=b('Save selected cards'),discard=b('Discard review');
   const stored=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
   const send=async value=>{await f('Message X').fill(value);await b('Send message').tap()};
   const radio=name=>page.getByRole('radio',{name,exact:true});
   await page.goto(site+'#/chat');await f('Message X').waitFor();
   await send('Add project: Portfolio update due tomorrow; next: Draft a case study');
   await review.waitFor();
   assert.equal(await f('Card title 1').inputValue(),'Portfolio update');
   assert.equal(await f('Exact project date').inputValue(),'2026-12-25');
   assert.equal(await f('Project next step').inputValue(),'Draft a case study');
   assert.deepEqual(await stored(),baseline);
   await send('yes');await t('Tap Save selected cards when you’re happy with the details. I haven’t saved anything yet.').waitFor();assert.deepEqual(await stored(),baseline);
   await f('Project next step').fill('Draft two case studies');await f('Exact project date').fill('2026-12-30');
   await page.screenshot({path:out+'/project-review-'+w+'.png'});
   // Hold the real same-document Web Lock. This deliberately spans React's
   // saving-state render before the guarded transaction can commit; a global
   // "not ready while saving" predicate previously rejected its own write.
   await page.evaluate(key=>new Promise(acquired=>{void navigator.locks.request('lifequest:'+key,()=>new Promise(release=>{window.releaseCardSaveLock=release;acquired();}));}),key);
   await save.tap();await b('Saving…').waitFor();assert.equal(await b('Saving…').isEnabled(),false);
   assert.equal(await t('Opening your cards…').count(),0,'An in-flight write must not invalidate the loaded snapshot');
   assert.deepEqual(await stored(),baseline);
   await page.evaluate(()=>{window.releaseCardSaveLock();delete window.releaseCardSaveLock;});
   await t('Saved 1 new card. No tasks moved or reminders were scheduled.').last().waitFor();await review.waitFor({state:'hidden'});
   await page.waitForFunction(()=>{const feed=document.querySelector('[data-testid="chat-conversation-feed"]');if(!feed)return false;const text=[...feed.querySelectorAll('div')].find(el=>el.childElementCount===0&&el.textContent==='Saved 1 new card. No tasks moved or reminders were scheduled.');if(!text)return false;const f=feed.getBoundingClientRect(),r=text.getBoundingClientRect();return r.top>=f.top-1&&r.bottom<=f.bottom+1&&r.height>0&&feed.scrollHeight-feed.clientHeight-feed.scrollTop<10;});
   let rows=await stored();assert.equal(rows.length,baseline.length+1);assert.deepEqual(rows.slice(0,baseline.length),baseline);
   assert.deepEqual(Object.fromEntries(Object.entries(rows.find(c=>c.title==='Portfolio update')).filter(([key])=>key!=='id')),{title:'Portfolio update',kind:'project',dueDate:'2026-12-30',nextStep:'Draft two case studies',progress:[]});
   await send('My Mobile app project is due next Thursday');await review.waitFor();
   await radio('Use 2026-12-31').waitFor();await radio('Use 2027-01-07').waitFor();
   assert.equal(await f('Exact project date').inputValue(),'');
   await save.tap();await t('Choose an exact date or explicitly leave it unknown.').waitFor();
   await radio('Use 2027-01-07').tap();assert.equal(await f('Exact project date').inputValue(),'2027-01-07');await save.tap();await review.waitFor({state:'hidden'});
   assert.equal((await stored()).find(c=>c.title==='Mobile app project').dueDate,'2027-01-07');
   // The real Quick actions entry also drafts rather than sends.
   await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Draft a project').tap();assert.equal(await f('Message X').inputValue(),'Add project: ');assert.equal(await review.count(),0);
   await send('Add goal: Learn Kotlin');await review.waitFor();assert.equal(await f('Exact project date').inputValue(),'');
   await f('Project next step').fill('Read collections');await f('Exact project date').fill('2026-12-23');await save.tap();await t('Choose today or a future date for this project.').waitFor();assert.equal((await stored()).some(c=>c.title==='Learn Kotlin'),false);await f('Exact project date').fill('');await save.tap();await review.waitFor({state:'hidden'});
   assert.equal((await stored()).find(c=>c.title==='Learn Kotlin').nextStep,'Read collections');
   await send('Add project: Uncertain design due this Thursday');await review.waitFor();await radio('Leave date unknown').tap();await save.tap();await review.waitFor({state:'hidden'});
   assert.equal((await stored()).find(c=>c.title==='Uncertain design').dueDate,'');
   const before=await stored();
   for(const [msg,match] of [['Add project: Existing project due tomorrow',/I already have a project card named/],['Add project: Existing due tomorrow',/I already have a project card named/],['I have a project due tomorrow',/Tell me the project name/],['Add project: Finished work',/I already have a project card named/],['Add project: Shared project',/I found more than one project/],['Add project: Impossible due 2026-02-31',/Tell me the project name/],['Add project: Overdue due 2026-12-23',/Tell me the project name/],['Add project: Vague due sometime next month',/Tell me the project name/]]){
    await send(msg);await page.getByText(match).last().waitFor();assert.equal(await review.count(),0);assert.deepEqual(await stored(),before);
   }
   await send('Add project: Temporary name');await review.waitFor();await f('Card title 1').fill('Existing');await save.tap();await review.waitFor({state:'hidden'});
   await page.getByText(/I left matching cards unchanged/).last().waitFor();assert.deepEqual(await stored(),before);
   await send('Add project: Software testing due January 20, 2027');await review.waitFor();await save.tap();await review.waitFor({state:'hidden'});
   assert.equal((await stored()).filter(c=>c.title==='Software testing').length,2,'Exam and project stay different card kinds');
   await send('Add project: Never save; next: Leave this alone');await review.waitFor();await discard.tap();await review.waitFor({state:'hidden'});assert.equal((await stored()).some(c=>c.title==='Never save'),false);
   // Existing teaching capture also lets the user give each card its real
   // deadline and next step, without making any Agenda tasks automatically.
   await send('I need to draft tests for Grade 9 and 10th');await review.waitFor();
   assert.equal(await page.getByRole('checkbox',{name:/^Include Grade/}).count(),2);
   await f('Exact project date 1').fill('2027-01-02');await f('Project next step 1').fill('Select chapter 1 questions');
   await page.getByRole('checkbox',{name:/^Include Grade 10/}).tap();await save.tap();await review.waitFor({state:'hidden'});
   let teaching=(await stored()).find(c=>c.title.startsWith('Grade 9:'));assert(teaching&&teaching.dueDate==='2027-01-02'&&teaching.nextStep==='Select chapter 1 questions');
   assert.equal((await stored()).some(c=>c.title.startsWith('Grade 10:')),false);
   if(w===390){
    await send('Add project: Stale project due tomorrow');await review.waitFor();
    const peer=await ctx.newPage();await peer.goto(site+'#/cards');await peer.evaluate(k=>{const rows=JSON.parse(localStorage.getItem(k));rows[0].nextStep='Peer edit';localStorage.setItem(k,JSON.stringify(rows));},key);await peer.close();
    await save.tap();await page.getByText(/Could not save the cards|saved cards or profile calendar changed/).waitFor();assert.equal((await stored()).some(c=>c.title==='Stale project'),false);assert.equal((await stored())[0].nextStep,'Peer edit');
    await discard.tap();await page.reload();await f('Message X').waitFor();
   }
   if(w===430){
    await send('Add project: Rollover project due tomorrow');await review.waitFor();await page.clock.fastForward(16*60*60*1000);await save.tap();await page.getByText(/saved cards or profile calendar changed/).waitFor();assert.equal((await stored()).some(c=>c.title==='Rollover project'),false);await discard.tap();
   }
   await page.goto(site+'#/cards');await page.getByRole('button',{name:'Open card: Portfolio update',exact:true}).waitFor();
   await page.getByRole('button',{name:'Open card: Portfolio update',exact:true}).tap();await page.getByText('Next: Draft two case studies',{exact:true}).waitFor();
   assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(ai,[]);
   console.log(w+'px project/goal chat capture: actual held save lock, review, ambiguity, title/date/next-step editing, duplicate and invalid refusal, teaching selection, stale peer/day and no model/tasks/rewards PASS');
  }catch(error){console.error('Project capture '+w+'px:',await page.locator('body').innerText().catch(()=>''));await page.screenshot({path:out+'/project-failure-'+w+'.png'}).catch(()=>{});throw error;}
  finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
