const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright'),{cardSection}=require('./projectNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/far-card-study';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});const today='2026-12-23',tomorrow='2026-12-24',far='2027-01-03';
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,timezoneId:w===430?'America/New_York':'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),h=n=>page.getByRole('heading',{name:n,exact:true}),errors=[],writes=[],external=[];
let step='sign in',track=false;
const send=async msg=>{await f('Message X').waitFor();await f('Message X').fill(msg);await b('Send message').tap();};
const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
const read=k=>page.evaluate(k=>localStorage.getItem(k),k);
const snap=async n=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/'+n+'-'+w+'.png'});};
const add=async(topic,date,linked)=>{await f('Study topic').fill(topic);await f('Study day').fill(date);const link=page.getByRole('checkbox',{name:'Show in Agenda',exact:true});if((await link.getAttribute('aria-checked')==='true')!==linked)await link.tap();await b('Add study session').tap();await t('Study session saved').waitFor();};
const next=async()=>b('Add another session').tap();
try{
 await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===new URL(site).origin)return r.continue();if(u.origin!==fixture){external.push(u.origin);return r.abort();}if(track&&(['PATCH','DELETE'].includes(r.request().method())||/\/rpc\/(.*(?:create.*task|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|claim_reward))/.test(u.pathname)))writes.push(u.pathname);return r.continue();});
 await page.goto(site);await login('agenda@example.invalid','Agenda Birch');const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner;
 step='author two actual later sessions with distinct Agenda visibility';
 await b('Chat with X').tap();await send('I have Cedar far exam on 2027-01-30');await h('Review what’s on your plate').waitFor();await b('Save selected cards').tap();await h('Review what’s on your plate').waitFor({state:'hidden'});
 await b('Home').tap();await b('Cards').tap();await b('Open card: Cedar far exam').tap();await cardSection(page,'Plan');await b('Weekly study plan').tap();
 await add('Private proof',far,false);await next();await add('Linked proof',far,true);await next();await add('Not this date','2027-01-04',false);
 const initial=await read(key),card=JSON.parse(initial).find(c=>c.title==='Cedar far exam');assert.deepEqual(card.studyPlan.sessions.map(x=>[x.day,x.onAgenda]),[[far,false],[far,true],['2027-01-04',false]]);track=true;
 const baseline=process.env.LIFEQUEST_QA_BEFORE==='1';
 const verify=async(panel,name)=>{
   await panel.getByText('Private proof',{exact:true}).waitFor();await panel.getByText('Linked proof',{exact:true}).waitFor();
   const privateRow=panel.getByText('Private proof',{exact:true}).locator('..'),linkedRow=panel.getByText('Linked proof',{exact:true}).locator('..');
   if(baseline){assert.equal(await panel.getByText('In Cards only · not linked to Agenda',{exact:true}).count(),0);assert.equal(await panel.getByText('Linked to Agenda',{exact:true}).count(),0);assert.equal(await privateRow.evaluate(el=>getComputedStyle(el).backgroundColor),await linkedRow.evaluate(el=>getComputedStyle(el).backgroundColor));}
   else{await privateRow.getByText('In Cards only · not linked to Agenda',{exact:true}).waitFor();await linkedRow.getByText('Linked to Agenda',{exact:true}).waitFor();assert.notEqual(await privateRow.evaluate(el=>getComputedStyle(el).backgroundColor),await linkedRow.evaluate(el=>getComputedStyle(el).backgroundColor));}
   assert.equal(await panel.getByRole('checkbox').count(),0);await privateRow.scrollIntoViewIfNeeded();await snap(name);assert.equal(await read(key),initial);
 };
 step='X exact card date';await b('Home').tap();await b('Chat with X').tap();await send('Show my study on January 3, 2027');const brief=page.getByTestId('chat-project-brief');await h('Saved study · 3 Jan 2027').waitFor();await verify(brief,'x-date');assert.equal(await brief.getByText('Not this date',{exact:true}).count(),0);
 step='X month view';await b('Close card overview').tap();await send('Show my study next 30 days');const horizon=page.getByTestId('chat-project-horizon');await h('Saved study · Next 30 days').waitFor();const january=horizon.getByTestId('project-horizon-day-'+far);await verify(january,'x-month');
 await b('Close card calendar').tap();await send('What do I have on January 3, 2027?');
 step='later saved plan from X';const later=page.getByTestId('later-agenda-screen');await later.waitFor();const saved=later.getByTestId('later-plan-cards');await verify(saved,'saved-plan');assert.equal(await saved.getByText('Not this date',{exact:true}).count(),0);
 if(!baseline){const open=saved.getByText('Private proof',{exact:true}).locator('..').getByRole('button');await open.tap();await h('Cedar far exam').waitFor();await b('Weekly study plan').tap();await t('Private proof').waitFor();assert.equal(await read(key),initial);await b('Saved plan').tap();await saved.waitFor();await verify(saved,'returned');}
 await b('Chat').tap();await b('Home').tap();await b('Cards').tap();await b('Open card calendar').tap();const calendar=page.getByTestId('cards-project-horizon');await h('Card dates · Next 30 days').waitFor();await verify(calendar.getByTestId('project-horizon-day-'+far),'ordinary-calendar');
 if(!baseline&&w===430){step='separate fictional owner sees neither study record';await b('Close card calendar').tap();await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await b('Cards').tap();await b('Open card calendar').tap();await calendar.waitFor();await calendar.getByText('No matching saved card dates in this period.',{exact:true}).waitFor();assert.equal(await calendar.getByText('Private proof',{exact:true}).count(),0);assert.equal(await calendar.getByText('Linked proof',{exact:true}).count(),0);}
 assert.equal(await read(key),initial);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log((baseline?'BASELINE: links missing and visually identical':'PASS: exact private vs linked study across all four saved calendar views')+' '+w+'px');
 }catch(e){console.error('FAILED '+step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-4500));await snap('failure').catch(()=>{});throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
