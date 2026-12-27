const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-lookup-auth';
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'Asia/Karachi'});
 const page=await ctx.newPage(),errors=[],external=[],writes=[],queries=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.method()!=='POST')return;const action=r.url().split('/rpc/')[1];if(action==='chat_saved_task_lookup')queries.push(r.postDataJSON());if(action&&/complete_occurrence|create_task|move_task|x_rewards_action/.test(action))writes.push(action);});
 await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===new URL(site).origin||u.origin==='http://127.0.0.1:18765')return route.continue();external.push(u.origin);return route.abort()});
 const b=name=>page.getByRole('button',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),panel=page.getByTestId('chat-saved-task-lookup');
 const login=async(email,name)=>{await page.getByRole('textbox',{name:'Email',exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const send=async(text)=>{await page.getByRole('textbox',{name:'Message X'}).fill(text);await b('Send message').tap();};
 try{
  if(process.env.LIFEQUEST_QA_FIXED_NOW)await page.clock.install({time:new Date(process.env.LIFEQUEST_QA_FIXED_NOW)});await page.goto(site);await login('agenda@example.invalid','Agenda Birch');
  // The Home name appears before its asynchronous Agenda snapshot. Require
  // the actual owned task to load; X correctly refuses a read during loading.
  await b('Agenda').tap();await page.getByRole('checkbox',{name:/Birch chat check/}).waitFor();
  await b('← Home').tap();await b('Chat with X').tap();
  await send('Did I finish Birch chat check?');await panel.getByText('Pending · One-off').waitFor();const initialOwner=queries.at(-1).expected_owner;
  await b('Close task lookup').tap();await send('Find task: Birch archived history');await panel.getByText('Checked off · One-off · Archived').waitFor();await panel.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/archived.png'});
  await b('Close task lookup').tap();await send('Find task: Birch later appointment');await panel.getByText('18:25 · 30 min').waitFor();await page.screenshot({path:out+'/future.png'});
  await b('Close task lookup').tap();await send('Find task: Birch future routine');await panel.getByText(/No saved entry with that exact name/).waitFor();assert.equal(writes.length,0);
  await page.reload();await page.getByRole('textbox',{name:'Message X'}).waitFor();assert.equal(await panel.count(),0);await b('Quick actions').tap();await page.getByRole('tab',{name:'Tasks',exact:true}).tap();await b('Find a saved task').tap();await send('Task status: Birch chat check');await panel.getByText('Pending · One-off').waitFor();
  await b('Close task lookup').tap();await b('Home').tap();await t('0 Coins').waitFor();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();
  await login('returning@example.invalid','Returning River');await b('Chat with X').tap();await b('Quick actions').tap();await page.getByRole('tab',{name:'Tasks',exact:true}).tap();await b('Find a saved task').tap();await send('Find task: Birch chat check');await panel.getByText(/No saved entry with that exact name/).waitFor();assert.notEqual(queries.at(-1).expected_owner,initialOwner);
  await send('Find task: River private task');await panel.getByText('Pending · One-off').waitFor();assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log('Real credential exact saved task lookup: current, archived, far future, no unmaterialized routine, restart, other owner, no writes PASS');
 }catch(e){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});console.error(await page.locator('body').innerText().catch(()=>''));throw e;}finally{await ctx.close();}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
