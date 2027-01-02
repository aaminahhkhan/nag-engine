const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const {openProjectCard}=require('./projectNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-syllabus-subjects';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});const today=clock.toISOString().slice(0,10),tomorrow=new Date(+clock+86400000).toISOString().slice(0,10);
(async()=>{const browser=await chromium.launch({headless:true});let step='login';try{
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage(),errors=[],writes=[],external=[],bad=[];
 try{
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(new URL(r.url()).origin===fixture&&r.status()>=400)bad.push(new URL(r.url()).pathname);});
 await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin!==new URL(site).origin&&u.origin!==fixture){external.push(u.origin);return route.abort();}if(u.origin===fixture&&(/\/rpc\/(.*(?:task_creation|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|create_task|delete_task|claim_reward))/.test(u.pathname)||['PATCH','DELETE'].includes(req.method())))writes.push(u.pathname);return route.continue();});
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true});
 const send=async value=>{await f('Message X').fill(value);await b('Send message').tap();};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const chat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor();};
 const examTitle='QA chosen chapters',otherTitle='QA other exam';
 const card=async name=>{await b('Cards').tap();return await openProjectCard(page,name,{section:'Plan'});};
 await page.clock.install({time:clock});await page.goto(site);await login('agenda@example.invalid','Agenda Birch');await chat();
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner,stored=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key);
 const exam=async()=> (await stored()).find(c=>c.title===examTitle);
 step='author two actual exams and a cross-subject syllabus';
 await send('Add cards: exam: '+examTitle+' due 2027-01-04; exam: '+otherTitle+' due 2027-01-07');await page.getByTestId('card-batch-review').waitFor();await b('Save selected cards').tap();await t('Saved 2 new cards. No tasks moved or reminders were scheduled.').waitFor();
 await send('Add chapters to '+otherTitle+': Other / Existing block / 20 min');await page.getByTestId('chat-syllabus-review').waitFor();await b('Add 1 selected chapter').tap();await t('Saved 1 chapter to “'+otherTitle+'”. No study time or reminders were added.').waitFor();
 await send('Add chapters to '+examTitle+': Testing / Coverage / 40 min; Testing / Regression / 30 min; Testing / Boundaries / 20 min; Networks / Coverage / 40 min; Networks / Routing / 20 min; Design / Models / 25 min');
 await page.getByTestId('chat-syllabus-review').waitFor();await b('Add 6 selected chapters').tap();await t('Saved 6 chapters to “'+examTitle+'”. No study time or reminders were added.').waitFor();
 await send('Add chapters to '+examTitle+': Algorithms / Chapter 1 / 15 min; Algorithms / Chapter 2 / 15 min; Algorithms / Chapter 3 / 15 min; Algorithms / Chapter 4 / 15 min');await page.getByTestId('chat-syllabus-review').waitFor();await b('Add 4 selected chapters').tap();await b('Open saved syllabus').tap();await heading(examTitle).waitFor();
 const syllabus=page.getByTestId('exam-syllabus');await syllabus.getByRole('button',{name:'Open syllabus',exact:true}).tap();

 await b('Hide syllabus').tap();await b('Chat').tap();await f('Message X').waitFor();await b('Home').tap();await card(otherTitle);await b('Open syllabus').tap();
 await b('Plan study: Existing block').tap();await f('Chapter study day').fill(today);await f('Chapter study minutes').fill('20');await b('Save chapter study block').tap();await t('Study block added to Agenda.').waitFor();
 await b('Home').tap();await chat();
 const before=await stored(),review=page.getByTestId('syllabus-study-review');
 if(process.env.LIFEQUEST_QA_BEFORE==='1'){
  await send('Study chapters 3–4 in Algorithms for exam '+examTitle);
  await f('Message X').waitFor();await page.waitForTimeout(1200);
  assert.equal(await review.count(),0);assert.deepEqual(await stored(),before);
  await page.screenshot({path:out+'/before-'+w+'.png'});
  console.log('Baseline actual Chat output:',(await page.locator('body').innerText()).slice(-1600));return;
 }
 step='ambiguous and missing range refuse without creating anything';
 await send('Study chapters 3–5');await page.getByText(/Which saved exam and subject/).waitFor();
 await send('Study chapters 3–5 in Algorithms for exam '+examTitle);await page.getByText(/couldn’t find every requested chapter/).waitFor();
 assert.deepEqual(await stored(),before);
 step='exact named chapter range from Chat opens ordinary planner';
 const command='Study chapters 3–4 in Algorithms for exam '+examTitle;
 await send(command);await heading(examTitle).waitFor();
 await review.getByText('2 selected chapters',{exact:true}).waitFor();
 await review.getByText('Algorithms: Chapter 3',{exact:true}).waitFor();await review.getByText('Algorithms: Chapter 4',{exact:true}).waitFor();
 assert.equal(await review.getByText('Algorithms: Chapter 2',{exact:true}).count(),0);
 const firstChapter=await review.getByText('Algorithms: Chapter 3',{exact:true}).boundingBox(),lastChapter=await review.getByText('Algorithms: Chapter 4',{exact:true}).boundingBox();
 assert(firstChapter&&lastChapter&&firstChapter.y>=0&&lastChapter.y+lastChapter.height<=h-8,'selected chapter names should be in the initial viewport');
 await page.screenshot({path:out+'/range-'+w+'.png'});
 assert.deepEqual(await stored(),before);
 await b('Chat').tap();await b('Discard draft and continue').tap();await f('Message X').waitFor();assert.deepEqual(await stored(),before);
 await send(command);await review.getByText('2 selected chapters',{exact:true}).waitFor();
 await b('Close chapter planning').tap();await b('Plan syllabus over weeks').tap();await review.getByText('All subjects',{exact:true}).waitFor();assert.deepEqual(await stored(),before);
 await b('Close chapter planning').tap();await b('Chat').tap();await f('Message X').waitFor();
 // Named chapters through the same route, including a duplicated title in another subject.
 step='quoted exact chapter names, capacity, reviewed confirmation and cold readback';
 const names='Study chapters "Coverage", "Regression" for exam '+examTitle+' | Testing';
 await send(names);await heading(examTitle).waitFor();await review.getByText('Testing: Coverage',{exact:true}).waitFor();await review.getByText('Testing: Regression',{exact:true}).waitFor();
 assert.equal(await review.getByText('Networks: Coverage',{exact:true}).count(),0);
 await page.getByRole('checkbox',{name:'Wed',exact:true}).tap();await page.getByRole('checkbox',{name:'Thu',exact:true}).tap();
 await f('Available syllabus minutes per day').fill('60');await b('Review syllabus plan').tap();await heading('Review chapter study dates').waitFor();
 await t('SELECTED CHAPTERS ONLY').waitFor();assert.deepEqual(await stored(),before);
 await t('SELECTED CHAPTERS ONLY').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/review-'+w+'.png'});
 if(w===390){
  const changed=await page.evaluate(k=>{const a=JSON.parse(localStorage.getItem(k));a.find(c=>c.title==='QA chosen chapters').chapters.find(c=>c.subject==='Testing'&&c.title==='Coverage').estimatedMinutes=45;localStorage.setItem(k,JSON.stringify(a));return a;},key);
  await b('Save syllabus study plan').tap();await page.getByText(/Could not save|Saved cards or the review changed|saved chapters changed|Study needs or availability changed/).first().waitFor();assert.deepEqual(await stored(),changed);
  await page.reload();await heading('Project cards').waitFor();await b('Open card: '+examTitle).waitFor();await b('Home').tap();await chat();await send(names);await heading(examTitle).waitFor();
  await page.getByRole('checkbox',{name:'Wed',exact:true}).tap();await page.getByRole('checkbox',{name:'Thu',exact:true}).tap();
  await f('Available syllabus minutes per day').fill('60');await b('Review syllabus plan').tap();await heading('Review chapter study dates').waitFor();
 }
 const pre=await stored();await b('Save syllabus study plan').tap();await t('Study dates saved to Agenda.').waitFor();
 const saved=await stored(),savedExam=await exam(),ids=savedExam.chapters.filter(c=>c.subject==='Testing'&&['Coverage','Regression'].includes(c.title)).map(c=>c.id).sort(),rows=savedExam.studyPlan.sessions;
 assert.deepEqual([...new Set(rows.map(r=>r.chapterId))].sort(),ids);assert.equal(rows.reduce((n,r)=>n+r.minutes,0),w===390?75:70);
 assert(rows.every(r=>r.onAgenda&&!r.complete&&!r.reminderTime&&r.day<savedExam.dueDate));
 assert.deepEqual(savedExam.chapters,pre.find(c=>c.title===examTitle).chapters);assert.deepEqual(saved.find(c=>c.title===otherTitle),pre.find(c=>c.title===otherTitle));
 await page.reload();await heading('Project cards').waitFor();await b('Open card: '+examTitle).waitFor();await b('Open Agenda').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();
 const actual=page.getByTestId('agenda-study-section');await actual.getByRole('checkbox',{name:'Studied: Testing: Coverage',exact:true,checked:false}).first().waitFor();await actual.getByRole('checkbox',{name:'Studied: Testing: Regression',exact:true,checked:false}).first().waitFor();
 assert.equal(await actual.getByRole('checkbox',{name:'Studied: Networks: Coverage',exact:true}).count(),0);assert.deepEqual(await stored(),saved);
 await actual.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/agenda-'+w+'.png'});
 await b('← Home').tap();
 if(w===430){await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await b('Cards').tap();await t('No cards yet. Add an exam or ongoing project when you’re ready.').waitFor();await b('Home').tap();await chat();await send(names);await page.getByText(/couldn’t find every requested chapter/).waitFor();assert.deepEqual(await stored(),saved);}
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(bad,[]);
 console.log(w+'px named Chat chapter plan, ambiguity, cancel, exact save and cold readback PASS');
 }catch(e){console.error('FAILED at '+step,await page.locator('body').innerText().catch(()=>''),JSON.stringify({errors,writes,external,bad}));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
