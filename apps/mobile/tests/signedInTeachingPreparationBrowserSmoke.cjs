const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const {openProjectCard}=require('./projectNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-teaching-prep';assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
const title='Grade 10 test preparation',notes='Second year lesson notes',unsaved='Milestone: My own preparation; Review: Check my draft';
const testText='Milestone: Choose syllabus and chapters\nMilestone: Draft the question paper\nReview: Check marks and answer key\nMilestone: Prepare final test copies';
const notesText='Milestone: Choose lesson scope\nMilestone: Draft notes and examples\nReview: Check facts and exercises\nMilestone: Prepare the teaching copy';
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const errors=[],external=[],writes=[];let step='login';
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true}),c=n=>page.getByRole('checkbox',{name:n,exact:true}),editor=page.getByTestId('learning-roadmap-editor');
 const send=async text=>{await f('Message X').waitFor();await f('Message X').fill(text);await b('Send message').tap();};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const openCards=async()=>{await b('Agenda').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Open project cards').tap();await b('New card').waitFor();};
 const makeCard=async name=>{await b('New card').tap();await b('Project').tap();await f('Card name').fill(name);await f('Deadline').fill('2027-01-08');await b('Save card').tap();await heading(name).waitFor();};
 const openRoadmap=async name=>{await openProjectCard(page,name,{section:'Plan'});if(await b('Build learning path').isVisible())await b('Build learning path').tap();else if(await b('Open learning path').isVisible())await b('Open learning path').tap();await b('Add several learning steps').tap();await editor.waitFor();};
 await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}if(['PATCH','DELETE'].includes(req.method())||/\/rpc\/(?:complete_occurrence|uncomplete_occurrence|save_reviewed|purchase|award|claim|create_chat_task|adjust_trust)/.test(u.pathname)||u.pathname.includes('/functions/v1/'))writes.push(u.pathname);return route.continue();});
 try{
  await page.goto(site);await login('learning-schedule@example.invalid','Learning Rowan');await t('0 Coins').waitFor();
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner;
  const cards=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key),read=async name=>(await cards()).find(card=>card.title===name);
  await openCards();await makeCard(title);await openRoadmap(title);let initial=await read(title);
  if(process.env.LIFEQUEST_BASELINE_ONLY){assert.equal(await b('Teaching preparation examples').count(),0);await editor.evaluate(e=>e.scrollIntoView({block:'center'}));await page.screenshot({path:out+'/before-'+w+'.png'});console.log('BASELINE: only free-text learning roadmap, no teaching preparation example');return;}
  step='existing author draft and explicit replace review';
  await f('Learning roadmap text').fill(unsaved);await b('Teaching preparation examples').tap();await b('Student test preparation').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/teaching-options-'+w+'.png'});await b('Student test preparation').tap();
  await t('Replace your unsaved roadmap text?').waitFor();assert.equal(await f('Learning roadmap text').inputValue(),unsaved);assert.deepEqual(await read(title),initial);
  await b('Keep my draft').tap();assert.equal(await f('Learning roadmap text').inputValue(),unsaved);
  await b('Student test preparation').tap();await b('Use example instead').tap();assert.equal(await f('Learning roadmap text').inputValue(),testText);assert.deepEqual(await read(title),initial);
  await t('Student test preparation example loaded. Edit it for your class.').waitFor();
  await editor.evaluate(e=>e.scrollIntoView({block:'center'}));await page.screenshot({path:out+'/teaching-draft-'+w+'.png'});
  step='adapt the suggested preparation steps, select and save with explicit order';
  const editAndReview=async()=>{await f('Learning roadmap text').fill(testText.replace('Choose syllabus and chapters','Choose chapters and marks for 15 minutes'));
    await b('Review learning steps').tap();await heading('Review learning roadmap').waitFor();await c('Include Prepare final test copies').tap();await c('Require each selected step in order').tap();
    await t('3 selected · no tasks or reminders yet').waitFor();await t('Requires Choose chapters and marks').waitFor();};
  await editAndReview();
  if(w===390){
   step='concurrent project edit must invalidate the teaching draft';
   const peer=await ctx.newPage();await peer.clock.install({time:clock});await peer.goto(site+'#/cards');
   await peer.evaluate(({key,title})=>{const data=JSON.parse(localStorage.getItem(key));data.find(card=>card.title===title).nextStep='Peer preparation retained';localStorage.setItem(key,JSON.stringify(data));},{key,title});await peer.close();
   const expected=await read(title);assert.equal(expected.nextStep,'Peer preparation retained');
   if(await b('Save selected learning steps').isEnabled())await b('Save selected learning steps').tap();
   await page.getByText(/saved path or profile calendar changed|saved project changed|saved cards or the review changed|Could not confirm the local save|Could not confirm the local write/i).first().waitFor();
   assert.deepEqual(await read(title),expected);await page.reload();await openRoadmap(title);await b('Teaching preparation examples').tap();await b('Student test preparation').tap();initial=expected;await editAndReview();
  }
  await editor.evaluate(e=>e.scrollIntoView({block:'center'}));await page.screenshot({path:out+'/teaching-review-'+w+'.png'});
  assert.deepEqual(await read(title),initial);await b('Save selected learning steps').tap();await t('Learning roadmap saved. No tasks or rewards were added.').waitFor();
  const saved=await read(title);assert.deepEqual(saved.learningPath.map(x=>[x.title,x.kind,x.minutes]),[['Choose chapters and marks','milestone',15],['Draft the question paper','milestone',null],['Check marks and answer key','review',null]]);
  assert.deepEqual(saved.learningPath[0].prerequisites,[]);assert.deepEqual(saved.learningPath[1].prerequisites,[saved.learningPath[0].id]);assert.deepEqual(saved.learningPath[2].prerequisites,[saved.learningPath[1].id]);assert(saved.learningPath.every(x=>!x.completedOn&&!x.targetDate));assert.deepEqual(saved.progress,initial.progress);
  step='actual progress controls retain dependency and survive restart';
  await t('Ready now (1)').waitFor();await t('Waiting (2)').waitFor();assert.equal(await b('Complete learning: Draft the question paper').isEnabled(),false);
  await b('Complete learning: Choose chapters and marks').tap();await b('Confirm learning completion').tap();await t('Checked (1)').waitFor();await t('Waiting (1)').waitFor();
  await page.screenshot({path:out+'/teaching-path-'+w+'.png'});const checked=await read(title);assert.equal(checked.learningPath[0].completedOn,'2026-12-23');assert.equal(checked.learningPath[1].completedOn,undefined);assert.deepEqual(checked.progress,initial.progress);
  await page.reload();await openRoadmap(title);assert.deepEqual(await read(title),checked);await b('Cancel learning roadmap').tap();
  step='X opens exact selected existing notes project, never creates or schedules it';
  await b('New card').tap();await b('Project').tap();await f('Card name').fill(notes);await f('Deadline').fill('2027-01-09');await b('Save card').tap();await heading(notes).waitFor();const before=await read(notes);
  await b('Home').tap();await b('Chat with X').tap();
  if(w===390){await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Prepare teaching work').tap();assert.equal(await f('Message X').inputValue(),'Plan student test preparation for project ');assert.deepEqual(await read(notes),before);}
  await send('Plan lesson notes preparation for project Missing project');await t('I couldn’t find an active project with that exact name. Open Cards to check the name. I haven’t added or changed a card.').waitFor();assert.deepEqual(await read(notes),before);
  await send('Plan lesson notes preparation for project '+notes);await heading('Teaching preparation from X').waitFor();assert.equal(await f('Learning roadmap text').inputValue(),notesText);assert.deepEqual(await read(notes),before);await b('Review learning steps').tap();await heading('Review learning roadmap').waitFor();await b('Cancel learning roadmap').tap();assert.deepEqual(await read(notes),before);
  await b('Chat').tap();await send('Plan lesson notes preparation for project '+notes);await heading('Teaching preparation from X').waitFor();await b('Review learning steps').tap();await c('Include Prepare the teaching copy').tap();await b('Save selected learning steps').tap();await t('Learning roadmap saved. No tasks or rewards were added.').waitFor();
  const notesSaved=await read(notes);assert.deepEqual(notesSaved.learningPath.map(s=>s.title),['Choose lesson scope','Draft notes and examples','Check facts and exercises']);assert(notesSaved.learningPath.every(s=>s.minutes===null&&!s.completedOn&&!s.targetDate&&s.prerequisites.length===0));assert.deepEqual(await read(title),checked);
  if(w===430){
   await b('Chat').tap();await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await f('Email').waitFor();await login('agenda@example.invalid','Agenda Birch');await openCards();
   assert.equal(await b('Open card: '+title).count(),0);assert.equal(await b('Open card: '+notes).count(),0);
  }
  assert.deepEqual(writes,[]);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
  console.log(w+'px actual credential teaching preparation draft, replacement refusal, adapted selected chain, saved progress/reload, exact X notes route, no rewards/automatic writes PASS');
 }catch(e){console.error('FAILED',step,(await page.locator('body').innerText().catch(()=>'' )).slice(-4000));await page.screenshot({path:out+'/failure-teaching-'+w+'.png'}).catch(()=>{});throw new Error(step+': '+e.stack);}
 finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
