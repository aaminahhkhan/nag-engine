const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-dated-task-batch';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});let step='login';try{
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],writes=[],external=[],unexpected=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{const u=new URL(r.url());if(u.origin===fixture&&r.status()>=400)unexpected.push({path:u.pathname,status:r.status()});});
 await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin!==new URL(site).origin&&u.origin!==fixture){external.push(u.origin);return route.abort();}if(u.origin===fixture&&(/\/rpc\/(create_task|create_chat_task_batch|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|delete_task)/.test(u.pathname)||['PATCH','DELETE'].includes(req.method())))writes.push({path:u.pathname,body:req.postDataJSON()});return route.continue();});
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),panel=page.getByTestId('chat-task-batch');
 const send=async value=>{await f('Message X').fill(value);await b('Send message').tap()};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();await b('Chat with X').tap();await f('Message X').waitFor();};
 try{await page.clock.install({time:clock});await page.goto(site);await login('agenda@example.invalid','Agenda Birch');
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
 const cmd='Add tasks: QA draft teaching test tomorrow for 25 minutes | important | effort: 3; QA review HCI on Friday for an hour, important, effort: 5; QA optional reading | effort: 1';
 step='reject ambiguous date without partial save';await send('Add tasks: QA no partial tomorrow; QA unclear next Friday');await page.getByText(/List two to eight tasks separated by semicolons/).last().waitFor();assert.equal(await panel.count(),0);assert.deepEqual(writes,[]);
 step='invalid effort and repeated priority fail without any partial write';
 for(const bad of ['Add tasks: QA valid tomorrow; QA invalid | effort: 9','Add tasks: QA valid tomorrow; QA invalid | important | normal']){await send(bad);await page.getByText(/List two to eight tasks separated by semicolons/).last().waitFor();assert.equal(await panel.count(),0);assert.deepEqual(writes,[]);}
 step='single untimed metadata stays in review until chosen';
 await send("I need to QA mark practice papers, it's important, effort: 4");await panel.waitFor();
 assert.equal(await f('Task 1 title').inputValue(),'QA mark practice papers');assert.equal(await panel.getByRole('radio',{name:'Task 1 effort 4',exact:true}).getAttribute('aria-checked'),'true');assert.equal(await panel.getByRole('checkbox',{name:'Task 1 important',exact:true}).getAttribute('aria-checked'),'true');
 await b('Discard task review').tap();await panel.waitFor({state:'hidden'});assert.deepEqual(writes,[]);
 step='review distinct dates with one open editor';
 for(let i=0;i<10;i++){await send('Hello X, message '+i);await page.getByText('Hello X, message '+i,{exact:true}).waitFor();}
 await send(cmd);await panel.waitFor();
 // Simulate returning to the top of a long conversation. The fixed
 // task-review button should reveal the heading, not the last row.
 const feed=page.getByTestId('chat-conversation-feed');
 await feed.evaluate(el=>{el.scrollTop=0;});await b('Go to task review').click();
 await panel.getByRole('heading',{name:'Review your tasks',exact:true}).waitFor();
 await page.waitForFunction(()=>{const el=document.querySelector('[data-testid="chat-task-batch"] [role="heading"]'),feed=document.querySelector('[data-testid="chat-conversation-feed"]');if(!el||!feed)return false;const r=el.getBoundingClientRect(),f=feed.getBoundingClientRect();return r.top>=f.top&&r.bottom<=f.bottom;},{},{timeout:4000});
 await page.waitForTimeout(650);
 assert(await panel.getByRole('heading',{name:'Review your tasks',exact:true}).evaluate(el=>{const r=el.getBoundingClientRect(),f=el.closest('[data-testid="chat-conversation-feed"]').getBoundingClientRect();return r.top>=f.top&&r.bottom<=f.bottom;}),'review heading must remain in the visible feed after settling');
 assert.equal(await panel.getByText('★ Important',{exact:true}).count(),2);
 const badgeContrast=await panel.getByText('★ Important',{exact:true}).first().evaluate(el=>{const L=c=>c.match(/\d+/g).slice(0,3).map(v=>Number(v)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);const a=L(getComputedStyle(el).color),b=L(getComputedStyle(el.parentElement).backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);});
 assert(badgeContrast>=4.5,'Priority badge contrast '+badgeContrast);
 for(const name of ['Include task 1','Include task 2','Edit task 1','Edit task 2']){const loc=panel.getByRole(name.startsWith('Include')?'checkbox':'button',{name,exact:true});const box=await loc.boundingBox();assert(box&&box.height>=44&&box.width>=44,'Minimum touch target '+name);}
 await page.screenshot({path:out+'/dated-task-anchor-'+w+'.png'});
 await panel.getByText('3 of 3 selected',{exact:true}).waitFor();assert.equal(await panel.getByRole('textbox').count(),0);
 await b('Edit task 1').tap();assert.equal(await f('Task 1 date').inputValue(),'2026-12-24');assert.equal(await f('Task 1 minutes').inputValue(),'25');assert.equal(await panel.getByRole('radio',{name:'Task 1 effort 3',exact:true}).getAttribute('aria-checked'),'true');assert.equal(await panel.getByRole('checkbox',{name:'Task 1 important',exact:true}).getAttribute('aria-checked'),'true');
 await b('Edit task 2').tap();assert.equal(await f('Task 1 date').count(),0);assert.equal(await f('Task 2 date').inputValue(),'2026-12-25');assert.equal(await f('Task 2 minutes').inputValue(),'60');assert.equal(await panel.getByRole('radio',{name:'Task 2 effort 5',exact:true}).getAttribute('aria-checked'),'true');assert.equal(await panel.getByRole('checkbox',{name:'Task 2 important',exact:true}).getAttribute('aria-checked'),'true');
 await f('Task 2 date').fill('2026-02-30');await b('Add 3 selected tasks').tap();await panel.getByText(/Check each title, date, effort/).waitFor();assert.deepEqual(writes,[]);
 await f('Task 2 date').fill('2026-12-25');assert.equal(await panel.getByText(/Check each title, date, effort/).count(),0);await panel.getByRole('radio',{name:'Task 2 effort 4',exact:true}).tap();
 await panel.getByRole('checkbox',{name:'Task 2 important',exact:true}).tap();assert.equal(await panel.getByRole('checkbox',{name:'Task 2 important',exact:true}).getAttribute('aria-checked'),'false');await b('Close task editor 2').tap();
 await panel.getByRole('checkbox',{name:'Include task 3',exact:true}).tap();assert.equal(await panel.getByRole('textbox').count(),0);
 await panel.getByText('2 of 3 selected',{exact:true}).waitFor();assert.deepEqual(writes,[]);
 assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));
 await b('Add 2 selected tasks').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/dated-task-review-'+w+'.png'});
 step='explicit save and exact later Agenda readback';await b('Add 2 selected tasks').tap();await t('Saved 2 tasks to your Agenda. No reminders set.').waitFor();await panel.waitFor({state:'hidden'});
 assert.equal(writes.length,1,JSON.stringify(writes));assert.equal(writes[0].path,'/rest/v1/rpc/create_chat_task_batch');
 assert.equal(writes[0].body.p_expected_owner,owner);assert.equal(writes[0].body.p_expected_zone,"UTC");assert.equal(writes[0].body.p_expected_day,"2026-12-23");assert.deepEqual(writes[0].body.p_rows,[
  {title:'QA draft teaching test',day:'2026-12-24',effort:3,important:true,durationMinutes:25},
  {title:'QA review HCI',day:'2026-12-25',effort:4,important:false,durationMinutes:60}]);
 await b('Agenda').tap();const agenda=page.getByTestId('agenda-blue-hour-review');
 await agenda.getByRole('tab',{name:'Coming up',exact:true}).tap();await agenda.getByText('QA draft teaching test',{exact:true}).waitFor();await agenda.getByText('QA review HCI',{exact:true}).waitFor();assert.equal(await agenda.getByText('QA optional reading',{exact:true}).count(),0);
 await page.reload();const after=page.getByTestId('agenda-blue-hour-review');await after.getByRole('tab',{name:'Coming up',exact:true}).tap();await after.getByText('QA draft teaching test',{exact:true}).waitFor();await after.getByText('QA review HCI',{exact:true}).waitFor();await page.screenshot({path:out+'/dated-task-agenda-'+w+'.png'});
 if(w===430){
  step='other owner';await b('← Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await b('Agenda').tap();await page.getByTestId('agenda-blue-hour-review').getByRole('tab',{name:'Coming up',exact:true}).tap();assert.equal(await page.getByText('QA draft teaching test',{exact:true}).count(),0);
 }
 assert.equal(writes.length,1);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(unexpected,[]);
 console.log('PASS: genuine credential dated task batch exact reviewed dates, estimates, importance, effort, invalid list/date no partial write, selective save and cold Agenda owner readback '+w);
 }catch(e){console.error('FAILED at '+step,await page.locator('body').innerText().catch(()=>''),JSON.stringify({unexpected,errors,writes,external}));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
