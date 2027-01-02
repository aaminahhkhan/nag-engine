const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-mixed-week',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);assert(Number.isFinite(+clock));
const date=n=>new Date(+clock+n*86400000).toISOString().slice(0,10),first=date(1),later=date(4),deadline=date(5);
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],external=[],rpc=[],bad=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{const u=new URL(r.url());if(u.origin===fixture&&u.pathname.includes('/rpc/'))rpc.push({name:u.pathname.split('/').at(-1),status:r.status(),body:r.request().postDataJSON()});if(u.origin===fixture&&r.status()>=400)bad.push({path:u.pathname,status:r.status()});});
 await ctx.route('**/*',route=>{const origin=new URL(route.request().url()).origin;if(origin===new URL(site).origin||origin===fixture)return route.continue();external.push(origin);return route.abort()});
 const h=w===320?700:w===430?900:844;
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

  const planner=page.getByTestId('agenda-batch-planner'),week=page.getByTestId('mixed-week-review'),footer=page.getByTestId('mixed-week-actions');
  const label=day=>new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(day+'T00:00Z'));
  const firstLabel=label(first),laterLabel=label(later);
  const assertUnchanged=async()=>{assert.equal(await read(key),baseline);assert.deepEqual(await Promise.all([read(protectKey),read(medKey)]),privateBefore);assert.equal(writes().length,0);};
  const windowFields=async(day,start,end,rest)=>{
   const d=label(day);await f('Window start for '+d).fill(start);await f('Window end for '+d).fill(end);await f('Rest minutes for '+d).fill(String(rest));
  };
  const dateRow=day=>week.getByTestId('mixed-week-day-'+day);
  const checkFooter=async()=>{
   const bounds=await footer.boundingBox();assert(bounds&&bounds.y>=0&&bounds.y+bounds.height<=h+1,JSON.stringify(bounds));
   for(const btn of await footer.getByRole('button').all()){const r=await btn.boundingBox();assert(r&&r.height>=44&&r.x>=0&&r.x+r.width<=w,JSON.stringify(r));assert(await btn.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}));}
  };
  const exactReview=async()=>{
   await b('Review tasks and study by date').tap();await week.waitFor();
   await week.getByRole('heading',{name:'Your next 2 chosen days'}).waitFor();
   const header=await page.getByRole('heading',{name:'Plan your days',exact:true}).boundingBox();assert(header&&header.height<=30,JSON.stringify(header));
   assert.equal(await week.locator('[data-testid^="mixed-week-day-"]').count(),2);
   await dateRow(first).getByText('2 task times',{exact:true}).waitFor();
   await dateRow(first).getByText('1 study block',{exact:true}).waitFor();
   await dateRow(later).getByText('1 task time',{exact:true}).waitFor();
   await dateRow(later).getByText('1 study block',{exact:true}).waitFor();
   assert.equal(await b('Save 2 selected task times').count(),0);await checkFooter();await assertUnchanged();
  };
  const typed='Plan tasks and study tomorrow from 8 am to noon and on '+later+' from 2 pm to 4:30 pm';
  step='reject duplicate date alias';await send('Plan tasks and study tomorrow from 8 am to noon and on '+first+' from 2 pm to 4:30 pm');
  await t('Choose two to seven distinct dates in the next seven days, with clear start and end times for each. Nothing was scheduled.').waitFor();
  assert.equal(await planner.count(),0);assert.equal(await read(windowKey),null);
  step='choose distinct free dates';
  if(w===320){
   await send('Plan my day tomorrow');await b('Plan several dates').tap();
   const row1=page.getByRole('checkbox',{name:'Plan tasks and study on '+firstLabel,exact:true});
   assert.equal(await row1.getAttribute('aria-checked'),'true');
   await page.getByRole('checkbox',{name:'Plan tasks and study on '+laterLabel,exact:true}).tap();await b('Use different hours by date').tap();
  }else{
   await send(typed);await f('Window start for '+firstLabel).waitFor();
   assert.equal(await f('Window start for '+firstLabel).inputValue(),'08:00');
   assert.equal(await f('Window end for '+firstLabel).inputValue(),'12:00');
   assert.equal(await f('Window start for '+laterLabel).inputValue(),'14:00');
   assert.equal(await f('Window end for '+laterLabel).inputValue(),'16:30');
  }
  await windowFields(first,'08:00','12:00',10);await windowFields(later,'14:00','16:30',15);
  if(w===320){
   await b('Plan only tasks').tap();await f('Window start for '+firstLabel).waitFor();assert.equal(await f('Window start for '+laterLabel).inputValue(),'14:00');
   await b('Plan tasks + study').tap();await f('Window start for '+firstLabel).waitFor();assert.equal(await f('Rest minutes for '+laterLabel).inputValue(),'15');
  }
  await f('Rest minutes for '+laterLabel).fill('120');await f('Window end for '+laterLabel).fill('15:30');
  await b('Review tasks and study by date').tap();await page.getByText(new RegExp(laterLabel+': Choose a future start')).waitFor();assert.equal(await week.count(),0);
  assert.equal(await read(windowKey),null);await assertUnchanged();
  await windowFields(later,'14:00','16:30',15);
  await b('Review tasks and study by date').scrollIntoViewIfNeeded();await snap('week-input');
  step='inspect independent dates';await exactReview();await snap('week-overview');
  await b('View mixed day '+firstLabel).tap();
  const firstRow=dateRow(first);await firstRow.getByText('Testing: Boundaries',{exact:true}).waitFor();await firstRow.getByText('Private reminder',{exact:true}).waitFor();await firstRow.getByText('Birch fixed class',{exact:true}).waitFor();
  assert((await firstRow.innerText()).includes('08:10 – 08:55'));assert(!(await firstRow.innerText()).includes('Fictional mixed label'));
  await firstRow.getByText('Testing: Boundaries',{exact:true}).scrollIntoViewIfNeeded();await checkFooter();await snap('week-first-detail');
  await b('View mixed day '+laterLabel).tap();await dateRow(later).getByText('Testing: Review',{exact:true}).waitFor();assert.equal(await firstRow.getByText('Testing: Boundaries',{exact:true}).count(),0);
  assert((await dateRow(later).innerText()).includes('14:15 – 15:00'));await checkFooter();await snap('week-later-detail');
  await b('Cancel review').tap();await f('Window start for '+firstLabel).waitFor();
  assert.equal(await read(windowKey),null);await assertUnchanged();await exactReview();
  if(w===390){
   step='fresh remote peer change after review';
   // Another actual signed-in tab creates a task for the first date.
   const peer=await ctx.newPage();await peer.clock.install({time:clock});await peer.goto(site);
   await peer.getByText('Agenda Birch',{exact:true}).waitFor();await peer.getByText('Birch chat check',{exact:true}).waitFor();await peer.getByRole('button',{name:'Chat with X',exact:true}).tap();
   await peer.getByRole('textbox',{name:'Message X',exact:true}).fill('Add task: Birch peer new work on '+first+' at 11 am');
   await peer.getByRole('button',{name:'Send message',exact:true}).tap();
   const title=peer.getByRole('textbox',{name:'Task title',exact:true});await title.waitFor();assert.equal(await title.inputValue(),'Birch peer new work');
   await peer.getByRole('textbox',{name:'Work time in minutes',exact:true}).fill('15');
   await peer.getByRole('button',{name:'Add task',exact:true}).last().tap();await title.waitFor({state:'hidden'});await peer.getByText(/Saved “Birch peer new work” for/).waitFor();await peer.close();
   await b('Keep 2 planning windows').tap();await t('Your saved calendar changed. Review the current dates again. Nothing was scheduled.').waitFor();
   assert.equal(await read(windowKey),null);await assertUnchanged();await snap('week-remote-refusal');
   await b('Review tasks and study by date').tap();await week.waitFor();await b('View mixed day '+firstLabel).tap();
   await dateRow(first).getByText('Birch peer new work',{exact:true}).waitFor();
  }else if(w===430){
   step='same owner local peer source changes';
   const peer=await ctx.newPage();await peer.goto(site);const changed=JSON.parse(privateBefore[0]);changed.entries[0].title='Peer reviewed rest';privateBefore[0]=JSON.stringify(changed);
   await peer.evaluate(({k,v})=>localStorage.setItem(k,v),{k:protectKey,v:privateBefore[0]});await b('Reload planning data').waitFor();
   assert.equal(await b('Keep 2 planning windows').isEnabled(),false);assert.equal(await read(windowKey),null);
   await snap('week-local-refusal');await peer.close();await b('Reload planning data').tap();await f('Window start for '+firstLabel).waitFor();await exactReview();
  }
  step='keep both original hours in one local record';await b('Keep 2 planning windows').tap();await week.getByRole('heading',{name:'Planning windows kept'}).waitFor();
  assert.deepEqual((await windows()).map(x=>[x.day,x.start,x.end,x.rest,x.first]),[[first,'08:00','12:00',10,'study'],[later,'14:00','16:30',15,'study']]);
  assert(!(await read(windowKey)).includes('Birch'));assert(!(await read(windowKey)).includes('Fictional mixed label'));await assertUnchanged();await checkFooter();await snap('week-kept');
  const kept=await read(windowKey);await b('Open saved windows in Agenda').tap();
  step='cold open exact later date and first date';await page.reload();await page.getByRole('tab',{name:'Today',exact:true}).waitFor();
  let row=await openWindow(later);await row.getByRole('button',{name:'Review tasks and study again',exact:true}).tap();
  await f('Window start').waitFor();assert.equal(await f('Window start').inputValue(),'14:00');assert.equal(await f('Window end').inputValue(),'16:30');assert.equal(await f('Rest minutes at start').inputValue(),'15');await b('Review tasks and study').tap();await mixed.getByText('Testing: Review',{exact:true}).waitFor();await b('Keep time free').tap();await b('Agenda').tap();
  row=await openWindow(first);await row.getByRole('button',{name:'Review tasks',exact:true}).tap();await f('Window start').waitFor();assert.equal(await f('Window start').inputValue(),'08:00');assert.equal(await f('Rest minutes at start').inputValue(),'10');await b('Agenda').tap();
  assert.equal(await read(windowKey),kept);await assertUnchanged();
  row=await openWindow(later);await row.getByRole('button',{name:'Remove saved window',exact:true}).tap();await row.getByRole('button',{name:'Confirm remove window',exact:true}).tap();await row.waitFor({state:'hidden'});assert.deepEqual((await windows()).map(x=>x.day),[first]);await assertUnchanged();
  step='distinct owner does not see saved planning windows';await b('← Home').tap();await b('Settings').tap();await b('Sign out').tap();await f('Email').waitFor();
  await f('Email').fill('returning@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('River private task').waitFor();await b('Agenda').tap();await page.getByRole('tab',{name:'Today',exact:true}).waitFor();assert.equal(await page.getByTestId('mixed-planning-windows').count(),0);
  assert(!rpc.some(x=>/complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase/.test(x.name)));assert(!rpc.some(x=>JSON.stringify(x.body).includes('Fictional mixed label')));
  assert.deepEqual(bad,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log(w+'px actual credential multi-date mixed preview, exact local group keep, no schedules, cold reviews and owner isolation PASS');
 }catch(e){console.error('Failed stage',step,await page.locator('body').innerText().catch(()=>''),JSON.stringify({bad,errors,external}));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e}finally{await ctx.close()}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
