const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const {openProjectCard}=require('./projectNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-chapter-shots';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});const today=clock.toISOString().slice(0,10);
(async()=>{const browser=await chromium.launch({headless:true});let step='login';try{
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage(),errors=[],writes=[],external=[],bad=[];
 try{
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(new URL(r.url()).origin===fixture&&r.status()>=400)bad.push(new URL(r.url()).pathname);});
 await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin!==new URL(site).origin&&u.origin!==fixture){external.push(u.origin);return route.abort();}if(u.origin===fixture&&(/\/rpc\/(.*(?:task_creation|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|create_task|delete_task|claim_reward))/.test(u.pathname)||['PATCH','DELETE'].includes(req.method())))writes.push(u.pathname);return route.continue();});
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true}),panel=page.getByTestId('chat-chapter-update-review');
 const send=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
 const ready=async()=>{await f('Message X').waitFor();await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Update a chapter').click({trial:true});await b('Close quick actions').tap();};
 const chat=async()=>{await b('Chat with X').tap();await ready();};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 await page.clock.install({time:clock});await page.goto(site);await login('agenda@example.invalid','Agenda Birch');await chat();
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner,stored=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key);
 step='author real duplicate chapters and planned study';
 await send('I have QA chapter exam on 2027-01-04');await heading('Review what’s on your plate').waitFor();await b('Go to card review').tap();await b('Save selected cards').tap();await heading('Review what’s on your plate').waitFor({state:'hidden'});
 await send('Add chapters to QA chapter exam: Testing / Coverage / 20 min; Networks / Coverage / 40 min');const draft=page.getByTestId('chat-syllabus-review');await draft.waitFor();await b('Go to syllabus review').tap();
 assert.equal(await draft.getByRole('textbox').count(),0);await page.getByTestId('syllabus-draft-row-2').getByText('40 min',{exact:true}).waitFor();
 await b('Edit chapter 2').tap();assert.equal(await f('Chapter 2 minutes').inputValue(),'40');await f('Chapter 2 minutes').fill('45');await b('Close chapter editor 2').tap();await page.getByTestId('syllabus-draft-row-2').getByText('45 min',{exact:true}).waitFor();
 assert.equal((await stored()).find(c=>c.title==='QA chapter exam').chapters,undefined);
 await b('Go to syllabus review').tap();await heading('Review your syllabus').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/compact-syllabus-'+w+'.png'});await b('Add 2 selected chapters').tap();await b('Open saved syllabus').tap();await heading('QA chapter exam').waitFor();await b('Open syllabus').tap();
 await page.getByText('Testing · Medium',{exact:true}).locator('..').getByRole('button',{name:'Plan study: Coverage',exact:true}).tap();await f('Chapter study day').fill(today);await b('Save chapter study block').tap();await t('Study block added to Agenda.').waitFor();
 const base=await stored(),exam=base.find(c=>c.title==='QA chapter exam'),target=exam.chapters.find(c=>c.subject==='Testing'),other=exam.chapters.find(c=>c.subject==='Networks');
 assert.equal(exam.chapters.length,2);assert.equal(other.estimatedMinutes,45);assert.equal(exam.studyPlan.sessions.length,1);assert(!exam.studyPlan.sessions[0].complete);
 step='saved syllabus keeps its Chat origin after searching the ordinary library';
 await b('Show all cards').tap();await f('Search cards').fill('Testing Coverage');await t('1 matching card in this group').waitFor();
 await b('Open card: QA chapter exam').tap();await b('Hide syllabus').waitFor();await b('Show all cards').tap();
 assert.equal(await f('Search cards').inputValue(),'Testing Coverage');await b('Clear card search').tap();
 await b('Chat').waitFor();assert.equal(await b('Home').count(),0);await page.screenshot({path:out+'/syllabus-library-chat-return-'+w+'.png'});
 await b('Chat').tap();await f('Message X').waitFor();assert.deepEqual(await stored(),base);
 await b('Home').tap();await chat();
 step='quick action drafts, malformed and unknown commands do not save';
 await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Update a chapter').tap();assert.equal(await f('Message X').inputValue(),'Set chapter confidence: ');assert.equal(await panel.count(),0);
 await send('Set chapter confidence: 90% | Coverage');await page.getByText(/Use “Set chapter confidence:/).waitFor();
 await send('Set chapter status: Reviewed | Unknown');await page.getByText(/couldn’t find a matching chapter/).waitFor();assert.deepEqual(await stored(),base);
 step='exact duplicate and cancel';
 await send('Set chapter confidence: Needs practice | Coverage');await panel.waitFor();assert.equal(await panel.getByRole('radio').count(),2);assert.equal(await b('Save selected chapter update').isEnabled(),false);
 await send('yes');await page.getByText(/Your chapter update is still open/).waitFor();assert.equal(await f('Message X').inputValue(),'yes');await f('Message X').fill('');
 const choose=()=>panel.getByRole('radio',{name:/Testing/});await choose().tap();await b('Go to chapter update').tap();
 for(const control of [choose(),b('Save selected chapter update'),b('Keep chapter unchanged')]){const box=await control.boundingBox();assert(box&&box.height>=44&&box.width>=44);}
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),w);await page.screenshot({path:out+'/chapter-review-'+w+'.png'});await b('Keep chapter unchanged').tap();assert.deepEqual(await stored(),base);
 step='explicit confidence, status and method alter only selected declaration';
 const update=async(command,receipt)=>{await send(command);await panel.waitFor();await b('Save selected chapter update').tap();await page.getByText(receipt).waitFor();await panel.waitFor({state:'hidden'});};
 await update('Set chapter confidence: Needs practice | Coverage | QA chapter exam | Testing',/Updated “Coverage”.*Confidence: Needs practice/);
 const expected=(patch)=>base.map(c=>c.id===exam.id?{...c,chapters:c.chapters.map(ch=>ch.id===target.id?{...ch,...patch}:ch)}:c);
 assert.deepEqual(await stored(),expected({confidence:'low'}));
 await update('Set chapter method: Active recall | Coverage | QA chapter exam | Testing',/Updated “Coverage”.*Study method: Active recall/);
 await update('Set chapter status: Reviewed | Coverage | QA chapter exam | Testing',/Updated “Coverage”.*Self-reported progress: Reviewed/);
 const full=expected({confidence:'low',studyMethod:'recall',status:'reviewed'});assert.deepEqual(await stored(),full);
 await send('Set chapter status: Reviewed | Coverage | QA chapter exam | Testing');await panel.waitFor();await panel.getByText('Already set. Nothing to change.').waitFor();assert.equal(await b('Save selected chapter update').isEnabled(),false);await b('Keep chapter unchanged').tap();
 step='actual syllabus cold readback, actual study still unchecked';
 await page.goto(site+'#/cards');await openProjectCard(page,'QA chapter exam',{section:'Plan'});await b('Open syllabus').tap();await t('Confidence: Needs practice').waitFor();await t('Study method: Active recall').waitFor();await t('Reviewed · 20 min estimated').waitFor();await t('Reviewed · 20 min estimated').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/chapter-saved-'+w+'.png'});
 await page.reload();await openProjectCard(page,'QA chapter exam',{section:'Plan'});await b('Open syllabus').tap();await t('Confidence: Needs practice').waitFor();assert.deepEqual(await stored(),full);
 await page.goto(site+'#/agenda');await page.getByRole('tab',{name:'Study',exact:true}).tap();
 const study=page.getByRole('checkbox',{name:'Studied: '+exam.studyPlan.sessions[0].topic,exact:true});await study.waitFor();assert.equal(await study.getAttribute('aria-checked'),'false');
 await page.goto(site+'#/chat');await ready();
 step='clear preference exact and stale peer';
 await send('Set chapter confidence: clear | Coverage | QA chapter exam | Testing');await panel.waitFor();
 if(w===430){
  const peer=await ctx.newPage();await peer.clock.install({time:clock});await peer.goto(site+'#/cards');await openProjectCard(peer,'QA chapter exam',{section:'Plan'});await peer.getByRole('button',{name:'Open syllabus',exact:true}).tap();
  // Native sorted list can put Networks before Testing; choose the actual saved subject container.
  const targetHeading=peer.getByRole('heading',{name:'Coverage',exact:true});const candidates=await targetHeading.count();assert.equal(candidates,2);
  const targetRow=peer.getByText('Testing · Medium',{exact:true}).locator('..');await targetRow.getByRole('button',{name:'Edit chapter: Coverage',exact:true}).tap();
  await peer.getByRole('radio',{name:'Confident',exact:true}).tap();await peer.getByRole('button',{name:'Save chapter',exact:true}).tap();await peer.getByText('Confidence: Confident',{exact:true}).waitFor();await peer.close();
  await b('Save selected chapter update').tap();await panel.getByText('The chapter or calendar changed. Close this review and ask again.',{exact:true}).waitFor();assert.equal(await b('Save selected chapter update').isEnabled(),false);
  assert.deepEqual(await stored(),expected({confidence:'high',studyMethod:'recall',status:'reviewed'}));
  await page.reload();await ready();await send('Set chapter confidence: clear | Coverage | QA chapter exam | Testing');await panel.waitFor();
 }
 await b('Save selected chapter update').tap();await page.getByText(/Updated “Coverage”.*Confidence: Not set/).waitFor();
 const cleared=expected({studyMethod:'recall',status:'reviewed'});assert.deepEqual(await stored(),cleared);assert.deepEqual(cleared.find(c=>c.id===exam.id).chapters.find(c=>c.id===other.id),other);
 if(w===430){step='another account cannot see exact exam';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await chat();await send('Set chapter status: Reviewed | Coverage | QA chapter exam | Testing');await page.getByText(/couldn’t find a matching chapter/).waitFor();assert.equal(await panel.count(),0);assert.deepEqual(await stored(),cleared);}
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(bad,[]);
 console.log(w+'px actual credential chapter update: exact duplicate, cancel, confidence/method/status, cold syllabus, unchanged study, clear'+(w===430?', real peer stale refusal/owner isolation':'')+' PASS');
 }catch(e){console.error('FAILED STEP',step,e);console.error((await page.locator('body').innerText().catch(()=>'' )).slice(-3000));await page.screenshot({path:out+'/failure-'+w+'.png'});throw e;}
 finally{await ctx.close();}
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
