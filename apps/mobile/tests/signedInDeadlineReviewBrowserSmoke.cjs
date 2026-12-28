const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),day=n=>new Date(+clock+n*86400000).toISOString().slice(0,10),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-deadline-review';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
const errors=[],writes=[],external=[];let step='login';
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),lib=page.getByTestId('project-card-library'),panel=page.getByTestId('chat-project-brief'),detail=page.getByTestId('project-card-detail');
const send=async msg=>{await f('Message X').waitFor();await f('Message X').fill(msg);await b('Send message').tap();};
const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();await b('Chat with X').tap();await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Plan a saved next step').waitFor();await page.waitForFunction(()=>document.querySelector('[aria-label="Plan a saved next step"]')?.getAttribute('aria-disabled')!=='true');await b('Close quick actions').tap();};
await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
await ctx.route('**/*',async route=>{const u=new URL(route.request().url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}if(/\/rpc\/(create_task|save_reviewed_task_creation|create_chat_task_batch|complete_occurrence|uncomplete_occurrence|adjust_trust|claim_reward|purchase_reward|delete_task)/.test(u.pathname)||['PATCH','DELETE'].includes(route.request().method()))writes.push(u.pathname);return route.continue();});
try{
 await page.goto(site);await login('agenda@example.invalid','Agenda Birch');const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner;
 const cards=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key);
 step='author and edit actual saved cards';
 await send('Add cards: exam: Cedar past due '+day(0)+'; project: Cedar today due '+day(0)+'; project: Cedar no date; exam: Cedar soon due '+day(6)+'; project: Cedar later due '+day(20));
 await page.getByTestId('card-batch-review').waitFor();await b('Save selected cards').tap();await t('Saved 5 new cards. No tasks moved or reminders were scheduled.').waitFor();
 await b('Home').tap();await b('Cards').tap();await b('Open card: Cedar past').tap();await b('Edit Cedar past').tap();await f('Deadline').fill(day(-1));await b('Save card').tap();await detail.getByText('1 day past deadline',{exact:true}).waitFor();await b('Show all cards').tap();await lib.waitFor();
 const original=await cards();assert.equal(original.find(c=>c.title==='Cedar past').dueDate,day(-1));
 step='focused date review filter';await lib.getByRole('radio',{name:'Date review cards',exact:true}).tap();
 await lib.getByText('Review saved dates',{exact:true}).waitFor();
 for(const name of ['Cedar past','Cedar today','Cedar no date'])await b('Open card: '+name).waitFor();
 for(const name of ['Cedar soon','Cedar later'])assert.equal(await b('Open card: '+name).count(),0);
 await f('Search cards').fill('no date');await b('Open card: Cedar no date').waitFor();assert.equal(await b('Open card: Cedar today').count(),0);await f('Search cards').fill('');
 await lib.getByText('Review saved dates',{exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/date-review-library-'+w+'.png',animations:'disabled'});assert.deepEqual(await cards(),original);
 await b('Home').tap();await b('Chat with X').tap();await f('Message X').waitFor();
 step='live X queries';await send('Which deadlines are overdue?');await panel.getByRole('heading',{name:'Past saved deadlines'}).waitFor();await panel.getByText('Cedar past',{exact:true}).waitFor();assert.equal(await panel.getByText('Cedar today',{exact:true}).count(),0);
 await panel.getByRole('heading',{name:'Past saved deadlines'}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/date-review-chat-'+w+'.png',animations:'disabled'});
 await b('Close card overview').tap();await send('Show cards without dates');await panel.getByRole('heading',{name:'Cards without a valid date'}).waitFor();await panel.getByText('Cedar no date',{exact:true}).waitFor();assert.equal(await panel.getByText('Cedar past',{exact:true}).count(),0);await b('Close card overview').tap();
 await send('Show deadlines due soon');await panel.getByRole('heading',{name:'Deadlines within 7 days'}).waitFor();for(const name of ['Cedar today','Cedar soon'])await panel.getByText(name,{exact:true}).waitFor();for(const name of ['Cedar past','Cedar later','Cedar no date'])assert.equal(await panel.getByText(name,{exact:true}).count(),0);
 await b('Close card overview').tap();await send('List projects due today');await panel.getByRole('heading',{name:'Deadlines today'}).waitFor();await panel.getByText('Cedar today',{exact:true}).waitFor();await panel.getByRole('button',{name:'Open Cedar today · card 1',exact:true}).tap();await detail.getByRole('heading',{name:'Cedar today',exact:true}).waitFor();assert.deepEqual(await cards(),original);
 step='unified saved work today';
 await b('Home').tap();await b('Chat with X').tap();await f('Message X').waitFor();await send('What’s due today?');
 const due=page.getByTestId('outstanding-day-overview');
 await due.getByRole('heading',{name:'Still open today',exact:true}).waitFor();
 await due.getByRole('heading',{name:'2 open items',exact:true}).waitFor();
 await due.getByText('1 task · 0 study · 1 deadline',{exact:true}).waitFor();
 await due.getByText('No time chosen · Birch chat check',{exact:true}).waitFor();
 await due.getByText('Due this date · Cedar today',{exact:true}).waitFor();
 for(const excluded of ['Cedar past','Cedar soon','Cedar no date','Birch read chapter','River private task'])assert.equal(await due.getByText(excluded,{exact:false}).count(),0);
 await due.getByRole('heading',{name:'Still open today'}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/outstanding-day-actual-'+w+'.png',animations:'disabled'});
 await due.getByRole('button',{name:'Open Agenda timeline',exact:true}).tap();
 const agenda=page.getByTestId('agenda-timeline');
 await agenda.getByRole('heading',{name:'Agenda for 23 Dec 2026',exact:true}).waitFor();
 await agenda.getByRole('button',{name:/Open Birch chat check/}).waitFor();
 assert.equal(await agenda.getByRole('button',{name:/Open Birch read chapter/}).count(),0);
 assert.deepEqual(await cards(),original);
 await b('← Chat').tap();await due.getByRole('heading',{name:'Still open today'}).waitFor();
 if(w===390){
   step='outstanding view refuses changed peer date at handoff';
   await page.evaluate(({key,to})=>{const rows=JSON.parse(localStorage.getItem(key));rows.find(c=>c.title==='Cedar today').dueDate=to;localStorage.setItem(key,JSON.stringify(rows));},{key,to:day(1)});
   await due.getByRole('button',{name:'Open Agenda timeline',exact:true}).tap();
   await t('Your saved day changed. Refresh it before opening Agenda.').waitFor();
   assert.equal(await agenda.count(),0);await due.waitFor({state:'hidden'});
   await page.evaluate(({key,original})=>localStorage.setItem(key,JSON.stringify(original)),{key,original});
   // Real storage verification reports the changed source as unavailable.
   // Cold reload the restored fictional source before starting a new query.
   await page.goto(site);await t('Agenda Birch').waitFor();await b('Chat with X').tap();
   await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();
   await page.waitForFunction(()=>{const control=document.querySelector('[aria-label="Plan a saved next step"]');return control&&control.getAttribute('aria-disabled')!=='true';});
   await b('Close quick actions').tap();

 }else await b('Close day overview').tap();
 if(w===390){step='changed saved date refuses stale X handoff';await b('Home').tap();await b('Chat with X').tap();await send('Show overdue deadlines');await panel.getByRole('heading',{name:'Past saved deadlines'}).waitFor();await panel.getByText('Cedar past',{exact:true}).waitFor();
 const newer=await page.evaluate(({key,to})=>{const rows=JSON.parse(localStorage.getItem(key));rows.find(c=>c.title==='Cedar past').dueDate=to;localStorage.setItem(key,JSON.stringify(rows));return rows;},{key,to:day(20)});
 await panel.getByRole('button',{name:'Open Cedar past · card 1',exact:true}).tap();await page.getByText(/saved cards changed/i).last().waitFor();assert.equal(await detail.count(),0);assert.deepEqual(await cards(),newer);await panel.waitFor({state:'hidden'});}
 if(w===430){step='owner isolation';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await send('Show overdue deadlines');await panel.getByRole('heading',{name:'Past saved deadlines'}).waitFor();assert.equal(await panel.getByText('Cedar past',{exact:true}).count(),0);assert.deepEqual(await cards(),original);}
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS '+w+' real saved date-review filter, read-only X dates, exact card handoff and owner isolation');
}catch(e){console.error('FAILED',step,{errors,writes,external},(await page.locator('body').innerText().catch(()=>'' )).slice(-3000));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
