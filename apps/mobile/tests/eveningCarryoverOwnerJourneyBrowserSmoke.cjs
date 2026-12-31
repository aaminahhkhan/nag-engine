const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-evening-owner';
const width=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),height=width===320?700:width===430?900:844,fixture='http://127.0.0.1:18765';
const fixed=process.env.LIFEQUEST_QA_FIXED_NOW;if(!fixed)throw Error('Set explicit fixture clock');
const base=new Date(fixed),day=base.toISOString().slice(0,10),tomorrow=new Date(Date.parse(day+'T00:00:00Z')+86400000).toISOString().slice(0,10);
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,timezoneId:'UTC',reducedMotion:width===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const errors=[],external=[],writes=[],historyReads=[];let owner,stage='signin';
 const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),review=page.getByTestId('daily-review'),carry=review.getByTestId('evening-carryover'),editor=page.getByTestId('reviewed-one-off-editor');
 const auth=()=>page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))?.[1]||'null'));
 const rows=async(table,date)=>{const s=await auth(),u=new URL(fixture+'/rest/v1/'+table);u.searchParams.set('user_id','eq.'+owner);if(date)u.searchParams.set('occurrence_date','eq.'+date);const r=await fetch(u,{headers:{apikey:'local-signed-in-fixture-only',Authorization:'Bearer '+s.access_token}});assert(r.ok,table+' '+r.status);return r.json();};
 const assertReflectionFirst=async(name)=>{
  const note=f('Private check-in note'),energy=review.getByRole('radio',{name:'Energy low',exact:true}),save=b('Save private check-in');
  await note.waitFor();await save.waitFor();
  const n=await note.boundingBox(),e=await energy.boundingBox(),s=await save.boundingBox(),focus=await review.getByTestId('daily-review-focus').boundingBox();
  assert(n&&e&&s&&focus&&e.height>=44&&e.y>=0&&e.y+e.height<n.y&&n.y+n.height<s.y&&focus.y>=n.y+n.height,'Reflection controls must be fully visible above the fixed Save, before optional planning');
  for(const value of ['steady','high','unspecified']){
    const target=await review.getByRole('radio',{name:'Energy '+value,exact:true}).boundingBox();
    assert(target&&target.height>=44&&target.width>=44&&Math.abs(target.y-e.y)<1&&Math.abs(target.width-e.width)<1,'The four energy choices form one balanced touch-safe row');
  }
  assert(await note.evaluate(el=>{const r=el.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===el;}),'The note must be reachable without scrolling or tapping through a footer');
  await shot(name);
 };
 const snap=()=>page.evaluate(k=>localStorage.getItem(k),'@lifequest/day-reviews/v1/'+owner);
 const shot=async name=>{stage=name;assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/'+name+'-'+width+'.png'});};
 try{
  page.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===new URL(site).origin)return r.continue();if(u.origin!==fixture){external.push(u.origin);return r.abort();}const action=u.pathname.split('/').at(-1);if(action==='recovery_day_snapshot')historyReads.push(r.request().postDataJSON());if(/^(save_reviewed_one_off_edit|complete_occurrence|uncomplete_occurrence|create_task|create_chat_task_batch|save_reviewed_task_creation|x_rewards_action)$/.test(action))writes.push({action,body:r.request().postDataJSON()});return r.continue();});
  await page.clock.install({time:base});await page.goto(site);await f('Email').fill('returning@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Returning River').waitFor();owner=(await auth()).user.id;
  const originalTasks=await rows('tasks'),original=(await rows('task_occurrences',day)).find(r=>r.task_id===originalTasks[0].id);assert(original&&original.status==='pending');assert.equal(originalTasks.length,1);
  await b('Chat with X').tap();await f('Message X').fill('Morning check-in');await b('Send message').tap();await review.getByRole('heading',{name:'Morning check-in'}).waitFor();await assertReflectionFirst('00-morning-reflection-first');
  await review.getByRole('textbox',{name:'Private check-in note'}).fill('Keep the morning draft');await review.getByRole('radio',{name:'Energy low'}).tap();
  assert.equal(historyReads.length,0);await b('Review yesterday in Day history').tap();
  await t('Saved Agenda history').waitFor();assert.equal(historyReads.length,1);assert.equal(historyReads[0].expected_owner,owner);assert.equal(historyReads[0].requested_day,new Date(Date.parse(day+'T00:00:00Z')-86400000).toISOString().slice(0,10));await shot('00-morning-history');
  await b('← Chat').tap();assert.equal(await review.getByRole('textbox',{name:'Private check-in note'}).inputValue(),'Keep the morning draft');assert.equal(await snap(),null);
  await b('Close check-in').tap();await b('Discard changes and close').tap();
  await f('Message X').fill('Wrap up my day');await b('Send message').tap();await review.getByRole('heading',{name:'Evening wrap-up'}).waitFor();await assertReflectionFirst('00-evening-reflection-first');
  await review.getByRole('textbox',{name:'Private check-in note'}).fill('Leave some time for rest');await review.getByRole('radio',{name:'Energy low'}).tap();
  const timeline=page.getByTestId('agenda-timeline'),tomorrowLabel=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(tomorrow+'T00:00:00Z'));
  await b('Open tomorrow’s saved Agenda').tap();await timeline.getByRole('heading',{name:'Agenda for '+tomorrowLabel,exact:true}).waitFor();
  await timeline.getByRole('heading',{name:'No saved Agenda entries on this date',exact:true}).waitFor();
  assert.equal(await timeline.getByRole('checkbox').count(),0);assert.deepEqual(await rows('tasks'),originalTasks);assert.equal(await snap(),null);
  await shot('00-tomorrow-plan-empty');await b('← Chat').tap();assert.equal(await review.getByRole('textbox',{name:'Private check-in note'}).inputValue(),'Leave some time for rest');assert.equal(await review.getByRole('radio',{name:'Energy low'}).getAttribute('aria-checked'),'true');
  await b('Save private check-in').tap();await t('Check-in saved on this device.').waitFor();const before=await snap();assert(JSON.parse(before)[0].counts.pending===1);
  await b('Review unfinished tasks').tap();const action=carry.getByRole('button',{name:/Review tomorrow: River private task/});await action.waitFor();await action.scrollIntoViewIfNeeded();await shot('01-evening-carryover');
  await action.tap();await editor.getByRole('textbox',{name:'Task title'}).waitFor();assert.equal(await editor.getByRole('textbox',{name:'Task date'}).inputValue(),tomorrow);assert.equal(await editor.getByRole('textbox',{name:'Schedule time'}).inputValue(),'');assert.deepEqual(await rows('tasks'),originalTasks);assert.deepEqual(await snap(),before);await shot('02-reviewed-tomorrow');
  await editor.getByRole('button',{name:'Close',exact:true}).tap();await editor.waitFor({state:'hidden'});assert.equal(writes.filter(x=>x.action==='save_reviewed_one_off_edit').length,0);
  await action.tap();await editor.getByRole('textbox',{name:'Task title'}).waitFor();await editor.getByRole('button',{name:'Save reviewed changes',exact:true}).tap();await editor.waitFor({state:'hidden'});
  await carry.getByText('No unfinished one-offs to move today.',{exact:true}).waitFor();
  await review.getByText('Saved check-in is unchanged. Your current counts have changed; updating is optional.',{exact:true}).waitFor();assert.equal(await snap(),before);
  const after=await rows('tasks'),newRow=(await rows('task_occurrences',tomorrow)).find(r=>r.task_id===original.task_id);assert.equal(after.length,1);assert.equal(after[0].id,originalTasks[0].id);assert.equal(newRow.id,original.id);assert.equal(newRow.status,'pending');assert.equal(newRow.scheduled_at,null);assert.equal(newRow.xp_awarded,original.xp_awarded);assert.equal(newRow.coins_awarded,original.coins_awarded);assert.equal((await rows('task_occurrences',day)).some(r=>r.id===original.id),false);
  const edit=writes.filter(x=>x.action==='save_reviewed_one_off_edit');assert.equal(edit.length,1);assert.equal(edit[0].body.p_source.id,original.id);assert.equal(edit[0].body.p_change.day,tomorrow);assert.equal(edit[0].body.p_change.clock,null);assert.equal(writes.filter(x=>/complete_occurrence|create_task|create_chat_task_batch|save_reviewed_task_creation/.test(x.action)).length,0);
  await shot('03-saved-review-updated-counts');await b('Open tomorrow’s saved Agenda').tap();await timeline.getByRole('heading',{name:'Agenda for '+tomorrowLabel,exact:true}).waitFor();
  await timeline.getByRole('button',{name:/Open River private task/}).waitFor();assert.equal(await timeline.getByRole('checkbox').count(),0);await shot('03-tomorrow-saved-move');await b('← Chat').tap();assert.equal(await snap(),before);
  await page.reload();await f('Message X').waitFor();await f('Message X').fill('Wrap up my day');await b('Send message').tap();await review.getByText('Saved check-in is unchanged. Your current counts have changed; updating is optional.',{exact:true}).waitFor();assert.equal(await snap(),before);await b('Review unfinished tasks').tap();await carry.getByText('No unfinished one-offs to move today.',{exact:true}).waitFor();assert.equal((await rows('task_occurrences',tomorrow)).find(r=>r.id===original.id).status,'pending');assert.equal(writes.filter(x=>x.action==='save_reviewed_one_off_edit').length,1);await shot('04-restart-unchanged');assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('EVENING OWNER JOURNEY PASS '+width+': cancel, exact saved move, no extra task or reward and unchanged private snapshot');
 }catch(e){console.error(stage,await page.locator('body').innerText().catch(()=>''),JSON.stringify({errors,external,writes}));await page.screenshot({path:out+'/failure-'+width+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
