const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-study-status';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
const today=clock.toISOString().slice(0,10);
(async()=>{const browser=await chromium.launch({headless:true});let step='login';try{
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],writes=[],external=[],bad=[];
 try{
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{const u=new URL(r.url());if(u.origin===fixture&&r.status()>=400)bad.push(u.pathname);});
 await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin!==new URL(site).origin&&u.origin!==fixture){external.push(u.origin);return route.abort();}if(u.origin===fixture&&(/\/rpc\/(create_task|create_chat_task_batch|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|delete_task)/.test(u.pathname)||['PATCH','DELETE'].includes(req.method())))writes.push({path:u.pathname,body:req.postDataJSON()});return route.continue();});
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true}),panel=page.getByTestId('chat-study-status-review');
 const send=async value=>{await f('Message X').fill(value);await b('Send message').tap()};
 const chat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor()};
 await page.clock.install({time:clock});await page.goto(site);await f('Email').fill('agenda@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Agenda Birch').waitFor();await chat();
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner,store=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key);
 step='real authored exam and two chapter blocks';
 await send('I have QA study check exam on 2027-01-04');await heading('Review what’s on your plate').waitFor();await b('Save selected cards').tap();await heading('Review what’s on your plate').waitFor({state:'hidden'});
 await send('Add chapters to QA study check exam: Testing / Short review / 20 min; Testing / Longer review / 40 min');await page.getByTestId('chat-syllabus-review').waitFor();await b('Add 2 selected chapters').tap();await b('Open saved syllabus').tap();await heading('QA study check exam').waitFor();await b('Open syllabus').tap();
 for(const name of ['Short review','Longer review']){await b('Plan study: '+name).tap();await f('Chapter study day').fill(today);await b('Save chapter study block').tap();await t('Study block added to Agenda.').waitFor();}
 const base=await store(),exam=base.find(c=>c.title==='QA study check exam'),session=exam.studyPlan.sessions.find(s=>s.topic==='Testing: Short review');assert(session&&!session.complete&&session.minutes===20);assert.equal(exam.studyPlan.sessions.length,2);
 await b('Chat').tap();await f('Message X').waitFor();await b('Home').tap();await chat();
 step='discoverable Study quick action drafts only';await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Record a study check').tap();assert.equal(await f('Message X').inputValue(),'Mark study session: ');assert.equal(await panel.count(),0);assert.deepEqual(await store(),base);
 step='invalid and unmatched do not mutate';await send('Mark study session: Testing: Short review | QA study check exam | tomorrow');await page.getByText(/Use “Mark study session:/).waitFor();await send('Mark study session: Unknown');await page.getByText(/couldn’t find a unique set/).waitFor();assert.deepEqual(await store(),base);
 step='review cancel and confirm';const mark='I finished my study session for Testing: Short review | QA study check exam | today';
 await send(mark);await panel.waitFor();await b('Go to study check').tap();await panel.getByRole('radio').waitFor();assert.equal(await panel.getByRole('radio').getAttribute('aria-checked'),'true');
 const save=b('Mark selected session studied');for(const item of [save,panel.getByRole('radio'),b('Close study check')]){const box=await item.boundingBox();assert(box&&box.height>=44&&box.width>=44);}
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),w);await page.screenshot({path:out+'/review-'+w+'.png'});
 await send('yes');await page.getByText(/Your study check is still open/).waitFor();assert.equal(await f('Message X').inputValue(),'yes');await f('Message X').fill('');assert.deepEqual(await store(),base);await b('Close study check').tap();await t('Closed the study check. Nothing changed.').waitFor();assert.deepEqual(await store(),base);
 await send(mark);await panel.waitFor();await save.tap();await page.getByText(/Marked “Testing: Short review” studied/).waitFor();await panel.waitFor({state:'hidden'});
 const after=await store(),expected=base.map(c=>c.id===exam.id?{...c,studyPlan:{...c.studyPlan,sessions:c.studyPlan.sessions.map(s=>s.id===session.id?{...s,complete:true,completedOn:today}:s)}}:c);assert.deepEqual(after,expected);
 await send(mark);await page.getByText(/couldn’t find a unique set/).last().waitFor();assert.equal(await panel.count(),0);assert.deepEqual(await store(),after);
 step='actual Agenda cold readback';await b('Agenda').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();const row=page.getByRole('checkbox',{name:'Studied: Testing: Short review',exact:true});await row.waitFor();assert.equal(await row.getAttribute('aria-checked'),'true');assert.equal(await page.getByRole('checkbox',{name:'Studied: Testing: Longer review',exact:true}).getAttribute('aria-checked'),'false');
 await row.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/agenda-'+w+'.png'});await page.reload();await page.getByRole('tab',{name:'Study',exact:true}).tap();await row.waitFor();assert.equal(await row.getAttribute('aria-checked'),'true');
 await b('← Home').tap();await chat();
 step='undo exact check';const undo='Undo study session: Testing: Short review | QA study check exam | today';await send(undo);await panel.waitFor();
 if(w===430){const raw=await page.evaluate(k=>localStorage.getItem(k),key);await page.evaluate(k=>{const cs=JSON.parse(localStorage.getItem(k));cs.find(c=>c.title==='QA study check exam').studyPlan.sessions[0].minutes=25;localStorage.setItem(k,JSON.stringify(cs));},key);
  await b('Undo selected study check').tap();await panel.getByText(/Saved study or your calendar changed|Could not confirm the save/).waitFor();assert.equal((await store()).find(c=>c.id===exam.id).studyPlan.sessions[0].minutes,25);
  await page.evaluate(({k,v})=>localStorage.setItem(k,v),{k:key,v:raw});await page.reload();await f('Message X').waitFor();await b('Agenda').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await row.waitFor();assert.equal(await row.getAttribute('aria-checked'),'true');await b('← Home').tap();await chat();await send(undo);await panel.waitFor();}
 await b('Undo selected study check').tap();await page.getByText(/Undid that study check/).waitFor();assert.deepEqual(await store(),base);
 if(w===430){
  step='ambiguous real second exam requires explicit exact selection';
  await send('I have QA alternate exam on 2027-01-04');await heading('Review what’s on your plate').waitFor();await b('Save selected cards').tap();await heading('Review what’s on your plate').waitFor({state:'hidden'});
  await send('Add chapters to QA alternate exam: Testing / Short review / 35 min');await page.getByTestId('chat-syllabus-review').waitFor();await b('Add 1 selected chapter').tap();await b('Open saved syllabus').tap();await heading('QA alternate exam').waitFor();await b('Open syllabus').tap();await b('Plan study: Short review').tap();await f('Chapter study day').fill(today);await b('Save chapter study block').tap();await t('Study block added to Agenda.').waitFor();
  const dual=await store();await b('Chat').tap();await f('Message X').waitFor();await b('Home').tap();await chat();await send('I finished my study session for Testing: Short review');await panel.waitFor();assert.equal(await panel.getByRole('radio').count(),2);assert.equal(await b('Mark selected session studied').getAttribute('aria-disabled'),'true');
  await panel.getByRole('radio',{name:/QA alternate exam/}).tap();await b('Mark selected session studied').tap();await page.getByText(/Marked “Testing: Short review” studied. 35/).waitFor();
  const marked=await store();assert.deepEqual(marked.find(c=>c.id===exam.id),dual.find(c=>c.id===exam.id));assert.equal(marked.find(c=>c.title==='QA alternate exam').studyPlan.sessions[0].complete,true);
 }
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(bad,[]);
 console.log(w+'px real auth and authored study, review/cancel/generic yes, exact mark/cold Agenda readback/undo, no reward or unrelated writes PASS');
 }catch(e){console.error('FAILED STEP',step,e);await page.screenshot({path:out+'/failure-'+w+'.png'});throw e;}
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
