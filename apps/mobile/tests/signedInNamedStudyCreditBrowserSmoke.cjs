const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright'),{cardSection}=require('./projectNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-named-study';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
const today='2026-12-23',day=n=>new Date(Date.parse(today+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,timezoneId:w===430?'America/New_York':'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),h=n=>page.getByRole('heading',{name:n,exact:true}),panel=page.getByTestId('named-study-credit-screen'),summary=panel.getByTestId('named-study-summary'),replies=page.getByTestId('chat-message-x'),errors=[],external=[],writes=[];
let step='login',track=false;
const send=async msg=>{await f('Message X').waitFor();await f('Message X').fill(msg);await b('Send message').tap();};
const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
const ready=async()=>{await f('Message X').waitFor();await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Plan a saved next step').waitFor();await page.waitForFunction(()=>document.querySelector('[aria-label="Plan a saved next step"]')?.getAttribute('aria-disabled')!=='true');await b('Close quick actions').tap();};
const chat=async()=>{await b('Chat with X').tap();await ready();};
const read=k=>page.evaluate(k=>localStorage.getItem(k),k);
const ask=async msg=>{await send(msg);await panel.waitFor({timeout:30000});};
const close=async()=>{await b('Close study record').tap();await panel.waitFor({state:'detached'});await f('Message X').waitFor();};
const metric=async n=>summary.getByRole('heading',{name:n+' min',exact:true}).waitFor();
const snap=async n=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/'+n+'-'+w+'.png'});};
try{
 await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===new URL(site).origin)return r.continue();if(u.origin!==fixture){external.push(u.origin);return r.abort();}if(track&&(['PATCH','DELETE'].includes(r.request().method())||/\/rpc\/(.*(?:create.*task|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|claim_reward))/.test(u.pathname)))writes.push(u.pathname);return r.continue();});
 await page.goto(site);await login('agenda@example.invalid','Agenda Birch');const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner;
 await chat();
 step='actual authored exam and same-named project, real study check';
 await send('Add cards: exam: Cedar present due '+day(37)+'; project: Cedar present due '+day(38)+' | next: Write demo; exam: Cedar closed due '+day(37)+'; exam: Cedar archive due '+day(37)+'; exam: Cedar old due '+day(37)+'; exam: My Cedar present due '+day(37));
 await page.getByTestId('card-batch-review').waitFor();await b('Save selected cards').tap();await t('Saved 6 new cards. No tasks moved or reminders were scheduled.').waitFor();
 const created=JSON.parse(await read(key)),examId=created.find(c=>c.title==='Cedar present'&&c.kind==='exam').id;
 await b('Home').tap();await b('Cards').tap();await page.getByTestId('project-library-card-'+examId).tap();await h('Cedar present').waitFor();await cardSection(page,'Plan');await b('Weekly study plan').tap();await f('Study topic').fill('Real checked study');await b('Add study session').tap();await t('Study session saved').waitFor();await b('Mark studied').tap();await b('Undo studied').waitFor();
 const actual=JSON.parse(await read(key)).find(c=>c.id===examId).studyPlan.sessions[0];assert.equal(actual.minutes,25);assert.equal(actual.complete,true);assert.equal(actual.completedOn,today);
 // Additional dates represent fictional pre-existing saved history that the
 // normal editor cannot retrospectively author; every card itself is real.
 let base=await page.evaluate(({key,today,examId})=>{
 const cards=JSON.parse(localStorage.getItem(key)),shift=n=>new Date(Date.parse(today+'T00:00:00Z')+n*86400000).toISOString().slice(0,10),
 get=title=>cards.find(c=>c.title===title&&c.kind==='exam'),s=(id,n,minutes,complete,done)=>({id,day:shift(n),minutes,complete,topic:id,onAgenda:false,...(done===undefined?{}:{completedOn:shift(done)})});
 cards.find(c=>c.id===examId).studyPlan.sessions.push(s('missed',-1,15,false),s('future',1,60,false));
 const project=cards.find(c=>c.title==='Cedar present'&&c.kind==='project');project.studyPlan={targetMinutes:100,sessions:[s('project history',-1,70,true,-1)]};project.progress=[{id:'project-focus',date:shift(-1),note:'Actual saved fictional timer',focusLog:{minutes:15,finishedAtMs:Date.parse(shift(-1)+'T10:00:00Z'),finishedZone:'UTC'}}];
 get('Cedar closed').completed=true;get('Cedar closed').studyPlan={targetMinutes:100,sessions:[s('closed',-1,30,true,-1)]};
 get('Cedar archive').archived={day:today,zone:'UTC'};get('Cedar archive').studyPlan={targetMinutes:100,sessions:[s('archive',-8,20,true,0),s('archived future',1,120,false)]};
 get('Cedar old').studyPlan={targetMinutes:100,sessions:Array.from({length:7},(_,i)=>s('old-'+i,-i-1,5,true,i===0?undefined:-i-1))};get('Cedar old').progress=[{id:'timer',date:today,note:'Saved focus',focusLog:{minutes:25,finishedAtMs:Date.parse(today+'T10:00:00Z'),finishedZone:'UTC'}}];
 const bytes=JSON.stringify(cards);localStorage.setItem(key,bytes);return bytes;},{key,today,examId});
 await page.reload();await b('Home').waitFor();await b('Home').tap();await chat();track=true;
 step='same-name chooser and exact exam/date breakdown';
 await ask('How much did I study for Cedar present this week?');await panel.getByRole('heading',{name:'Which saved card?',exact:true}).waitFor();await panel.getByText('21 Dec 2026 – 27 Dec 2026',{exact:true}).waitFor();await panel.getByText('Checked through 23 Dec 2026',{exact:true}).waitFor();assert.equal(await summary.count(),0);
 const choose=kind=>panel.getByRole('button',{name:/Choose study card/}).filter({hasText:kind+' · Active'});
 assert.equal(await panel.getByText('Cedar present',{exact:true}).count(),3);await snap('same-name-choice');
 await choose('Exam').tap();await metric(25);await summary.getByText('15 min past planned, unchecked',{exact:true}).waitFor();await summary.getByText('60 min still planned through 27 Dec 2026',{exact:true}).waitFor();await panel.getByTestId('study-date-'+today).getByText('25 min checked',{exact:true}).waitFor();
 await panel.getByTestId('study-date-'+day(-1)).getByText('15 min unchecked',{exact:true}).waitFor();await panel.getByTestId('study-date-'+day(1)).getByText('60 min planned',{exact:true}).waitFor();assert.equal(await panel.getByText('70 min',{exact:true}).count(),0);await snap('exam-week');
 await b('Choose a different card').tap();await choose('Project').tap();await metric(70);await summary.getByText('15 min',{exact:true}).waitFor();await panel.getByTestId('study-date-'+day(-1)).getByText('70 min checked',{exact:true}).waitFor();assert.equal(await panel.getByText('25 min',{exact:true}).count(),0);await snap('project-week');await close();
 step='explicit kind, archived late check date, completed, exact day and empty';
 await ask('How much did I study for exam: Cedar present today?');await metric(25);assert.equal(await panel.getByRole('heading',{name:'Which saved card?',exact:true}).count(),0);await close();
 await ask('Show my study time for project: Cedar present yesterday');await metric(70);await summary.getByText('15 min',{exact:true}).waitFor();await close();
 await ask('Show my study time for Cedar archive this week');await metric(20);await panel.getByText('Exam · Archived',{exact:true}).waitFor();await panel.getByTestId('study-date-'+today).getByText('20 min checked',{exact:true}).waitFor();assert.equal(await panel.getByText(/120 min/).count(),0);await snap('archive');await close();
 await ask('Study progress for Cedar closed on '+day(-1));await metric(30);await panel.getByText('Exam · Completed',{exact:true}).waitFor();await close();
 await ask('Study time for My Cedar present today');await metric(0);await panel.getByRole('heading',{name:'My Cedar present',exact:true}).waitFor();await panel.getByText(/No study checks, timers, personal study logs or open plans/).waitFor();await close();
 await ask('Study time for Cedar missing today');await panel.getByRole('heading',{name:'No matching saved card',exact:true}).waitFor();assert.equal(await summary.count(),0);await close();
 step='complete recorded-date pages and separate timer';await ask('Review my study time for Cedar old over the last 14 days');await metric(35);await summary.getByText('25 min',{exact:true}).waitFor();await summary.getByText(/5 min from older checks with no recorded completion date/).waitFor();assert.equal(await panel.locator('[data-testid^="study-date-"]').count(),5);await b('Next dates').tap();await panel.getByText('2 / 2',{exact:true}).waitFor();assert.equal(await panel.locator('[data-testid^="study-date-"]').count(),3);await panel.getByTestId('study-date-'+day(-1)).getByText('5 min use the original planned date',{exact:true}).waitFor();await b('Previous dates').tap();await panel.getByText('1 / 2',{exact:true}).waitFor();await snap('date-pages');if(w===320)await page.keyboard.press('Escape');else await close();await panel.waitFor({state:'detached'});
 step='unsupported date asks, quick action only prefills';
 await send('How much did I study for Cedar present tomorrow?');await replies.last().getByText(/Choose a saved card and a supported period/).waitFor();assert.equal(await panel.count(),0);
 const count=await page.getByTestId('chat-message-you').count();await b('Quick actions').tap();await f('Search X actions').fill('study time for a card');await b('Study time for a card').tap();assert.equal(await f('Message X').inputValue(),'How much did I study for ');assert.equal(await page.getByTestId('chat-message-you').count(),count);await f('Message X').fill('');
 assert.equal(await read(key),base);
 if(w===390){
  step='real peer card rename and fail-closed old choice';await ask('How much did I study for Cedar present this week?');await panel.getByRole('heading',{name:'Which saved card?',exact:true}).waitFor();
  const peer=await ctx.newPage();await peer.clock.install({time:clock});await peer.goto(site+'#/cards');await peer.getByTestId('project-library-card-'+examId).tap();await cardSection(peer,'Overview');await peer.getByRole('button',{name:'Edit Cedar present',exact:true}).tap();await peer.getByRole('textbox',{name:'Card name',exact:true}).fill('Cedar revised');await peer.getByRole('button',{name:'Save card',exact:true}).tap();await peer.getByRole('heading',{name:'Cedar revised',exact:true}).waitFor();
  const after=await peer.evaluate(k=>localStorage.getItem(k),key);assert.notEqual(after,base);await peer.close();
  if(await panel.isVisible()){await panel.getByRole('alert').filter({hasText:'Saved study records changed'}).waitFor();assert.equal(await summary.count(),0);assert.equal(await panel.getByRole('button',{name:/Choose study card/}).count(),0);await close();}
  await page.reload();await ready();base=after;await ask('Study time for Cedar revised today');await metric(25);await close();await ask('Study time for Cedar present this week');await metric(70);await close();
 }
 if(w===430){
  step='separate owner never opens old card';track=false;await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await chat();track=true;await ask('Study time for Cedar present today');await panel.getByRole('heading',{name:'No matching saved card',exact:true}).waitFor();assert.equal(await summary.count(),0);assert.equal(await read(key),base);await close();
 }
 assert.equal(await read(key),base);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log('PASS '+w+' actual named-period study exact duplicate choice, checked/archived/pending/focus and paged dates, privacy and no writes');
}catch(e){console.error('FAIL '+step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-4000),{writes,errors,external});await snap('failure').catch(()=>{});process.exitCode=1;}finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
