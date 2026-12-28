const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-mixed-plan';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});let step='login';try{
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],writes=[],external=[],unexpected=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{const u=new URL(r.url());if(u.origin===fixture&&r.status()>=400)unexpected.push({path:u.pathname,status:r.status()});});
 await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin!==new URL(site).origin&&u.origin!==fixture){external.push(u.origin);return route.abort();}if(u.origin===fixture&&(/\/rpc\/(create_task|create_chat_task_batch|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|delete_task)/.test(u.pathname)||['PATCH','DELETE'].includes(req.method())))writes.push({path:u.pathname,body:req.postDataJSON()});return route.continue();});
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true});
 const hub=page.getByTestId('mixed-plan-hub'),tasks=page.getByTestId('chat-task-batch'),cards=page.getByTestId('card-batch-review');
 const send=async value=>{await f('Message X').fill(value);await b('Send message').tap()};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();await b('Chat with X').tap();await f('Message X').waitFor();};
 try{await page.clock.install({time:clock});await page.goto(site);await login('agenda@example.invalid','Agenda Birch');
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner;
 const store=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key),base=await store();
 step='refuse entire invalid mixed list';
 await send('Add to my plans: task: Read notes tomorrow at 8 pm; exam: Networks');await page.getByText(/I won’t save part of a mixed list/).waitFor();assert.equal(await hub.count(),0);assert.deepEqual(writes,[]);assert.deepEqual(await store(),base);
 step='separate groups and require independent reviews';
 await send('Add to my plans: task: QA mixed teaching test tomorrow for 25 minutes | effort: 3 | important; task: QA mixed optional reading; exam: QA mixed Networks due 2027-01-04; project: QA mixed portfolio | next: Draft questions');
 await hub.waitFor();await hub.getByText('2 tasks to review',{exact:true}).waitFor();await hub.getByText('2 cards to review',{exact:true}).waitFor();
 assert.equal(await tasks.count()+await cards.count(),0);assert.deepEqual(writes,[]);assert.deepEqual(await store(),base);
 await b('Go to mixed plan review').tap();await hub.getByRole('heading',{name:'A place for each plan',exact:true}).waitFor();
 await page.screenshot({path:out+'/mixed-initial-'+w+'.png'});
 await send('yes');await page.getByText(/Your mixed plan is still open/).waitFor();assert.equal(await f('Message X').inputValue(),'yes');
 await f('Message X').fill('');await b('Go to mixed plan review').tap();await hub.getByRole('heading',{name:'A place for each plan',exact:true}).waitFor();
 await page.waitForFunction(()=>{const root=document.querySelector('[data-testid="chat-conversation-feed"]'),hub=document.querySelector('[data-testid="mixed-plan-hub"]');if(!root||!hub)return false;const f=root.getBoundingClientRect(),buttons=[...hub.querySelectorAll('[role="button"]')].slice(0,2);return buttons.length===2&&buttons.every(e=>{const r=e.getBoundingClientRect();return r.top>=f.top&&r.bottom<=f.bottom;});},null,{timeout:5000});
 await page.screenshot({path:out+'/mixed-hub-'+w+'.png'});
 for(const label of ['Review Agenda tasks','Review exam and project cards']){const box=await b(label).boundingBox();assert(box&&box.height>=44,'44px minimum review target');const contrast=await b(label).evaluate(el=>{const rgb=c=>c.match(/\d+/g).slice(0,3).map(v=>Number(v)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);const l=c=>rgb(c).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);const ink=l(getComputedStyle(el.firstElementChild).color),paper=l(getComputedStyle(el).backgroundColor);return (Math.max(ink,paper)+.05)/(Math.min(ink,paper)+.05)});assert(contrast>=4.5,'Button text contrast '+contrast);}
 assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));
 // Two different group activations in one input turn cannot mount both editors.
 await page.evaluate(()=>{for(const label of ['Review Agenda tasks','Review exam and project cards']){const el=[...document.querySelectorAll('[data-testid="mixed-plan-hub"] [role="button"]')].find(e=>e.textContent===label);if(el)el.click();}});
 await tasks.waitFor();assert.equal(await cards.count(),0);await b('Edit task 1').tap();assert.equal(await f('Task 1 date').inputValue(),'2026-12-24');assert.equal(await f('Task 1 minutes').inputValue(),'25');assert.equal(await tasks.getByRole('radio',{name:'Task 1 effort 3',exact:true}).getAttribute('aria-checked'),'true');assert.equal(await tasks.getByRole('checkbox',{name:'Task 1 important',exact:true}).getAttribute('aria-checked'),'true');
 await f('Task 1 minutes').fill('30');await tasks.getByRole('radio',{name:'Task 1 effort 4',exact:true}).tap();await b('Close task editor 1').tap();await tasks.getByRole('checkbox',{name:'Include task 2',exact:true}).tap();
 assert.deepEqual(writes,[]);assert.deepEqual(await store(),base);
 await b('Add 1 selected task').tap();await hub.getByText('1 task saved',{exact:true}).waitFor();await tasks.waitFor({state:'hidden'});
 assert.equal(writes.length,1,JSON.stringify(writes));assert.equal(writes[0].path,'/rest/v1/rpc/create_chat_task_batch');assert.equal(writes[0].body.p_expected_owner,owner);
 assert.deepEqual(writes[0].body.p_rows,[{title:'QA mixed teaching test',day:'2026-12-24',durationMinutes:30,effort:4,important:true}]);assert.deepEqual(await store(),base);
 await b('Review exam and project cards').tap();await cards.waitFor();await b('Edit card 2').tap();await f('Project next step 2').fill('Outline case study');await b('Close card editor 2').tap();
 assert.deepEqual(await store(),base);await b('Save selected cards').tap();await hub.getByText('2 cards saved',{exact:true}).waitFor();await cards.waitFor({state:'hidden'});
 const actual=await store();assert.deepEqual(actual.slice(0,base.length),base);assert.deepEqual(actual.slice(base.length).map(({id,...row})=>row),[
  {kind:'exam',title:'QA mixed Networks',dueDate:'2027-01-04',nextStep:'',progress:[]},{kind:'project',title:'QA mixed portfolio',dueDate:'',nextStep:'Outline case study',progress:[]}]);
 await b('Finish mixed review').tap();await hub.waitFor({state:'hidden'});assert.equal(writes.length,1);
 step='cards first, duplicate rejected and independent task discard';
 await send('Add to my plans: task: QA mixed not saved; exam: QA mixed Networks');await hub.waitFor();await b('Review exam and project cards').tap();await cards.waitFor();
 await b('Save selected cards').tap();await cards.getByText(/matches another card/).waitFor();assert.deepEqual(await store(),actual);
 await b('Discard review').tap();await hub.getByTestId('mixed-card-group').getByText('Discarded',{exact:true}).waitFor();await b('Review Agenda tasks').tap();await tasks.waitFor();await b('Discard task review').tap();await hub.getByTestId('mixed-task-group').getByText('Discarded',{exact:true}).waitFor();await b('Finish mixed review').tap();
 step='pending close confirmation';await send('Add to my plans: task: QA mixed pending; project: QA mixed pending');await hub.waitFor();await b('Close mixed review').tap();await b('Keep reviewing').tap();await b('Review Agenda tasks').waitFor();await b('Close mixed review').tap();await b('Discard remaining drafts').tap();await hub.waitFor({state:'hidden'});assert.deepEqual(await store(),actual);assert.equal(writes.length,1);
 if(w===390){
  step='device-only task park and independent pending card discard';
  await send('Add to my plans: task: QA mixed parked tomorrow for 20 minutes; project: QA mixed not saved card');
  await hub.waitFor();await b('Review Agenda tasks').tap();await tasks.waitFor();await b('Keep selected drafts on device').tap();
  await hub.getByText('1 task kept on this device (not on Agenda)',{exact:true}).waitFor();await tasks.waitFor({state:'hidden'});
  const parked=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)), '@lifequest/offline-agenda-draft/v1/'+owner);
  assert.equal(parked.stage,'draft');assert.deepEqual(parked.batch.rows,[{title:'QA mixed parked',day:'2026-12-24',durationMinutes:20,effort:2,important:false}]);
  assert.equal(writes.length,1);assert.deepEqual(await store(),actual);
  await b('Close mixed review').tap();await b('Discard remaining drafts').tap();await hub.waitFor({state:'hidden'});assert.equal(writes.length,1);
 }
 step='exact Agenda reload';await b('Agenda').tap();const agenda=page.getByTestId('agenda-blue-hour-review');await agenda.getByRole('tab',{name:'Coming up',exact:true}).tap();await agenda.getByText('QA mixed teaching test',{exact:true}).waitFor();assert.equal(await agenda.getByText('QA mixed optional reading',{exact:true}).count(),0);
 await page.reload();
 // The Agenda shell can appear before the current owner's saved rows load.
 // Wait for the exact current canonical task in the live Agenda (not the
 // offline readback), then enter and verify the actual selected tab.
 await agenda.getByText('Birch chat check',{exact:true}).waitFor();
 const comingUp=agenda.getByRole('tab',{name:'Coming up',exact:true});await comingUp.tap();await page.waitForFunction(()=>document.querySelector('[role=tab][aria-label="Coming up"]')?.getAttribute('aria-selected')==='true'||[...document.querySelectorAll('[role=tab]')].some(e=>e.textContent?.trim()==='Coming up'&&e.getAttribute('aria-selected')==='true'));
 await agenda.getByText('QA mixed teaching test',{exact:true}).waitFor();assert.deepEqual(await store(),actual);
 if(w===430){step='owner isolation';await b('← Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');assert.equal(await hub.count(),0);const other=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);assert.notEqual(other,owner);assert.equal(await page.evaluate(k=>(JSON.parse(localStorage.getItem(k)||'[]')).some(c=>c.title==='QA mixed Networks'),'@lifequest/project-cards/v1/'+other),false);}
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(unexpected,[]);assert.equal(writes.length,1);console.log('PASS: exact mixed task/card independent review, duplicate refusal, discard, saved readback '+w);
 }catch(e){console.error('FAILED at '+step,await page.locator('body').innerText().catch(()=>''),JSON.stringify({errors,writes,external,unexpected}));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
