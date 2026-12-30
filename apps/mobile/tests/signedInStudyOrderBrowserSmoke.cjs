const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844;
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-study-order',clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
const day=n=>new Date(Date.parse(clock.toISOString().slice(0,10)+'T00:00:00Z')+n*86400000).toISOString().slice(0,10),d1=day(1),d2=day(2);
(async()=>{const browser=await chromium.launch({headless:true});let step='login';try{
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference',timezoneId:w===430?'Asia/Karachi':'UTC'});
 const page=await ctx.newPage(),errors=[],writes=[],external=[],reads=[];
 page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:clock});
 await ctx.route('**/*',route=>{const u=new URL(route.request().url()),req=route.request();if(u.origin!==new URL(site).origin&&u.origin!==fixture){external.push(u.origin);return route.abort();}if(u.origin===fixture&&/\/rpc\/(.*(?:save_reviewed_task|create.*task|complete_occurrence|uncomplete_occurrence|move_task|purchase_reward|claim_reward|adjust_trust))/.test(u.pathname))writes.push(u.pathname);
 if(u.origin===fixture&&/\/rpc\/.*study_slot_snapshot$/.test(u.pathname))reads.push(req.postDataJSON());return route.continue();});
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true}),radio=n=>page.getByRole('radio',{name:n,exact:true}),plan=page.getByTestId('study-slot-review'),order=page.getByTestId('study-order-choice');
 const send=async value=>{await f('Message X').fill(value);await b('Send message').tap();};
 const chat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor();await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Update a chapter').click({trial:true});await b('Close quick actions').tap();};
 await page.goto(site);await f('Email').fill('agenda@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Agenda Birch').waitFor();await chat();
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner,read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key),card=(rows,title)=>rows.find(c=>c.title===title);
 const author=async(title,due,subject,topic,minutes,days)=>{
  await send('I have '+title+' on '+due);await heading('Review what’s on your plate').waitFor();await b('Save selected cards').tap();await heading('Review what’s on your plate').waitFor({state:'hidden'});
  await send('Add chapters to '+title+': '+subject+' / '+topic+' / '+minutes+' min');await page.getByTestId('chat-syllabus-review').waitFor();await b('Add 1 selected chapter').tap();await b('Open saved syllabus').tap();await heading(title).waitFor();await b('Open syllabus').tap();
  for(const d of days){await b('Plan study: '+topic).tap();await f('Chapter study day').fill(d);await b('Save chapter study block').tap();await t('Study block added to Agenda.').waitFor();}
  await b('Chat').tap();await f('Message X').waitFor();await b('Home').tap();await chat();
 };
 step='real two saved exams with competing untimed blocks';
 await author('Earlier exam','2026-12-29','Testing','Earlier topic',25,[d1,d2]);
 await author('Later exam','2027-01-04','Networking','Later topic',35,[d1]);
 const original=await read(),earlier=card(original,'Earlier exam'),later=card(original,'Later exam');assert.equal(earlier.studyPlan.sessions.length,2);assert.equal(later.studyPlan.sessions.length,1);assert(original.every(c=>c.studyPlan.sessions.every(s=>!s.plannedTime&&!s.reminderTime&&!s.complete)));
 step='single-day explicit exam order changes only the proposed block';
 await send('Plan my study on '+day(7)+' from 14:00 to 14:40');await t('Choose a date from today to six days ahead in your profile calendar, with exact hours. Your study plan is unchanged.').waitFor();assert.equal(reads.length,0);assert.deepEqual(await read(),original);

 await send('Plan my study on '+d1+' from 14:00 to 14:40');await f('Free window start').waitFor();await b('Choose study order').tap();await radio('Prioritize Later exam').tap();await b('Review study times').tap();await plan.getByRole('checkbox',{name:'Choose Networking: Later topic at 14:00',exact:true}).waitFor();assert.equal(await plan.getByRole('checkbox').count(),1);await b('Keep my plan as it is').tap();assert.deepEqual(await read(),original);await b('← Home').tap();await chat();
 const command='Plan my study on '+d1+' from 14:00 to 14:40 and on '+d2+' from 14:00 to 14:40';
 const open=async()=>{await send(command);await f('Free window start for '+d1).waitFor();assert.equal(await f('Free window start for '+d1).inputValue(),'14:00');assert.equal(await f('Free window end for '+d2).inputValue(),'14:40');await order.waitFor();};
 step='default deadline order and cancelled review';await open();await order.getByText('Nearest deadline first',{exact:true}).waitFor();await b('Review study times').tap();await plan.waitFor();await plan.getByRole('checkbox',{name:'Choose Testing: Earlier topic at 14:00 on '+d1,exact:true}).waitFor();await plan.getByRole('checkbox',{name:'Choose Testing: Earlier topic at 14:00 on '+d2,exact:true}).waitFor();assert.equal(await plan.getByText(/Later topic/).count(),0);assert.deepEqual(await read(),original);
 await b('Edit availability').tap();await b('Choose study order').tap();await radio('Prioritize Later exam').waitFor();await radio('Prioritize Later exam').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/study-order-'+w+'.png'});await radio('Prioritize Later exam').tap();await order.getByText('Later exam first',{exact:true}).waitFor();
 step='priority fits only selected later exam, other dates remain deadline ordered';await b('Review study times').tap();await plan.getByText('Study order: Later exam first',{exact:true}).waitFor();await plan.getByRole('checkbox',{name:'Choose Networking: Later topic at 14:00 on '+d1,exact:true}).waitFor();await plan.getByRole('checkbox',{name:'Choose Testing: Earlier topic at 14:00 on '+d2,exact:true}).waitFor();assert.equal(await plan.getByRole('checkbox').count(),2);assert.equal(await plan.getByRole('checkbox',{name:new RegExp('Earlier topic.*on '+d1)}).count(),0);assert.deepEqual(await read(),original);await plan.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/priority-review-'+w+'.png'});await b('Keep my plan as it is').tap();assert.deepEqual(await read(),original);
 // The explicit choice remains in the active review only. A changed
 // account-local card must refuse the stale proposal before any clock save.
 await b('Review study times').tap();await plan.getByText('Study order: Later exam first',{exact:true}).waitFor();
 if(w===390){
  step='stale preferred exam refuses entire review';const changed=await page.evaluate(({key,id})=>{const rows=JSON.parse(localStorage.getItem(key));rows.find(c=>c.id===id).completed=true;localStorage.setItem(key,JSON.stringify(rows));return rows;},{key,id:later.id});
  await b('Save selected study times').tap();await page.getByText(/Saved study or protected-time records changed|The schedule changed|Your saved plan or calendar changed/).first().waitFor();assert.deepEqual(await read(),changed);
  // Restore the fictional source to exercise a new exact review, never a stale retry.
  await page.evaluate(({key,original})=>localStorage.setItem(key,JSON.stringify(original)),{key,original});await page.reload();await b('← Home').tap();await chat();await open();await b('Choose study order').tap();await radio('Prioritize Later exam').tap();await b('Review study times').tap();await plan.getByText('Study order: Later exam first',{exact:true}).waitFor();
 }
 step='save chosen quiet blocks and cold readback';await b('Save selected study times').tap();await t('Study times saved. No reminders were enabled.').waitFor();const saved=await read(),a=card(saved,'Earlier exam'),z=card(saved,'Later exam');
 assert.equal(a.studyPlan.sessions.find(s=>s.day===d1).plannedTime??null,null);assert.equal(a.studyPlan.sessions.find(s=>s.day===d2).plannedTime,'14:00');assert.equal(z.studyPlan.sessions[0].plannedTime,'14:00');assert.equal(z.studyPlan.sessions[0].reminderTime,null);assert.equal(z.studyPlan.sessions[0].complete,false);assert.equal(a.dueDate,earlier.dueDate);assert.equal(z.dueDate,later.dueDate);
 await page.reload();await page.getByRole('tab',{name:'Study',exact:true}).waitFor();assert.deepEqual(await read(),saved);await b('← Home').tap();await t('Agenda Birch').waitFor();await chat();
 step='actual saved schedule readback';await send('What do I have tomorrow?');const overview=page.getByTestId('dated-life-overview');await overview.getByText(/14:00 · Networking: Later topic/).waitFor();assert.equal(await overview.getByText(/14:00 · Testing: Earlier topic/).count(),0);await page.screenshot({path:out+'/priority-saved-'+w+'.png'});
 assert(reads.length>=4);assert(reads.every(req=>!JSON.stringify(req).includes('Later exam')&&!JSON.stringify(req).includes(later.id)));
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log(w+'px actual preferred exam order, competing blocks, per-date default, cancel, exact quiet save and cold readback PASS');
 }catch(e){console.error('FAIL at '+step,e,(await browser.contexts()[0]?.pages()[0]?.locator('body').innerText().catch(()=>''))?.slice(-2800));await browser.contexts()[0]?.pages()[0]?.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e}
 finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
