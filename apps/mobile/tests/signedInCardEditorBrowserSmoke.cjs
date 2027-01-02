const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),day=n=>new Date(+clock+n*86400000).toISOString().slice(0,10),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-card-editor';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
const errors=[],writes=[],external=[];let step='login';
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),lib=page.getByTestId('project-card-library'),detail=page.getByTestId('project-card-detail');
await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
await ctx.route('**/*',async route=>{const u=new URL(route.request().url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}if(/\/rpc\/(create_task|save_reviewed_task_creation|create_chat_task_batch|complete_occurrence|uncomplete_occurrence|adjust_trust|claim_reward|purchase_reward|delete_task)/.test(u.pathname)||['PATCH','DELETE'].includes(route.request().method()))writes.push(u.pathname);return route.continue();});
try{
 await page.goto(site);await f('Email').fill('agenda@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Agenda Birch').waitFor();await b('Cards').tap();await lib.waitFor();await b('New card').tap();
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner;
 const cards=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key);
 const importance=()=>page.getByRole('checkbox',{name:'Mark card important',exact:true});
 step='ordinary new card';
 await f('Card name').waitFor();
 {
   const editor=page.getByTestId('ordinary-card-editor');
   await editor.waitFor();const target=async n=>{const r=await editor.getByRole('button',{name:n,exact:true}).boundingBox();assert(r&&r.height>=44&&r.width>=44&&r.x>=0&&r.x+r.width<=w,n+' target must fit');};
   for(const n of ['Exam','Project','Today','Tomorrow','Clear date','Save card','Cancel'])await target(n);
   assert.equal(await editor.getByRole('button',{name:'Exam',exact:true}).getAttribute('aria-pressed'),'true');
   await editor.getByRole('button',{name:'Today',exact:true}).tap();assert.equal(await f('Deadline').inputValue(),day(0));
   await editor.getByRole('button',{name:'Tomorrow',exact:true}).tap();assert.equal(await f('Deadline').inputValue(),day(1));
   await editor.getByRole('button',{name:'Clear date',exact:true}).tap();assert.equal(await f('Deadline').inputValue(),'');
   assert.equal((await cards()).length,0);
   const flag=await importance().boundingBox();assert(flag&&flag.height>=44&&flag.width>=44&&flag.x>=0&&flag.x+flag.width<=w);
   assert.equal(await importance().getAttribute('aria-checked'),'false');
 }
 await page.screenshot({path:out+'/new-card-'+w+'.png',animations:'disabled'});
 await b('Project').tap();assert.equal(await b('Project').getAttribute('aria-pressed'),'true');await f('Card name').fill('Cedar editor portfolio');await f('Deadline').fill(day(6));await f('Next step').fill('Draft original outline');await importance().tap();assert.equal(await importance().getAttribute('aria-checked'),'true');
 await importance().scrollIntoViewIfNeeded();await page.screenshot({path:out+'/card-important-edit-'+w+'.png',animations:'disabled'});await b('Save card').tap();
 await detail.getByRole('heading',{name:'Cedar editor portfolio',exact:true}).waitFor();const original=await cards();assert.equal(original.find(c=>c.title==='Cedar editor portfolio').nextStep,'Draft original outline');assert.equal(original[0].important,true);await detail.getByTestId('card-important').waitFor();
 step='same-owner change during unsaved ordinary edit';
 await b('Edit Cedar editor portfolio').tap();assert.equal(await importance().getAttribute('aria-checked'),'true');await importance().tap();await f('Next step').fill('My unsaved outline');await b('X check-in date').tap();await b('Today check-in').tap();
 const peer=await ctx.newPage(),url=site+'card-editor-peer.html';await ctx.route(url,r=>r.fulfill({contentType:'text/html',body:'<title>Fictional second tab</title>'}));await peer.goto(url);
 const newer=await peer.evaluate(k=>{const rows=JSON.parse(localStorage.getItem(k));const row=rows.find(c=>c.title==='Cedar editor portfolio');row.nextStep='Peer saved outline';row.dueDate='2027-01-18';row.checkInOn='2027-01-19';localStorage.setItem(k,JSON.stringify(rows));return rows;},key);await peer.close();
 await b('Save card').tap();await page.getByText(/Saved cards or the review changed/).waitFor();assert.deepEqual(await cards(),newer);
 await b('Try again').tap();await t('Loading cards…').waitFor({state:'hidden'});await f('Next step').waitFor();

 assert.equal(await f('Next step').inputValue(),'My unsaved outline');assert.equal(await f('Follow-up date').inputValue(),day(0));await page.getByText('This card changed while you were editing. Your draft is still here; cancel and reopen the saved card before editing it again.',{exact:true}).waitFor();assert.equal(await b('Save card').isEnabled(),false);assert.deepEqual(await cards(),newer);
 await page.screenshot({path:out+'/stale-card-'+w+'.png',animations:'disabled'});await b('Cancel').tap();await detail.getByText('Next: Peer saved outline',{exact:true}).waitFor();await b('Edit Cedar editor portfolio').tap();assert.equal(await f('Deadline').inputValue(),'2027-01-18');assert.equal(await f('Follow-up date').inputValue(),'2027-01-19');await f('Next step').fill('Reviewed new outline');await b('Save card').tap();await detail.getByText('Next: Reviewed new outline',{exact:true}).waitFor();assert.equal((await cards()).find(c=>c.title==='Cedar editor portfolio').dueDate,'2027-01-18');assert.equal((await cards())[0].important,true);assert.equal((await cards())[0].checkInOn,'2027-01-19');
 step='flagged card filter and exact cold restoration';
 await b('Show all cards').tap();await lib.waitFor();await b('New card').tap();await f('Card name').fill('Alder ordinary exam');await f('Deadline').fill('2027-01-18');await b('Save card').tap();await detail.getByRole('heading',{name:'Alder ordinary exam'}).waitFor();
 await b('Show all cards').tap();await lib.waitFor();
 const current=lib.getByRole('button',{name:/Open card:/});assert.deepEqual(await current.evaluateAll(rows=>rows.map(row=>row.getAttribute('aria-label'))),['Open card: Cedar editor portfolio','Open card: Alder ordinary exam']);
 await lib.getByRole('radio',{name:'Important cards'}).tap();await t('Marked important by you').waitFor();assert.equal(await current.count(),1);await current.first().scrollIntoViewIfNeeded();await page.screenshot({path:out+'/card-important-filter-'+w+'.png',animations:'disabled'});
 await b('Home').tap();await b('Chat with X').tap();await f('Message X').fill('Show my important cards');await b('Send message').tap();
 const brief=page.getByTestId('chat-project-brief');await brief.getByRole('heading',{name:'Important cards'}).waitFor();assert.equal(await brief.getByText('1 card',{exact:true}).count(),1);assert.equal(await brief.getByText('Alder ordinary exam',{exact:true}).count(),0);
 await brief.getByRole('button',{name:'Open Cedar editor portfolio · card 1',exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/card-important-chat-'+w+'.png',animations:'disabled'});
 await brief.getByRole('button',{name:'Open Cedar editor portfolio · card 1',exact:true}).tap();await detail.getByTestId('card-important').waitFor();
 await page.reload();await lib.waitFor();await lib.getByRole('radio',{name:'Important cards'}).tap();await b('Open card: Cedar editor portfolio').tap();await detail.getByTestId('card-important').waitFor();
 await b('Edit Cedar editor portfolio').tap();assert.equal(await importance().getAttribute('aria-checked'),'true');await importance().tap();await b('Cancel').tap();await detail.getByTestId('card-important').waitFor();assert.equal((await cards()).find(c=>c.title==='Cedar editor portfolio').important,true);
 await b('Edit Cedar editor portfolio').tap();await importance().tap();assert.equal(await importance().getAttribute('aria-checked'),'false');
 // The detail badge is hidden as soon as the editor opens, not when saving finishes.
 // Deliberately hold the exact shared document lock to reproduce a genuinely slow save.
 const beforeClear=await cards(),lockingPeer=await ctx.newPage();await lockingPeer.goto(url);
 try {
   await lockingPeer.evaluate(k=>new Promise((resolve,reject)=>{
     navigator.locks.request('lifequest:'+k,()=>new Promise(release=>{window.releaseCardLock=release;resolve();})).catch(reject);
   }),key);
   await b('Save card').tap();await b('Saving…').waitFor();assert.equal(await b('Saving…').isEnabled(),false);assert.equal(await b('Cancel').isEnabled(),false);
   assert.deepEqual(await cards(),beforeClear);
   await lockingPeer.evaluate(()=>window.releaseCardLock());
   await page.getByTestId('ordinary-card-editor').waitFor({state:'detached'});
   await detail.getByRole('heading',{name:'Cedar editor portfolio',exact:true}).waitFor();
   assert.equal(await detail.getByTestId('card-important').count(),0);
   assert.deepEqual(await cards(),beforeClear.map(c=>c.title==='Cedar editor portfolio'?{...c,important:false}:c));
 } finally { await lockingPeer.close(); }
 await b('Show all cards').tap();await t('No active cards marked important.').waitFor();await lib.getByRole('radio',{name:'Current cards'}).tap();await b('Open card: Cedar editor portfolio').tap();

 if(w===430&&clock.getUTCHours()===23){
   step='open ordinary draft across profile midnight';
   const confirmed=await cards();await b('Edit Cedar editor portfolio').tap();await f('Next step').fill('Unconfirmed after midnight');await b('Tomorrow check-in').tap();
   await page.clock.fastForward(5*60*1000);
   await t('The profile day or time zone changed. Cancel this draft and start again.').waitFor();
   assert.equal(await b('Save card').isEnabled(),false);assert.equal(await f('Follow-up date').isEditable(),false);assert.deepEqual(await cards(),confirmed);
 }
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS '+w+' ordinary editor, exact importance filter/order, cold restoration, cancel/clear and stale peer refusal');
}catch(e){console.error('FAILED',step,{errors,writes,external},(await page.locator('body').innerText().catch(()=>'' )).slice(-3000));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
