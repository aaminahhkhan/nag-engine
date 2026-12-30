const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-named-deadline';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});const day=n=>new Date(Date.parse('2026-12-23T00:00:00Z')+n*86400000).toISOString().slice(0,10);
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,timezoneId:w===430?'America/New_York':'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),panel=page.getByTestId('chat-project-brief'),detail=page.getByTestId('project-card-detail'),lib=page.getByTestId('project-card-library'),errors=[],external=[],writes=[];
let step='login';
const send=async msg=>{await f('Message X').waitFor();await f('Message X').fill(msg);await b('Send message').tap();};
const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
const readyChat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor();await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Plan a saved next step').waitFor();await page.waitForFunction(()=>document.querySelector('[aria-label="Plan a saved next step"]')?.getAttribute('aria-disabled')!=='true');await b('Close quick actions').tap();};
const read=k=>page.evaluate(k=>localStorage.getItem(k),k),ptext=n=>panel.getByText(n,{exact:true});
const ask=async msg=>{await send(msg);await panel.getByRole('heading',{name:'Saved deadline',exact:true}).waitFor();};
const close=async()=>{await b('Close card overview').tap();await panel.waitFor({state:'hidden'});};
const snap=async n=>{await panel.getByRole('heading',{name:'Saved deadline',exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/'+n+'-'+w+'.png'});};
const colors=l=>l.evaluate(el=>({ink:getComputedStyle(el).color,surface:getComputedStyle(el.parentElement).backgroundColor}));
const contrast=(fg,bg)=>{const luminance=s=>s.match(/\d+/g).slice(0,3).map(Number).map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((a,n,i)=>a+n*[.2126,.7152,.0722][i],0);const v=[luminance(fg),luminance(bg)].sort((a,b)=>b-a);return(v[0]+.05)/(v[1]+.05);};
const paint=async label=>{const c=await colors(ptext(label).first());assert(contrast(c.ink,c.surface)>=4.5,'Countdown contrast '+label);return c.surface;};
try{
 await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===new URL(site).origin)return r.continue();if(u.origin!==fixture){external.push(u.origin);return r.abort();}if(['PATCH','DELETE'].includes(r.request().method())||/\/rpc\/(.*(?:create.*task|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|claim_reward))/.test(u.pathname))writes.push(u.pathname);return r.continue();});
 await page.goto(site);await login('agenda@example.invalid','Agenda Birch');const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner;
 await readyChat();
 step='author actual saved exam and project dates';
 await send('Add cards: exam: Cedar Networks due '+day(37)+'; exam: Cedar alternate due '+day(39)+'; project: Cedar today due '+day(0)+'; exam: Cedar past due '+day(0)+'; project: Cedar undated; project: Cedar closed due '+day(13));
 await page.getByTestId('card-batch-review').waitFor();await b('Save selected cards').tap();await t('Saved 6 new cards. No tasks moved or reminders were scheduled.').waitFor();
 await b('Home').tap();await b('Cards').tap();await lib.waitFor();
 await b('Open card: Cedar past').tap();await b('Edit Cedar past').tap();await f('Deadline').fill(day(-1));await b('Save card').tap();await detail.getByText('1 day past deadline',{exact:true}).waitFor();await b('Show all cards').tap();
 await b('Open card: Cedar closed').tap();await b('Mark complete').tap();await b('Confirm card completion').tap();await b('Reopen').waitFor();await b('Show all cards').tap();
 // The current reviewed creator correctly refuses alias-duplicate names.
 // Simulate an older fictional saved library with a literal suffix alias,
 // without weakening creation validation or fabricating an app write.
 const authored=await read(key);assert.equal(JSON.parse(authored).length,6);
 const original=await page.evaluate(k=>{const rows=JSON.parse(localStorage.getItem(k));const alias=rows.find(c=>c.title==='Cedar alternate');alias.title='Cedar Networks exam';const bytes=JSON.stringify(rows);localStorage.setItem(k,bytes);return bytes;},key);
 const records=JSON.parse(original);assert.equal(records.find(c=>c.title==='Cedar Networks').dueDate,day(37));assert.equal(records.find(c=>c.title==='Cedar Networks exam').dueDate,day(39));assert(records.find(c=>c.title==='Cedar closed').completed);
 await page.reload();await lib.waitFor();await b('Home').tap();await readyChat();
 if(process.env.LIFEQUEST_DEADLINE_BASELINE==='1'){
  await send('How many days until my Cedar Networks exam?');await t('I didn’t quite get that. Are you telling me about something, or asking me to change your plan?').waitFor();assert.equal(await panel.count(),0);assert.equal(await page.getByText('37 days away',{exact:true}).count(),0);await page.screenshot({path:out+'/baseline-'+w+'.png'});console.log('BASELINE: actual saved 29 January exam not returned by natural suffix countdown');return;
 }
 step='unique exact named countdown';await ask('How many days until my exam "Cedar Networks"?');await ptext('37 days away').waitFor();await ptext('29 Jan 2027').waitFor();await t('You have 37 calendar days until your saved date, 29 Jan 2027.').waitFor();await ptext('1 card').waitFor();assert.equal(await ptext('Cedar Networks exam').count(),0);assert.equal(await panel.getByText(/Next step|saved progress entries/).count(),0);
 const open=b('Open Cedar Networks · card 1');let box=await open.boundingBox();assert(box&&box.height>=44&&box.width>=44&&box.x>=0&&box.x+box.width<=w);
 const futurePaint=await paint('37 days away');await snap('named-future');await open.tap();await detail.getByRole('heading',{name:'Cedar Networks',exact:true}).waitFor();await detail.getByText('29 Jan 2027',{exact:false}).first().waitFor();await b('Chat').tap();await f('Message X').waitFor();assert.equal(await read(key),original);
 step='natural suffix and literal alias both exact';await ask('When is my Cedar Networks exam?');await ptext('2 cards · Matching names; choose the right card.').waitFor();await ptext('37 days away').waitFor();await ptext('39 days away').waitFor();await ptext('31 Jan 2027').waitFor();await snap('ambiguous-exact');await b('Open Cedar Networks exam · card 2').tap();await detail.getByRole('heading',{name:'Cedar Networks exam',exact:true}).waitFor();await detail.getByText('31 Jan 2027',{exact:false}).first().waitFor();await b('Chat').tap();
 step='today / past / missing / completed';await ask('What’s the deadline for project Cedar today?');await ptext('Due today').waitFor();await ptext('23 Dec 2026').waitFor();await close();
 await ask('How many days until my Cedar past exam?');await ptext('1 day ago').waitFor();await ptext('22 Dec 2026').waitFor();assert.notEqual(await paint('1 day ago'),futurePaint);await snap('past-deadline');await close();
 await ask('When is project Cedar undated due?');await ptext('No deadline saved').waitFor();await ptext('No countdown').waitFor();assert.notEqual(await paint('No countdown'),futurePaint);await snap('undated');await close();
 await ask('When is my Cedar closed project?');await ptext('Marked complete').first().waitFor();await ptext('5 Jan 2027').waitFor();assert.equal(await panel.getByText(/days away/).count(),0);await close();
 await ask('How many days until my Cedar Net exam?');await ptext('No card matches that exact saved name.').waitFor();await close();
 await send('When is my exam?');await t('Which saved exam or project do you mean? Try “How many days until my Networks exam?” Nothing changed.').waitFor();assert.equal(await panel.count(),0);
 step='discover named date action without an automatic send';
 const userMessages=await page.getByTestId('chat-message-you').count();
 await b('Quick actions').tap();await f('Search X actions').fill('countdown');await b('Find a saved deadline').tap();
 await f('Message X').waitFor();assert.equal(await f('Message X').inputValue(),'How many days until my ');assert.equal(await page.getByTestId('chat-message-you').count(),userMessages);assert.equal(await panel.count(),0);
 await ask('How many days until my exam "Cedar Networks"?');await ptext('37 days away').waitFor();await close();
 assert.equal(await read(key),original);
 if(w===390){
  step='stale exact saved date before opening';await ask('How many days until my exam "Cedar Networks"?');await ptext('37 days away').waitFor();
  const revised=await page.evaluate(k=>{const rows=JSON.parse(localStorage.getItem(k));rows.find(r=>r.title==='Cedar Networks').dueDate='2027-02-01';const bytes=JSON.stringify(rows);localStorage.setItem(k,bytes);return bytes;},key);
  await b('Open Cedar Networks · card 1').tap();await t('The saved cards changed. Reload Cards before choosing a card.').waitFor();assert.equal(await detail.count(),0);assert.equal(await read(key),revised);
  await page.reload();await f('Message X').waitFor();await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Plan a saved next step').waitFor();await page.waitForFunction(()=>document.querySelector('[aria-label="Plan a saved next step"]')?.getAttribute('aria-disabled')!=='true');await b('Close quick actions').tap();
  await ask('How many days until my exam "Cedar Networks"?');await ptext('40 days away').waitFor();await ptext('1 Feb 2027').waitFor();await snap('peer-date-reloaded');await close();
  // Restore the test-only previous local bytes, then reload the verified owner.
  await page.evaluate(({k,v})=>localStorage.setItem(k,v),{k:key,v:original});await page.reload();await f('Message X').waitFor();
 }
 step='foreign owner and cold return';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await readyChat();await ask('When is my exam "Cedar Networks"?');await ptext('No card matches that exact saved name.').waitFor();await close();assert.equal(await read(key),original);
 await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('agenda@example.invalid','Agenda Birch');await page.reload();await t('Agenda Birch').waitFor();await readyChat();await ask('How many days until my exam "Cedar Networks"?');await ptext('37 days away').waitFor();assert.equal(await read(key),original);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(writes,[]);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 console.log('PASS '+w+' real credential named countdown, exact aliases/selection, today/past/undated/completed, stale date/account/cold and no writes');
}catch(e){console.error('FAIL '+step,await page.locator('body').innerText().catch(()=>'').then(x=>x.slice(-2500)),{writes,errors,external});await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});process.exitCode=1;}finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
