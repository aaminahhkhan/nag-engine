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
 try{for(const[w,h]of(process.env.LIFEQUEST_BASELINE_ONLY||process.env.LIFEQUEST_RECALL_PEER_ONLY?[[390,844]]:[[320,700],[390,844],[430,900]])){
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
   await b('Back to questions').tap();
   // A saved missed-question panel must not jump above a focused literal
   // search when the filter temporarily hides due questions.
   const searchAnchor=()=>search.evaluate(el=>el.getBoundingClientRect().top-el.closest('[data-testid="revision-card-library"]').getBoundingClientRect().top);
   await search.fill('');await t('8 due · 18 total').waitFor();const fixedAnchor=await searchAnchor();
   await search.fill('no such question');await t('No matching recall cards.').waitFor();assert(Math.abs(await searchAnchor()-fixedAnchor)<=1,'Missed history displaced the search input');
   await search.fill('regression review timing');await t('0 due · 1 total').waitFor();assert(Math.abs(await searchAnchor()-fixedAnchor)<=1,'Scheduled-only filter displaced the search input');await b('Start revision').tap();await heading('Regression review timing').waitFor();await b('Reveal answer').tap();await b('I remembered').tap();await b('Log revision result').tap();await b('Revision result saved').waitFor();
   after=await stored();assert.deepEqual(after[0].revisionQuestions[1].schedule,future);assert.equal(after[0].progress.length,3);
   await page.reload();await openProjectCard(page,'January exam',{section:'Practice'});await b('Open revision practice').tap();await t('8 due · 18 total').waitFor();assert.deepEqual(await stored(),after);
   // Single-card authoring must obey the same duplicate rule as batch.
   await b('Add question').tap();await f('Revision question').fill('  regression   boundary tests  ');await f('Revision answer').fill('Different answer');
   await f('Revision question').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/editor-'+w+'.png'});
   await b('Save question').tap();await t('That question is already saved. Edit the existing card instead, or use a distinct question.').waitFor();
   assert.deepEqual(await stored(),after);await b('Cancel question edit').tap();
   // Create a real card, edit only its explanation, then review/cancel/remove.
   await b('Add question').tap();await f('Revision question').fill('Temporary authored question');await f('Revision answer').fill('Exact authored answer');await b('Save question').tap();
   await t('9 due · 19 total').waitFor();await search.fill('Temporary authored question');await b('Edit question: Temporary authored question').tap();
   await f('Revision explanation').fill('A saved reason');await b('Save question').tap();await t('Explanation saved · revealed after answering').waitFor();
   assert.equal((await stored())[0].revisionQuestions.at(-1).explanation,'A saved reason');
   await b('Remove question: Temporary authored question').tap();await t('Remove this recall card?').waitFor();await b('Keep question').tap();
   assert.equal((await stored())[0].revisionQuestions.length,19);
   await b('Remove question: Temporary authored question').tap();await b('Confirm remove question').tap();await t('No matching recall cards.').waitFor();
   assert.deepEqual(await stored(),after);await b('Clear recall filters').tap();
   // Arbitrary nonadjacent cards, across filters/pagination, not a whole-filter round.
   await b('Choose questions').tap();const review=page.getByTestId('revision-selection-review'),pick=name=>page.getByRole('checkbox',{name:'Select question: '+name,exact:true});
   await review.waitFor();assert.equal(await b('Start selected practice').isDisabled(),true);assert.equal(await b('Review due cards').count(),0);assert.equal(await b('Add question').count(),0);
   await pick('Regression review timing').tap();await t('1 selected').waitFor();
   await b('Show more questions (6)').tap();await pick('Database topic 14').tap();await t('2 selected').waitFor();
   await search.fill('Requirement boundary validation');await t('2 selected outside this filter.').waitFor();await pick('Requirement boundary validation').tap();await t('3 selected').waitFor();
   assert.equal(await pick('Requirement boundary validation').getAttribute('aria-checked'),'true');
   await b('Review chosen questions').tap();const chosen=page.getByTestId('revision-chosen-list');
   assert.deepEqual(await chosen.getByRole('button').allTextContents(),['Remove','Remove','Remove']);assert.match(await chosen.innerText(),/1\. Regression review timing/);await chosen.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/chosen-review-'+w+'.png'});
   await b('Remove from practice set: Database topic 14').tap();await t('2 selected').waitFor();
   await search.fill('Database topic 14');await pick('Database topic 14').tap();await t('3 selected').waitFor();
   await b('Review chosen questions').tap();await search.fill('Requirement boundary validation');

   for(const control of [b('Start selected practice'),b('Clear selection'),b('Cancel selection'),pick('Requirement boundary validation')]){const box=await control.boundingBox();assert(box&&box.width>=44&&box.height>=44);assert(box.x>=0&&box.x+box.width<=w+1);}
   await review.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/selected-set-'+w+'.png'});
   await selectedContrast(page,b('Start selected practice'),w+'px selected practice');await selectedContrast(page,pick('Requirement boundary validation'),w+'px selected card');
   assert.equal(await t('Compare input against the requirement').count(),0);assert.deepEqual(await stored(),after);
   await b('Start selected practice').tap();
   for(const [prompt,answer] of [['Regression review timing','Spaced review'],['Requirement boundary validation','Compare input against the requirement'],['Database topic 14','Reference 13']]){
    await heading(prompt).waitFor();assert.equal(await t(answer).count(),0);await b('Reveal answer').tap();await t(answer).waitFor();await b('I remembered').tap();
   }
   await t('3 of 3 recalled').waitFor();await b('Log revision result').tap();await b('Revision result saved').waitFor();
   const custom=await stored();assert.deepEqual(custom[0].progress[0].revisionRound.answers.map(a=>a.question.id),['reg2','req','extra13']);
   assert.deepEqual(custom[0].revisionQuestions[1].schedule,future);assert.deepEqual(custom[0].revisionQuestions.find(q=>q.id==='extra13').schedule,future);
   assert.equal(custom[0].revisionQuestions[2].schedule.dueOn,'2026-12-24');
   assert.deepEqual(custom[0].revisionQuestions.filter(q=>q.id!=='req'),after[0].revisionQuestions.filter(q=>q.id!=='req'));
   await b('Back to questions').tap();await b('Clear recall filters').tap();
   await b('Choose questions').tap();await pick('Regression boundary tests').tap();await b('Clear selection').tap();assert.equal(await b('Start selected practice').isDisabled(),true);
   await b('Cancel selection').tap();assert.deepEqual(await stored(),custom);
   if(w===390){
    await b('Remove question: Regression boundary tests').tap();await t('Remove this recall card?').waitFor();
    const peer=await ctx.newPage();await peer.goto(site+'#/cards');
    const newer=await peer.evaluate(key=>{const cards=JSON.parse(localStorage.getItem(key));cards[0].revisionQuestions.find(q=>q.id==='reg1').answer='Peer revised answer';localStorage.setItem(key,JSON.stringify(cards));return cards;},key);
    await b('Confirm remove question').tap();await t('Saved cards or the review changed. Reload the cards before retrying; nothing was overwritten.').waitFor();
    assert.deepEqual(await stored(),newer);await peer.close();await b('Try again').tap();await t('This recall card changed since you opened it. Cancel and reopen the saved card.').waitFor();assert.equal(await b('Confirm remove question').isDisabled(),true);await b('Keep question').tap();
    await b('Edit question: Regression boundary tests').tap();assert.equal(await f('Revision answer').inputValue(),'Peer revised answer');await b('Cancel question edit').tap();
    assert.deepEqual(await stored(),newer);
    await b('Edit question: Regression boundary tests').tap();await f('Revision answer').fill('Old editor draft');
    const editorPeer=await ctx.newPage();await editorPeer.goto(site+'#/cards');
    const latest=await editorPeer.evaluate(key=>{const cards=JSON.parse(localStorage.getItem(key));cards[0].revisionQuestions.find(q=>q.id==='reg1').answer='Newest peer answer';localStorage.setItem(key,JSON.stringify(cards));return cards;},key);
    await b('Save question').tap();await t('Saved cards or the review changed. Reload the cards before retrying; nothing was overwritten.').waitFor();assert.deepEqual(await stored(),latest);
    await editorPeer.close();await b('Try again').tap();await t('This recall card changed since you opened it. Cancel and reopen the saved card.').waitFor();assert.equal(await b('Save question').isDisabled(),true);
    assert.equal(await f('Revision answer').inputValue(),'Old editor draft');await b('Cancel question edit').tap();
    await b('Edit question: Regression boundary tests').tap();assert.equal(await f('Revision answer').inputValue(),'Newest peer answer');await b('Cancel question edit').tap();assert.deepEqual(await stored(),latest);
   }
   await b('Close revision practice').tap();await t('Focus timer').waitFor();
   if(w===430){
     const other={...user,id:'00000000-0000-4000-8000-000000000874',email:'other@example.invalid'},otherAuth={...auth,user:other,access_token:'other-qa-test-only',refresh_token:'other-qa-no-refresh'},otherKey='@lifequest/project-cards/v1/'+other.id;
     const otherCards=[{...baseline[0],title:'Other exam',revisionQuestions:[{id:'only',prompt:'Other private question',answer:'Other answer'}]}];currentUser=other;
     await page.evaluate(({otherAuth,otherKey,otherCards})=>{localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(otherAuth));localStorage.setItem(otherKey,JSON.stringify(otherCards));},{otherAuth,otherKey,otherCards});
     await page.reload();await openProjectCard(page,'Other exam',{section:'Practice'});await b('Open revision practice').tap();await t('1 due · 1 total').waitFor();await t('Other private question').waitFor();assert.equal(await t('Regression boundary tests').count(),0);assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),otherKey),otherCards);
   }
   assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(ai,[]);
   console.log(w+'px revision library: exact search/paging/chapter/due, single-card and filtered rounds, wrong-answer evidence, early schedule unchanged, custom exact selections, duplicate authoring, reviewed removal, reload/owner isolation and no rewards/network PASS');
  }catch(error){console.error('Revision library '+w+'px:',await page.locator('body').innerText().catch(()=>''));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw error;}finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
