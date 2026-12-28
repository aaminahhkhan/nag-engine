const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-progress-batch';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});let step='login';try{
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],writes=[],external=[],unexpected=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{const u=new URL(r.url());if(u.origin===fixture&&r.status()>=400)unexpected.push({path:u.pathname,status:r.status()});});
 await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin!==new URL(site).origin&&u.origin!==fixture){external.push(u.origin);return route.abort();}if(u.origin===fixture&&(/\/rpc\/(create_task|create_chat_task_batch|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|delete_task)/.test(u.pathname)||['PATCH','DELETE'].includes(req.method())))writes.push({path:u.pathname,body:req.postDataJSON()});return route.continue();});
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),panel=page.getByTestId('chat-progress-batch');
 const send=async value=>{await f('Message X').fill(value);await b('Send message').tap()};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();await b('Chat with X').tap();await f('Message X').waitFor();};
 try{await page.clock.install({time:clock});await page.goto(site);await login('agenda@example.invalid','Agenda Birch');
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner;
 const store=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key);
 step='create exact saved cards through real reviewed chat';
 await send('Add cards: exam: QA progress Networks due 2027-01-04; project: QA progress Portfolio | next: Draft outline; project: QA progress Extra');
 await page.getByTestId('card-batch-review').waitFor();await b('Save selected cards').tap();await t('Saved 3 new cards. No tasks moved or reminders were scheduled.').waitFor();
 const base=await store();assert.equal(base.filter(x=>x.title.startsWith('QA progress')).length,3);
 step='invalid or unmatched whole list changes nothing';
 await send('Log progress: exam QA progress Networks: Revised chapter 2; project missing: Drafted outline');await page.getByText(/couldn’t match “missing”/).waitFor();assert.equal(await panel.count(),0);
 await send('Log progress: exam QA progress Networks: Revised chapter 2; project');await page.getByText(/I won’t save part of an unclear list/).waitFor();assert.equal(await panel.count(),0);assert.deepEqual(await store(),base);
 step='editable selected notes, no save by conversation';
 await send('Log progress: exam QA progress Networks: Revised chapter 2; project QA progress Portfolio: Finished the outline; project QA progress Extra: Unverified work');
 await panel.waitFor();await panel.getByRole('heading',{name:'What you worked on',exact:true}).waitFor();await b('Go to progress review').tap();
 assert.equal(await panel.getByRole('textbox').count(),0);
 await page.waitForFunction(()=>{const root=document.querySelector('[data-testid="chat-conversation-feed"]'),panel=document.querySelector('[data-testid="chat-progress-batch"]');if(!root||!panel)return false;const f=root.getBoundingClientRect(),save=[...panel.querySelectorAll('[role="button"]')].find(e=>e.textContent==='Save 3 progress notes');if(!save)return false;const r=save.getBoundingClientRect();return r.top>=f.top&&r.bottom<=f.bottom+1;},null,{timeout:5000});
 for(const label of ['Save 3 progress notes','Edit progress note 1']){const button=b(label),box=await button.boundingBox();assert(box&&box.height>=44&&box.width>=44);const contrast=await button.evaluate(el=>{const l=c=>c.match(/\d+/g).slice(0,3).map(v=>Number(v)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);const ink=l(getComputedStyle(el.firstElementChild).color),paper=l(getComputedStyle(el).backgroundColor);return (Math.max(ink,paper)+.05)/(Math.min(ink,paper)+.05)});assert(contrast>=4.5,'Button contrast '+contrast);}
 await page.screenshot({path:out+'/progress-batch-'+w+'.png'});
 await send('yes');await page.getByText(/Your progress review is still open/).waitFor();assert.equal(await f('Message X').inputValue(),'yes');await f('Message X').fill('');
 await b('Edit progress note 1').tap();assert.equal(await f('Progress note 1').inputValue(),'Revised chapter 2');await f('Progress note 1').fill('Reviewed chapter 3');await b('Finish editing note 1').tap();
 await panel.getByRole('checkbox',{name:'Include progress for QA progress Extra',exact:true}).tap();await panel.getByText('23 Dec 2026 · 2 of 3 selected',{exact:true}).waitFor();assert.deepEqual(await store(),base);
 const save=b('Save 2 progress notes');await save.scrollIntoViewIfNeeded();const bounds=await save.boundingBox();assert(bounds&&bounds.height>=44);assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));
 await save.tap();await t('Saved 2 progress notes on your cards. No tasks, study minutes or reminders changed.').waitFor();await panel.waitFor({state:'hidden'});
 const actual=await store(),expected=base.map(card=>{
  const note=card.title==='QA progress Networks'?'Reviewed chapter 3':card.title==='QA progress Portfolio'?'Finished the outline':null;const found=actual.find(x=>x.id===card.id);
  if(!note)return card;
  assert.equal(found.progress.length,card.progress.length+1);assert.ok(found.progress[0].id);return {...card,progress:[{id:found.progress[0].id,date:'2026-12-23',note},...card.progress]};
 });
 assert.deepEqual(actual,expected);assert.notEqual(actual.find(x=>x.title==='QA progress Networks').progress[0].id,actual.find(x=>x.title==='QA progress Portfolio').progress[0].id);
 step='X recalls authored card notes without turning them into task or study credit';
 await send('Show my card notes today');const recap=page.getByText(/You recorded 2 card notes today/);await recap.waitFor();const recapText=await recap.innerText();assert(recapText.includes('QA progress Networks: Reviewed chapter 3'));assert(recapText.includes('QA progress Portfolio: Finished the outline'));assert(!recapText.includes('Unverified work'));assert(recapText.includes('not measured study time'));assert.deepEqual(await store(),actual);await recap.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/progress-recap-'+w+'.png'});
 await send('What did I record on my cards yesterday?');await page.getByText(/You haven’t logged any card notes yesterday/).waitFor();assert.deepEqual(await store(),actual);
 await send('Show my card notes this week');await page.getByText(/You recorded 2 card notes this week so far/).waitFor();assert.deepEqual(await store(),actual);
 step='duplicate second note blocks entire write';
 await send('Log progress: exam QA progress Networks: New note must not leak; project QA progress Portfolio: Finished the outline');await panel.waitFor();await b('Save 2 progress notes').tap();await panel.getByText(/This progress note is already saved for today/).waitFor();assert.deepEqual(await store(),actual);await b('Discard progress review').tap();await panel.waitFor({state:'hidden'});
 step='cold canonical card readback';
 await b('Home').tap();await b('Cards').tap();await b('Open card: QA progress Networks').tap();await page.getByRole('tab',{name:'Card records',exact:true}).tap();await page.getByTestId('project-progress-history').getByText('Reviewed chapter 3',{exact:true}).waitFor();await page.getByTestId('project-progress-history').getByText('Reviewed chapter 3',{exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/progress-saved-'+w+'.png'});
 await page.reload();await b('Open card: QA progress Networks').tap();await page.getByRole('tab',{name:'Card records',exact:true}).tap();await page.getByTestId('project-progress-history').getByText('Reviewed chapter 3',{exact:true}).waitFor();assert.deepEqual(await store(),actual);
 step='explicit historical note and date-versus-entry recall';
 const hist=page.getByTestId('project-progress-history');
 await hist.getByRole('button',{name:'Log progress',exact:true}).tap();await b('Record an earlier day').tap();
 await f('Progress note').fill('Finished a prior outline');await t('Dated 22 Dec 2026 · recorded 23 Dec 2026.').waitFor();
 assert.deepEqual(await store(),actual);
 await page.getByTestId('progress-note-date').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/earlier-note-review-'+w+'.png'});
 await b('Save progress').tap();await t('Progress note saved for 22 Dec 2026. No tasks or rewards changed.').waitFor();
 await hist.getByText('Recorded later on 23 Dec 2026 · Personal note',{exact:true}).waitFor();const dated=await store();
 const latest=dated.find(c=>c.title==='QA progress Networks').progress[0];
 assert.deepEqual(latest,{id:latest.id,date:'2026-12-22',recordedOn:'2026-12-23',note:'Finished a prior outline'});
 assert.deepEqual(dated.map(c=>c.title==='QA progress Networks'?{...c,progress:c.progress.slice(1)}:c),actual);
 await b('Home').tap();await b('Chat with X').tap();await f('Message X').waitFor();
 await send('Show my card notes for yesterday');const datedRecap=page.getByText(/You have 1 card note dated yesterday/);await datedRecap.waitFor();
 assert((await datedRecap.innerText()).includes('(dated 22 Dec 2026, entered 23 Dec 2026): Finished a prior outline'));
 await datedRecap.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/earlier-note-chat-'+w+'.png'});
 const earlierEmpty=page.getByText(/You haven’t logged any card notes yesterday/);const emptyBefore=await earlierEmpty.count();await send('What did I record on my cards yesterday?');await earlierEmpty.nth(emptyBefore).waitFor();
 await send('What did I record on my cards today?');await page.getByText(/You recorded 3 card notes today/).waitFor();
 assert.deepEqual(await store(),dated);
 await b('Home').tap();await b('Cards').tap();await b('Open card: QA progress Networks').tap();await page.getByRole('tab',{name:'Card records',exact:true}).tap();
 await b('Remove progress note: Finished a prior outline').tap();await b('Confirm remove progress note').tap();await t('Progress note removed. Focus and recall records are unchanged.').waitFor();assert.deepEqual(await store(),actual);
 await b('Home').tap();await b('Chat with X').tap();await f('Message X').waitFor();
 if(w===390){
  step='peer edits second card while review is open';await send('Log progress: exam QA progress Networks: Old draft A; project QA progress Portfolio: Old draft B');await panel.waitFor();
  const url=site+'peer-progress.html';await ctx.route(url,r=>r.fulfill({contentType:'text/html',body:'<title>Fictional peer update</title>'}));
  const peer=await ctx.newPage();await peer.goto(url);
  const newer=await peer.evaluate(k=>{const rows=JSON.parse(localStorage.getItem(k));rows.find(x=>x.title==='QA progress Portfolio').nextStep='Newer peer next step';localStorage.setItem(k,JSON.stringify(rows));return rows;},key);
  await peer.close();await b('Save 2 progress notes').tap();await panel.getByText(/Saved cards or your calendar changed|Your saved cards or calendar changed|Could not confirm the save/).waitFor();assert.deepEqual(await store(),newer);
  await b('Discard progress review').tap();await panel.waitFor({state:'hidden'});
 }
 if(w===430){
  step='other owner cannot see prior notes';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');
  // Account transition can display the chat composer before the new owner's
  // card library has hydrated. Prove the new, empty library via its real UI
  // before requiring the precise missing-card refusal (not a loading refusal).
  await b('Home').tap();await b('Cards').tap();await t('No cards yet. Add an exam or ongoing project when you’re ready.').waitFor();await b('Home').tap();await b('Chat with X').tap();
  await send('Log progress: exam QA progress Networks: Other account; project QA progress Portfolio: Other account');await page.getByText(/couldn’t match “QA progress Networks”/).waitFor();assert.equal(await panel.count(),0);assert.deepEqual(await store(),actual);
 }
 assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(external,[]);assert.deepEqual(unexpected,[]);console.log('PASS: saved-card progress batch selected exact notes, duplicate whole-write refusal, cold readback '+w);
 }catch(e){console.error('FAILED at '+step,await page.locator('body').innerText().catch(()=>''),JSON.stringify({errors,writes,external,unexpected}));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
