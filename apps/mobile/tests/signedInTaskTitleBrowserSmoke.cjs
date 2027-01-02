const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-title-review';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),dialog=page.getByRole('dialog'),df=n=>dialog.getByRole('textbox',{name:n,exact:true}),db=n=>dialog.getByRole('button',{name:n,exact:true}),choice=page.getByTestId('chat-task-clock-choice'),batch=page.getByTestId('chat-task-batch'),writes=[],unexpected=[],external=[],errors=[];
 let step='sign in';
 const send=async msg=>{await f('Message X').waitFor();await f('Message X').fill(msg);await b('Send message').tap();};
 const ready=async()=>{await b('Quick actions').tap();await page.getByRole('tab',{name:'Tasks',exact:true}).tap();await b('Draft timed task').waitFor();await page.waitForFunction(()=>document.querySelector('[aria-label="Draft timed task"]')?.getAttribute('aria-disabled')!=='true');await b('Close quick actions').tap();};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();await b('Chat with X').tap();await ready();};
 const fields=async(title,date,time,min,effort,important,days=null)=>{
  await df('Task title').waitFor();assert.equal(await df('Task title').inputValue(),title);assert.equal(await df('Task date').inputValue(),date);assert.equal(await df('Schedule time').inputValue(),time);assert.equal(await df('Work time in minutes').inputValue(),min);assert.equal(await df('Effort').inputValue(),effort);
  assert.equal(await dialog.getByRole('checkbox',{name:'Mark as important (urgent)',exact:true}).getAttribute('aria-checked'),String(important));
  if(days){assert.equal(await dialog.getByRole('radio',{name:'Routine',exact:true}).getAttribute('aria-checked'),'true');for(const d of ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'])assert.equal(await dialog.getByRole('checkbox',{name:d,exact:true}).getAttribute('aria-checked'),String(days.includes(d)),d);}
 };
 const dismiss=async()=>{await db('Close').tap();await dialog.waitFor({state:'hidden'});};
 const snap=async n=>{assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:out+'/'+n+'-'+w+'.png'});};
 try{
  await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
   if(u.pathname.endsWith('/rpc/save_reviewed_task_creation'))writes.push(req.postDataJSON());
   else if(/\/rpc\/(create_task|create_chat_task_batch|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|delete_task)/.test(u.pathname)||['PATCH','DELETE'].includes(req.method()))unexpected.push(u.pathname);
   return route.continue();});
  await page.goto(site);await login('returning@example.invalid','Returning River');
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
  const title='Cedar weekend review',start='2027-01-03',days=['Monday','Sunday'];
  step='original explicit name with timed recurring schedule: exact review without write';
  await send('Add routine: Cedar weekend review every Sunday and Monday starting on January 3, 2027 at 8 am for 15 minutes | important | effort: 3');
  await fields(title,start,'08:00','15','3',true,days);await snap('timed-routine');assert.equal(writes.length,0);await dismiss();
  step='same ordinary name without a clock: actual save and exact receipt';
  await send('Add routine: Cedar weekend review every Sunday and Monday starting on January 3, 2027 for 15 minutes | important | effort: 3');
  await fields(title,start,'','15','3',true,days);assert.equal(writes.length,0);await db('Add task').tap();await dialog.waitFor({state:'hidden'});await page.getByText(/Saved “Cedar weekend review” for/).waitFor();assert.equal(writes.length,1);
  assert.equal(writes[0].expected_owner,owner);assert.deepEqual(writes[0].p_review,{title,kind:'routine',clock:null,duration:15,days:[1,7],effort:3,important:true,target_day:start});
  step='quoted title contains a clock and metadata words; only outside clock is ambiguous';
  const literal='Prepare at 7, Friday notes, important';
  await send('Add task: "'+literal+'" tomorrow at 6 for 20 minutes | effort: 4');
  await choice.waitFor();await choice.getByRole('button',{name:'Use 6:00 PM',exact:true}).tap();await fields(literal,'2026-12-24','18:00','20','4',false);await snap('quoted-one-off');assert.equal(writes.length,1);
  await db('Add task').tap();if(await db('Keep and add task').count())await db('Keep and add task').tap();await dialog.waitFor({state:'hidden'});await page.getByText(/Saved “Prepare at 7, Friday notes, important” for/).waitFor();assert.equal(writes.length,2);
  assert.equal(writes[1].p_review.title,literal);assert.equal(writes[1].p_review.clock,'18:00');assert.equal(writes[1].p_review.target_day,'2026-12-24');assert.equal(writes[1].p_review.important,false);
  step='date-only title containing cadence goes to normal non-clock review';
  await send('Add task: Daily review tomorrow for 20 minutes');await batch.waitFor();await f('Task 1 title').waitFor();assert.equal(await f('Task 1 title').inputValue(),'Daily review');assert.equal(await f('Task 1 date').inputValue(),'2026-12-24');await b('Discard task review').tap();await batch.waitFor({state:'hidden'});
  step='unclosed quote, unresolved next date and conditional clause do not make a review';
  for(const msg of ['Add task: "Cedar tomorrow at 6 pm','Add task: Read next Monday notes tomorrow at 6 pm','Add task: "Cedar" tomorrow at 6 pm if free','Add task: "Cedar" tomorrow at 6 pm at 8 pm']){
   await send(msg);await page.getByText(/Nothing was added\./).last().waitFor();assert.equal(await dialog.count(),0);assert.equal(await choice.count(),0);assert.equal(await batch.count(),0);
  }
  step='actual Agenda readback after reload';
  await b('Agenda').tap();await page.getByRole('tab',{name:'Coming up',exact:true}).tap();await t(literal).waitFor();await t('18:00').first().waitFor();await page.getByRole('tab',{name:'Routines',exact:true}).tap();await t(title).waitFor();await page.reload();await page.getByRole('tab',{name:'Coming up',exact:true}).tap();await page.getByRole('tab',{name:'Routines',exact:true}).tap();await t(title).waitFor();await snap('saved-routine');
  if(w===430){step='other owner';await b('← Home').tap();await b('Settings').tap();await b('Sign out').tap();await login('agenda@example.invalid','Agenda Birch');await b('Agenda').tap();await page.getByRole('tab',{name:'Coming up',exact:true}).tap();assert.equal(await t(literal).count(),0);await page.getByRole('tab',{name:'Routines',exact:true}).tap();assert.equal(await t(title).count(),0);}
  assert.equal(writes.length,2);assert.deepEqual(unexpected,[]);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);console.log('PASS '+w+' original exact routine review, named untimed save, quoted clock choice/save, separate date-only review, refusal, persisted Agenda and owner scope.');
 }catch(e){console.error('FAILED '+step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-4000),JSON.stringify({writes,unexpected,external,errors}));await snap('failure').catch(()=>{});throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
