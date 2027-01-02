const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-multi-task-status',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);
fs.mkdirSync(out,{recursive:true});assert(Number.isFinite(+clock));
(async()=>{
 const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference',timezoneId:w===430?'Asia/Karachi':'UTC'}),page=await ctx.newPage();
 const writes=[],checks=[],errors=[],external=[];let step='login';
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),batch=page.getByTestId('chat-task-status-batch'),single=page.getByTestId('chat-task-status-review');
 const btn=(scope,n)=>scope.getByRole('button',{name:n,exact:true});
 const send=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
 const ready=async()=>{await b('Quick actions').tap();await page.getByRole('tab',{name:'Tasks',exact:true}).tap();await b('Find tasks by status or priority').waitFor();await page.waitForFunction(()=>document.querySelector('[aria-label="Find tasks by status or priority"]')?.getAttribute('aria-disabled')!=='true');await b('Close quick actions').tap();};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();await b('Chat with X').tap();await ready();};
 const snap=async n=>{assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:out+'/'+n+'-'+w+'.png'});};
 const open=async n=>{await btn(batch,'Review '+n).waitFor();await btn(batch,'Review '+n).tap();await single.waitFor();assert.equal(await batch.count(),0);};
 const waitConfirmed=async n=>{await batch.getByText(n,{exact:true}).waitFor();};
 const original='Spotlight prepare Grade 10',second='Spotlight submit report',finished='Spotlight finished test',duplicate='Spotlight review notes',missing='Missing exact task';
 try{
  await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.origin===new URL(site).origin)return route.continue();
    if(u.origin!==fixture){external.push(u.origin);return route.abort();}
    const action=u.pathname.split('/rpc/')[1];
    if(action==='review_offline_task_status'){checks.push(req.postDataJSON());if(step==='stale remote check'&&w===390){
      // Simulate a real independently authorized fictional peer changing this
      // exact row before the canonical read-only revision check reaches the server.
      const headers=await req.allHeaders(),source=req.postDataJSON().p_request.source;
      const res=await ctx.request.post(fixture+'/rest/v1/rpc/complete_occurrence',{headers:{Authorization:headers.authorization,apikey:headers.apikey,'Content-Type':'application/json'},data:{p_occurrence_id:source.id,p_client_event_id:'1e113e47-2dc0-41c5-adf0-9ec8ca616ad3'}});
      assert.equal(res.status(),200);
    }}
    else if(action==='complete_occurrence'||action==='uncomplete_occurrence')writes.push({action,body:req.postDataJSON()});
    else if(action&&/(?:create.*task|save_reviewed_task|move.*task|archive.*task|delete.*task|adjust_trust|award|purchase|claim_reward)/.test(action)||['PATCH','DELETE'].includes(req.method()))writes.push({action:u.pathname});
    return route.continue();
  });
  await page.goto(site);await login('agenda@example.invalid','Agenda Birch');
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
  step='explicit natural mixed batch; no write';
  await send('I finished '+original+'; mark task '+finished+' pending; I completed '+duplicate+'; I finished '+missing+'; I finished Spotlight skipped practice');
  await batch.getByRole('heading',{name:'Review your task updates',exact:true}).waitFor();
  await batch.getByText('0 of 5 individually confirmed',{exact:true}).waitFor();
  await batch.getByText('1–3 of 5',{exact:true}).waitFor();await btn(batch,'Next task updates').tap();await batch.getByText('4–5 of 5',{exact:true}).waitFor();assert.equal(await batch.getByText('No matching open entry today',{exact:true}).count(),2);await snap('missing');await btn(batch,'Previous task updates').tap();
  await batch.getByText('2 matching entries · choose one',{exact:true}).waitFor();assert.equal(writes.length,0);assert.equal(checks.length,0);
  await batch.getByRole('heading',{name:'Review your task updates'}).scrollIntoViewIfNeeded();await snap('batch');
  for(const name of ['Review '+original,'Review '+finished,'Review '+duplicate,'Next task updates','Close task updates']){const target=btn(batch,name);await target.scrollIntoViewIfNeeded();const box=await target.boundingBox();assert(box&&box.height>=44&&box.width>=44&&box.x>=0&&box.x+box.width<=w,JSON.stringify(box));}
  step='duplicate selection requires explicit row and cancel';
  await open(duplicate);assert.equal(await single.getByRole('radio').count(),2);assert.equal(await btn(single,'Confirm completion').isEnabled(),false);
  await single.getByRole('radio',{name:'Task choice 2: '+duplicate,exact:true}).tap();assert.equal(await btn(single,'Confirm completion').isEnabled(),true);await snap('duplicate');
  await btn(single,'Keep unchanged').tap();await batch.waitFor();assert.equal(writes.length,0);
  step='bare yes never confirms';
  await send('yes');await page.getByText(/Saying yes won’t mark another task/).last().waitFor();assert.equal(writes.length,0);
  step='exact first completion and canonical receipt';await open(original);await snap('first');
  await btn(single,'Confirm completion').tap();await waitConfirmed('1 of 5 individually confirmed');
  assert.equal(writes.length,1);assert.equal(writes[0].action,'complete_occurrence');assert.equal(checks[0].p_mode,'check');assert.equal(checks[0].p_request.owner_id,owner);assert.equal(checks[0].p_request.source.title,original);assert.equal(writes[0].body.p_occurrence_id,checks[0].p_request.source.id);
  step='exact undo on a distinct original entry';await open(finished);await btn(single,'Confirm undo').tap();await waitConfirmed('2 of 5 individually confirmed');
  assert.equal(writes.length,2);assert.equal(writes[1].action,'uncomplete_occurrence');assert.equal(checks[1].p_request.source.title,finished);assert.notEqual(writes[0].body.p_occurrence_id,writes[1].body.p_occurrence_id);assert.equal(await batch.getByText('Change confirmed',{exact:true}).count(),2);
  if(w===430){
    step='exact duplicate confirmation and identity';await open(duplicate);await single.getByRole('radio',{name:'Task choice 2: '+duplicate,exact:true}).tap();
    await btn(single,'Confirm completion').tap();await waitConfirmed('3 of 5 individually confirmed');
    await batch.getByText('Change confirmed · entry 2',{exact:true}).waitFor();assert.equal(writes.length,3);assert.equal(checks[2].p_request.source.title,duplicate);assert.equal(writes[2].body.p_occurrence_id,checks[2].p_request.source.id);assert.notEqual(writes[2].body.p_occurrence_id,writes[0].body.p_occurrence_id);assert.notEqual(writes[2].body.p_occurrence_id,writes[1].body.p_occurrence_id);
  }
  await snap('confirmed');await btn(batch,'Close task updates').tap();await batch.waitFor({state:'hidden'});
  step='quoted list separates exact names, already state and remaining task';await ready();await send('I finished "'+original+'" and "'+second+'"');
  await batch.getByText('Already done',{exact:true}).waitFor();await open(second);
  if(w===390){
    step='stale remote check';await btn(single,'Confirm completion').tap();await page.getByText(/That saved task changed or could not be checked/).last().waitFor();assert.equal(writes.length,2);assert.equal(await batch.count(),0);await snap('stale');
  }else{
    await btn(single,'Keep unchanged').tap();await btn(batch,'Close task updates').tap();
  }
  step='ambiguous contradictory and broad commands refuse';await send('I finished '+original+'; mark task '+original+' pending');await page.getByText(/Tell me two to six distinct Agenda tasks/).last().waitFor();
  const repliesBefore=await page.getByText(/Tell me two to six distinct Agenda tasks/).count();
  await send('I finished project Private project never repeat; I finished '+second);await page.waitForFunction(n=>Array.from(document.querySelectorAll('[data-testid="chat-message-x"]')).filter(row=>row.innerText.includes('Tell me two to six distinct Agenda tasks')).length>n,repliesBefore);
  assert.equal(await page.getByText(/Private project never repeat/).count(),0);await page.getByText('Review multiple task updates',{exact:true}).last().waitFor();
  await send('I finished '+second+'; mark all tasks done');await page.getByText(/Tell me two to six distinct Agenda tasks/).last().waitFor();assert.equal(await batch.count(),0);assert.equal(writes.length,w===430?3:2);
  step='cold readback';await b('Agenda').tap();await page.reload();await page.getByRole('tab',{name:'Today',exact:true}).waitFor();
  const checked=page.getByRole('checkbox',{name:new RegExp(original)}),undo=page.getByRole('checkbox',{name:new RegExp(finished)});await checked.waitFor();assert.equal(await checked.getAttribute('aria-checked'),'true');assert.equal(await undo.getAttribute('aria-checked'),'false');
  if(w===430){const dup=page.getByRole('checkbox',{name:new RegExp(duplicate)});assert.equal(await dup.count(),2);assert.equal((await dup.evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-checked')))).filter(value=>value==='true').length,1);}
  await t('0 Coins').waitFor();await snap('agenda');
  if(w===430){step='other owner';await b('← Home').tap();await b('Settings').tap();await b('Sign out').tap();await login('returning@example.invalid','Returning River');await send('I finished '+original+'; I finished '+second);await batch.waitFor();assert.equal(await batch.getByText('No matching open entry today',{exact:true}).count(),2);assert.equal(await btn(batch,'Review '+original).count(),0);await btn(batch,'Close task updates').tap();}
  assert.equal(writes.length,w===430?3:2);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS '+w+' exact multiple status report, individual review, canonical receipts, cancel/missing/duplicate/owner guards');
 }catch(err){console.error(step,err);await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});process.exitCode=1;}
 finally{await browser.close();}
})();
