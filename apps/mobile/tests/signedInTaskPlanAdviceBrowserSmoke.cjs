const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-advice-shots',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);
assert(Number.isFinite(+clock));const today=clock.toISOString().slice(0,10),date=n=>new Date(+clock+n*86400000).toISOString().slice(0,10);
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],bad=[],external=[],writes=[],reads=[];
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),tab=n=>page.getByRole('tab',{name:n,exact:true}),dialog=()=>page.getByRole('dialog'),panel=()=>page.getByTestId('task-plan-advice');
 const send=async value=>{await f('Message X').fill(value);await b('Send message').tap()};
 const tapAdd=async()=>{await b('Add task').first().tap();await dialog().waitFor()};
 const snap=async name=>{assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
 let delayStarted=false,release;
 const delayed=new Promise(resolve=>{release=resolve});
 await ctx.route('**/*',async route=>{const u=new URL(route.request().url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
  const rpc=u.pathname.split('/').at(-1);
  if(u.pathname.includes('/rpc/')){
   const args=route.request().postDataJSON();
   if(['save_reviewed_task_creation','create_chat_task_batch','complete_occurrence','uncomplete_occurrence','x_rewards_action'].includes(rpc))writes.push({rpc,args});
   if(['chat_saved_task_lookup','progress_history_snapshot'].includes(rpc)){reads.push({rpc,args});if(w===430&&args.p_title==='Deferred draft'){delayStarted=true;await delayed;}}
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
  await page.getByRole('radio',{name:'Sleep',exact:true}).tap();await f('Window name').fill('Evening sleep');await f('Window start').fill('20:00');await f('Window minutes').fill('480');await b('Save window').tap();await t('Evening sleep').waitFor();await b('Agenda').tap();await page.getByRole('checkbox',{name:/Advice pending/}).waitFor();
  step='manual proposal uses actual history and sleep; no write before keep';
  await tapAdd();await f('Task title').fill('Write report');await f('Work time in minutes').fill('540');await panel().getByText(/long stretch/).waitFor();await dialog().getByRole('button',{name:'Add task',exact:true}).tap();
  await dialog().getByRole('button',{name:'Keep and add task',exact:true}).waitFor();await panel().getByText(/marked skipped on/).waitFor();await panel().getByText(/after your saved sleep window/).waitFor();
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
  step='separate owner does not see history; incomplete baseline is not a warning';
  await t('0 Coins').waitFor();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await f('Email').fill('returning@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Returning River').waitFor();await b('Agenda').tap();await page.getByRole('checkbox',{name:/River private task/}).waitFor();await tapAdd();await f('Task title').fill('Write report');await f('Work time in minutes').fill('120');await panel().getByRole('button',{name:'Check plan with X',exact:true}).tap();await panel().getByText(/No confirmed concern/).waitFor();assert.equal(await panel().getByText(/marked skipped on|previous seven closed days/).count(),0);await panel().getByText(/Some history or time details are unavailable/).waitFor();
  assert.equal(writes.length,2);assert(reads.some(r=>r.rpc==='chat_saved_task_lookup'&&r.args.expected_owner!==owner&&r.args.p_title==='Write report'));assert.deepEqual(bad,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log(w+'px signed-in plan advice: real protected sleep, exact skipped history, closed-week heavy load, edit/cancel/keep, no premature write or rewards, distinct owner and stale guards PASS');
 }catch(e){release();console.error('Failed stage',step,await page.locator('body').innerText().catch(()=>''),JSON.stringify({bad,errors,external,writes,reads}));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
