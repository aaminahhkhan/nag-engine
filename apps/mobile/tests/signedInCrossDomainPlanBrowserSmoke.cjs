const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-cross-domain-owner-shots';
const width=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),height=width===320?700:width===430?900:844;
const fixture='http://127.0.0.1:18765',email='fresh@example.invalid',zone='Asia/Karachi';
const fixedClock=process.env.LIFEQUEST_QA_FIXED_NOW;if(!fixedClock)throw Error('Set same explicit synthetic clock for loopback fixture and journey');
const baseTime=new Date(fixedClock);assert(Number.isFinite(baseTime.getTime()));
const today=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(baseTime);
const next=new Date(today+'T00:00:00Z');next.setUTCDate(next.getUTCDate()+5);const dueDay=next.toISOString().slice(0,10);
const dateAt=offset=>new Date(Date.parse(today+'T00:00:00Z')+offset*86400000).toISOString().slice(0,10);
const tomorrow=dateAt(1),following=dateAt(2);
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,timezoneId:width===430?'UTC':zone,reducedMotion:width===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],external=[],rpc=[],bad=[];
 const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),heading=name=>page.getByRole('heading',{name,exact:true});
 let stage='signup',owner;const checkpoint=async name=>{stage=name;assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/'+name+'-'+width+'.png'});console.log('PASS stage',width,name);};
 const send=async value=>{await f('Message X').fill(value);await b('Send message').tap();};
 const chat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor();};
 const auth=async()=>page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))?.[1]||'null'));
 const read=async()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),'@lifequest/project-cards/v1/'+owner),card=async()=>(await read()).find(x=>x.title==='Software exam');
 const visibleAction=async(locator)=>{const rect=await locator.boundingBox();assert(rect&&rect.y>=0&&rect.y+rect.height<=height&&rect.x>=0&&rect.x+rect.width<=width&&rect.height>=44,JSON.stringify(rect));assert(await locator.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),'action is covered by another control');};
 const section=async name=>{const tab=page.getByRole('tab',{name:'Card '+name.toLowerCase(),exact:true});if(await tab.getAttribute('aria-selected')!=='true')await tab.tap();};
 const credentials=async(address)=>{await f('Email').fill(address);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');};
 try{
  page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{const u=new URL(r.url());if(u.origin===fixture&&u.pathname.includes('/rpc/'))rpc.push({name:u.pathname.split('/').at(-1),status:r.status(),body:r.request().postDataJSON()});if(u.origin===fixture&&r.status()>=400)bad.push({path:u.pathname,status:r.status()});});
  await ctx.route('**/*',route=>{const origin=new URL(route.request().url()).origin;if(origin===new URL(site).origin||origin===fixture)return route.continue();external.push(origin);return route.abort();});
  await page.clock.install({time:baseTime});await page.goto(site);await b('Create an account').tap();await credentials(email);await b('Create account').tap();await f('What X should call you').fill('Study Nora');await b('Next').tap();await b('Next').tap();await page.getByRole('radio',{name:/Tasks only for now/}).tap();await b('Next').tap();await f('LifeQuest time zone').fill(zone);await b('Start').tap();await page.getByTestId('starter-plan-invitation').waitFor();owner=(await auth()).user.id;
  await b('Make first plan').tap();await page.getByRole('tab',{name:'Goal',exact:true}).tap();await f('Goal name').fill('Software exam');await page.getByRole('radio',{name:'Exam goal',exact:true}).tap();await f('Goal deadline (optional)').fill(dueDay);await f('Next step (optional)').fill('Review chapters');await b('Review first plan').tap();await heading('Review first plan').waitFor();await b('Confirm first plan').tap();await heading('Your plan is saved').waitFor();await b('Back to Home').tap();await chat();await checkpoint('01-exam-created');
  await send('Add chapters to Software exam: Testing / Regression / 45 min; Testing / Boundaries / 45 min');const syllabusReview=page.getByTestId('chat-syllabus-review');await syllabusReview.waitFor();assert.equal((await card()).chapters,undefined);await syllabusReview.getByRole('button',{name:'Add 2 selected chapters',exact:true}).tap();await t('Saved 2 chapters to “Software exam”. No study time or reminders were added.').waitFor();assert.equal((await card()).chapters.length,2);await b('Open saved syllabus').tap();await heading('Software exam').waitFor();await b('Open syllabus').tap();
  for(const name of ['Regression','Boundaries']){await b('Plan study: '+name).tap();await f('Chapter study day').waitFor();assert.equal(await f('Chapter study day').inputValue(),today);await f('Chapter study day').fill(name==='Regression'?tomorrow:following);await b('Save chapter study block').tap();await t('Study block added to Agenda.').waitFor();await heading(name).waitFor();}
  const firstPlan=(await card()).studyPlan.sessions;assert.equal(firstPlan.length,2);assert(firstPlan.every(s=>s.minutes===45&&s.onAgenda&&!s.complete));await checkpoint('02-linked-chapters');


 // Entire next-day plan is authored by the fictional owner through X.
 // Class and lunch overlap intentionally: lunch is a break within class,
 // but no study may be allocated inside either protected interval.
 await b('Chat').tap();await f('Message X').waitFor();await b('Home').tap();await chat();
 const window=async(text,name,day,clock,minutes)=>{
  await send(text);await f('Window start').waitFor();
  assert.equal(await f('Window date').inputValue(),day);assert.equal(await f('Window start').inputValue(),clock);assert.equal(await f('Window minutes').inputValue(),String(minutes));
  await b('Save window').tap();await t(name).first().waitFor();await page.waitForFunction(({owner,name,day,clock,minutes})=>JSON.parse(localStorage.getItem('@lifequest/protected-time/v1/'+owner)||'null')?.entries.filter(r=>r.title===name&&r.day===day&&r.time===clock&&r.minutes===minutes).length===1,{owner,name,day,clock,minutes});await b('Chat').tap();await f('Message X').waitFor();
 };
 await window('Set aside time for class tomorrow at 09:00 for 360 min','Class',tomorrow,'09:00',360);
 await window('Set aside time for work tomorrow at 15:00 for 240 min','Work',tomorrow,'15:00',240);
 await window('Remind me to eat lunch tomorrow at 1 pm for half an hour','Lunch',tomorrow,'13:00',30);
 await window('Set aside time for rest tomorrow at 19:00 for 30 min','Rest',tomorrow,'19:00',30);
 await window('Set aside time for class on '+following+' at 09:00 for 360 min','Class',following,'09:00',360);
 await send('Private reminder: Fictional private label tomorrow at 7:40 pm');await f('Medication name').waitFor();assert.equal(await f('Medication reminder time').inputValue(),'19:40');await f('Dose as written').fill('sample dose');await f('Dose unit').fill('sample unit');await f('Medication instruction source').fill('Fictional label');await b('Save reminder').tap();await t('Your private reminder is saved on this device. I won’t include its details in chat.').waitFor();
 await send('Add goal: Learn Kotlin');await heading('Review what’s on your plate').waitFor();await f('Project next step').fill('Read collections');await b('Save selected cards').tap();await heading('Review what’s on your plate').waitFor({state:'hidden'});
 const get=key=>page.evaluate(k=>localStorage.getItem(k),key);
 const keys=['@lifequest/protected-time/v1/'+owner,'@lifequest/medications/v1/'+owner];
 const privateBytes=()=>Promise.all(keys.map(get)),beforePrivate=await privateBytes(),before=await read();
 const savedPrivate=JSON.parse(beforePrivate[1]);assert.equal(savedPrivate.reminders[0].startDate,tomorrow);assert.equal(savedPrivate.reminders[0].endDate,tomorrow);assert.deepEqual(savedPrivate.records,[]);
 const optional=before.find(c=>c.title==='Learn Kotlin');assert.equal(optional.nextStep,'Read collections');assert.equal(optional.dueDate,'');
 assert.equal((await card()).dueDate,dueDay);assert.deepEqual((await card()).studyPlan.sessions.map(s=>s.day),[tomorrow,following]);
 // No assumption that the entire window is free. All saved commitments
 // and the private reminder minute must be subtracted during review.
 await send('Plan my study tomorrow from 18:30 to 21:30 and on '+following+' from 8 am to 10 am');
 await f('Free window start for '+tomorrow).waitFor();assert.equal(await f('Free window start for '+tomorrow).inputValue(),'18:30');assert.equal(await f('Free window start for '+following).inputValue(),'08:00');
 await b('Review study times').tap();const plan=page.getByTestId('study-slot-review');await plan.waitFor();
 const offered=await plan.getByRole('checkbox').all();assert.equal(offered.length,2);
 const labels=await Promise.all(offered.map(x=>x.getAttribute('aria-label')));console.log('Reviewed cross-domain choices',labels);
 assert(labels.some(x=>x.includes('Regression')&&x.includes('19:41')&&x.includes(tomorrow)));
 assert(labels.some(x=>x.includes('Boundaries')&&x.includes('08:00')&&x.includes(following)));
 assert.deepEqual(await read(),before);assert.deepEqual(await privateBytes(),beforePrivate);
 assert.equal(await f('Free window start for '+tomorrow).count(),0,'focused review hides editable form');
 const selected=plan.getByRole('checkbox',{name:/Choose Testing: Regression/});await selected.scrollIntoViewIfNeeded();
 const theme=async()=>selected.evaluate(el=>({bg:getComputedStyle(el).backgroundColor,fg:getComputedStyle(el.querySelector('[dir=auto]')).color}));
 const beforeTone=await theme();await selected.tap();assert.equal(await selected.getAttribute('aria-checked'),'false');const afterTone=await theme();assert.notEqual(beforeTone.bg,afterTone.bg);await selected.tap();assert.equal(await selected.getAttribute('aria-checked'),'true');
 assert.deepEqual(await read(),before);assert.deepEqual(await privateBytes(),beforePrivate);
 await plan.getByRole('button',{name:'Edit availability',exact:true}).tap();assert.equal(await f('Free window start for '+tomorrow).inputValue(),'18:30');assert.deepEqual(await read(),before);
 await b('Review study times').tap();await plan.waitFor();
 await plan.scrollIntoViewIfNeeded();await checkpoint('03-reviewed-cross-domain-plan');
 // Explicit cancel does not reserve or reward any time.
 await b('Keep my plan as it is').tap();assert.deepEqual(await read(),before);assert.deepEqual(await privateBytes(),beforePrivate);
 await b('Review study times').tap();await plan.waitFor();await b('Save selected study times').tap();await t('Study times saved. No reminders were enabled.').waitFor();
 const result=await read(),learn=result.find(c=>c.id===optional.id),exam=result.find(c=>c.id===before.find(c=>c.kind==='exam').id);
 assert.deepEqual(learn,optional);assert.equal(exam.studyPlan.sessions[0].plannedTime,'19:41');assert.equal(exam.studyPlan.sessions[1].plannedTime,'08:00');
 assert(exam.studyPlan.sessions.every(x=>!x.reminderTime&&!x.complete));assert.deepEqual(await privateBytes(),beforePrivate);
 assert(!rpc.some(r=>/Fictional private label|sample dose|sample unit|private-reminder:/.test(JSON.stringify(r.body))));
 assert.equal(rpc.filter(r=>/complete_occurrence|uncomplete_occurrence|award|purchase/.test(r.name)).length,0);
 await checkpoint('04-saved-cross-domain-plan');
 await b('← Home').tap();await t('0 Coins').waitFor();await page.reload();await t('Study Nora').waitFor();assert.deepEqual(await read(),result);assert.deepEqual(await privateBytes(),beforePrivate);
 await chat();await send('Show my schedule tomorrow');const dayPanel=page.getByTestId('dated-life-overview');await dayPanel.waitFor();
 for(const label of ['09:00 · Class','13:00 · Lunch','15:00 · Work','19:00 · Rest','19:40 · Private reminder','19:41 · Testing: Regression'])await dayPanel.getByText(label,{exact:true}).waitFor();
 assert.equal(await dayPanel.getByText(/Fictional private label|sample dose|sample unit/).count(),0);
 await dayPanel.getByText('19:41 · Testing: Regression',{exact:true}).scrollIntoViewIfNeeded();await checkpoint('05-restored-plan');
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(bad,[]);
 console.log('Actual credential cross-domain '+width+'px: class, work, lunch, protected rest, private reminder, authored exam in five days and optional learning goal; exact conflict-free two-day review/cancel/save, cold restart, unchanged original sources PASS');
 }catch(e){console.error('Failed stage',stage);await page.screenshot({path:out+'/failed-'+width+'.png'}).catch(()=>{});throw e;}
 finally{await ctx.close();}
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
