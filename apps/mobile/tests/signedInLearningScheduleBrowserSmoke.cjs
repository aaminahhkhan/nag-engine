const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const {openProjectCard,cardSection}=require('./projectNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844;
const clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),today=clock.toISOString().slice(0,10),day=n=>new Date(Date.parse(today+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-learning-schedule';assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const errors=[],external=[],reads=[],writes=[],statuses=[],otherWrites=[];let step='login';const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),tab=n=>page.getByRole('tab',{name:n,exact:true}),dialog=()=>page.getByRole('dialog'),intro=()=>page.getByTestId('learning-task-intro');
 const send=async text=>{await f('Message X').waitFor();await f('Message X').fill(text);await b('Send message').tap();};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const authOwner=()=>page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
 const cards=owner=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),'@lifequest/project-cards/v1/'+owner);
 const go=async route=>page.evaluate(hash=>location.hash='#/'+hash,route);
 const modal=async(title,date,minutes)=>{await intro().waitFor();assert.equal(await f('Task title').inputValue(),title);assert.equal(await f('Task title').isEditable(),false);assert.equal(await f('Task date').inputValue(),date);assert.equal(await f('Work time in minutes').inputValue(),minutes);assert.equal(await page.getByRole('radio',{name:'Routine',exact:true}).count(),0);};
 await page.clock.install({time:clock});
 await ctx.route('**/*',async route=>{const u=new URL(route.request().url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
  if(u.pathname.includes('/rpc/')){const rpc=u.pathname.split('/').at(-1),args=route.request().postDataJSON();
   if(rpc==='check_learning_task_day')reads.push(args);
   if(rpc==='save_reviewed_learning_task_creation')writes.push(args);
   if(rpc==='reviewed_task_creation_status')statuses.push(args);
   else if(['save_reviewed_task_creation','create_chat_task_batch','complete_occurrence','uncomplete_occurrence','claim_reward','purchase_reward','adjust_trust'].includes(rpc))otherWrites.push(rpc);
  }return route.continue();});
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto(site);await login('learning-schedule@example.invalid','Learning Rowan');await t('0 Coins').waitFor();const owner=await authOwner();
  step='author two real project learning paths';
  await b('Agenda').tap();await tab('Study').tap();await b('Open project cards').tap();await b('New card').waitFor();
  async function makeCard(name){await b('New card').tap();await b('Project').tap();await f('Card name').fill(name);await f('Deadline').fill(day(35));await b('Save card').tap();await page.getByRole('heading',{name,exact:true}).waitFor();}
  await makeCard('Kotlin course');await b('Home').tap();await b('Chat with X').tap();
  async function makeRoadmap(name,first){await send('Add learning steps to '+name+': Lesson: '+first+' for 25 minutes; Milestone: Ship '+name+' for 30 minutes');
   await b('Review learning steps').waitFor();await b('Review learning steps').tap();await page.getByRole('checkbox',{name:'Require each selected step in order',exact:true}).tap();await b('Save selected learning steps').tap();await t('Learning roadmap saved. No tasks or rewards were added.').waitFor();}
  await makeRoadmap('Kotlin course','Arrays');await b('Chat').tap();
  await go('cards');await b('New card').waitFor();await makeCard('Python course');await b('Home').tap();await b('Chat with X').tap();await makeRoadmap('Python course','Python basics');await b('Chat').tap();
  const original=await cards(owner);assert.equal(original.length,2);assert(original.every(c=>c.learningPath.length===2));assert.equal(writes.length,0);
  step='named tomorrow review/cancel';
  await send('Plan my next learning step for "Kotlin course" tomorrow');await modal('Arrays',day(1),'25');
  await page.waitForTimeout(500);await page.screenshot({path:out+'/named-future-review-'+w+'.png',animations:'disabled'});assert.equal(writes.length,0);await dialog().getByRole('button',{name:'Close',exact:true}).tap();await intro().waitFor({state:'hidden'});
  assert.deepEqual(await cards(owner),original);
  step='projected recurring entry is not materialized or duplicated';
  await send('Plan my next learning step for "Kotlin course" on '+day(21));await page.getByText(/already has a routine plan on/).waitFor();assert.equal(await intro().count(),0);assert.equal(writes.length,0);
  step='far date reviewed and saved as one independent ordinary task';
  await send('Plan my next learning step for Kotlin course on '+day(20));await modal('Arrays',day(20),'25');
  if(w===390){
   // Change the exact date after the initial check. Existing projected
   // routine must be detected again before the first actual save.
   await f('Task date').fill(day(21));await dialog().getByRole('button',{name:'Add task',exact:true}).tap();
   await page.getByText(/already has a saved entry or routine on this date/).waitFor();assert.equal(writes.length,0);
   await f('Task date').fill(day(20));
  }
  if(w===430){
   // Commit the exact marked request on the fictional server and drop only
   // its network response. The retry must resolve via the original receipt.
   await page.route('**/rpc/save_reviewed_learning_task_creation',async route=>{
    writes.push(route.request().postDataJSON());const response=await route.fetch();assert.equal((await response.json()).outcome,'saved');await route.abort('failed');
   },{times:1});
  }
  await dialog().getByRole('button',{name:'Add task',exact:true}).tap();
  if(w===430){
   await page.getByText(/The save was not confirmed/).waitFor();
   const pending=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),'@lifequest/task-creation-review/v1/'+owner);
   assert.equal(pending.task.distinct_title,true);assert.equal(pending.id,writes[0].p_request_id);
   await b('Retry same task').tap();assert.equal(writes.length,1);
  }
  await intro().waitFor({state:'hidden'});
  await page.getByText(/Saved “Arrays” for .*Your learning progress is unchanged/).waitFor();
  if(w===430)assert(statuses.some(r=>r.p_request_id===writes[0].p_request_id));assert.equal(writes.length,1);assert.deepEqual(writes[0].p_review,{title:'Arrays',kind:'one_off',effort:2,important:false,duration:25,clock:null,days:null,target_day:day(20),distinct_title:true});
  // Open the exact newly saved long-horizon day from X's receipt, not a
  // generic Agenda link that forgets the requested date.
  const savedDayLabel=new Date(day(20)+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  await b('Open '+savedDayLabel).tap();const later=page.getByTestId('later-agenda-screen');await later.waitFor();
  await later.getByText('Arrays',{exact:true}).waitFor();await later.getByText(savedDayLabel,{exact:true}).first().waitFor();
  await later.getByText('Arrays',{exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/saved-learning-day-'+w+'.png',animations:'disabled'});await b('Chat').tap();await f('Message X').waitFor();
  assert.deepEqual(await cards(owner),original);assert(reads.every(r=>Object.keys(r).sort().join(',')==='expected_owner,expected_today,expected_zone,p_title,target_day'));assert(!JSON.stringify(reads).includes('Kotlin course'));
  await send('Plan my next learning step for "Kotlin course" on '+day(20));await page.getByText(/already has a saved entry on/).waitFor();assert.equal(writes.length,1);assert.equal(await intro().count(),0);
  step='unnamed request safely asks which project';
  await send('Plan my next learning step tomorrow');const choose=page.getByTestId('chat-learning-task-choices');await choose.waitFor();await choose.getByText('Ready next: Arrays').waitFor();await choose.getByText('Ready next: Python basics').waitFor();
  await page.screenshot({path:out+'/project-choice-'+w+'.png',animations:'disabled'});
  await choose.getByRole('radio',{name:/Python course/}).tap();await b('Review selected project').tap();await modal('Python basics',day(1),'25');
  if(w===430){
   // Actual separate browser tab, same authenticated owner, completes the
   // selected source learning step after the task review opens.
   const peer=await ctx.newPage();await peer.clock.install({time:clock});await peer.goto(site+'#/cards');await openProjectCard(peer,'Python course',{section:'Plan'});
   await peer.getByRole('button',{name:'Open learning path',exact:true}).tap();await peer.getByRole('button',{name:'Complete learning: Python basics',exact:true}).tap();await peer.getByRole('button',{name:'Confirm learning completion',exact:true}).tap();
   await peer.getByText('Checked (1)',{exact:true}).waitFor();await peer.close();
   await dialog().getByRole('button',{name:'Add task',exact:true}).tap();await page.getByText(/saved learning path changed|private commitments could not be verified/i).waitFor();
   assert.equal(writes.length,1);
  }
  await dialog().getByRole('button',{name:'Close',exact:true}).tap();await intro().waitFor({state:'hidden'});
  step='invalid date does not fall into generic task creation';
  await send('Plan my next learning step for "Kotlin course" next week');await page.getByText(/Choose one exact date and project/).waitFor();assert.equal(await intro().count(),0);
  if(w===430){
   step='separate owner cannot open private learning path';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await b('Chat with X').tap();await b('Quick actions').tap();await tab('Study').tap();await b('Draft next learning task').click({trial:true});await b('Close quick actions').tap();await send('Plan my next learning step for "Kotlin course" tomorrow');await page.getByText(/couldn’t find that saved active learning project/).waitFor();assert.equal(await intro().count(),0);
  }
  assert.deepEqual(otherWrites,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.equal(writes.length,1);
  console.log(w+'px actual credential learning schedule: authored chained paths, named date, projected/saved duplicates, explicit future task and unchanged progress, exact project choice'+(w===390?', edited-date duplicate recheck':'')+(w===430?', exact lost-response retry, stale actual peer and isolated owner':'')+' PASS');
 }catch(e){console.error('FAILED',step,{reads:reads.length,writes:JSON.stringify(writes),errors,external,otherWrites});console.error((await page.locator('body').innerText().catch(()=>'' )).slice(-2200));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
