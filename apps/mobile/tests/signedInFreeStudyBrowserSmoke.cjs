const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const {verifyPeerRefusal}=require('./directGapPeer.cjs');
const {openProjectCard,cardSection}=require('./projectNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-free-study-owner',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);assert(Number.isFinite(+clock));
const today=new Intl.DateTimeFormat('en-CA',{timeZone:'UTC',year:'numeric',month:'2-digit',day:'2-digit'}).format(clock),deadline=new Date(Date.parse(today+'T00:00Z')+86400000).toISOString().slice(0,10);
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],external=[],rpc=[],bad=[];
 const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),heading=name=>page.getByRole('heading',{name,exact:true});
 const send=async value=>{await f('Message X').fill(value);await b('Send message').tap();};
 const chat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor();};
 const readyAfterReload=async()=>{await page.reload();await f('Message X').waitFor();await b('Agenda').tap();await b('Plan or rest').tap();const work=b('Suggest work for 25 minutes');await work.waitFor();await page.waitForFunction(()=>document.querySelector('[aria-label="Suggest work for 25 minutes"]')?.getAttribute('aria-disabled')!=='true');await b('← Home').tap();await t('Agenda Birch').waitFor();await chat();};
 const snap=async(name,locator)=>{await locator.scrollIntoViewIfNeeded();await page.clock.runFor(250);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),w);await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
 let step='login';try{
  page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{const u=new URL(r.url());if(u.origin===fixture&&u.pathname.includes('/rpc/'))rpc.push({name:u.pathname.split('/').at(-1),status:r.status(),body:r.request().postDataJSON()});if(u.origin===fixture&&r.status()>=400)bad.push({path:u.pathname,status:r.status()});});
  await ctx.route('**/*',route=>{const origin=new URL(route.request().url()).origin;if(origin===new URL(site).origin||origin===fixture)return route.continue();external.push(origin);return route.abort();});
  await page.clock.install({time:clock});await page.goto(site);await f('Email').fill('agenda@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Agenda Birch').waitFor();await chat();
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
  const key='@lifequest/project-cards/v1/'+owner,stored=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key);
  step='authored study';await send('I have Quick review exam on '+deadline);await heading('Review what’s on your plate').waitFor();await b('Save selected cards').tap();await heading('Review what’s on your plate').waitFor({state:'hidden'});
  await send('Add chapters to Quick review exam: Testing / Short review / 20 min; Testing / Longer review / 40 min');const syllabus=page.getByTestId('chat-syllabus-review');await syllabus.waitFor();await syllabus.getByRole('button',{name:'Add 2 selected chapters',exact:true}).tap();await b('Open saved syllabus').tap();await heading('Quick review exam').waitFor();await b('Open syllabus').tap();
  for(const name of ['Short review','Longer review']){await b('Plan study: '+name).tap();await f('Chapter study day').fill(today);await b('Save chapter study block').tap();await t('Study block added to Agenda.').waitFor();}
  const before=await stored(),exam=before.find(c=>c.title==='Quick review exam');
  assert.equal(exam.studyPlan.sessions.length,2);assert(exam.studyPlan.sessions.every(s=>s.day===today&&s.onAgenda&&!s.complete&&!s.plannedTime&&!s.reminderTime));assert.equal(exam.studyPlan.sessions[0].minutes,20);
  step='running saved focus blocks new quick work across real routes';
  const offer=page.getByTestId('chat-free-study-offer');
  await cardSection(page,'Practice');await b('Focus for 15 min').tap();await b('Pause focus').waitFor();
  const running=await stored(),timer=running.find(c=>c.id===exam.id).focusSession;
  assert(timer.endAtMs>await page.evaluate(()=>Date.now()));
  const focusGuard='Your focus timer for “Quick review exam” is still running. I won’t suggest another task until it ends or you pause it.';
  await b('Chat').tap();await f('Message X').waitFor();await b('Home').tap();await b('Agenda').tap();await b('Plan or rest').tap();await b('Suggest work for 25 minutes').tap();await t(focusGuard).waitFor();
  assert.equal(await page.getByTestId('free-time-study-suggestion').count(),0);await page.getByTestId('free-time-focus-hold').getByText('FOCUS TIMER RUNNING').waitFor();assert.equal(await b('Suggest work for 25 minutes').count(),0);await snap('agenda-current-focus',page.getByTestId('free-time-focus-hold'));assert.deepEqual(await stored(),running);
  await b('Rest').tap();await t('Take a break. Your tasks will still be here.').waitFor();assert.deepEqual(await stored(),running);
  await b('← Home').tap();await chat();
  await send('What can I do in 25 minutes');await t(focusGuard).waitFor();assert.equal(await offer.count(),0);await snap('X-current-focus',t(focusGuard));assert.deepEqual(await stored(),running);
  await send('I’m home now');await page.getByTestId('travel-rest-check-in').waitFor();await f('Rest minutes').fill('0');await f('Free minutes after rest').fill('25');await b('See what fits').tap();
  await t('Your focus timer for “Quick review exam” overlaps that time. I won’t add another suggestion. Nothing moved.').waitFor();assert.deepEqual(await stored(),running);
  await readyAfterReload();await send('What can I do in 25 minutes');await t(focusGuard).last().waitFor();assert.equal(await offer.count(),0);assert.deepEqual(await stored(),running);
  await b('Home').tap();await b('Cards').tap();await openProjectCard(page,'Quick review exam',{section:'Practice'});await b('Pause focus').tap();await b('Resume focus').waitFor();
  const paused=await stored();assert.equal(paused.find(c=>c.id===exam.id).focusSession.endAtMs,null);
  await b('Home').tap();await chat();await send('What can I do in 15 minutes');await page.getByText(/“Birch chat check” fits/).waitFor();assert.deepEqual(await stored(),paused);
  await b('Home').tap();await b('Cards').tap();await openProjectCard(page,'Quick review exam',{section:'Practice'});await b('Discard session').tap();await b('Confirm discard').tap();await b('Focus for 15 min').waitFor();assert.deepEqual(await stored(),before);
  await b('Home').tap();await chat();step='short window and choice';
  await send('I have 15 minutes free');await page.getByTestId('chat-free-time-choice').getByRole('button',{name:'Suggest a task'}).tap();await page.getByText(/“Birch chat check” fits/).last().waitFor();assert.equal(await offer.count(),0);
  await send('I have 25 minutes free');const choices=page.getByTestId('chat-free-time-choice');await choices.getByRole('button',{name:'Rest',exact:true}).tap();assert.equal(await offer.count(),0);assert.deepEqual(await stored(),before);
  await send('I have 25 minutes free');await choices.getByRole('button',{name:'Suggest a task'}).tap();await offer.waitFor();await offer.getByText('Testing: Short review · 20 min',{exact:true}).waitFor();assert.equal(await offer.getByText(/Longer review/).count(),0);
  await snap('X-one-study',offer);const button=offer.getByRole('button',{name:'Review study focus',exact:true});
  if(w===430){
   // A second device tab may change the saved study between recommendation and selection.
   const raw=await page.evaluate(k=>localStorage.getItem(k),key);
   await page.evaluate(k=>{const cards=JSON.parse(localStorage.getItem(k));cards.find(c=>c.title==='Quick review exam').studyPlan.sessions[0].minutes=45;localStorage.setItem(k,JSON.stringify(cards));},key);
   await button.tap();await t('That gap or study block changed. Ask me again before starting. Nothing changed.').waitFor();assert.equal(await page.getByTestId('study-focus-screen').count(),0);assert.equal((await stored()).find(c=>c.title==='Quick review exam').studyPlan.sessions[0].minutes,45);
   await page.evaluate(({k,raw})=>localStorage.setItem(k,raw),{k:key,raw});await readyAfterReload();await send('What can I do in 25 minutes');await offer.waitFor();assert.deepEqual(await stored(),before);
  }
  if(process.env.LIFEQUEST_GAP_PEER==='chat'){
   await verifyPeerRefusal({browser,page,offer,button:'Review study focus',opened:page.getByTestId('study-focus-screen'),refusal:t('That gap or study block changed. Ask me again before starting. Nothing changed.'),site,fixture,w,h,clock,email:'agenda@example.invalid',label:'Agenda Birch',snap,original:before,readBytes:stored});return;
  }
  await button.tap();
  const focus=page.getByTestId('study-focus-screen');await focus.waitFor();await focus.getByText('20 min planned',{exact:true}).waitFor();await focus.getByText('20:00',{exact:true}).waitFor();await focus.getByText('Testing: Short review',{exact:true}).waitFor();assert.deepEqual(await stored(),before);
  await snap('exact-focus',focus);await b('Back to Agenda').tap();await page.getByRole('tab',{name:'Today',exact:true}).tap();await b('Plan or rest').tap();await b('Suggest work for 25 minutes').tap();
  step='Agenda same recommendation';const suggestion=page.getByTestId('free-time-study-suggestion');await suggestion.waitFor();await suggestion.getByText('Quick review exam',{exact:true}).waitFor();await snap('agenda-one-study',suggestion);if(process.env.LIFEQUEST_GAP_PEER==='agenda'){
   await verifyPeerRefusal({browser,page,offer:suggestion,button:'Open saved study block',opened:page.getByTestId('agenda-study-section'),refusal:t('That gap or study block changed. Ask again before starting. Nothing changed.'),site,fixture,w,h,clock,email:'agenda@example.invalid',label:'Agenda Birch',snap,original:before,readBytes:stored});return;
  }await suggestion.getByRole('button',{name:'Open saved study block',exact:true}).tap();const study=page.getByTestId('agenda-study-section');await study.getByRole('checkbox',{name:'Studied: Testing: Short review',exact:true}).waitFor();assert.equal(await study.getByRole('checkbox',{name:'Studied: Testing: Longer review',exact:true}).count(),0);
  assert.deepEqual(await stored(),before);await b('← Home').tap();await t('0 Coins').waitFor();await chat();
  step='rest or protected time';await send('What can I do in 25 minutes');await offer.waitFor();await offer.getByRole('button',{name:'Not now',exact:true}).tap();await offer.waitFor({state:'hidden'});
  step='travel and rest shared choice';
  async function homeCheckin(typed=false){await send(typed?'I just got home from tuition. 5 minutes rest and 25 minutes free after rest':'I’m home now');const panel=page.getByTestId('travel-rest-check-in');await panel.waitFor();if(typed){assert.equal(await f('Rest minutes').inputValue(),'5');assert.equal(await f('Free minutes after rest').inputValue(),'25');assert.equal(await f('Travel minutes').count(),0);assert.deepEqual(await stored(),before);await snap('home-authored-estimates',panel);}else{await f('Rest minutes').fill('5');await f('Free minutes after rest').fill('25');}await b('See what fits').tap();await panel.waitFor({state:'hidden'});}
  await send('I just left tuition. 10 minutes travel, 15 minutes rest and 30 minutes free tomorrow');await page.getByTestId('travel-rest-check-in').waitFor();assert.equal(await f('Travel minutes').inputValue(),'');assert.equal(await f('Free minutes after rest').inputValue(),'');assert.deepEqual(await stored(),before);await b('Cancel check-in').tap();
  await homeCheckin(true);const travelReply=page.getByText(/After rest, .*If you want to study, “Testing: Short review” \(20 min\) from Quick review exam fits.*saved block/);await travelReply.waitFor();await snap('home-checkin-study',travelReply);assert.deepEqual(await stored(),before);
  await homeCheckin();await page.getByText(/After rest, .*If you want to work, “Birch chat check” fits \(5 min\)/).waitFor();assert.equal(await travelReply.count(),1);
  await homeCheckin();await page.getByText(/After rest, .*Nothing on your flexible list fits/).waitFor();assert.equal(await travelReply.count(),1);assert.deepEqual(await stored(),before);
  await send('Set aside time for class today at 11:15 for 45 min');await f('Window start').waitFor();await b('Save window').tap();await b('Chat').tap();await f('Message X').waitFor();
  const privateKey='@lifequest/protected-time/v1/'+owner,privateBytes=await page.evaluate(k=>localStorage.getItem(k),privateKey);assert(privateBytes.includes('11:15'));
  const taskReplies=page.getByTestId('chat-message-x').getByText(/Birch chat check/),oldReplies=await taskReplies.count();await send('What can I do in 25 minutes');await taskReplies.nth(oldReplies).waitFor();await page.getByTestId('chat-checkin-advice').getByText('Birch chat check · 5 min',{exact:true}).waitFor();assert.equal(await offer.count(),0);assert.deepEqual(await stored(),before);
  await send('I just left tuition. 10 minutes to get home, 10 minutes rest and 25 minutes free after rest');const leaving=page.getByTestId('travel-rest-check-in');await leaving.waitFor();assert.equal(await f('Travel minutes').inputValue(),'10');assert.equal(await f('Rest minutes').inputValue(),'10');assert.equal(await f('Free minutes after rest').inputValue(),'25');assert.equal(await page.getByTestId('early-departure-review').count(),0,'Unrelated class does not become an early finish candidate');assert.equal(await page.evaluate(k=>localStorage.getItem(k),privateKey),privateBytes);await snap('tuition-authored-estimates',leaving);await b('See what fits').tap();await page.getByText(/Estimated home at .*“Class” conflicts with that plan/).waitFor();assert.deepEqual(await stored(),before);
  await readyAfterReload();await send('What can I do in 25 minutes');await taskReplies.waitFor();await page.getByTestId('chat-checkin-advice').getByText('Birch chat check · 5 min',{exact:true}).waitFor();assert.equal(await offer.count(),0);assert.deepEqual(await stored(),before);assert.equal(await page.evaluate(k=>localStorage.getItem(k),privateKey),privateBytes);
  step='timer expiry must not turn an old held request into work automatically';
  await b('Home').tap();await b('Cards').tap();await openProjectCard(page,'Quick review exam',{section:'Practice'});await b('Focus for 15 min').tap();await b('Pause focus').waitFor();const secondRunning=await stored();
  await b('Home').tap();await b('Agenda').tap();await b('Plan or rest').tap();await b('Suggest work for 25 minutes').tap();await t(focusGuard).waitFor();
  await page.clock.fastForward(15*60000+5000);await t('That suggestion stayed on hold while your focus timer was running. Ask again when you’re ready.').waitFor();assert.equal(await page.getByTestId('free-time-study-suggestion').count(),0);assert.deepEqual(await stored(),secondRunning);
  assert(!rpc.some(x=>/complete_occurrence|uncomplete_occurrence|save_reviewed_.*agenda_schedule|award|purchase/.test(x.name)));assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(bad,[]);
  console.log(w+'px actual credential free-time: author both study blocks, short task when study cannot fit, deliberate rest, urgent study over ordinary task, exact unstarted focus and Agenda block, travel/rest shared choice, repeat suppression, class conflict and reload; no schedule, rewards or completion writes PASS');
 }catch(e){console.error('Failed stage',step,await page.locator('body').innerText().catch(()=>''));await page.screenshot({path:out+'/failed-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
