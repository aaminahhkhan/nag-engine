const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright'),{openProjectCard}=require('./projectNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',width=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),height=width===320?700:width===430?900:844;
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-roadmap-target-review',fixed=process.env.LIFEQUEST_QA_FIXED_NOW;if(!fixed)throw Error('Set exact clock');
const clock=new Date(fixed),today=clock.toISOString().slice(0,10);assert.equal(today,'2026-12-23');fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,timezoneId:width===430?'Asia/Karachi':'UTC',reducedMotion:width===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true}),tab=n=>page.getByRole('tab',{name:n,exact:true});
 const writes=[],external=[],errors=[];
 const ask=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const chat=async()=>{await b('Chat with X').tap();await b('Quick actions').tap();await tab('Today').tap();await page.waitForFunction(()=>{const e=document.querySelector('[aria-label="Check open time"]');return !!e&&e.getAttribute('aria-disabled')!=='true'&&!e.disabled;});await b('Close quick actions').tap();};
 const newProject=async(name,due)=>{await b('Cards').tap();await b('New card').tap();await b('Project').tap();await f('Card name').fill(name);await f('Deadline').fill(due);await b('Save card').tap();await heading(name).waitFor();await b('Home').tap();await chat();};
 const batch=async(name,steps)=>{await ask('Add learning steps to '+name+': '+steps);await b('Review learning steps').waitFor();await b('Review learning steps').tap();const editor=page.getByTestId('learning-roadmap-editor');await editor.waitFor();await editor.getByRole('checkbox',{name:'Require each selected step in order',exact:true}).tap();await b('Save selected learning steps').tap();await t('Learning roadmap saved. No tasks or rewards were added.').waitFor();};
 try{
  page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:clock});
  await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}if(/\/rpc\/(.*(?:task_creation|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|create_task|delete_task|claim_reward))/.test(u.pathname)||['PATCH','DELETE'].includes(route.request().method()))writes.push(u.pathname);return route.continue();});
  await page.goto(site);await login('agenda@example.invalid','Agenda Birch');
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner;
  const cards=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key);
  const raw=()=>page.evaluate(k=>localStorage.getItem(k),key);
  const studio='Roadmap Garden',lab='Portfolio lab';
  await newProject(studio,'2027-01-10');
  await batch(studio,'Lesson: Read introduction | target: 2026-12-21; Review: Outline review | target: 2026-12-22; Practice: Practice exercises | target: 2026-12-23; Lesson: Write outline | target: 2026-12-24; Milestone: Draft layout | target: 2026-12-27; Practice: Undated practice');
  await b('Complete learning: Read introduction').tap();await b('Confirm learning completion').tap();await t('Learning step checked.').waitFor();
  await b('Chat').tap();await b('Home').tap();
  await newProject(lab,'2027-01-20');
  await batch(lab,'Review: Feedback | target: 2026-12-24; Milestone: Submit package | target: 2026-12-28; Review: Further review | target: 2026-12-29');
  await b('Chat').tap();await f('Message X').waitFor();
  const saved=await cards();assert.equal(saved.find(c=>c.title===studio).learningPath.length,6);assert.equal(saved.find(c=>c.title===lab).learningPath.length,3);
  const before=await raw();await ask('Show my project milestones');
  if(process.env.LIFEQUEST_BASELINE_ONLY){
   const reply=page.getByText(/Your saved roadmap targets:/).last();await reply.waitFor();const text=await reply.innerText();
   assert(text.includes('+3 more in Cards.'));assert(!text.includes('Further review'));assert.equal(await b('Open roadmap target: Further review · Portfolio lab').count(),0);
   await reply.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/before-'+width+'.png'});console.log('BASELINE: four of seven dated open targets only, no exact target route');return;
  }
  const review=page.getByTestId('roadmap-target-review');
  const row=(title)=>review.locator('[data-testid^="roadmap-target-row-"]').filter({has:page.getByRole('heading',{name:title,exact:true})});
  const openTarget=(title)=>review.getByRole('button',{name:new RegExp('^Open roadmap target: '+title+' ·')});
  const currentRows=()=>review.locator('[data-testid^="roadmap-target-row-"]').count();
  await review.waitFor();await review.getByRole('heading',{name:'7 open dated steps',exact:true}).waitFor();
  assert.equal(await currentRows(),5);assert.deepEqual(await review.locator('[data-testid^="roadmap-target-row-"]').getByRole('heading').allTextContents(),['Outline review','Practice exercises','Feedback','Write outline','Draft layout']);await review.getByText('Showing 1–5 of 7 matching targets',{exact:true}).waitFor();
  await row('Outline review').getByText('Target passed: 22 Dec 2026',{exact:true}).waitFor();
  await row('Outline review').getByText('Ready',{exact:true}).waitFor();
  await row('Practice exercises').getByText('Target today: 23 Dec 2026',{exact:true}).waitFor();
  await row('Practice exercises').getByText('Waiting for prerequisites',{exact:true}).waitFor();
  assert.equal(await row('Read introduction').count(),0);assert.equal(await row('Undated practice').count(),0);
  await page.screenshot({path:out+'/review-first-'+width+'.png'});
  for(const label of ['All targets','Target passed','Today & later']){
   const control=review.getByRole('tab',{name:label,exact:true}),box=await control.boundingBox();
   assert(box&&box.height>=43&&box.width>=44&&box.x>=0&&box.x+box.width<=width,label+' has a complete phone target');
  }
  const pager=review.getByRole('button',{name:'Next targets',exact:true});const pb=await pager.boundingBox();assert(pb&&pb.y>=0&&pb.y+pb.height<=height&&pb.height>=47&&pb.width>=47,'Next page is a full target visible without scrolling');await pager.tap();await review.getByText('Page 2 of 2',{exact:true}).waitFor();assert.equal(await currentRows(),2);assert.deepEqual(await review.locator('[data-testid^="roadmap-target-row-"]').getByRole('heading').allTextContents(),['Submit package','Further review']);
  await row('Further review').getByText('Target: 29 Dec 2026',{exact:true}).waitFor();
  await row('Submit package').getByText('Portfolio lab',{exact:true}).waitFor();
  assert.equal(await review.getByRole('button',{name:'Next targets',exact:true}).isDisabled(),true);
  await openTarget('Submit package').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/review-second-'+width+'.png'});
  await openTarget('Submit package').tap();
  const selected=page.getByTestId('roadmap-selected-learning-step');await selected.waitFor();await selected.getByRole('heading',{name:'Submit package',exact:true}).waitFor();
  await selected.getByText('Waiting',{exact:true}).waitFor();await selected.getByText('Target: 28 Dec 2026',{exact:true}).waitFor();assert.equal(await selected.getByRole('button',{name:'Complete learning: Submit package',exact:true}).isDisabled(),true);
  assert.equal(await page.getByTestId('free-time-selected-learning-step').count(),0);assert.equal(await page.getByRole('heading',{name:'Submit package',exact:true}).count(),1);
  const exactHeading=selected.getByRole('heading',{name:'Submit package',exact:true});const hb=await exactHeading.boundingBox();assert(hb&&hb.y>=0&&hb.y+hb.height<=height,'Selected target title is visible immediately');await selected.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/exact-waiting-'+width+'.png'});assert.equal(await raw(),before);
  await b('Chat').tap();await f('Message X').waitFor();await ask('Show my upcoming milestones');await review.waitFor();
  await review.getByText('Showing 1–5 of 6 matching targets',{exact:true}).waitFor();assert.equal(await review.getByRole('tab',{name:'Today & later',exact:true}).getAttribute('aria-selected'),'true');assert.equal(await row('Outline review').count(),0);
  await review.getByRole('tab',{name:'Target passed',exact:true}).tap();await review.getByText('Showing 1–1 of 1 matching targets',{exact:true}).waitFor();assert.equal(await currentRows(),1);await row('Outline review').waitFor();await openTarget('Outline review').tap();await selected.getByRole('heading',{name:'Outline review',exact:true}).waitFor();await selected.getByText('Ready',{exact:true}).waitFor();assert.equal(await raw(),before);
  await b('Chat').tap();await f('Message X').waitFor();
  if(width===320){
   await f('Message X').fill('Keep my unsent draft');await b('Quick actions').tap();
   await page.getByRole('textbox',{name:'Search X actions',exact:true}).fill('roadmap targets');
   await page.getByTestId('chat-action-results').getByRole('button',{name:'Review roadmap targets',exact:true}).tap();
   await review.waitFor();await review.getByRole('heading',{name:'7 open dated steps',exact:true}).waitFor();
   await review.getByRole('button',{name:'Close roadmap targets',exact:true}).tap();
   assert.equal(await f('Message X').inputValue(),'Keep my unsent draft');
   assert.equal(await raw(),before);
  }
  if(width===430){
   // A real separate same-owner tab edits the same stored roadmap. The
   // primary review must either have observed actual background closure or
   // refuse the old rows when the user attempts to page. No silent overwrite.
   await page.evaluate(()=>{window.__targetVisibility=[];document.addEventListener('visibilitychange',()=>window.__targetVisibility.push(document.visibilityState));});
   const peer=await ctx.newPage();await peer.clock.install({time:clock});await peer.goto(site+'#/cards');await openProjectCard(peer,lab,{section:'Plan'});await peer.getByRole('button',{name:'Open learning path',exact:true}).tap();
   await peer.getByRole('button',{name:'Edit learning: Further review',exact:true}).tap();await peer.getByRole('textbox',{name:'Learning step target date',exact:true}).fill('2027-01-03');
   await page.bringToFront();await ask('Show my project milestones');await review.waitFor();await review.getByText('Showing 1–5 of 7 matching targets',{exact:true}).waitFor();
   await peer.getByRole('button',{name:'Save learning step',exact:true}).tap();await peer.getByText('Target: 3 Jan 2027',{exact:true}).waitFor();const changed=await peer.evaluate(k=>localStorage.getItem(k),key);assert.notEqual(changed,before);
   await page.bringToFront();
   if(await review.isVisible()){const next=review.getByRole('button',{name:'Next targets',exact:true});if(await next.isVisible())await next.tap();await review.getByText('Saved targets changed',{exact:true}).waitFor();assert.equal(await openTarget('Further review').count(),0);await review.getByRole('button',{name:'Close roadmap targets',exact:true}).tap();}
   else assert(await page.evaluate(()=>window.__targetVisibility.includes('hidden')),'A disappeared private review requires an observed visibility change');
   await peer.close();assert.equal(await raw(),changed);
   await page.reload();await f('Message X').waitFor();await b('Quick actions').tap();await tab('Today').tap();await page.waitForFunction(()=>{const e=document.querySelector('[aria-label="Check open time"]');return e&&e.getAttribute('aria-disabled')!=='true'&&!e.disabled;});await b('Close quick actions').tap();await ask('Show my project milestones');await review.waitFor();await review.getByRole('button',{name:'Next targets',exact:true}).tap();await row('Further review').getByText('Target: 3 Jan 2027',{exact:true}).waitFor();await review.getByRole('button',{name:'Close roadmap targets',exact:true}).tap();assert.equal(await raw(),changed);
   await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await chat();await ask('Show my project milestones');await t('No open dated roadmap steps are saved yet. You can add a target date to a project’s learning path.').waitFor();assert.equal(await review.count(),0);
  }
  assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log('ROADMAP TARGET REVIEW PASS '+width+': all seven across two authored paths, exact date filters/pages, ready and waiting exact route, no check/reward/write'+(width===430?', peer stale and owner isolation':''));
 }catch(e){console.error(await page.locator('body').innerText().catch(()=>''),JSON.stringify({writes,external,errors}));await page.screenshot({path:out+'/failure-'+width+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
