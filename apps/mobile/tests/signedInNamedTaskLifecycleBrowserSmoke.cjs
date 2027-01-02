const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-named-lifecycle',baseline=process.env.LIFEQUEST_QA_BEFORE==='1';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference',timezoneId:w===430?'Asia/Karachi':'UTC'}),page=await ctx.newPage();
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),dialog=page.getByRole('dialog'),df=n=>dialog.getByRole('textbox',{name:n,exact:true}),db=n=>dialog.getByRole('button',{name:n,exact:true}),editor=page.getByTestId('reviewed-one-off-editor'),ef=n=>editor.getByRole('textbox',{name:n,exact:true}),eb=n=>editor.getByRole('button',{name:n,exact:true}),lookup=page.getByTestId('chat-saved-task-lookup'),status=page.getByTestId('chat-task-status-review'),creation=[],edits=[],statusWrites=[],lookups=[],moves=[],other=[],errors=[],external=[];
let step='sign in';
const send=async msg=>{await f('Message X').waitFor();await f('Message X').fill(msg);await b('Send message').tap();};
const ready=async()=>{await b('Quick actions').tap();await page.getByRole('tab',{name:'Tasks',exact:true}).tap();await b('Draft timed task').waitFor();await page.waitForFunction(()=>document.querySelector('[aria-label="Draft timed task"]')?.getAttribute('aria-disabled')!=='true');await b('Close quick actions').tap();};
const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();await b('Chat with X').tap();await ready();};
const author=async(cmd,title)=>{await send(cmd);await df('Task title').waitFor();assert.equal(await df('Task title').inputValue(),title);await db('Add task').tap();if(await db('Keep and add task').count())await db('Keep and add task').tap();await dialog.waitFor({state:'hidden'});await page.getByText('Saved “'+title+'”',{exact:false}).last().waitFor();await ready();};
const snap=async n=>{assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:out+'/'+n+'-'+w+'.png'});};
const closeRoutine=async()=>{await db('Close').tap();await dialog.waitFor({state:'hidden'});await ready();};
const closeEdit=async()=>{await eb('Close').tap();await editor.waitFor({state:'hidden'});await ready();};
try{
 await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
  const a=u.pathname.split('/rpc/')[1];
  if(a==='save_reviewed_task_creation')creation.push(req.postDataJSON());
  else if(a==='save_reviewed_one_off_edit')edits.push(req.postDataJSON());
  else if(a==='chat_saved_task_lookup')lookups.push(req.postDataJSON());
  else if(a==='review_chat_move_sources')moves.push(req.postDataJSON());
  else if(a==='complete_occurrence'||a==='uncomplete_occurrence')statusWrites.push({action:a,body:req.postDataJSON()});
  else if(a&&/(?:create.*task|move.*task|archive.*task|delete.*task|adjust_trust|award|purchase|claim_reward|stop_reviewed_routine)/.test(a)||['PATCH','DELETE'].includes(req.method()))other.push(u.pathname);
  return route.continue();});
 await page.goto(site);await login('returning@example.invalid','Returning River');
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
 const routine='Cedar weekend review',ordinary='Cedar weekly report',literal='Prepare at 7, Friday notes, important',renamed='Friday notes at 7';
 step='actual reviewed authored tasks';
 await author('Add routine: '+routine+' every Sunday and Monday starting on January 3, 2027 for 15 minutes',routine);
 await author('Add task: '+ordinary+' tomorrow at 9 am for 20 minutes',ordinary);
 await author('Add task: "'+literal+'" today at 3 pm for 20 minutes',literal);
 assert.equal(creation.length,3);
 step='natural exact repeat name opens its own saved series';
 await send('Edit routine: '+routine);
 if(baseline){
  await page.getByText(/Tell me the exact routine name/).last().waitFor();assert.equal(await dialog.count(),0);await snap('baseline-routine');
  await send('Edit routine: "'+routine+'"');await df('Task title').waitFor();assert.equal(await df('Task title').inputValue(),routine);await closeRoutine();
  step='same failure for one-off name and move without date';
  await send('Edit task: '+ordinary);await page.getByText(/Tell me one exact unfinished one-off task/).last().waitFor();assert.equal(await editor.count(),0);await snap('baseline-task');
  const before=await page.getByTestId('chat-message-x').count();const reads=moves.length;await send('Move '+ordinary);await page.waitForFunction(n=>document.querySelectorAll('[data-testid="chat-message-x"]').length>n,before);assert.equal(await editor.count(),0);assert.equal(moves.length,reads);
  await send('Edit task: "'+ordinary+'"');await ef('Task title').waitFor();assert.equal(await ef('Task title').inputValue(),ordinary);await closeEdit();
  assert.equal(creation.length,3);assert.deepEqual(edits,[]);assert.deepEqual(statusWrites,[]);assert.deepEqual(other,[]);
  console.log('BASELINE: authentic authored named routine and one-off refuse natural exact references, quoted controls work.');return;
 }
 await df('Task title').waitFor();assert.equal(await df('Task title').inputValue(),routine);await dialog.getByTestId('routine-clock-review').getByText(/Starts 3 Jan 2027 in UTC/).waitFor();assert.equal(await df('Schedule time').inputValue(),'');await snap('routine-review');assert.equal(creation.length,3);await closeRoutine();
 step='actual future routine change preserves original identity and start';
 await send('Change routine: '+routine+' to every Monday and Wednesday');await df('Task title').waitFor();assert.equal(await df('Task title').inputValue(),routine);assert.equal(await df('Schedule time').inputValue(),'');
 for(const day of ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'])assert.equal(await dialog.getByRole('checkbox',{name:day,exact:true}).getAttribute('aria-checked'),String(['Monday','Wednesday'].includes(day)));
 assert.equal(creation.length,3);await snap('routine-change-review');await db('Save changes').tap();await dialog.waitFor({state:'hidden'});await page.getByText(/saved the reviewed future routine/).last().waitFor();assert.equal(creation.length,4);const series=creation[3].p_review;assert.equal(series.series.title,routine);assert.equal(series.series.start,'2027-01-03');assert.deepEqual(series.series.days,[1,7]);assert.deepEqual(series.days,[1,3]);assert.equal(series.clock,null);assert.equal(creation[3].expected_owner,owner);await ready();
 step='unquoted lexical one-off reference and move open normal exact editor';
 await send('Edit task: '+ordinary);await ef('Task title').waitFor();assert.equal(await ef('Task title').inputValue(),ordinary);assert.equal(await ef('Task date').inputValue(),'2026-12-24');assert.equal(await ef('Schedule time').inputValue(),'09:00');assert.equal(moves.at(-1).p_title,ordinary);await snap('task-review');assert.equal(edits.length,0);await closeEdit();
 await send('Move '+ordinary);await ef('Task title').waitFor();assert.equal(await ef('Task title').inputValue(),ordinary);assert.equal(edits.length,0);await closeEdit();
 step='quoted exact lookup today and reviewed status';
 await send('Find task: "'+literal+'" today');await lookup.getByText('Pending · One-off',{exact:true}).waitFor();await lookup.getByText('15:00 · 20 min',{exact:true}).waitFor();assert.equal(lookups.at(-1).p_title,literal);await snap('literal-read');await b('Close task lookup').tap();
 const prior=await page.getByTestId('chat-message-x').count();await send('Mark task "'+literal+' done');await page.waitForFunction(n=>document.querySelectorAll('[data-testid="chat-message-x"]').length>n,prior);assert.equal(await status.count(),0);assert.equal(statusWrites.length,0);
 await send('Mark task "'+literal+'" done');await status.getByRole('heading',{name:'Review task completion',exact:true}).waitFor();await status.getByText(literal,{exact:true}).first().waitFor();assert.equal(statusWrites.length,0);await snap('status-review');await status.getByRole('button',{name:'Confirm completion',exact:true}).tap();await status.waitFor({state:'hidden'});await page.getByText(/is marked done|is checked off|shows .* as finished|is done/).last().waitFor();assert.equal(statusWrites.length,1);assert.equal(statusWrites[0].action,'complete_occurrence');
 await ready();await send('Find task: "'+literal+'" today');await lookup.getByText('Checked off · One-off',{exact:true}).waitFor();await b('Close task lookup').tap();
 await send('Undo completion of "'+literal+'"');await status.getByRole('button',{name:'Confirm undo',exact:true}).waitFor();await status.getByRole('button',{name:'Confirm undo',exact:true}).tap();await status.waitFor({state:'hidden'});assert.equal(statusWrites.length,2);assert.equal(statusWrites[1].action,'uncomplete_occurrence');assert.equal(statusWrites[0].body.p_occurrence_id,statusWrites[1].body.p_occurrence_id);await ready();await send('Find task: "'+literal+'" today');await lookup.getByText('Pending · One-off',{exact:true}).waitFor();await b('Close task lookup').tap();
 step='quoted rename and move use actual reviewed source not embedded clock';
 await send('Rename task "'+literal+'" to "'+renamed+'"');await ef('Task title').waitFor();assert.equal(await ef('Task title').inputValue(),renamed);assert.equal(await ef('Schedule time').inputValue(),'15:00');assert.equal(edits.length,0);await eb('Save reviewed changes').tap();await editor.waitFor({state:'hidden'});await page.getByText(/“Friday notes at 7” is saved/).waitFor();assert.equal(edits.length,1);assert.equal(edits[0].p_change.title,renamed);assert.equal(edits[0].p_source.id,statusWrites[0].body.p_occurrence_id);await ready();
 await send('Move "'+renamed+'" to tomorrow at 6 pm');await ef('Task title').waitFor();assert.equal(await ef('Task title').inputValue(),renamed);assert.equal(await ef('Task date').inputValue(),'2026-12-24');assert.equal(await ef('Schedule time').inputValue(),'18:00');await snap('move-review');assert.equal(edits.length,1);await eb('Save reviewed changes').tap();await editor.waitFor({state:'hidden'});assert.equal(edits.length,2);assert.equal(edits[1].p_change.title,renamed);assert.equal(edits[1].p_change.day,'2026-12-24');assert.equal(edits[1].p_change.clock,'18:00');assert.equal(edits[1].p_source.id,edits[0].p_source.id);await ready();
 step='malformed/conditional/relative title input leaves exact saved tasks untouched';
 for(const cmd of ['Edit routine: Cedar next Monday review','Edit task: Cedar weekly report if free','Edit task: "Cedar weekly report','Move Cedar weekly report to next Friday at 6 pm','Move "Friday notes at 7 to tomorrow at 6 pm']){
  const n=await page.getByTestId('chat-message-x').count(),m=moves.length;await send(cmd);await page.waitForFunction(n=>document.querySelectorAll('[data-testid="chat-message-x"]').length>n,n);assert.equal(await dialog.count(),0);assert.equal(await editor.count(),0);assert.equal(await status.count(),0);assert.equal(moves.length,m);
 }
 step='actual cold Agenda readback';
 await b('Agenda').tap();await page.getByRole('tab',{name:'Coming up',exact:true}).tap();await t(renamed).waitFor();await t('18:00').first().waitFor();await t(ordinary).waitFor();assert.equal(await t(literal).count(),0);await page.reload();await page.getByRole('tab',{name:'Coming up',exact:true}).tap();await t(renamed).waitFor();await t(ordinary).waitFor();await t('0 Coins').waitFor();await snap('saved-agenda');
 await page.getByRole('tab',{name:'Routines',exact:true}).tap();await t(routine).waitFor();await t('Mon · Wed · No time set').waitFor();
 step='ordinary exact routine stop review preserves revised series when canceled';await b('Stop routine '+routine).tap();const stop=page.getByTestId('routine-stop-review');await stop.getByText(routine,{exact:true}).waitFor();await b('Keep routine').tap();await stop.waitFor({state:'hidden'});await t(routine).waitFor();
 if(w===430){step='owner isolation';await b('← Home').tap();await b('Settings').tap();await b('Sign out').tap();await login('agenda@example.invalid','Agenda Birch');await send('Find task: "'+renamed+'"');await lookup.getByText(/No saved entry with that exact name/).waitFor();assert.notEqual(lookups.at(-1).expected_owner,owner);}
 assert.equal(creation.length,4);assert.equal(edits.length,2);assert.equal(statusWrites.length,2);assert.deepEqual(other,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS '+w+' genuine authored exact named references, literal read/status/undo/rename/move, refusal and cold Agenda/owner.');
}catch(e){console.error('FAILED '+step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-4000),JSON.stringify({creation,edits,statusWrites,lookups,moves,other,errors,external}));await snap('failure').catch(()=>{});throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
