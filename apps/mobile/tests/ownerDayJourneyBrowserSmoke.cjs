const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8817/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-owner-day-shots';
const width=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),height=width===320?700:width===430?900:844;
const fixture='http://127.0.0.1:18765',email='fresh@example.invalid',zone='Asia/Karachi';
const fixedClock=process.env.LIFEQUEST_QA_FIXED_NOW;if(!fixedClock)throw Error('Set the same explicit synthetic clock for the loopback fixture and journey');
const baseTime=new Date(fixedClock);assert(Number.isFinite(baseTime.getTime()),'Valid synthetic clock required');
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:width===430?'reduce':'no-preference',timezoneId:width===430?'UTC':zone});
 const page=await ctx.newPage(),errors=[],external=[],rpc=[],bad=[];
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(baseTime);
 const tomorrow=new Date(today+'T00:00:00Z');tomorrow.setUTCDate(tomorrow.getUTCDate()+1);const next=tomorrow.toISOString().slice(0,10);
 const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),review=page.getByTestId('daily-review');
 let step='signup';const checkpoint=async name=>{step=name;assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'no horizontal overflow '+name);await page.screenshot({path:out+'/'+name+'-'+width+'.png'});console.log('PASS stage',width,name);};
 const send=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
 const chat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor();};
 const auth=async()=>page.evaluate(()=>JSON.parse(localStorage.getItem('sb-127-auth-token')||Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))?.[1]||'null'));
 let owner;const get=async key=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),key);
 const count=name=>rpc.filter(r=>r.name===name).length;
 const requestRows=async table=>{const session=await auth();assert(session?.access_token);const r=await fetch(fixture+'/rest/v1/'+table+'?user_id=eq.'+owner,{headers:{apikey:'local-signed-in-fixture-only',Authorization:'Bearer '+session.access_token}});assert(r.ok,table+' '+r.status);return r.json();};
 const credentials=async(address)=>{await f('Email').fill(address);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');};
 const signOut=async()=>{await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();};
 try{
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{const u=new URL(r.url());if(u.origin===fixture&&u.pathname.includes('/rpc/'))rpc.push({name:u.pathname.split('/').at(-1),status:r.status(),body:r.request().postDataJSON()});if(u.origin===fixture&&r.status()>=400)bad.push({path:u.pathname,status:r.status()});});
  await ctx.route('**/*',route=>{const origin=new URL(route.request().url()).origin;if(origin===new URL(site).origin||origin===fixture)return route.continue();external.push(origin);return route.abort();});
  const current=baseTime;const restStart=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(current.getTime()-5*60000));await page.clock.install({time:current});
  await page.goto(site);await b('Create an account').tap();await credentials(email);await b('Create account').tap();
  await f('What X should call you').fill('Nora');await b('Next').tap();await b('Next').tap();await page.getByRole('radio',{name:/Tasks only for now/}).tap();await b('Next').tap();await f('LifeQuest time zone').fill(zone);await b('Start').tap();
  await page.getByTestId('starter-plan-invitation').waitFor();owner=(await auth()).user.id;await checkpoint('01-onboard');
  await b('Make first plan').tap();await f('First task').fill('Read lecture notes');await f('Task minutes (optional)').fill('20');
  await page.getByRole('tab',{name:'Goal',exact:true}).tap();await f('Goal name').fill('Software testing');await page.getByRole('radio',{name:'Project goal',exact:true}).tap();assert.equal(await page.getByRole('radio',{name:'Project goal',exact:true}).getAttribute('aria-checked'),'true');await f('Goal deadline (optional)').fill(next);await f('Next step (optional)').fill('Draft test cases');
  await b('Review first plan').tap();await page.getByRole('heading',{name:'Review first plan',exact:true}).waitFor();assert.equal(count('create_chat_task_batch'),0);await checkpoint('02-first-plan-review');
  await b('Confirm first plan').tap();await page.getByRole('heading',{name:'Your plan is saved',exact:true}).waitFor();await b('Back to Home').tap();await t('Nora').waitFor();await chat();
  await send('Set aside time for rest today at '+restStart+' for 35 min');await f('Window start').waitFor();assert.equal(await f('Window start').inputValue(),restStart);await b('Save window').tap();await t('Rest').waitFor();await b('Chat').tap();await f('Message X').waitFor();
  await send('Set aside time for tuition today at 17:00 for 60 min');await f('Window start').waitFor();assert.equal(await f('Window start').inputValue(),'17:00');await b('Save window').tap();await t('Tuition').waitFor();await b('Chat').tap();await f('Message X').waitFor();
  await send('Remind me to eat dinner today at 18:30 for 20 min');await f('Window start').waitFor();assert.equal(await f('Window start').inputValue(),'18:30');assert.equal(await page.getByRole('checkbox',{name:'Remind me when this window starts',exact:true}).getAttribute('aria-checked'),'true');await b('Save window').tap();await t('Dinner').waitFor();await b('Chat').tap();await f('Message X').waitFor();await checkpoint('03-protected-windows');
  // Home must acknowledge the actual saved rest window without telling the
  // owner to do a task or exposing private protected-window titles.
  await b('Home').tap();const homePaper=page.getByTestId('home-task-paper');await homePaper.getByText('Time set aside',{exact:true}).waitFor();assert.equal(await homePaper.getByTestId('home-priority-task').count(),0);await homePaper.getByRole('checkbox',{name:/Read lecture notes/}).waitFor();await checkpoint('03-home-respects-rest');await chat();
  await send('Morning check-in');await review.waitFor();await review.getByRole('radio',{name:'Energy low',exact:true}).tap();await review.getByRole('radio',{name:'Focus Read lecture notes',exact:true}).tap();await f('Private check-in note').fill('Need a little break after classes');await checkpoint('04-checkin');
  const primary=review.getByRole('button',{name:'Save private check-in',exact:true});const initial=await primary.boundingBox();assert(initial&&initial.height>=44&&initial.y+initial.height<=height,'Focused Save stays visible');assert.equal(await f('Message X').count(),0);console.log('CHECKIN primary fixed geometry',JSON.stringify(initial));
  await primary.tap();await review.getByText('Check-in saved on this device.',{exact:true}).waitFor();const morning=await get('@lifequest/day-reviews/v1/'+owner);assert.equal(morning[0].energy,'low');assert.equal(morning[0].focusTitle,'Read lecture notes');await review.getByRole('button',{name:'Close check-in',exact:true}).tap();
  // Actual authenticated owner route: natural time language is advisory,
  // respects saved rest, and never converts future availability into now.
  const beforeNaturalWrites=rpc.filter(r=>/^(create_|complete_|adjust_|award_|purchase_|move_|reserve_|release_)/.test(r.name)).length;
  await send('I’ve got half an hour free, but I’m tired.');await b('Rest').waitFor();await b('Leave it open').tap();await b('Suggest a task').waitFor({state:'hidden'});
  await send('I have 25 minutes free tomorrow');await t('Tell me how much time is actually free right now (up to 4 hours), after your commitments. For later, choose a day and time in Agenda. Nothing moved.').waitFor();assert.equal(await b('Suggest a task').count(),0);
  await send('I just left uni early, I’m on my way home.');await page.getByRole('heading',{name:'Leaving check-in',exact:true}).waitFor();assert.equal(await f('Travel minutes').inputValue(),'');
  await send('It’ll take me 1 hour and 15 minutes to get home, then I need half an hour to rest and I’ll have an hour free');await t('Got it. Check the estimates below, then ask me to see what fits.').waitFor();assert.equal(await f('Travel minutes').inputValue(),'75');assert.equal(await f('Rest minutes').inputValue(),'30');assert.equal(await f('Free minutes after rest').inputValue(),'60');await checkpoint('05-natural-checkin');
  await b('Just rest').tap();await t('Take the time to rest. Nothing moved and no reminder was added.').waitFor();assert.equal(rpc.filter(r=>/^(create_|complete_|adjust_|award_|purchase_|move_|reserve_|release_)/.test(r.name)).length,beforeNaturalWrites);
  await send('I have 25 minutes free');await b('Suggest a task').tap();await page.getByText(/set aside time for “Rest”|Time is set aside for Rest/).waitFor();await checkpoint('05-keeps-rest');await page.clock.fastForward(36*60000);
  await send('Add: Draft test cases');await f('Draft task title').waitFor();await f('Draft task minutes').fill('25');await b('Add to Agenda').tap();await t('Added “Draft test cases” to today’s Agenda. No reminder set.').waitFor();await b('Agenda').tap();
  const task=page.getByRole('checkbox',{name:/Read lecture notes/});await task.waitFor();assert.equal(await task.getAttribute('aria-checked'),'false');await task.tap();await page.waitForFunction(()=>[...document.querySelectorAll('[role=checkbox]')].some(x=>x.getAttribute('aria-label')?.includes('Read lecture notes')&&x.getAttribute('aria-checked')==='true'));const beforeTasks=await requestRows('tasks'),beforeOccurrences=await requestRows('task_occurrences');assert.equal(beforeTasks.length,2);assert.equal(beforeOccurrences.find(o=>o.task_id===beforeTasks.find(x=>x.title==='Read lecture notes').id).status,'done');await checkpoint('06-completed-task');
  await b('← Home').tap();await chat();await send('Log progress for project Software testing: Drafted two test cases');const progress=page.getByTestId('chat-card-progress-review');await progress.waitFor();assert.equal(await f('Progress note').inputValue(),'Drafted two test cases');await b('Save progress').tap();await page.getByText(/Progress note saved for /).waitFor();await progress.waitFor({state:'detached'});assert.equal((await get('@lifequest/project-cards/v1/'+owner)).find(c=>c.title==='Software testing').progress[0].note,'Drafted two test cases');await b('Chat').tap();await f('Message X').waitFor();await checkpoint('07-project-progress');
  await send('Log water: 250 mL now');await f('Amount (mL)').waitFor();assert.equal(await f('Amount (mL)').inputValue(),'250');await b('Save care record').tap();await t('Water · 250 mL').waitFor();await b('Chat').tap();await f('Message X').waitFor();await t('Your care record is saved privately on this device. I won’t repeat its details in chat.').waitFor();await checkpoint('08-care');
  await send('Open focus & earn');await b('15 min').waitFor();await b('15 min').tap();await b('Start focus session').tap();await b('Cancel session').waitFor();await checkpoint('09-focus-start');
  // Use the dedicated synthetic server clock control, never alter real time or claim real rewards.
  const advance=async seconds=>{const r=await fetch(fixture+'/qa/advance-focus',{method:'POST',headers:{apikey:'local-signed-in-fixture-only','Content-Type':'application/json','X-LifeQuest-QA-Control':'local-fixture-clock'},body:JSON.stringify({email,seconds})});assert(r.ok);assert.equal((await r.json()).advanced,seconds);};
  await advance(480);await b('Check').tap();await b('Confirm halfway check-in').tap();await t('Halfway check-in saved. Finish at your own pace.').waitFor();await advance(430);await b('Check').tap();await b('Claim focus reward').tap();await t('Reward received').waitFor();await t('+15 XP · +1 Coin').waitFor();await checkpoint('10-focus-claim');
  await b('Chat').tap();await f('Message X').waitFor();await send('Evening review');await review.waitFor();const counts=await review.innerText();console.log('Evening counts',counts);await review.getByRole('radio',{name:'Energy steady',exact:true}).tap();await f('Private check-in note').fill('Done enough for today');
  const personal=page.getByTestId('personal-day-context');
  assert.equal(await personal.count(),0,'Private care is not read or displayed in a default check-in');
  await checkpoint('11-evening-review');
  await review.getByRole('button',{name:'Show personal day',exact:true}).tap();await personal.getByText('250 mL logged',{exact:true}).waitFor();
  await personal.getByText('Prayer tracking off',{exact:true}).waitFor();
  await personal.getByText('3 windows planned today',{exact:true}).waitFor();
  await personal.getByText('1 meal break · 1 work / tuition · 1 rest',{exact:true}).waitFor();
  await personal.getByText('No sleep logged',{exact:true}).waitFor();
  const eveningSave=review.getByRole('button',{name:'Save private check-in',exact:true});
  const eveningDock=await eveningSave.boundingBox();assert(eveningDock&&eveningDock.height>=44&&eveningDock.y+eveningDock.height<=height);
  assert.equal(await eveningSave.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}),true);
  await checkpoint('11-personal-day');
  await personal.getByRole('button',{name:'Open water & sleep log',exact:true}).tap();
  await b('Record water').tap();await f('Amount (mL)').fill('100');await b('Save care record').tap();await t('Water · 100 mL').waitFor();
  await b('Record sleep').tap();await f('Sleep start time').fill('23:00');await f('Wake time').fill('07:00');await b('Save care record').tap();await page.getByTestId('sleep-total').filter({hasText:'8h 0m'}).waitFor();
  await b('Chat').tap();await review.waitFor();await personal.getByText('350 mL logged',{exact:true}).waitFor();await personal.getByText('8h 0m sleep logged',{exact:true}).waitFor();await checkpoint('11-personal-day-return');
  assert.equal(await f('Private check-in note').inputValue(),'Done enough for today');
  await review.getByRole('button',{name:'Hide personal day',exact:true}).tap();assert.equal(await personal.count(),0);
  await eveningSave.tap();await review.getByText('Check-in saved on this device.',{exact:true}).waitFor();const records=await get('@lifequest/day-reviews/v1/'+owner);assert.equal(records.length,2);assert.equal(records.find(r=>r.stage==='evening').counts.done,1);assert.equal(records.find(r=>r.stage==='evening').counts.pending,1);assert.equal(records.find(r=>r.stage==='morning').counts.done,0);
  // Compare the precise saved schema rather than searching arbitrary bytes:
  // a valid ISO updatedAt can contain "350" by chance, and an authored note
  // may legitimately mention care. Neither is evidence of copied context.
  for(const row of records){
    assert.deepEqual(Object.keys(row).sort(),['counts','day','energy','focusTitle','note','stage','timeZone','updatedAt']);
    assert.equal(row.timeZone,zone,'Only the explicitly saved profile calendar is attached to the private snapshot');
    assert.deepEqual(Object.keys(row.counts).sort(),['done','pending','skipped','studyDoneMinutes','studyPendingMinutes']);
    assert(Number.isFinite(Date.parse(row.updatedAt)));
  }
  const [evening,firstMorning]=[records.find(r=>r.stage==='evening'),records.find(r=>r.stage==='morning')];
  assert.equal(evening.note,'Done enough for today');assert.equal(evening.energy,'steady');assert.equal(evening.focusTitle,null);
  assert.equal(firstMorning.note,'Need a little break after classes');assert.equal(firstMorning.focusTitle,'Read lecture notes');assert.equal(firstMorning.energy,'low');
  assert(!Object.hasOwn(evening,'personalDay'),'Live personal context is never stored as a review field');
  await review.getByRole('button',{name:'Close check-in',exact:true}).tap();await b('Home').tap();await t('1 Coins').waitFor();await page.reload();await t('Nora').waitFor();await t('1 Coins').waitFor();await b('Agenda').tap();await task.waitFor();assert.equal(await task.getAttribute('aria-checked'),'true');await b('← Home').tap();await chat();await send('Daily review history');await review.getByText('Done enough for today',{exact:true}).waitFor();await checkpoint('12-restart-history');
  await review.getByRole('button',{name:'Close check-in',exact:true}).tap();await send('Evening review');await review.waitFor();assert.equal(await personal.count(),0,'Cold restore does not persist disclosure');await b('Show personal day').tap();await personal.getByText('350 mL logged',{exact:true}).waitFor();await personal.getByText('8h 0m sleep logged',{exact:true}).waitFor();await personal.getByText('3 windows planned today',{exact:true}).waitFor();await b('Close check-in').tap();await b('Home').tap();await signOut();await credentials('returning@example.invalid');await b('Sign in').tap();await t('Returning River').waitFor();await t('River private task').waitFor();assert.equal(await t('Read lecture notes').count(),0);await chat();await send('Daily review history');await review.getByText('No check-ins saved yet.',{exact:true}).waitFor();await b('Close check-in').tap();await send('Evening review');await review.waitFor();await b('Show personal day').tap();await personal.getByText('No water logged',{exact:true}).waitFor();await personal.getByText('0 windows planned today',{exact:true}).waitFor();assert.equal(await t('350 mL logged').count(),0);await personal.getByText('No sleep logged',{exact:true}).waitFor();assert.equal(await t('Done enough for today').count(),0);await b('Close check-in').tap();await b('Home').tap();await signOut();
  // Separate explicitly preconfigured fictional prayer account. The exact five
  // verified windows are read from the local fixture; none is marked by review.
  await credentials('prayer@example.invalid');await b('Sign in').tap();await t('Prayer Willow').waitFor();await chat();await send('Evening review');await review.waitFor();assert.equal(await personal.count(),0);await b('Show personal day').tap();await personal.getByText('0/5 prayers',{exact:true}).waitFor();await personal.getByText('No water logged',{exact:true}).waitFor();await personal.getByText('0 windows planned today',{exact:true}).waitFor();
  await personal.getByRole('button',{name:'Open today’s Timeline',exact:true}).tap();await b('Plan time for Asr').tap();
  await f('Prayer break start').fill('15:10');await f('Prayer break minutes').fill('10');await b('Review prayer break').tap();await page.getByTestId('prayer-break-confirm').waitFor();
  await b('Reserve this break').tap();await t('Prayer break reserved in protected time. No prayer was marked and no alert was created.').waitFor();await b('Agenda').tap();
  const timeline=page.getByTestId('agenda-timeline');await timeline.getByRole('button',{name:'Open Asr prayer break · Protected · Prayer break',exact:true}).waitFor();
  assert.equal(await timeline.getByRole('checkbox',{name:/Asr prayer break/}).count(),0);
  await b('← Home').tap();await b('Chat with X').tap();await review.waitFor();await personal.getByText('1 window planned today',{exact:true}).waitFor();await personal.getByText('1 prayer break',{exact:true}).waitFor();await personal.getByText('0/5 prayers',{exact:true}).waitFor();
  assert(!rpc.some(r=>/^(mark_prayer|unmark_prayer|record_promise_result)$/.test(r.name)),'Review must not mark a prayer or promise');await checkpoint('13-account-isolation');
  // Actual unseeded signed-in fixture: date-specific creation belongs to
  // the active prayer account and saved future day, never today's task list.
  await b('Close check-in').tap();await send('What do I have tomorrow?');await page.getByTestId('dated-life-overview').waitFor();
  await b('Open Agenda timeline').tap();const nextLabel=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(next+'T00:00:00Z'));
  await timeline.getByRole('heading',{name:'Agenda for '+nextLabel,exact:true}).waitFor();
  await b('Add task on selected date').tap();await f('Task date').waitFor();assert.equal(await f('Task date').inputValue(),next);
  await f('Task title').fill('Future date practice');await f('Work time in minutes').fill('15');
  const beforeDateAdds=count('save_reviewed_task_creation');await b('Add task').tap();
  await page.getByTestId('selected-date-task-saved').getByText('Saved “Future date practice” for '+nextLabel+'.',{exact:true}).waitFor();
  await timeline.getByRole('button',{name:/Open Future date practice/}).waitFor();
  const dateCalls=rpc.filter(r=>r.name==='save_reviewed_task_creation');assert.equal(dateCalls.length,beforeDateAdds+1);
  const prayerSession=await auth();assert.equal(dateCalls.at(-1).body.expected_owner,prayerSession.user.id);assert.equal(dateCalls.at(-1).body.p_review.target_day,next);
  await b('Show all dates').tap();await page.getByRole('tab',{name:'Today',exact:true}).tap();assert.equal(await page.getByRole('checkbox',{name:/Future date practice/}).count(),0);
  await checkpoint('14-selected-date-task');
  // Exact long-term task creation is a separate user action, never a
  // projection of routines or an accidental save into the current day.
  await b('← Chat').tap();await f('Message X').waitFor();
  await send('Set aside time for tuition on 2027-01-15 at 17:00 for 60 min');await f('Window date').waitFor();assert.equal(await f('Window date').inputValue(),'2027-01-15');await b('Save window').tap();await t('Tuition').waitFor();await b('Chat').tap();await f('Message X').waitFor();
  await send('Private reminder: Fictional private label on 2027-01-15 at 9 am');
  await f('Medication name').waitFor();assert.equal(await f('Medication name').inputValue(),'Fictional private label');
  assert.equal(await f('Medication reminder time').inputValue(),'09:00');
  await f('Dose as written').fill('sample dose');await f('Dose unit').fill('sample unit');await f('Medication instruction source').fill('Fictional label');
  await b('Save reminder').tap();await t('Your private reminder is saved on this device. I won’t include its details in chat.').waitFor();
  const privateOwner=prayerSession.user.id,privateKey='@lifequest/medications/v1/'+privateOwner;
  const privateBefore=await get(privateKey);assert.equal(privateBefore.reminders.length,1);assert.equal(privateBefore.reminders[0].name,'Fictional private label');assert.equal(privateBefore.reminders[0].startDate,'2027-01-15');assert.equal(privateBefore.reminders[0].endDate,'2027-01-15');assert.deepEqual(privateBefore.records,[]);
  await send('Show my saved plan on January 15, 2027');
  const later=page.getByTestId('later-agenda-screen');await later.getByRole('heading',{name:'Saved plan',exact:true}).waitFor();
  await later.getByText('No saved one-off tasks start on this date.',{exact:true}).waitFor();
  const protectedLater=later.getByTestId('later-protected-time');await protectedLater.getByText('Tuition',{exact:true}).waitFor();await protectedLater.getByText('17:00–18:00',{exact:true}).waitFor();
  const privateLater=later.getByTestId('later-private-reminders');
  await privateLater.getByRole('button',{name:'Show private reminder times'}).waitFor();
  assert.equal(await privateLater.getByText('09:00',{exact:true}).count(),0);
  await privateLater.getByRole('button',{name:'Show private reminder times'}).tap();await privateLater.getByText('09:00',{exact:true}).waitFor();
  assert.equal(await privateLater.getByText(/Fictional private label|sample dose|sample unit|Fictional label/).count(),0);
  assert.deepEqual(await get(privateKey),privateBefore);
  assert(!rpc.some(r=>/Fictional private label|sample dose|sample unit|private-reminder:/.test(JSON.stringify(r.body))));
  await privateLater.getByText('Private reminders',{exact:true}).evaluate(el=>el.scrollIntoView({block:'start'}));await checkpoint('15-private-future-time');
  await privateLater.getByRole('button',{name:'Hide private reminder times'}).tap();
  const prayerLater=later.getByTestId('later-prayer-windows');
  const prayerRowsBefore=await page.evaluate(async ({fixture,owner})=>{const token=JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]);const r=await fetch(fixture+'/rest/v1/prayer_occurrences?user_id=eq.'+owner+'&occurrence_date=eq.2027-01-15',{headers:{apikey:'local-signed-in-fixture-only',Authorization:'Bearer '+token.access_token}});return r.json();},{fixture,owner:privateOwner});
  assert.deepEqual(prayerRowsBefore,[]);
  assert.equal(await prayerLater.getByText('Fajr',{exact:true}).count(),0);
  await prayerLater.getByRole('button',{name:'Check saved prayer windows'}).tap();
  await prayerLater.getByText(/No saved prayer windows for this date/).waitFor();await prayerLater.getByText('Earlier Isha',{exact:true}).waitFor();
  await prayerLater.getByRole('button',{name:'Preview calculated prayer windows'}).tap();
  await prayerLater.getByText('Calculated preview · not saved',{exact:true}).waitFor();await prayerLater.getByText('Fajr',{exact:true}).waitFor();
  await prayerLater.getByText('05:00 – 06:30',{exact:true}).waitFor();await prayerLater.getByText('19:30 – 05:00 next day',{exact:true}).first().waitFor();
  assert.equal(await prayerLater.getByRole('checkbox').count(),0);
  const prayerRowsAfter=await page.evaluate(async ({fixture,owner})=>{const token=JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]);const r=await fetch(fixture+'/rest/v1/prayer_occurrences?user_id=eq.'+owner+'&occurrence_date=eq.2027-01-15',{headers:{apikey:'local-signed-in-fixture-only',Authorization:'Bearer '+token.access_token}});return r.json();},{fixture,owner:privateOwner});
  assert.deepEqual(prayerRowsAfter,prayerRowsBefore);
  await prayerLater.getByText('Prayer windows',{exact:true}).evaluate(el=>el.scrollIntoView({block:'start'}));await checkpoint('15-future-prayer-preview');
  await checkpoint('15-long-term-protected-window');
  await b('Add task on selected date').tap();await f('Task date').waitFor();assert.equal(await f('Task date').inputValue(),'2027-01-15');
  await f('Task title').fill('Long-term project milestone');await f('Task date').fill('2027-01-16');await f('Work time in minutes').fill('25');
  const beforeFarAdds=count('save_reviewed_task_creation');await b('Add task').tap();
  await later.getByTestId('later-date-task-saved').getByText('Saved “Long-term project milestone” for 16 Jan 2027.',{exact:true}).waitFor();
  assert.equal(await later.getByText('Long-term project milestone',{exact:true}).count(),0);
  await b('Open saved date').tap();await later.getByText('Long-term project milestone',{exact:true}).waitFor();
  assert.equal(await later.getByRole('radio',{name:'Saved plan',exact:true}).getAttribute('aria-checked'),'true');
  await protectedLater.getByText('No saved personal windows for this date.',{exact:true}).waitFor();assert.equal(await protectedLater.getByText('Tuition',{exact:true}).count(),0);
  await privateLater.getByRole('button',{name:'Show private reminder times'}).tap();await privateLater.getByText('No saved reminder times on this date.',{exact:true}).waitFor();await privateLater.getByRole('button',{name:'Hide private reminder times'}).tap();
  await prayerLater.getByRole('button',{name:'Check saved prayer windows'}).tap();await prayerLater.getByText('Saved windows · read only',{exact:true}).waitFor();
  assert.equal(await prayerLater.getByRole('button',{name:/Preview calculated prayer windows/}).count(),0);
  await prayerLater.getByText('05:00 – 06:30',{exact:true}).waitFor();
  const farCalls=rpc.filter(r=>r.name==='save_reviewed_task_creation');assert.equal(farCalls.length,beforeFarAdds+1);
  assert.equal(farCalls.at(-1).body.expected_owner,prayerSession.user.id);assert.equal(farCalls.at(-1).body.p_review.target_day,'2027-01-16');
  await checkpoint('15-long-term-date-task');
  // Saving another task without changing the picked date refreshes that
  // exact saved snapshot, without opening a different date or duplicating it.
  await b('Add task on selected date').tap();await f('Task date').waitFor();assert.equal(await f('Task date').inputValue(),'2027-01-16');
  await f('Task title').fill('Second long-term task');await b('Add task').tap();
  await later.getByText('Second long-term task',{exact:true}).waitFor();
  assert.equal(await later.getByText('Long-term project milestone',{exact:true}).count(),1);
  assert.equal(await later.getByText('Second long-term task',{exact:true}).count(),1);
  assert.equal(count('save_reviewed_task_creation'),beforeFarAdds+2);
  await b('Chat').tap();await f('Message X').waitFor();await b('Agenda').tap();await page.getByRole('tab',{name:'Today',exact:true}).tap();
  assert.equal(await page.getByRole('checkbox',{name:/Long-term project milestone|Second long-term task/}).count(),0);
  // A cold restore never retains disclosure; exact same owner may reopen it.
  await b('← Home').tap();await page.reload();await t('Prayer Willow').waitFor();await chat();
  if(!await page.getByRole('tab',{name:'Tasks',exact:true}).isVisible())await b('Quick actions').tap();await page.getByRole('tab',{name:'Tasks',exact:true}).tap();await b('Find a saved task').tap();
  await send('Show my saved plan on January 15, 2027');await privateLater.getByRole('button',{name:'Show private reminder times'}).waitFor();
  assert.equal(await privateLater.getByText('09:00',{exact:true}).count(),0);
  await privateLater.getByRole('button',{name:'Show private reminder times'}).tap();await privateLater.getByText('09:00',{exact:true}).waitFor();
  assert.deepEqual(await get(privateKey),privateBefore);
  await b('Chat').tap();await f('Message X').waitFor();await b('Home').tap();await signOut();
  await credentials('returning@example.invalid');await b('Sign in').tap();await t('Returning River').waitFor();await t('River private task').waitFor();await chat();
  if(!await page.getByRole('tab',{name:'Tasks',exact:true}).isVisible())await b('Quick actions').tap();await page.getByRole('tab',{name:'Tasks',exact:true}).tap();await b('Find a saved task').tap();
  await send('Show my saved plan on January 15, 2027');await privateLater.getByRole('button',{name:'Show private reminder times'}).tap();
  await privateLater.getByText('No saved reminder times on this date.',{exact:true}).waitFor();
  assert.equal(await privateLater.getByText('09:00',{exact:true}).count(),0);
  assert.deepEqual(await get(privateKey),privateBefore);await prayerLater.getByText(/Prayer tracking is off|A verified saved location is needed/).waitFor();assert.equal(await prayerLater.getByRole('button',{name:'Check saved prayer windows'}).count(),0);await checkpoint('16-private-account-isolation');
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert(!bad.length,JSON.stringify(bad));console.log('OWNER DAY JOURNEY PASS',width,JSON.stringify({calls:rpc.map(r=>r.name),outcomes:records.map(r=>({stage:r.stage,counts:r.counts}))}));
 }catch(e){console.error('FAIL stage',step,await page.locator('body').innerText().catch(()=>''),JSON.stringify({bad,external,errors}));await page.screenshot({path:out+'/failure-'+width+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
