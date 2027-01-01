const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const url=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',shots=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-guest-dense';
fs.mkdirSync(shots,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 for(const[w,normalHeight]of[[320,700],[390,844],[430,900]].filter(([w])=>!process.env.LIFEQUEST_QA_WIDTH||w===+process.env.LIFEQUEST_QA_WIDTH)){
 const h=process.env.LIFEQUEST_QA_HEIGHT?+process.env.LIFEQUEST_QA_HEIGHT:normalHeight;
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();const outside=[],errors=[];
 page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date('2026-12-23T10:00:00+05:00')});
 await ctx.route('**/*',r=>{if(new URL(r.request().url()).origin===new URL(url).origin)return r.continue();outside.push(r.request().url());return r.abort();});
 const b=n=>page.getByRole('button',{name:n,exact:true}),tab=n=>page.getByRole('tab',{name:n,exact:true}),c=n=>page.getByRole('checkbox',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true});
 const raw=()=>page.evaluate(()=>{const id=localStorage.getItem('@lifequest/guest-installation/v1');return {id,bytes:localStorage.getItem('@lifequest/guest-plan/v1/'+id)};});
 const snap=async name=>{assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:shots+'/'+name+'-'+w+'.png'});};
 const seed=async(plan)=>page.evaluate(x=>localStorage.setItem('@lifequest/guest-plan/v1/'+x.ownerId,JSON.stringify(x)),plan);
 try{
 await page.goto(url);await b('Plan offline as guest').tap();await t('Plan here, even offline.').waitFor();
 await b('New task').tap();await f('Offline task title').fill('Real local note');await b('Add offline task').tap();await t('Real local note').waitFor();
 const original=JSON.parse((await raw()).bytes),base=original.tasks[0];
 const item=(n,title,date,extra={})=>({...base,id:'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),title,occurrenceDate:date,...extra});
 const plan={...original,tasks:[base,...Array.from({length:24},(_,i)=>item(100+i,`Lesson ${String(i+1).padStart(2,'0')}`,'2026-12-23')),
  item(200,'Repeat worksheet','2026-12-21'),item(201,'Repeat worksheet','2026-12-22'),item(202,'Zebra report','2026-12-23'),
  ...Array.from({length:19},(_,i)=>item(300+i,`Future ${String(i+1).padStart(2,'0')}`,'2026-12-24')),
  ...Array.from({length:12},(_,i)=>item(400+i,`Checked ${String(i+1).padStart(2,'0')}`,'2026-12-22',{completed:true,completedOn:'2026-12-22'}))]};
 await seed(plan);await page.reload();await t('Today & unfinished · 28').waitFor();
 if(process.env.LIFEQUEST_QA_GUEST_DENSE_BEFORE==='1'){
  assert.equal(await c('Complete Zebra report').count(),1);assert.equal(await page.getByRole('checkbox').count(),28);assert.equal(await b('Find offline tasks').count(),0);await snap('before');console.log('BASELINE '+w+' all 28 active rows rendered, no finder');
  if(w===430){
   await page.clock.setSystemTime(new Date('2026-12-23T23:59:59+05:00'));
   await page.evaluate(()=>new Promise(resolve=>{const id=localStorage.getItem('@lifequest/guest-installation/v1');navigator.locks.request('lifequest:@lifequest/guest-plan/v1/'+id,async()=>{await new Promise(release=>{window.__denseRelease=release;resolve();});});}));
   try{await c('Complete Zebra report').tap();await page.clock.setSystemTime(new Date('2026-12-24T00:00:02+05:00'));}finally{await page.evaluate(()=>window.__denseRelease());}
   await t('✓ Zebra report').waitFor();const marked=JSON.parse((await raw()).bytes).tasks.find(x=>x.title==='Zebra report');assert.equal(marked.completedOn,'2026-12-23');await snap('before-midnight-write');console.log('BASELINE 430 queued local completion recorded yesterday after midnight');
  }
  continue;
 }
 const list=page.getByTestId('guest-task-list'),controls=page.getByTestId('guest-list-controls');await controls.waitFor();
 assert.equal(await list.getByRole('checkbox').count(),8);await t('Showing 1–8 of 28').waitFor();const firstCheck=await list.getByRole('checkbox').first().boundingBox(),footer=await b('Sign in or create account to import').boundingBox();assert(firstCheck&&footer&&firstCheck.height>=44&&firstCheck.y+firstCheck.height<footer.y,'first check remains reachable at narrow height');await snap('today');
 for(const name of ['Previous offline task page','Next offline task page','Find offline tasks']){const box=await b(name).boundingBox();assert(box&&box.width>=44&&box.height>=44&&box.x>=0&&box.x+box.width<=w&&box.y+box.height<=h,name+' must fit');}
 await b('Next offline task page').tap();await t('Showing 9–16 of 28').waitFor();assert.equal(await list.getByRole('checkbox').count(),8);
 await b('Next offline task page').tap();await b('Next offline task page').tap();await t('Showing 25–28 of 28').waitFor();await t('Zebra report').waitFor();assert.equal(await b('Next offline task page').isEnabled(),false);
 await b('Find offline tasks').tap();await f('Find offline task by title or date').fill('2026-12-21');await t('Showing 1–1 of 1').waitFor();assert.equal(await list.getByRole('checkbox').count(),1);await c('Complete Repeat worksheet · 2026-12-21').waitFor();await f('Find offline task by title or date').fill('repeat worksheet');await t('Showing 1–2 of 2').waitFor();
 assert.equal(await list.getByRole('checkbox').count(),2);await t('Repeat worksheet').first().waitFor();await snap('duplicates');
 const first=c('Complete Repeat worksheet · 2026-12-21');const second=c('Complete Repeat worksheet · 2026-12-22');await first.tap();await t('✓ Repeat worksheet').waitFor();
 assert.equal(await second.getAttribute('aria-checked'),'false');let saved=JSON.parse((await raw()).bytes);assert.equal(saved.tasks.find(x=>x.id===plan.tasks.find(x=>x.title==='Repeat worksheet'&&x.occurrenceDate==='2026-12-21').id).completed,true);assert.equal(saved.tasks.find(x=>x.title==='Repeat worksheet'&&x.occurrenceDate==='2026-12-22').completed,false);
 await f('Find offline task by title or date').fill('missing query');await t('No saved tasks match this search.').waitFor();assert.equal(await list.getByRole('checkbox').count(),0);
 await b('Clear offline task search').tap();await t('Showing 1–8 of 28').waitFor();await tab('Upcoming').tap();await t('Showing 1–8 of 19').waitFor();
 await b('Find offline tasks').tap();await f('Find offline task by title or date').fill('future 19');await t('Showing 1–1 of 1').waitFor();await t('Future 19').waitFor();assert.equal(await c('Complete Future 19').isEnabled(),false);
 await b('Task options: Future 19').tap();await b('Edit Future 19').tap();await f('Offline task title').fill('Future changed');await b('Save local changes').tap();await t('Local changes saved.').waitFor();await t('Future changed').waitFor();
 await tab('History').tap();await t('Showing 1–8 of 13').waitFor();await b('Next offline task page').tap();await t('Showing 9–13 of 13').waitFor();await snap('history');
 const savedBefore=(await raw()).bytes;await page.reload();await tab('History').tap();await t('Showing 1–8 of 13').waitFor();assert.equal((await raw()).bytes,savedBefore);
 if(w===430){
   await tab('Today').tap();await b('Find offline tasks').tap();await f('Find offline task by title or date').fill('Zebra report');await t('Zebra report').waitFor();
   const beforeMidnight=(await raw()).bytes;
   await page.clock.setSystemTime(new Date('2026-12-23T23:59:59+05:00'));
   await page.evaluate(()=>new Promise(resolve=>{const id=localStorage.getItem('@lifequest/guest-installation/v1');navigator.locks.request('lifequest:@lifequest/guest-plan/v1/'+id,async()=>{await new Promise(release=>{window.__denseRelease=release;resolve();});});}));
   try{await c('Complete Zebra report').tap();await page.clock.setSystemTime(new Date('2026-12-24T00:00:02+05:00'));}finally{await page.evaluate(()=>window.__denseRelease());}
   await t('The offline plan changed in another window or the date changed. Reload it and review again; nothing was overwritten.').waitFor();assert.equal((await raw()).bytes,beforeMidnight,'A queued check must not write yesterday after midnight');await t('24 Dec 2026 · Only on this device').waitFor();await snap('midnight-refusal');await b('Reload local plan').tap();await t('24 Dec 2026 · Only on this device').waitFor();assert.equal((await raw()).bytes,beforeMidnight);
 }
 assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);console.log('PASS '+w+' dense offline sections, exact duplicate check, search, pagination, edit, history and reload; no network');
 }catch(e){console.error(await page.locator('body').innerText().catch(()=>''));await snap('failed').catch(()=>{});throw e;}finally{await ctx.close();}
 }
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
