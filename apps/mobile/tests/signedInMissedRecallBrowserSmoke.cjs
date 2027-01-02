const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const {openProjectCard}=require('./projectNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844;
const now=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-missed-recall';
assert(Number.isFinite(+now));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const errors=[],writes=[],external=[];let step='sign in';
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true});
 const panel=page.getByTestId('last-missed-recall'),title='Recall review exam',first='What is a boundary?',second='What is regression testing?',third='What is an equivalence class?';
 const ask=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const shot=async(name,where)=>{await where.scrollIntoViewIfNeeded();assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
 const reopen=async()=>{await page.goto(site+'#/cards');await page.reload();await openProjectCard(page,title,{section:'Practice'});await b('Open revision practice').tap();await heading('Your recall cards').waitFor();};
 const grade=async(label)=>{await b('Reveal answer').tap();await b(label).tap();};
 try{
  page.on('pageerror',e=>errors.push(e.message));await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin!==fixture&&u.origin!==new URL(site).origin){external.push(u.origin);return route.abort();}if(u.origin===fixture&&(/\/rpc\/(.*(?:complete_occurrence|uncomplete_occurrence|create_task|task_creation|adjust_trust|purchase|award|claim_reward))/.test(u.pathname)||['PATCH','DELETE'].includes(req.method())))writes.push(u.pathname);return route.continue();});
  await page.clock.install({time:now});await page.goto(site);await login('agenda@example.invalid','Agenda Birch');await b('Chat with X').tap();await f('Message X').waitFor();
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner;
  const stored=async()=>(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key)).find(c=>c.title===title);
  step='author actual practice questions from X';
  await ask('I have '+title+' on 2027-01-04');await heading('Review what’s on your plate').waitFor();await b('Save selected cards').tap();await heading('Review what’s on your plate').waitFor({state:'hidden'});
  await ask('Add recall cards to '+title+': Q: '+first+' | A: An edge of an input range; Q: '+second+' | A: Rechecking existing behavior');await t('Recall cards from X').waitFor();await b('Review recall cards').tap();await b('Save selected recall cards').tap();await t('Recall cards saved. Start a practice round whenever you like.').waitFor();await b('Review due cards').waitFor();
  const before=await stored();assert.equal(before.revisionQuestions.length,2);assert.equal(before.progress.length,0);
  step='save one remembered and one missed answer';
  await b('Review due cards').tap();await heading(first).waitFor();await grade('I remembered');await heading(second).waitFor();await grade('Practise again');await t('1 of 2 recalled').waitFor();await b('Log revision result').tap();await b('Revision result saved').waitFor();
  await b('Back to questions').tap();await t('0 due · 2 total').waitFor();
  let after=await stored();assert.equal(after.progress.length,1);assert.equal(after.progress[0].revisionRound.answers[1].recalled,false);
  step='cold return retains exact previously missed results';await reopen();
  if(process.env.LIFEQUEST_QA_BASELINE==='1'){assert.equal(await panel.count(),0);await shot('before',heading('Your recall cards'));console.log('BASELINE: after cold return, no saved missed-question selection');return;}
  await panel.waitFor();await panel.getByText('1 question to revisit',{exact:true}).waitFor();assert.deepEqual(await stored(),after);
  await shot('after',panel);const choose=panel.getByRole('button',{name:'Choose missed questions',exact:true});const box=await choose.boundingBox();assert(box&&box.height>=44&&box.x>=0&&box.x+box.width<=w);await choose.tap();
  const selection=page.getByTestId('revision-selection-review');await selection.getByText('1 selected',{exact:true}).waitFor();const chosen=page.getByTestId('revision-chosen-list');await chosen.getByText('1. '+second,{exact:true}).waitFor();assert.equal(await chosen.getByText('1. '+first,{exact:true}).count(),0);assert.deepEqual(await stored(),after);
  await shot('selected',selection);await b('Cancel selection').tap();assert.deepEqual(await stored(),after);await panel.waitFor();
  step='open saved missed-question review from X and select the exact card';
  await b('Home').tap();await b('Chat with X').tap();await f('Message X').waitFor();
  if(w===320){
   await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Revisit missed recall').tap();
  }else await ask('Which recall questions did I miss?');
  await page.getByText(/1 question to revisit across 1 saved card/).waitFor();await b('Open missed recall review').waitFor();
  if(w===390){
   // A peer changes the card after the chat result. The exact handoff must
   // refuse the old snapshot, then a new request may use the current one.
   const peer=await ctx.newPage();await peer.clock.install({time:now});await peer.goto(site+'#/cards');
   await peer.evaluate(({key,title})=>{const rows=JSON.parse(localStorage.getItem(key));rows.find(c=>c.title===title).nextStep='Updated in other tab';localStorage.setItem(key,JSON.stringify(rows));},{key,title});await peer.close();
   after=await stored();assert.equal(after.nextStep,'Updated in other tab');
   await b('Open missed recall review').tap();await page.getByText(/couldn’t verify the saved recall cards|saved recall cards changed/).waitFor();assert.deepEqual(await stored(),after);
   await page.reload();await f('Message X').waitFor();await ask('Show missed recall questions');await b('Open missed recall review').waitFor();
  }
  await b('Open missed recall review').tap();const queue=page.getByTestId('missed-recall-queue');await queue.waitFor();await queue.getByText('1 to revisit across 1 saved card.',{exact:true}).waitFor();
  await shot('missed-queue',queue);await queue.getByRole('button',{name:'Review missed card 1: '+title,exact:true}).tap();
  await selection.getByText('1 selected',{exact:true}).waitFor();await chosen.getByText('1. '+second,{exact:true}).waitFor();assert.deepEqual(await stored(),after);
  step='revisit the missed question and save an early result without advancing dates';
  await b('Start selected practice').tap();await heading(second).waitFor();await grade('I remembered');await t('1 of 1 recalled').waitFor();await b('Log revision result').tap();await b('Revision result saved').waitFor();const improved=await stored();
  assert.equal(improved.progress.length,2);assert.equal(improved.progress[0].revisionRound.answers.length,1);assert.equal(improved.progress[0].revisionRound.answers[0].question.id,after.revisionQuestions[1].id);assert.deepEqual(improved.revisionQuestions,after.revisionQuestions);
  await b('Back to questions').tap();await panel.getByText('No missed results to revisit',{exact:true}).waitFor();assert.equal(await choose.count(),0);await b('Back to missed review').tap();await queue.getByText('No matching missed results to revisit.',{exact:true}).waitFor();await reopen();await panel.getByText('No missed results to revisit',{exact:true}).waitFor();
  step='a new, unanswered question is not called missed';await b('Add question').tap();await f('Revision question').fill(third);await f('Revision answer').fill('A set sharing behavior');await b('Save question').tap();await t('1 due · 3 total').waitFor();await panel.getByText('No missed results to revisit',{exact:true}).waitFor();assert.equal(await choose.count(),0);
  if(w===390&&process.env.LIFEQUEST_QA_MULTICARD==='1'){
    step='ordinary Cards library and actual two-card X queue use exact missed questions';
    await b('Review due cards').tap();await heading(third).waitFor();await grade('Practise again');await t('0 of 1 recalled').waitFor();await b('Log revision result').tap();await b('Revision result saved').waitFor();await b('Back to questions').tap();await panel.getByText('1 question to revisit',{exact:true}).waitFor();
    const firstSaved=await stored();await b('Show all cards').tap();await b('Revisit missed questions (1)').tap();await queue.waitFor();await queue.getByText('1 to revisit across 1 saved card.',{exact:true}).waitFor();
    await b('Close recall queue').tap();await b('Home').tap();await b('Chat with X').tap();await f('Message X').waitFor();
    const secondTitle='Another recall exam',otherQuestion='What is a class invariant?';
    await ask('I have '+secondTitle+' on 2027-01-10');await heading('Review what’s on your plate').waitFor();await b('Save selected cards').tap();await heading('Review what’s on your plate').waitFor({state:'hidden'});
    await ask('Add recall cards to '+secondTitle+': Q: '+otherQuestion+' | A: A condition that stays true');await t('Recall cards from X').waitFor();await b('Review recall cards').tap();await b('Save selected recall cards').tap();await t('Recall cards saved. Start a practice round whenever you like.').waitFor();
    await b('Review due cards').tap();await heading(otherQuestion).waitFor();await grade('Practise again');await t('0 of 1 recalled').waitFor();await b('Log revision result').tap();await b('Revision result saved').waitFor();await b('Back to questions').tap();
    await b('Chat').tap();await f('Message X').waitFor();await ask('Show missed recall questions');await page.getByText(/2 questions to revisit across 2 saved cards/).waitFor();await b('Open missed recall review').tap();await queue.getByText('2 to revisit across 2 saved cards.',{exact:true}).waitFor();await shot('two-cards',queue);
    await queue.getByRole('button',{name:'Review missed card 2: '+secondTitle,exact:true}).tap();await chosen.getByText('1. '+otherQuestion,{exact:true}).waitFor();assert.equal(await chosen.getByText('1. '+third,{exact:true}).count(),0);
    assert.deepEqual(await stored(),firstSaved);await b('Cancel selection').tap();assert.deepEqual(await stored(),firstSaved);
  }
  if(w===430){
    step='signed-out and separate credential cannot see another user’s results';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await b('Cards').tap();await heading('Your cards').waitFor();assert.equal(await b('Open card: '+title).count(),0);assert.equal(await panel.count(),0);
  }
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(external,[]);console.log(w+'px actual credential saved missed recall selection, cancel, early retry and cold readback PASS');
 }catch(e){console.error('FAILED',step,(await page.locator('body').innerText().catch(()=>'' )).slice(-2200));await page.screenshot({path:out+'/failed-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
