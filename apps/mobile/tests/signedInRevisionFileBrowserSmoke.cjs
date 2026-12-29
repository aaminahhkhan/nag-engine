const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const {openProjectCard}=require('./projectNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-recall-file';assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
const title='Imported recall exam',oldPrompt='Previously saved question',flashPrompt='What is a subnet?',quizPrompt='Which join preserves left rows?',skipPrompt='Skip this imported question';
const flash='Q: '+flashPrompt+' | A: A logical subdivision | Why: Divide an address range',quiz='Q: '+quizPrompt+' | A: Inner join | B: Left join | C: Cross join | Correct: B | Why: Left rows remain',skip='Q: '+skipPrompt+' | A: FICTIONAL unselected answer',source=[flash,quiz,skip].join('\n'),name='fictional-qa-import.txt';
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const errors=[],external=[],writes=[];let step='login';
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true}),editor=page.getByTestId('revision-batch-editor'),picker=page.getByTestId('revision-file-picker');
 const send=async text=>{await f('Message X').waitFor();await f('Message X').fill(text);await b('Send message').tap();};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const openBatch=async()=>{await b('Add several recall cards').tap();await heading('Draft several recall cards').waitFor();await picker.waitFor();};
 const choose=async(filename,mimeType,buffer)=>{const waiting=page.waitForEvent('filechooser');await b('Choose recall text file').tap();await (await waiting).setFiles({name:filename,mimeType,buffer:Buffer.isBuffer(buffer)?buffer:Buffer.from(buffer)});};
 const chooseGood=async()=>{await choose(name,'text/plain',source);await picker.getByText('3 valid cards · 2 flashcards · 1 quiz.',{exact:true}).waitFor();};
 const readyPractice=async()=>{await openProjectCard(page,title,{section:'Practice'});if(await b('Open revision practice').isVisible())await b('Open revision practice').tap();await b('Add several recall cards').waitFor();};
 await page.clock.install({time:clock});
 await page.addInitScript(()=>{window.__recallFileReads=0;const original=File.prototype.arrayBuffer;File.prototype.arrayBuffer=function(...args){window.__recallFileReads++;return original.apply(this,args);};});
 await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}if(['PATCH','DELETE'].includes(req.method())||/\/rpc\/(?:complete_occurrence|uncomplete_occurrence|save_reviewed|purchase|award|claim|create_chat_task|adjust_trust)/.test(u.pathname)||u.pathname.includes('/functions/v1/'))writes.push(u.pathname);return route.continue();});
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto(site);await login('agenda@example.invalid','Agenda Birch');await b('Chat with X').tap();await f('Message X').waitFor();
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner;
  const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key),card=async()=>(await read()).find(c=>c.title===title);
  step='author actual saved exam, chapter and older recall card';
  await send('I have '+title+' on 2027-01-04');await heading('Review what’s on your plate').waitFor();await b('Save selected cards').tap();await heading('Review what’s on your plate').waitFor({state:'hidden'});
  await send('Add chapters to '+title+': QA / Regression / 30 min');const syllabus=page.getByTestId('chat-syllabus-review');await syllabus.waitFor();await syllabus.getByRole('button',{name:'Add 1 selected chapter',exact:true}).tap();await t('Saved 1 chapter to “'+title+'”. No study time or reminders were added.').waitFor();
  await send('Add recall cards to '+title+': Q: '+oldPrompt+' | A: Earlier answer');await heading('Recall cards from X').waitFor();await b('Review recall cards').tap();await b('Save selected recall cards').tap();await t('Recall cards saved. Start a practice round whenever you like.').waitFor();await b('Add several recall cards').waitFor();
  let before=await card();assert.equal(before.revisionQuestions.length,1);assert.equal(before.progress.length,0);const old=before.revisionQuestions[0];
  step='manual draft survives invalid and discarded file choices';await openBatch();const unsaved='Q: Keep my unsaved draft | A: Original text';await f('Recall card list').fill(unsaved);
  const readCount=()=>page.evaluate(()=>window.__recallFileReads);
  if(w===320){
   const n=await readCount();await choose('fake.pdf','application/pdf','fictional');await picker.getByText('Choose one plain-text .txt or .md file.',{exact:true}).waitFor();assert.equal(await readCount(),n);assert.equal(await f('Recall card list').inputValue(),unsaved);
   await choose('big.txt','text/plain','x'.repeat(16385));await picker.getByText('Choose a nonempty text file of at most 16 KB.',{exact:true}).waitFor();assert.equal(await readCount(),n);
   await choose('invalid.txt','text/plain',Buffer.from([255,254]));await picker.getByText('This file is not valid UTF-8 plain text.',{exact:true}).waitFor();assert.equal(await readCount(),n+1);
  }
  await choose('bad.txt','text/plain',flash+'\nQ: Missing key | A: One | B: Two');await picker.getByText(/Nothing from the file was saved/).waitFor();assert.equal(await f('Recall card list').inputValue(),unsaved);assert.deepEqual(await card(),before);
  await chooseGood();assert.equal(await f('Recall card list').inputValue(),unsaved);assert.deepEqual(await card(),before);await picker.getByText(/replaces the unsaved text/).waitFor();await picker.evaluate(el=>el.scrollIntoView({block:'center'}));await page.screenshot({path:out+'/file-review-'+w+'.png'});
  await b('Discard selected file').tap();assert.equal(await f('Recall card list').inputValue(),unsaved);assert.deepEqual(await card(),before);
  const review=async()=>{await chooseGood();await b('Review imported recall cards').tap();await heading('Review recall cards').waitFor();await t('3 selected · 2 flashcards · 1 quiz').waitFor();await editor.getByText('B. Left join',{exact:true}).waitFor();await editor.getByText('Correct',{exact:true}).waitFor();};
  step='exact mixed preview, selected save and chapter';await review();
  if(w===390){
   step='concurrent saved-card update refuses imported stale review';
   const peer=await ctx.newPage();await peer.clock.install({time:clock});await peer.goto(site+'#/cards');
   await peer.evaluate(({key,title})=>{const data=JSON.parse(localStorage.getItem(key));data.find(c=>c.title===title).nextStep='Peer edit retained';localStorage.setItem(key,JSON.stringify(data));},{key,title});await peer.close();
   const expected=await card();assert.equal(expected.nextStep,'Peer edit retained');
   if(await b('Save selected recall cards').isEnabled())await b('Save selected recall cards').tap();
   await page.getByText(/saved card or profile calendar changed|Saved cards or the review changed|saved card changed. Reload|Could not confirm the local write/i).first().waitFor();
   assert.deepEqual(await card(),expected);await page.reload();await readyPractice();await openBatch();await review();before=expected;
  }
  const c=prompt=>page.getByRole('checkbox',{name:'Include '+prompt,exact:true});
  await c(skipPrompt).tap();await t('2 selected · 1 flashcard · 1 quiz').waitFor();await page.getByRole('radio',{name:'Recall batch QA: Regression',exact:true}).tap();
  await c(quizPrompt).evaluate(el=>el.scrollIntoView({block:'center'}));await page.screenshot({path:out+'/mixed-recall-review-'+w+'.png'});assert.deepEqual(await card(),before);
  await b('Save selected recall cards').tap();await t('Recall cards saved. Start a practice round whenever you like.').waitFor();
  const saved=await card();assert.equal(saved.revisionQuestions.length,3);assert.deepEqual(saved.revisionQuestions[0],old);assert.deepEqual(saved.progress,before.progress);
  assert.deepEqual(saved.revisionQuestions.slice(1).map(({id,...r})=>r),[{prompt:flashPrompt,answer:'A logical subdivision',explanation:'Divide an address range',chapterId:saved.chapters[0].id},{prompt:quizPrompt,answer:'Left join',explanation:'Left rows remain',chapterId:saved.chapters[0].id,choices:['Inner join','Left join','Cross join'],correctChoice:1}]);
  assert(!JSON.stringify(saved).includes(name)&&!JSON.stringify(saved).includes(skipPrompt)&&!JSON.stringify(saved).includes('FICTIONAL unselected')&&!JSON.stringify(saved).includes(unsaved));
  step='actual quiz practice safely shuffles options and checks exact authored key';
  await b('Practice only: '+quizPrompt).tap();await heading(quizPrompt).waitFor();assert.equal(await t('Left rows remain').count(),0);
  await page.getByRole('radio',{name:/Inner join$/}).tap();await b('Check answer').tap();await t('Not quite.').waitFor();await t('Answer: Left join').waitFor();await t('Left rows remain').waitFor();await page.screenshot({path:out+'/real-quiz-result-'+w+'.png'});
  await b('Next question').tap();await t('0 of 1 correct').waitFor();await b('Log revision result').tap();await b('Revision result saved').waitFor();await b('Back to questions').tap();
  let practised=await card();assert.deepEqual(practised.revisionQuestions[0],old);assert.equal(practised.revisionQuestions[2].schedule.stage,0);assert.equal(practised.progress[0].revisionRound.answers[0].selectedChoice,0);assert.equal(practised.progress[0].revisionRound.answers[0].recalled,false);
  if(w===390){step='same explicit mixed syntax from ordinary X chat';await b('Home').tap();await b('Chat with X').tap();await send('Add recall cards to '+title+': Q: Typed quiz? | A: Wrong typed option | B: Right typed option | Correct: B');await heading('Recall cards from X').waitFor();await b('Review recall cards').tap();await editor.getByText('B. Right typed option',{exact:true}).waitFor();await b('Save selected recall cards').tap();await t('Recall cards saved. Start a practice round whenever you like.').waitFor();const typed=await card();assert.deepEqual(typed.revisionQuestions.slice(0,3),practised.revisionQuestions);assert.deepEqual(typed.progress,practised.progress);assert.equal(typed.revisionQuestions.at(-1).answer,'Right typed option');assert.equal(typed.revisionQuestions.at(-1).correctChoice,1);practised=typed;}
  await page.reload();await readyPractice();assert.deepEqual(await card(),practised);
  if(w===430){step='another actual signed-in owner cannot see imported questions';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await b('Cards').tap();await page.getByTestId('project-card-library').waitFor();assert.equal(await t(title).count(),0);assert.deepEqual(await card(),practised);}
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(writes,[]);console.log(w+'px actual credential mixed recall file preview, explicit selection, exact saved quiz grading, reload and private owner isolation PASS');
 }catch(e){console.error('FAILED',step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-4500));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
