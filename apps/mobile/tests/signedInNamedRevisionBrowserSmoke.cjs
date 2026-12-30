const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const {openProjectCard,cardSection}=require('./projectNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844;
const clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),today=clock.toISOString().slice(0,10),day=n=>new Date(Date.parse(today+'T00:00:00Z')+n*86400000).toISOString().slice(0,10),target=day(1);
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-named-revision';assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const errors=[],external=[],writes=[];let step='login';
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true});
 const send=async text=>{await f('Message X').waitFor();await f('Message X').fill(text);await b('Send message').tap();};
 const goChat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor();};
 // Cold account entry must wait for real verified planner readiness, not
 // guess from a name/Coins being visible. The Weekly workload action is
 // gated by the actual calendar, cards and private-plan readiness. Trial
 // checks its enabled hit target without sending a request or writing state.
 const waitForPlanner=async()=>{await b('Quick actions').tap();await f('Search X actions').fill('weekly workload');await b('Weekly workload').click({trial:true});await b('Close quick actions').tap();};

 await page.clock.install({time:clock});await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}if(u.pathname.includes('/rpc/')&&/complete_occurrence|uncomplete_occurrence|save_reviewed|purchase|award|claim|create_chat_task/.test(u.pathname))writes.push(u.pathname);return route.continue();});
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto(site);await f('Email').fill('agenda@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Agenda Birch').waitFor();await goChat();
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
  const key='@lifequest/project-cards/v1/'+owner,read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key),card=async()=>(await read()).find(c=>c.title==='Networks exam');
  step='author exam, two chapters and recall';
  await send('I have Networks exam on '+day(6));await heading('Review what’s on your plate').waitFor();await b('Save selected cards').tap();await heading('Review what’s on your plate').waitFor({state:'hidden'});
  await send('Add chapters to Networks exam: Networking / Subnetting / 30 min; Networking / Data rates / 25 min');const syllabus=page.getByTestId('chat-syllabus-review');await syllabus.waitFor();await syllabus.getByRole('button',{name:'Add 2 selected chapters',exact:true}).tap();await t('Saved 2 chapters to “Networks exam”. No study time or reminders were added.').waitFor();
  await send('Add recall cards to Networks exam: Q: How many addresses in a /27? | A: 32');await t('Recall cards from X').waitFor();await b('Review recall cards').tap();await page.getByRole('radio',{name:'Recall batch Networking: Subnetting',exact:true}).tap();await b('Save selected recall cards').tap();await t('Recall cards saved. Start a practice round whenever you like.').waitFor();await b('Chat').tap();
  const prior=await read();assert.equal((await card()).chapters.length,2);assert.equal((await card()).revisionQuestions.length,1);assert.equal((await card()).revisionQuestions[0].chapterId,(await card()).chapters[0].id);
  await send('Show me my recall week');await b('Open recall week').waitFor();
  const command='Plan revision for "Networks exam" chapter "Subnetting" tomorrow from 14:00 to 16:00';
  step='baseline named revision handoff';
  await send(command);
  if(process.env.LIFEQUEST_EXPECT_GAP==='1'){
   await page.waitForTimeout(1000);assert.equal(await page.getByTestId('study-slot-planner').count(),0);assert.deepEqual(await read(),prior);console.log('BASELINE: named chapter/day/window does not open Study review; '+(await page.locator('body').innerText()).slice(-550));await page.screenshot({path:out+'/baseline-'+w+'.png'});return;
  }
  // Open the exact named review first, without writing and without a
  // second planner. Cancel before making the class/rest commitments.
  const planner=page.getByTestId('study-slot-planner'),source=page.getByTestId('named-revision-source'),preview=page.getByTestId('study-slot-review');
  const checkSource=async(minutes=30)=>{await source.waitFor();await source.getByText('Networks exam · Subnetting',{exact:true}).waitFor();await source.getByText(new RegExp(minutes+' min')).waitFor();await source.getByText(/1 saved recall question due by this date/).waitFor();assert.equal(await f('Free window start').inputValue(),'14:00');assert.equal(await f('Free window end').inputValue(),'16:00');assert.equal(await b('Next study day').count(),0);assert.equal(await b('Plan several study days').count(),0);};
  const homeChat=async()=>{await b('← Home').tap();await t('Agenda Birch').waitFor();await goChat();};
  await checkSource();await b('Review study times').tap();await preview.waitFor();assert.deepEqual(await read(),prior);
  await b('Cancel revision plan').tap();await source.waitFor({state:'hidden'});assert.deepEqual(await read(),prior);await homeChat();
  step='actual protected class and rest authored';
  for(const [label,time] of [['class','14:00'],['rest','14:30']]){
    await send('Set aside time for '+label+' tomorrow at '+time+' for 30 min');await f('Window start').waitFor();await b('Save window').tap();await t(label==='class'?'Class':'Rest').first().waitFor();await b('Chat').tap();await f('Message X').waitFor();
  }
  const protectedKey='@lifequest/protected-time/v1/'+owner,protectedBytes=await page.evaluate(k=>localStorage.getItem(k),protectedKey);assert(protectedBytes.includes('14:00')&&protectedBytes.includes('14:30'));
  if(w===320){await send('Plan revision for Networks exam chapter Data rates tomorrow from 14:00 to 16:00');await page.getByText(/No saved recall questions for this chapter/).waitFor();assert.equal(await planner.count(),0);assert.deepEqual(await read(),prior);}
  if(w===390){
    step='no fit in protected interval, edit and cancel without writing';
    await send('Plan revision for Networks exam chapter Subnetting tomorrow from 14:00 to 14:30 for 25 minutes');await source.waitFor();await source.getByText(/25 min/).waitFor();await b('Review study times').tap();await preview.getByText('No study session fits this window',{exact:true}).waitFor();assert.equal(await b('Save revision time').count(),0);assert.deepEqual(await read(),prior);
    await f('Free window end').fill('16:00');await b('Review study times').tap();await preview.getByRole('checkbox',{name:'Choose Networking: Subnetting at 15:00',exact:true}).waitFor();await b('Cancel revision plan').tap();assert.deepEqual(await read(),prior);await homeChat();
  }
  step='quick action and named exact fit after class and rest';
  await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Plan chapter revision').tap();assert.equal(await f('Message X').inputValue(),'Plan revision for ');
  await send(command);await checkSource();await b('Review study times').tap();await preview.waitFor();await preview.getByRole('checkbox',{name:'Choose Networking: Subnetting at 15:00',exact:true}).waitFor();assert.equal(await preview.getByRole('checkbox').count(),1);assert.deepEqual(await read(),prior);
  await preview.scrollIntoViewIfNeeded();await page.waitForTimeout(300);await page.screenshot({path:out+'/revision-review-'+w+'.png',animations:'disabled'});
  let finalMinutes=30;
  if(w===430){
    step='same-owner peer changes source after preview';
    const peer=await ctx.newPage();await peer.clock.install({time:clock});await peer.goto(site+'#/cards');await openProjectCard(peer,'Networks exam',{section:'Plan'});await peer.getByRole('button',{name:'Open syllabus',exact:true}).tap();await peer.getByRole('button',{name:'Edit chapter: Subnetting',exact:true}).tap();await peer.getByRole('textbox',{name:'Chapter estimate minutes',exact:true}).fill('35');await peer.getByRole('button',{name:'Save chapter',exact:true}).tap();await peer.getByText('Chapter saved.',{exact:true}).waitFor();await peer.close();
    await b('Save revision time').tap();await page.getByText(/Saved study or protected-time records changed|saved exam, chapter or recall questions changed|schedule changed/i).first().waitFor();assert.equal((await card()).studyPlan?.sessions?.length??0,0);
    await b('← Home').tap();await page.reload();await t('Agenda Birch').waitFor();await goChat();
    // Wait for the private planner/account data after the cold reload.
    await waitForPlanner();
    await send(command);await checkSource(35);await b('Review study times').tap();await preview.waitFor();await preview.getByRole('checkbox',{name:'Choose Networking: Subnetting at 15:00',exact:true}).waitFor();finalMinutes=35;
  }
  step='confirm and navigate exact linked study block';
  const beforeSave=await card();await b('Save revision time').tap();await t('Study times saved. No reminders were enabled.').waitFor();const study=page.getByTestId('agenda-study-section');await study.getByRole('checkbox',{name:'Studied: Networking: Subnetting',exact:true}).waitFor();const saved=await card(),session=saved.studyPlan.sessions[0];assert.equal(saved.studyPlan.sessions.length,1);assert.equal(session.chapterId,saved.chapters.find(c=>c.title==='Subnetting').id);assert.equal(session.day,target);assert.equal(session.plannedTime,'15:00');assert.equal(session.minutes,finalMinutes);assert.equal(session.studyMethod,'recall');assert.equal(session.complete,false);assert.equal(session.reminderTime,null);assert.deepEqual(saved.revisionQuestions,beforeSave.revisionQuestions);assert.deepEqual(saved.progress,beforeSave.progress);assert.deepEqual(saved.chapters,beforeSave.chapters);assert.equal(await page.evaluate(k=>localStorage.getItem(k),protectedKey),protectedBytes);
  await study.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/revision-saved-'+w+'.png',animations:'disabled'});
  await homeChat();await send(command);await page.getByText(/already has a saved study block on that date/).waitFor();assert.equal((await card()).studyPlan.sessions.length,1);
  step='cold reopen via exact saved Agenda date';await b('Home').tap();await page.reload();await t('Agenda Birch').waitFor();await t('0 Coins').waitFor();await goChat();await waitForPlanner();await send('Show my plan tomorrow');
  // A precise timeline query opens the chosen date; it must include the
  // saved linked chapter and the original protected-time records.
  const dayPanel=page.getByTestId('dated-life-overview');await dayPanel.waitFor();await dayPanel.getByText('15:00 · Networking: Subnetting',{exact:true}).waitFor();await dayPanel.getByText('14:00 · Class',{exact:true}).waitFor();await dayPanel.getByText('14:30 · Rest',{exact:true}).waitFor();await b('Open Agenda timeline').tap();const timeline=page.getByTestId('agenda-timeline');await timeline.waitFor();await timeline.getByRole('button',{name:/Open Networking: Subnetting/}).tap();await page.getByTestId('agenda-study-section').getByRole('checkbox',{name:'Studied: Networking: Subnetting',exact:true}).waitFor();assert.deepEqual(await card(),saved);
  if(w===430){
    step='separate account cannot read prior exam';
    // The exact timeline returned to Study; the scoped back button reaches X.
    const home=page.getByRole('button',{name:'← Chat',exact:true});
    if(await home.isVisible()){await home.tap();await b('Home').tap();}else await b('← Home').tap();
    await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await f('Email').fill('returning@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Returning River').waitFor();await goChat();
    await waitForPlanner();
    await send(command);await page.getByText(/couldn’t find that exact active exam/).waitFor();assert.equal(await planner.count(),0);
  }
  assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log(w+'px actual credentials named revision: due chapter, cancel, saved class/rest conflict, exact study booking + linked date, duplicate refusal, unchanged recall/Coins'+(w===430?', stale actual peer and cold retry':'')+' PASS');
 }catch(e){console.error('FAILED',step,(await page.locator('body').innerText().catch(()=>'' )).slice(-1800));await page.screenshot({path:out+'/failed-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
