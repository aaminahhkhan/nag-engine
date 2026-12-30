const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const url=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8765/',shots=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-offline-guest-qa';
const entry=new URL('?fixture=offline-guest-qa',url).href;
fs.mkdirSync(shots,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 for(const [w,h] of [[320,700],[390,844],[430,900]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},acceptDownloads:true,isMobile:true,hasTouch:true,timezoneId:'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 let step='actual QA entry';const errors=[],outside=[];page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date('2026-12-23T10:00:00+05:00')});
 await ctx.route('**/*',r=>{if(new URL(r.request().url()).origin===new URL(url).origin)return r.continue();outside.push(r.request().url());return r.abort();});
 const b=n=>page.getByRole('button',{name:n,exact:true}),r=n=>page.getByRole('radio',{name:n,exact:true}),c=n=>page.getByRole('checkbox',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),tab=n=>page.getByRole('tab',{name:n,exact:true}),h1=n=>page.getByRole('heading',{name:n,exact:true});
 const snapshot=()=>page.evaluate(()=>{const installation=localStorage.getItem('@lifequest/guest-installation/v1');return {mode:localStorage.getItem('@lifequest/guest-mode/v1'),tabMode:sessionStorage.getItem('@lifequest/guest-mode/v1'),bytes:localStorage.getItem('@lifequest/guest-plan/v1/'+installation)}});
 const download=async()=>{const event=page.waitForEvent('download');await b('Save private text file').tap();const file=await event;assert.equal(file.suggestedFilename(),'lifequest-offline-plan-2026-12-23.txt');return fs.readFileSync(await file.path(),'utf8')};
 try{
 await page.goto(entry);await h1('Plan here, even offline.').waitFor();const entered=await snapshot();assert.equal(entered.mode,'1');assert.equal(entered.tabMode,'1');
 await b('New task').tap();await f('Offline task title').fill('QA guest notes');await b('Add offline task').tap();await c('Complete QA guest notes').tap();await t('✓ QA guest notes').waitFor();
 await b('New task').tap();await f('Offline task title').fill('QA guest routine');await r('Daily routine').tap();await r('Every day').tap();await b('Add offline task').tap();await c('Complete QA guest routine').tap();await t('✓ QA guest routine').waitFor();
 await tab('History').tap();await h1('Local completion history · 2').waitFor();const original=await snapshot();assert(JSON.parse(original.bytes).tasks.every(task=>task.completedDays?.length===1||task.completed===true||task.completedOn));
 step='race initial copy review with local reload on its actual click';
 // The other-window storage event is delivered at the same actual click
 // that opens the reader. Initial preparation must wait for the durable
 // current bytes, not require a second manual Review click.
 await page.evaluate(()=>{
  const button=document.querySelector('[aria-label="Review a private copy"]');
  if(!button)throw Error('Missing real copy button');
  button.addEventListener('click',()=>{
   const id=localStorage.getItem('@lifequest/guest-installation/v1'),key='@lifequest/guest-plan/v1/'+id;
   const before=localStorage.getItem(key),plan=JSON.parse(before);
   plan.tasks.find(task=>task.title==='QA guest notes').effort=5;
   const after=JSON.stringify(plan);localStorage.setItem(key,after);
   window.dispatchEvent(new StorageEvent('storage',{key,oldValue:before,newValue:after,storageArea:localStorage,url:window.location.href}));
  },{capture:true,once:true});
 });
 await b('Review a private copy').click();await h1('2 local · 0 imported').waitFor();await t('2 dated local checks · 0 awaiting import confirmation').waitFor();
 assert.equal(await b('Review current local plan').count(),0,'Initial storage reload cannot strand a real guest in an error panel');
 const afterInitial=await snapshot();assert.equal(JSON.parse(afterInitial.bytes).tasks.find(x=>x.title==='QA guest notes').effort,5);
 const text=await download();assert(text.includes('QA guest notes'));assert(text.includes('QA guest routine'));assert(text.includes('Effort: 5/5'));assert.equal((await snapshot()).bytes,afterInitial.bytes);
 await page.screenshot({path:shots+'/guest-copy-ready-'+w+'.png'});
 step='later exact snapshot is not silently replaced';
 const peer=await ctx.newPage();await peer.goto(entry);await peer.getByRole('heading',{name:'Plan here, even offline.',exact:true}).waitFor();
 const changed=await peer.evaluate(()=>{const id=localStorage.getItem('@lifequest/guest-installation/v1'),key='@lifequest/guest-plan/v1/'+id;const plan=JSON.parse(localStorage.getItem(key));plan.tasks.find(task=>task.title==='QA guest notes').effort=4;localStorage.setItem(key,JSON.stringify(plan));return JSON.stringify(plan)});
 await peer.close();
 await t('The local plan changed or is unavailable. Review the current saved copy.').waitFor();assert.equal(await b('Save private text file').isEnabled(),false);
 await b('Review current local plan').tap();await h1('2 local · 0 imported').waitFor();assert((await download()).includes('Effort: 4/5'));assert.equal((await snapshot()).bytes,changed);
 step='leave real guest mode and cold reenter with originals retained';
 await b('Back to offline plan').tap();await h1('Local completion history · 2').waitFor();
 await b('Sign in or create account to import').tap();await page.waitForURL('**/?fixture=agenda-ui-review');
 const left=await snapshot();assert.equal(left.mode,null);assert.equal(left.tabMode,'0');assert.equal(left.bytes,changed);
 await page.goto(entry);await h1('Plan here, even offline.').waitFor();assert.equal((await snapshot()).mode,'1');await tab('History').tap();await h1('Local completion history · 2').waitFor();await b('Review a private copy').tap();await h1('2 local · 0 imported').waitFor();await t('2 dated local checks · 0 awaiting import confirmation').waitFor();
 assert((await download()).includes('Effort: 4/5'));assert.equal((await snapshot()).bytes,changed);
 assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
 console.log(w+'px actual isolated QA guest-mode entry, initial current-copy review, later stale refusal, real download, leave/reopen original plan and zero network PASS');
 }catch(e){console.error('FAIL '+w+' '+step,await page.locator('body').innerText().catch(()=>''),JSON.stringify({errors,outside}));await page.screenshot({path:shots+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
 }
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
