const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-deadline-load';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});const day=n=>new Date(+clock+n*86400000).toISOString().slice(0,10),d1=day(1),d2=day(2);
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference',timezoneId:'Asia/Karachi'}),page=await ctx.newPage();
const errors=[],writes=[],external=[];let step='login';
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true}),panel=page.getByTestId('deadline-move-load'),review=page.getByTestId('deadline-move-review');
const send=async value=>{await f('Message X').fill(value);await b('Send message').tap();};
const chat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor();await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Update a chapter').click({trial:true});await b('Close quick actions').tap();};
await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin!==new URL(site).origin&&u.origin!==fixture){external.push(u.origin);return route.abort();}if(u.origin===fixture&&(/\/rpc\/.*(?:save_reviewed_task|create.*task|complete_occurrence|uncomplete_occurrence|move_task|purchase_reward|claim_reward|adjust_trust)/.test(u.pathname)||['PATCH','DELETE'].includes(req.method())))writes.push(u.pathname);return route.continue();});
try{
 await page.goto(site);await f('Email').fill('agenda@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Agenda Birch').waitFor();await chat();
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner,read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key);
 const author=async(title,due,subject,topic,minutes,days)=>{
  await send('I have '+title+' on '+due);await heading('Review what’s on your plate').waitFor();await b('Save selected cards').tap();await heading('Review what’s on your plate').waitFor({state:'hidden'});
  await send('Add chapters to '+title+': '+subject+' / '+topic+' / '+minutes+' min');await page.getByTestId('chat-syllabus-review').waitFor();await b('Add 1 selected chapter').tap();await b('Open saved syllabus').tap();await heading(title).waitFor();await b('Open syllabus').tap();
  for(const d of days){await b('Plan study: '+topic).tap();await f('Chapter study day').fill(d);await b('Save chapter study block').tap();await t('Study block added to Agenda.').waitFor();}
  await b('Chat').tap();await f('Message X').waitFor();await b('Home').tap();await chat();
 };
 step='authored real exam and other deadlines';
 await author('Arrays exam',day(6),'Algorithms','Arrays',25,[d1,day(4),day(5)]);
 await author('Networks exam',d2,'Networking','Routing',35,[d1]);
 await send('Add cards: project: Portfolio report due '+d2+'; project: Reading log due '+day(3));await page.getByTestId('card-batch-review').waitFor();await b('Save selected cards').tap();await heading('Review your new cards').waitFor({state:'hidden'});
 await b('Home').tap();let original=await read(),first=original.find(c=>c.title==='Arrays exam'),other=original.find(c=>c.title==='Networks exam');
 assert.equal(first.studyPlan.sessions.length,3);assert.equal(other.studyPlan.sessions.length,1);assert(original.some(c=>c.title==='Portfolio report'));
 const open=async()=>{await b('Cards').tap();await b('Open card: Arrays exam').tap();await b('Edit Arrays exam').tap();await f('Deadline').fill(d2);await f('New date for Algorithms: Arrays on '+day(4)).fill(d1);await f('New date for Algorithms: Arrays on '+day(5)).fill(d2);await b('Review exam and study moves').tap();await review.waitFor();};
 const assertLoad=async(existing)=>{
  await panel.getByRole('heading',{name:'Study load on chosen dates'}).waitFor();const a=panel.getByTestId('deadline-load-'+d1),z=panel.getByTestId('deadline-load-'+d2);
  await a.getByText(existing+' min',{exact:true}).waitFor();await a.getByText((existing+25)+' min',{exact:true}).waitFor();await a.getByText('+25 min',{exact:true}).waitFor();
  await z.getByText('NEW EXAM DAY',{exact:true}).waitFor();await z.getByText('Networks exam · Exam',{exact:true}).waitFor();await z.getByText('Portfolio report · Project',{exact:true}).waitFor();await z.getByText('25 min',{exact:true}).waitFor();await z.getByText('You chose study on the new exam day. Check whether that fits.',{exact:true}).waitFor();
  assert.match(await panel.innerText(),/Tasks, rest and available hours are not checked here/);
 };
 step='actual date load comparison and cancel';await open();await assertLoad(60);assert.deepEqual(await read(),original);await panel.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/study-load-'+w+'.png'});await b('Back to date choices').tap();await f('New date for Algorithms: Arrays on '+day(4)).waitFor();await b('Cancel').tap();await b('Home').tap();assert.deepEqual(await read(),original);
 await open();await assertLoad(60);
 if(w===390){
  step='changed other exam cannot approve stale review';const peer=await ctx.newPage();await peer.goto(site);const changed=await peer.evaluate(({key,id})=>{const rows=JSON.parse(localStorage.getItem(key));rows.find(c=>c.id===id).studyPlan.sessions[0].minutes=45;localStorage.setItem(key,JSON.stringify(rows));return rows;},{key,id:other.id});await peer.close();
  // Peer invalidation may close the card editor or disable the stale review.
  const confirm=b('Confirm exam and study moves');if(await confirm.isVisible()&&await confirm.isEnabled())await confirm.tap();
  await page.getByText(/Saved cards or the review changed|saved study load changed|study load on your chosen dates changed|Saved cards changed/i).first().waitFor({timeout:30000});
  assert.deepEqual(await read(),changed);await page.goto(site);await t('Agenda Birch').waitFor();original=changed;first=original.find(c=>c.title==='Arrays exam');
  await open();await assertLoad(70);
 }
 step='explicit atomic move';await b('Confirm exam and study moves').tap();await page.waitForFunction(({key,id,d2})=>JSON.parse(localStorage.getItem(key)).find(c=>c.id===id)?.dueDate===d2,{key,id:first.id,d2});const saved=await read(),actual=saved.find(c=>c.id===first.id);assert.equal(actual.dueDate,d2);
 assert.deepEqual(actual.studyPlan.sessions,first.studyPlan.sessions.map(s=>s.day===day(4)?{...s,day:d1,plannedTime:null,reminderTime:null}:s.day===day(5)?{...s,day:d2,plannedTime:null,reminderTime:null}:s));assert.deepEqual(saved.filter(c=>c.id!==first.id),original.filter(c=>c.id!==first.id));
 await page.reload();await b('Open card: Arrays exam').or(heading('Arrays exam')).first().waitFor();if(await b('Open card: Arrays exam').isVisible())await b('Open card: Arrays exam').tap();await heading('Arrays exam').waitFor();assert.deepEqual(await read(),saved);assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(external,[]);console.log('PASS '+w+' actual authored exam move destination workload, other deadlines, cancel, exact move/reload and stale peer guard');
}catch(e){console.error('FAIL '+step,await page.locator('body').innerText().catch(()=>''),{errors,writes,external});await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
