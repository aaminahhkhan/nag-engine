const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-project-recovery';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,acceptDownloads:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],requests=[],external=[],businessWrites=[];
 page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}if(req.method()==='POST')requests.push(req.postData()||'');if(/\/rpc\/(create_task|create_chat_task_batch|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|delete_task)/.test(u.pathname)||['PATCH','DELETE'].includes(req.method()))businessWrites.push(u.pathname);return route.continue();});
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),panel=page.getByTestId('project-card-recovery');
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const send=async val=>{await f('Message X').fill(val);await b('Send message').tap();};
 const snapshot=async name=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
 const reloadCards=async()=>{await page.goto(site+'#/cards');await page.reload();};
 let step='login';
 try{
 await page.clock.install({time:clock});await page.goto(site);await login('agenda@example.invalid','Agenda Birch');await b('Chat with X').tap();
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner,backup='@lifequest/project-card-recovery/v1/'+owner;
 const raw=()=>page.evaluate(k=>localStorage.getItem(k),key),retained=()=>page.evaluate(k=>localStorage.getItem(k),backup);
 const setRaw=value=>page.evaluate(({key,value})=>localStorage.setItem(key,value),{key,value});
 await send('Add cards: exam: QA Recovery Networks due 2027-01-04; project: QA Recovery Portfolio | next: Draft outline'+(w===430?'; project: QA Recovery Duplicate':''));
 await page.getByTestId('card-batch-review').waitFor();await b('Save selected cards').tap();await page.getByText(/Saved [23] new cards/).waitFor();
 await send('Log progress: exam QA Recovery Networks: Fictional reviewed arrays; project QA Recovery Portfolio: Fictional outline finished');
 const progress=page.getByTestId('chat-progress-batch');await progress.waitFor();await b('Save 2 progress notes').tap();await progress.waitFor({state:'hidden'});
 let good=JSON.parse(await raw());assert.equal(good.length,w===430?3:2);assert.equal(good.filter(c=>c.progress.length).length,2);
 const broken={id:'qa-broken',title:'PRIVATE_CORRUPTED_SENTINEL',dueDate:'',progress:'not an array'};
 let damaged=JSON.stringify(w===430?[...good,broken,{...good[2],title:'Duplicate ambiguous copy'}]:[...good,broken],null,2);
 if(w===430)good=good.slice(0,2);
 await setRaw(damaged);await reloadCards();
 step='review';await t('Some cards need recovery').waitFor();await t('2 of '+(w===430?5:3)+' cards are readable.').waitFor();
 assert.equal(await b('New card').isEnabled(),false);assert.equal(await b('Open card: QA Recovery Networks').count(),0);
 assert.equal(await retained(),null);assert.equal(await raw(),damaged);
 await snapshot('recovery-entry');await b('Review readable cards').tap();
 await t('Review readable cards').waitFor();await t('QA Recovery Networks').waitFor();await t('QA Recovery Portfolio').waitFor();assert.equal(await t('PRIVATE_CORRUPTED_SENTINEL').count(),0);assert.equal(await t('Duplicate ambiguous copy').count(),0);
 const recover=b('Recover 2 readable cards');await recover.scrollIntoViewIfNeeded();const bounds=await recover.boundingBox();assert(bounds&&bounds.height>=44&&bounds.width>=44);
 await snapshot('recovery-review');await b('Cancel recovery').tap();await t('Some cards need recovery').waitFor();assert.equal(await raw(),damaged);assert.equal(await retained(),null);
 await b('Review readable cards').tap();
 if(w===320){
   step='backup failure and interrupted replacement';
   // Inject only an exact local synthetic storage failure, not an app action.
   await page.evaluate(({backup})=>{const orig=Storage.prototype.setItem;window.__qaRestore=()=>{Storage.prototype.setItem=orig};Storage.prototype.setItem=function(k,v){if(k===backup)throw Error('QA original-copy unavailable');return orig.call(this,k,v);};},{backup});
   await recover.tap();await t('Could not safely finish recovery. Nothing was intentionally overwritten; reload to check the saved library.').waitFor();
   assert.equal(await raw(),damaged);assert.equal(await retained(),null);
   await page.evaluate(({key})=>{window.__qaRestore();const orig=Storage.prototype.setItem;window.__qaRestore=()=>{Storage.prototype.setItem=orig};Storage.prototype.setItem=function(k,v){if(k===key)throw Error('QA replacement unavailable');return orig.call(this,k,v);};},{key});
   await recover.tap();await t('Could not safely finish recovery. Nothing was intentionally overwritten; reload to check the saved library.').waitFor();
   assert.equal(await raw(),damaged);assert.equal(await retained(),damaged);
   await page.evaluate(()=>window.__qaRestore());
   // Simulated interruption after preservation: real reload, then retry same exact bytes.
   await reloadCards();await t('Some cards need recovery').waitFor();await b('Review readable cards').tap();
 }else if(w===390){
   step='stale peer source refusal';
   const peer=await ctx.newPage();await peer.goto(site+'#/cards');
   good=[{...good[0],nextStep:'Peer authored update'},good[1]];
   damaged=JSON.stringify([...good,broken],null,2);
   await peer.evaluate(({key,damaged})=>localStorage.setItem(key,damaged),{key,damaged});await peer.close();
   await recover.tap();await t('The saved library or review changed. Nothing was overwritten; reload cards before trying again.').waitFor();
   assert.equal(await retained(),null);assert.equal(await raw(),damaged);
   await b('Cancel recovery').tap();await b('Reload saved cards').tap();await t('Some cards need recovery').waitFor();await b('Review readable cards').tap();
 }
 step='recover verified cards';await recover.tap();await t('Readable cards recovered. The exact original remains preserved on this device.').waitFor();
 assert.deepEqual(JSON.parse(await raw()),good);assert.equal(await retained(),damaged);await b('Open card: QA Recovery Networks').waitFor();await b('Open card: QA Recovery Portfolio').waitFor();
 await snapshot('recovered-library');await reloadCards();await b('Open card: QA Recovery Networks').waitFor();await t('Preserved original library').waitFor();assert.deepEqual(JSON.parse(await raw()),good);assert.equal(await retained(),damaged);
 if(w===390){
   step='actual private export contains exact preserved bytes';await b('Home').tap();await b('Settings').tap();await b('Your data & privacy').tap();await page.getByRole('checkbox',{name:'Plans and notes on this device',exact:true}).tap();await b('Prepare export').tap();await b('Save export file').waitFor();
   const download=page.waitForEvent('download');await b('Save export file').tap();const file=await download,exported=JSON.parse(fs.readFileSync(await file.path(),'utf8'));
   const local=exported.sections.find(s=>s.id==='device-plans').device;
   assert.equal(local.find(x=>x.key===backup).value,damaged);assert.equal(local.find(x=>x.key===key).value,await raw());
   await reloadCards();await b('Open card: QA Recovery Networks').waitFor();
   await b('Manage preserved original').tap();await b('Review removal of original').tap();await b('Keep original').tap();assert.equal(await retained(),damaged);
   await b('Review removal of original').tap();await b('Remove preserved original permanently').tap();await t('Preserved original removed. Your current cards are unchanged.').waitFor();assert.equal(await retained(),null);assert.deepEqual(JSON.parse(await raw()),good);
 }
 if(w===430){
   step='different retained original is never overwritten';
   const prior=damaged,updated=[{...good[0],nextStep:'Newer legitimate update'},good[1]];
   const second=JSON.stringify([...updated,{...broken,id:'new-malformed'}]);await setRaw(second);await reloadCards();await t('Some cards need recovery').waitFor();await b('Review readable cards').tap();await recover.tap();
   await t('A different original copy is already preserved. Export it first, then explicitly remove it before recovering this library.').waitFor();
   assert.equal(await retained(),prior);assert.equal(await raw(),second);
   await b('Manage preserved original').tap();await b('Review removal of original').tap();await b('Keep original').tap();assert.equal(await retained(),prior);
   await b('Review removal of original').tap();await b('Remove preserved original permanently').tap();await t('Preserved original removed. Your current cards are unchanged.').waitFor();
   await recover.tap();await t('Readable cards recovered. The exact original remains preserved on this device.').waitFor();good=updated;damaged=second;
   assert.equal(await retained(),second);assert.deepEqual(JSON.parse(await raw()),updated);
   step='whole invalid JSON never reconstructed';const unparseable='[{"title":"partial';await setRaw(unparseable);await reloadCards();await t('Could not open saved cards. Try again; nothing was overwritten.').waitFor();assert.equal(await recover.count(),0);assert.equal(await raw(),unparseable);assert.equal(await retained(),second);
   await setRaw(JSON.stringify(good));await reloadCards();await b('Open card: QA Recovery Networks').waitFor();
   step='different actual account cannot see original';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await b('Cards').tap();await t('No cards yet. Add an exam or ongoing project when you’re ready.').waitFor();assert.equal(await panel.count(),0);assert.equal(await retained(),second);
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(businessWrites,[]);assert(!JSON.stringify(requests).includes('PRIVATE_CORRUPTED_SENTINEL'));assert(!JSON.stringify(requests).includes('Fictional reviewed arrays'));
 console.log(w+'px recovered independently readable authored cards and exact history, preserved original, cold restore, no business/network writes'+(w===320?', backup and replacement storage failure/retry':w===390?', stale peer refusal, actual private archive and confirmed removal':', duplicate refusal, older copy protected, repeated recovery, malformed JSON and other-owner isolation')+' PASS');
 }catch(e){console.error('FAILED at '+step,await page.locator('body').innerText().catch(()=>''));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
 }finally{await browser.close();}})().catch(e=>{console.error(e.message);process.exitCode=1;});
