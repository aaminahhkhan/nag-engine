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
 const examTitle='QA syllabus subjects',otherTitle='QA other exam';
 const card=async name=>{await b('Cards').tap();return await openProjectCard(page,name,{section:'Plan'});};
 await page.clock.install({time:clock});await page.goto(site);await login('agenda@example.invalid','Agenda Birch');await chat();
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner,stored=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key);
 const exam=async()=> (await stored()).find(c=>c.title===examTitle);
 step='author two actual exams and a six-chapter three-subject syllabus';
 await send('Add cards: exam: '+examTitle+' due 2027-01-04; exam: '+otherTitle+' due 2027-01-07');await page.getByTestId('card-batch-review').waitFor();await b('Save selected cards').tap();await t('Saved 2 new cards. No tasks moved or reminders were scheduled.').waitFor();
 await send('Add chapters to '+otherTitle+': Other / Existing block / 20 min');await page.getByTestId('chat-syllabus-review').waitFor();await b('Add 1 selected chapter').tap();await t('Saved 1 chapter to “'+otherTitle+'”. No study time or reminders were added.').waitFor();
 await send('Add chapters to '+examTitle+': Testing / Coverage / 40 min; testing / Regression / 30 min; Testing / Boundaries / 20 min; Networks / Coverage / 40 min; Networks / Routing / 20 min; Design / Models / 25 min');
 await page.getByTestId('chat-syllabus-review').waitFor();await b('Add 6 selected chapters').tap();await b('Open saved syllabus').tap();await heading(examTitle).waitFor();
 const syllabus=page.getByTestId('exam-syllabus');await syllabus.getByRole('button',{name:'Open syllabus',exact:true}).tap();
 const base=await stored(),subjects=page.getByTestId('syllabus-subjects-browse'),testing=subjects.getByRole('button',{name:'Open subject: Testing',exact:true});
 if(process.env.LIFEQUEST_QA_BEFORE==='1'){
  await syllabus.getByRole('button',{name:'Plan study: Coverage',exact:true}).first().waitFor();
  assert.equal(await subjects.count(),0);await syllabus.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/before-'+w+'.png'});console.log('Baseline: all six chapters are exposed in one unfiltered list.');return;
 }
 await subjects.waitFor();assert.equal(await subjects.getByRole('button').count(),3);
 assert.equal(await syllabus.getByRole('button',{name:'Plan study: Coverage',exact:true}).count(),0);
 await testing.getByText('0/3 reviewed · 0 recall due',{exact:true}).waitFor();await testing.getByText('90m',{exact:true}).waitFor();await testing.scrollIntoViewIfNeeded();
 await page.screenshot({path:out+'/subjects-rows-'+w+'.png'});await heading('Your subjects').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/subjects-'+w+'.png'});
 const testBounds=await testing.boundingBox();assert(testBounds&&testBounds.height>=44&&testBounds.width>=44);assert.deepEqual(await stored(),base);
 if(w===320){await b('Show all chapters').tap();assert.equal(await syllabus.getByRole('button',{name:'Plan study: Coverage',exact:true}).count(),2);await b('Browse subjects').tap();await testing.waitFor();assert.deepEqual(await stored(),base);}

 step='focus exact subject, cancel add, mark one chapter reviewed';
 if(w===430){await testing.focus();await page.keyboard.press('Enter');}else await testing.tap();
 await syllabus.getByRole('heading',{name:'Testing',exact:true}).waitFor();assert.equal(await syllabus.getByRole('button',{name:'Plan study: Coverage',exact:true}).count(),1);assert.equal(await syllabus.getByRole('heading',{name:'Routing',exact:true}).count(),0);
 await syllabus.getByRole('button',{name:'Add chapter',exact:true}).tap();assert.equal(await f('Chapter subject').inputValue(),'Testing');assert.equal(await syllabus.getByRole('button',{name:'Hide syllabus',exact:true}).isEnabled(),false);await b('Cancel chapter edit').tap();assert.deepEqual(await stored(),base);
 await syllabus.getByRole('button',{name:'Edit chapter: Regression',exact:true}).tap();await page.getByRole('radio',{name:'Reviewed',exact:true}).tap();await b('Save chapter').tap();await syllabus.getByText('Reviewed · 30 min estimated',{exact:true}).waitFor();
 await syllabus.getByText('1/3 reviewed · 0 recall due',{exact:true}).waitFor();await syllabus.getByText('60m',{exact:true}).waitFor();
 await syllabus.getByRole('button',{name:'Plan study: Coverage',exact:true}).tap();await f('Chapter study minutes').fill('15');await f('Chapter study day').fill(today);await b('Save chapter study block').tap();await t('Study block added to Agenda.').waitFor();await syllabus.getByText('15m',{exact:true}).waitFor();
 await syllabus.getByRole('button',{name:'Back to subjects',exact:true}).tap();await testing.waitFor();await testing.getByText('15m',{exact:true}).waitFor();await testing.getByText('45m',{exact:true}).waitFor();
 await b('Chat').tap();await f('Message X').waitFor();await b('Home').tap();await b('Agenda').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();const check=page.getByRole('checkbox',{name:'Studied: Testing: Coverage',exact:true});await check.tap();await page.getByRole('checkbox',{name:'Studied: Testing: Coverage',exact:true,checked:true}).waitFor();
 await b('← Home').tap();await card(examTitle);await syllabus.getByRole('button',{name:'Open syllabus',exact:true}).tap();await testing.waitFor();
 await testing.getByText('15m',{exact:true}).waitFor();assert((await testing.innerText()).includes('credited'));await testing.tap();await syllabus.getByText('15 studied · 0 planned · 25 min unplanned',{exact:true}).waitFor();
 step='actual other-exam block reserves time';
 await b('Home').tap();await card(otherTitle);const otherSyllabus=page.getByTestId('exam-syllabus');await otherSyllabus.getByRole('button',{name:'Open syllabus',exact:true}).tap();await otherSyllabus.getByRole('button',{name:'Plan study: Existing block',exact:true}).tap();await f('Chapter study day').fill(today);await f('Chapter study minutes').fill('20');await b('Save chapter study block').tap();await t('Study block added to Agenda.').waitFor();
 const prePlan=await stored();await b('Home').tap();await card(examTitle);
 step='selected subject-only weekly plan retains all other reservations and review';
 await b('Plan syllabus over weeks').tap();await b('Choose subject').tap();
 const pick=page.getByTestId('syllabus-subjects-plan');await pick.getByRole('radio',{name:'Plan subject: Networks',exact:true}).tap();
 await page.getByTestId('syllabus-planning-scope').getByText('Networks',{exact:true}).waitFor();
 await page.getByRole('checkbox',{name:'Wed',exact:true}).tap();await page.getByRole('checkbox',{name:'Thu',exact:true}).tap();
 await f('Available syllabus minutes per day').fill('60');await b('Review syllabus plan').tap();await heading('Review chapter study dates').waitFor();await t('SELECTED SUBJECT ONLY').waitFor();
 const review=page.getByTestId('syllabus-study-review');assert.equal(await review.getByText(/^Testing: .* · \d+ min/).count(),0);assert.equal(await review.getByText(/^Design: .* · \d+ min/).count(),0);
 const first=await b('Skip study date '+today).locator('..').innerText();assert(first.includes('Networks:'));const mins=[...first.matchAll(/ · (\d+) min/g)].reduce((sum,x)=>sum+Number(x[1]),0);assert.equal(mins,30,'Other exam and both five-minute buffers must reserve time');
 await b('Skip study date '+today).tap();assert.equal(await b('Skip study date '+today).count(),0);await t('SELECTED SUBJECT ONLY').waitFor();await b('Restore skipped dates').tap();await b('Skip study date '+today).waitFor();
 assert.deepEqual(await stored(),prePlan);await t('SELECTED SUBJECT ONLY').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/scope-review-'+w+'.png'});
 assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));
 await b('Save syllabus study plan').tap();await t('Study dates saved to Agenda.').waitFor();
 const saved=await stored(),savedExam=await exam(),original=prePlan.find(c=>c.title===examTitle),newRows=savedExam.studyPlan.sessions.filter(s=>!original.studyPlan.sessions.some(old=>old.id===s.id));
 assert.equal(newRows.reduce((n,s)=>n+s.minutes,0),60);assert(newRows.every(s=>s.onAgenda&&!s.complete&&!s.reminderTime&&savedExam.chapters.find(c=>c.id===s.chapterId).subject==='Networks'));
 assert.deepEqual(saved.find(c=>c.title===otherTitle),prePlan.find(c=>c.title===otherTitle));assert.deepEqual(savedExam.chapters,original.chapters);
 await page.reload();await openProjectCard(page,examTitle,{section:'Plan'});await syllabus.getByRole('button',{name:'Open syllabus',exact:true}).tap();
 const net=subjects.getByRole('button',{name:'Open subject: Networks',exact:true});await net.getByText('60m',{exact:true}).waitFor();assert.deepEqual(await stored(),saved);await net.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/saved-subjects-'+w+'.png'});
 if(w===390){
  step='peer changed selected subject while review open, do not save stale plan';
  await b('Hide syllabus').tap();await b('Plan syllabus over weeks').tap();await b('Choose subject').tap();await page.getByTestId('syllabus-subjects-plan').getByRole('radio',{name:'Plan subject: Design',exact:true}).tap();
  await page.getByRole('checkbox',{name:'Wed',exact:true}).tap();await page.getByRole('checkbox',{name:'Thu',exact:true}).tap();await f('Available syllabus minutes per day').fill('60');
  await b('Review syllabus plan').tap();await t('SELECTED SUBJECT ONLY').waitFor();
  const changed=await page.evaluate(k=>{const rows=JSON.parse(localStorage.getItem(k));rows.find(c=>c.title==='QA syllabus subjects').chapters.find(c=>c.subject==='Design').subject='Renamed Design';localStorage.setItem(k,JSON.stringify(rows));return rows;},key);
  await b('Save syllabus study plan').tap();await page.getByText(/Could not save|Study needs or availability changed|selected subject changed|Saved cards or the review changed/).first().waitFor();
  assert.deepEqual(await stored(),changed);
 }
 if(w===430){
  step='long subject list pagination preserves exact identities and saved plans';
  await b('Home').tap();await chat();
  await send('Add chapters to '+examTitle+': Algorithms / Sort / 10 min; Security / Authentication / 20 min; Writing / Outline / 15 min');await page.getByTestId('chat-syllabus-review').waitFor();await b('Add 3 selected chapters').tap();await b('Open saved syllabus').tap();await heading(examTitle).waitFor();await b('Open syllabus').tap();await subjects.waitFor();
  assert.equal(await subjects.getByRole('button',{name:/Open subject:/}).count(),5);
  await subjects.getByRole('button',{name:'Next subjects',exact:true}).tap();const writing=subjects.getByRole('button',{name:'Open subject: Writing',exact:true});await writing.waitFor();
  await writing.tap();await syllabus.getByRole('heading',{name:'Outline',exact:true}).waitFor();assert.equal(await syllabus.getByRole('heading',{name:'Authentication',exact:true}).count(),0);
  const pagedSaved=await stored();assert.deepEqual(pagedSaved.find(c=>c.title===examTitle).studyPlan,savedExam.studyPlan);
  step='other owner cannot read saved subject plan';await b('Chat').tap();await f('Message X').waitFor();await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await b('Cards').tap();await t('No cards yet. Add an exam or ongoing project when you’re ready.').waitFor();assert.equal(await subjects.count(),0);assert.deepEqual(await stored(),pagedSaved);}
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(bad,[]);
 console.log(w+'px actual subject grouping, reviewed-vs-credited, exact scope plan and existing capacity, cold and zero rewards PASS');
 }catch(e){console.error('FAILED at '+step,await page.locator('body').innerText().catch(()=>''),JSON.stringify({errors,writes,external,bad}));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
