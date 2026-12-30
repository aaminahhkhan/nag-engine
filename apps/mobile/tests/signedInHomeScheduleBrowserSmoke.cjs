const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-home-schedule';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});const today=clock.toISOString().slice(0,10);
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage(),errors=[],mutations=[],external=[];
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true});
 const home=page.getByTestId('home-blue-hour'),window=page.getByTestId('home-saved-window'),priority=page.getByTestId('home-priority-task');
 const ask=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
 const chat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor();await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Update a chapter').click({trial:true});await b('Close quick actions').tap();};
 const capture=async name=>{assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await window.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
 let step='sign in';try{
  page.on('pageerror',e=>errors.push(e.message));await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin!==fixture&&u.origin!==new URL(site).origin){external.push(u.origin);return route.abort();}if(u.origin===fixture&&(/\/rpc\/(.*(?:complete_occurrence|uncomplete_occurrence|create_task|task_creation|adjust_trust|purchase|award|claim_reward))/.test(u.pathname)||['PATCH','DELETE'].includes(req.method())))mutations.push(u.pathname);return route.continue();});
  await page.clock.install({time:clock});await page.goto(site);await f('Email').fill('agenda@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Agenda Birch').waitFor();await priority.waitFor();assert.equal(await window.count(),0);await chat();
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner,stored=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key);
  step='real exam and study window';await ask('I have Home schedule exam on 2027-01-04');await heading('Review what’s on your plate').waitFor();await b('Save selected cards').tap();await heading('Review what’s on your plate').waitFor({state:'hidden'});
  await ask('Add chapters to Home schedule exam: Testing / Home review / 20 min');await page.getByTestId('chat-syllabus-review').waitFor();await b('Add 1 selected chapter').tap();await b('Open saved syllabus').tap();await heading('Home schedule exam').waitFor();await b('Open syllabus').tap();await b('Plan study: Home review').tap();await f('Chapter study day').fill(today);await b('Save chapter study block').tap();await t('Study block added to Agenda.').waitFor();await b('Chat').tap();await f('Message X').waitFor();await b('Home').tap();await chat();
  await ask('Plan my study today from 12:00 to 13:00');await f('Free window start').waitFor();await b('Review study times').tap();await page.getByTestId('study-slot-review').getByRole('checkbox',{name:/Choose Testing: Home review at 12:00/}).waitFor();await b('Save selected study times').tap();await t('Study times saved. No reminders were enabled.').waitFor();
  const before=await stored(),exam=before.find(c=>c.title==='Home schedule exam'),session=exam.studyPlan.sessions[0];assert.equal(session.plannedTime,'12:00');assert.equal(session.reminderTime,null);assert.equal(session.complete,false);
  await b('← Home').tap();await window.getByText('Next saved window',{exact:true}).waitFor();await window.getByText('Study · Home schedule exam · 12:00 – 12:20',{exact:true}).waitFor();await priority.waitFor();await capture('home-upcoming-study');
  step='navigation shortcut with a real saved study';const dock=home.getByTestId('home-primary-dock'),beforeDock=await dock.boundingBox();
  await b('Home shortcuts').tap();const cards=b('Cards');await cards.waitFor();await page.clock.runFor(200);
  assert(await cards.evaluate(el=>{const r=el.getBoundingClientRect(),p=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return p===el||el.contains(p);}), 'Shortcuts brings Cards above the dock');
  assert.deepEqual(await dock.boundingBox(),beforeDock,'Shortcuts do not move the fixed dock');await page.screenshot({path:out+'/home-shortcuts-'+w+'.png'});
  await cards.tap();await heading('Your cards').waitFor();await b('Home').tap();await home.waitFor();await window.getByText('Next saved window',{exact:true}).waitFor();
  step='exact current timeline and author rest';await b("Open today's timeline").tap();await page.getByRole('tab',{name:'Timeline',exact:true}).waitFor();await b('Open Testing: Home review · Study · Home schedule exam').waitFor();
  await b('← Home').tap();await chat();await ask('Set aside time for rest today at 12:30 for 20 min');await f('Window start').waitFor();await b('Save window').tap();await b('Chat').tap();await f('Message X').waitFor();await b('Home').tap();await home.waitFor();
  step='clock enters study';await page.clock.fastForward(61*60000);await window.getByText('Study time set aside',{exact:true}).waitFor();await window.getByText('Study · Home schedule exam · 12:00 – 12:20',{exact:true}).waitFor();assert.equal(await priority.count(),0);await capture('home-current-study');assert.deepEqual(await stored(),before);
  // Real completion in the actual Agenda timeline removes the active study
  // from Home without checking a task or claiming reward.
  await b("Open today's timeline").tap();const mark=page.getByRole('checkbox',{name:'Complete study: Testing: Home review',exact:true});await mark.tap();await page.getByRole('checkbox',{name:'Undo study: Testing: Home review',exact:true}).waitFor();await b('← Home').tap();
  await window.getByText('Next saved window',{exact:true}).waitFor();await window.getByText('Rest · 12:30 – 12:50',{exact:true}).waitFor();await priority.waitFor();assert.equal((await stored()).find(c=>c.id===exam.id).studyPlan.sessions[0].complete,true);
  await b("Open today's timeline").tap();await page.getByRole('checkbox',{name:'Undo study: Testing: Home review',exact:true}).tap();await mark.waitFor();await b('← Home').tap();await window.getByText('Study time set aside',{exact:true}).waitFor();assert.equal(await priority.count(),0);
  step='clock enters rest, then clears';await page.clock.fastForward(30*60000);await window.getByText('Time set aside',{exact:true}).waitFor();await window.getByText('Rest · 12:30 – 12:50',{exact:true}).waitFor();assert.equal(await priority.count(),0);await capture('home-current-rest');await page.clock.fastForward(20*60000);await window.waitFor({state:'hidden'});await priority.waitFor();assert.equal((await stored()).find(c=>c.id===exam.id).studyPlan.sessions[0].complete,false);
  await page.reload();await home.waitFor();await priority.waitFor();assert.equal(await window.count(),0);
  step='actual saved nearby deadlines with exact Home navigation';await chat();
  await ask('Add cards: project: Home report due today; exam: Home viva due tomorrow');await heading('Review your new cards').waitFor();await b('Save selected cards').tap();await heading('Review your new cards').waitFor({state:'hidden'});
  const nearby=await stored();assert.equal(nearby.find(c=>c.title==='Home report').dueDate,today);assert.equal(nearby.find(c=>c.title==='Home viva').dueDate,new Date(Date.parse(today+'T00:00Z')+86400000).toISOString().slice(0,10));
  await b('Home').tap();const deadline=home.getByTestId('home-card-deadline');await deadline.waitFor();await deadline.getByText('Project · Due today',{exact:true}).waitFor();await deadline.getByText('Home report',{exact:true}).waitFor();assert.match(await deadline.innerText(),/1 other saved date/);
  const tile=await deadline.boundingBox();assert(tile&&tile.height>=44&&tile.x>=0&&tile.x+tile.width<=w);await deadline.scrollIntoViewIfNeeded();await page.clock.runFor(100);await page.screenshot({path:out+'/home-near-deadline-'+w+'.png'});assert.deepEqual(await stored(),nearby);
  await b('Open saved deadline: Home report').tap();await heading('Home report').waitFor();assert.equal(await heading('Home viva').count(),0);assert.deepEqual(await stored(),nearby);
  await page.getByRole('tab',{name:'Card overview',exact:true}).tap();await b('Edit Home report').tap();await f('Deadline').fill('2027-01-10');await b('Save card').tap();await heading('Home report').waitFor();await b('Home').tap();
  await deadline.getByText('Exam · Tomorrow',{exact:true}).waitFor();await deadline.getByText('Home viva',{exact:true}).waitFor();assert.equal((await stored()).find(c=>c.title==='Home report').dueDate,'2027-01-10');
  await page.reload();await deadline.getByText('Home viva',{exact:true}).waitFor();
  if(w===430){
    step='changed bytes refuse stale Home card shortcut without writing';
    const raw=await page.evaluate(k=>localStorage.getItem(k),key);
    await page.evaluate(k=>{const current=JSON.parse(localStorage.getItem(k));current.find(c=>c.title==='Home viva').title='Peer changed exam';localStorage.setItem(k,JSON.stringify(current));},key);
    await b('Open saved deadline: Home viva').tap();await t('Saved cards changed or could not be checked. Open Cards to review them.').waitFor();assert.equal(await home.isVisible(),true);assert.equal((await stored()).some(c=>c.title==='Peer changed exam'),true);
    await page.evaluate(({key,raw})=>localStorage.setItem(key,raw),{key,raw});await page.reload();await deadline.getByText('Home viva',{exact:true}).waitFor();
  }
  step='exact Home shortcut current card and no mutation';const finalCards=await stored();await b('Open saved deadline: Home viva').tap();await heading('Home viva').waitFor();assert.deepEqual(await stored(),finalCards);await b('Home').tap();await deadline.getByText('Home viva',{exact:true}).waitFor();
  assert.deepEqual(mutations,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log(w+'px actual Home: current/upcoming authored study and protected rest, profile-zone clock, real timeline, completion/undo, nearby card deadline priority, exact stale-safe card navigation and cold readback, no task/reward writes PASS');
 }catch(e){console.error('Failed',step,await page.locator('body').innerText().catch(()=>''));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
