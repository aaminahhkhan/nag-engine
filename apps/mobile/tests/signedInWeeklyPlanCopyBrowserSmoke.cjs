const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-week-copy';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});const date=n=>new Date(+clock+n*86400000).toISOString().slice(0,10);
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},timezoneId:w===430?'America/Los_Angeles':'UTC',isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference',acceptDownloads:true}),page=await ctx.newPage();
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),h=n=>page.getByRole('heading',{name:n,exact:true}),week=page.getByTestId('weekly-life-overview'),copy=page.getByTestId('weekly-plan-copy');
const errors=[],writes=[],external=[],downloads=[];let step='sign in';
await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));page.on('download',d=>downloads.push(d));
await ctx.route('**/*',r=>{const req=r.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return r.continue();if(u.origin!==fixture){external.push(u.origin);return r.abort();}if(['PATCH','DELETE'].includes(req.method())||/\/rpc\/.*(?:complete_occurrence|uncomplete_occurrence|create.*task|adjust_trust|award|purchase|claim_reward)/.test(u.pathname))writes.push(u.pathname);return r.continue();});
const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
const ask=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
const chat=async()=>{if(await f('Message X').isVisible())return;const home=b('Chat with X');if(await home.isVisible())await home.tap();else await b('Chat').tap();await f('Message X').waitFor();};
const shot=async name=>{assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
const file=async expected=>{const event=page.waitForEvent('download',{timeout:18000});await b('Confirm save text file').tap();const download=await event;assert.equal(download.suggestedFilename(),expected);const path=out+'/'+w+'-'+expected;await download.saveAs(path);await t('Plan download started.').waitFor();return fs.readFileSync(path,'utf8');};
const owner=()=>page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
try{
 await page.goto(site);await login('agenda@example.invalid','Agenda Birch');const id=await owner(),key='@lifequest/project-cards/v1/'+id,protectedKey='@lifequest/protected-time/v1/'+id;
 await chat();await ask('Add cards: project: Fictional copy report due tomorrow; exam: Fictional later exam due 2027-01-10');await h('Review your new cards').waitFor();await b('Save selected cards').tap();await h('Review your new cards').waitFor({state:'hidden'});
 if(w===390){
  await b('Home').tap();await b('Cards').tap();await b('Open card: Fictional later exam').tap();await page.getByRole('tab',{name:'Card plan',exact:true}).tap();await b('Weekly study plan').tap();await f('Study day').fill(date(0));await f('Study topic').fill('Fictional copy study');await f('Study minutes').fill('30');await b('Add study session').tap();await t('Study session saved').waitFor();await b('Home').tap();await chat();
 }
 await ask('Set aside time for rest today at 12:30 for 20 min');await f('Window start').waitFor();await b('Save window').tap();await chat();
 if(w===390){
  await ask('Private reminder: Fictional copy medicine every day at 18:00 starting today');await page.getByTestId('medication-reminder-editor').waitFor();
  await f('Dose as written').fill('fictional-copy-dose');await f('Dose unit').fill('sample-only');await f('Medication instruction source').fill('fictional-copy-source');await b('Save reminder').tap();
  await t('Your private reminder is saved on this device. I won’t include its details in chat.').waitFor();
 }
 step='week view';await ask('Show my week');await week.waitFor();await week.getByTestId('week-day-'+date(0)).getByRole('button').first().tap();await week.getByText('12:30 · Rest',{exact:true}).waitFor();
 if(w===390)await week.getByTestId('week-day-'+date(0)).getByTestId('week-entry-private-reminder').waitFor();
 if(process.env.LIFEQUEST_WEEK_COPY_BEFORE==='1'){assert.equal(await b('Save plan as text').count(),0);await week.getByTestId('week-day-'+date(0)).scrollIntoViewIfNeeded();await shot('baseline');console.log('BASELINE: saved week view had no portable plan copy');return;}
 const before=await page.evaluate(({key,protectedKey})=>[localStorage.getItem(key),localStorage.getItem(protectedKey)],{key,protectedKey});
 step='review and cancel';await b('Save plan as text').scrollIntoViewIfNeeded();const box=await b('Save plan as text').boundingBox();assert(box&&box.height>=44&&box.width>=44);
 await b('Save plan as text').tap();await h('Save a private plan copy').waitFor();await copy.scrollIntoViewIfNeeded();await shot('review');
 await b('Close copy review').tap();assert.equal(downloads.length,0);
 step='save seven days';await b('Save plan as text').tap();
 if(w===320){
  await b('Preview copied text').tap();await t('Page 1 of 2').waitFor();assert(await b('Previous page').isDisabled());await b('Next page').tap();await t('Page 2 of 2').waitFor();await copy.getByTestId('plan-copy-text-preview').getByText(/2026-12-29/).waitFor();assert(await b('Next page').isDisabled());await b('Previous page').tap();await t('Page 1 of 2').waitFor();await b('Hide copied text').tap();
 }
 const text=await file('lifequest-plan-'+date(0)+'-to-'+date(6)+'.txt');
 assert(text.includes('Birch chat check')&&text.includes('Fictional copy report')&&text.includes('Birch review homework')&&text.includes('Profile timezone: UTC'));
 if(w===390)assert(text.includes('Fictional copy study')&&text.includes('Cards only'));assert(!text.includes('Protected time: Rest')&&!text.includes(id)&&!text.includes('Fictional copy medicine')&&!text.includes('fictional-copy-dose')&&!text.includes('fictional-copy-source'));assert.match(text,/Private reminders, prayers, and X check-ins are omitted/);
 await b('Close copy review').tap();await b('Save plan as text').tap();await copy.getByRole('radio',{name:'23 Dec 2026',exact:true}).tap();await copy.getByRole('checkbox',{name:'Include protected time titles',exact:true}).tap();await copy.scrollIntoViewIfNeeded();await shot('selected-day');await b('Preview copied text').tap();await copy.getByTestId('plan-copy-text-preview').getByText(/Protected time: Rest/).waitFor();await copy.getByTestId('plan-copy-text-preview').scrollIntoViewIfNeeded();await shot('preview');await b('Hide copied text').tap();
 const selected=await file('lifequest-plan-'+date(0)+'.txt');assert(selected.includes('12:30–12:50 · Protected time: Rest'));assert(!selected.includes('Fictional copy medicine')&&!selected.includes('fictional-copy-dose'));assert(selected.includes('Birch chat check')&&!selected.includes('Fictional copy report')&&!selected.includes(date(1)));
 assert.deepEqual(await page.evaluate(({key,protectedKey})=>[localStorage.getItem(key),localStorage.getItem(protectedKey)],{key,protectedKey}),before);
 if(w===390){
  step='stale private card';await b('Close copy review').tap();await b('Save plan as text').tap();
  // An independent tab changes exact saved source between review and copy confirmation.
  const peerURL=site+'week-copy-peer.html';await ctx.route(peerURL,r=>r.fulfill({contentType:'text/html',body:'<title>Fictional peer</title>'}));const peer=await ctx.newPage();await peer.goto(peerURL);
  await peer.evaluate(k=>{const rows=JSON.parse(localStorage.getItem(k));rows.find(c=>c.title==='Fictional copy report').title='Peer changed copy report';localStorage.setItem(k,JSON.stringify(rows));},key);await peer.close();
  await b('Confirm save text file').tap();await page.getByText(/The saved plan changed. Close this review and refresh before saving.|Your saved calendar changed or couldn’t load. Close this and ask again after refreshing./).first().waitFor();assert.equal(downloads.length,2);
  await page.reload();await f('Message X').waitFor();await b('Home').tap();await t('Birch chat check').waitFor();await b('Cards').tap();await b('Open card: Peer changed copy report').waitFor();await b('Home').tap();await t('Birch chat check').waitFor();await chat();await ask('Show my schedule tomorrow');const day=page.getByTestId('dated-life-overview');await day.waitFor();await b('Save plan as text').tap();const updated=await file('lifequest-plan-'+date(1)+'.txt');assert(updated.includes('Peer changed copy report')&&!updated.includes('Fictional copy report')&&!updated.includes('Birch chat check'));
 }
 if(w===430){step='owner switch';await b('Close weekly overview').tap();await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await login('returning@example.invalid','Returning River');await t('River private task').waitFor();await b('Cards').tap();await t('No cards yet. Add an exam or ongoing project when you’re ready.').waitFor();await b('Home').tap();await t('River private task').waitFor();await chat();await ask('Show my week');await b('Save plan as text').tap();const text=await file('lifequest-plan-'+date(0)+'-to-'+date(6)+'.txt');assert(text.includes('River private task'));assert(!text.includes('Birch')&&!text.includes('Fictional copy report')&&!text.includes(id));}
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS '+w+' actual credential private week/day text download, exact include scope, cancellation, peer/account guard and no task/reward writes');
}catch(e){console.error('FAIL '+step,await page.locator('body').innerText().catch(()=>''),{writes,errors,external,downloads:downloads.length});await shot('failed').catch(()=>{});throw e;}finally{await ctx.close();await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
