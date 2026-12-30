const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const url=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',shots=process.env.LIFEQUEST_QA_SHOTS||'/tmp/guest-copy-shots';
const owner='00000000-0000-4000-8000-000000000091',archiveId='00000000-0000-4000-8000-000000000092';
fs.mkdirSync(shots,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 for(const [w,h] of [[320,700],[390,844],[430,900]].filter(([w])=>!process.env.LIFEQUEST_QA_WIDTH||w===+process.env.LIFEQUEST_QA_WIDTH)){
 const ctx=await browser.newContext({viewport:{width:w,height:h},acceptDownloads:true,isMobile:true,hasTouch:true,timezoneId:'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const outside=[],errors=[];let step='guest entry';
 page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date('2026-12-23T10:00:00+05:00')});
 await ctx.route('**/*',r=>{if(new URL(r.request().url()).origin===new URL(url).origin)return r.continue();outside.push(r.request().url());return r.abort();});
 const b=n=>page.getByRole('button',{name:n,exact:true}),r=n=>page.getByRole('radio',{name:n,exact:true}),c=n=>page.getByRole('checkbox',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),tab=n=>page.getByRole('tab',{name:n,exact:true}),h1=n=>page.getByRole('heading',{name:n,exact:true}),preview=page.getByTestId('guest-copy-screen');
 const raw=()=>page.evaluate(()=>{const id=localStorage.getItem('@lifequest/guest-installation/v1');return {id,bytes:localStorage.getItem('@lifequest/guest-plan/v1/'+id)};});
 const snap=async key=>{assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:shots+'/'+key+'-'+w+'.png'});};
 const write=async(peer,bytes)=>peer.evaluate(raw=>{const id=localStorage.getItem('@lifequest/guest-installation/v1');localStorage.setItem('@lifequest/guest-plan/v1/'+id,raw);},bytes);
 const download=async()=>{const result=page.waitForEvent('download');await b('Save private text file').tap();const d=await result;assert.equal(d.suggestedFilename(),'lifequest-offline-plan-2026-12-24.txt');return fs.readFileSync(await d.path(),'utf8');};
 try{
 await page.goto(w===430?new URL('?fixture=offline-guest-qa',url).href:url);
 if(w===430){await b('Plan offline as guest').waitFor();assert.equal(await page.getByRole('heading',{name:'Opening offline guest QA',exact:true}).count(),0);assert.notEqual(await page.evaluate(()=>localStorage.getItem('@lifequest/guest-mode/v1')),'1','normal build must not enable guest QA route');}
 await b('Plan offline as guest').tap();await h1('Plan here, even offline.').waitFor();await tab('History').tap();assert.equal(await b('Review a private copy').count(),0);await tab('Today').tap();
 await b('New task').tap();await f('Offline task title').fill('Read a chapter');await b('Add offline task').tap();await t('Read a chapter').waitFor();await c('Complete Read a chapter').tap();await t('✓ Read a chapter').waitFor();
 await b('New task').tap();await f('Offline task title').fill('Daily study');await r('Daily routine').tap();await r('Every day').tap();await b('Add offline task').tap();await t('Daily study').waitFor();await c('Complete Daily study').tap();await t('✓ Daily study').waitFor();
 await b('New task').tap();await f('Offline task title').fill('Email notes');await f('Offline task date').fill('2026-12-25');await b('Timing and effort details').tap();await f('Offline task time').fill('18:30');await f('Offline task duration').fill('35');await c('Priority').tap();await b('Add offline task').tap();await t('Email notes').waitFor();
 await page.clock.fastForward(24*60*60*1000);await tab('Today').tap();await t('Daily study').waitFor();await c('Complete Daily study').tap();await t('✓ Daily study').waitFor();
 await tab('History').tap();await h1('Local completion history · 2').waitFor();
 if(process.env.LIFEQUEST_QA_GUEST_COPY_BEFORE==='1'){assert.equal(await b('Review a private copy').count(),0);await snap('before');console.log('BASELINE guest history has no personal copy action');continue;}
 step='archive and pending test fixture';const peer=await ctx.newPage();
 try{
  await peer.goto(url);await peer.waitForFunction(()=>!!localStorage.getItem('@lifequest/guest-installation/v1'));
  const original=await raw(),plan=JSON.parse(original.bytes),future=plan.tasks.find(x=>x.title==='Email notes');
  // Real authored current tasks; seed just an explicitly fictional archived original
  // and pending import receipt shape to evaluate the local-only disclosure policy.
  plan.importArchive=[{task:{...plan.tasks.find(x=>x.title==='Read a chapter'),id:archiveId,title:'Old imported notes'},confirmedAt:'2026-12-23T12:00:00Z',targetDate:'2026-12-23'}];
  plan.pendingImports=[{task:future,accountId:owner,targetDate:future.occurrenceDate,reviewedDay:'2026-12-24',zone:'Asia/Karachi'}];
  await write(peer,JSON.stringify(plan));await b('Review a private copy').waitFor();await page.waitForFunction(()=>JSON.parse(localStorage.getItem('@lifequest/guest-plan/v1/'+localStorage.getItem('@lifequest/guest-installation/v1'))).importArchive.length===1);
  step='actual private copy review';if(w===430){await b('Review a private copy').focus();await page.keyboard.press('Enter');}else await b('Review a private copy').tap();
  await preview.waitFor();await h1('3 local · 0 imported').waitFor();await t('1 local archived task · no account data').waitFor();await t('3 dated local checks · 1 awaiting import confirmation').waitFor();
  await snap('local');const save=b('Save private text file'),box=await save.boundingBox();assert(box&&box.height>=44&&box.y+box.height<=h);
  let content=await download();assert(content.includes('Task: "Read a chapter"'));assert(content.includes('2026-12-23, 2026-12-24'));assert(content.includes('Task: "Email notes"'));assert(content.includes('18:30 | Estimate: 35 min'));assert(content.includes('Import awaiting confirmation'));assert(!content.includes('Old imported notes'));assert(!content.includes(owner));assert(!content.includes(original.id));assert(!content.includes(future.id));assert.equal((await raw()).bytes,JSON.stringify(plan));
  await c('Include imported originals').tap();await h1('3 local · 1 imported').waitFor();await t('4 dated local checks · 1 awaiting import confirmation').waitFor();
  let shown=[];while(true){shown.push(await preview.getByTestId('guest-copy-preview').innerText());if(!await b('Next page').isEnabled())break;await b('Next page').tap();}
  assert(shown.join('\n').includes('Task: "Old imported notes"'));await snap('included-last');
  content=await download();assert(content.includes('Task: "Old imported notes"'));assert(!content.includes(archiveId));assert(!content.includes(owner));assert.equal((await raw()).bytes,JSON.stringify(plan));
  step='peer invalidates exact reviewed source';plan.tasks.find(x=>x.title==='Daily study').effort=5;await write(peer,JSON.stringify(plan));await t('The local plan changed or is unavailable. Review the current saved copy.').waitFor();assert.equal(await save.isEnabled(),false);await b('Review current local plan').tap();await h1('3 local · 1 imported').waitFor();content=await download();assert(content.includes('Effort: 5/5'));assert.equal((await raw()).bytes,JSON.stringify(plan));
  if(w===390){step='damaged source must not download or overwrite';await write(peer,'{broken');await t('The local plan changed or is unavailable. Review the current saved copy.').waitFor();assert.equal(await save.isEnabled(),false);assert.equal((await raw()).bytes,'{broken');await write(peer,JSON.stringify(plan));await page.waitForFunction(()=>[...document.querySelectorAll('[role=button]')].some(b=>b.getAttribute('aria-label')==='Review current local plan'&&b.getAttribute('aria-disabled')!=='true'));await b('Review current local plan').tap();await h1('3 local · 1 imported').waitFor();}
  await b('Back to offline plan').tap();await h1('Local completion history · 2').waitFor();if(w===430)await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Review a private copy');
  await page.reload();await tab('History').tap();await t('✓ Daily study').waitFor();assert.equal((await raw()).bytes,JSON.stringify(plan));
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);console.log('PASS '+w+' actual guest tasks, exact saved text, optional imported originals, paged review, peer stale refusal, no network/writes, cold history');
 }finally{await peer.close();}
 }catch(e){console.error('FAIL '+step,await page.locator('body').innerText().catch(()=>''));await snap('failed').catch(()=>{});throw e;}finally{await ctx.close();}
 }
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
