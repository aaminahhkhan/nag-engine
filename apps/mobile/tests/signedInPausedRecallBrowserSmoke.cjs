const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const {openProjectCard}=require('./projectNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844;
const now=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-paused-recall';
assert(Number.isFinite(+now));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const errors=[],writes=[],external=[];let step='sign in';
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true});
 const panel=page.getByTestId('paused-recall-round'),title='Pause practice exam',first='What is a boundary?',second='Which is the saved correct answer?';
 const ask=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const shot=async(name,where)=>{await where.scrollIntoViewIfNeeded();assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
 const reopen=async()=>{await page.goto(site+'#/cards');await page.reload();await openProjectCard(page,title,{section:'Practice'});await panel.waitFor();};
 try{
  page.on('pageerror',e=>errors.push(e.message));await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin!==fixture&&u.origin!==new URL(site).origin){external.push(u.origin);return route.abort();}if(u.origin===fixture&&(/\/rpc\/(.*(?:complete_occurrence|uncomplete_occurrence|create_task|task_creation|adjust_trust|purchase|award|claim_reward))/.test(u.pathname)||['PATCH','DELETE'].includes(req.method())))writes.push(u.pathname);return route.continue();});
  await page.clock.install({time:now});await page.goto(site);await login('agenda@example.invalid','Agenda Birch');await b('Chat with X').tap();await f('Message X').waitFor();
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner;
  const stored=async()=>(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key)).find(c=>c.title===title);
  const withoutPause=c=>{const {pausedRevision,...rest}=c;return rest;};
  step='author exam and real flashcard/MCQ';
  await ask('I have '+title+' on 2027-01-04');await heading('Review what’s on your plate').waitFor();await b('Save selected cards').tap();await heading('Review what’s on your plate').waitFor({state:'hidden'});
  await ask('Add recall cards to '+title+': Q: '+first+' | A: An edge of an input range');await t('Recall cards from X').waitFor();await b('Review recall cards').tap();await b('Save selected recall cards').tap();await t('Recall cards saved. Start a practice round whenever you like.').waitFor();await b('Review due cards').waitFor();
  await b('Add question').tap();await f('Revision question').fill(second);await b('Multiple choice type').tap();
  for(const [letter,value] of [['A','False one'],['B','Actual answer'],['C','False three'],['D','False four']])await f('Option '+letter).fill(value);
  await page.getByRole('radio',{name:'Correct option B',exact:true}).tap();await b('Save question').tap();await t('2 due · 2 total').waitFor();
  const before=await stored();assert.equal(before.revisionQuestions.length,2);assert.equal(before.progress.length,0);
  step='pause actual mixed round after one answer and revealed MCQ';
  await b('Review due cards').tap();await heading(first).waitFor();await b('Reveal answer').tap();await t('An edge of an input range').waitFor();await b('I remembered').tap();await heading(second).waitFor();
  const options=()=>page.getByRole('radio',{name:/Answer [A-D]:/});const order=await options().evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label')));await page.getByRole('radio',{name:/False one/}).tap();await b('Check answer').tap();await t('Not quite.').waitFor();await b('Pause & save round').tap();await panel.getByText('1 of 2 answered').waitFor();
  const paused=await stored();assert.deepEqual(withoutPause(paused),before);assert.equal(paused.pausedRevision.answers.length,1);assert.equal(paused.pausedRevision.revealed,true);assert.equal(paused.pausedRevision.selectedChoice,0);assert.equal(paused.pausedRevision.ownerId,owner);
  await shot('paused-round',panel);await reopen();assert.deepEqual(await stored(),paused);await panel.getByText('1 of 2 answered').waitFor();await b('Resume paused round').tap();await heading(second).waitFor();assert.deepEqual(await options().evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label'))),order);await t('Not quite.').waitFor();await shot('resumed-quiz',heading(second));
  step='pause completed round without grading then resume and log exactly once';
  await b('Next question').tap();await t('1 of 2 recalled/correct').waitFor();await b('Pause & save round').tap();await panel.getByText('2 of 2 answered').waitFor();const finished=await stored();assert.deepEqual(withoutPause(finished),before);assert.equal(finished.pausedRevision.id,paused.pausedRevision.id);assert.equal(finished.pausedRevision.answers.length,2);await reopen();await b('Resume paused round').tap();await t('1 of 2 recalled/correct').waitFor();await b('Log revision result').tap();await b('Revision result saved').waitFor();
  const after=await stored();assert.equal(after.pausedRevision,undefined);assert.equal(after.progress.length,1);assert.equal(after.progress[0].id,paused.pausedRevision.id);assert.deepEqual(after.progress[0].revisionRound.answers,finished.pausedRevision.answers);assert(after.revisionQuestions.every(q=>q.schedule?.dueOn==='2026-12-24'));assert.equal(after.revisionQuestions[0].schedule.stage,1);assert.equal(after.revisionQuestions[1].schedule.stage,0);
  await b('Back to questions').tap();await t('0 due · 2 total').waitFor();await b('Start revision').tap();await heading(first).waitFor();await b('Pause & save round').tap();await panel.getByText('0 of 2 answered').waitFor();let secondPause=await stored();assert.deepEqual(withoutPause(secondPause),after);
  if(w===390){
   step='actual same-owner peer discards the pause; open stale resume refuses';
   const peer=await ctx.newPage();await peer.clock.install({time:now});await peer.goto(site+'#/cards');await openProjectCard(peer,title,{section:'Practice'});
   const p=peer.getByTestId('paused-recall-round');await p.waitFor();await p.getByRole('button',{name:'Discard paused round',exact:true}).tap();await p.getByRole('button',{name:'Confirm discard paused round',exact:true}).tap();await p.waitFor({state:'hidden'});await peer.close();assert.deepEqual(await stored(),after);
   await b('Resume paused round').tap();await page.getByText(/Saved study or project plans changed or could not be checked/).waitFor();assert.deepEqual(await stored(),after);
   await page.reload();await openProjectCard(page,title,{section:'Practice'});await b('Open revision practice').tap();await b('Start revision').tap();await heading(first).waitFor();await b('Pause & save round').tap();await panel.getByText('0 of 2 answered').waitFor();secondPause=await stored();assert.deepEqual(withoutPause(secondPause),after);
  }
  if(w===430){
   step='switch accounts and return to exact private pause';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await b('Cards').tap();await heading('Your cards').waitFor();assert.equal(await b('Open card: '+title).count(),0);assert.equal(await panel.count(),0);
   await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('agenda@example.invalid','Agenda Birch');await reopen();assert.deepEqual(await stored(),secondPause);
  }
  step='real profile day rollover refuses stale pause; explicit discard only';await page.clock.fastForward(45*60000);await reopen();await panel.getByText(/profile date or time zone changed/i).waitFor();assert.equal(await b('Resume paused round').isDisabled(),true);await b('Discard paused round').tap();await b('Keep paused round').tap();assert.deepEqual(await stored(),secondPause);await b('Discard paused round').tap();await b('Confirm discard paused round').tap();await panel.waitFor({state:'hidden'});assert.deepEqual(await stored(),after);
  await page.reload();await openProjectCard(page,title,{section:'Practice'});assert.equal(await panel.count(),0);assert.deepEqual(await stored(),after);assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(external,[]);
  console.log(w+'px actual credentials mixed recall: author, pause, exact MCQ resume, completed-result pause, log once, rollover refuse, reviewed discard'+(w===430?', owner switch':w===390?', actual peer discard refusal':'')+' PASS');
 }catch(e){console.error('FAILED',step,(await page.locator('body').innerText().catch(()=>'' )).slice(-1600));await page.screenshot({path:out+'/failed-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
