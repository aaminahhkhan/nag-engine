const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright'),{openProjectCard}=require('./projectNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-selected-learning';assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
const name='Selected Kotlin course',target='2027-01-05',tomorrow='2026-12-24';
(async()=>{const browser=await chromium.launch({headless:true});const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const errors=[],external=[],writes=[],reads=[],statuses=[],otherWrites=[];let step='login';
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true}),intro=()=>page.getByTestId('learning-task-intro'),dialog=()=>page.getByRole('dialog');
 const login=async(email,label)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(label).waitFor();};
 const ask=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
 const modal=async(title,date,minutes)=>{await intro().waitFor();await intro().getByText('YOUR LEARNING PLAN',{exact:true}).waitFor();assert.equal(await f('Task title').inputValue(),title);assert.equal(await f('Task title').isEditable(),false);assert.equal(await f('Task date').inputValue(),date);assert.equal(await f('Work time in minutes').inputValue(),minutes);assert.equal(await page.getByRole('radio',{name:'Routine',exact:true}).count(),0);};
 const close=async()=>{await dialog().getByRole('button',{name:'Close',exact:true}).tap();await intro().waitFor({state:'hidden'});};
 const snap=async n=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),w);await page.screenshot({path:out+'/'+n+'-'+w+'.png'});};
 await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',async route=>{const u=new URL(route.request().url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
  if(u.pathname.includes('/rpc/')){const rpc=u.pathname.split('/').at(-1),args=route.request().postDataJSON();if(rpc==='check_learning_task_day')reads.push(args);if(rpc==='save_reviewed_learning_task_creation')writes.push(args);if(rpc==='reviewed_task_creation_status')statuses.push(args);else if(['save_reviewed_task_creation','create_chat_task_batch','complete_occurrence','uncomplete_occurrence','claim_reward','purchase_reward','adjust_trust'].includes(rpc))otherWrites.push(rpc);}
  return route.continue();});
 try{
  await page.goto(site);await login('learning-schedule@example.invalid','Learning Rowan');await t('0 Coins').waitFor();
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner,bytes=()=>page.evaluate(k=>localStorage.getItem(k),key);
  step='author two independent ready steps and one waiting in the actual path';
  await b('Cards').tap();await b('New card').tap();await b('Project').tap();await f('Card name').fill(name);await f('Deadline').fill('2027-01-10');await b('Save card').tap();await heading(name).waitFor();await b('Home').tap();await b('Chat with X').tap();
  await ask('Add learning steps to '+name+': Lesson: Arrays for 25 min; Practice: Lists for 20 min | target: '+target+'; Milestone: Ship demo');
  await b('Review learning steps').tap();await b('Save selected learning steps').tap();await t('Learning roadmap saved. No tasks or rewards were added.').waitFor();await b('Chat').tap();
  await ask('Show my learning path for '+name);const selector=page.getByTestId('chat-learning-read');await selector.waitFor();await selector.getByRole('button',{name:'Open learning path: '+name+' · 10 Jan 2027',exact:true}).tap();
  await b('Edit learning: Ship demo').tap();await page.getByRole('checkbox',{name:'Requires Arrays',exact:true}).tap();await b('Save learning step').tap();await t('Learning step saved.').waitFor();await t('Ready now (2)').waitFor();await t('Waiting (1)').waitFor();
  const original=await bytes();assert.equal(await b('Plan learning: Ship demo').count(),0);
  const arrays=b('Plan learning: Arrays'),lists=b('Plan learning: Lists');await arrays.waitFor();await lists.scrollIntoViewIfNeeded();
  const size=await lists.boundingBox();assert(size&&size.width>=44&&size.height>=47&&size.x>=0&&size.x+size.width<=w);for(const label of ['Complete learning: Lists','Edit learning: Lists','Remove learning: Lists']){const area=await b(label).boundingBox();assert(area&&area.width>=47&&area.height>=47,label+' has a full target');}await snap('ordinary-path');
  step='select exact second ready step, reviewed target and cancellation';
  await lists.tap();await modal('Lists',target,'20');assert(await intro().evaluate(el=>{for(let node=el;node;node=node.parentElement)if(Number(getComputedStyle(node).opacity)<.99)return false;return true;}),'Task review must not fade through the underlying roadmap');await snap('selected-draft');await close();await lists.waitFor();assert.equal(await bytes(),original);assert.deepEqual(writes,[]);
  step='save exact separate ordinary task and receipt';
  await lists.tap();await modal('Lists',target,'20');
  const date=w===320?tomorrow:target,label=w===320?'24 Dec 2026':'5 Jan 2027';
  if(w===320)await f('Task date').fill(date);
  if(w===430){await page.route('**/rpc/save_reviewed_learning_task_creation',async route=>{writes.push(route.request().postDataJSON());const response=await route.fetch();assert.equal((await response.json()).outcome,'saved');await route.abort('failed');},{times:1});}
  await dialog().getByRole('button',{name:'Add task',exact:true}).tap();
  if(w===430){
   await page.getByText(/The save was not confirmed/).waitFor();const pending=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),'@lifequest/task-creation-review/v1/'+owner);
   assert.equal(pending.id,writes[0].p_request_id);await b('Retry same task').tap();
  }
  await intro().waitFor({state:'hidden'});const receipt=page.getByTestId('selected-learning-task-receipt');await receipt.waitFor();await receipt.getByText('Lists · '+label,{exact:true}).waitFor();assert.equal(await bytes(),original);assert.equal(writes.length,1);assert.deepEqual(writes[0].p_review,{title:'Lists',kind:'one_off',effort:2,important:false,duration:20,clock:null,days:null,target_day:date,distinct_title:true});if(w===430)assert(statuses.some(r=>r.p_request_id===writes[0].p_request_id));await receipt.scrollIntoViewIfNeeded();await snap('selected-receipt');
  step='actual saved date and return to exact source path';
  await receipt.getByRole('button',{name:'Open saved learning date: '+label,exact:true}).tap();
  if(w===320){await t(label+' · Timeline').waitFor();await page.getByTestId('agenda-timeline').getByText('Lists',{exact:true}).waitFor();await snap('near-agenda');await b('← Cards').tap();}
  else{const later=page.getByTestId('later-agenda-screen');await later.waitFor();await later.getByText(label,{exact:true}).first().waitFor();const savedTask=later.getByText('Lists',{exact:true});await savedTask.waitFor();assert.equal(await later.getByRole('radio',{name:'Tasks only',exact:true}).getAttribute('aria-checked'),'true');const taskBox=await savedTask.boundingBox();assert(taskBox&&taskBox.y>=0&&taskBox.y+taskBox.height<=h,'Saved task must be in the opening viewport, not buried behind unrelated domains');await snap('far-agenda');await b('Cards').tap();}
  await page.getByTestId('agenda-selected-learning-step').getByRole('heading',{name:'Lists',exact:true}).waitFor();await t('FROM YOUR SAVED AGENDA TASK').waitFor();await receipt.waitFor();assert.equal(await bytes(),original);
  step='duplicate exact day refused in actual modal';
  await lists.tap();await modal('Lists',target,'20');if(w===320)await f('Task date').fill(date);await dialog().getByRole('button',{name:'Add task',exact:true}).tap();await page.getByText(/already has a saved entry or routine on this date/i).waitFor();assert.equal(writes.length,1);await close();assert.equal(await bytes(),original);
  if(w===430){
   step='real peer edit invalidates the selected source; no save, different owner not exposed';
   await arrays.tap();await modal('Arrays','2026-12-23','25');
   const peer=await ctx.newPage();await peer.clock.install({time:clock});await peer.goto(site+'#/cards');await openProjectCard(peer,name,{section:'Plan'});await peer.getByRole('button',{name:'Open learning path',exact:true}).tap();await peer.getByRole('button',{name:'Edit learning: Arrays',exact:true}).tap();await peer.getByRole('textbox',{name:'Learning step minutes',exact:true}).fill('35');await peer.getByRole('button',{name:'Save learning step',exact:true}).tap();await peer.getByText('Learning step saved.',{exact:true}).waitFor();await peer.close();const changed=await bytes();assert.notEqual(changed,original);
   await dialog().getByRole('button',{name:'Add task',exact:true}).tap();await page.getByText(/saved learning path changed|private commitments could not be verified/i).waitFor();assert.equal(writes.length,1);await close();assert.equal(await bytes(),changed);
   await page.goto(site+'#/home');await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await b('Cards').tap();assert.equal(await b('Open card: '+name).count(),0);assert.equal(await receipt.count(),0);assert.equal(await bytes(),changed);
  }
  assert(reads.every(r=>Object.keys(r).sort().join(',')==='expected_owner,expected_today,expected_zone,p_title,target_day'));assert(!JSON.stringify(reads).includes(name));assert.deepEqual(otherWrites,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.equal(writes.length,1);
  console.log(w+'px actual selected ready learning step: exact second choice, cancel, saved target/date, same source return, duplicate refusal, no learning check/reward'+(w===430?', lost-response exact receipt/peer stale/owner isolation':'')+' PASS');
 }catch(e){console.error('FAIL '+step,e,JSON.stringify({writes,reads,errors,external,otherWrites}),await page.locator('body').innerText().catch(()=>''));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
