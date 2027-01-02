const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-exam-owner-shots';
const width=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),height=width===320?700:width===430?900:844;
const fixture='http://127.0.0.1:18765',email='fresh@example.invalid',zone='Asia/Karachi';
const fixedClock=process.env.LIFEQUEST_QA_FIXED_NOW;if(!fixedClock)throw Error('Set same explicit synthetic clock for loopback fixture and journey');
const baseTime=new Date(fixedClock);assert(Number.isFinite(baseTime.getTime()));
const today=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(baseTime);
const next=new Date(today+'T00:00:00Z');next.setUTCDate(next.getUTCDate()+1);const dueDay=next.toISOString().slice(0,10);
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,timezoneId:width===430?'UTC':zone,reducedMotion:width===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],external=[],rpc=[],bad=[];
 const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),heading=name=>page.getByRole('heading',{name,exact:true});
 let stage='signup',owner;const checkpoint=async name=>{stage=name;assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/'+name+'-'+width+'.png'});console.log('PASS stage',width,name);};
 const send=async value=>{await f('Message X').fill(value);await b('Send message').tap();};
 const chat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor();};
 const auth=async()=>page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))?.[1]||'null'));
 const read=async()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),'@lifequest/project-cards/v1/'+owner),card=async()=>(await read()).find(x=>x.title==='Software exam');
 const visibleAction=async(locator)=>{const rect=await locator.boundingBox();assert(rect&&rect.y>=0&&rect.y+rect.height<=height&&rect.x>=0&&rect.x+rect.width<=width&&rect.height>=44,JSON.stringify(rect));assert(await locator.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),'action is covered by another control');};
 const section=async name=>{const tab=page.getByRole('tab',{name:'Card '+name.toLowerCase(),exact:true});if(await tab.getAttribute('aria-selected')!=='true')await tab.tap();};
 const credentials=async(address)=>{await f('Email').fill(address);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');};
 try{
  page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{const u=new URL(r.url());if(u.origin===fixture&&u.pathname.includes('/rpc/'))rpc.push({name:u.pathname.split('/').at(-1),status:r.status(),body:r.request().postDataJSON()});if(u.origin===fixture&&r.status()>=400)bad.push({path:u.pathname,status:r.status()});});
  await ctx.route('**/*',route=>{const origin=new URL(route.request().url()).origin;if(origin===new URL(site).origin||origin===fixture)return route.continue();external.push(origin);return route.abort();});
  await page.clock.install({time:baseTime});await page.goto(site);await b('Create an account').tap();await credentials(email);await b('Create account').tap();await f('What X should call you').fill('Study Nora');await b('Next').tap();await b('Next').tap();await page.getByRole('radio',{name:/Tasks only for now/}).tap();await b('Next').tap();await f('LifeQuest time zone').fill(zone);await b('Start').tap();await page.getByTestId('starter-plan-invitation').waitFor();owner=(await auth()).user.id;
  await b('Make first plan').tap();await page.getByRole('tab',{name:'Goal',exact:true}).tap();await f('Goal name').fill('Software exam');await page.getByRole('radio',{name:'Exam goal',exact:true}).tap();await f('Goal deadline (optional)').fill(dueDay);await f('Next step (optional)').fill('Review chapters');await b('Review first plan').tap();await heading('Review first plan').waitFor();await b('Confirm first plan').tap();await heading('Your plan is saved').waitFor();await b('Back to Home').tap();await chat();await checkpoint('01-exam-created');
  await send('Add chapters to Software exam: Testing / Regression / 30 min; Testing / Boundaries / 30 min');const syllabusReview=page.getByTestId('chat-syllabus-review');await syllabusReview.waitFor();assert.equal((await card()).chapters,undefined);await syllabusReview.getByRole('button',{name:'Add 2 selected chapters',exact:true}).tap();await t('Saved 2 chapters to “Software exam”. No study time or reminders were added.').waitFor();assert.equal((await card()).chapters.length,2);await b('Open saved syllabus').tap();await heading('Software exam').waitFor();await b('Open syllabus').tap();
  for(const name of ['Regression','Boundaries']){await b('Plan study: '+name).tap();await f('Chapter study day').waitFor();assert.equal(await f('Chapter study day').inputValue(),today);await b('Save chapter study block').tap();await t('Study block added to Agenda.').waitFor();await heading(name).waitFor();}
  const firstPlan=(await card()).studyPlan.sessions;assert.equal(firstPlan.length,2);assert(firstPlan.every(s=>s.minutes===30&&s.onAgenda&&!s.complete));await checkpoint('02-linked-chapters');
  await b('Chat').tap();await f('Message X').waitFor();await b('Home').tap();await chat();await send('Set aside time for rest today at 16:00 for 20 min');await f('Window start').waitFor();await b('Save window').tap();await t('Rest').waitFor();await b('Chat').tap();
  await send('Plan my study today from 16:10 to 18:00');await f('Free window start').waitFor();await b('Review study times').tap();const plan=page.getByTestId('study-slot-review');await plan.waitFor();const choices=await plan.getByRole('checkbox').all();assert.equal(choices.length,2);const labels=await Promise.all(choices.map(x=>x.getAttribute('aria-label')));console.log('slot proposals',JSON.stringify(labels));assert(labels.every(x=>!x.includes('16:10')),'protected time must not receive a block');assert((await card()).studyPlan.sessions.every(s=>!s.plannedTime));await checkpoint('03-study-review');await b('Save selected study times').tap();await t('Study times saved. No reminders were enabled.').waitFor();
  const sessions=(await card()).studyPlan.sessions;assert.equal(sessions.length,2);assert(sessions.every(x=>x.plannedTime&&x.plannedTime>='16:20'&&!x.reminderTime&&!x.complete));const regression=sessions.find(x=>x.topic.includes('Regression')),boundary=sessions.find(x=>x.topic.includes('Boundaries'));await page.getByRole('checkbox',{name:'Studied: '+regression.topic,exact:true}).waitFor();
  if(process.env.LIFEQUEST_EXPECT_GAP!=='1'){
   await page.getByTestId('study-today-summary').getByText('0 / 60 min',{exact:true}).waitFor();
   assert.equal(await f('Free window start').count(),0,'successful plan collapses');
   assert.equal(await b('Add task').count(),0,'Study does not present the task-only dock');
   await visibleAction(b('Open project cards'));
   const first=[...sessions].sort((a,b)=>a.plannedTime.localeCompare(b.plannedTime))[0];
   await visibleAction(page.getByTestId('study-priority-block').getByRole('button',{name:'Focus study: '+first.topic,exact:true}));
   assert.equal(await page.getByTestId('study-slot-save-status').count(),1);
   if(width===390)await page.waitForFunction(()=>document.activeElement?.getAttribute('data-testid')==='study-slot-save-status');
  }
  await checkpoint('04-agenda-linked');
  if(process.env.LIFEQUEST_EXPECT_GAP==='1'){
   assert.equal(await b('Focus study: '+regression.topic).count(),0);console.log('BASELINE no direct Agenda focus action for exact 30 min block');
   await b('Open project cards').tap();await b('Open card: Software exam').tap();await section('Practice');await b('Focus for 15 min').waitFor();assert.equal(await b('Focus for 30 min').count(),0);console.log('BASELINE local focus only 15/25/45; exact planned 30 min unavailable');await checkpoint('05-baseline-generic-timer');assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(bad,[]);return;
  }
  // User starts after the protected break; the new path must preview the exact block and never start automatically.
  await page.clock.fastForward(56*60000);await b('Focus study: '+regression.topic).tap();await heading('Software exam').waitFor();const timer=page.getByTestId('focus-timer-'+(await card()).id);await timer.getByText(/Regression/).waitFor();assert.equal((await card()).focusSession,undefined);await checkpoint('05-exact-focus-preview');
  if(width===430){
   // Change exact local storage from a second real page while the preview is open.
   const key='@lifequest/project-cards/v1/'+owner,prior=await page.evaluate(k=>localStorage.getItem(k),key);
   const peer=await ctx.newPage(),peerUrl=new URL("peer-qa",site).href;await peer.route(peerUrl,r=>r.fulfill({status:200,contentType:"text/html",body:"<!doctype html><title>Isolated peer fixture</title>"}));await peer.goto(peerUrl);const changed=await peer.evaluate(({key,id})=>{const rows=JSON.parse(localStorage.getItem(key));rows[0].studyPlan.sessions.find(x=>x.id===id).topic='Changed block in another window';const bytes=JSON.stringify(rows);localStorage.setItem(key,bytes);return bytes;},{key,id:regression.id});
   // The card hook does not silently overwrite peer bytes; the CAS refuses this start.
   await b('Start planned study focus').tap();await page.getByText(/Saved cards or the review changed|could not be saved|That study block changed/i).first().waitFor();assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),changed);assert.equal((await card()).focusSession,undefined);
   await peer.evaluate(({key,prior})=>localStorage.setItem(key,prior),{key,prior});await peer.close();await page.reload();await b('Return to study agenda').tap();await b('Focus study: '+regression.topic).tap();await b('Start planned study focus').waitFor();
  }
  await b('Start planned study focus').tap();await b('Pause focus').waitFor();const elapsed=timer.getByRole('progressbar',{name:'Timer elapsed, not study credit',exact:true});await elapsed.waitFor();assert.equal(await timer.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(224, 234, 241)');const started=(await card()).focusSession;assert.equal(started.minutes,30);assert.equal(started.studyTarget.id,regression.id);assert.deepEqual(started.studyTarget,regression);await page.clock.fastForward(10*60000);await b('Pause focus').tap();await b('Resume focus').waitFor();assert.equal(await timer.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(247, 228, 186)');const drawn=await elapsed.evaluate(el=>({value:el.getAttribute('aria-valuenow'),fraction:el.firstElementChild.getBoundingClientRect().width/el.getBoundingClientRect().width}));assert(drawn.value!==null&&Number(drawn.value)>=32&&Number(drawn.value)<=34&&drawn.fraction>=.32&&drawn.fraction<=.35,JSON.stringify(drawn));await page.screenshot({path:out+'/paused-focus-'+width+'.png'});await page.reload();await b('Resume focus').waitFor();await b('Resume focus').tap();await b('Pause focus').waitFor();await page.clock.fastForward(20*60000);await b('Log focus session').tap();const review=page.getByTestId('focus-log-review');await review.waitFor();const picked=review.getByRole('radio',{name:'Credit planned: '+regression.topic+' · 30 min · '+regression.plannedTime,exact:true});assert.equal(await picked.getAttribute('aria-checked'),'true');assert.equal((await card()).studyPlan.sessions.filter(s=>s.complete).length,0);
  assert.equal(await review.getByRole('radio').count(),1,'only exact proposed credit displayed initially');
  await visibleAction(b('Confirm focus log'));
  const beforeCredit=JSON.stringify(await card());
  await b('Change how to log focus').tap();
  const logOnly=review.getByRole('radio',{name:'Log focus only',exact:true});
  if(width===390){await logOnly.focus();await logOnly.press('Enter');await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Change how to log focus');}
  else await logOnly.tap();
  assert.equal(await review.getByRole('radio',{name:'Log focus only',exact:true}).getAttribute('aria-checked'),'true');
  assert.equal(await review.getByRole('radio').count(),1,'selection closes alternatives');
  assert.equal(JSON.stringify(await card()),beforeCredit);
  await b('Change how to log focus').tap();
  await picked.tap();assert.equal(await picked.getAttribute('aria-checked'),'true');assert.equal(JSON.stringify(await card()),beforeCredit);
  if(width===390){await b('Back to Agenda').tap();await heading('Leave this focus review?').waitFor();await b('Keep reviewing').tap();assert.equal(await picked.getAttribute('aria-checked'),'true');assert.equal((await card()).studyPlan.sessions.filter(s=>s.complete).length,0);}await checkpoint('06-focus-credit-review');await b('Confirm focus log').tap();await t('Focus session saved. The reviewed study block is marked studied.').waitFor();assert.equal(await page.getByTestId('study-focus-saved').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(220, 235, 220)');let after=await card();assert.equal(after.focusSession,undefined);assert.equal(after.studyPlan.sessions.filter(s=>s.complete).length,1);assert.equal(after.studyPlan.sessions.find(s=>s.id===regression.id).completedOn,today);assert.deepEqual(after.studyPlan.sessions.find(s=>s.id===boundary.id),boundary);assert.equal(after.progress.find(x=>x.focusLog).focusLog.studySessionId,regression.id);await checkpoint('07-exact-study-history');await b('Return to study agenda').tap();await page.getByRole('checkbox',{name:'Studied: '+regression.topic,exact:true}).waitFor();assert.equal(await page.getByRole('checkbox',{name:'Studied: '+regression.topic,exact:true}).getAttribute('aria-checked'),'true');
  // Add owned recall text through X, link to the same chapter and practise the due round.
  await b('← Home').tap();await chat();await send('Add recall cards to Software exam: Q: What is regression testing? | A: Rechecking existing behavior');await t('Recall cards from X').waitFor();await b('Review recall cards').tap();await page.getByRole('radio',{name:'Recall batch Testing: Regression',exact:true}).tap();await b('Save selected recall cards').tap();await t('Recall cards saved. Start a practice round whenever you like.').waitFor();await b('Review due cards').tap();await heading('What is regression testing?').waitFor();assert.equal(await t('Rechecking existing behavior').count(),0);await b('Reveal answer').tap();await t('Rechecking existing behavior').waitFor();await b('I remembered').tap();await b('Log revision result').tap();await b('Revision result saved').waitFor();after=await card();assert.equal(after.revisionQuestions[0].schedule.stage,1);assert.equal(after.revisionQuestions[0].chapterId,after.chapters.find(c=>c.title==='Regression').id);await checkpoint('08-recall-practice');await b('Back to questions').tap();await b('Chat').tap();await send('Evening review');const daily=page.getByTestId('daily-review');await daily.getByText('Study: 30 min logged today · 30 min left today',{exact:true}).waitFor();await checkpoint('09-real-evening-study-count');await daily.getByRole('button',{name:'Save private check-in',exact:true}).tap();await daily.getByText('Check-in saved on this device.',{exact:true}).waitFor();await daily.getByRole('button',{name:'Close check-in',exact:true}).tap();await b('Home').tap();await t('0 Coins').waitFor();await page.reload();await t('Study Nora').waitFor();await t('0 Coins').waitFor();assert.deepEqual(await card(),after);await b('Agenda').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();assert.equal(await page.getByRole('checkbox',{name:'Studied: '+regression.topic,exact:true}).getAttribute('aria-checked'),'true');assert.equal(await page.getByRole('checkbox',{name:'Studied: '+boundary.topic,exact:true}).getAttribute('aria-checked'),'false');await page.getByTestId('study-today-summary').getByText('30 / 60 min',{exact:true}).waitFor();await visibleAction(page.getByTestId('study-priority-block').getByRole('button',{name:'Focus study: '+boundary.topic,exact:true}));await checkpoint('10-restart-agenda');
  await b('← Home').tap();await chat();await send('Show my study and deadlines over the next 30 days');const horizon=page.getByTestId('chat-project-horizon');
  await horizon.getByRole('heading',{name:'Study & deadlines · Next 30 days'}).waitFor();await horizon.getByText('30 min in unchecked sessions · 1 marked complete',{exact:true}).waitFor();await horizon.getByText('Exam deadline',{exact:true}).waitFor();
  await checkpoint('11-card-calendar');await horizon.getByRole('button',{name:/Open Software exam · deadline/}).tap();await heading('Software exam').waitFor();assert.deepEqual(await card(),after);

  await b('Show all cards').tap();await b('Open card calendar').tap();const direct=page.getByTestId('cards-project-horizon');
  await direct.getByText('30 min in unchecked sessions · 1 marked complete',{exact:true}).waitFor();await b('Calendar filters').tap();await b('Card type: Exams').tap();
  await direct.getByText('Exam deadline',{exact:true}).waitFor();await b('Calendar filters').tap();await checkpoint('12-direct-card-calendar');
  await direct.getByRole('button',{name:/Open Software exam · deadline/}).tap();await heading('Software exam').waitFor();await b('Back to card calendar').tap();await direct.getByText('Exam deadline',{exact:true}).waitFor();await b('Calendar filters').tap();assert.equal(await b('Card type: Exams').getAttribute('aria-pressed'),'true');assert.deepEqual(await card(),after);

  // A real signed-in owner reports a late class; review only the remaining study block.
  await b('Cards').tap();await b('Home').tap();await chat();
  await send('Set aside time for class today at 18:00 for 30 min');await f('Window start').waitFor();await b('Save window').tap();await t('Class').waitFor();await b('Chat').tap();
  await send('Private reminder: Fictional private label today at 6:40 pm');await f('Medication name').waitFor();
  await f('Dose as written').fill('sample dose');await f('Dose unit').fill('sample unit');await f('Medication instruction source').fill('Fictional label');await b('Save reminder').tap();await t('Your private reminder is saved on this device. I won’t include its details in chat.').waitFor();
  await send('Private reminder: Fictional future label tomorrow at 6:40 pm');await f('Medication name').waitFor();
  await f('Dose as written').fill('sample dose');await f('Dose unit').fill('sample unit');await f('Medication instruction source').fill('Fictional label');await b('Save reminder').tap();await t('Your private reminder is saved on this device. I won’t include its details in chat.').last().waitFor();
  const privateKeys=['@lifequest/protected-time/v1/'+owner,'@lifequest/medications/v1/'+owner];
  const privateBytes=()=>page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),privateKeys);const privateBefore=await privateBytes(),beforeDelay=await card();
  const affected=beforeDelay.studyPlan.sessions.find(s=>s.id===boundary.id),snapshotCount=rpc.filter(r=>r.name==='study_slot_snapshot').length;
  await send(width===390?"Tuition is running late. I'm free from 6:10 pm to 8 pm":"Class is running late. I'm free from 6:10 pm to 8 pm");await heading('Review delayed study').waitFor();assert.equal(rpc.filter(r=>r.name==='study_slot_snapshot').length,snapshotCount);
  const choice=page.getByRole('radio',{name:'Move '+affected.topic+' from '+affected.plannedTime,exact:true});await choice.tap();
  assert.equal(await page.getByTestId('delayed-study-choices').getByRole('radio').count(),1);
  await b('Review study times').tap();const delayed=page.getByTestId('study-slot-review');await delayed.getByRole('checkbox',{name:'Choose '+affected.topic+' at 18:41',exact:true}).waitFor();
  assert.deepEqual(await card(),beforeDelay);assert.deepEqual(await privateBytes(),privateBefore);
  await checkpoint('13-delayed-study-review');await b('Cancel suggested move').tap();assert.deepEqual(await card(),beforeDelay);await b('Review study times').tap();await delayed.getByRole('checkbox',{name:'Choose '+affected.topic+' at 18:41',exact:true}).waitFor();
  await b('Save selected study times').tap();await t('Study times saved. No reminders were enabled.').waitFor();
  const expectedDelay=structuredClone(beforeDelay);Object.assign(expectedDelay.studyPlan.sessions.find(s=>s.id===affected.id),{plannedTime:'18:41',reminderTime:null});
  assert.deepEqual(await card(),expectedDelay);assert.deepEqual(await privateBytes(),privateBefore);
  assert(rpc.filter(r=>r.name==='study_slot_snapshot').slice(snapshotCount).every(r=>r.body.expected_owner===owner&&r.body.expected_day===today&&r.body.expected_zone===zone));
  assert(!JSON.stringify(rpc).includes('Fictional private label')&&!JSON.stringify(rpc).includes('Fictional future label'));await page.reload();await page.getByRole('tab',{name:'Study',exact:true}).tap();await t('Study time: 18:41 · No alert').waitFor();assert.deepEqual(await card(),expectedDelay);await checkpoint('14-delayed-study-saved');
  // Tomorrow is initially the actual exam date. The new cross-date review
  // must refuse, without inferring the exam time or shifting the exam.
  await b('← Home').tap();await chat();
  await send('Move my delayed study session to tomorrow from 6:35 pm to 8 pm');await heading('Review delayed study').waitFor();
  const nextChoice=page.getByRole('radio',{name:'Move '+affected.topic+' from 18:41',exact:true});
  await nextChoice.tap();await b('Review study times').tap();await t('Choose a day before the saved exam date.').waitFor();assert.deepEqual(await card(),expectedDelay);
  await b('Keep my plan as it is').tap();await b('← Home').tap();await chat();
  // The owner explicitly changes the actual exam date, before a fresh review.
  const postponed=new Date(dueDay+'T00:00:00Z');postponed.setUTCDate(postponed.getUTCDate()+2);const newExamDate=postponed.toISOString().slice(0,10);
  await send('Move exam "Software exam" to '+newExamDate);await t('Review exam date from Chat').waitFor();await b('Save exam date').tap();
  expectedDelay.dueDate=newExamDate;await page.waitForFunction(({owner,newExamDate})=>JSON.parse(localStorage.getItem('@lifequest/project-cards/v1/'+owner)).some(c=>c.title==='Software exam'&&c.dueDate===newExamDate),{owner,newExamDate});
  assert.deepEqual(await card(),expectedDelay);await b('Chat').tap();await f('Message X').waitFor();
  const futureReads=rpc.filter(r=>r.name==='future_study_slot_snapshot').length;
  await send('Move my delayed study session to tomorrow from 6:35 pm to 8 pm');await heading('Review delayed study').waitFor();await nextChoice.tap();
  await b('Review study times').tap();await delayed.getByRole('checkbox',{name:'Choose '+affected.topic+' at 18:41',exact:true}).waitFor();
  await delayed.getByText('New date: '+new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(dueDay+'T00:00Z')),{exact:true}).waitFor();
  assert.deepEqual(await card(),expectedDelay);assert.deepEqual(await privateBytes(),privateBefore);
  await checkpoint('14b-delayed-study-tomorrow');await b('Cancel suggested move').tap();assert.deepEqual(await card(),expectedDelay);
  await b('Review study times').tap();await delayed.getByRole('checkbox',{name:'Choose '+affected.topic+' at 18:41',exact:true}).waitFor();await b('Save selected study times').tap();await t('Study times saved. No reminders were enabled.').waitFor();
  expectedDelay.studyPlan.sessions.find(s=>s.id===affected.id).day=dueDay;assert.deepEqual(await card(),expectedDelay);assert.deepEqual(await privateBytes(),privateBefore);
  assert(rpc.filter(r=>r.name==='future_study_slot_snapshot').slice(futureReads).every(r=>r.body.expected_owner===owner&&r.body.expected_day===today&&r.body.expected_zone===zone&&r.body.target_day===dueDay));
  await page.reload();await page.getByRole('tab',{name:'Study',exact:true}).tap();assert.deepEqual(await card(),expectedDelay);await checkpoint('14c-delayed-study-tomorrow-saved');
  // The fixed server clock cannot really advance three days. Seed two
  // historical device-local sessions as fixture evidence after genuine signup
  // and the above completely authored study flow. Keep the other saved records.
  const yesterday=new Date(today+'T00:00:00Z');yesterday.setUTCDate(yesterday.getUTCDate()-3);const past=yesterday.toISOString().slice(0,10);
  const historySeed=structuredClone(expectedDelay);
  historySeed.studyPlan.sessions.push(
    {id:'return-fixture-first',day:past,minutes:20,topic:'Past gap one',complete:false,onAgenda:true,plannedTime:null,reminderTime:null},
    {id:'return-fixture-second',day:past,minutes:20,topic:'Past gap two',complete:false,onAgenda:true,plannedTime:null,reminderTime:null});
  await page.evaluate(({owner,historySeed})=>{const key='@lifequest/project-cards/v1/'+owner;const rows=JSON.parse(localStorage.getItem(key));localStorage.setItem(key,JSON.stringify(rows.map(c=>c.id===historySeed.id?historySeed:c)));},{owner,historySeed});
  await page.goto(site+'#/chat');await page.reload();await f('Message X').waitFor();const returnBaseline=await card();assert.equal(returnBaseline.studyPlan.sessions.filter(s=>s.id.startsWith('return-fixture-')).length,2,'historical fixture must be present after cold reload');
  await send('I missed three days');const returnChoice=page.getByTestId('chat-return-choice');await returnChoice.waitFor();
  await checkpoint('15-gentle-return');assert.deepEqual(await card(),returnBaseline);
  await returnChoice.getByRole('button',{name:'Review one missed study session',exact:true}).tap();
  const restart=page.getByTestId('study-catch-up-review');await restart.getByText('One small study step',{exact:true}).waitFor();
  await restart.getByLabel('Free minutes Today',{exact:true}).fill('60');assert.equal(await restart.getByRole('textbox').count(),1);await b('Review one session').tap();
  await restart.getByText('Review one move',{exact:true}).waitFor();assert.equal(await restart.getByRole('checkbox').count(),1);
  await restart.getByRole('checkbox',{name:'Move Past gap one',exact:true}).waitFor();
  assert.deepEqual(await card(),returnBaseline);await checkpoint('16-one-small-study-review');
  await b('Leave it as is').tap();assert.deepEqual(await card(),returnBaseline);
  await send('I missed three days');await returnChoice.waitFor();await returnChoice.getByRole('button',{name:'Review one missed study session',exact:true}).tap();
  await restart.getByLabel('Free minutes Today',{exact:true}).fill('60');assert.equal(await restart.getByRole('textbox').count(),1);await b('Review one session').tap();
  await restart.getByRole('checkbox',{name:'Move Past gap one',exact:true}).waitFor();
  await b('Save this study move').tap();await t('Moved one study session. Your other plans stayed put.').last().waitFor();
  const finalReturn=structuredClone(returnBaseline);finalReturn.studyPlan.sessions.find(s=>s.id==='return-fixture-first').day=today;
  assert.deepEqual(await card(),finalReturn);assert.deepEqual(await privateBytes(),privateBefore);
  await page.reload();await f('Message X').waitFor();assert.deepEqual(await card(),finalReturn);assert.equal(await returnChoice.count(),0);
  // Ending one interrupted study timer keeps only explicitly reviewed active
  // whole minutes. The current saved block stays unchecked, including after a
  // cold restart. Waiting while paused cannot produce additional credit.
  stage='partial focus';
  await b('Agenda').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();
  const partialTarget=finalReturn.studyPlan.sessions.find(s=>s.id==='return-fixture-first');
  await b('Focus study: '+partialTarget.topic).tap();await b('Start planned study focus').tap();await b('Pause focus').waitFor();
  assert.equal(await b('End early').isEnabled(),false);
  await page.clock.fastForward(3*60000+5000);await b('Pause focus').tap();await b('Resume focus').waitFor();
  const paused=(await card()).focusSession;
  await page.clock.fastForward(10*60000);await b('End early').tap();await b('Review elapsed time').waitFor();
  const ended=await card();assert.equal(ended.focusSession.remainingMs,paused.remainingMs);assert.equal(ended.focusSession.endAtMs,null);assert(Number.isFinite(ended.focusSession.earlyEndAtMs));assert.equal(ended.focusSession.earlyEndAtMs,paused.pausedAtMs);
  assert.deepEqual(ended.progress,finalReturn.progress);assert.deepEqual(ended.studyPlan,finalReturn.studyPlan);
  await t('3 of 20 min').waitFor();await checkpoint('17-focus-ended-early');
  await page.reload();await b('Review elapsed time').waitFor();await b('Review elapsed time').tap();await heading('Review elapsed focus').waitFor();
  const partialReview=page.getByTestId('focus-log-review');await partialReview.getByRole('radio',{name:'Log focus only',exact:true}).waitFor();
  assert.deepEqual(await card(),ended);await b('Change how to log focus').tap();assert.equal(await partialReview.getByRole('radio',{name:/Credit planned:/}).count(),0);
  await partialReview.getByRole('radio',{name:'Record separate study time',exact:true}).tap();await checkpoint('18-focus-partial-review');
  await b('Cancel focus review').tap();assert.deepEqual(await card(),ended);await b('Review elapsed time').tap();
  await b('Change how to log focus').tap();await partialReview.getByRole('radio',{name:'Record separate study time',exact:true}).tap();
  await b('Confirm focus log').tap();await t('Focus session saved. Separate study time was recorded.').waitFor();
  const savedPartial=await card();assert.equal(savedPartial.focusSession,undefined);
  assert.deepEqual(savedPartial.studyPlan.sessions.slice(0,-1),finalReturn.studyPlan.sessions);
  assert.deepEqual(savedPartial.studyPlan.sessions.at(-1),{id:'focus:'+ended.focusSession.id,day:today,completedOn:today,minutes:3,topic:'Focus study',complete:true,onAgenda:false,reminderTime:null});
  assert.equal(savedPartial.progress[0].focusLog.minutes,3);assert.equal(savedPartial.progress[0].focusLog.plannedMinutes,20);assert.equal(savedPartial.progress[0].focusLog.finishedAtMs,ended.focusSession.earlyEndAtMs);
  await b('Return to study agenda').tap();assert.equal(await page.getByRole('checkbox',{name:'Studied: '+partialTarget.topic,exact:true}).getAttribute('aria-checked'),'false');
  await page.reload();await page.getByRole('tab',{name:'Study',exact:true}).tap();assert.deepEqual(await card(),savedPartial);await checkpoint('19-partial-focus-saved');
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(bad,[]);assert(!rpc.some(r=>/reviewed_focus_reward_action|complete_occurrence|uncomplete_occurrence/.test(r.name)),'local focus and recall are not reward or task writes');console.log('EXAM JOURNEY PASS '+width);
 }catch(e){console.error('FAIL stage',stage,await page.locator('body').innerText().catch(()=>''),JSON.stringify({bad,external,errors}));await page.screenshot({path:out+'/failure-'+width+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
