const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-project-task-links';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===360?780:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),today=clock.toISOString().slice(0,10),date=n=>new Date(Date.parse(today+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const fmt=d=>new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z'));
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference',timezoneId:w===430?'Asia/Karachi':'UTC'}),page=await ctx.newPage();
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true}),panel=page.getByTestId('project-agenda-links');
 const errors=[],writes=[],queries=[],exactReads=[],external=[];let stage='login',tamperOwner=false,tamperCandidate=false;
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
  let original=await read();assert.equal(original.length,1);assert.equal(original[0].taskLinks,undefined);


  const focused=page.getByTestId('chat-project-agenda-link-review'),receipt=page.getByTestId('chat-agenda-link-receipt'),review=page.getByTestId('project-agenda-link-review'),searchView=page.getByTestId('project-agenda-link-search');
  const chatReady=async()=>{await f('Message X').waitFor();await b('Quick actions').tap();await page.getByRole('tab',{name:'Today',exact:true}).tap();await page.waitForFunction(()=>{const e=document.querySelector('[aria-label="Check open time"]');return !!e&&e.getAttribute('aria-disabled')!=='true'&&!e.disabled;});await b('Close quick actions').tap();};
  const chat=async()=>{await b('Chat with X').tap();await chatReady();};
  const ask=async text=>{await f('Message X').waitFor();await f('Message X').fill(text);await b('Send message').tap();};
  const cmd=(title,day='',card='Teaching portfolio',kind='project')=>'Link task '+title+(day?' on '+day:'')+' to '+kind+' '+card;
  const snap=async (n,el)=>{if(el)await el.scrollIntoViewIfNeeded();assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:out+'/'+n+'-'+w+'.png'});};
  const touch=async el=>{await el.scrollIntoViewIfNeeded();const box=await el.boundingBox();assert(box&&box.width>=44&&box.height>=44,JSON.stringify(box));assert(await el.evaluate(e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}));};
  const contrast=async el=>el.evaluate(e=>{const rgb=s=>s.match(/[0-9.]+/g).slice(0,3).map(Number),lum=s=>rgb(s).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);const fg=getComputedStyle(e).color;let node=e,bg=getComputedStyle(node).backgroundColor;while((bg==='transparent'||bg==='rgba(0, 0, 0, 0)')&&node.parentElement){node=node.parentElement;bg=getComputedStyle(node).backgroundColor;}const a=lum(fg),b=lum(bg);return(Math.max(a,b)+.05)/(Math.min(a,b)+.05);});
  const openX=async(title,day='',card='Teaching portfolio',kind='project',count=1)=>{const q=queries.length;await ask(cmd(title,day,card,kind));await focused.waitFor();await searchView.waitFor();await panel.getByText(count+' matching one-off '+(count===1?'task':'tasks'),{exact:true}).waitFor();assert.equal(await f('Agenda task name').inputValue(),title);assert.equal(await f('Agenda task date').inputValue(),day);assert.equal(await f('Agenda task name').isEditable(),false);if(day)assert.equal(await f('Agenda task date').isEditable(),false);assert.equal(queries.length,q+1);assert.equal(queries.at(-1).p_title,title);if(day){assert.equal(queries.at(-1).start_day,day);assert.equal(queries.at(-1).end_day,day);}assert.equal(await b('Review selected task').isEnabled(),false);};
  const pick=async(title,day,status='Pending',ordinal=1)=>{await choose(title,day,status,ordinal);await b('Review selected task').tap();await review.waitFor();};
  const close=async()=>{await focused.getByRole('button',{name:'Chat',exact:true}).tap();await focused.waitFor({state:'hidden'});await chatReady();};
  const verifySaved=async(before,cardName,title,expectedDay)=>{const saved=await read(),prior=before.find(c=>c.title===cardName),after=saved.find(c=>c.title===cardName),links=after.taskLinks;assert.equal(links.length,(prior.taskLinks??[]).length+1);const newLink=links.at(-1);assert.equal(newLink.owner,owner);assert.equal(newLink.titleAtLink,title);assert.equal(newLink.dayAtLink,expectedDay);assert(!prior.taskLinks?.some(x=>x.occurrenceId===newLink.occurrenceId));assert.deepEqual(saved.map(c=>c.id===after.id?{...c,taskLinks:prior.taskLinks}:c),before.map(c=>c.id===after.id?{...c,taskLinks:prior.taskLinks}:c));return saved;};
  stage='direct X named link prefills exact source, no auto selection/write';await b('Home').tap();await chat();await openX(name,today);assert.deepEqual(await read(),original);assert.deepEqual(writes,[]);await touch(panel.getByRole('radio',{name:/Choose Birch/}));await snap('prefilled-search',searchView);
  await pick(name,today);await review.getByText(fmt(today)+' · Pending',{exact:true}).waitFor();assert(await b('Confirm Agenda link').isEnabled());assert(await contrast(review.getByText(fmt(today)+' · Pending',{exact:true}))>=4.5);await touch(b('Confirm Agenda link'));await touch(b('Cancel link review'));await snap('exact-review',review);assert.deepEqual(await read(),original);await b('Cancel link review').tap();await searchView.waitFor();await close();assert.deepEqual(await read(),original);assert.deepEqual(writes,[]);
  stage='malformed, missing and bounded request never performs unintended query';const noq=queries.length;
  for(const msg of ['Link task '+name+' on next Friday to project Teaching portfolio','Link task '+name+' on 2028-01-01 to project Teaching portfolio','Link task '+name+' to project Teaching portfolio; add task extra']){await ask(msg);await page.getByText(/Try “Link task Prepare notes/).last().waitFor();assert.equal(await focused.count(),0);}
  await ask(cmd(name,today,'Wrong project'));await page.getByText(/couldn’t verify one or more eligible saved cards/).last().waitFor();assert.equal(queries.length,noq);assert.deepEqual(await read(),original);
  stage='same-name actual two dated tasks, explicit alternative and stale canonical candidate refusal';
  await openX(name,'','Teaching portfolio','project',2);const first=panel.getByRole('radio',{name:new RegExp('Choose '+name+' · '+fmt(today))}),second=panel.getByRole('radio',{name:new RegExp('Choose '+name+' · '+fmt(date(1)))});await first.focus();await first.press('ArrowDown');assert.equal(await second.getAttribute('aria-checked'),'true');await touch(second);await snap('duplicate-choice',second);await b('Review selected task').tap();await review.waitFor();assert.deepEqual(await read(),original);
  if(w===320){tamperCandidate=true;await b('Confirm Agenda link').tap();await panel.getByText(/That task changed since you selected it/).waitFor();tamperCandidate=false;assert.deepEqual(await read(),original);await snap('candidate-refusal',review);await b('Cancel link review').tap();await b('Review selected task').tap();await review.waitFor();}
  if(w===360){
   stage='profile midnight invalidates unconfirmed source';await page.clock.fastForward(6*60*1000);await focused.getByText(/saved card or profile calendar could not be verified/).waitFor();assert.equal(await b('Confirm Agenda link').count(),0);assert.deepEqual(await read(),original);await snap('midnight-refusal',focused);await focused.getByRole('button',{name:'Chat',exact:true}).tap();await page.clock.setSystemTime(clock);await page.reload();await chatReady();await openX(name,'','Teaching portfolio','project',2);await pick(name,date(1),'Pending',2);
  }
  if(w===430){
   stage='actual independent same-owner card edit invalidates pending link';const peer=await ctx.newPage();await peer.clock.install({time:clock});await peer.goto(site+'#/cards');const pb=n=>peer.getByRole('button',{name:n,exact:true}),pf=n=>peer.getByRole('textbox',{name:n,exact:true});await pb('Open card: Teaching portfolio').tap();await pb('Edit Teaching portfolio').tap();await pf('Next step').fill('Peer revised notes');await pb('Save card').tap();await peer.getByText('Next: Peer revised notes',{exact:true}).waitFor();await page.bringToFront();original=await read();assert.equal(original[0].nextStep,'Peer revised notes');assert.equal(original[0].taskLinks,undefined);if(await b('Confirm Agenda link').isEnabled())await b('Confirm Agenda link').tap();await focused.getByText(/saved card or profile calendar could not be verified|saved card or calendar changed|Saved study or project plans changed/).first().waitFor();assert.deepEqual(await read(),original);await snap('peer-refusal',focused);await peer.close();await focused.getByRole('button',{name:'Chat',exact:true}).tap();await page.reload();await chatReady();await openX(name,'','Teaching portfolio','project',2);await pick(name,date(1),'Pending',2);
  }
  stage='confirmed actual one-off reference, receipt and ordinary card';await b('Confirm Agenda link').tap();await receipt.waitFor();await receipt.getByText('Agenda task linked on this device.',{exact:true}).waitFor();assert.deepEqual(writes,[]);let saved=await verifySaved(original,'Teaching portfolio',name,date(1));await snap('receipt',receipt);await b('Open saved card').tap();await heading('Teaching portfolio').waitFor();await panel.getByText(fmt(date(1))+' · Pending',{exact:true}).waitFor();assert.equal(await page.getByText(/profile calendar changed|Nothing was saved/).count(),0,'a successful receipt must not show a contradictory stale-card banner');assert.deepEqual(await read(),saved);await snap('ordinary-linked',panel.getByText(fmt(date(1))+' · Pending',{exact:true}));
  await b('Chat').tap();await chatReady();
  stage='duplicate already linked refuses, separate earlier occurrence is distinct';await openX(name,date(1));await panel.getByText('Already linked',{exact:true}).waitFor();assert(await panel.getByRole('radio').isDisabled());assert(await b('Review selected task').isDisabled());await close();assert.deepEqual(await read(),saved);
  await openX(name,today);await pick(name,today);await b('Confirm Agenda link').tap();await receipt.waitFor();saved=await verifySaved(saved,'Teaching portfolio',name,today);await b('Back to Chat').tap();await chatReady();
  if(w===390){
   stage='actual historical and far one-off references, distinct exact exam';await openX('Birch archived history',date(-12));await pick('Birch archived history',date(-12),'Checked off');await b('Confirm Agenda link').tap();await receipt.waitFor();saved=await verifySaved(saved,'Teaching portfolio','Birch archived history',date(-12));await b('Back to Chat').tap();await chatReady();
   await openX('Birch later appointment',date(58));await pick('Birch later appointment',date(58));await b('Confirm Agenda link').tap();await receipt.waitFor();saved=await verifySaved(saved,'Teaching portfolio','Birch later appointment',date(58));await b('Back to Chat').tap();await chatReady();
   await page.goto(site+'#/cards');await b('New card').tap();await b('Exam').tap();await f('Card name').fill('Teaching exam');await b('Save card').tap();await heading('Teaching exam').waitFor();saved=await read();await b('Home').tap();await chat();
   await openX(name,today,'Teaching exam','exam');await pick(name,today);await b('Confirm Agenda link').tap();await receipt.waitFor();saved=await verifySaved(saved,'Teaching exam',name,today);await b('Back to Chat').tap();await chatReady();
  }
  stage='cold actual ordinary status and X named related tasks count';
  await page.goto(site+'#/cards');await b('Open card: Teaching portfolio').tap();await heading('Teaching portfolio').waitFor();await b('Open related Agenda tasks').tap();await panel.getByText(fmt(today)+' · Pending',{exact:true}).waitFor();await panel.getByText(fmt(date(1))+' · Pending',{exact:true}).waitFor();assert.deepEqual(await read(),saved);assert.deepEqual(writes,[]);
  if(w===390){
   stage='actual visibly distinct duplicate destination cards require exact choice';
   for(const [next,due] of [['First separate notes',date(6)],['Second separate notes',date(12)]]){
    await b('New card').tap();await b('Project').tap();await f('Card name').fill('Shared portfolio');await f('Next step').fill(next);await f('Deadline').fill(due);await b('Save card').tap();await heading('Shared portfolio').waitFor();
   }
   const prior=await read(),duplicates=prior.filter(c=>c.title==='Shared portfolio');assert.equal(duplicates.length,2);assert(duplicates.every(c=>!c.taskLinks));await b('Home').tap();await chat();
   const choices=page.getByTestId('chat-agenda-link-choices');let q=queries.length;await ask(cmd(name,today,'Shared portfolio'));await choices.waitFor();assert.equal(await choices.getByRole('radio').count(),2);assert(await choices.getByRole('button',{name:'Review selected card',exact:true}).isDisabled());assert.equal(q,queries.length);assert.deepEqual(await read(),prior);
   const wanted=choices.getByRole('radio',{name:new RegExp('Shared portfolio, '+fmt(date(12))+'$')});await touch(wanted);await wanted.tap();await snap('duplicate-destination',wanted);await choices.getByRole('button',{name:'Review selected card',exact:true}).tap();await focused.waitFor();await panel.getByText('1 matching one-off task',{exact:true}).waitFor();await focused.getByText('Project · Deadline '+fmt(date(12)),{exact:true}).waitFor();await pick(name,today);await b('Confirm Agenda link').tap();await receipt.waitFor();
   const chosenCard=duplicates.find(c=>c.nextStep==='Second separate notes');saved=await read();const after=saved.find(c=>c.id===chosenCard.id);assert.equal(after.taskLinks.length,1);assert.equal(after.taskLinks[0].titleAtLink,name);assert.equal(after.taskLinks[0].dayAtLink,today);assert.deepEqual(saved.map(c=>c.id===after.id?{...c,taskLinks:chosenCard.taskLinks}:c),prior.map(c=>c.id===after.id?{...c,taskLinks:chosenCard.taskLinks}:c));await b('Back to Chat').tap();await chatReady();
  }
  if(w===430){stage='another credential owner cannot read/link first card';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await chat();const q=queries.length;await ask(cmd(name,today));await page.getByText(/couldn’t verify one or more eligible saved cards/).last().waitFor();assert.equal(await focused.count(),0);assert.equal(queries.length,q);assert.deepEqual(await read(),saved);}
  assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert(exactReads.every(r=>r.owner==='eq.'+owner));console.log(w+'px actual X exact saved Agenda→card link, no create/check/reward, explicit choice/cancel/receipt/cold/peer/owner guards PASS');
 }catch(e){console.error('FAILED',stage,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-4500));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
 finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
