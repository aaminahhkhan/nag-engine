const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const fixture='http://127.0.0.1:18765',site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/dense-agenda';
const baseline=process.env.LIFEQUEST_DENSE_BEFORE==='1';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
const tomorrow=new Date(+clock+86400000).toISOString().slice(0,10);
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?700:844},timezoneId:'Asia/Karachi',isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
const errors=[],external=[],reads=[],writes=[];let fail=false,failed=false,foreign=false;const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true});
await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
await ctx.route('**/*',async r=>{const req=r.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return r.continue();if(u.origin!==fixture){external.push(u.origin);return r.abort();}
 if(req.method()==='GET'&&/\/rest\/v1\/(tasks|task_occurrences)$/.test(u.pathname)){
  reads.push({path:u.pathname,id:u.searchParams.get('id'),day:u.searchParams.get('occurrence_date'),limit:u.searchParams.get('limit'),owner:u.searchParams.get('user_id')});
  if(fail&&u.pathname.endsWith('/task_occurrences')&&u.searchParams.get('id')?.startsWith('gt.')){failed=true;return r.fulfill({status:400,json:{message:'Fictional incomplete page'}});}
  if(foreign&&u.pathname.endsWith('/tasks')&&u.searchParams.get('id')?.startsWith('in.')){const response=await r.fetch();const rows=await response.json();return r.fulfill({response,json:rows.map((row,i)=>i?row:{...row,user_id:'foreign-fixture-owner'})});}
 }
 if(req.method()==='POST'&&/\/rpc\/(?:complete_occurrence|uncomplete_occurrence|create_task|create_chat_task|save_reviewed|move_one_off_task|x_rewards_action|award|purchase|claim_reward|review_offline_task_status)/.test(u.pathname))writes.push(u.pathname);
 return r.continue();
});
const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor({timeout:30000});};
const openWorkload=async()=>{await b('Chat with X').tap();await f('Message X').fill('Show my weekly workload');await b('Send message').tap();const panel=page.getByTestId('weekly-workload-map');await panel.waitFor({timeout:30000});return panel;};
const cached=()=>page.evaluate(()=>{const key=Object.keys(localStorage).find(key=>key.startsWith('@lifequest/agenda-readback/v1/'));return key?JSON.parse(localStorage.getItem(key)):null;});
const waitCache=async version=>page.waitForFunction(v=>Object.keys(localStorage).some(k=>k.startsWith('@lifequest/agenda-readback/v1/')&&JSON.parse(localStorage.getItem(k)).version===v&&JSON.parse(localStorage.getItem(k)).rows.some(r=>r.title==='Birch chat check'&&r.offlineSource)),version);
const screenshot=async name=>page.screenshot({path:out+'/'+name+'-'+w+'.png'});
let step='login';
try{await page.goto(site);await login('agenda@example.invalid','Agenda Birch');if(process.env.LIFEQUEST_QA_DENSE_AGENDA!=='today')await t('Birch chat check').waitFor({timeout:30000});else await t('0 of 106 done').waitFor({timeout:30000});
 if(process.env.LIFEQUEST_QA_DENSE_AGENDA==='today'){
  step='large Today';await b('Agenda').tap();await t('0 of 106 done').waitFor();const rows=page.locator('[data-testid^="agenda-task-row-"]'),more=page.getByTestId('large-agenda-rows');
  await more.getByText('Showing 40 of 106 matching entries',{exact:true}).waitFor();assert.equal(await rows.count(),40);
  await more.getByRole('button',{name:'Show 40 more entries'}).tap();await more.getByText('Showing 80 of 106 matching entries',{exact:true}).waitFor();assert.equal(await rows.count(),80);await more.scrollIntoViewIfNeeded();await screenshot('today-expanded');
  await b('Filter & find').tap();await b('Find tasks').tap();await f("Search today's tasks").fill('Dense current task 105');await page.getByRole('checkbox',{name:/Dense current task 105/}).waitFor();assert.equal(await rows.count(),1);assert.equal(await more.count(),0);await t('Showing 1 of 106 tasks').waitFor();await screenshot('today-search');
  await b('Clear task filters').tap();await more.getByText('Showing 80 of 106 matching entries',{exact:true}).waitFor();assert.equal(await rows.count(),80);
  step='dense offline';await waitCache(1);const saved=await cached();assert(saved.rows.length>106&&saved.rows.length<=500);
  fail=true;await page.reload();const offline=page.getByTestId('offline-agenda');
  await offline.getByTestId('offline-readback-context').waitFor({timeout:30000});assert(failed);
  const moreOffline=offline.getByTestId('large-agenda-rows');
  await moreOffline.getByText('Showing 40 of '+saved.rows.length+' matching entries',{exact:true}).waitFor();
  await moreOffline.getByRole('button',{name:'Show 40 more entries'}).tap();await moreOffline.getByText('Showing 80 of '+saved.rows.length+' matching entries',{exact:true}).waitFor();await moreOffline.scrollIntoViewIfNeeded();await screenshot('offline-many');
  assert.equal(await offline.getByTestId('offline-readback-day-only').count(),0);
  fail=false;await b('Refresh').tap();await t('0 of 106 done').waitFor({timeout:30000});assert.equal(await offline.count(),0);
  assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS '+w+' dense Today exact count, incremental rendering, full search and offline cache');return;
 }
 step='workload';const panel=await openWorkload(),summary=panel.getByTestId('workload-summary');await summary.waitFor();
 if(baseline){const actual=await summary.innerText();assert(!actual.includes('5190 min'));console.log('BASELINE: '+actual);await screenshot('before');return;}
 await summary.getByRole('heading',{name:'5190 min',exact:true}).waitFor();await summary.getByText('5190 min tasks · 0 min study',{exact:true}).waitFor();await panel.getByTestId('workload-'+tomorrow).getByText('5130 min tasks · 0 min study',{exact:true}).waitFor();await summary.scrollIntoViewIfNeeded();await screenshot('full-week');
 const cursor=reads.filter(x=>x.path.endsWith('task_occurrences')&&x.id?.startsWith('gt.'));assert(cursor.length>=10,'expected cursor continuation');
 const meta=reads.filter(x=>x.path.endsWith('/tasks')&&x.id?.startsWith('in.'));assert(meta.length>10);assert(meta.every(x=>x.id.split(',').length<=64),'metadata URL must be bounded');assert(reads.every(x=>x.owner?.startsWith('eq.')),'all agenda reads must pin owner');
 step='long day details';const tomorrowLabel=new Date(tomorrow+'T00:00:00Z').toLocaleDateString('en-GB',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});await panel.getByRole('button',{name:'Details for '+tomorrowLabel,exact:true}).tap();
 const longDay=panel.getByTestId('week-day-'+tomorrow),long=longDay.getByTestId('large-agenda-rows');
 await long.getByText('Showing 40 of 1008 matching entries',{exact:true}).waitFor();assert.equal(await longDay.getByTestId('week-entry-task').count(),40);await long.getByRole('button',{name:'Show 40 more entries'}).tap();await long.getByText('Showing 80 of 1008 matching entries',{exact:true}).waitFor();assert.equal(await longDay.getByTestId('week-entry-task').count(),80);await long.scrollIntoViewIfNeeded();const more=await long.getByRole('button',{name:'Show 40 more entries'}).boundingBox();assert(more&&more.height>=44);await screenshot('long-day');
 await panel.getByRole('button',{name:'Open Agenda timeline',exact:true}).tap();const timeline=page.getByTestId('agenda-timeline');await timeline.getByRole('heading',{name:'Agenda for '+tomorrowLabel,exact:true}).waitFor();await timeline.getByTestId('large-agenda-rows').getByText('Showing 40 of 1008 matching entries',{exact:true}).waitFor();
 await b('← Chat').tap();await panel.waitFor();await b('Close workload map').tap();await b('Home').tap();await t('0 Coins').waitFor();
 step='scoped cache';await waitCache(2);const saved=await cached();assert.equal(saved.scope,'day-only');assert.equal(saved.rows.length,1);assert(saved.rows.every(row=>row.day===saved.day));assert.equal(saved.rows[0].title,'Birch chat check');
 fail=true;await page.reload();const offline=page.getByTestId('offline-agenda');await offline.getByTestId('offline-readback-context').waitFor({timeout:30000});assert(failed);assert.equal(await page.getByTestId('home-blue-hour').count(),0);
 const scope=offline.getByTestId('offline-readback-day-only');await scope.getByText('One day saved',{exact:true}).waitFor();assert.match(await scope.innerText(),/upcoming days are not available offline/);
 await offline.getByText('Birch chat check',{exact:true}).waitFor();assert.equal(await offline.getByText('Dense saved task 1',{exact:true}).count(),0);
 const note=offline.getByRole('button',{name:'Record completion intention for Birch chat check'});await note.waitFor();await scope.scrollIntoViewIfNeeded();await screenshot('day-only');
 if(w===390){
  step='day only intention';await note.tap();await offline.getByText('Intention saved separately. Last saved status is unchanged.',{exact:true}).waitFor();
  await page.reload();await offline.getByText('Intention saved separately. Last saved status is unchanged.',{exact:true}).waitFor();await offline.getByRole('button',{name:'Discard intention for Birch chat check'}).tap();await note.waitFor();assert.deepEqual(writes,[]);
 }
 fail=false;await b('Refresh').tap();if(w===390){await offline.getByTestId('offline-review-context').waitFor({timeout:30000});await b('Home').tap();}await offline.waitFor({state:'detached',timeout:30000});await t('Birch chat check').waitFor({timeout:30000});
 if(w===390){
  step='restored complete week';const retry=await openWorkload();await retry.getByTestId('workload-summary').getByRole('heading',{name:'5190 min',exact:true}).waitFor();await b('Close workload map').tap();await b('Home').tap();
  step='foreign metadata';foreign=true;await page.reload();await offline.getByTestId('offline-readback-context').waitFor({timeout:30000});assert.equal(await page.getByTestId('home-blue-hour').count(),0);foreign=false;await b('Refresh').tap();await offline.waitFor({state:'detached',timeout:30000});await t('Birch chat check').waitFor({timeout:30000});
 }
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS '+w+' dense Agenda exact workload, bounded requests, no task or reward writes');
}catch(e){console.error('FAIL '+step,await page.locator('body').innerText().catch(()=>''),JSON.stringify({requests:reads.length,writes,errors,external,failed}));await screenshot('failure').catch(()=>{});throw e;}
finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
