const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const {openProjectCard}=require('./projectNavigation.cjs');
const {selectedContrast}=require('./selectedThemeContrast.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-revision-library';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000873',today='2026-12-23',zone='Asia/Karachi',key='@lifequest/project-cards/v1/'+owner;
const user={id:owner,aud:'authenticated',role:'authenticated',email:'recall-library@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
const auth={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const chapters=['Regression','Requirements','Design','Quality','Databases'].map((title,i)=>({id:'c'+i,subject:'Software engineering',title,estimatedMinutes:60,difficulty:'medium',status:'learning'}));
const future={stage:2,dueOn:'2027-01-10',lastReviewedOn:'2026-12-22'};
const baseline=[{id:'exam',kind:'exam',title:'January exam',dueDate:'2027-01-29',nextStep:'Revise',progress:[],chapters,revisionQuestions:[
 {id:'reg1',prompt:'Regression boundary tests',answer:'Check existing behavior',chapterId:'c0',explanation:'Use the saved regression evidence.'},
 {id:'reg2',prompt:'Regression review timing',answer:'Spaced review',chapterId:'c0',schedule:future},
 {id:'req',prompt:'Requirement boundary validation',answer:'Compare input against the requirement',chapterId:'c1'},
 {id:'mcq',prompt:'Quality risk question',answer:'Risk based testing',choices:['Risk based testing','Random test deletion','Skip tests','Never review'],correctChoice:0,explanation:'Prioritize by risk.',chapterId:'c3'},
 ...Array.from({length:14},(_,i)=>({id:'extra'+i,prompt:'Database topic '+(i+1),answer:'Reference '+i,chapterId:'c4',...(i%2?{schedule:future}:{})}))
]}];
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of(process.env.LIFEQUEST_BASELINE_ONLY?[[390,844]]:[[320,700],[390,844],[430,900]])){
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
   const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),heading=name=>page.getByRole('heading',{name,exact:true});
   const stored=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
   await page.goto(site+'#/cards');await openProjectCard(page,'January exam',{section:'Practice'});await b('Open revision practice').tap();await t('Your recall cards').waitFor();
   await t('10 due · 18 total').waitFor();
   await t('Your recall cards').scrollIntoViewIfNeeded();
   if(process.env.LIFEQUEST_BASELINE_ONLY){await page.screenshot({path:out+'/before-'+w+'.png'});continue;}
   const library=page.getByTestId('revision-card-library'),list=page.getByTestId('revision-card-list');
   await library.waitFor();await list.waitFor();assert.equal(await t('Focus timer').count(),0,'Idle focus timer must not compete with an open recall library');
   for(const control of [b('Review due cards'),b('Start revision'),b('Add question'),page.getByRole('radio',{name:'Due cards',exact:true})]){const box=await control.boundingBox();assert.ok(box&&box.height>=44&&box.width>=44,JSON.stringify(box));}
   const bg=async locator=>locator.evaluate(el=>getComputedStyle(el).backgroundColor);assert.notEqual(await bg(b('Review due cards')),await bg(b('Start revision')));
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),true,'No horizontal page scroll');
   await page.screenshot({path:out+'/library-'+w+'.png'});
   await selectedContrast(page,b('Review due cards'),w+'px primary recall');await selectedContrast(page,page.getByRole('radio',{name:'All cards',exact:true}),w+'px all filter');
   assert.equal(await list.getByTestId('revision-library-row').count(),12);
   if(w===390){const all=page.getByRole('radio',{name:'All cards',exact:true});await all.focus();await page.keyboard.press('End');await t('0 due · 8 total').waitFor();assert.equal(await page.getByRole('radio',{name:'Scheduled cards',exact:true}).getAttribute('aria-checked'),'true');assert.equal(await list.getByTestId('revision-library-row').count(),8);await page.keyboard.press('Home');await t('10 due · 18 total').waitFor();}
   await b('Show more questions (6)').tap();assert.equal(await list.getByTestId('revision-library-row').count(),18);
   const search=f('Search recall questions');await search.fill('regression BOUNDARY');await t('1 due · 1 total').waitFor();assert.equal(await list.getByTestId('revision-library-row').count(),1);
   await search.fill('existing behavior');await t('No matching recall cards.').waitFor();assert.equal(await b('Start revision').count(),0); // Answers are never searched or displayed.
   await b('Clear recall filters').tap();await t('10 due · 18 total').waitFor();assert.equal(await list.getByTestId('revision-library-row').count(),12);
   await b('Choose chapter').tap();await b('Revision chapter Regression').tap();await t('1 due · 2 total').waitFor();
   const dueRadio=page.getByRole('radio',{name:'Due cards',exact:true});await dueRadio.tap();assert.equal(await list.getByTestId('revision-library-row').count(),1);
   assert.equal(await dueRadio.getAttribute('aria-checked'),'true');await search.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/filtered-'+w+'.png'});await selectedContrast(page,dueRadio,w+'px due filter');await b('Review due cards').tap();await heading('Regression boundary tests').waitFor();
   assert.equal(await t('Check existing behavior').count(),0);assert.deepEqual(await stored(),baseline);
   await heading('Regression boundary tests').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/question-'+w+'.png'});
   await b('Reveal answer').tap();await t('Check existing behavior').waitFor();await page.screenshot({path:out+'/answer-'+w+'.png'});
   await b('I remembered').tap();await t('1 of 1 recalled').waitFor();await b('Log revision result').tap();await b('Revision result saved').waitFor();
   let after=await stored();assert.equal(after[0].progress[0].revisionRound.answers.length,1);assert.equal(after[0].revisionQuestions[0].schedule.dueOn,'2026-12-24');assert.deepEqual(after[0].revisionQuestions.slice(1),baseline[0].revisionQuestions.slice(1));
   await b('Back to questions').tap();await t('No matching recall cards.').waitFor();await b('Clear recall filters').tap();await t('9 due · 18 total').waitFor();
   await search.fill('quality risk');await t('1 due · 1 total').waitFor();await b('Practice only: Quality risk question').tap();await heading('Quality risk question').waitFor();await page.getByRole('radio',{name:/Random test deletion/}).tap();await b('Check answer').tap();await t('Not quite.').waitFor();await t('Answer: Risk based testing').waitFor();await page.screenshot({path:out+'/quiz-'+w+'.png'});await selectedContrast(page,page.getByRole('radio',{name:/Risk based testing/}),w+'px correct answer');await selectedContrast(page,page.getByRole('radio',{name:/Random test deletion/}),w+'px incorrect answer');
   await b('Next question').tap();await t('0 of 1 correct').waitFor();assert.equal(await b('Retry missed questions').isDisabled(),true);await b('Log revision result').tap();await b('Revision result saved').waitFor();
   after=await stored();assert.deepEqual(after[0].progress[0].revisionRound.answers.map(a=>a.question.id),['mcq']);assert.equal(after[0].revisionQuestions[3].schedule.stage,0);assert.deepEqual(after[0].revisionQuestions[2],baseline[0].revisionQuestions[2]);
   await b('Back to questions').tap();await search.fill('regression review timing');await t('0 due · 1 total').waitFor();await b('Start revision').tap();await heading('Regression review timing').waitFor();await b('Reveal answer').tap();await b('I remembered').tap();await b('Log revision result').tap();await b('Revision result saved').waitFor();
   after=await stored();assert.deepEqual(after[0].revisionQuestions[1].schedule,future);assert.equal(after[0].progress.length,3);
   await page.reload();await openProjectCard(page,'January exam',{section:'Practice'});await b('Open revision practice').tap();await t('8 due · 18 total').waitFor();assert.deepEqual(await stored(),after);await b('Close revision practice').tap();await t('Focus timer').waitFor();
   if(w===430){
     const other={...user,id:'00000000-0000-4000-8000-000000000874',email:'other@example.invalid'},otherAuth={...auth,user:other,access_token:'other-qa-test-only',refresh_token:'other-qa-no-refresh'},otherKey='@lifequest/project-cards/v1/'+other.id;
     const otherCards=[{...baseline[0],title:'Other exam',revisionQuestions:[{id:'only',prompt:'Other private question',answer:'Other answer'}]}];currentUser=other;
     await page.evaluate(({otherAuth,otherKey,otherCards})=>{localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(otherAuth));localStorage.setItem(otherKey,JSON.stringify(otherCards));},{otherAuth,otherKey,otherCards});
     await page.reload();await openProjectCard(page,'Other exam',{section:'Practice'});await b('Open revision practice').tap();await t('1 due · 1 total').waitFor();await t('Other private question').waitFor();assert.equal(await t('Regression boundary tests').count(),0);assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),otherKey),otherCards);
   }
   assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(ai,[]);
   console.log(w+'px revision library: exact search/paging/chapter/due, single-card and filtered rounds, wrong-answer evidence, early schedule unchanged, reload/owner isolation and no rewards/network PASS');
  }catch(error){console.error('Revision library '+w+'px:',await page.locator('body').innerText().catch(()=>''));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw error;}finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
