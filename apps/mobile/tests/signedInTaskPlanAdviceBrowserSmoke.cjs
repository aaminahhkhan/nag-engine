const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-advice-shots',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);
assert(Number.isFinite(+clock));const today=clock.toISOString().slice(0,10),date=n=>new Date(+clock+n*86400000).toISOString().slice(0,10);
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],bad=[],external=[],writes=[],reads=[],requests=[];
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),tab=n=>page.getByRole('tab',{name:n,exact:true}),dialog=()=>page.getByRole('dialog'),panel=()=>page.getByTestId('task-plan-advice');
 const send=async value=>{await f('Message X').fill(value);await b('Send message').tap()};
 const tapAdd=async()=>{await b('Add task').first().tap();await dialog().waitFor()};
 const snap=async name=>{assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
 let delayStarted=false,release;
 const delayed=new Promise(resolve=>{release=resolve});
 await ctx.route('**/*',async route=>{const u=new URL(route.request().url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
  const rpc=u.pathname.split('/').at(-1);requests.push(route.request().postData()??'');
  if(u.pathname.includes('/rpc/')){
   const args=route.request().postDataJSON();
   if(['save_reviewed_task_creation','create_chat_task_batch','complete_occurrence','uncomplete_occurrence','x_rewards_action'].includes(rpc))writes.push({rpc,args});
   if(['chat_saved_task_lookup','progress_history_snapshot','later_agenda_snapshot'].includes(rpc)){reads.push({rpc,args});if(w===430&&args.p_title==='Deferred draft'){delayStarted=true;await delayed;}}
  }
  return route.continue().catch(()=>{});
 });
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(new URL(r.url()).origin===fixture&&r.status()>=400)bad.push([r.url(),r.status()]);});
 let step='login';
 try{
  await page.clock.install({time:clock});await page.goto(site);await f('Email').fill('advice@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Advice Rowan').waitFor();
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
  step='save an actual protected sleep window';
  await b('Agenda').tap();await page.getByRole('checkbox',{name:/Advice pending/}).waitFor();await b('Plan or rest').tap();await b('Manage protected time').tap();await page.getByTestId('protected-time-screen').waitFor();await b('Add window').tap();
  await page.getByRole('radio',{name:'Sleep',exact:true}).tap();await f('Window name').fill('Evening sleep');await f('Window start').fill('20:00');await f('Window minutes').fill('480');await b('Save window').tap();await t('Evening sleep').waitFor();
  const addWindow=async(type,title,start,minutes)=>{await b('Add window').tap();await page.getByRole('radio',{name:type,exact:true}).tap();await f('Window name').fill(title);await f('Window start').fill(start);await f('Window minutes').fill(minutes);await b('Save window').tap();await t(title).waitFor();};
  await addWindow('Class / university','Campus class','12:00','180');
  await addWindow('Work / tuition','Afternoon tuition','14:00','180');
  await addWindow('Rest','Rest after tuition','17:00','60');
  await b('Agenda').tap();await page.getByRole('checkbox',{name:/Advice pending/}).waitFor();
  step='actual overlapping saved classes, tuition, rest and sleep reduce capacity';
  await tapAdd();await f('Task title').fill('Campus review');await f('Work time in minutes').fill('160');
  await panel().getByRole('button',{name:'Check plan with X'}).tap();
  await panel().getByText(/known estimates for today add up to 3h 10m, but at most (2h 59m|3h) remains after your saved commitments/).waitFor();
  const budget=page.getByTestId('task-plan-capacity');await budget.getByText('10h',{exact:true}).waitFor();await budget.getByText(/^(2h 59m|3h)$/).waitFor();
  await budget.getByText(/2h 40m new \+ 30 min saved tasks \+ 0 min untimed study/).waitFor();
  assert.equal(writes.length,0);await panel().scrollIntoViewIfNeeded();await snap('whole-life-capacity');
  await dialog().getByRole('button',{name:'Close',exact:true}).tap();await dialog().waitFor({state:'detached'});
  step='author normal exam study and private reminder, then check all saved domains';
  await b('← Home').tap();await b('Chat with X').tap();await f('Message X').waitFor();
  await send('I have Capacity exam on '+date(1));await page.getByRole('heading',{name:'Review what’s on your plate'}).waitFor();await b('Save selected cards').tap();
  await send('Add chapters to Capacity exam: Testing / Capacity practice / 25 min');await page.getByTestId('chat-syllabus-review').waitFor();await b('Add 1 selected chapter').tap();await b('Open saved syllabus').tap();await page.getByRole('heading',{name:'Capacity exam'}).waitFor();await b('Open syllabus').tap();await b('Plan study: Capacity practice').tap();await f('Chapter study day').fill(today);await b('Save chapter study block').tap();await t('Study block added to Agenda.').waitFor();
  await b('Chat').tap();await f('Message X').waitFor();await b('Home').tap();await b('Chat with X').tap();await f('Message X').waitFor();await send('Private reminder: Fictional capacity secret today at 7 pm');await f('Medication name').waitFor();await f('Dose as written').fill('fictional dose');await f('Dose unit').fill('sample unit');await f('Medication instruction source').fill('Fictional label');await b('Save reminder').tap();await t('Your private reminder is saved on this device. I won’t include its details in chat.').waitFor();
  await b('Agenda').tap();await tapAdd();await f('Task title').fill('Cross domain review');await f('Work time in minutes').fill('130');await panel().getByRole('button',{name:'Check plan with X'}).tap();
  await panel().getByText(/known estimates for today add up to 3h 5m, but at most (2h 58m|2h 59m) remains after your saved commitments/).waitFor();
  await budget.getByText('10h 1m',{exact:true}).waitFor();await budget.getByText(/2h 10m new \+ 30 min saved tasks \+ 25 min untimed study/).waitFor();
  assert.equal(await panel().getByText(/Fictional capacity secret|fictional dose|Fictional label/).count(),0);
  assert(!requests.some(body=>/Fictional capacity secret|fictional dose|sample unit|Fictional label/.test(body)));assert.equal(writes.length,0);
  await panel().scrollIntoViewIfNeeded();await snap('whole-life-study-and-private');
  await dialog().getByRole('button',{name:'Close',exact:true}).tap();await dialog().waitFor({state:'detached'});
  step='manual proposal uses actual history and saved commitments; no write before keep';
  await tapAdd();await f('Task title').fill('Write report');await f('Work time in minutes').fill('540');await panel().getByText(/long stretch/).waitFor();await dialog().getByRole('button',{name:'Add task',exact:true}).tap();
  await dialog().getByRole('button',{name:'Keep and add task',exact:true}).waitFor();await panel().getByText(/marked skipped on/).waitFor();await panel().getByText(/after your saved commitments/).waitFor();
  assert.equal(writes.length,0);assert(reads.some(r=>r.rpc==='chat_saved_task_lookup'&&r.args.expected_owner===owner&&r.args.p_title==='Write report'&&r.args.start_day===date(-30)&&r.args.end_day===date(-1)));
  const keep=await dialog().getByRole('button',{name:'Keep and add task'}).boundingBox();assert(keep&&keep.height>=44&&keep.y+keep.height<=h);await snap('manual-pressure');
  step='editing estimate clears stale advice and obeys fresh review';await f('Work time in minutes').fill('20');await dialog().getByRole('button',{name:'Add task',exact:true}).waitFor();assert.equal(await panel().getByText(/marked skipped on/).count(),0);await dialog().getByRole('button',{name:'Add task',exact:true}).tap();await dialog().waitFor({state:'detached'});
  await page.getByRole('checkbox',{name:/Write report/}).waitFor();assert.equal(writes.length,1);assert.equal(writes[0].args.p_review.duration,20);
  step='heavy day warns through actual X batch, discard without writes';await b('← Home').tap();await b('Chat with X').tap();await f('Message X').waitFor();
  await send('Add tasks: QA read notes for 25 minutes; QA outline for 25 minutes');const batch=page.getByTestId('chat-task-batch');await batch.waitFor();await batch.getByRole('button',{name:'Add 2 selected tasks',exact:true}).tap();
  await batch.getByRole('button',{name:'Keep and add selected tasks',exact:true}).waitFor();await panel().getByText(/checked off 7 across the previous seven closed days/).waitFor();await panel().getByText(/put 4 saved tasks/).waitFor();assert.equal(writes.length,1);
  await batch.getByRole('button',{name:'Keep and add selected tasks',exact:true}).scrollIntoViewIfNeeded();await snap('chat-heavy-review');
  await batch.getByRole('button',{name:'Discard task review',exact:true}).tap();await batch.waitFor({state:'detached'});assert.equal(writes.length,1);
  step='keep exact reviewed batch once';await send('Add tasks: QA read notes for 25 minutes; QA outline for 25 minutes');await batch.waitFor();await batch.getByRole('button',{name:'Add 2 selected tasks',exact:true}).tap();await batch.getByRole('button',{name:'Keep and add selected tasks',exact:true}).tap();await batch.waitFor({state:'detached'});
  assert.equal(writes.length,2);assert.equal(writes[1].rpc,'create_chat_task_batch');assert.deepEqual(writes[1].args.p_rows.map(x=>x.title),['QA read notes','QA outline']);
  step='single X draft uses the same review and explicit cancellation';
  await send('Add: QA single long');await f('Draft task title').waitFor();await f('Draft task minutes').fill('500');await b('Add to Agenda').tap();
  await b('Keep and add to Agenda').waitFor();await panel().getByText(/QA single long.*long stretch/).waitFor();assert.equal(writes.length,2);
  await b('Discard draft').tap();await f('Draft task title').waitFor({state:'detached'});assert.equal(writes.length,2);
  if(w===430){
   step='stale in-flight history cannot save or attach to edited draft';await b('Agenda').tap();await tapAdd();await f('Task title').fill('Deferred draft');await f('Work time in minutes').fill('35');await dialog().getByRole('button',{name:'Add task',exact:true}).tap();
   for(let i=0;i<25&&!delayStarted;i++)await page.waitForTimeout(80);assert(delayStarted);
   await f('Task title').fill('Changed draft');release();await page.clock.runFor(500);await dialog().getByRole('button',{name:'Add task',exact:true}).waitFor();assert.equal(writes.length,2);await dialog().getByRole('button',{name:'Close',exact:true}).tap();await dialog().waitFor({state:'detached'});
   step='carried or corrected history is not a skipped-work warning';for(const name of ['Carry exercise','Correction exercise']){
    await tapAdd();await f('Task title').fill(name);await b('Tomorrow').tap();await f('Work time in minutes').fill('60');await panel().getByRole('button',{name:'Check plan with X',exact:true}).tap();await panel().getByText(/No confirmed concern/).waitFor();assert.equal(await panel().getByText(/marked skipped on/).count(),0);await dialog().getByRole('button',{name:'Close',exact:true}).tap();await dialog().waitFor({state:'detached'});
   }
   assert.equal(writes.length,2);await b('← Home').tap();
  }else await b('Home').tap();
  step='future date capacity from actual saved commitments, no invented availability';
  await b('Chat with X').tap();await f('Message X').waitFor();
  for(const [command,start,title] of [
   ['Set aside time for class tomorrow at 08:00 for 360 min','08:00','Class'],
   ['Set aside time for tuition tomorrow at 14:00 for 360 min','14:00','Tuition'],
   ['Set aside time for rest tomorrow at 20:00 for 120 min','20:00','Rest']
  ]){
   await send(command);await f('Window start').waitFor();assert.equal(await f('Window date').inputValue(),date(1));assert.equal(await f('Window start').inputValue(),start);
   await b('Save window').tap();await t('Saved “'+title+'”. X will keep that time free.').waitFor();await b('Chat').tap();await f('Message X').waitFor();
  }
  await send('Set aside time for class on '+date(15)+' at 08:00 for 480 min');await f('Window start').waitFor();assert.equal(await f('Window date').inputValue(),date(15));await b('Save window').tap();await t('Saved “Class”. X will keep that time free.').waitFor();await b('Chat').tap();await f('Message X').waitFor();
  const privateReceipt=t('Your private reminder is saved on this device. I won’t include its details in chat.'),priorPrivate=await privateReceipt.count();
  await send('Private reminder: Fictional later capacity secret on '+date(15)+' at 7 pm');await f('Medication name').waitFor();await f('Dose as written').fill('private later dose');await f('Dose unit').fill('sample unit');await f('Medication instruction source').fill('Fictional label');await b('Save reminder').tap();await privateReceipt.nth(priorPrivate).waitFor();
  await b('Agenda').tap();await tapAdd();await f('Task title').fill('Tomorrow teaching preparation');await b('Tomorrow').tap();await f('Work time in minutes').fill('480');
  await panel().getByRole('button',{name:'Check plan with X',exact:true}).tap();
  const future=page.getByTestId('task-plan-capacity-'+date(1));await future.waitFor();
  await panel().getByText(/On .*the known estimates add up to .*unreserved in the saved day/).waitFor();
  await future.getByText(/8h new · .*18h reserved/).waitFor();
  await panel().getByText(/Unreserved time is not confirmed availability/).waitFor();
  assert.equal(writes.length,2);await future.scrollIntoViewIfNeeded();const futureKeep=await dialog().getByRole('button',{name:'Keep and add task',exact:true}).boundingBox();assert(futureKeep&&futureKeep.height>=44&&futureKeep.y+futureKeep.height<=h+1);await snap('future-capacity');await dialog().getByRole('button',{name:'Close',exact:true}).tap();await dialog().waitFor({state:'detached'});
  step='exact later saved-one-off page plus local future commitments';
  await tapAdd();await f('Task title').fill('Later teaching preparation');await f('Task date').fill(date(15));await f('Work time in minutes').fill('900');
  await panel().getByRole('button',{name:'Check plan with X',exact:true}).tap();
  const far=page.getByTestId('task-plan-capacity-'+date(15));await far.getByText(/17h known work · 15h 59m unreserved ceiling/).waitFor();await far.getByText(/15h new · 2h saved flexible tasks · 0 min untimed study · 8h 1m reserved/).waitFor();
  await panel().getByText(/Routine tasks beyond the loaded week are not included/).waitFor();await panel().getByText(/unreserved by the checked one-off tasks and personal\/study windows/).waitFor();
  assert(reads.some(r=>r.rpc==='later_agenda_snapshot'&&r.args.expected_owner===owner&&r.args.start_day===date(13)&&r.args.end_day===date(15)&&r.args.after_id===null&&r.args.after_day===null));
  assert(!requests.some(value=>/Fictional later capacity secret|private later dose/.test(value)));assert.equal(writes.length,2);
  await far.scrollIntoViewIfNeeded();const farKeep=await dialog().getByRole('button',{name:'Keep and add task',exact:true}).boundingBox();assert(farKeep&&farKeep.height>=44&&farKeep.y+farKeep.height<=h+1);await snap('later-capacity');
  await dialog().getByRole('button',{name:'Close',exact:true}).tap();await dialog().waitFor({state:'detached'});
  step='truncated later page cannot establish capacity';await tapAdd();await f('Task title').fill('Dense later preparation');await f('Task date').fill(date(20));await f('Work time in minutes').fill('60');
  await panel().getByRole('button',{name:'Check plan with X',exact:true}).tap();await panel().getByText(/Future time could not be checked for/).waitFor();assert.equal(await page.getByTestId('task-plan-future-capacity').count(),0);assert.equal(writes.length,2);
  assert(reads.some(r=>r.rpc==='later_agenda_snapshot'&&r.args.start_day===date(18)&&r.args.end_day===date(20)&&r.args.after_id===null));
  await dialog().getByRole('button',{name:'Close',exact:true}).tap();await dialog().waitFor({state:'detached'});await b('← Home').tap();
  step='independent dates in X batch';await b('Chat with X').tap();await f('Message X').waitFor();
  await send('Add tasks: Batch teaching on '+date(1)+' for 480 minutes; Batch study on '+date(2)+' for 20 minutes');await batch.waitFor();
  await batch.getByRole('button',{name:'Check plan with X',exact:true}).tap();await page.getByTestId('task-plan-capacity-'+date(1)).getByText(/8h new/).waitFor();await page.getByTestId('task-plan-capacity-'+date(2)).getByText(/20 min new/).waitFor();
  assert.equal(writes.length,2);await batch.getByRole('button',{name:'Discard task review',exact:true}).tap();await batch.waitFor({state:'detached'});await b('Home').tap();
  if(w===430){
   step='far-only private peer change retires the exact advisory';
   await b('Agenda').tap();await tapAdd();await f('Task title').fill('Far peer review');await f('Task date').fill(date(15));await f('Work time in minutes').fill('900');
   await panel().getByRole('button',{name:'Check plan with X',exact:true}).tap();await page.getByTestId('task-plan-capacity-'+date(15)).waitFor();
   const key='@lifequest/medications/v1/'+owner,peer=await ctx.newPage();await peer.goto(site);
   await peer.evaluate(key=>{const value=JSON.parse(localStorage.getItem(key)),item=value.reminders.find(r=>r.name==='Fictional later capacity secret');if(!item)throw Error('Missing exact fictional later reminder');item.times=['19:05'];localStorage.setItem(key,JSON.stringify(value));},key);
   await page.getByTestId('task-plan-future-capacity').waitFor({state:'detached'});await peer.close();assert.equal(writes.length,2);
   await dialog().getByRole('button',{name:'Close',exact:true}).tap();await dialog().waitFor({state:'detached'});await b('← Home').tap();
  }
  step='separate owner does not see history; incomplete baseline is not a warning';
  await t('0 Coins').waitFor();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await f('Email').fill('returning@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Returning River').waitFor();await b('Agenda').tap();await page.getByRole('checkbox',{name:/River private task/}).waitFor();await tapAdd();await f('Task title').fill('Write report');await f('Work time in minutes').fill('120');await panel().getByRole('button',{name:'Check plan with X',exact:true}).tap();await panel().getByText(/No confirmed concern/).waitFor();assert.equal(await panel().getByText(/marked skipped on|previous seven closed days/).count(),0);await panel().getByText(/Some history or time details are unavailable/).waitFor();
  assert.equal(writes.length,2);assert(reads.some(r=>r.rpc==='chat_saved_task_lookup'&&r.args.expected_owner!==owner&&r.args.p_title==='Write report'));assert.deepEqual(bad,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log(w+'px signed-in plan advice: real overlapping class, tuition, rest and sleep, exact skipped history, closed-week heavy load, exact near/later date and multi-date capacity, truncated-page refusal, edit/cancel/keep, no premature write or rewards, distinct owner and stale guards PASS');
 }catch(e){release();console.error('Failed stage',step,await page.locator('body').innerText().catch(()=>''),JSON.stringify({bad,errors,external,writes,reads}));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
