const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-chat-routine-stop',baseline=process.env.LIFEQUEST_QA_BEFORE==='1';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference',timezoneId:w===430?'Asia/Karachi':'UTC'}),page=await ctx.newPage();
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),dialog=page.getByRole('dialog'),db=n=>dialog.getByRole('button',{name:n,exact:true}),df=n=>dialog.getByRole('textbox',{name:n,exact:true}),review=page.getByTestId('routine-stop-review'),choices=page.getByTestId('chat-routine-review'),lookup=page.getByTestId('chat-saved-task-lookup'),writes=[],receipts=[],creations=[],completions=[],other=[],errors=[],external=[];
let step='sign in',foreignRead=false,lost=w===390&&!baseline;
const send=async msg=>{await f('Message X').waitFor();await f('Message X').fill(msg);await b('Send message').tap();};
const ready=async()=>{await b('Quick actions').tap();await page.getByRole('tab',{name:'Tasks',exact:true}).tap();await b('Draft timed task').waitFor();await page.waitForFunction(()=>document.querySelector('[aria-label="Draft timed task"]')?.getAttribute('aria-disabled')!=='true');await b('Close quick actions').tap();};
const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();await b('Chat with X').tap();await ready();};
const author=async(msg,title)=>{await send(msg);await df('Task title').waitFor();assert.equal(await df('Task title').inputValue(),title);await db('Add task').tap();await dialog.waitFor({state:'hidden'});await page.getByText('Saved “'+title+'”',{exact:false}).last().waitFor();await ready();};
const snap=async(n)=>{assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:out+'/'+n+'-'+w+'.png'});};
const title='Cedar weekend review';
const choose=async(duration)=>{const option=choices.getByRole('radio').filter({hasText:duration+' min'});assert.equal(await option.count(),1);await option.tap();await b('Review selected routine').tap();};
try{
 await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',async route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
  if(req.method()==='GET'&&u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('select')?.includes('user_id')&&u.searchParams.get('kind')==='eq.routine'&&foreignRead){
   foreignRead=false;const res=await route.fetch();const rows=await res.json();return route.fulfill({response:res,json:rows.map(row=>({...row,user_id:'00000000-0000-4000-8000-000000000099'}))});
  }
  const a=u.pathname.split('/rpc/')[1];
  if(a==='stop_reviewed_routine'){writes.push(req.postDataJSON());const response=await route.fetch();const data=await response.json();receipts.push(data);
   if(lost&&data.outcome==='stopped'){lost=false;return route.fulfill({status:503,json:{message:'isolated lost response after commit'}});}
   return route.fulfill({response});}
  if(a==='save_reviewed_task_creation')creations.push(req.postDataJSON());
  else if(a==='complete_occurrence'||a==='uncomplete_occurrence')completions.push({action:a,body:req.postDataJSON()});
  else if(a&&/(?:create.*task|move.*task|delete.*task|adjust_trust|award|purchase|claim_reward|save_reviewed_one_off_edit)/.test(a)||['PATCH','DELETE'].includes(req.method()))other.push(u.pathname);
  return route.continue();});
 await page.goto(site);await login('agenda@example.invalid','Agenda Birch');
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
 step='authored genuine named routine';
 await author('Add routine: '+title+' every day for 15 minutes',title);
 if(baseline){
  const n=await page.getByTestId('chat-message-x').count();await send('Stop routine: '+title);await page.waitForFunction(n=>document.querySelectorAll('[data-testid="chat-message-x"]').length>n,n);assert.equal(await review.count(),0);assert.equal(await choices.count(),0);assert.equal(writes.length,0);await snap('baseline');
  await b('Agenda').tap();await page.getByRole('tab',{name:'Coming up',exact:true}).tap();await page.getByRole('tab',{name:'Routines',exact:true}).tap();await b('Stop routine '+title).tap();await review.getByText(title,{exact:true}).waitFor();await b('Keep routine').tap();await review.waitFor({state:'hidden'});assert.equal(writes.length,0);assert.equal(await t(title).count(),1);console.log('BASELINE: actual authored routine, X stop missing; ordinary exact Agenda review/cancel exists.');return;
 }
 step='explicit stop opens exact ordinary review without write';
 await b('Quick actions').tap();await page.getByRole('tab',{name:'Tasks',exact:true}).tap();await b('Review routine stop').tap();assert.equal(await f('Message X').inputValue(),'Stop routine: ');assert.equal(writes.length,0);
 await send('Stop routine: '+title);await review.getByText(title,{exact:true}).waitFor();await review.getByText(/including today if pending/).waitFor();assert.equal(writes.length,0);await b('Stop routine').scrollIntoViewIfNeeded();const touch=await b('Stop routine').boundingBox();assert(touch&&touch.height>=44&&touch.width>=44&&touch.x>=0&&touch.x+touch.width<=w);await snap('single-review');await b('Keep routine').tap();await review.waitFor({state:'hidden'});assert.equal(writes.length,0);await b('← Chat').tap();await ready();
 step='today completion will remain after stop';
 await send('Mark task "'+title+'" done');const status=page.getByTestId('chat-task-status-review');await status.getByRole('button',{name:'Confirm completion',exact:true}).waitFor();await status.getByRole('button',{name:'Confirm completion',exact:true}).tap();await status.waitFor({state:'hidden'});assert.equal(completions.length,1);await ready();
 step='author same name with distinct start/effort/duration; exact chooser required';
 await author('Add routine: '+title+' every Sunday and Monday starting on January 3, 2027 for 25 minutes | effort: 3',title);
 await send('Stop routine: '+title);await choices.getByRole('radio').first().waitFor();assert.equal(await choices.getByRole('radio').count(),2);assert.equal(await review.count(),0);assert.equal(writes.length,0);await snap('duplicate-choice');
 await send('yes');await page.getByText(/Choose or close the routine review/).last().waitFor();assert.equal(writes.length,0);
 if(w===390){step='foreign exact read refuses before handoff';foreignRead=true;await choose(15);await page.getByText(/couldn’t verify that routine/).last().waitFor();assert.equal(await review.count(),0);assert.equal(writes.length,0);await send('Stop routine: '+title);await choices.getByRole('radio').first().waitFor();}
 step='selected exact series review and explicit confirm';
 await choose(15);await review.getByText(title,{exact:true}).waitFor();await review.getByText(/15 min per session · Effort 2\/5/).waitFor();assert.equal(writes.length,0);await snap('selected-review');
 await b('Stop routine').tap();
 if(w===390){await review.getByText(/stop result could not be confirmed/).waitFor();assert.equal(writes.length,1);assert.equal(receipts[0].outcome,'stopped');await b('Stop routine').tap();}
 await review.waitFor({state:'hidden'});await t(title).waitFor();assert.equal(await t(title).count(),1);await t('25 min · Effort 3/5').waitFor();assert.equal(writes.length,w===390?2:1);assert.equal(receipts[0].outcome,'stopped');assert(receipts[0].pending_removed>0);if(w===390)assert.deepEqual(writes[1],writes[0]);
 assert.equal(writes[0].expected_owner,owner);assert.equal(writes[0].expected_today,'2026-12-23');assert.equal(writes[0].p_source.title,title);assert.equal(writes[0].p_source.duration,15);assert.equal(writes[0].p_source.start,'2026-12-23');await snap('remaining-routine');
 step='X receives only the confirmed exact stop receipt';await b('← Chat').tap();const done=t('Stopped “'+title+'”. Completed and closed history stays.');await done.waitFor();assert.equal(await done.count(),1);await snap('chat-receipt');await b('Home').tap();await b('Agenda').tap();
 step='cold route no reopening or accidental second stop';
 await page.reload();await page.getByRole('tab',{name:'Coming up',exact:true}).tap();await page.getByRole('tab',{name:'Routines',exact:true}).tap();await t(title).waitFor();assert.equal(await review.count(),0);assert.equal(await t(title).count(),1);await t('25 min · Effort 3/5').waitFor();await b('← Home').tap();await t('0 Coins').waitFor();await b('Chat with X').tap();await ready();
 step='vague or partial stop commands never open review';
 for(const msg of ['Stop routine','Stop routine: all routines','Stop routine: '+title+' today','Stop routine: '+title+' if I am tired','I am tired']){
  const n=await page.getByTestId('chat-message-x').count();await send(msg);await page.waitForFunction(n=>document.querySelectorAll('[data-testid="chat-message-x"]').length>n,n);assert.equal(await review.count(),0);assert.equal(await choices.count(),0);
 }
 if(w===430){step='real completed record remains in archived history on next profile date';
  await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();
  const rr=await fetch(fixture+'/qa/advance-calendar',{method:'POST',headers:{apikey:'local-signed-in-fixture-only','Content-Type':'application/json','X-LifeQuest-QA-Control':'local-fixture-clock'},body:JSON.stringify({expected_now:clock.toISOString().replace('.000Z','+00:00'),seconds:86400})});assert.equal(rr.status,200,await rr.clone().text());await page.clock.fastForward(86400000);await page.reload();await b('Sign in').waitFor();await login('agenda@example.invalid','Agenda Birch');
  await send('Find task: "'+title+'" yesterday');await lookup.getByText('Checked off · Routine · Archived',{exact:true}).waitFor();await snap('retained-history');await b('Close task lookup').tap();
  step='actual archived authored routine opens separate stopped history';await send('Stopped routine history: '+title+' | 7 days');
  const stopped=page.getByTestId('routine-overview');await stopped.getByRole('heading',{name:'Stopped routine history'}).waitFor();await stopped.getByText('Showing 1–1 of 1 stopped routines',{exact:true}).waitFor();
  const record=stopped.getByTestId('routine-overview-series-'+writes[0].p_source.id);await record.getByText('1 checked',{exact:true}).waitFor();await record.getByText('6 no record',{exact:true}).waitFor();
  await record.getByRole('button',{name:/^Open history for /}).tap();const stoppedDetail=page.getByTestId('routine-history-screen');await stoppedDetail.getByTestId('routine-history-summary').waitFor();await stoppedDetail.getByTestId('routine-history-date-2026-12-23').tap();await stoppedDetail.getByText('Original: Checked',{exact:true}).waitFor();assert.equal(await stoppedDetail.getByRole('tab',{name:'Upcoming routine dates'}).count(),0);
  await snap('retained-stopped-detail');await b('Back to stopped routine overview').tap();await record.waitFor();await b('Back to Chat').tap();
  step='distinct actual credential cannot stop prior series';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await login('returning@example.invalid','Returning River');await send('Stop routine: '+title);await page.getByText(/couldn’t find an active routine with that exact name/).last().waitFor();assert.equal(await review.count(),0);assert.equal(await choices.count(),0);
 }
 assert.equal(creations.length,2);assert.equal(completions.length,1);assert.equal(writes.length,w===390?2:1);assert.deepEqual(other,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS '+w+' actual X stop handoff/cancel, duplicate selection, exact stop/readback, safe retry, completion/history and owner scope.');
}catch(e){console.error('FAILED '+step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-4000),JSON.stringify({writes,receipts,creations,completions,other,errors,external}));await snap('failure').catch(()=>{});throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
