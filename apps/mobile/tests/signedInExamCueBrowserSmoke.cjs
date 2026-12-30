const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-exam-cue-owner-shots';
const width=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),height=width===320?700:width===430?900:844;
const fixture='http://127.0.0.1:18765',email='fresh@example.invalid',zone='Asia/Karachi';
const fixedClock=process.env.LIFEQUEST_QA_FIXED_NOW;if(!fixedClock)throw Error('Set same explicit synthetic clock for loopback fixture and journey');
const baseTime=new Date(fixedClock);assert(Number.isFinite(baseTime.getTime()));
const today=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(baseTime);
const next=new Date(today+'T00:00:00Z');next.setUTCDate(next.getUTCDate()+3);const dueDay=next.toISOString().slice(0,10);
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
  await send('Add chapters to Software exam: Testing / Regression / 30 min; Testing / Boundaries / 30 min');const syllabusReview=page.getByTestId('chat-syllabus-review');await syllabusReview.waitFor();assert.equal((await card()).chapters,undefined);await syllabusReview.getByRole('button',{name:'Add 2 selected chapters',exact:true}).tap();await t('Saved 2 chapters to “Software exam”. No study time or reminders were added.').waitFor();assert.equal((await card()).chapters.length,2);await b('Open saved syllabus').tap();await heading('Software exam').waitFor();await b('Open syllabus').tap();
  for(const name of ['Regression','Boundaries']){await b('Plan study: '+name).tap();await f('Chapter study day').waitFor();assert.equal(await f('Chapter study day').inputValue(),today);await b('Save chapter study block').tap();await t('Study block added to Agenda.').waitFor();await heading(name).waitFor();}
  const firstPlan=(await card()).studyPlan.sessions;assert.equal(firstPlan.length,2);assert(firstPlan.every(s=>s.minutes===30&&s.onAgenda&&!s.complete));await checkpoint('02-linked-chapters');

 // The owner actually enables X reminders through Settings, then opens the
 // regular morning review with an exam they authored in the app.
 await b('Chat').tap();await f('Message X').waitFor();await b('Home').tap();await b('Settings').tap();await b('Reminder settings').tap();
 const reminder=page.getByRole('switch',{name:'X reminders'});await reminder.waitFor();
 if(await page.getByTestId('phone-alert-saved').innerText()==='Saved X reminders: Off'){await reminder.tap();await b('Save changes').tap();await heading('Profile & Settings').waitFor({state:'hidden'});}else await b('Close settings').tap();
 await chat();await send('Morning check-in');const daily=page.getByTestId('daily-review'),cue=daily.getByTestId('daily-exam-cue');
 await cue.getByText('Software exam is in 3 days.',{exact:true}).waitFor();await cue.getByText(/2 unchecked study blocks saved before the exam/).waitFor();
 const bytes=JSON.stringify(await card()),reviews='@lifequest/day-reviews/v1/'+owner;
 await daily.getByRole('radio',{name:'Energy low',exact:true}).tap();assert.equal(await cue.count(),0);
 await daily.getByRole('radio',{name:'Energy steady',exact:true}).tap();await cue.waitFor();
 await daily.getByRole('textbox',{name:'Private check-in note',exact:true}).fill('Keep my draft');
 await cue.getByRole('button',{name:'Review saved exam plan',exact:true}).scrollIntoViewIfNeeded();await checkpoint('03-upcoming-exam-cue');
 await cue.getByRole('button',{name:'Review saved exam plan',exact:true}).tap();await heading('Software exam').waitFor();assert.equal(await page.getByRole('tab',{name:'Card plan',exact:true}).getAttribute('aria-selected'),'true');
 await checkpoint('04-exact-study-plan');await b('Chat').tap();await cue.waitFor();assert.equal(await daily.getByRole('textbox',{name:'Private check-in note',exact:true}).inputValue(),'Keep my draft');assert.equal(JSON.stringify(await card()),bytes);
 await b('Close check-in').tap();await b('Discard changes and close').tap();await f('Message X').waitFor();
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),reviews),null);
 // Cold reload with same authenticated owner, then opt out. The exact date is
 // still present in the explicitly requested day summary, but the coaching line is gone.
 await b('Home').tap();await page.reload();await t('Study Nora').waitFor();await b('Settings').tap();await b('Reminder settings').tap();
 await page.getByTestId('phone-alert-saved').getByText('Saved X reminders: On',{exact:true}).waitFor();await reminder.tap();await b('Save changes').tap();await heading('Profile & Settings').waitFor({state:'hidden'});await chat();await send('Evening review');
 await daily.getByText('Next deadline: Software exam · '+dueDay,{exact:true}).waitFor();await page.waitForTimeout(300);assert.equal(await cue.count(),0);
 assert.equal(JSON.stringify(await card()),bytes);assert.equal(await page.evaluate(key=>localStorage.getItem(key),reviews),null);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(bad,[]);
 assert.equal(rpc.filter(r=>/complete_occurrence|uncomplete_occurrence|award|purchase|study_slot_snapshot/.test(r.name)).length,0);
 console.log('Actual credential exam cue '+width+'px: authored exam and two study blocks, reminder opt-in/off, exact plan, draft retained, cold reload, no plan or wallet changes PASS');
 }catch(e){console.error('Failed stage',stage);await page.screenshot({path:out+'/failed-'+width+'.png'}).catch(()=>{});throw e;}
 finally{await ctx.close();}
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
