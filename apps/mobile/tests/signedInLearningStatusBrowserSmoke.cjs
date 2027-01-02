const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const {openProjectCard}=require('./projectNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-learning-status';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
const today=clock.toISOString().slice(0,10);
(async()=>{const browser=await chromium.launch({headless:true});let step='login';try{
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage(),errors=[],writes=[],external=[],bad=[];
 try{
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(new URL(r.url()).origin===fixture&&r.status()>=400)bad.push(new URL(r.url()).pathname);});
 await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin!==new URL(site).origin&&u.origin!==fixture){external.push(u.origin);return route.abort();}if(u.origin===fixture&&(/\/rpc\/(.*(?:task_creation|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|create_task|delete_task|claim_reward))/.test(u.pathname)||['PATCH','DELETE'].includes(req.method())))writes.push(u.pathname);return route.continue();});
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),panel=page.getByTestId('chat-learning-status-review');
 const send=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
 const ready=async()=>{await f('Message X').waitFor();await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Record a learning step').click({trial:true});await b('Close quick actions').tap();};
 const chat=async()=>{await b('Chat with X').tap();await ready();};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 await page.clock.install({time:clock});await page.goto(site);await login('agenda@example.invalid','Agenda Birch');await chat();
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner,stored=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key);
 step='author real projects with same named step and chained path';
 const make=async name=>{
  await page.goto(site+'#/cards');await b('New card').waitFor();await b('New card').tap();await b('Project').tap();await f('Card name').fill(name);await f('Deadline').fill('2027-01-04');await b('Save card').tap();await page.getByRole('heading',{name,exact:true}).waitFor();await b('Home').tap();await chat();
  await send('Add learning steps to '+name+': Lesson: Arrays for 25 minutes; Practice: Build a list for 40 minutes');
  await b('Review learning steps').waitFor();await b('Review learning steps').tap();await page.getByRole('checkbox',{name:'Require each selected step in order',exact:true}).tap();await b('Save selected learning steps').tap();await t('Learning roadmap saved. No tasks or rewards were added.').waitFor();
  await b('Chat').tap();await ready();
 };
 await make('QA Kotlin');await make('QA Python');
 const base=await stored(),kotlin=base.find(c=>c.title==='QA Kotlin'),python=base.find(c=>c.title==='QA Python');
 assert.equal(kotlin.learningPath.length,2);assert.deepEqual(kotlin.learningPath[1].prerequisites,[kotlin.learningPath[0].id]);assert.equal(python.learningPath.length,2);
 step='discoverable quick action and explicit malformed commands';
 await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Record a learning step').tap();assert.equal(await f('Message X').inputValue(),'Mark learning step: ');assert.equal(await panel.count(),0);
 await send('Mark learning step: Arrays |');await page.getByText(/Use “Mark learning step:/).waitFor();
 await send('Mark learning step: Unknown');await page.getByText(/couldn’t find a matching learning step/).waitFor();assert.deepEqual(await stored(),base);
 step='blocked dependency and ambiguous exact choice';
 await send('Mark learning step: Build a list | QA Kotlin');await panel.waitFor();await panel.getByText('Finish Arrays first.',{exact:true}).waitFor();assert.equal(await b('Complete selected step').isEnabled(),false);await b('Close learning check').tap();
 await send('Mark learning step: Arrays');await panel.waitFor();assert.equal(await panel.getByRole('radio').count(),2);assert.equal(await b('Complete selected step').isEnabled(),false);
 await send('yes');await page.getByText(/Your learning check is still open/).waitFor();assert.equal(await f('Message X').inputValue(),'yes');await f('Message X').fill('');
 const select=()=>panel.getByRole('radio',{name:/QA Kotlin/});await select().tap();
 await b('Go to learning check').tap();await panel.getByRole('heading').waitFor();
 for(const control of [select(),b('Complete selected step'),b('Close learning check')]){const box=await control.boundingBox();assert(box&&box.height>=44&&box.width>=44);}
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),w);await page.screenshot({path:out+'/learning-review-'+w+'.png'});
 await b('Close learning check').tap();assert.deepEqual(await stored(),base);
 step='real confirmed learning check updates only one path';
 await send('I finished my learning step for Arrays | QA Kotlin');await panel.waitFor();await b('Complete selected step').tap();await page.getByText(/Checked off “Arrays” in QA Kotlin/).waitFor();
 const after=base.map(c=>c.id===kotlin.id?{...c,learningPath:c.learningPath.map((s,i)=>i===0?{...s,completedOn:today}:s)}:c);assert.deepEqual(await stored(),after);
 await send('Mark learning step: Arrays');await panel.waitFor();await panel.getByText('Already completed.',{exact:true}).waitFor();await select().tap();assert.equal(await b('Complete selected step').isEnabled(),false);await b('Close learning check').tap();
 await send('Mark learning step: Build a list | QA Kotlin');await panel.waitFor();await b('Complete selected step').tap();await page.getByText(/Checked off “Build a list” in QA Kotlin/).waitFor();
 const complete=await stored();assert.equal(complete.find(c=>c.id===kotlin.id).learningPath[1].completedOn,today);assert.deepEqual(complete.find(c=>c.id===python.id),python);
 step='actual Cards cold readback and dependent undo guard';
 await page.goto(site+'#/cards');await openProjectCard(page,'QA Kotlin',{section:'Plan'});await b('Open learning path').tap();await t('Checked (2)').waitFor();await page.screenshot({path:out+'/learning-path-'+w+'.png'});
 await page.reload();await openProjectCard(page,'QA Kotlin',{section:'Plan'});await b('Open learning path').tap();await t('Checked (2)').waitFor();
 await page.goto(site+'#/chat');await ready();await send('Undo learning step: Arrays | QA Kotlin');await panel.waitFor();await panel.getByText('Undo Build a list first.',{exact:true}).waitFor();assert.equal(await b('Undo selected step').isEnabled(),false);await b('Close learning check').tap();
 await send('Undo learning step: Build a list | QA Kotlin');await panel.waitFor();
 if(w===430){
  step='actual other-tab edit rejects stale undo';
  const peer=await ctx.newPage();await peer.clock.install({time:clock});await peer.goto(site+'#/cards');await openProjectCard(peer,'QA Kotlin',{section:'Plan'});await peer.getByRole('button',{name:'Open learning path',exact:true}).tap();
  await peer.getByRole('button',{name:'Undo learning: Build a list',exact:true}).tap();await peer.getByRole('button',{name:'Confirm learning undo',exact:true}).tap();await peer.getByText('Checked (1)',{exact:true}).waitFor();await peer.close();
  await b('Undo selected step').tap();await panel.getByText('The path or calendar changed. Close this review and ask again.',{exact:true}).waitFor();assert.equal(await b('Undo selected step').isEnabled(),false);assert.deepEqual(await stored(),after);
  await page.reload();await ready();
 }else{await b('Undo selected step').tap();await page.getByText(/Undid “Build a list” in QA Kotlin/).waitFor();assert.deepEqual(await stored(),after);}
 await send('Undo learning step: Arrays | QA Kotlin');await panel.waitFor();await b('Undo selected step').tap();await page.getByText(/Undid “Arrays” in QA Kotlin/).waitFor();assert.deepEqual(await stored(),base);
 if(w===430){step='another account cannot read source path';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await chat();await send('Mark learning step: Arrays | QA Kotlin');await page.getByText(/couldn’t find a matching learning step/).waitFor();assert.equal(await panel.count(),0);assert.deepEqual(await stored(),base);}
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(bad,[]);
 console.log(w+'px actual credential learning check: authored prerequisites, blocked duplicate, cancel, completion, cold Cards, dependent undo, no rewards'+(w===430?', real peer stale refusal/owner isolation':'')+' PASS');
 }catch(e){console.error('FAILED STEP',step,e);console.error((await page.locator('body').innerText().catch(()=>'' )).slice(-3000));await page.screenshot({path:out+'/failure-'+w+'.png'});throw e;}
 finally{await ctx.close();}
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
