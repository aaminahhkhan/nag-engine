const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/agenda-week';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
const date=n=>new Date(+clock+n*86400000).toISOString().slice(0,10),tomorrow=date(1),later=date(2),deadline=date(5),label=day=>new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(day+'T00:00Z'));
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const errors=[],external=[],writes=[];let stage='login',blocked=false,blockedReads=0;
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),h=n=>page.getByRole('heading',{name:n,exact:true});
 const map=page.getByTestId('weekly-workload-map'),screen=page.getByTestId('agenda-week-screen'),summary=map.getByTestId('workload-summary'),timeline=page.getByTestId('agenda-timeline');
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const send=async msg=>{await f('Message X').fill(msg);await b('Send message').tap();};
 const focusDay=day=>map.getByRole('button',{name:'Details for '+label(day),exact:true});
 const snap=async n=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),w);await page.screenshot({path:out+'/'+n+'-'+w+'.png'});};
 const open=async()=>{await b('Week at a glance').tap();await screen.waitFor();await summary.waitFor({timeout:30000});};
 const startAgenda=async()=>{await b('Agenda').tap();await page.getByRole('tab',{name:'Timeline',exact:true}).tap();await timeline.waitFor();};
 await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',async route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
  if(blocked&&req.method()==='GET'&&u.pathname.endsWith('/rest/v1/task_occurrences')){blockedReads++;return route.fulfill({status:400,json:{message:'Fictional incomplete calendar'}});}
  if(req.method()==='POST'&&u.pathname.includes('/rpc/')){const action=u.pathname.split('/').at(-1);if(/^(?:create|save|complete|uncomplete|award|purchase|adjust|delete|archive|update|x_rewards_action|claim_reward)/.test(action))writes.push(action);}
  return route.continue();});
 try{
  await page.goto(site);await login('agenda@example.invalid','Agenda Birch');
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner,bytes=()=>page.evaluate(k=>localStorage.getItem(k),key);
  stage='actual authored study and unestimated task';await b('Chat with X').tap();await f('Message X').waitFor();
  await send('I have Weekly overview exam on '+deadline);await h('Review what’s on your plate').waitFor();await b('Save selected cards').tap();await h('Review what’s on your plate').waitFor({state:'hidden'});
  await send('Add chapters to Weekly overview exam: Testing / Edge cases / 45 min');const syllabus=page.getByTestId('chat-syllabus-review');await syllabus.waitFor();await syllabus.getByRole('button',{name:'Add 1 selected chapter',exact:true}).tap();await b('Open saved syllabus').tap();await h('Weekly overview exam').waitFor();await b('Open syllabus').tap();await b('Plan study: Edge cases').tap();await f('Chapter study day').fill(later);await b('Save chapter study block').tap();await t('Study block added to Agenda.').waitFor();await b('Chat').tap();await f('Message X').waitFor();
  await send('Add: Estimate later');await f('Draft task title').waitFor();await b('Add to Agenda').tap();await t('Added “Estimate later” to today’s Agenda. No reminder set.').waitFor();
  const before=await bytes(),priorWrites=writes.slice();await b('Home').tap();await t('0 Coins').waitFor();await startAgenda();await timeline.getByRole('button',{name:/Open Birch fixed class/}).waitFor();
  stage='ordinary entry, focus, verified totals and exact date';const entry=b('Week at a glance');await entry.scrollIntoViewIfNeeded();let box=await entry.boundingBox();assert(box&&box.height>=48&&box.x>=0&&box.x+box.width<=w);await snap('timeline-entry');await open();
  await summary.getByRole('heading',{name:'210 min',exact:true}).waitFor();await summary.getByText('165 min tasks · 45 min study',{exact:true}).waitFor();await summary.getByText('1 open item needs an estimate',{exact:true}).waitFor();
  await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Back to Timeline');
  assert.equal(await map.locator('[data-testid^="week-day-"]').count(),7);assert.equal(await timeline.count(),0);assert.equal(await b('Open study and project cards').count(),0);
  await snap('week-summary');await focusDay(later).tap();const selected=map.getByTestId('week-day-'+later);await selected.getByText('No time chosen · Testing: Edge cases',{exact:true}).waitFor();await selected.getByText(/Birch prepare lesson/).waitFor();await selected.getByText('75 min known',{exact:true}).waitFor();
  const exact=map.getByRole('button',{name:'Open Agenda timeline',exact:true});await exact.scrollIntoViewIfNeeded();box=await exact.boundingBox();assert(box&&box.height>=44&&box.x>=0&&box.x+box.width<=w);await snap('week-date');await exact.tap();
  await timeline.getByRole('heading',{name:'Agenda for '+label(later),exact:true}).waitFor();await timeline.getByText('Testing: Edge cases',{exact:true}).waitFor();assert.equal(await timeline.getByText('Birch fixed class',{exact:true}).count(),0);assert.equal(await timeline.getByRole('checkbox').count(),0);await snap('dated-timeline');await b('← Week').tap();await summary.waitFor();assert.equal(await focusDay(later).getAttribute('aria-expanded'),'true');
  stage='close returns ordinary Timeline';if(w===390)await page.keyboard.press('Escape');else await b('Back to Timeline').tap();await timeline.getByRole('heading',{name:'Today and ahead',exact:true}).waitFor();await entry.waitFor();assert.deepEqual(writes,priorWrites);assert.equal(await bytes(),before);
  if(w===320){
   stage='failed complete calendar refresh, no partial estimates';await open();blocked=true;const denied=page.waitForResponse(r=>r.status()===400&&new URL(r.url()).pathname.endsWith('/rest/v1/task_occurrences'));await b('Refresh week').tap();await denied;await screen.getByRole('heading',{name:'Saved week unavailable',exact:true}).waitFor({timeout:30000});assert(blockedReads>0);assert.equal(await summary.count(),0);assert.equal(await exact.count(),0);blocked=false;await b('Check saved week again').tap();await summary.getByRole('heading',{name:'210 min',exact:true}).waitFor({timeout:30000});await b('Back to Timeline').tap();await timeline.waitFor();
  }
  if(w===390){
   stage='peer saved study update and stale view guard';await open();await summary.getByRole('heading',{name:'210 min',exact:true}).waitFor();await focusDay(later).tap();
   const peer=await ctx.newPage();await peer.clock.install({time:clock});await peer.goto(site+'#/agenda');await peer.getByRole('tab',{name:'Study',exact:true}).tap();
   // Deliberate actual edit through the same canonical linked Study editor.
   const edit=peer.getByRole('button',{name:/Edit study:.*Edge cases/});await edit.waitFor();await edit.tap();await peer.getByRole('textbox',{name:'Study minutes',exact:true}).fill('55');await peer.getByRole('button',{name:'Save study changes',exact:true}).tap();
   await peer.getByRole('textbox',{name:'Study minutes',exact:true}).waitFor({state:'detached'});await peer.close();
   await screen.getByText('Your saved plans changed or could not be verified. No dates or totals are shown.',{exact:true}).waitFor();assert.equal(await summary.count(),0);assert.equal(await exact.count(),0);await b('Check saved week again').tap();
   await summary.getByRole('heading',{name:'220 min',exact:true}).waitFor({timeout:30000});await summary.getByText('165 min tasks · 55 min study',{exact:true}).waitFor();
   await b('Back to Timeline').tap();await timeline.waitFor();
  }
  if(w===430){
   stage='cold direct route and separate signed-in owner';await open();await page.reload();await summary.getByRole('heading',{name:'210 min',exact:true}).waitFor();await b('Back to Timeline').tap();await b('← Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await t('River private task').waitFor();await startAgenda();await open();await summary.getByRole('heading',{name:'0 min',exact:true}).waitFor();await summary.getByText('1 open item needs an estimate',{exact:true}).waitFor();await focusDay(date(0)).tap();await map.getByText(/River private task/).waitFor();assert.equal(await map.getByText(/Birch|Weekly overview exam|Estimate later/).count(),0);assert.equal(await bytes(),before);
  }
  assert.deepEqual(writes,priorWrites);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log(w+'px actual ordinary Agenda weekly workload, exact source, date route/return, no writes'+(w===390?', peer invalidation and explicit reload':w===430?', cold and owner isolation':'')+' PASS');
 }catch(e){console.error('FAILED '+stage,e,JSON.stringify({writes,errors,external}),(await page.locator('body').innerText().catch(()=>'' )).slice(-4500));await snap('failure').catch(()=>{});throw e;}finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
