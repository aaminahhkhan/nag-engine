const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===360?780:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-general-task-record';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
const date=n=>new Date(+clock+n*86400000).toISOString().slice(0,10),fmt=d=>new Date(d+'T00:00:00Z').toLocaleDateString('en-GB',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},timezoneId:'Asia/Karachi',isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),results=page.getByTestId('agenda-saved-task-results'),lookup=page.getByTestId('chat-saved-task-lookup'),record=page.getByTestId('agenda-saved-task-finder');
const errors=[],external=[],writes=[],queries=[],exact=[],details=[];let lastRows=[],tamper=false,changed=false,hold=false,release=null,owner='',stage='login';
page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:clock});
await ctx.route('**/*',async route=>{
 const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
 if(/\/rpc\/(?:agenda_saved_task_search|chat_saved_task_lookup)$/.test(u.pathname)){
   const q=req.postDataJSON();queries.push(q);const response=await route.fetch(),data=await response.json();if(Array.isArray(data.rows))lastRows=data.rows;return route.fulfill({response,json:data});
 }
 const sel=u.searchParams.get('select'),id=u.searchParams.get('id'),account=u.searchParams.get('user_id');
 if(sel==='id,user_id,title,kind,archived_at'||sel==='id,user_id,task_id,occurrence_date,status'){
   exact.push({id,account,kind:u.pathname.endsWith('/tasks')?'task':'occurrence'});
   if(changed&&u.pathname.endsWith('/task_occurrences')){const response=await route.fetch(),data=await response.json();if(data.length)data[0].status=data[0].status==='pending'?'done':'pending';return route.fulfill({response,json:data});}
 }
 if(sel==='id,user_id,title,kind,archived_at,effort,important,duration_min,schedule_time'||sel==='id,user_id,task_id,occurrence_date,status,scheduled_at,planned_clock,clock_override'){
   details.push({id,account,kind:u.pathname.endsWith('/tasks')?'task':'occurrence'});
   if(u.pathname.endsWith('/tasks')){
    if(hold){await new Promise(resolve=>release=resolve);try{return await route.continue();}catch{return;}}
    if(tamper){const response=await route.fetch(),data=await response.json();if(data.length){data[0].user_id='00000000-0000-4000-8000-000000000099';data[0].title='FOREIGN SAVED RECORD';}return route.fulfill({response,json:data});}
   }
 }
 if(/\/rpc\/(?:complete_occurrence|uncomplete_occurrence|create_task|create_chat_task|save_reviewed|move_one_off_task|x_rewards_action|award|purchase|claim_reward)/.test(u.pathname))writes.push(u.pathname);
 return route.continue();
});
const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
const finder=async()=>{await b('Agenda').tap();await b('Find saved task across dates').tap();await t('Find the day you need').waitFor();};
const search=async(term)=>{await f('Search saved task names').fill(term);await b('Search saved tasks').tap();await results.waitFor();};
const select=(container,d)=>container.getByRole('radio',{name:new RegExp(fmt(d)+', Pending')});
const capture=async name=>{assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
const assertRecord=async(row,before,queriesBefore,name)=>{
 const exactRow=record.getByTestId('linked-agenda-occurrence-'+row.id);await exactRow.getByRole('heading',{name:row.title,exact:true}).waitFor();await exactRow.getByText(fmt(row.day)+' · '+(row.status==='done'?'Checked off':'Pending')+(row.archived?' · Archived':''),{exact:true}).waitFor();await exactRow.getByText(new RegExp(row.minutes+' min · Effort')).waitFor();await exactRow.getByText('Selected from saved tasks.',{exact:true}).waitFor();assert.equal(await exactRow.getByText(/Linked from:/).count(),0);
 const read=details.slice(before);assert(read.some(r=>r.kind==='task'&&r.id==='in.('+row.task_id+')'));assert(read.some(r=>r.kind==='occurrence'&&r.id==='in.('+row.id+')'));assert(read.every(r=>r.account==='eq.'+owner&&(r.id==='in.('+row.id+')'||r.id==='in.('+row.task_id+')')));assert.equal(queries.length,queriesBefore);assert.deepEqual(writes,[]);
 await exactRow.scrollIntoViewIfNeeded();await capture(name);return exactRow;
};
const openSelected=async(container,row,name,keyboard=false)=>{
 const el=container.getByRole('button',{name:'Open exact record',exact:true});await el.scrollIntoViewIfNeeded();const box=await el.boundingBox();assert(box&&box.width>=44&&box.height>=44);assert(await el.evaluate(e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}));const before=details.length,q=queries.length;if(keyboard){await el.focus();await el.press('Enter');}else await el.tap();return assertRecord(row,before,q,name);
};
try{
 await page.goto(site);await login('agenda@example.invalid','Agenda Birch');owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
 stage='normal Finder returns to exact result';await finder();await search('Birch chat check');await results.getByText('2 saved entries · choose a date to open',{exact:true}).waitFor();const first=lastRows.find(row=>row.day===date(0)),second=lastRows.find(row=>row.day===date(1));assert(first&&second&&first.id!==second.id);await select(results,date(1)).tap();await results.getByRole('button',{name:'Open '+fmt(date(1)),exact:true}).waitFor();
 if(w===320){changed=true;await results.getByRole('button',{name:'Open exact record',exact:true}).tap();await results.getByText(/couldn’t verify the saved entries/).waitFor();assert.equal(details.length,0);changed=false;await results.getByRole('button',{name:'Retry task lookup',exact:true}).tap();await select(results,date(1)).tap();
  tamper=true;const before=details.length,q=queries.length;await results.getByRole('button',{name:'Open exact record',exact:true}).tap();await record.getByText(/Couldn’t verify the same saved record/).waitFor();assert.equal(await record.getByText('FOREIGN SAVED RECORD',{exact:true}).count(),0);tamper=false;await record.getByRole('button',{name:'Retry exact record',exact:true}).tap();await assertRecord(second,before,q,'finder-refreshed');await b('Search').tap();await results.getByRole('button',{name:'Open exact record',exact:true}).waitFor();}
 await openSelected(results,second,'finder-pending',w===320);
 if(w===360){stage='midnight invalidates record';await page.clock.fastForward(6*60*1000);await record.getByText(/account or calendar changed/).waitFor();assert.equal(await record.getByTestId(/^linked-agenda-occurrence-/).count(),0);await capture('midnight-refusal');await b('Search').tap();assert.equal(await record.getByTestId(/^linked-agenda-occurrence-/).count(),0);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS 360 actual saved-record lookup profile midnight refusal');return;}
 await b('Search').tap();await results.getByRole('button',{name:'Open '+fmt(date(1)),exact:true}).waitFor();assert.equal(await select(results,date(1)).getAttribute('aria-checked'),'true');await select(results,date(0)).tap();await openSelected(results,first,'finder-today');await b('Search').tap();await results.getByRole('button',{name:'Open '+fmt(date(0)),exact:true}).waitFor();
 if(w===390){
  stage='same-day same-name explicit selected ID with different estimates';await b('Change saved task search').tap();await search('Birch parallel note');await results.getByText('2 saved entries · choose a date to open',{exact:true}).waitFor();const pair=lastRows.slice();assert.equal(pair.length,2);assert.notEqual(pair[0].id,pair[1].id);assert.deepEqual(pair.map(r=>r.minutes).sort((a,b)=>a-b),[10,40]);for(let i=0;i<2;i++){await results.getByRole('radio',{name:new RegExp('Saved entry '+(i+1)+': Birch parallel note')}).tap();await openSelected(results,pair[i],'same-day-'+pair[i].minutes);await b('Search').tap();await results.getByRole('button',{name:'Open exact record',exact:true}).waitFor();}
  await b('Change saved task search').tap();await search('archived hist');await results.getByText('Checked off · One-off · Archived',{exact:true}).waitFor();const archive=lastRows[0];await openSelected(results,archive,'archived');await b('Search').tap();await b('Change saved task search').tap();await search('later appoint');await results.getByText('Birch later appointment',{exact:true}).waitFor();const far=lastRows[0];await openSelected(results,far,'far');await record.getByRole('button',{name:'Open full saved day',exact:true}).tap();await b('Agenda record').waitFor();await b('Agenda record').tap();await record.getByTestId('linked-agenda-occurrence-'+far.id).waitFor();await b('Search').tap();await t('Find the day you need').waitFor();
 }
 if(w===430){
  stage='cancel delayed explicit record read';hold=true;await results.getByRole('button',{name:'Open exact record',exact:true}).tap();await record.getByText('Checking the exact Agenda record…',{exact:true}).waitFor();for(let i=0;i<40&&!release;i++)await page.waitForTimeout(50);assert(release);await page.keyboard.press('Escape');hold=false;release();release=null;await results.getByRole('button',{name:'Open exact record',exact:true}).waitFor();assert.equal(await record.getByTestId(/^linked-agenda-occurrence-/).count(),0);
 }
 stage='X named lookup uses exact selected entry, returns to same selected result';await b('Agenda').tap();await b('← Home').tap();await b('Chat with X').tap();await f('Message X').fill('Find task: Birch chat check');await b('Send message').tap();await lookup.getByText('2 saved entries · choose a date to open',{exact:true}).waitFor();const xRow=lastRows.find(row=>row.day===date(1));await select(lookup,date(1)).tap();await openSelected(lookup,xRow,'x-pending');await b('Chat').tap();await lookup.getByRole('button',{name:'Open '+fmt(date(1)),exact:true}).waitFor();assert.equal(await select(lookup,date(1)).getAttribute('aria-checked'),'true');await b('Close task lookup').tap();
 if(w===430){stage='separate account cannot see selected task';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await finder();await search('Birch chat check');await results.getByText(/No saved entry matches/).waitFor();assert.equal(await results.getByRole('button',{name:'Open exact record',exact:true}).count(),0);assert.notEqual(queries.at(-1).expected_owner,owner);}
 assert(details.every(r=>r.account==='eq.'+owner));assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS '+w+' actual general selected one-off exact record, same-search/selected X return, duplicate/archived/far/stale/refusal guards, no card or task write');
}catch(e){console.error('FAILED',stage,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-3000),{writes,details,errors,external});await capture('failure').catch(()=>{});throw e;}
finally{release?.();await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
