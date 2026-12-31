const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright'),{cardSection}=require('./projectNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/card-only-timeline';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});const today='2026-12-23',tomorrow='2026-12-24';
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,timezoneId:w===430?'America/New_York':'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),h=n=>page.getByRole('heading',{name:n,exact:true}),timeline=page.getByTestId('agenda-timeline'),errors=[],writes=[],external=[];
let step='sign in',track=false;
const send=async msg=>{await f('Message X').waitFor();await f('Message X').fill(msg);await b('Send message').tap();};
const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
const read=k=>page.evaluate(k=>localStorage.getItem(k),k);
const snap=async n=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/'+n+'-'+w+'.png'});};
const taskRow=topic=>timeline.getByRole('button',{name:new RegExp('^Open '+topic+' ·')});
const add=async(topic,date,linked)=>{await f('Study topic').fill(topic);await f('Study day').fill(date);const link=page.getByRole('checkbox',{name:'Show in Agenda',exact:true});if((await link.getAttribute('aria-checked')==='true')!==linked)await link.tap();await b('Add study session').tap();await t('Study session saved').waitFor();};
const next=async()=>b('Add another session').tap();
try{
 await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===new URL(site).origin)return r.continue();if(u.origin!==fixture){external.push(u.origin);return r.abort();}if(track&&(['PATCH','DELETE'].includes(r.request().method())||/\/rpc\/(.*(?:create.*task|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|claim_reward))/.test(u.pathname)))writes.push(u.pathname);return r.continue();});
 await page.goto(site);await login('agenda@example.invalid','Agenda Birch');const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner;
 step='author real distinct linked and card-only study';
 await b('Chat with X').tap();await send('I have Cedar calendar exam on 2027-01-30');await h('Review what’s on your plate').waitFor();await b('Save selected cards').tap();await h('Review what’s on your plate').waitFor({state:'hidden'});
 await b('Home').tap();await b('Cards').tap();await b('Open card: Cedar calendar exam').tap();await cardSection(page,'Plan');await b('Weekly study plan').tap();
 await add('Private arrays',today,false);await next();await add('Linked graphs',today,true);await next();await add('Private trees',tomorrow,false);
 const initial=await read(key),cards=JSON.parse(initial),exam=cards.find(c=>c.title==='Cedar calendar exam');assert.equal(exam.studyPlan.sessions.length,3);assert.deepEqual(exam.studyPlan.sessions.map(s=>s.onAgenda),[false,true,false]);track=true;
 step='same saved study in X week but absent in linked-only Agenda';
 await b('Home').tap();await b('Chat with X').tap();await send("What's on my plate this week?");const week=page.getByTestId('weekly-life-overview'),day=week.getByTestId('week-day-'+today);await day.getByRole('button',{name:'Details for 23 Dec 2026',exact:true}).tap();await day.getByText('No time chosen · Private arrays',{exact:true}).waitFor();await day.getByText('In Cards only · not linked to Agenda',{exact:true}).waitFor();await day.scrollIntoViewIfNeeded();await snap('weekly-card-only');
 await b('Open Agenda timeline').tap();await timeline.getByRole('heading',{name:'Agenda for 23 Dec 2026',exact:true}).waitFor();await taskRow('Linked graphs').waitFor();assert.equal(await taskRow('Private arrays').count(),0);assert.equal(await taskRow('Private trees').count(),0);
 if(process.env.LIFEQUEST_QA_BEFORE==='1'){assert.equal(await b('Show card-only study').count(),0);await snap('before-timeline');console.log('Baseline verified: actual weekly card-only study disappears on opening its exact Agenda date.');return;}
 step='optional view; no checkbox or changed link';
 const show=timeline.getByRole('button',{name:'Show card-only study',exact:true}),hide=timeline.getByRole('button',{name:'Hide card-only study',exact:true});
 await show.waitFor();await show.scrollIntoViewIfNeeded();const box=await show.boundingBox();assert(box&&box.height>=44&&box.width>=44&&box.x>=0&&box.x+box.width<=w);await snap('collapsed');if(w===390){await show.focus();await page.keyboard.press('Enter');}else await show.tap();
 await taskRow('Private arrays').waitFor();assert.equal(await taskRow('Private trees').count(),0);assert.equal(await timeline.getByRole('checkbox',{name:/Private arrays/}).count(),0);await timeline.getByRole('checkbox',{name:'Complete study: Linked graphs',exact:true}).waitFor();
 await taskRow('Private arrays').scrollIntoViewIfNeeded();
 const surface=async row=>row.evaluate(el=>getComputedStyle(el.parentElement).backgroundColor);
 assert.equal(await surface(taskRow('Private arrays')),'rgb(233, 225, 239)');assert.equal(await surface(taskRow('Linked graphs')),'rgb(224, 234, 241)');
 await timeline.getByText('3 of 3 saved entries',{exact:true}).waitFor();await snap('expanded');assert.equal(await read(key),initial);
 await b('Filter timeline sources').tap();await timeline.getByRole('radio',{name:'Study',exact:true}).tap();await taskRow('Private arrays').waitFor();assert.equal(await timeline.getByRole('button',{name:/Open Birch chat check/}).count(),0);await b('Clear source filter').tap();await taskRow('Linked graphs').waitFor();
 await hide.tap();assert.equal(await taskRow('Private arrays').count(),0);await show.tap();await taskRow('Private arrays').waitFor();
 step='exact source checks and canonical card route';
 if(w===430){
  await page.evaluate(({key,id})=>{const rows=JSON.parse(localStorage.getItem(key));rows.find(c=>c.id===id).studyPlan.sessions.find(s=>s.topic==='Private arrays').topic='Peer changed topic';localStorage.setItem(key,JSON.stringify(rows));},{key,id:exam.id});
  await taskRow('Private arrays').tap();await t('That card-only study block or calendar changed. Reload before opening its card. Nothing changed.').waitFor();assert.equal(await h('Cedar calendar exam').count(),0);assert.equal(JSON.parse(await read(key)).find(c=>c.id===exam.id).studyPlan.sessions[0].topic,'Peer changed topic');
  await page.evaluate(({key,initial})=>localStorage.setItem(key,initial),{key,initial});await b('Reload study plans').tap();await show.waitFor();await show.tap();await taskRow('Private arrays').waitFor();
 }
 await taskRow('Private arrays').tap();await h('Cedar calendar exam').waitFor();await b('Weekly study plan').tap();await t('Private arrays').waitFor();assert.equal(await read(key),initial);await b('Back to Timeline').tap();await timeline.getByRole('heading',{name:'Agenda for 23 Dec 2026',exact:true}).waitFor();await show.waitFor();assert.equal(await taskRow('Private arrays').count(),0);
 step='tomorrow retains independent read-only scope';
 await b('← Chat').tap();await f('Message X').waitFor();await send('What do I have tomorrow?');await page.getByTestId('dated-life-overview').getByText('No time chosen · Private trees',{exact:true}).waitFor();await b('Open Agenda timeline').tap();await timeline.getByRole('heading',{name:'Agenda for 24 Dec 2026',exact:true}).waitFor();await show.tap();await taskRow('Private trees').waitFor();assert.equal(await taskRow('Private arrays').count(),0);assert.equal(await timeline.getByRole('checkbox').count(),0);await snap('tomorrow');
 assert.equal(await read(key),initial);
 if(w===430){step='cold signed-in separate owner and linked-only default';await b('← Chat').tap();await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await b('Agenda').tap();await page.getByRole('tab',{name:'Timeline',exact:true}).tap();await timeline.waitFor();assert.equal(await show.count(),0);assert.equal(await taskRow('Private arrays').count(),0);assert.equal(await taskRow('Private trees').count(),0);assert.equal(await read(key),initial);}
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log(w+'px actual card-only study from X weekly/dated Agenda; linked-only default, exact date, no check or mutation, verified card source PASS');
 }catch(e){console.error('FAILED '+step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-4500));await snap('failure').catch(()=>{});throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
