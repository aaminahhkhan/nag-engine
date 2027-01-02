const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-chat-syllabus-shots';
fs.mkdirSync(out,{recursive:true});
const A='00000000-0000-4000-8000-000000000381',B='00000000-0000-4000-8000-000000000382',today='2026-12-23';
const authKey='sb-lifequest-demo-auth-token',cardsKey=id=>'@lifequest/project-cards/v1/'+id,reviewKey=id=>'@lifequest/chat-syllabus-review/v1/'+id;
const user=id=>({id,aud:'authenticated',role:'authenticated',email:'syllabus-'+id.slice(-1)+'@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'});
const session=id=>({access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:user(id)});
const seed=[{id:'exam-one',kind:'exam',title:'January exam',dueDate:'2027-01-20',nextStep:'',progress:[]},{id:'exam-two',kind:'exam',title:'January exam',dueDate:'2027-01-29',nextStep:'',progress:[]},{id:'other-exam',kind:'exam',title:'Other exam',dueDate:'2027-02-15',nextStep:'',progress:[],chapters:[{id:'existing',subject:'Testing',title:'Regression',estimatedMinutes:25,difficulty:'medium',status:'learning'}]}];
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const [w,h]of[[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'});
  try{
   const page=await ctx.newPage(),errors=[],mutations=[];
   let owner=A;page.on('pageerror',e=>errors.push(e.message));
   await page.clock.install({time:new Date(today+'T12:00:00+05:00')});
   await page.addInitScript(({authKey,s,k,seed})=>{
    if(!localStorage.getItem(authKey))localStorage.setItem(authKey,JSON.stringify(s));
    if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(seed));
   },{authKey,s:session(A),k:cardsKey(A),seed});
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(method==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user(owner);
    if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:owner===A?'Nora':'Other user',gender:'unset',timezone:'Asia/Karachi',onboarded_at:today+'T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
     if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
     if(/(award|complete_occurrence|create_task|create_reviewed_task|chat_task_batch|purchase|reward|promise_result)/.test(action))mutations.push(action);
    }
    return route.fulfill({status:200,headers,json:data});
   });
   const btn=name=>page.getByRole('button',{name,exact:true}),msg=page.getByRole('textbox',{name:'Message X',exact:true});
   const panel=page.getByTestId('chat-syllabus-review'),b=name=>panel.getByRole('button',{name,exact:true}),f=name=>panel.getByRole('textbox',{name,exact:true});
   const send=async text=>{await msg.fill(text);await btn('Send message').tap()};
   const go=async r=>{await page.goto(site+'#/'+r);await page.reload()};
   const cards=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),cardsKey(A));
   const recovery=()=>page.evaluate(k=>localStorage.getItem(k),reviewKey(A));
   await go('chat');await page.getByRole('button',{name:'Quick actions',exact:true}).tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await btn('Draft exam chapters').waitFor();
   await send('Add chapters to January exam: Testing / Regression / tomorrow');
   await page.getByText(/Tell me the subject and chapter for each item/).waitFor();
   assert.equal(await panel.count(),0);assert.deepEqual(await cards(),seed);
   const command='For January exam, I need to study Software quality: Regression (30 min); Maths: Arrays';
   await send(command);await panel.waitFor();
   assert.equal(await b('Add 2 selected chapters').isEnabled(),false,'duplicate exam names require explicit choice');
   await panel.getByRole('radio',{name:'Choose exam 2: January exam',exact:true}).tap();
   const firstRow=page.getByTestId('syllabus-draft-row-1'),secondRow=page.getByTestId('syllabus-draft-row-2');
   await firstRow.getByText('30 min',{exact:true}).waitFor();await secondRow.getByText('Estimate needed',{exact:true}).waitFor();
   assert.equal(await panel.getByRole('textbox').count(),0,'Compact review keeps all editors closed');
   const jump=btn('Go to syllabus review');await jump.tap();const heading=panel.getByRole('heading',{name:'Review your syllabus',exact:true});await heading.waitFor();await page.waitForFunction(()=>{const h=document.querySelector('[data-testid="chat-syllabus-review"] [role="heading"]'),f=document.querySelector('[data-testid="chat-conversation-feed"]');if(!h||!f)return false;const a=h.getBoundingClientRect(),b=f.getBoundingClientRect();return a.top>=b.top-2&&a.bottom<=b.bottom+2;});
   await page.screenshot({path:out+'/syllabus-compact-before-'+w+'.png'});
   await b('Add 2 selected chapters').tap();await panel.getByText('Estimate between 1 and 1440 minutes.',{exact:true}).waitFor();
   await b('Edit chapter 2').tap();assert.equal(await f('Chapter 2 minutes').inputValue(),'');await f('Chapter 2 minutes').fill('45');await b('Close chapter editor 2').tap();
   await secondRow.getByText('45 min',{exact:true}).waitFor();await b('Edit chapter 1').tap();assert.equal(await f('Chapter 1 minutes').inputValue(),'30');await panel.getByRole('radio',{name:'Chapter 1 difficulty hard',exact:true}).tap();await b('Close chapter editor 1').tap();
   await firstRow.getByText('Hard',{exact:true}).waitFor();assert.equal(await panel.getByRole('textbox').count(),0);
   await send('yes');await page.getByText('Your syllabus review is still open. Use the review below to add or discard the chapters. Nothing was changed.',{exact:true}).waitFor();
   assert.deepEqual(await cards(),seed);assert.equal(await recovery(),null);
   await panel.getByRole('heading',{name:'Review your syllabus',exact:true}).scrollIntoViewIfNeeded();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   const clipped=await panel.evaluate(el=>{const frame=el.getBoundingClientRect();return Array.from(el.querySelectorAll('[role=radio],[role=checkbox],[role=button],input')).filter(n=>{const r=n.getBoundingClientRect();return r.width>0&&(r.left<frame.left-1||r.right>frame.right+1)}).map(n=>n.getAttribute('aria-label')||n.textContent)});
   assert.deepEqual(clipped,[],'review controls must fit inside the mobile panel');await page.screenshot({path:out+'/syllabus-chat-review-'+w+'.png'});
   if(w===390){
    // A recovery-copy failure must not even attempt the project mutation.
    await page.evaluate(k=>{const orig=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key===k){Storage.prototype.setItem=orig;throw new DOMException('QA recovery failure','QuotaExceededError')}return orig.call(this,key,value)}},reviewKey(A));
    await b('Add 2 selected chapters').tap();await panel.getByText('Could not save the recovery copy. Nothing was added.',{exact:true}).waitFor();
    assert.deepEqual(await cards(),seed);assert.equal(await recovery(),null);
    // Simulate local durable commit with an uncertain response: exact receipt survives reload.
    await page.evaluate(k=>{const orig=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key===k){Storage.prototype.setItem=orig;orig.call(this,key,value);throw new Error('QA response lost after local commit')}return orig.call(this,key,value)}},cardsKey(A));
    await b('Add 2 selected chapters').tap();await panel.getByText('Could not confirm the save. Keep this exact review and retry safely.',{exact:true}).waitFor();
    const retry=await recovery();assert.ok(retry);assert.equal((await cards())[1].chapters.length,2);
    await go('chat');await b('Retry syllabus review').waitFor();assert.equal(await panel.getByRole('textbox').count(),0);assert.equal(await b('Edit chapter 1').count(),0);await firstRow.getByText('Regression',{exact:true}).waitFor();await firstRow.getByText('30 min',{exact:true}).waitFor();
    assert.equal(await recovery(),retry);await b('Retry syllabus review').tap();
   }else if(w===430){
    // Cleanup failure must preserve the receipt for an exact retry.
    await page.evaluate(k=>{const orig=Storage.prototype.removeItem;Storage.prototype.removeItem=function(key){if(key===k){Storage.prototype.removeItem=orig;throw new Error('QA cleanup failure')}return orig.call(this,key)}},reviewKey(A));
    await b('Add 2 selected chapters').tap();await panel.getByText('The chapters were saved but the recovery copy remains. Retry to confirm and clear it.',{exact:true}).waitFor();
    assert.equal((await cards())[1].chapters.length,2);
    await go('chat');await b('Retry syllabus review').tap();
   }else await b('Add 2 selected chapters').tap();
   await page.getByText('Saved 2 chapters to “January exam”. No study time or reminders were added.',{exact:true}).waitFor();
   assert.equal(await recovery(),null);
   const first=(await cards())[0],second=(await cards())[1];
   assert.deepEqual(first,seed[0]);assert.equal(second.chapters.length,2);assert.equal(second.syllabusImports.length,1);
   assert.deepEqual(second.chapters.map(c=>[c.subject,c.title,c.estimatedMinutes,c.difficulty,c.status]),[['Software quality','Regression',30,'hard','not-started'],['Maths','Arrays',45,'medium','not-started']]);
   assert.equal(second.studyPlan,undefined);
   await btn('Open saved syllabus').tap();
   const card=page.getByRole('heading',{name:'January exam',exact:true});await card.waitFor();assert.equal(await card.count(),1,'exact card route resolves duplicate exam titles');
   const detail=page.getByTestId('project-card-detail').filter({has:card});assert.equal(await detail.count(),1,'exact saved exam detail');
   const syllabus=detail.getByTestId('exam-syllabus');
   assert.equal(await page.getByRole('tab',{name:'Card plan',exact:true}).getAttribute('aria-selected'),'true');await syllabus.getByRole('button',{name:'Open syllabus',exact:true}).tap();
   await syllabus.getByRole('heading',{name:'Regression',exact:true}).waitFor();await syllabus.getByRole('heading',{name:'Arrays',exact:true}).waitFor();
   await btn('Chat').tap();await page.getByLabel('Message X',{exact:true}).waitFor();await send('Add chapters to Other exam: Testing / Regression / 15 min; Maths / Sorting / 20 min');
   await panel.waitFor();await b('Add 2 selected chapters').tap();
   await panel.getByText('That exam already has a matching chapter. Unselect it or change the name. Nothing was added.',{exact:true}).waitFor();
   assert.equal((await cards())[2].chapters.length,1);assert.equal(await recovery(),null);
   await panel.getByRole('checkbox',{name:'Include chapter 1',exact:true}).tap();await b('Add 1 selected chapter').tap();
   await page.getByText('Saved 1 chapter to “Other exam”. No study time or reminders were added.',{exact:true}).waitFor();
   assert.equal((await cards())[2].chapters.length,2);
   await send('What chapters are left for Other exam?');
   await page.getByText(/Other exam: 2 of 2 chapters not marked reviewed/).waitFor();
   await send('Show my syllabus for January exam');await page.getByText('More than one active exam has that name. Choose the right card first.',{exact:true}).waitFor();
   await send('Add chapters to Other exam: Testing / Security / 30 min');await panel.waitFor();await b('Discard syllabus review').tap();assert.equal((await cards())[2].chapters.length,2);
   if(w===430){
    owner=B;await page.evaluate(({authKey,s})=>localStorage.setItem(authKey,JSON.stringify(s)),{authKey,s:session(B)});
    await go('chat');await msg.waitFor();assert.equal(await panel.count(),0);
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),cardsKey(B)),null);
    await send('Add chapters to January exam: Testing / Security / 30 min');await panel.getByText(/can’t find an active exam with that name/).waitFor();
    assert.equal(await b('Add 1 selected chapter').isEnabled(),false);assert.deepEqual((await cards())[1],second);
   }
   assert.deepEqual(errors,[]);assert.deepEqual(mutations,[],'Syllabus chat must not create tasks, rewards or alerts');
   console.log('Chat syllabus '+w+'px: compact actual chapter summary/edit and missing estimate, direct review navigation, explicit duplicate exam target, no pre-save writes, exact committed/lost-response recovery, duplicate block, status recap, owner isolation PASS');
  }finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
