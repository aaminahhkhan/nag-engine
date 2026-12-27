const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-routine-overnight-auth';
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'Asia/Karachi'});
 const page=await ctx.newPage(),errors=[],external=[],writes=[],reads=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{
  if(r.method()!=='POST'||!r.url().includes('/rpc/'))return;
  const action=r.url().split('/').at(-1);
  if(action==='later_routine_continuations'||action==='later_one_off_continuations')reads.push(r.postDataJSON());
  if(/^(create_task|create_reviewed_task|save_reviewed_task_creation|complete_occurrence|move_reviewed_one_off_task|delete_task|stop_reviewed_routine|x_rewards_action)/.test(action)){
   if(action==='x_rewards_action'&&r.postDataJSON().p_action==='view')return;
   writes.push(action);
  }
 });
 await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===new URL(site).origin||u.origin==='http://127.0.0.1:18765')return route.continue();external.push(u.origin);return route.abort()});
 const b=name=>page.getByRole('button',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
 const login=async(email,name)=>{await page.getByRole('textbox',{name:'Email',exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const date=n=>new Date((process.env.LIFEQUEST_QA_FIXED_NOW?Date.parse(process.env.LIFEQUEST_QA_FIXED_NOW):Date.now())+n*86400000).toLocaleDateString('en-US',{timeZone:'UTC',year:'numeric',month:'short',day:'numeric'});
 const openPlan=async(n)=>{await b('Chat with X').tap();const taskTools=page.getByRole('tab',{name:'Tasks',exact:true});if(!await taskTools.isVisible())await b('Quick actions').tap();await taskTools.tap();await b('Find a saved task').tap();const message=page.getByRole('textbox',{name:'Message X'});await message.fill('Show my saved plan on '+date(n));await b('Send message').tap();return page.getByTestId('later-routine-day');};
 const home=async()=>{await b('Chat').tap();await b('Home').tap();await t('0 Coins').waitFor();};
 const check=async(plan)=>{
  const carry=plan.getByTestId('later-routine-continuations'),starts=plan.getByTestId('later-routine-starts');
  await carry.getByText('Rowan late review',{exact:true}).waitFor();
  await carry.getByText('Until 01:00',{exact:true}).waitFor();
  assert.equal(await carry.getByText('Rowan ends at midnight',{exact:true}).count(),0);
  await starts.getByText('Rowan late review',{exact:true}).waitFor();
  await starts.getByText('Rowan ends at midnight',{exact:true}).waitFor();
  assert.equal(await carry.getByRole('button',{name:/complete|review task/i}).count(),0);
  const earlier=page.getByTestId('later-one-off-continuations');
  await earlier.getByText('Rowan one-off late assignment',{exact:true}).waitFor();
  await earlier.getByText('Until 01:00',{exact:true}).waitFor();
  await earlier.getByText(/1 earlier one-off task record lacks/).waitFor();
  assert.equal(await earlier.getByText('Rowan one-off midnight',{exact:true}).count(),0);
  assert.equal(await earlier.getByRole('button',{name:/complete|review task/i}).count(),0);
  return carry;
 };
 try{
  if(process.env.LIFEQUEST_QA_FIXED_NOW)await page.clock.install({time:new Date(process.env.LIFEQUEST_QA_FIXED_NOW)});await page.goto(site);await login('overnight@example.invalid','Night Rowan');await t('No tasks today').waitFor();
  const plan=await openPlan(31),carry=await check(plan);
  await plan.getByText('Routine plans',{exact:true}).evaluate(el=>el.scrollIntoView({block:'start'}));await page.screenshot({path:out+'/overnight-account.png'});
  await page.getByTestId('later-one-off-panel').getByText('Earlier saved tasks',{exact:true}).evaluate(el=>el.scrollIntoView({block:'start'}));await page.screenshot({path:out+'/earlier-tasks-account.png'});
  const a=reads.at(-1).expected_owner;
  await b('Previous day').tap();await carry.getByText('No verified overnight routine windows.',{exact:true}).waitFor();await page.getByText('No verified overnight one-off task windows.',{exact:true}).waitFor();
  await b('Next day').tap();await check(plan);await home();
  await page.reload();await t('Night Rowan').waitFor();await check(await openPlan(31));await home();
  await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();
  await login('returning@example.invalid','Returning River');await t('River private task').waitFor();const other=await openPlan(31);
  await other.getByText('No verified overnight routine windows.',{exact:true}).waitFor();assert.equal(await other.getByText('Rowan late review',{exact:true}).count(),0);
  await page.getByText('No verified overnight one-off task windows.',{exact:true}).waitFor();assert.equal(await t('Rowan one-off late assignment').count(),0);
  assert.notEqual(reads.at(-1).expected_owner,a);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log('Real credential overnight routine: exact calendar, start date, midnight boundary, cold reload, separate owner and no writes PASS');
 }catch(e){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
