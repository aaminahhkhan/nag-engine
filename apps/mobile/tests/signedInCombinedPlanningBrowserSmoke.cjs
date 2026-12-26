const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-combined-planning-owner';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,fixture='http://127.0.0.1:18765';
const clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);assert(Number.isFinite(+clock));
const date=n=>new Date(+clock+n*86400000).toISOString().slice(0,10),first=date(2),later=date(4),deadline=date(5);
const label=day=>new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(day+'T00:00Z'));
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],external=[],rpc=[],bad=[];
 const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),heading=name=>page.getByRole('heading',{name,exact:true});
 const send=async value=>{await f('Message X').fill(value);await b('Send message').tap();};
 const chat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor();};
 const snap=async name=>{assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
 let step='login';try{
  page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{const u=new URL(r.url());if(u.origin===fixture&&u.pathname.includes('/rpc/'))rpc.push({name:u.pathname.split('/').at(-1),status:r.status(),body:r.request().postDataJSON()});if(u.origin===fixture&&r.status()>=400)bad.push({path:u.pathname,status:r.status()});});
  await ctx.route('**/*',route=>{const origin=new URL(route.request().url()).origin;if(origin===new URL(site).origin||origin===fixture)return route.continue();external.push(origin);return route.abort();});
  await page.clock.install({time:clock});await page.goto(site);await f('Email').fill('agenda@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Agenda Birch').waitFor();await chat();
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
  const stored=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),'@lifequest/project-cards/v1/'+owner);
  step='authored linked study';await send('I have Boundary exam on '+deadline);await heading('Review what’s on your plate').waitFor();await b('Save selected cards').tap();await heading('Review what’s on your plate').waitFor({state:'hidden'});
  await send('Add chapters to Boundary exam: Testing / Edge cases / 45 min');const syllabus=page.getByTestId('chat-syllabus-review');await syllabus.waitFor();await syllabus.getByRole('button',{name:'Add 1 selected chapter',exact:true}).tap();await b('Open saved syllabus').tap();await heading('Boundary exam').waitFor();await b('Open syllabus').tap();await b('Plan study: Edge cases').tap();await f('Chapter study day').fill(first);await b('Save chapter study block').tap();await t('Study block added to Agenda.').waitFor();await b('Home').tap();await chat();
  await send('Plan my study on '+first+' from 08:00 to 09:00 and on '+later+' from 14:00 to 16:00');await f('Free window start for '+first).waitFor();await b('Review study times').tap();const study=page.getByTestId('study-slot-review');await study.getByRole('checkbox',{name:/Choose Testing: Edge cases at 08:00/}).waitFor();await b('Save selected study times').tap();await t('Study times saved. No reminders were enabled.').waitFor();
  const baseline=await stored(),exam=baseline.find(c=>c.title==='Boundary exam');assert.equal(exam.studyPlan.sessions[0].plannedTime,'08:00');assert.equal(exam.studyPlan.sessions[0].minutes,45);
  await b('← Home').tap();await chat();step='multi-date task review';
  const command='Plan my tasks on '+first+' from 08:00 to 12:00 and on '+later+' from 14:00 to 16:00';
  const plan=page.getByTestId('agenda-batch-review'),screen=page.getByTestId('agenda-batch-planner');
  async function review(){await send(command);await screen.waitFor();await f('Rest minutes for '+label(first)).fill('10');await f('Rest minutes for '+label(later)).fill('20');await b('Review available task times').tap();await plan.waitFor();}
  await review();const one=plan.getByRole('checkbox',{name:/Select suggested time for Birch prepare lesson · 08:55 – 09:25/}),two=plan.getByRole('checkbox',{name:/Select suggested time for Birch review homework · 14:20 – 14:45/});await one.waitFor();await two.waitFor();assert.equal(await f('Window start for '+label(first)).count(),0);
  await one.tap();await t('Only this selected date will be saved. Other dates stay unchanged.').waitFor();await two.scrollIntoViewIfNeeded();await snap('partial-selection');
  await b('Save 1 selected task time').tap();await t('1 task time saved together.').waitFor();const writes=()=>rpc.filter(x=>/^save_reviewed_.*agenda_schedule$/.test(x.name));assert.equal(writes().length,1);assert.equal(writes()[0].name,'save_reviewed_agenda_schedule');assert.equal(writes()[0].body.p_plan.day,later);assert.equal(writes()[0].body.p_plan.rows[0].title,'Birch review homework');assert.deepEqual(await stored(),baseline);
  await b('View Agenda').tap();await t('Birch review homework').waitFor();await page.reload();await page.getByRole('tab',{name:'Coming up',exact:true}).tap();await t('Birch review homework').waitFor();await b('← Home').tap();await t('0 Coins').waitFor();await chat();step='remaining date';await review();await one.waitFor();assert.equal(await two.count(),0);await b('Save 1 selected task time').tap();await t('1 task time saved together.').waitFor();assert.equal(writes().length,2);assert.equal(writes()[1].body.p_plan.day,first);assert.equal(writes()[1].body.p_plan.rows[0].time,'08:55');assert.deepEqual(await stored(),baseline);
  await b('View Agenda').tap();await t('Birch prepare lesson').waitFor();await snap('saved-task-date');await b('← Home').tap();await t('0 Coins').waitFor();assert(!rpc.some(x=>/complete_occurrence|uncomplete_occurrence|award|purchase/.test(x.name)));assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(bad,[]);
  console.log(w+'px actual credential: authored study reservation, independent task-date selection, one canonical request per chosen date, cold reload, untouched study and rewards PASS');
 }catch(e){console.error('Failed stage',step,await page.locator('body').innerText().catch(()=>''));await page.screenshot({path:out+'/failed-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
