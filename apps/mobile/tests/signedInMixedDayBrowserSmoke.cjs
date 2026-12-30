const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-mixed-day',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);assert(Number.isFinite(+clock));
const date=n=>new Date(+clock+n*86400000).toISOString().slice(0,10),first=date(1),later=date(4),deadline=date(5);
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],external=[],rpc=[],bad=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{const u=new URL(r.url());if(u.origin===fixture&&u.pathname.includes('/rpc/'))rpc.push({name:u.pathname.split('/').at(-1),status:r.status(),body:r.request().postDataJSON()});if(u.origin===fixture&&r.status()>=400)bad.push({path:u.pathname,status:r.status()});});
 await ctx.route('**/*',route=>{const origin=new URL(route.request().url()).origin;if(origin===new URL(site).origin||origin===fixture)return route.continue();external.push(origin);return route.abort()});
 const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true}),mixed=page.getByTestId('mixed-day-review'),study=page.getByTestId('study-slot-review');
 const send=async value=>{await f('Message X').fill(value);await b('Send message').tap()};
 const chat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor()};
 const snap=async name=>{assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));if(name.startsWith('mixed-')){const footer=page.getByTestId('mixed-day-actions'),box=await footer.boundingBox();assert(box&&box.y>=0&&box.y+box.height<= (w===320?700:w===430?900:844)+1);for(const btn of await footer.getByRole('button').all()){const r=await btn.boundingBox();assert(r&&r.height>=44&&r.x>=0&&r.x+r.width<=w);}}await page.screenshot({path:out+'/'+name+'-'+w+'.png'})};
 const writes=()=>rpc.filter(x=>/^save_reviewed_.*agenda_schedule$/.test(x.name));
 let step='login';
 try{
  await page.clock.install({time:clock});await page.goto(site);await f('Email').fill('agenda@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Agenda Birch').waitFor();await t('Birch chat check').waitFor();await chat();
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
  const windowKey='@lifequest/mixed-planning-windows/v1/'+owner,key='@lifequest/project-cards/v1/'+owner,protectKey='@lifequest/protected-time/v1/'+owner,medKey='@lifequest/medications/v1/'+owner;
  const read=k=>page.evaluate(k=>localStorage.getItem(k),k),cards=async()=>JSON.parse(await read(key)),exam=async()=>(await cards()).find(x=>x.title==='Whole day exam'),windows=async()=>JSON.parse(await read(windowKey))?.windows??[];
  const openWindow=async(day)=>{
   const chosen=(await windows()).find(x=>x.day===day);assert(chosen,'Expected exact saved window for '+day);
   const panel=page.getByTestId('mixed-planning-windows');await panel.waitFor();
   const show=b('Show saved planning windows');if(await show.count())await show.tap();
   const row=panel.getByTestId('saved-planning-window-'+chosen.id);await row.waitFor();
   const opener=row.getByRole('button',{name:/Review saved window for/});if(await opener.getAttribute('aria-expanded')!=='true')await opener.tap();
   return row;
  };
  step='author study and private commitments';await send('I have Whole day exam on '+deadline);await heading('Review what’s on your plate').waitFor();await b('Save selected cards').tap();await heading('Review what’s on your plate').waitFor({state:'hidden'});
  await send('Add chapters to Whole day exam: Testing / Boundaries / 45 min; Testing / Review / 45 min');const syllabus=page.getByTestId('chat-syllabus-review');await syllabus.waitFor();await syllabus.getByRole('button',{name:'Add 2 selected chapters',exact:true}).tap();await b('Open saved syllabus').tap();await heading('Whole day exam').waitFor();await b('Open syllabus').tap();
  for(const [title,day] of [['Boundaries',first],['Review',later]]){await b('Plan study: '+title).tap();await f('Chapter study day').fill(day);await b('Save chapter study block').tap();await t('Study block added to Agenda.').waitFor();}
  await b('Chat').tap();await f('Message X').waitFor();await b('Home').tap();await chat();
  await send('Set aside time for rest tomorrow at 11:45 for 15 min');await f('Window start').waitFor();await b('Save window').tap();await t('Rest').first().waitFor();await b('Chat').tap();
  await send('Private reminder: Fictional mixed label tomorrow at 9 am');await f('Medication name').waitFor();await f('Dose as written').fill('sample dose');await f('Dose unit').fill('sample unit');await f('Medication instruction source').fill('Fictional label');await b('Save reminder').tap();await t('Your private reminder is saved on this device. I won’t include its details in chat.').waitFor();
  const baseline=await read(key),privateBefore=await Promise.all([read(protectKey),read(medKey)]);
  step='read-only openings from X';await send('Check my free time tomorrow from 8 am to noon');await page.getByTestId('agenda-batch-planner').waitFor();
  assert.equal(await f('Window start').inputValue(),'08:00');assert.equal(await f('Window end').inputValue(),'12:00');await f('Rest minutes at start').fill('10');
  assert.equal(await b('Review tasks and study').count(),0);assert.equal(await b('Review available task times').count(),0);
  await b('Check unassigned time').tap();const open=page.getByTestId('agenda-open-time');await open.waitFor();
  await open.getByRole('heading',{name:'119 min unassigned'}).waitFor();await open.getByText('08:10 – 08:50',{exact:true}).waitFor();await open.getByText('09:11 – 09:50',{exact:true}).waitFor();await open.getByText('10:55 – 11:35',{exact:true}).waitFor();
  assert((await open.innerText()).includes('2 saved untimed tasks')&&(await open.innerText()).includes('1 saved untimed study session'));
  assert.equal(await b('Save 2 selected task times').count(),0);
  const actions=page.getByTestId('agenda-open-time-actions'),bounds=await actions.boundingBox();assert(bounds&&bounds.y>=0&&bounds.y+bounds.height<=(w===320?700:w===430?900:844)+1);
  for(const btn of await actions.getByRole('button').all()){const r=await btn.boundingBox();assert(r&&r.height>=44&&r.x>=0&&r.x+r.width<=w);}
  await snap('unassigned-time');
  await b('See saved commitments').tap();await open.getByText('Private reminder · 09:00 – 09:01',{exact:true}).waitFor();await open.getByText('Birch fixed class · 10:00 – 10:45',{exact:true}).waitFor();assert(!(await open.innerText()).includes('Fictional mixed label'));
  await b('Change hours').tap();assert.equal(await f('Window start').inputValue(),'08:00');await f('Window start').fill('09:55');await f('Rest minutes at start').fill('15');await b('Check unassigned time').tap();await t('Your rest overlaps a saved commitment. Choose another start or rest length.').waitFor();assert.equal(await open.count(),0);
  await f('Window start').fill('08:00');await f('Rest minutes at start').fill('10');await b('Check unassigned time').tap();await open.getByRole('heading',{name:'119 min unassigned'}).waitFor();
  if(w===430){
   const peer=await ctx.newPage();await peer.goto(site);const revised=JSON.parse(privateBefore[0]);revised.entries[0].title='Peer revised availability';
   await peer.evaluate(({key,value})=>localStorage.setItem(key,value),{key:protectKey,value:JSON.stringify(revised)});
   await t('Your planning data changed. Check again before relying on these openings.').waitFor();assert.equal(await open.getByRole('heading',{name:'119 min unassigned'}).count(),0);
   await peer.evaluate(({key,value})=>localStorage.setItem(key,value),{key:protectKey,value:privateBefore[0]});await peer.close();
   await b('Reload planning data').tap();await f('Window start').waitFor();await b('Check unassigned time').tap();await open.getByRole('heading',{name:'119 min unassigned'}).waitFor();
  }
  step='choose a real opening for reviewed tasks, then leave it free';
  const opening=open.getByRole('radio',{name:'Choose opening 09:11 – 09:50 · 39 min',exact:true});
  assert.equal(await b('Review work in selected opening').count(),0);await opening.tap();assert.equal(await opening.getAttribute('aria-checked'),'true');await snap('chosen-opening');
  await b('Review work in selected opening').tap();await f('Window start').waitFor();
  assert.equal(await f('Window start').inputValue(),'09:11');assert.equal(await f('Window end').inputValue(),'09:50');assert.equal(await f('Rest minutes at start').inputValue(),'0');await t('Chosen opening: 09:11–09:50. Your earlier rest and commitments stay where they are. Review tasks, study, or leave it free.').waitFor();
  assert.equal(writes().length,0);assert.equal(await read(windowKey),null);
  assert.equal(await b('Plan several dates').count(),0);assert.equal(await b('Next day').count(),0);assert.equal(await b('Check unassigned time').count(),0);
  for(const label of ['Review available task times','Leave opening free']){const box=await b(label).boundingBox();assert(box&&box.height>=44&&box.y>=0&&box.y+box.height<=(w===320?700:w===430?900:844)+1);}
  await snap('chosen-hours');
  await b('Review available task times').tap();const gapReview=page.getByTestId('agenda-batch-review');await gapReview.waitFor();const planned=await gapReview.getByRole('checkbox').all();assert.equal(planned.length,1);assert(/09:11 – 09:41/.test(await planned[0].getAttribute('aria-label')));assert.equal(writes().length,0);
  await b('Cancel review').tap();await b('Leave opening free').tap();await f('Message X').waitFor();assert.equal(await read(key),baseline);assert.deepEqual(await Promise.all([read(protectKey),read(medKey)]),privateBefore);assert.equal(writes().length,0);assert.equal(await read(windowKey),null);
  step='read-only openings from Agenda';await b('Agenda').tap();await b('Plan several tasks').tap();await b('Next day').tap();
  await f('Window start').fill('08:00');await f('Window end').fill('12:00');await f('Rest minutes at start').fill('10');await b('Check unassigned time').tap();await open.getByRole('heading',{name:'119 min unassigned'}).waitFor();
  await b('Keep time free').tap();await b('← Home').tap();await chat();assert.equal(await read(key),baseline);assert.equal(writes().length,0);assert.equal(await read(windowKey),null);

  if(w===390){
   step='unknown timed duration is not open time';await send('Add task: Birch unknown duration on '+date(2)+' at 10 am');
   await f('Task title').waitFor();assert.equal(await f('Task title').inputValue(),'Birch unknown duration');assert.equal(await f('Work time in minutes').inputValue(),'');
   await page.getByRole('button',{name:'Add task',exact:true}).last().tap();await f('Task title').waitFor({state:'hidden'});await page.getByText(/Saved “Birch unknown duration” for/).waitFor();
   await send('When am I free tomorrow?');await f('Window start').waitFor();assert.equal(await f('Window start').inputValue(),'');await b('Next day').tap();
   await f('Window start').fill('08:00');await f('Window end').fill('12:00');await f('Rest minutes at start').fill('0');await b('Check unassigned time').tap();
   await open.getByRole('heading',{name:'Could not confirm open time'}).waitFor();await open.getByText('Birch unknown duration',{exact:true}).waitFor();
   assert.equal(await open.getByText(/min · leave it open/).count(),0);assert.equal(await open.getByRole('radio').count(),0);assert.equal(await b('Review work in selected opening').count(),0);await snap('unknown-duration-open-time');await b('Leave unchanged').tap();await f('Message X').waitFor();
   assert.equal(await read(key),baseline);assert.deepEqual(await Promise.all([read(protectKey),read(medKey)]),privateBefore);assert.equal(writes().length,0);
   await send('Check time overlaps tomorrow');await f('Window start').waitFor();await b('Next day').tap();await b('Review time overlaps').tap();
   const uncertain=page.getByTestId('agenda-conflict-review');await uncertain.getByRole('heading',{name:'Cannot rule out overlaps',exact:true}).waitFor();await uncertain.getByText('Birch unknown duration',{exact:true}).waitFor();
   assert.equal(await uncertain.getByRole('heading',{name:'No known overlaps',exact:true}).count(),0);
   await uncertain.getByRole('heading',{name:'Saved time overlaps'}).scrollIntoViewIfNeeded();await snap('unknown-duration-overlap');
   await b('Back to time review').tap();await b('Chat').tap();await f('Message X').waitFor();assert.equal(writes().length,0);
  }
  step='study-first mixed review';await send('Plan my day tomorrow');await page.getByTestId('agenda-batch-planner').waitFor();
  assert.equal(await page.getByRole('radio',{name:'Study first'}).getAttribute('aria-checked'),'true');
  await f('Window start').fill('08:00');await f('Window end').fill('12:00');await f('Rest minutes at start').fill('10');await b('Review tasks and study').tap();await mixed.waitFor();
  await mixed.getByText('Testing: Boundaries',{exact:true}).waitFor();await mixed.getByText('Birch fixed class',{exact:true}).waitFor();await mixed.getByText('Private reminder',{exact:true}).waitFor();
  const text=await mixed.innerText();assert(text.includes('08:10 – 08:55')&&text.includes('09:11 – 09:41')&&text.includes('10:55 – 11:25'));assert(!text.includes('Fictional mixed label'));assert(text.indexOf('Keep time for rest')<text.indexOf('Testing: Boundaries')&&text.indexOf('Testing: Boundaries')<text.indexOf('Birch fixed class'));
  assert.equal(await f('Window start').count(),0);assert.equal(await read(key),baseline);assert.equal(writes().length,0);assert.equal(await read(windowKey),null);await snap('mixed-study-first');
  await b('Keep time free').tap();await f('Window start').waitFor();assert.equal(await f('Window start').inputValue(),'08:00');assert.equal(await read(key),baseline);assert.equal(writes().length,0);assert.equal(await read(windowKey),null);
  await b('Review tasks and study').tap();await mixed.waitFor();
  // A user can explicitly retain the availability without keeping proposed
  // assignments or starting either phase.
  await b('Keep this window for later').tap();await t('Planning window saved on this device. No times were scheduled. Continue from Agenda even after closing LifeQuest.').waitFor();
  assert.deepEqual((await windows()).map(x=>[x.day,x.start,x.end,x.rest,x.first]),[[first,'08:00','12:00',10,'study']]);assert.equal(await read(key),baseline);assert.equal(writes().length,0);
  assert(!JSON.stringify(await windows()).includes('Fictional mixed label'));assert(!JSON.stringify(await windows()).includes('Birch'));
  await b('Review study times first').tap();await f('Free window start').waitFor();assert.equal(await f('Free window start').inputValue(),'08:10');assert.equal(await f('Free window end').inputValue(),'12:00');
  await b('Review study times').tap();await study.getByRole('checkbox',{name:/Choose Testing: Boundaries at 08:10/}).waitFor();await b('Save selected study times').tap();await t('Study times saved. No reminders were enabled.').waitFor();assert.equal((await exam()).studyPlan.sessions[0].plannedTime,'08:10');assert.equal(writes().length,0);
  await b('Review remaining tasks').tap();await f('Window start').waitFor();assert.equal(await f('Window start').inputValue(),'08:00');assert.equal(await f('Window end').inputValue(),'12:00');assert.equal(await f('Rest minutes at start').inputValue(),'10');
  // The original receipt's direct continuation worked, but it must also
  // survive actual reload after the first domain's confirmed save.
  step='cold resume after study save';await page.reload();await page.getByTestId('agenda-batch-planner').waitFor();await b('Agenda').tap();
  let row=await openWindow(first);await row.getByRole('button',{name:'Review tasks',exact:true}).tap();
  await f('Window start').waitFor();assert.equal(await f('Window start').inputValue(),'08:00');assert.equal(await f('Window end').inputValue(),'12:00');assert.equal(await f('Rest minutes at start').inputValue(),'10');assert.equal((await exam()).studyPlan.sessions[0].plannedTime,'08:10');assert.equal(writes().length,0);
  await b('Review available task times').tap();const tasks=page.getByTestId('agenda-batch-review');const firstTask=tasks.getByRole('checkbox',{name:/Select suggested time for Birch .* · 09:11 – 09:41/});await firstTask.waitFor();
  await b('Save 2 selected task times').tap();await t('2 task times saved together.').waitFor();assert.equal(writes().length,1);assert.equal(writes()[0].body.p_plan.day,first);assert.deepEqual(writes()[0].body.p_plan.rows.map(r=>r.time),['09:11','10:55']);
  const afterStudy=await read(key);
  await b('View Agenda').tap();await b('← Home').tap();await chat();step='task-first mixed review';
  await send('Plan tasks and study');await f('Window start').waitFor();for(let i=0;i<4;i++)await b('Next day').tap();await page.getByRole('radio',{name:'Tasks first'}).tap();await f('Window start').fill('14:00');await f('Window end').fill('16:30');await f('Rest minutes at start').fill('15');await b('Review tasks and study').tap();await mixed.waitFor();
  await mixed.getByRole('checkbox',{name:/Select suggested time for Birch review homework · 14:15 – 14:40/}).waitFor();await mixed.getByText('Testing: Review',{exact:true}).waitFor();assert((await mixed.innerText()).includes('14:45 – 15:30'));assert.equal(await read(key),afterStudy);assert.equal(writes().length,1);await snap('mixed-tasks-first');
  if(w===430){
   // An independently edited private commitment invalidates the actual mixed review,
   // even when its times happen not to alter the visible task proposal.
   const peer=await ctx.newPage();await peer.goto(site);const changed=JSON.parse(privateBefore[0]);changed.entries[0].title='Peer reviewed rest';privateBefore[0]=JSON.stringify(changed);
   await peer.evaluate(({key,value})=>localStorage.setItem(key,value),{key:protectKey,value:privateBefore[0]});await b('Reload planning data').waitFor();
   assert.equal(await b('Save 1 selected task time').isEnabled(),false);assert.equal(writes().length,1);assert.equal(await read(key),afterStudy);assert.equal(await read(protectKey),privateBefore[0]);await peer.close();
   await b('Reload planning data').tap();await f('Window start').waitFor();assert.equal(await f('Window start').inputValue(),'14:00');await b('Review tasks and study').tap();await mixed.getByRole('checkbox',{name:/Select suggested time for Birch review homework · 14:15 – 14:40/}).waitFor();
   assert.equal(await read(protectKey),privateBefore[0]);
  }
  await b('Save 1 selected task time').tap();await t('1 task time saved together.').waitFor();assert.equal(writes().length,2);assert.equal(writes()[1].body.p_plan.day,later);assert.equal(writes()[1].body.p_plan.rows[0].time,'14:15');await b('Review study in this window').waitFor();await snap('task-receipt');
  await b('Review study in this window').tap();await f('Free window start').waitFor();assert.equal(await f('Free window start').inputValue(),'14:15');assert.equal(await f('Free window end').inputValue(),'16:30');
  // The remote task receipt is already confirmed; the second domain is not.
  // Closing the whole app restores the exact saved planning window and
  // original 15-min rest, not stale suggested study times.
  step='cold resume after task save';assert.deepEqual((await windows()).map(x=>[x.day,x.first]),[[first,'study'],[later,'tasks']]);await page.reload();
  await page.getByRole('tab',{name:'Today',exact:true}).tap();row=await openWindow(later);await row.scrollIntoViewIfNeeded();await snap('saved-window');
  await row.getByRole('button',{name:'Review study',exact:true}).tap();await f('Free window start').waitFor();assert.equal(await f('Free window start').inputValue(),'14:15');assert.equal(await f('Free window end').inputValue(),'16:30');await t(/5 min spacing around tasks/).waitFor();
  await b('Review study times').tap();await study.getByRole('checkbox',{name:/Choose Testing: Review at 14:45/}).waitFor();await b('Save selected study times').tap();await t('Study times saved. No reminders were enabled.').waitFor();
  const saved=await exam();assert.deepEqual(saved.studyPlan.sessions.map(s=>[s.day,s.plannedTime]),[[first,'08:10'],[later,'14:45']]);assert(saved.studyPlan.sessions.every(s=>!s.reminderTime&&!s.complete));assert.deepEqual(await Promise.all([read(protectKey),read(medKey)]),privateBefore);
  await page.reload();await page.getByRole('tab',{name:'Study',exact:true}).tap();await t('Testing: Review',{exact:true}).first().waitFor();assert.deepEqual((await exam()).studyPlan.sessions,saved.studyPlan.sessions);
  step='remove one exact saved window from Coming up';await page.getByRole('tab',{name:'Coming up',exact:true}).tap();row=await openWindow(first);await row.scrollIntoViewIfNeeded();await snap('coming-up-saved-window');
  await row.getByRole('button',{name:'Remove saved window',exact:true}).tap();await row.getByRole('button',{name:'Keep saved window',exact:true}).tap();assert.equal((await windows()).length,2);
  if(w===430){
   const peer=await ctx.newPage();await peer.goto(site);const modified=JSON.parse(await read(windowKey));modified.windows[0].first='tasks';
   await peer.evaluate(({key,value})=>localStorage.setItem(key,value),{key:windowKey,value:JSON.stringify(modified)});await t('Saved planning windows changed or could not be checked. Reload them before continuing.').waitFor();
   assert.equal((await windows())[0].first,'tasks');await b('Reload saved windows').tap();await page.getByTestId('saved-planning-window-'+modified.windows[0].id).waitFor();await peer.close();row=await openWindow(first);
  }
  await row.getByRole('button',{name:'Remove saved window',exact:true}).tap();await row.getByRole('button',{name:'Confirm remove window',exact:true}).tap();await row.waitFor({state:'hidden'});assert.deepEqual((await windows()).map(x=>x.day),[later]);assert.equal(writes().length,2);assert.deepEqual((await exam()).studyPlan.sessions,saved.studyPlan.sessions);
  if(w!==390){
   step='explicitly save one task in newly chosen opening';
   await page.getByRole('tab',{name:'Today',exact:true}).tap();await b('Plan several tasks').tap();await b('Next day').tap();await b('Next day').tap();
   await f('Window start').fill('14:00');await f('Window end').fill('15:00');await f('Rest minutes at start').fill('10');await b('Check unassigned time').tap();
   await open.getByRole('radio',{name:'Choose opening 14:10 – 15:00 · 50 min',exact:true}).tap();await b('Review work in selected opening').tap();
   await f('Window start').waitFor();assert.equal(await f('Window start').inputValue(),'14:10');assert.equal(writes().length,2);await b('Review available task times').tap();
   await tasks.getByRole('checkbox',{name:/Select suggested time for Birch prepare lesson · 14:10 – 14:40/}).waitFor();await b('Save 1 selected task time').tap();await t('1 task time saved together.').waitFor();
   assert.equal(writes().length,3);assert.equal(writes()[2].body.p_plan.day,date(2));assert.equal(writes()[2].body.p_plan.rows[0].time,'14:10');assert.equal(writes()[2].body.p_plan.start,'14:10');assert.equal(writes()[2].body.p_plan.end,'15:00');assert.equal(writes()[2].body.p_plan.rest,0);assert.deepEqual(await Promise.all([read(protectKey),read(medKey)]),privateBefore);
   await b('View Agenda').tap();
  }
  if(w===430){
   step='elapsed-start recovery';await page.getByRole('tab',{name:'Today',exact:true}).tap();await b('Plan several tasks').tap();await b('Plan tasks + study').tap();
   await f('Window start').fill('11:30');await f('Window end').fill('13:00');await f('Rest minutes at start').fill('5');await b('Review tasks and study').tap();await mixed.waitFor();
   await b('Keep this window for later').tap();await t('Planning window saved on this device. No times were scheduled. Continue from Agenda even after closing LifeQuest.').waitFor();
   await b('Agenda').tap();await page.clock.fastForward(31*60000);
   row=await openWindow(date(0));await row.getByText('The original start has passed. Choose new remaining hours before reviewing.',{exact:true}).waitFor();
   await row.getByRole('button',{name:'Edit remaining window',exact:true}).tap();await f('Window start').waitFor();assert.equal(await f('Window start').inputValue(),'11:30');assert.equal(await f('Window end').inputValue(),'13:00');
   await b('Review tasks and study').tap();await page.getByText(/Choose a future|Choose a valid time window|Choose future|Choose an available|The time window must/i).first().waitFor();assert.equal(writes().length,3);
   await f('Window start').fill('12:00');await b('Review tasks and study').tap();await mixed.waitFor();await b('Keep time free').tap();await b('Agenda').tap();
   row=await openWindow(date(0));await row.getByRole('button',{name:'Remove saved window',exact:true}).tap();await row.getByRole('button',{name:'Confirm remove window',exact:true}).tap();await row.waitFor({state:'hidden'});assert.deepEqual((await windows()).map(x=>x.day),[later]);assert.equal(writes().length,3);
  }
  await b('← Home').tap();await t('0 Coins').waitFor();
  step='actual saved timed study overlaps a new private reminder';
  await chat();await send('Private reminder: Fictional later collision tomorrow at 8:15 am');
  await f('Medication name').waitFor();await f('Dose as written').fill('sample dose');await f('Dose unit').fill('sample unit');await f('Medication instruction source').fill('Fictional label');await b('Save reminder').tap();await t('Your private reminder is saved on this device. I won’t include its details in chat.').waitFor();
  await send('Check time overlaps tomorrow');await f('Window start').waitFor();await b('Review time overlaps').tap();const conflict=page.getByTestId('agenda-conflict-review');await conflict.getByRole('heading',{name:'1 overlapping pair',exact:true}).waitFor();
  await conflict.getByText('08:15 – 08:16 · same time',{exact:true}).waitFor();await conflict.getByText('Whole day exam',{exact:true}).waitFor();await conflict.getByText('Study · 08:10 – 08:55',{exact:true}).waitFor();assert(!(await conflict.innerText()).includes('Fictional later collision'));
  assert.deepEqual((await exam()).studyPlan.sessions,saved.studyPlan.sessions);
  await conflict.getByRole('heading',{name:'Saved time overlaps'}).scrollIntoViewIfNeeded();await snap('study-saved-overlap');
  await b('Back to time review').tap();await b('Chat').tap();await b('Home').tap();await t('0 Coins').waitFor();
  step='account isolation';const retained=await read(windowKey);await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await f('Email').fill('returning@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Returning River').waitFor();await b('Agenda').tap();await t('River private task').waitFor();assert.equal(await page.getByTestId('mixed-planning-windows').count(),0);assert.equal(await read(windowKey),retained);
  if(w===430){
   step='explicit corrupt window recovery';
   const otherOwner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),badKey='@lifequest/mixed-planning-windows/v1/'+otherOwner;
   await page.evaluate(k=>localStorage.setItem(k,'{unreadable'),badKey);await page.reload();await b('Show saved planning windows').tap();
   await t('Saved planning windows are unreadable. Nothing was overwritten.').waitFor();assert.equal(await read(badKey),'{unreadable');
   await b('Remove unreadable window copy').tap();await b('Keep unreadable copy').tap();assert.equal(await read(badKey),'{unreadable');
   await b('Remove unreadable window copy').tap();await b('Confirm remove unreadable copy').tap();await page.getByTestId('mixed-planning-windows').waitFor({state:'hidden'});assert.equal(await read(badKey),null);assert.equal(await read(windowKey),retained);
  }
  assert(!rpc.some(x=>/complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase/.test(x.name)));assert(!rpc.some(x=>JSON.stringify(x.body).includes('Fictional mixed label')||JSON.stringify(x.body).includes('Fictional later collision')));assert.deepEqual(bad,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log(w+'px real credential mixed-day staged study-first and tasks-first review; saved availability, cold follow-through, exact receipts, peer edit, removal and owner isolation PASS');
 }catch(e){console.error('Failed stage',step,await page.locator('body').innerText().catch(()=>''),JSON.stringify({bad,errors,external}));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e}finally{await ctx.close()}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
