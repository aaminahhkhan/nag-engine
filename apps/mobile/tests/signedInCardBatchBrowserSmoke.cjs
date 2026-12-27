const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-card-batch';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
const date=n=>new Date(+clock+n*86400000).toISOString().slice(0,10);
(async()=>{const browser=await chromium.launch({headless:true});let step='login';try{
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],writes=[],external=[],bad=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{const u=new URL(r.url());if(u.origin===fixture&&r.status()>=400)bad.push({path:u.pathname,status:r.status()});});
 await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==new URL(site).origin&&u.origin!==fixture){external.push(u.origin);return route.abort();}if(u.origin===fixture&&(/\/rpc\/(create_task|create_chat_task_batch|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|delete_task)/.test(u.pathname)||['PATCH','DELETE'].includes(route.request().method())))writes.push(u.pathname);return route.continue();});
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),panel=page.getByTestId('card-batch-review');
 const send=async value=>{await f('Message X').fill(value);await b('Send message').tap()};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();await b('Chat with X').tap();await f('Message X').waitFor();};
 try{await page.clock.install({time:clock});await page.goto(site);await login('agenda@example.invalid','Agenda Birch');
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner;
 const store=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key),base=await store();
 const cmd='Add cards: exam: QA networks due tomorrow; exam: QA HCI due next Thursday; project: QA teaching prep due 2027-01-04 | next: Draft questions; project: QA optional';
 step='no partial parse or ambiguous yes';await send('Add cards: exam: QA never; task: incompatible');await page.getByText(/I won’t save part of a list/).last().waitFor();assert.deepEqual(await store(),base);
 await send(cmd);await panel.waitFor();await panel.getByText('4 of 4 selected · No tasks or reminders created.',{exact:true}).waitFor();assert.equal(await panel.getByRole('textbox').count(),0);
 await send('yes');await t('Tap Save selected cards when you’re happy with the details. I haven’t saved anything yet.').waitFor();assert.deepEqual(await store(),base);
 await b('Save selected cards').tap();await panel.getByText('Choose an exact date or explicitly leave it unknown.',{exact:true}).waitFor();
 await b('Edit card 2').tap();await panel.getByRole('radio',{name:'Use 2026-12-31 for card 2',exact:true}).tap();await f('Exam subjects 2').fill('Interface evaluation');
 await b('Edit card 1').tap();await f('Card title 1').fill('QA HCI exam');await b('Save selected cards').tap();await panel.getByText(/matches another card/).waitFor();assert.deepEqual(await store(),base);
 await f('Card title 1').fill('QA networks');await b('Close card editor 1').tap();await panel.getByRole('checkbox',{name:'Include QA optional',exact:true}).tap();
 assert.equal(await panel.getByRole('textbox').count(),0);await panel.getByText('3 of 4 selected · No tasks or reminders created.',{exact:true}).waitFor();
 assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));
 await b('Save selected cards').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/card-batch-review-'+w+'.png'});
 step='explicit guarded save and exact local readback';await b('Save selected cards').tap();await t('Saved 3 new cards. No tasks moved or reminders were scheduled.').waitFor();await panel.waitFor({state:'hidden'});
 const actual=await store();assert.deepEqual(actual.slice(0,base.length),base);
 assert.deepEqual(actual.slice(base.length).map(({id,...row})=>row),[
  {kind:'exam',title:'QA networks',dueDate:date(1),nextStep:'',progress:[]},
  {kind:'exam',title:'QA HCI',dueDate:'2026-12-31',nextStep:'Interface evaluation',progress:[]},
  {kind:'project',title:'QA teaching prep',dueDate:'2027-01-04',nextStep:'Draft questions',progress:[]}
 ]);
 await page.reload();await f('Message X').waitFor();assert.deepEqual(await store(),actual);
 await send('Add cards: exam: QA networks exam; project: QA duplicate blocked');await page.getByText(/already exists or appears twice/).waitFor();assert.deepEqual(await store(),actual);
 if(w===430){
  step='owner isolation';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');
  await send('Add cards: exam: QA networks; project: River private batch');await panel.waitFor();await b('Discard review').tap();assert.deepEqual(await store(),actual);
  const otherOwner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
  assert.notEqual(otherOwner,owner);assert.equal(await page.evaluate(k=>(JSON.parse(localStorage.getItem(k)||'[]')).some(c=>c.title==='QA networks'),'@lifequest/project-cards/v1/'+otherOwner),false);
 }
 assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(external,[]);assert.deepEqual(bad,[]);
 console.log('PASS: genuine credential card batch exact review, ambiguity, duplicate refusal, selective atomic save and cold owner readback '+w);
 }catch(e){console.error('FAILED at '+step,await page.locator('body').innerText().catch(()=>''),JSON.stringify({bad,errors,writes,external}));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
