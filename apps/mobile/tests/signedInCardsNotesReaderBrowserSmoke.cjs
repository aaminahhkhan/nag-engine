const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?640:w===430?900:844,site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-direct-notes';
const clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});let step='login';try{
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:'UTC',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage(),errors=[],external=[],writes=[],leaks=[];
 let reading=false;const noteBodies=['Read chapter three','Wrote outline','Archived work note','Checked examples','Earlier private outline','Yesterday private practice'];
 page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',r=>{const req=r.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return r.continue();if(u.origin!==fixture){external.push(u.origin);return r.abort();}if(reading){const body=req.postData()||'';if(noteBodies.some(n=>body.includes(n)||u.href.includes(encodeURIComponent(n))))leaks.push(u.pathname);if(['PATCH','DELETE','PUT'].includes(req.method())||/\/(create_task|complete_occurrence|uncomplete_occurrence|award|adjust_trust|purchase|x_rewards_action|save_reviewed_task_creation)$/.test(u.pathname))writes.push(u.pathname);}return r.continue();});
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),r=n=>page.getByRole('radio',{name:n,exact:true}),tab=n=>page.getByRole('tab',{name:n,exact:true}),reader=page.getByTestId('all-card-notes-screen'),lib=page.getByTestId('project-card-library');
 const snap=n=>page.screenshot({path:out+'/'+n+'-'+w+'.png'});
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const ask=async q=>{await f('Message X').fill(q);await b('Send message').tap();};
 const periodNames=new Set(['Today','Yesterday','This week','7 days','14 days','30 days']);
 const choose=async(n,count)=>{const target=reader.getByRole('tab',{name:n,exact:true}),isPeriod=periodNames.has(n);if(!await target.count())await b(isPeriod?'Change note period':'Filter notes').tap();await target.tap();
  if(isPeriod)await page.waitForFunction(label=>{const trigger=document.querySelector('[aria-label="Change note period"]');return trigger?.getAttribute('aria-expanded')==='false'&&trigger.textContent.startsWith(label+' ');},n);
  else await page.waitForFunction(label=>[...document.querySelectorAll('[role="tab"]')].some(el=>el.getAttribute('aria-label')===label&&el.getAttribute('aria-selected')==='true'),n);
  await reader.getByText(count===0?'No saved notes in this period':count+' saved '+(count===1?'note':'notes'),{exact:true}).waitFor();};
 const open=async()=>{await b('Review progress notes').tap();await reader.waitFor();};
 const close=async()=>{await b('Back to Cards').tap();await lib.waitFor();};
 const visibleControl=async loc=>{await loc.scrollIntoViewIfNeeded();const box=await loc.boundingBox();assert(box&&box.width>=44&&box.height>=44&&box.x>=0&&box.x+box.width<=w+1);assert(await loc.evaluate(el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return hit===el||el.contains(hit);}),await loc.getAttribute('aria-label')+' physically hittable');};
 try{
 await page.clock.install({time:clock});await page.goto(site);await login('agenda@example.invalid','Agenda Birch');
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner;
 const saved=()=>page.evaluate(k=>localStorage.getItem(k),key);
 step='author four cards and notes through reviewed real UI';
 await b('Chat with X').tap();await ask('Add cards: exam: Notes exam due 2027-01-04; project: Notes project | next: Draft outline; project: Notes archive; exam: Notes examples due 2027-01-05');await b('Save selected cards').tap();await t('Saved 4 new cards. No tasks moved or reminders were scheduled.').waitFor();
 await ask('Log progress: exam Notes exam: Read chapter three; project Notes project: Wrote outline; project Notes archive: Archived work note; exam Notes examples: Checked examples');await b('Save 4 progress notes').tap();await t('Saved 4 progress notes on your cards. No tasks, study minutes or reminders changed.').waitFor();
 await b('Home').tap();await b('Cards').tap();await b('Open card: Notes exam').tap();await tab('Card records').tap();
 const history=page.getByTestId('project-progress-history');
 async function backdated(day,note){await history.getByRole('button',{name:'Log progress',exact:true}).tap();await b('Record an earlier day').tap();await f('Date of progress note').fill(day);await f('Progress note').fill(note);await b('Save progress').tap();await history.getByText(note,{exact:true}).waitFor();}
 await backdated('2026-12-03','Earlier private outline');await backdated('2026-12-22','Yesterday private practice');
 await b('Show all cards').tap();await b('Open card: Notes archive').tap();await tab('Card overview').tap();await b('Archive card').tap();await b('Archive this card').tap();await lib.waitFor();await r('Archived cards').waitFor();assert.equal(await r('Archived cards').getAttribute('aria-checked'),'true');
 const original=await saved();const cards=JSON.parse(original);assert.equal(cards.flatMap(c=>c.progress).length,6);assert(cards.find(c=>c.title==='Notes archive').archived);
 step='ordinary archived filter opens all owner notes, defaults to seven inclusive dates';
 reading=true;await visibleControl(b('Review progress notes'));await open();await t('5 saved notes').waitFor();await t('17 Dec 2026 – 23 Dec 2026').waitFor();
 assert.equal(await b('Change note period').getAttribute('aria-expanded'),'false');assert.match(await b('Change note period').innerText(),/7 days/);assert.equal(await f('Message X').count(),0);
 assert.equal(await t('Earlier private outline').count(),0);await snap('direct-week');
 step='select month, complete pagination, verify authored long-range note and exact provenance';
 await choose('30 days',6);await t('24 Nov 2026 – 23 Dec 2026').waitFor();await b('Next notes').tap();await t('Earlier private outline').waitFor();await t('Entered 23 Dec 2026').waitFor();await snap('month-page-2');
 await b('Previous notes').tap();await t('Read chapter three').waitFor();
 await choose('Projects',2);await t('Wrote outline').waitFor();await t('Archived work note').waitFor();await t('Project · Archived · No deadline').waitFor();assert.equal(await t('Read chapter three').count(),0);await b('Filter notes').tap();await snap('project-filter');
 await choose('All cards',6);await choose('Yesterday',1);await t('Yesterday private practice').waitFor();await choose('Date entered',0);await choose('Today',6);await choose('Note date',4);assert.equal(await t('Yesterday private practice').count(),0);
 await choose('This week',5);await choose('14 days',5);await choose('7 days',5);
 for(const loc of [b('Change note period'),b('Filter notes'),b('Back to Cards')])await visibleControl(loc);await b('Change note period').tap();await visibleControl(reader.getByRole('tab',{name:'7 days',exact:true}));await b('Filter notes').tap();await visibleControl(reader.getByRole('tab',{name:'Projects',exact:true}));await visibleControl(reader.getByRole('tab',{name:'Date entered',exact:true}));await b('Filter notes').tap();
 assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));assert.equal(await saved(),original);
 await close();assert.equal(await r('Archived cards').getAttribute('aria-checked'),'true');
 step='current library retains search and selected state; notes stay an all-library read';
 await r('Current cards').tap();await f('Search cards').fill('Notes project');await t('1 matching card in this group').waitFor();await visibleControl(b('Review progress notes'));await snap('cards-with-notes');
 if(w===430){await b('Review progress notes').focus();await page.keyboard.press('Enter');await reader.waitFor();await t('5 saved notes').waitFor();await page.keyboard.press('Escape');await lib.waitFor();await page.waitForFunction(()=>{const el=document.querySelector('[aria-label="Review progress notes"]');return !!el&&(el===document.activeElement||el.contains(document.activeElement));});}else{await open();await t('5 saved notes').waitFor();await close();}
 assert.equal(await f('Search cards').inputValue(),'Notes project');assert.equal(await r('Current cards').getAttribute('aria-checked'),'true');await b('Clear card search').tap();
 assert.equal(await saved(),original);
 step='shared X reader retains its original fixed period and Back to Chat';
 await b('Home').tap();await b('Chat with X').tap();await ask('Show my card notes today');await reader.waitFor();await t('4 saved notes').waitFor();await t('Read chapter three').waitFor();await t('Wrote outline').waitFor();
 assert.equal(await b('Change note period').count(),0);assert.equal(await b('Filter notes').count(),0);
 await reader.getByRole('tab',{name:'Projects',exact:true}).tap();await t('2 saved notes').waitFor();await t('Archived work note').waitFor();await snap('shared-chat-reader');
 await b('Back to Chat').tap();await f('Message X').waitFor();await ask('Show progress notes for exam Notes exam today');
 const named=page.getByTestId('named-card-notes-screen');await named.waitFor();await named.getByText('1 saved note',{exact:true}).waitFor();await named.getByText('Read chapter three',{exact:true}).waitFor();assert.equal(await named.getByText('Wrote outline',{exact:true}).count(),0);await b('Back to Chat').tap();await f('Message X').waitFor();
 await b('Home').tap();await b('Cards').tap();await lib.waitFor();assert.equal(await saved(),original);
 if(w===390){
  step='changed saved bytes refuse next period without showing stale data';
  await open();await t('5 saved notes').waitFor();const changed=await page.evaluate(k=>{const rows=JSON.parse(localStorage.getItem(k));rows.find(c=>c.title==='Notes project').progress[0].note='Peer revised private outline';const bytes=JSON.stringify(rows);localStorage.setItem(k,bytes);return bytes;},key);
  await b('Change note period').tap();await reader.getByRole('tab',{name:'30 days',exact:true}).tap();await t('Saved notes changed').waitFor();assert.equal(await t('Wrote outline').count(),0);assert.equal(await saved(),changed);await snap('stale-refusal');await b('Back to Cards').tap();await b('Try again').tap();await lib.waitFor();await open();await t('Peer revised private outline').waitFor();await close();assert.equal(await saved(),changed);
 }
 if(w===430){
  step='genuine different owner sees only their empty library';
  await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await b('Cards').tap();await open();await t('No saved notes in this period').waitFor();assert.equal(await t('Read chapter three').count(),0);assert.equal(await saved(),original);await snap('other-owner-empty');await close();
 }
 assert.deepEqual(writes,[]);assert.deepEqual(leaks,[]);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
 console.log('CARDS NOTES READER PASS '+w+': ordinary Cards route, six actual authored notes, exact date/filter/basis/pages, archive and library return, no private transmission or reward writes.');
 }catch(e){console.error('STEP '+step,await page.locator('body').innerText().catch(()=>''),JSON.stringify({writes,leaks,errors,external}));await snap('failure').catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
