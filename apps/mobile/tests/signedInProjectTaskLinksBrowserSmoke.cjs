const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-project-task-links';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===360?780:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),today=clock.toISOString().slice(0,10),date=n=>new Date(Date.parse(today+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const fmt=d=>new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z'));
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference',timezoneId:w===430?'Asia/Karachi':'UTC'}),page=await ctx.newPage();
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true}),panel=page.getByTestId('project-agenda-links');
 const errors=[],writes=[],queries=[],exactReads=[],detailReads=[],external=[];let stage='login',tamperOwner=false,tamperCandidate=false,missingCanonical=false,tamperRecordOwner=false,tamperRecordStatus=false,holdRecordRead=false,releaseRecordRead=null;
 page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',async route=>{
  const u=new URL(route.request().url());if(u.origin===new URL(site).origin)return route.continue();
  if(u.origin!==fixture){external.push(u.origin);return route.abort();}
  if(u.pathname.includes('/rpc/')){
   const rpc=u.pathname.split('/').at(-1);
   if(rpc==='chat_saved_task_lookup')queries.push(route.request().postDataJSON());
   if(/^(complete_occurrence|uncomplete_occurrence|save_reviewed_task_creation|save_reviewed_one_off_edit|create_task|move_task|adjust_trust|claim_reward|purchase_reward)/.test(rpc))writes.push(rpc);
  }
  const select=u.searchParams.get('select');
  if(u.pathname.endsWith('/tasks')&&select==='id,user_id,title,kind,archived_at'){
   exactReads.push({kind:'task',owner:u.searchParams.get('user_id'),ids:u.searchParams.get('id')});
   if(tamperOwner){const response=await route.fetch();const data=await response.json();if(data.length){data[0].user_id='00000000-0000-4000-8000-000000000099';data[0].title='FOREIGN PRIVATE TITLE';}return route.fulfill({response,json:data});}
  }
  if(u.pathname.endsWith('/task_occurrences')&&select==='id,user_id,task_id,occurrence_date,status'){
   exactReads.push({kind:'occurrence',owner:u.searchParams.get('user_id'),ids:u.searchParams.get('id')});
   if(tamperCandidate){const response=await route.fetch();const data=await response.json();if(data.length)data[0].status=data[0].status==='done'?'pending':'done';return route.fulfill({response,json:data});}
   if(missingCanonical){const response=await route.fetch();const data=await response.json();return route.fulfill({response,json:data.slice(1)});}
  }
  if(u.pathname.endsWith('/tasks')&&select==='id,user_id,title,kind,archived_at,effort,important,duration_min,schedule_time'){
   detailReads.push({kind:'task',owner:u.searchParams.get('user_id'),ids:u.searchParams.get('id')});
   if(holdRecordRead){await new Promise(resolve=>releaseRecordRead=resolve);try{return await route.continue();}catch{return;}}
   if(tamperRecordOwner){const response=await route.fetch();const data=await response.json();if(data.length){data[0].user_id='00000000-0000-4000-8000-000000000099';data[0].title='FOREIGN RECORD TITLE';}return route.fulfill({response,json:data});}
  }
  if(u.pathname.endsWith('/task_occurrences')&&select==='id,user_id,task_id,occurrence_date,status,scheduled_at,planned_clock,clock_override'){
   detailReads.push({kind:'occurrence',owner:u.searchParams.get('user_id'),ids:u.searchParams.get('id')});
   if(tamperRecordStatus){const response=await route.fetch();const data=await response.json();if(data.length)data[0].status=data[0].status==='done'?'pending':'done';return route.fulfill({response,json:data});}
  }
  return route.continue();
 });
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const choose=async(title,day,status='Pending',ordinal=1)=>panel.getByRole('radio',{name:'Choose '+title+' · '+fmt(day)+' · '+status+' · entry '+ordinal,exact:true}).tap();
 const search=async(title,day='')=>{await b('Find an Agenda task').tap();await f('Agenda task name').fill(title);if(day)await f('Agenda task date').fill(day);await b('Search saved Agenda').tap();};
 const add=async(title,day,status='Pending',ordinal=1)=>{await choose(title,day,status,ordinal);await b('Review selected task').tap();await heading('Review Agenda link').waitFor();await b('Confirm Agenda link').tap();await panel.getByText('Agenda task linked on this device.',{exact:true}).waitFor();};
 const openCard=async()=>{await b('Cards').tap();await b('Open card: Teaching portfolio').tap();await heading('Teaching portfolio').waitFor();await b('Open related Agenda tasks').tap();};
 const name='Birch chat check';
 try{
  await page.clock.install({time:clock});await page.goto(site);await login('agenda@example.invalid','Agenda Birch');
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner,read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key);
  stage='create actual long-term card and inspect duplicate named Agenda tasks';
  await b('Cards').tap();await b('New card').tap();await b('Project').tap();await f('Card name').fill('Teaching portfolio');await f('Next step').fill('Review unit notes');await b('Save card').tap();await heading('Teaching portfolio').waitFor();
  const original=await read();assert.equal(original.length,1);assert.equal(original[0].taskLinks,undefined);
  const openButton=(container,title,date)=>container.getByRole('button',{name:'Open Agenda record: '+title+' · '+fmt(date),exact:true});
  const recordPanel=page.getByTestId('agenda-saved-task-finder');
  const assertRecord=async(link,title,day,status,minutes,beforeDetails,beforeQueries,priorWrites)=>{
   const row=recordPanel.getByTestId('linked-agenda-occurrence-'+link.occurrenceId);
   await row.getByRole('heading',{name:title,exact:true}).waitFor();const dateText=row.getByText(fmt(day)+' · '+status,{exact:true});await dateText.waitFor();
   const contrast=await dateText.evaluate(e=>{const rgb=s=>s.match(/[0-9.]+/g).slice(0,3).map(Number),lum=s=>rgb(s).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);const fg=getComputedStyle(e).color;let n=e,bg=getComputedStyle(n).backgroundColor;while((bg==='transparent'||bg==='rgba(0, 0, 0, 0)')&&n.parentElement){n=n.parentElement;bg=getComputedStyle(n).backgroundColor;}const a=lum(fg),b=lum(bg);return(Math.max(a,b)+.05)/(Math.min(a,b)+.05);});assert(contrast>=4.5,contrast);
   await row.getByText(new RegExp(minutes+' min · Effort')).waitFor();assert.equal(await row.getByText('Linked from: Teaching portfolio',{exact:true}).count(),1);
   assert.equal(await recordPanel.getByTestId(/^linked-agenda-occurrence-/).count(),1);assert.equal(queries.length,beforeQueries,'opening uses exact IDs, never a name query');assert.equal(writes.length,priorWrites);
   const actual=detailReads.slice(beforeDetails);assert(actual.some(r=>r.kind==='task'&&r.ids==='in.('+link.taskId+')'));assert(actual.some(r=>r.kind==='occurrence'&&r.ids==='in.('+link.occurrenceId+')'));assert(actual.every(r=>r.owner==='eq.'+owner&&(r.ids==='in.('+link.taskId+')'||r.ids==='in.('+link.occurrenceId+')')));
   return row;
  };
  const openRecord=async(container,link,title,day,status,minutes,shot,keyboard=false)=>{
   const button=openButton(container,title,day),before=detailReads.length,q=queries.length,priorWrites=writes.length;
   await button.scrollIntoViewIfNeeded();const box=await button.boundingBox();assert(box&&box.width>=44&&box.height>=44,JSON.stringify(box));assert(await button.evaluate(e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}));
   if(keyboard){await button.focus();await button.press('Enter');}else await button.tap();
   const row=await assertRecord(link,title,day,status,minutes,before,q,priorWrites);assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await row.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/'+shot+'-'+w+'.png'});return row;
  };

  await b('Open related Agenda tasks').tap();await panel.getByText('No linked Agenda tasks yet.',{exact:true}).waitFor();
  await search(name);await panel.getByText('2 matching one-off tasks',{exact:true}).waitFor();assert.equal(await panel.getByRole('radio').count(),2);
  await choose(name,today);await b('Review selected task').tap();await heading('Review Agenda link').waitFor();assert.deepEqual(await read(),original);assert.deepEqual(writes,[]);
  await b('Cancel link review').tap();await panel.getByText('2 matching one-off tasks',{exact:true}).waitFor();assert.deepEqual(await read(),original);
  stage='stale canonical candidate refusal before local link is saved';
  await b('Review selected task').tap();await heading('Review Agenda link').waitFor();tamperCandidate=true;await b('Confirm Agenda link').tap();await panel.getByText(/That task changed since you selected it/).waitFor();tamperCandidate=false;assert.deepEqual(await read(),original);
  await b('Cancel link review').tap();await b('Review selected task').tap();await heading('Review Agenda link').waitFor();
  await page.getByTestId('project-agenda-link-review').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/link-review-'+w+'.png'});
  await b('Confirm Agenda link').tap();await panel.getByText('Agenda task linked on this device.',{exact:true}).waitFor();await panel.getByText(fmt(today)+' · Pending',{exact:true}).waitFor();
  let saved=await read();assert.equal(saved[0].taskLinks.length,1);assert.equal(saved[0].taskLinks[0].dayAtLink,today);assert.equal(saved[0].taskLinks[0].owner,owner);assert.deepEqual({...saved[0],taskLinks:undefined},{...original[0],taskLinks:undefined});
  stage='link duplicate title on its second exact date and keep progress independent';
  await search(name);await panel.getByText('2 matching one-off tasks',{exact:true}).waitFor();await panel.getByText('Already linked',{exact:true}).waitFor();await add(name,date(1),'Pending',2);
  await panel.getByText(fmt(date(1))+' · Pending',{exact:true}).waitFor();saved=await read();assert.equal(saved[0].taskLinks.length,2);assert.notEqual(saved[0].taskLinks[0].occurrenceId,saved[0].taskLinks[1].occurrenceId);assert.deepEqual(saved[0].progress,[]);assert(!saved[0].completed);assert.deepEqual(writes,[]);
  stage='actual Agenda completion updates exact current linked status, not the project';
  await b('Home').tap();await b('Agenda').tap();
  await b('Actions for '+name).tap();await b('Related cards for '+name).tap();await b('Open related Teaching portfolio · Project · card 1').waitFor();
  await b('Open related Teaching portfolio · Project · card 1').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/agenda-related-today-'+w+'.png'});
  await b('Open related Teaching portfolio · Project · card 1').tap();await heading('Teaching portfolio').waitFor();await b('Log progress').waitFor();assert.deepEqual(await read(),saved);await b('Open Agenda').tap();
  const checkbox=page.getByRole('checkbox',{name:/Birch chat check/});await checkbox.waitFor();await checkbox.tap();await page.getByRole('checkbox',{name:/Birch chat check/,checked:true}).waitFor();
  await b('← Home').tap();await openCard();await panel.getByText(fmt(today)+' · Checked off',{exact:true}).waitFor();await panel.getByText(fmt(date(1))+' · Pending',{exact:true}).waitFor();assert.deepEqual(await read(),saved);assert.equal(writes.length,1);assert.match(writes[0],/^complete_occurrence/);
  await panel.getByText(fmt(today)+' · Checked off',{exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/linked-agenda-current-'+w+'.png'});
  stage='coming-up task links to exact card and returns to coming-up Agenda';
  await b('Open Agenda').tap();await page.getByRole('tab',{name:'Coming up',exact:true}).tap();
  await b('Related cards for '+name).tap();await b('Open related Teaching portfolio · Project · card 1').waitFor();
  await b('Open related Teaching portfolio · Project · card 1').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/agenda-related-upcoming-'+w+'.png'});await b('Open related Teaching portfolio · Project · card 1').tap();await heading('Teaching portfolio').waitFor();await b('Log progress').waitFor();await b('Open Agenda').tap();await page.getByTestId('agenda-upcoming-scheduled').waitFor();assert.equal(await page.getByRole('tab',{name:'Coming up',exact:true}).getAttribute('aria-selected'),'true');
  assert.deepEqual(await read(),saved);await b('← Home').tap();

  stage='X reads exact current linked Agenda statuses without writing';
  const beforeBriefReads=exactReads.length,beforeBriefWrites=writes.length;await b('Chat with X').tap();await f('Message X').fill('What Agenda tasks are linked to project Teaching portfolio?');await b('Send message').tap();
  const brief=page.getByTestId('chat-project-brief'),linked=brief.getByTestId('chat-linked-agenda-status');await brief.getByText('2 related Agenda tasks',{exact:true}).waitFor();await linked.getByText(fmt(today)+' · Checked off',{exact:true}).waitFor();await linked.getByText(fmt(date(1))+' · Pending',{exact:true}).waitFor();assert.equal(await linked.getByText(name,{exact:true}).count(),2);const refresh=linked.getByRole('button',{name:'Refresh linked task status',exact:true});await refresh.scrollIntoViewIfNeeded();const box=await refresh.boundingBox();assert(box&&box.width>=44&&box.height>=44);assert(await refresh.evaluate(e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}));
  const contrast=await linked.getByText(fmt(today)+' · Checked off',{exact:true}).evaluate(e=>{const rgb=s=>s.match(/[0-9.]+/g).slice(0,3).map(Number),lum=s=>rgb(s).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);const fg=getComputedStyle(e).color;let n=e,bg=getComputedStyle(n).backgroundColor;while((bg==='transparent'||bg==='rgba(0, 0, 0, 0)')&&n.parentElement){n=n.parentElement;bg=getComputedStyle(n).backgroundColor;}const a=lum(fg),b=lum(bg);return(Math.max(a,b)+.05)/(Math.min(a,b)+.05);});assert(contrast>=4.5);assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));assert(exactReads.length>=beforeBriefReads+2);assert.equal(writes.length,beforeBriefWrites);assert.deepEqual(await read(),saved);
  if(w===320){tamperOwner=true;await linked.getByRole('button',{name:'Refresh linked task status',exact:true}).tap();await linked.getByText(/Couldn’t check current status/).waitFor();assert.equal(await linked.getByText('FOREIGN PRIVATE TITLE',{exact:true}).count(),0);assert.equal(await linked.getByText(fmt(today)+' · Checked off',{exact:true}).count(),0);assert.deepEqual(await read(),saved);tamperOwner=false;await linked.getByRole('button',{name:'Retry linked task status',exact:true}).tap();await linked.getByText(fmt(today)+' · Checked off',{exact:true}).waitFor();missingCanonical=true;await linked.getByRole('button',{name:'Refresh linked task status',exact:true}).tap();await linked.getByText(/Current status unavailable/).waitFor();assert.equal(await linked.getByText(/Current status unavailable/).count(),1);missingCanonical=false;await linked.getByRole('button',{name:'Refresh linked task status',exact:true}).tap();await linked.getByText(fmt(today)+' · Checked off',{exact:true}).waitFor();assert.equal(writes.length,beforeBriefWrites);}
  await brief.getByText('2 related Agenda tasks',{exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/x-related-tasks-'+w+'.png'});
  stage='explicit X record opening uses exact same-title occurrence and safe resume';
  assert.equal(detailReads.length,0,'generic and linked status reads stay minimal until a record is opened');
  if(w===320){
   tamperCandidate=true;await openButton(linked,name,today).tap();await linked.getByText(/Couldn’t check current status/).waitFor();assert.equal(await recordPanel.count(),0);assert.equal(detailReads.length,0);assert.deepEqual(await read(),saved);
   tamperCandidate=false;await linked.getByRole('button',{name:'Retry linked task status',exact:true}).tap();await linked.getByText(fmt(today)+' · Checked off',{exact:true}).waitFor();
   tamperRecordOwner=true;const before=detailReads.length,q=queries.length;await openButton(linked,name,today).tap();await recordPanel.getByText(/Couldn’t verify the same saved record/).waitFor();assert.equal(await recordPanel.getByText('FOREIGN RECORD TITLE',{exact:true}).count(),0);assert.equal(await recordPanel.getByTestId(/^linked-agenda-occurrence-/).count(),0);assert.deepEqual(await read(),saved);assert.equal(writes.length,beforeBriefWrites);await page.screenshot({path:out+'/record-foreign-refusal-320.png'});
   tamperRecordOwner=false;await recordPanel.getByRole('button',{name:'Retry exact record',exact:true}).tap();await assertRecord(saved[0].taskLinks[0],name,today,'Checked off',5,before,q,beforeBriefWrites);
   tamperRecordStatus=true;await recordPanel.getByRole('button',{name:'Refresh exact record',exact:true}).tap();await recordPanel.getByText(/Couldn’t verify the same saved record/).waitFor();assert.equal(await recordPanel.getByTestId(/^linked-agenda-occurrence-/).count(),0);assert.equal(writes.length,beforeBriefWrites);await page.screenshot({path:out+'/record-changed-refusal-320.png'});
   tamperRecordStatus=false;await recordPanel.getByRole('button',{name:'Retry exact record',exact:true}).tap();await assertRecord(saved[0].taskLinks[0],name,today,'Checked off',5,before,q,beforeBriefWrites);await b('Chat').tap();await linked.getByText(fmt(today)+' · Checked off',{exact:true}).waitFor();
   stage='Cancel a still-pending exact record read and ignore late response';holdRecordRead=true;await openButton(linked,name,today).tap();await recordPanel.getByText('Checking the exact Agenda record…',{exact:true}).waitFor();await page.waitForFunction(()=>document.querySelector('[data-testid="linked-agenda-record"]')!==null);for(let i=0;i<40&&!releaseRecordRead;i++)await page.waitForTimeout(50);assert(releaseRecordRead);await page.keyboard.press('Escape');holdRecordRead=false;releaseRecordRead();releaseRecordRead=null;await linked.getByText(fmt(today)+' · Checked off',{exact:true}).waitFor();assert.equal(await recordPanel.count(),0);assert.deepEqual(await read(),saved);
  }
  await openRecord(linked,saved[0].taskLinks[0],name,today,'Checked off',5,'x-record-checked',w===320);
  if(w===430){
   stage='real same-owner card edit while exact record is displayed';
   const peer=await ctx.newPage();await peer.clock.install({time:clock});await peer.goto(site+'#/cards');const pb=n=>peer.getByRole('button',{name:n,exact:true}),pf=n=>peer.getByRole('textbox',{name:n,exact:true});
   await pb('Open card: Teaching portfolio').tap();await pb('Edit Teaching portfolio').tap();await pf('Next step').fill('Peer changed open record context');await pb('Save card').tap();await peer.getByText('Next: Peer changed open record context',{exact:true}).waitFor();await page.bringToFront();
   saved=await read();assert.equal(saved[0].nextStep,'Peer changed open record context');assert.equal(saved[0].taskLinks.length,2);
   await recordPanel.getByText(/account or calendar changed|Couldn’t verify the same saved record/).waitFor();assert.equal(await recordPanel.getByTestId(/^linked-agenda-occurrence-/).count(),0);assert.equal(writes.length,beforeBriefWrites);await page.screenshot({path:out+'/record-peer-refusal-430.png'});
   await peer.close();await b('Chat').tap();await brief.getByText(/saved cards or profile changed/).waitFor();await b('Close card overview').tap();await page.reload();await f('Message X').waitFor();await b('Quick actions').tap();await page.getByRole('tab',{name:'Today',exact:true}).tap();await page.waitForFunction(()=>{const e=document.querySelector('[aria-label="Check open time"]');return !!e&&e.getAttribute('aria-disabled')!=='true'&&!e.disabled;});await b('Close quick actions').tap();await f('Message X').fill('Show related Agenda tasks for project Teaching portfolio');await b('Send message').tap();await linked.getByText(fmt(today)+' · Checked off',{exact:true}).waitFor();
  }else if(w!==360)await b('Chat').tap();
  if(w!==360){await linked.getByText(fmt(date(1))+' · Pending',{exact:true}).waitFor();await openRecord(linked,saved[0].taskLinks[1],name,date(1),'Pending',15,'x-record-pending');assert.equal(await recordPanel.getByTestId('linked-agenda-occurrence-'+saved[0].taskLinks[0].occurrenceId).count(),0);
   if(w===390){await recordPanel.getByRole('button',{name:'Open full saved day',exact:true}).tap();await b('← Agenda record').waitFor();await b('← Agenda record').tap();await recordPanel.getByTestId('linked-agenda-occurrence-'+saved[0].taskLinks[1].occurrenceId).waitFor();}
   await b('Chat').tap();await linked.getByText(fmt(today)+' · Checked off',{exact:true}).waitFor();assert.deepEqual(await read(),saved);assert.equal(writes.length,beforeBriefWrites);
  }

  if(w===360){
   stage='actual profile midnight closes linked status scope';
   await page.clock.fastForward(6*60*1000);await recordPanel.getByText(/account or calendar changed/).waitFor();assert.equal(await recordPanel.getByTestId(/^linked-agenda-occurrence-/).count(),0);await page.screenshot({path:out+'/record-midnight-refusal-360.png'});await b('Chat').tap();await brief.waitFor({state:'hidden'});assert.equal(await linked.count(),0);assert.equal(writes.length,beforeBriefWrites);assert.deepEqual(await read(),saved);await page.screenshot({path:out+'/x-linked-midnight-360.png'});
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS 360 actual linked Agenda status invalidated at profile midnight; no write or prior status retained');return;
  }
  if(w===430){
   stage='actual peer-card edit invalidates live linked status view';
   const peer=await ctx.newPage();await peer.clock.install({time:clock});await peer.goto(site+'#/cards');const pb=x=>peer.getByRole('button',{name:x,exact:true}),pf=x=>peer.getByRole('textbox',{name:x,exact:true});
   await pb('Open card: Teaching portfolio').tap();await pb('Edit Teaching portfolio').tap();await pf('Next step').fill('Peer changed status context');await pb('Save card').tap();await peer.getByText('Next: Peer changed status context',{exact:true}).waitFor();await page.bringToFront();
   saved=await read();assert.equal(saved[0].nextStep,'Peer changed status context');assert.equal(saved[0].taskLinks.length,2);await brief.getByText(/saved cards or profile changed/).waitFor();assert.equal(await linked.count(),0);assert.equal(await brief.getByText(fmt(today)+' · Checked off',{exact:true}).count(),0);assert.equal(writes.length,beforeBriefWrites);await brief.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/x-linked-peer-refusal-'+w+'.png'});
   await peer.close();await b('Close card overview').tap();await page.reload();await f('Message X').waitFor();await b('Quick actions').tap();await page.getByRole('tab',{name:'Today',exact:true}).tap();await page.waitForFunction(()=>{const e=document.querySelector('[aria-label="Check open time"]');return !!e&&e.getAttribute('aria-disabled')!=='true'&&!e.disabled;});await b('Close quick actions').tap();
   await f('Message X').fill('Show related Agenda tasks for project Teaching portfolio');await b('Send message').tap();await linked.getByText(fmt(today)+' · Checked off',{exact:true}).waitFor();await linked.getByText(fmt(date(1))+' · Pending',{exact:true}).waitFor();assert.deepEqual(await read(),saved);
  }
  await brief.getByRole('button',{name:'Open Teaching portfolio · card 1',exact:true}).tap();await heading('Teaching portfolio').waitFor();await b('Log progress').waitFor();await b('Open related Agenda tasks').tap();await panel.getByText(fmt(today)+' · Checked off',{exact:true}).waitFor();assert.deepEqual(await read(),saved);
  stage='ordinary card exact source opens and returns to same expanded card';
  await openRecord(panel,saved[0].taskLinks[1],name,date(1),'Pending',15,'ordinary-record-pending');await b('Card').tap();await heading('Teaching portfolio').waitFor();await panel.getByText(fmt(today)+' · Checked off',{exact:true}).waitFor();await panel.getByText(fmt(date(1))+' · Pending',{exact:true}).waitFor();assert.deepEqual(await read(),saved);assert.equal(writes.length,1);
  stage='actual reload and invalid foreign exact response';
  await page.reload();await Promise.any([heading('Teaching portfolio').waitFor(),b('Open card: Teaching portfolio').waitFor(),t('Agenda Birch').waitFor()]);if(!await heading('Teaching portfolio').count()){if(!await b('Open card: Teaching portfolio').count())await b('Cards').tap();await b('Open card: Teaching portfolio').tap();await heading('Teaching portfolio').waitFor();}
  await b('Open related Agenda tasks').tap();await panel.getByText(fmt(today)+' · Checked off',{exact:true}).waitFor();
  tamperOwner=true;await b('Refresh linked task status').tap();await panel.getByText('Current status could not be checked. Saved references are preserved.',{exact:true}).waitFor();assert.equal(await panel.getByText('FOREIGN PRIVATE TITLE',{exact:true}).count(),0);assert.equal(await panel.getByText(fmt(today)+' · Checked off',{exact:true}).count(),0);assert.deepEqual(await read(),saved);
  tamperOwner=false;await b('Refresh linked task status').tap();await panel.getByText(fmt(today)+' · Checked off',{exact:true}).waitFor();
  stage='historic link, far saved task, and explicit exact unlink';
  await search('Birch archived history');await panel.getByText('1 matching one-off task',{exact:true}).waitFor();await add('Birch archived history',date(-12),'Checked off');await panel.getByText(fmt(date(-12))+' · Checked off · Archived',{exact:true}).waitFor();
  await search('Birch later appointment',date(58));await panel.getByText('1 matching one-off task',{exact:true}).waitFor();await add('Birch later appointment',date(58));await panel.getByText(fmt(date(58))+' · Pending',{exact:true}).waitFor();
  saved=await read();assert.equal(saved[0].taskLinks.length,4);
  await b('Remove Agenda link: '+name+' · '+fmt(today)).tap();await heading('Remove Agenda link?').waitFor();await b('Cancel link review').tap();assert.deepEqual(await read(),saved);
  await b('Remove Agenda link: '+name+' · '+fmt(today)).tap();await b('Confirm remove Agenda link').tap();await panel.getByText('Reference removed. The Agenda task is unchanged.',{exact:true}).waitFor();const removed=await read();assert.equal(removed[0].taskLinks.length,3);assert(!removed[0].taskLinks.some(link=>link.occurrenceId===saved[0].taskLinks[0].occurrenceId));assert(removed[0].taskLinks.some(link=>link.occurrenceId===saved[0].taskLinks[1].occurrenceId));assert.equal(writes.length,1);
  if(w===390){
   stage='actual canonical rename and reschedule preserve stable link identity';
   await b('Home').tap();await b('Agenda').tap();await page.getByRole('tab',{name:'Coming up',exact:true}).tap();
   await b('Edit upcoming '+name).tap();const editor=page.getByTestId('reviewed-one-off-editor');await editor.waitFor();
   await editor.getByRole('textbox',{name:'Task title',exact:true}).fill('Birch renamed notes');await editor.getByRole('textbox',{name:'Task date',exact:true}).fill(date(5));
   await editor.getByRole('button',{name:'Save reviewed changes',exact:true}).tap();await editor.waitFor({state:'hidden'});
   await page.getByText('Birch renamed notes',{exact:true}).waitFor();assert.equal(writes.length,2);assert.equal(writes[1],'save_reviewed_one_off_edit');
   await b('← Home').tap();await openCard();await panel.getByText('Birch renamed notes',{exact:true}).waitFor();await panel.getByText(fmt(date(5))+' · Pending',{exact:true}).waitFor();
   await panel.getByText('Originally linked: '+name+' · '+fmt(date(1)),{exact:true}).waitFor();assert.deepEqual(await read(),removed);
   await panel.getByText('Birch renamed notes',{exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/linked-agenda-moved-'+w+'.png'});
   stage='X reads current renamed and moved exact status without overwriting original reference';
   await b('Home').tap();await b('Chat with X').tap();await f('Message X').fill('Show linked Agenda tasks for project Teaching portfolio');await b('Send message').tap();
   const afterMove=page.getByTestId('chat-linked-agenda-status');await afterMove.getByText('Birch renamed notes',{exact:true}).waitFor();await afterMove.getByText(fmt(date(5))+' · Pending',{exact:true}).waitFor();
   await afterMove.getByText('Originally linked: '+name+' · '+fmt(date(1)),{exact:true}).waitFor();await afterMove.getByText(fmt(date(-12))+' · Checked off · Archived',{exact:true}).waitFor();await afterMove.getByText(fmt(date(58))+' · Pending',{exact:true}).waitFor();assert.deepEqual(await read(),removed);assert.equal(writes.length,2);await afterMove.getByText('Birch renamed notes',{exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/x-linked-moved-'+w+'.png'});
   const movedLink=removed[0].taskLinks.find(link=>link.dayAtLink===date(1)),archiveLink=removed[0].taskLinks.find(link=>link.titleAtLink==='Birch archived history'),farLink=removed[0].taskLinks.find(link=>link.titleAtLink==='Birch later appointment');
   let record=await openRecord(afterMove,movedLink,'Birch renamed notes',date(5),'Pending',15,'x-record-moved');await record.getByText('Originally linked: '+name+' · '+fmt(date(1)),{exact:true}).waitFor();await b('Chat').tap();await afterMove.getByText('Birch archived history',{exact:true}).waitFor();
   await openRecord(afterMove,archiveLink,'Birch archived history',date(-12),'Checked off · Archived',25,'x-record-archived');await b('Chat').tap();await afterMove.getByText('Birch later appointment',{exact:true}).waitFor();
   await openRecord(afterMove,farLink,'Birch later appointment',date(58),'Pending',30,'x-record-far');await recordPanel.getByRole('button',{name:'Open full saved day',exact:true}).tap();await b('Agenda record').waitFor();await b('Agenda record').tap();await recordPanel.getByTestId('linked-agenda-occurrence-'+farLink.occurrenceId).waitFor();await b('Chat').tap();await afterMove.getByText('Birch renamed notes',{exact:true}).waitFor();assert.deepEqual(await read(),removed);assert.equal(writes.length,2);
   await b('Close card overview').tap();await b('Home').tap();await openCard();await panel.getByText('Birch renamed notes',{exact:true}).waitFor();

  }
  if(w===390&&process.env.LIFEQUEST_QA_LINKED_RECORD_DUPLICATES==='1'){
   stage='two same-name same-date saved one-offs have distinct ordinal record controls and exact details';
   const duplicate='Birch parallel note';await search(duplicate,today);await panel.getByText('2 matching one-off tasks',{exact:true}).waitFor();await add(duplicate,today,'Pending',1);await search(duplicate,today);await panel.getByText('2 matching one-off tasks',{exact:true}).waitFor();await add(duplicate,today,'Pending',2);
   const before=await read(),items=before[0].taskLinks.filter(link=>link.titleAtLink===duplicate);assert.equal(items.length,2);assert.notEqual(items[0].occurrenceId,items[1].occurrenceId);await panel.getByText('Linked entry 1 of 2',{exact:true}).waitFor();await panel.getByText('Linked entry 2 of 2',{exact:true}).waitFor();assert.equal(await panel.getByText('Linked entry 1 of 2',{exact:true}).count(),1);assert.equal(await panel.getByText('Linked entry 2 of 2',{exact:true}).count(),1);
   const sizes=[];
   for(let i=0;i<items.length;i++){
    const count=detailReads.length,q=queries.length,prev=writes.length;
    await panel.getByRole('button',{name:'Open Agenda record: '+duplicate+' · '+fmt(today)+' · entry '+(i+1),exact:true}).tap();
    const record=recordPanel.getByTestId('linked-agenda-occurrence-'+items[i].occurrenceId);await record.getByRole('heading',{name:duplicate,exact:true}).waitFor();const info=await record.getByText(/(10|40) min · Effort/).innerText();sizes.push(Number(info.match(/(10|40) min/)[1]));await assertRecord(items[i],duplicate,today,'Pending',sizes.at(-1),count,q,prev);await record.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/same-day-record-'+sizes.at(-1)+'min-390.png'});await b('Card').tap();await panel.getByText('Linked entry 2 of 2',{exact:true}).waitFor();
   }
   assert.deepEqual([...sizes].sort((a,b)=>a-b),[10,40]);await b('Home').tap();await b('Chat with X').tap();await f('Message X').fill('Show related Agenda tasks for project Teaching portfolio');await b('Send message').tap();
   const statusPanel=page.getByTestId('chat-linked-agenda-status');await statusPanel.getByText('Linked entry 2 of 2',{exact:true}).waitFor();await statusPanel.getByRole('button',{name:'Open Agenda record: '+duplicate+' · '+fmt(today)+' · entry 2',exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/duplicate-same-day-records-390.png'});await statusPanel.getByRole('button',{name:'Open Agenda record: '+duplicate+' · '+fmt(today)+' · entry 2',exact:true}).tap();await recordPanel.getByTestId('linked-agenda-occurrence-'+items[1].occurrenceId).getByText(new RegExp(sizes[1]+' min · Effort')).waitFor();await b('Chat').tap();await statusPanel.getByText('Linked entry 2 of 2',{exact:true}).waitFor();assert.deepEqual(await read(),before);assert.equal(writes.length,2);await b('Close card overview').tap();await b('Home').tap();await openCard();
  }
  stage='same owner peer changes exact card during reviewed unlink';
  if(w===430){
   await b('Remove Agenda link: '+name+' · '+fmt(date(1))).tap();await heading('Remove Agenda link?').waitFor();
   const peerUrl=site+'agenda-links-peer.html';await ctx.route(peerUrl,r=>r.fulfill({contentType:'text/html',body:'<title>Fictional peer</title>'}));const peer=await ctx.newPage();await peer.goto(peerUrl);
   const peerRows=await peer.evaluate(k=>{const arr=JSON.parse(localStorage.getItem(k));arr[0].nextStep='Peer updated independent next step';localStorage.setItem(k,JSON.stringify(arr));return arr;},key);await peer.close();
   await b('Confirm remove Agenda link').tap();await page.getByText(/The saved card or calendar changed|Saved study or project plans changed/).first().waitFor();assert.deepEqual(await read(),peerRows);assert.equal(writes.length,1);
   await page.reload();await Promise.any([heading('Teaching portfolio').waitFor(),b('Open card: Teaching portfolio').waitFor(),t('Agenda Birch').waitFor()]);if(await b('Home').count())await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await b('Cards').tap();assert.equal(await b('Open card: Teaching portfolio').count(),0);assert.deepEqual(await read(),peerRows);
  }
  assert(queries.length>=4);assert(queries.every(q=>q.expected_owner===owner));assert(exactReads.length>=8);assert(exactReads.every(q=>q.owner==='eq.'+owner&&q.ids?.startsWith('in.(')));assert(detailReads.length>=4);assert(detailReads.every(r=>r.owner==='eq.'+owner&&r.ids?.startsWith('in.(')));assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.equal(writes.length,w===390?2:1);
  console.log('PASS '+w+' actual card-linked exact Agenda IDs, duplicate names/date, stale candidate, no task writes except deliberate Agenda actions, current status, archived/far date, reload, X count, unlink, foreign response refusal');
 }catch(e){console.error('FAILED',stage,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-3000),{writes,errors,external});await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
 finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
