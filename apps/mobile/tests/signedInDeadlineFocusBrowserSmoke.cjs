const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?640:w===360?780:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-deadline-focus';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
const day=n=>new Date(Date.parse('2026-12-23T00:00:00Z')+n*86400000).toISOString().slice(0,10);
(async()=>{
 const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'America/New_York':'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),panel=page.getByTestId('chat-deadline-focus'),detail=page.getByTestId('project-card-detail'),lib=page.getByTestId('project-card-library'),errors=[],external=[],writes=[];
 let step='login';
 const send=async msg=>{await f('Message X').waitFor();await f('Message X').fill(msg);await b('Send message').tap();};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const readyChat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor();await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Plan a saved next step').waitFor();await page.waitForFunction(()=>document.querySelector('[aria-label="Plan a saved next step"]')?.getAttribute('aria-disabled')!=='true');await b('Close quick actions').tap();};
 const read=k=>page.evaluate(k=>localStorage.getItem(k),k),ptext=n=>panel.getByText(n,{exact:true});
 const ask=async(msg,heading='Next saved exam')=>{await send(msg);await panel.getByRole('heading',{name:heading,exact:true}).waitFor();};
 const close=async()=>{await b('Close deadline review').tap();await panel.waitFor({state:'hidden'});};
 const snap=async name=>{await panel.getByRole('heading').first().scrollIntoViewIfNeeded();await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
 const baselineSnap=async(name,locator)=>{await locator.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
 const rowTitles=async()=>panel.getByTestId('deadline-focus-title').allTextContents();
 const select=async name=>{await panel.getByRole('tab',{name,exact:true}).tap();assert.equal(await panel.getByRole('tab',{name,exact:true}).getAttribute('aria-selected'),'true');};
 const pagerContrast=async label=>{const control=b(label);const {fg,bg}=await control.evaluate(el=>({fg:getComputedStyle(el.querySelector('[dir=auto]')||el.firstElementChild||el).color,bg:getComputedStyle(el).backgroundColor}));const lum=x=>x.match(/\d+/g).slice(0,3).map(Number).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);const values=[lum(fg),lum(bg)].sort((a,b)=>b-a),ratio=(values[0]+.05)/(values[1]+.05);assert(ratio>=4.5,label+' readable contrast '+ratio+' '+fg+' on '+bg);console.log('PAGER CONTRAST '+label+' '+ratio.toFixed(2));};
 const open=async (title,index)=>{await panel.getByRole('button',{name:'Open '+title+' · card '+index,exact:true}).tap();await detail.getByRole('heading',{name:title,exact:true}).waitFor();};
 try{
  await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===new URL(site).origin)return r.continue();if(u.origin!==fixture){external.push(u.origin);return r.abort();}if(['PATCH','DELETE'].includes(r.request().method())||/\/rpc\/(.*(?:create.*task|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|claim_reward))/.test(u.pathname))writes.push(u.pathname);return r.continue();});
  await page.goto(site);await login('agenda@example.invalid','Agenda Birch');const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner;
  await readyChat();
  step='author six cards and exact date/importance/next step';
  await send('Add cards: exam: Cedar Networks due '+day(2)+'; exam: Cedar Database due '+day(2)+'; exam: Cedar past due '+day(0)+'; exam: Cedar undated; exam: Cedar later due '+day(8)+'; project: Cedar portfolio due '+day(1));
  await page.getByTestId('card-batch-review').waitFor();await b('Save selected cards').tap();await t('Saved 6 new cards. No tasks moved or reminders were scheduled.').waitFor();
  await b('Home').tap();await b('Cards').tap();await lib.waitFor();
  await b('Open card: Cedar past').tap();await b('Edit Cedar past').tap();await f('Deadline').fill(day(-1));await b('Save card').tap();await detail.getByText('1 day past deadline',{exact:true}).waitFor();await b('Show all cards').tap();
  await b('Open card: Cedar later').tap();await b('Edit Cedar later').tap();await f('Next step').fill('Practise the saved sample');await page.getByRole('checkbox',{name:'Mark card important',exact:true}).tap();await b('Save card').tap();await detail.getByTestId('card-important').waitFor();await b('Show all cards').tap();
  await b('Open card: Cedar Networks').tap();await b('Edit Cedar Networks').tap();await f('Next step').fill('Review routing notes');await b('Save card').tap();await detail.getByText('Next: Review routing notes',{exact:true}).waitFor();
  await b('Home').tap();await readyChat();
  // Exactly six authored cards, unchanged during the read-only checks.
  const original=await read(key),records=JSON.parse(original);assert.equal(records.length,6);assert.equal(records.filter(r=>r.kind==='exam'&&r.dueDate===day(2)).length,2);assert(records.find(r=>r.title==='Cedar later').important);
  if(process.env.LIFEQUEST_DEADLINE_FOCUS_BASELINE==='1'){
   step='baseline next exam selects one tie';
   await send('What is my next exam?');
   const old=t('“Cedar Database” is on 25 Dec 2026.');await old.waitFor();assert.equal(await panel.count(),0);await baselineSnap('before-single',old);
   step='baseline natural countdown misreads next as a literal title';
   await send('How many days until my next exam?');const named=page.getByTestId('chat-project-brief');await named.getByText('No card matches that exact saved name.',{exact:true}).waitFor();await baselineSnap('before-countdown',named.getByRole('heading'));await b('Close card overview').tap();
   step='baseline priority natural language fallback';
   await send('Which exam should I focus on first?');const fallback=page.getByText(/I didn’t quite get that|I’m not sure what you mean|I don’t want to guess and get it wrong/).last();await fallback.waitFor();await baselineSnap('before-focus',fallback);assert.equal(await panel.count(),0);assert.equal(await read(key),original);
   console.log('BASELINE '+w+' tied next exam lost, next countdown misread as title and explicit exam focus not understood');return;
  }
  step='next exam all ties, exact date and no arbitrary pick';
  await ask('When is my next exam?');await ptext('2 exams share the next saved date.').waitFor();assert.deepEqual(await rowTitles(),['Cedar Database','Cedar Networks']);await ptext('2 days away').first().waitFor();await ptext('25 Dec 2026').first().waitFor();await ptext('Review routing notes').waitFor();
  for(const tab of ['Next date 2','Date review 2','Important 1']){const box=await panel.getByRole('tab',{name:tab,exact:true}).boundingBox();assert(box&&box.height>=44&&box.width>=44&&box.x>=0&&box.x+box.width<=w,tab);}
  if(w===430){const nextTab=panel.getByRole('tab',{name:'Next date 2',exact:true}),reviewTab=panel.getByRole('tab',{name:'Date review 2',exact:true}),importantTab=panel.getByRole('tab',{name:'Important 1',exact:true});await nextTab.focus();await page.keyboard.press('ArrowRight');await ptext('Cedar past').waitFor();assert.equal(await reviewTab.getAttribute('aria-selected'),'true');await page.keyboard.press('End');await ptext('Cedar later').waitFor();assert.equal(await importantTab.getAttribute('aria-selected'),'true');await page.keyboard.press('Home');await ptext('Cedar Database').waitFor();assert.equal(await nextTab.getAttribute('aria-selected'),'true');}
  await snap('next-exam');
  if(w===360){
   step='profile UTC midnight invalidates focused compare while browser is in another zone';
   assert.equal(clock.toISOString(),'2026-12-23T23:55:00.000Z');
   const moved=await fetch(fixture+'/qa/advance-calendar',{method:'POST',headers:{apikey:'local-signed-in-fixture-only','Content-Type':'application/json','X-LifeQuest-QA-Control':'local-fixture-clock'},body:JSON.stringify({expected_now:clock.toISOString().replace('.000Z','+00:00'),seconds:360})});assert.equal(moved.status,200,await moved.clone().text());
   await page.clock.fastForward(360000);await ptext('Your saved cards or profile changed. Ask again when they are ready.').waitFor();assert.deepEqual(await rowTitles(),[]);assert.equal(await panel.getByRole('button',{name:/Open Cedar/}).count(),0);await snap('midnight-refused');await close();
   await page.reload();await f('Message X').waitFor();await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await page.waitForFunction(()=>document.querySelector('[aria-label="Plan a saved next step"]')?.getAttribute('aria-disabled')!=='true');await b('Close quick actions').tap();
   await ask('When is my next exam?');assert.deepEqual(await rowTitles(),['Cedar Database','Cedar Networks']);await ptext('1 day away').first().waitFor();await ptext('25 Dec 2026').first().waitFor();await snap('midnight-reasked');assert.equal(await read(key),original);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS 360 profile midnight stale refusal then exact fresh one-day countdown, browser-zone independence, no mutations');return;
  }
  if(w===320){
   const head=panel.getByTestId('blue-hour-screen-header'),tabs=panel.getByRole('tablist');
   const headBefore=await head.boundingBox(),tabsBefore=await tabs.boundingBox();
   await panel.getByRole('button',{name:'Open Cedar Networks · card 2',exact:true}).scrollIntoViewIfNeeded();
   assert.equal((await head.boundingBox()).y,headBefore.y);assert.equal((await tabs.boundingBox()).y,tabsBefore.y);assert(await b('Close deadline review').isVisible());
   await snap('fixed-navigation');
  }
  await select('Date review 2');assert.deepEqual(await rowTitles(),['Cedar past','Cedar undated']);await ptext('1 day ago').waitFor();await ptext('No deadline saved').waitFor();await snap('date-review');
  await select('Important 1');assert.deepEqual(await rowTitles(),['Cedar later']);await ptext('Practise the saved sample').waitFor();await ptext('8 days away').waitFor();await snap('important');await open('Cedar later',1);await detail.getByTestId('card-important').waitFor();await b('Chat').tap();assert.equal(await read(key),original);
  step='plain natural countdown and exact project scope';
  await ask('How many days until my next exam?');await ptext('2 exams share the next saved date.').waitFor();await close();
  await ask('When is my next deadline?','Next saved deadline');assert.deepEqual(await rowTitles(),['Cedar portfolio']);await ptext('1 day away').waitFor();await close();
  await ask('When is my next project due?','Next saved project');assert.deepEqual(await rowTitles(),['Cedar portfolio']);await close();
  step='priority wording and quick action';await ask('Which exam should I focus on first?','Exam priorities');await ptext('2 exams share the next saved date.').waitFor();await snap('priority');
  if(w===430){await page.keyboard.press('Escape');await panel.waitFor({state:'hidden'});await f('Message X').waitFor();}
  else await close();
  const count=await page.getByTestId('chat-message-you').count();await b('Quick actions').tap();await f('Search X actions').fill('prioritize exams');await b('Compare card priorities').tap();await panel.getByRole('heading',{name:'Card priorities',exact:true}).waitFor();assert.equal(await page.getByTestId('chat-message-you').count(),count+1);await close();assert.equal(await read(key),original);
  if(w===390){
   step='peer storage change invalidates current panel and rejects opening';await ask('When is my next exam?');
   const newer=await page.evaluate(k=>{const before=localStorage.getItem(k),rows=JSON.parse(before);rows.find(r=>r.title==='Cedar Networks').dueDate='2026-12-23';const bytes=JSON.stringify(rows);localStorage.setItem(k,bytes);window.dispatchEvent(new StorageEvent('storage',{key:k,oldValue:before,newValue:bytes}));return bytes;},key);
   await ptext('Your saved cards or profile changed. Ask again when they are ready.').waitFor();assert.equal(await panel.getByRole('button',{name:/Open Cedar/}).count(),0);await snap('stale');await close();await page.reload();await f('Message X').waitFor();
   await ask('When is my next exam?');assert.deepEqual(await rowTitles(),['Cedar Networks']);await ptext('Due today').waitFor();await snap('due-today');await close();assert.equal(await read(key),newer);
   await page.evaluate(({k,v})=>localStorage.setItem(k,v),{k:key,v:original});await page.reload();await f('Message X').waitFor();
  }
  step='foreign owner empty, restored exact owner';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await readyChat();await ask('Which exam should I focus on first?','Exam priorities');await ptext('No upcoming exam dates saved.').waitFor();assert.deepEqual(await rowTitles(),[]);await snap('empty-owner');await close();assert.equal(await read(key),original);
  await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('agenda@example.invalid','Agenda Birch');await page.reload();await t('Agenda Birch').waitFor();await readyChat();await ask('When is my next exam?');assert.deepEqual(await rowTitles(),['Cedar Database','Cedar Networks']);assert.equal(await read(key),original);
  if(w===430){
   step='actual large same-date set, paging, completed exclusion';
   await close();
   await send('Add cards: exam: Alder first due '+day(2)+'; exam: Birch second due '+day(2)+'; exam: Dogwood fourth due '+day(2)+'; exam: Elm fifth due '+day(2)+'; exam: Fir sixth due '+day(2)+'; exam: Cedar complete today due '+day(0));
   await page.getByTestId('card-batch-review').waitFor();await b('Save selected cards').tap();await t('Saved 6 new cards. No tasks moved or reminders were scheduled.').waitFor();
   await b('Home').tap();await b('Cards').tap();await lib.waitFor();await b('Open card: Cedar complete today').tap();await b('Mark complete').tap();await b('Confirm card completion').tap();await b('Reopen').waitFor();await b('Home').tap();await readyChat();
   const extended=await read(key);assert.equal(JSON.parse(extended).length,12);assert(JSON.parse(extended).find(c=>c.title==='Cedar complete today').completed);
   await ask('How many days until my next exam?');await ptext('7 exams share the next saved date.').waitFor();assert.deepEqual(await rowTitles(),['Alder first','Birch second','Cedar Database','Cedar Networks']);await ptext('Page 1 of 2').waitFor();await pagerContrast('Next page');await pagerContrast('Previous page');await snap('tie-page-one');
   await b('Next page').tap();await ptext('Page 2 of 2').waitFor();assert.deepEqual(await rowTitles(),['Dogwood fourth','Elm fifth','Fir sixth']);assert(await b('Next page').isDisabled());await pagerContrast('Previous page');await pagerContrast('Next page');await snap('tie-page-two');
   await open('Fir sixth',7);await b('Chat').tap();assert.equal(await read(key),extended);
  }
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(writes,[]);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);console.log('PASS '+w+' saved deadline comparison, ties, independent priority/date review, exact card, stale owner and cold reload; no mutations');
 }catch(e){console.error('FAIL '+step,await page.locator('body').innerText().catch(()=>'').then(x=>x.slice(-3500)),{errors,external,writes});await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});console.error(e);process.exitCode=1;}
 finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
