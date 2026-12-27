const {openProjectCard,cardSection}=require('./projectNavigation.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-study-qa-shots';
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:'UTC',reducedMotion:w===430?'reduce':'no-preference'});
 try{
 const page=await ctx.newPage(),errors=[],network=[];
 page.on('pageerror',e=>errors.push(e.message));await ctx.route('https://lifequest-demo.invalid/**',route=>{network.push(route.request().url());return route.abort()});
 const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
 await page.clock.install({time:new Date('2026-12-23T10:00:00+05:00')});
 await page.goto(site+'?fixture=study-cards-qa');await t('No cards yet. Add an exam or ongoing project when you’re ready.').waitFor();
 await b('New card').tap();await b('Exam').tap();await f('Card name').fill('Native QA exam');await b('Save card').tap();await t('Native QA exam').waitFor();
 await cardSection(page,'Plan');await b('Open syllabus').tap();await b('Add chapter').tap();await f('Chapter subject').fill('Testing');await f('Chapter title').fill('Regression');await b('Study approach (optional)').tap();await page.getByRole('radio',{name:'Needs practice',exact:true}).tap();await page.getByRole('radio',{name:'Active recall',exact:true}).tap();await page.screenshot({path:out+'/study-approach-'+w+'.png'});await b('Save chapter').tap();await t('Chapter saved.').waitFor();
 await t('Confidence: Needs practice').waitFor();await t('Study method: Active recall').waitFor();await b('Plan study: Regression').tap();await t('Method in this block: Active recall').waitFor();await b('Save chapter study block').tap();await t('Study block added to Agenda.').waitFor();await t('0 studied · 30 planned · 0 min unplanned').waitFor();
 await page.screenshot({path:out+'/study-qa-chapter-'+w+'.png'});await b('Hide syllabus').tap();
 await cardSection(page,'Practice');await b('Open revision practice').tap();await b('Add question').tap();await f('Revision question').fill('Regression QA question');await b('Multiple choice type').tap();
 for(const [letter,value] of [['A','WrongQA'],['B','CorrectQA'],['C','OtherQA'],['D','LastQA']])await f('Option '+letter).fill(value);
 await page.getByRole('radio',{name:'Correct option B',exact:true}).tap();await f('Revision explanation').fill('CorrectQA follows the recorded rule.');await b('Link question to Regression').tap();await b('Save question').tap();
 await t('1 due · 1 total').waitFor();await b('Review due cards').tap();assert.equal(await t('CorrectQA follows the recorded rule.').count(),0);await page.getByRole('radio',{name:/WrongQA/}).tap();await b('Check answer').tap();await t('Not quite.').waitFor();await t('Answer: CorrectQA').waitFor();await t('CorrectQA follows the recorded rule.').waitFor();
 await page.screenshot({path:out+'/study-qa-graded-'+w+'.png'});await b('Next question').tap();await t('0 of 1 correct').waitFor();await b('Log revision result').tap();await b('Revision result saved').waitFor();await b('Back to questions').tap();await t('0 due · 1 total').waitFor();
 await page.reload();await openProjectCard(page,'Native QA exam');await cardSection(page,'Plan');await b('Open syllabus').tap();await t('0 studied · 30 planned · 0 min unplanned').waitFor();await t('Confidence: Needs practice').waitFor();await t('Study method: Active recall').waitFor();await b('Edit chapter: Regression').tap();await page.getByRole('radio',{name:'Getting there',exact:true}).tap();await page.getByRole('radio',{name:'Practice problems',exact:true}).tap();await b('Save chapter').tap();await t('Confidence: Getting there').waitFor();await t('Study method: Practice problems').waitFor();await b('Hide syllabus').tap();await cardSection(page,'Plan');await b('Weekly study plan').tap();await t('Study method: Active recall').waitFor();await b('Hide study plan').tap();await cardSection(page,'Practice');await b('Open revision practice').tap();await t('0 due · 1 total').waitFor();await b('Close revision practice').tap();await cardSection(page,'Records');await t('Revision practice: 0 of 1 correct.').waitFor();await cardSection(page,'Records');await b('View recall details').tap();await t('Chose: WrongQA · Correct: CorrectQA').waitFor();await t('Explanation: CorrectQA follows the recorded rule.').waitFor();
 await page.getByText('Chose: WrongQA · Correct: CorrectQA',{exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/study-qa-history-'+w+'.png'});
 await b('Switch fictional study owner').tap();await t('No cards yet. Add an exam or ongoing project when you’re ready.').waitFor();assert.equal(await t('Native QA exam').count(),0);
 await b('Switch fictional study owner').tap();await openProjectCard(page,'Native QA exam');
 // Finish and explicitly review a real local focus timer. The timer alone
 // never credits a chapter or a reward. Cancel and reload preserve it.
 const savedCard=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('@lifequest/project-cards/v1/offline-android-study-owner-a'))[0]);
 await cardSection(page,'Practice');await b('Focus for 15 min').tap();await b('Pause focus').waitFor();
 const clock=page.getByLabel(/^Focus time remaining /);await clock.waitFor();
 const initialClock=await clock.textContent(),savedTimer=(await savedCard()).focusSession;
 await page.clock.runFor(1200);assert.notEqual(await clock.textContent(),initialClock,'Visual seconds move without changing saved timer');
 assert.deepEqual((await savedCard()).focusSession,savedTimer);
 await page.clock.fastForward(5*60_000-1200);await b('Pause focus').tap();await cardSection(page,'Practice');await b('Resume focus').waitFor();
 await page.reload();await openProjectCard(page,'Native QA exam');await cardSection(page,'Practice');await b('Resume focus').waitFor();await cardSection(page,'Practice');await b('Resume focus').tap();await b('Pause focus').waitFor();
 await page.clock.fastForward(10*60_000);await b('Log focus session').tap();
 const review=page.getByTestId('focus-log-review');await review.waitFor();
 assert.equal((await savedCard()).studyPlan.sessions.filter(s=>s.complete).length,0);
 await b('Cancel focus review').tap();await b('Log focus session').tap();await review.waitFor();
 await review.getByRole('radio',{name:'Record study for Testing: Regression',exact:true}).tap();
 await b('Confirm focus log').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/focus-log-review-'+w+'.png'});
 await b('Confirm focus log').tap();await cardSection(page,'Records');await t('Focus session: 15 min.').waitFor();
 let saved=await savedCard();assert.equal(saved.focusSession,undefined);assert.equal(saved.studyPlan.sessions.length,2);
 assert.equal(saved.studyPlan.sessions.filter(s=>s.complete).length,1);
 const actual=saved.studyPlan.sessions.find(s=>s.complete);assert.equal(actual.chapterId,saved.chapters[0].id);assert.equal(actual.minutes,15);
 assert.equal(actual.completedOn,'2026-12-23');assert.equal(actual.onAgenda,false);assert.equal(actual.reminderTime,null);
 assert.equal(saved.progress.find(p=>p.focusLog).focusLog.studySessionId,actual.id);
 await cardSection(page,'Plan');await b('Open syllabus').tap();await t('15 studied · 30 planned · 0 min unplanned').waitFor();await b('Hide syllabus').tap();
 // Explicit link to a planned exact-duration block, not a duplicate new record.
 await cardSection(page,'Plan');await b('Weekly study plan').tap();await f('Study day').fill('2026-12-25');assert.equal(await f('Study day').inputValue(),'2026-12-25');await b('Study tomorrow').tap();assert.equal(await f('Study day').inputValue(),'2026-12-24');assert.equal(await b('Study tomorrow').getAttribute('aria-pressed'),'true');await b('Study today').tap();assert.equal(await f('Study day').inputValue(),'2026-12-23');await b('Study today').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/study-quick-dates-'+w+'.png'});await f('Study minutes').fill('15');await f('Study topic').fill('Focus match');await b('Add study session').tap();
 await b('Edit study session Focus match').waitFor();await b('Hide study plan').tap();
 await cardSection(page,'Practice');await b('Focus for 15 min').tap();await b('Pause focus').waitFor();await page.clock.fastForward(15*60_000);
 await b('Log focus session').tap();await review.getByRole('radio',{name:'Credit planned: Focus match · 15 min · No start time',exact:true}).tap();
 await b('Confirm focus log').tap();await cardSection(page,'Practice');await b('Focus for 15 min').waitFor();
 saved=await savedCard();assert.equal(saved.studyPlan.sessions.length,3);assert.equal(saved.studyPlan.sessions.filter(s=>s.complete).length,2);
 assert.equal(saved.studyPlan.sessions.find(s=>s.topic==='Focus match').complete,true);
 await page.reload();await openProjectCard(page,'Native QA exam');await cardSection(page,'Practice');await b('Focus for 15 min').waitFor();
 assert.equal((await savedCard()).progress.filter(p=>p.focusLog).length,2);
 await cardSection(page,'Plan');await b('Weekly study plan').tap();await t('This week: 30 min studied · 30 min still planned').waitFor();
 await b('Switch fictional study owner').tap();await t('No cards yet. Add an exam or ongoing project when you’re ready.').waitFor();
 await b('Switch fictional study owner').tap();await openProjectCard(page,'Native QA exam');await cardSection(page,'Practice');await b('Focus for 15 min').waitFor();
 // Save an explicit alert, keep its actual clock after reboot, and explain
 // the browser limitation after the editor closes. Ordinary study is not an alarm.
 await cardSection(page,'Plan');await b('Weekly study plan').tap();
 await b('Study tomorrow').tap();await f('Study topic').fill('Alert QA');
 await page.getByRole('checkbox',{name:'Set a reminder',exact:true}).tap();await f('Study reminder time').fill('20:00');await b('Add study session').tap();
 await t('Reminder time: 20:00').waitFor();await page.getByTestId('study-added-summary').waitFor();assert.equal(await f('Study topic').count(),0);
 const notice=page.getByTestId('study-alert-status');await notice.getByText(/Phone alerts require the installed app/).waitFor();
 const paint=await notice.evaluate(el=>({bg:getComputedStyle(el).backgroundColor,fg:getComputedStyle(el.querySelector('[aria-live="polite"]')).color}));
 const lum=c=>c.match(/\d+/g).slice(0,3).map(n=>{const v=+n/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
 assert((Math.max(lum(paint.bg),lum(paint.fg))+.05)/(Math.min(lum(paint.bg),lum(paint.fg))+.05)>=4.5);
 await notice.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/study-alert-notice-'+w+'.png'});
 await t('Reminder time: 20:00').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/study-alert-saved-'+w+'.png'});
 const opted=(await savedCard()).studyPlan.sessions.find(s=>s.topic==='Alert QA');assert.equal(opted.reminderTime,'20:00');assert.equal(opted.plannedTime,'20:00');
 await page.reload();await openProjectCard(page,'Native QA exam');await cardSection(page,'Plan');await b('Weekly study plan').tap();await notice.getByText(/Phone alerts require the installed app/).waitFor();
 await b('Switch fictional study owner').tap();await t('No cards yet. Add an exam or ongoing project when you’re ready.').waitFor();assert.equal(await notice.count(),0);
 await b('Switch fictional study owner').tap();await openProjectCard(page,'Native QA exam');await cardSection(page,'Plan');await b('Weekly study plan').tap();
 await notice.getByText(/Phone alerts require the installed app/).waitFor();await b('Edit study session Alert QA').tap();
 const editDay=page.getByTestId('study-edit-day'),editClock=page.getByTestId('study-edit-clock'),editReminder=page.getByTestId('study-edit-reminder');
 assert.equal(await editDay.inputValue(),opted.day);assert.equal(await editClock.getAttribute('aria-checked'),'true');assert.equal(await editReminder.getAttribute('aria-checked'),'true');
 await editReminder.tap();assert.equal(await editReminder.getAttribute('aria-checked'),'false');await b('Save study changes').tap();
 await t('Study time: 20:00 · No alert').waitFor();assert.equal(await notice.count(),0);const changed=(await savedCard()).studyPlan.sessions.find(s=>s.id===opted.id);assert.equal(changed.reminderTime,null);assert.equal(changed.plannedTime,'20:00');
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);console.log('Study QA '+w+'px: actual local card/chapter, date-only study, graded quiz, reviewed completed timer, exact planned/new chapter credit, reload, owner isolation and zero network PASS');
 }finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
