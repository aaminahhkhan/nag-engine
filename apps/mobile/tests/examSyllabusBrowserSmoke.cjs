const {openProjectCard,cardSection}=require('./projectNavigation.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-syllabus-shots';
fs.mkdirSync(out,{recursive:true});
const A='00000000-0000-4000-8000-000000000181',B='00000000-0000-4000-8000-000000000182',today='2026-12-23';
const authKey='sb-lifequest-demo-auth-token',key=id=>'@lifequest/project-cards/v1/'+id;
const user=id=>({id,aud:'authenticated',role:'authenticated',email:'study-'+id.slice(-1)+'@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'});
const session=id=>({access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:user(id)});
const seeded=[{id:'other-exam',kind:'exam',title:'Other exam',dueDate:'2027-01-30',nextStep:'',progress:[],studyPlan:{targetMinutes:0,sessions:[{id:'existing',day:today,minutes:30,topic:'Existing study',complete:false,onAgenda:true,reminderTime:null}]}}];
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const [w,h] of [[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'});
  try{
   const page=await ctx.newPage(),errors=[],mutations=[];
   let owner=A;page.on('pageerror',e=>errors.push(e.message));
   await page.clock.install({time:new Date(today+'T10:00:00+05:00')});
   await page.addInitScript(({authKey,s,k,seeded})=>{
    if(!localStorage.getItem(authKey))localStorage.setItem(authKey,JSON.stringify(s));
    if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(seeded));
   },{authKey,s:session(A),k:key(A),seeded});
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(method==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user(owner);
    if(u.pathname.endsWith('/rest/v1/profiles'))data={display_name:owner===A?'Nora':'Other user',gender:'unset',timezone:'Asia/Karachi',onboarded_at:today+'T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
     if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
     if(/(award|complete_occurrence|create_task|purchase|reward|promise_result)/.test(action))mutations.push(action);
    }
    return route.fulfill({status:200,headers,json:data});
   });
   const button=name=>page.getByRole('button',{name,exact:true}),field=name=>page.getByRole('textbox',{name,exact:true});
   const saved=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key(A));
   const exam=async()=> (await saved()).find(c=>c.title==='January exam');
   const go=async route=>{await page.goto(site+'#/'+route);await page.reload()};
   const failNextWrite=()=>page.evaluate(()=>{
    const original=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){if(k.startsWith('@lifequest/project-cards/v1/')){Storage.prototype.setItem=original;throw new DOMException('QA local card failure','QuotaExceededError')}return original.call(this,k,v)};
   });
   await go('cards');await button('New card').tap();
   await field('Card name').fill('January exam');await field('Deadline').fill('2027-01-29');await button('Save card').tap();
   await page.getByRole('heading',{name:'January exam',exact:true}).waitFor();
   // Scope actions to the actual new exam card, not the other seeded card.
   const shell=page.getByTestId('project-card-detail').filter({has:page.getByRole('heading',{name:'January exam',exact:true})});
   assert.equal(await shell.count(),1,'exact saved exam detail');
   const syllabus=shell.getByTestId('exam-syllabus');
   await cardSection(page,'Plan');await syllabus.getByRole('button',{name:'Open syllabus',exact:true}).tap();
   async function chapter(subject,title,minutes,difficulty){
    await syllabus.getByRole('button',{name:'Add chapter',exact:true}).tap();
    await field('Chapter subject').fill(subject);await field('Chapter title').fill(title);await field('Chapter estimate minutes').fill(minutes);
    await page.getByRole('radio',{name:difficulty,exact:false}).tap();
    await button('Save chapter').tap();await syllabus.getByRole('heading',{name:title,exact:true}).waitFor();
   }
   await chapter('Software quality','Regression', '90','Hard');
   await chapter('Testing','Acceptance','60','Easy');
   assert.equal((await exam()).chapters.length,2);
   await syllabus.getByRole('button',{name:'Plan study: Regression',exact:true}).tap();
   await field('Chapter study day').fill('2027-02-01');await button('Save chapter study block').tap();
   await syllabus.getByText('Pick a day on or before the exam date.',{exact:true}).waitFor();
   assert.equal((await exam()).studyPlan,undefined);
   await button('Cancel study block').tap();
   await shell.getByRole('button',{name:'Plan syllabus over weeks',exact:true}).tap();
   for(const name of ['Mon','Wed','Fri'])await shell.getByRole('checkbox',{name,exact:true}).tap();
   await field('Available syllabus minutes per day').fill('60');await shell.getByRole('radio',{name:'28 days',exact:true}).tap();
   await button('Review syllabus plan').tap();await page.getByRole('heading',{name:'Review chapter study dates',exact:true}).waitFor();
   await shell.getByText('Software quality: Regression · 20 min',{exact:true}).waitFor();
   await shell.getByRole('button',{name:'Skip study date '+today,exact:true}).tap();
   assert.equal(await shell.getByRole('button',{name:'Skip study date '+today,exact:true}).count(),0);
   assert.equal((await exam()).studyPlan,undefined,'review must not write');
   await page.getByRole('heading',{name:'Review chapter study dates',exact:true}).scrollIntoViewIfNeeded();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/syllabus-plan-'+w+'.png'});
   if(w===390){await failNextWrite();await button('Save syllabus study plan').tap();await shell.getByText('Could not save. Try again.',{exact:true}).waitFor();assert.equal((await exam()).studyPlan,undefined);}
   await button('Save syllabus study plan').tap();await shell.getByText('Study dates saved to Agenda.',{exact:true}).waitFor();
   let card=await exam();const ids=card.studyPlan.sessions.map(s=>s.id);
   assert.equal(new Set(ids).size,ids.length);assert.equal(card.studyPlan.sessions.reduce((n,s)=>n+s.minutes,0),150);
   assert.ok(card.studyPlan.sessions.every(s=>s.chapterId&&s.day>today&&s.day<card.dueDate&&s.onAgenda&&!s.reminderTime&&!s.complete));
   assert.deepEqual((await saved()).find(c=>c.id==='other-exam'),seeded[0]);
   await go('agenda');await page.getByRole('tab',{name:'Study',exact:true}).tap();
   await page.getByText('Software quality: Regression',{exact:true}).first().waitFor();
   assert.equal(await page.getByRole('checkbox',{name:'Studied: Software quality: Regression',exact:true}).first().isEnabled(),false);
   await go('cards');await openProjectCard(page,'January exam');await cardSection(page,'Plan');await shell.getByRole('button',{name:'Open syllabus',exact:true}).tap();
   await syllabus.getByText('0 studied · 90 planned · 0 min unplanned',{exact:true}).waitFor();
   assert.equal(await syllabus.getByRole('button',{name:'Remove chapter: Regression',exact:true}).count(),0);
   await cardSection(page,'Practice');await shell.getByRole('button',{name:'Open revision practice',exact:true}).tap();
   await shell.getByRole('button',{name:'Add question',exact:true}).tap();
   await field('Revision question').fill('What is regression?');await field('Revision answer').fill('Check unchanged behavior.');await field('Revision explanation').fill('A change can break an existing feature.');
   await button('Link question to Regression').tap();await button('Save question').tap();
   await button('Edit question: What is regression?').waitFor();
   await shell.getByRole('button',{name:'Add question',exact:true}).tap();
   await field('Revision question').fill('What is acceptance testing?');await field('Revision answer').fill('Check user requirements.');
   await button('Link question to Acceptance').tap();await button('Save question').tap();
   await shell.getByText('2 due · 2 total',{exact:true}).waitFor();
   await go('chat');await field('Message X').fill('What should I revise today?');await button('Send message').tap();
   await page.getByText(/You have 2 recall cards due today. January exam: 2/).waitFor();
   await button('Open due revision card').tap();await page.getByRole('heading',{name:'Recall practice',exact:true}).waitFor();await page.getByRole('heading',{name:'January exam',exact:true}).waitFor();await page.getByText(/2 due today\. Your questions/).waitFor();await button('Open full card').tap();await shell.waitFor();
   assert.equal(await page.getByRole('heading',{name:'Other exam',exact:true}).count(),0);
   await cardSection(page,'Practice');await shell.getByRole('button',{name:'Open revision practice',exact:true}).tap();
   await button('Revision chapter Regression').tap();await shell.getByText('1 due · 1 total',{exact:true}).waitFor();
   await button('Review due cards').tap();await page.getByRole('heading',{name:'What is regression?',exact:true}).waitFor();
   assert.equal(await page.getByText('Check unchanged behavior.',{exact:true}).count(),0);assert.equal(await page.getByText('A change can break an existing feature.',{exact:true}).count(),0);
   await button('Reveal answer').tap();await page.getByText('A change can break an existing feature.',{exact:true}).waitFor();await button('I remembered').tap();
   if(w===390){await failNextWrite();await button('Log revision result').tap();await shell.getByText('Could not save the result. Try again.',{exact:true}).waitFor();assert.equal((await exam()).progress.length,0);}
   await button('Log revision result').tap();await button('Revision result saved').waitFor();
   await button('Back to questions').tap();await shell.getByText('0 due · 1 total',{exact:true}).waitFor();
   await shell.getByText('Next review: 24 Dec 2026',{exact:true}).waitFor();
   await page.screenshot({path:out+'/revision-due-'+w+'.png'});
   card=await exam();assert.equal(card.progress.length,1);assert.equal(card.revisionQuestions[0].schedule.stage,1);assert.equal(card.progress[0].revisionRound.answers[0].question.explanation,'A change can break an existing feature.');
   // Early (same day) recall must not move the schedule further forward.
   await shell.getByRole('button',{name:'Start revision',exact:true}).tap();await button('Reveal answer').tap();await button('I remembered').tap();await button('Log revision result').tap();await button('Revision result saved').waitFor();
   assert.deepEqual((await exam()).revisionQuestions[0].schedule,card.revisionQuestions[0].schedule);
   await button('Back to questions').tap();await button('All chapters').tap();await shell.getByText('1 due · 2 total',{exact:true}).waitFor();
   await button('Review due cards').tap();await page.getByRole('heading',{name:'What is acceptance testing?',exact:true}).waitFor();
   await button('Reveal answer').tap();await button('Practise again').tap();await button('Log revision result').tap();await button('Revision result saved').waitFor();
   assert.equal((await exam()).revisionQuestions[1].schedule.stage,0);
   await go('cards');await openProjectCard(page,'January exam');await cardSection(page,'Records');await shell.getByRole('button',{name:'View recall details',exact:true}).first().tap();
   await shell.getByText('Needs another look',{exact:true}).waitFor();await shell.getByRole('button',{name:'Hide recall details',exact:true}).tap();
   await cardSection(page,'Practice');await shell.getByRole('button',{name:'Open revision practice',exact:true}).tap();await shell.getByText('0 due · 2 total',{exact:true}).waitFor();
   await page.clock.fastForward(14*60*60000+60000);await shell.getByText('2 due · 2 total',{exact:true}).waitFor();
   await button('Review due cards').tap();await button('Reveal answer').tap();await button('I remembered').tap();await button('Reveal answer').tap();await button('I remembered').tap();
   await page.clock.fastForward(24*60*60000);await shell.getByText('The LifeQuest day or time zone changed. Restart the round before saving its result.',{exact:true}).waitFor();
   assert.equal(await button('Log revision result').isEnabled(),false);
   assert.equal((await exam()).progress.length,3);assert.deepEqual((await exam()).studyPlan.sessions.map(s=>s.id),ids);
   await go('agenda');await page.getByRole('tab',{name:'Study',exact:true}).tap();
   const studied=page.getByRole('checkbox',{name:'Studied: Software quality: Regression',exact:true}).first();
   await studied.waitFor();assert.equal(await studied.isEnabled(),true);await studied.tap();
   await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).find(c=>c.title==='January exam').studyPlan.sessions.some(s=>s.complete),key(A));
   await go('cards');await openProjectCard(page,'January exam');await cardSection(page,'Plan');await shell.getByRole('button',{name:'Open syllabus',exact:true}).tap();
   await syllabus.getByText('45 studied · 45 planned · 0 min unplanned',{exact:true}).waitFor();
   if(w===320){
    await cardSection(page,'Practice');await shell.getByRole('button',{name:'Open revision practice',exact:true}).tap();
    await button('Edit question: What is regression?').tap();await field('Revision answer').fill('Check previously working features.');
    await button('Save question').tap();await button('Edit question: What is regression?').waitFor();
    assert.equal((await exam()).revisionQuestions[0].schedule,undefined);assert.equal((await exam()).progress.length,3);
    assert.equal((await exam()).progress[2].revisionRound.answers[0].question.answer,'Check unchanged behavior.');
   }
   // Author a real four-option quiz and blend it with a normal recall card.
   await button('New card').tap();await field('Card name').fill('Quiz exam');await button('Save card').tap();
   // Saving writes canonical local bytes asynchronously, then replaces the
   // previous card/form with the new card's Overview. Wait for that actual
   // focused identity before selecting Practice, never the preceding tab.
   const quiz=page.getByTestId('project-card-detail').filter({has:page.getByRole('heading',{name:'Quiz exam',exact:true})});
   await quiz.waitFor();await cardSection(page,'Practice');await quiz.getByRole('button',{name:'Open revision practice',exact:true}).tap();
   const qb=name=>quiz.getByRole('button',{name,exact:true}),qf=name=>quiz.getByRole('textbox',{name,exact:true});
   await qb('Add question').tap();await qf('Revision question').fill('Which test checks existing behavior?');
   await qb('Multiple choice type').tap();
   for(const [letter,value] of [['A','Regression'],['B','Acceptance'],['C','Load'],['D','Usability']])await qf('Option '+letter).fill(value);
   await quiz.getByRole('radio',{name:'Correct option A',exact:true}).tap();
   // Duplicate options cannot be authored, even with a selected correct answer.
   await qf('Option D').fill('REGRESSION');await qb('Save question').tap();await quiz.getByText('Enter distinct answer options and choose the correct one.',{exact:true}).waitFor();
   await qf('Option D').fill('Usability');await qb('Save question').tap();await qb('Edit question: Which test checks existing behavior?').waitFor();
   await qb('Add question').tap();await qf('Revision question').fill('What is a test case?');await qf('Revision answer').fill('An input and expected result.');await qb('Save question').tap();
   await qb('Review due cards').tap();await quiz.getByRole('heading',{name:'Which test checks existing behavior?',exact:true}).waitFor();
   assert.equal(await qb('Check answer').isEnabled(),false);
   await quiz.getByRole('radio',{name:/Answer [A-D]: Acceptance/}).tap();await qb('Check answer').tap();
   await quiz.getByText('Not quite.',{exact:true}).waitFor();await quiz.getByText('Answer: Regression',{exact:true}).waitFor();
   assert.equal(await quiz.getByRole('radio',{name:/Answer [A-D]: Regression/}).isEnabled(),false);
   await page.screenshot({path:out+'/quiz-choice-'+w+'.png'});
   await qb('Next question').tap();await qb('Reveal answer').tap();await qb('I remembered').tap();
   await quiz.getByRole('heading',{name:'1 of 2 recalled/correct',exact:true}).waitFor();await qb('Log revision result').tap();await qb('Revision result saved').waitFor();
   let quizCard=(await saved()).find(c=>c.title==='Quiz exam');assert.equal(quizCard.progress[0].revisionRound.answers[0].selectedChoice,1);
   assert.equal(quizCard.progress[0].revisionRound.answers[0].recalled,false);assert.equal(quizCard.revisionQuestions[0].schedule.stage,0);
   await qb('Retry missed questions').tap();await quiz.getByRole('radio',{name:/Answer [A-D]: Regression/}).tap();await qb('Check answer').tap();await quiz.getByText('Correct!',{exact:true}).waitFor();
   await qb('Next question').tap();await qb('Log revision result').tap();await qb('Revision result saved').waitFor();
   assert.equal((await saved()).find(c=>c.title==='Quiz exam').revisionQuestions[0].schedule.stage,0,'Early MCQ rehearsal cannot advance the due date');
   await go('cards');await openProjectCard(page,'Quiz exam');await cardSection(page,'Records');await quiz.getByRole('button',{name:'View recall details',exact:true}).first().tap();await quiz.getByText('Chose: Regression · Correct: Regression',{exact:true}).waitFor();
   // Another account cannot see or mutate the local syllabus/revision history.
   if(w===430){
    owner=B;await page.evaluate(({authKey,s})=>localStorage.setItem(authKey,JSON.stringify(s)),{authKey,s:session(B)});
    await go('cards');await button('New card').waitFor();await page.getByText('No cards yet. Add an exam or ongoing project when you’re ready.',{exact:true}).waitFor();
    assert.equal(await page.getByRole('heading',{name:'January exam',exact:true}).count(),0);
    assert.equal((await exam()).progress.length,3);
    const damaged=JSON.stringify([{...seeded[0],revisionQuestions:[{id:'damaged',prompt:'Q',answer:'A',schedule:{stage:99,dueOn:today,lastReviewedOn:today}}]}]);
    await page.evaluate(({k,damaged})=>localStorage.setItem(k,damaged),{k:key(B),damaged});
    await go('cards');await page.getByText('Could not open saved cards. Try again; nothing was overwritten.',{exact:true}).waitFor();
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(B)),damaged);
    assert.equal(await button('New card').isEnabled(),false);
   }
   assert.deepEqual(errors,[]);assert.deepEqual(mutations,[],'Study records must never award task coins or mutate canonical tasks');
   console.log('Syllabus '+w+'px: signed-in chapter authoring, date preview/skip and atomic save, Agenda, linked recall schedule, storage retry, rollover/account isolation PASS');
  }finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
