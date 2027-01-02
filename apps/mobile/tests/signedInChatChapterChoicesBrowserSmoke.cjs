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
  await send('Study chapters 3–4');
  await f('Message X').waitFor();await page.waitForTimeout(1200);
  assert.equal(await review.count(),0);assert.equal(await page.getByTestId('chat-chapter-plan-choices').count(),0);await page.getByText(/Which saved exam and subject/).waitFor();assert.deepEqual(await stored(),before);
  await page.screenshot({path:out+'/before-'+w+'.png'});
  console.log('Baseline actual Chat output:',(await page.locator('body').innerText()).slice(-1600));return;
 }

 step='one actual available syllabus still requires explicit choice';
 const picker=page.getByTestId('chat-chapter-plan-choices'),cmd='Study chapters 3–4';
 await send(cmd);await picker.waitFor();await picker.getByRole('radio').first().waitFor();
 assert.equal(await picker.getByRole('radio').count(),1);assert.equal(await picker.getByRole('radio',{checked:true}).count(),0);
 assert.equal(await b('Review selected chapters').isDisabled(),true);assert.deepEqual(await stored(),before);
 await b('Close chapter choices').tap();await picker.waitFor({state:'detached'});
 await send('Study chapters 3–5');await page.getByText(/I couldn’t find a complete available match/).waitFor();
 assert.equal(await picker.count(),0);
 await send('Add chapters to '+otherTitle+': Statistics / Chapter 3 / 20 min; Statistics / Chapter 4 / 25 min');await page.getByTestId('chat-syllabus-review').waitFor();await b('Add 2 selected chapters').tap();await t('Saved 2 chapters to “'+otherTitle+'”. No study time or reminders were added.').waitFor();
 await send('Add chapters to '+examTitle+': Networks / Chapter 3 / 12 min; Networks / Chapter 4 / 13 min');await page.getByTestId('chat-syllabus-review').waitFor();await b('Add 2 selected chapters').tap();await t('Saved 2 chapters to “'+examTitle+'”. No study time or reminders were added.').waitFor();
 const initial=await stored();
 step='multiple actual matches; explicit card and subject selection';
 await send(cmd);await picker.waitFor();await picker.getByRole('radio').first().waitFor();
 assert.equal(await picker.getByRole('radio').count(),3);
 assert.equal(await b('Review selected chapters').isDisabled(),true);
 await send('yes');await page.getByText(/Choose or close the chapter choices first/).waitFor();
 assert.equal(await b('Review selected chapters').isDisabled(),true);assert.deepEqual(await stored(),initial);
 const choice=picker.getByRole('radio',{name:/QA chosen chapters, Networks/});await choice.tap();assert.equal(await choice.getAttribute('aria-checked'),'true');
 await picker.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/choices-'+w+'.png'});
 if(w===390){
  const changed=await page.evaluate(k=>{const a=JSON.parse(localStorage.getItem(k));a.find(c=>c.title==='QA chosen chapters').chapters.find(c=>c.subject==='Networks'&&c.title==='Chapter 3').estimatedMinutes=14;localStorage.setItem(k,JSON.stringify(a));return a;},key);
  await b('Review selected chapters').tap();await page.getByText(/Your saved chapters or calendar changed/).waitFor();await picker.waitFor({state:'detached'});assert.deepEqual(await stored(),changed);
  await page.reload();await b('Home').waitFor();await b('Home').tap();await chat();await send(cmd);await picker.waitFor();await choice.tap();
 }
 const pre=await stored();await b('Review selected chapters').tap();await heading(examTitle).waitFor();await review.getByText('2 selected chapters',{exact:true}).waitFor();
 await review.getByText('Networks: Chapter 3',{exact:true}).waitFor();await review.getByText('Networks: Chapter 4',{exact:true}).waitFor();assert.equal(await review.getByText('Algorithms: Chapter 3',{exact:true}).count(),0);
 assert.deepEqual(await stored(),pre);await page.screenshot({path:out+'/range-'+w+'.png'});
 await b('Chat').tap();await b('Discard draft and continue').tap();await f('Message X').waitFor();assert.deepEqual(await stored(),pre);
 await send(cmd);await picker.waitFor();await choice.tap();await b('Review selected chapters').tap();await review.getByText('2 selected chapters',{exact:true}).waitFor();
 step='explicit weekdays and capacity before ordinary Save';
 await page.getByRole('checkbox',{name:'Wed',exact:true}).tap();await page.getByRole('checkbox',{name:'Thu',exact:true}).tap();
 await f('Available syllabus minutes per day').fill('60');await b('Review syllabus plan').tap();await heading('Review chapter study dates').waitFor();assert.deepEqual(await stored(),pre);
 await b('Save syllabus study plan').tap();await t('Study dates saved to Agenda.').waitFor();
 const saved=await stored(),savedExam=await exam(),rows=savedExam.studyPlan.sessions,ids=savedExam.chapters.filter(c=>c.subject==='Networks'&&['Chapter 3','Chapter 4'].includes(c.title)).map(c=>c.id).sort();
 assert.deepEqual([...new Set(rows.map(r=>r.chapterId))].sort(),ids);assert.equal(rows.reduce((n,r)=>n+r.minutes,0),w===390?27:25);assert(rows.every(r=>r.onAgenda&&!r.complete&&!r.reminderTime&&r.day<savedExam.dueDate));
 assert.deepEqual(saved.find(c=>c.title===otherTitle),pre.find(c=>c.title===otherTitle));
 await page.reload();await heading('Project cards').waitFor();await b('Open card: '+examTitle).waitFor();await b('Open Agenda').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();
 const actual=page.getByTestId('agenda-study-section');await actual.getByRole('checkbox',{name:'Studied: Networks: Chapter 3',exact:true,checked:false}).first().waitFor();await actual.getByRole('checkbox',{name:'Studied: Networks: Chapter 4',exact:true,checked:false}).first().waitFor();
 await actual.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/agenda-'+w+'.png'});assert.deepEqual(await stored(),saved);
 await b('← Home').tap();await chat();await send(cmd);await picker.waitFor();assert.equal(await picker.getByRole('radio').count(),2);await b('Close chapter choices').tap();
 if(w===430){
  step='six exact matches through ordinary authored chapters and paging';
  await send('Add chapters to '+otherTitle+': Databases / Chapter 3 / 10 min; Databases / Chapter 4 / 10 min; Ethics / Chapter 3 / 10 min; Ethics / Chapter 4 / 10 min; Graphics / Chapter 3 / 10 min; Graphics / Chapter 4 / 10 min; Security / Chapter 3 / 10 min; Security / Chapter 4 / 10 min');
  await page.getByTestId('chat-syllabus-review').waitFor();await b('Add 8 selected chapters').tap();await t('Saved 8 chapters to “'+otherTitle+'”. No study time or reminders were added.').waitFor();
  const expanded=await stored();await send(cmd);await picker.waitFor();await picker.getByText('1–5 of 6 matches',{exact:true}).waitFor();
  await b('More matches').tap();await picker.getByText('6–6 of 6 matches',{exact:true}).waitFor();const sixth=picker.getByRole('radio').first();await sixth.tap();
  await b('Previous matches').tap();await picker.getByText(/match 6\)/).waitFor();assert.equal(await b('Review selected chapters').isDisabled(),false);await b('More matches').tap();assert.equal(await sixth.getAttribute('aria-checked'),'true');
  await page.screenshot({path:out+'/page2-'+w+'.png'});await b('Close chapter choices').tap();assert.deepEqual(await stored(),expanded);
  await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await b('Cards').tap();await t('No cards yet. Add an exam or ongoing project when you’re ready.').waitFor();await b('Home').tap();await chat();await send(cmd);await page.getByText(/I couldn’t find a complete available match/).waitFor();assert.equal(await picker.count(),0);assert.deepEqual(await stored(),expanded);}
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(bad,[]);
 console.log(w+'px bare Chat chapter plan explicit selection, peer refusal, exact save and cold readback PASS');
 }catch(e){console.error('FAILED at '+step,await page.locator('body').innerText().catch(()=>''),JSON.stringify({errors,writes,external,bad}));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
