const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-task-file';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
const filename='fictional-private-task-list.md',first='Draft student worksheet',second='Review network notes',skip='Fictional unselected outline',unsent='Keep my own unsent thought';
const source='Add tasks:\n'+first+' tomorrow for 25 minutes | important | effort: 4\n'+second+' on Friday for an hour\n'+skip;
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();let step='login';
 const errors=[],external=[],writes=[],requests=[];
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),picker=page.getByTestId('task-list-file-picker'),panel=page.getByTestId('chat-task-batch');
 await page.clock.install({time:clock});
 await page.addInitScript(()=>{window.__taskFileReads=0;const read=File.prototype.arrayBuffer;File.prototype.arrayBuffer=function(...args){window.__taskFileReads++;return read.apply(this,args);};});
 page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
  const payload=req.postData();if(payload)requests.push(payload);
  if(/\/rpc\/(create_task|save_reviewed_task_creation|create_chat_task_batch|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|delete_task)/.test(u.pathname)||['PATCH','DELETE'].includes(req.method())||u.pathname.includes('/functions/v1/'))writes.push({path:u.pathname,body:req.postDataJSON()});return route.continue();});
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();await b('Chat with X').tap();await f('Message X').waitFor();};
 const open=async()=>{await b('Quick actions').tap();await f('Search X actions').fill('import task list');const action=page.getByTestId('chat-action-results').getByRole('button',{name:'Import a task list',exact:true});await action.waitFor();await action.tap();await picker.waitFor();};
 const choose=async(name,type,buffer)=>{const waiting=page.waitForEvent('filechooser');await b('Choose task list file').tap();await (await waiting).setFiles({name,mimeType:type,buffer:Buffer.isBuffer(buffer)?buffer:Buffer.from(buffer)});};
 const good=async()=>{await choose(filename,'text/markdown',source);await picker.getByText('3 valid tasks · no reminder or completion set.',{exact:true}).waitFor();};
 const stored=()=>page.evaluate(()=>Object.entries(localStorage).filter(([k])=>k.includes('device-chat-history')||k.includes('task-review')||k.includes('chat-task-batch')).map(([k,v])=>[k,v]));
 try{
  await page.goto(site);await login('agenda@example.invalid','Agenda Birch');
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
  await b('Chat history').tap();await t('History is off').waitFor();await b('Keep future messages').tap();await t('History is on · Saved on this device').waitFor();await b('Back to chat').tap();
  await f('Message X').fill(unsent);
  step='invalid or discarded file never changes saved account or draft';await open();
  assert.equal(await f('Message X').inputValue(),unsent);assert(!await b('Send message').isEnabled());assert.equal(await page.getByTestId('chat-empty-welcome').count(),0);assert.equal(await b('I have 25 minutes free').count(),0);
  await choose('unsupported.pdf','application/pdf','Invalid');await picker.getByText('Choose one plain-text .txt or .md file.',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>window.__taskFileReads),0);
  await choose('ambiguous.txt','text/plain','Add tasks: Valid tomorrow; Meet every Friday');await picker.getByText(/No tasks were added/).waitFor();assert.equal(await panel.count(),0);assert.deepEqual(writes,[]);
  await good();await page.waitForFunction(()=>{const button=[...document.querySelectorAll('[role="button"]')].find(el=>el.textContent?.trim()==='Review imported tasks'),feed=document.querySelector('[data-testid="chat-conversation-feed"]');if(!button||!feed)return false;const r=button.getBoundingClientRect(),f=feed.getBoundingClientRect();return r.top>=f.top&&r.bottom<=f.bottom&&r.height>=44;},{},{timeout:5000});await page.screenshot({path:out+'/task-file-preview-'+w+'.png'});assert.equal(await panel.count(),0);
  if(w===430){
   step='preview is discarded on a real owner change without leaking file or draft';
   await page.waitForFunction(({owner,unsent})=>{const value=localStorage.getItem('@lifequest/device-chat-history/v1/'+owner);return !!value&&value.includes(unsent);},{owner,unsent});
   await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');
   assert.equal(await picker.count(),0);assert.equal(await f('Message X').inputValue(),'');assert.equal(await t(filename).count(),0);assert.deepEqual(writes,[]);
   await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('agenda@example.invalid','Agenda Birch');
   await page.waitForFunction(value=>document.querySelector('[aria-label="Message X"]')?.value===value,unsent);assert.equal(await picker.count(),0);await open();await good();
  }
  await b('Discard selected file').tap();assert.equal(await picker.getByText(filename,{exact:true}).count(),0);assert.equal(await f('Message X').inputValue(),unsent);assert.deepEqual(writes,[]);
  await b('Close task file review').tap();await picker.waitFor({state:'hidden'});assert.equal(await f('Message X').inputValue(),unsent);
  step='explicit handoff to existing exact row editor';await open();await good();await b('Review imported tasks').tap();await panel.waitFor();await picker.waitFor({state:'hidden'});await panel.getByText('3 of 3 selected',{exact:true}).waitFor();
  assert.equal(await f('Message X').inputValue(),unsent);assert.equal(await page.getByText(filename,{exact:true}).count(),0);
  await b('Go to task review').tap();await page.screenshot({path:out+'/task-file-review-'+w+'.png'});
  await b('Edit task 1').tap();assert.equal(await f('Task 1 title').inputValue(),first);assert.equal(await f('Task 1 date').inputValue(),'2026-12-24');assert.equal(await f('Task 1 minutes').inputValue(),'25');assert.equal(await panel.getByRole('radio',{name:'Task 1 effort 4',exact:true}).getAttribute('aria-checked'),'true');
  assert.equal(await panel.getByRole('checkbox',{name:'Task 1 important',exact:true}).getAttribute('aria-checked'),'true');
  await b('Edit task 2').tap();assert.equal(await f('Task 2 date').inputValue(),'2026-12-25');assert.equal(await f('Task 2 minutes').inputValue(),'60');
  await f('Task 2 minutes').fill('35');await b('Close task editor 2').tap();await panel.getByRole('checkbox',{name:'Include task 3',exact:true}).tap();await panel.getByText('2 of 3 selected',{exact:true}).waitFor();
  assert.deepEqual(writes,[]);assert(!JSON.stringify(await stored()).includes(filename));assert(!JSON.stringify(await stored()).includes(skip));assert(!JSON.stringify(await stored()).includes(first));assert(!requests.some(x=>x.includes(filename)||x.includes(skip)||x.includes(source)));
  step='explicit save uses only selected canonical rows';await b('Add 2 selected tasks').tap();await t('Saved 2 tasks to your Agenda. No reminders set.').waitFor();await panel.waitFor({state:'hidden'});
  assert.equal(writes.length,1,JSON.stringify(writes));assert.equal(writes[0].path,'/rest/v1/rpc/create_chat_task_batch');assert.equal(writes[0].body.p_expected_owner,owner);assert.equal(writes[0].body.p_expected_zone,"UTC");assert.equal(writes[0].body.p_expected_day,"2026-12-23");
  assert.deepEqual(writes[0].body.p_rows,[{title:first,day:'2026-12-24',durationMinutes:25,effort:4,important:true},{title:second,day:'2026-12-25',durationMinutes:35,effort:2,important:false}]);
  assert.equal(await f('Message X').inputValue(),unsent);
  assert(!JSON.stringify(await stored()).includes(filename));assert(!JSON.stringify(await stored()).includes(skip));assert(!requests.some(x=>x.includes(filename)||x.includes(skip)||x.includes(source)));
  await b('Agenda').tap();const agenda=page.getByTestId('agenda-blue-hour-review');await agenda.getByRole('tab',{name:'Coming up',exact:true}).tap();await agenda.getByText(first,{exact:true}).waitFor();await agenda.getByText(second,{exact:true}).waitFor();assert.equal(await agenda.getByText(skip,{exact:true}).count(),0);
  await page.reload();await agenda.getByRole('tab',{name:'Coming up',exact:true}).tap();await agenda.getByText(first,{exact:true}).waitFor();await agenda.getByText(second,{exact:true}).waitFor();await agenda.getByText(first,{exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/task-file-saved-agenda-'+w+'.png'});
  if(w===430){step='another credential account cannot see imported tasks or draft';await b('← Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');assert.equal(await f('Message X').inputValue(),'');await b('Agenda').tap();await agenda.getByRole('tab',{name:'Coming up',exact:true}).tap();assert.equal(await agenda.getByText(first,{exact:true}).count(),0);}
  assert.equal(writes.length,1);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log(w+'px actual credentials: explicit task file choice/review, invalid/discard no write, preserved unsent chat, exact selected save and reload/owner isolation PASS');
 }catch(e){console.error('FAILED',step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-4500));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
