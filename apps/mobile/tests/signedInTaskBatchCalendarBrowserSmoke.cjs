const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-batch-calendar';
assert.equal(clock.toISOString(),'2026-12-23T11:00:00.000Z');fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});
 try{
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'});
  const page=await ctx.newPage(),errors=[],writes=[],external=[];
  let advance=false,lose=false,serverClock=clock;
  page.on('pageerror',e=>errors.push(e.message));
  async function advanceServer(seconds){
   const x=await ctx.request.post(fixture+'/qa/advance-calendar',{headers:{apikey:'local-signed-in-fixture-only','X-LifeQuest-QA-Control':'local-fixture-clock'},data:{expected_now:serverClock.toISOString().replace('.000Z','+00:00'),seconds}});
   assert.equal(x.status(),200,await x.text());serverClock=new Date((await x.json()).now);
  }
  await ctx.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.origin===new URL(site).origin)return route.continue();
   if(u.origin!==fixture){external.push(u.origin);return route.abort();}
   if(u.pathname.endsWith('/rpc/create_chat_task_batch')){
    const body=route.request().postDataJSON();writes.push(body);
    if(advance){advance=false;await advanceServer(14*3600);}
    if(lose){lose=false;const res=await route.fetch();assert.equal(res.status(),200,await res.text());return route.fulfill({status:503,contentType:'application/json',headers:{'access-control-allow-origin':'*'},json:{message:'QA response lost after server commit'}});}
   }
   return route.continue();
  });
  const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true});
  const panel=page.getByTestId('chat-task-batch'),send=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
  const ownerKey=owner=>'@lifequest/chat-task-review/v1/'+owner;
  try{
   const login=async()=>{await f('Email').fill('agenda@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Agenda Birch').or(f('Message X')).first().waitFor();if(await b('Chat with X').isVisible())await b('Chat with X').tap();await f('Message X').waitFor();};
   await page.clock.install({time:clock});await page.goto(site);await login();
   const session=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]));
   const owner=session.user.id,headers={apikey:'local-signed-in-fixture-only',Authorization:'Bearer '+session.access_token};
   const tasks=async()=>{const r=await ctx.request.get(fixture+'/rest/v1/tasks',{headers});assert.equal(r.status(),200);return r.json();};
   const base=(await tasks()).length;
   // The isolated provider does not implement a real refresh-token grant.
   // Its short-lived test session may expire across the deliberate rollover;
   // sign back into the exact same fictional owner via the real credentials.
   const resumeChat=async()=>{
    await page.reload();
    await f('Email').or(f('Message X')).or(b('Chat with X')).first().waitFor();
    if(await f('Email').isVisible())await login();
    else if(await b('Chat with X').isVisible())await b('Chat with X').tap();
    await f('Message X').waitFor();
    const current=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]));
    assert.equal(current.user.id,owner);headers.Authorization='Bearer '+current.access_token;
   };
   await send('Add tasks: QA stale future A on 2026-12-26; QA stale future B on 2026-12-27');await panel.waitFor();
   assert.match(await page.getByTestId('task-batch-calendar').innerText(),/UTC/);
   advance=true;
   await b('Add 2 selected tasks').tap();await panel.getByText(/Those dates are no longer valid for the saved calendar/).waitFor();
   assert.equal(writes.length,1);assert.equal(writes[0].p_expected_day,'2026-12-23');assert.equal(writes[0].p_expected_zone,'UTC');assert.equal(writes[0].p_expected_owner,owner);
   assert.equal((await tasks()).length,base);assert.equal(await page.evaluate(k=>localStorage.getItem(k),ownerKey(owner)),null);
   await panel.getByRole('button',{name:'Discard task review',exact:true}).tap();await panel.waitFor({state:'hidden'});
   await page.clock.setSystemTime(serverClock);await resumeChat();
   // The same reviewed dates are in the future on both calendar days.
   await send('Add tasks: QA saved future A on 2026-12-26; QA saved future B on 2026-12-27');await panel.waitFor();
   assert.match(await page.getByTestId('task-batch-calendar').innerText(),/24 Dec/);
   await b('Go to task review').tap();
   await page.waitForFunction(()=>{const label=document.querySelector('[data-testid="task-batch-calendar"]'),feed=document.querySelector('[data-testid="chat-conversation-feed"]');if(!label||!feed)return false;const r=label.getBoundingClientRect(),s=feed.getBoundingClientRect();return r.top>=s.top&&r.bottom<=s.bottom;});
   await page.waitForTimeout(250);await page.screenshot({path:out+'/current-calendar-'+w+'.png'});
   lose=true;await b('Add 2 selected tasks').tap();await panel.getByText(/Could not confirm the save/).waitFor();
   assert.equal(writes.length,2);assert.equal(writes[1].p_expected_day,'2026-12-24');assert.equal((await tasks()).length,base+2);
   const retry=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),ownerKey(owner));
   assert.deepEqual(retry.calendar,{owner,day:'2026-12-24',zone:'UTC'});
   // A new day does NOT make an already committed exact receipt stale.
   await advanceServer(24*3600);await page.clock.setSystemTime(serverClock);await resumeChat();await b('Retry same review').waitFor();
   assert.match(await page.getByTestId('task-batch-calendar').innerText(),/24 Dec/);
   await b('Retry same review').tap();await t('Saved 2 tasks to your Agenda. No reminders set.').waitFor();
   assert.equal(writes.length,3);assert.deepEqual(writes[2],writes[1]);assert.equal((await tasks()).length,base+2);
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),ownerKey(owner)),null);
   await b('Agenda').tap();const agenda=page.getByTestId('agenda-blue-hour-review');await agenda.getByRole('tab',{name:'Coming up',exact:true}).tap();
   await agenda.getByText('QA saved future A',{exact:true}).waitFor();await agenda.getByText('QA saved future B',{exact:true}).waitFor();assert.equal(await agenda.getByText('QA stale future A',{exact:true}).count(),0);
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
   console.log('PASS: actual credential '+w+'px, peer-midnight no new future task, fresh review, lost response, cold receipt retry after next day, exact Agenda state');
  }catch(e){console.error(await page.locator('body').innerText().catch(()=>''),JSON.stringify({writes,errors,external}));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
