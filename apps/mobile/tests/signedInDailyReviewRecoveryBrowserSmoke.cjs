// Actual fictional credential sign-in and user-authored private check-ins.
// Corruption is injected only into the isolated test owner's local storage.
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-daily-review-recovery';assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference',timezoneId:w===430?'Asia/Karachi':'UTC',acceptDownloads:true}),page=await ctx.newPage();
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true});
 const panel=page.getByTestId('daily-review-recovery'),original=page.getByTestId('daily-review-preserved-original'),reviewRows=panel.getByTestId('readable-checkin-row'),writes=[],external=[],errors=[],requests=[];
 const login=async(email,name,task)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();await t(task).waitFor();};
 const chat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor();};
 const send=async val=>{await f('Message X').fill(val);await b('Send message').tap();};
 const close=async()=>{await b('Close check-in').tap();await f('Message X').waitFor();};
 const history=async()=>{await send('Daily review history');await page.getByRole('heading',{name:'Your check-in history',exact:true}).waitFor();};
 const reloadHistory=async()=>{await page.goto(site+'#/chat');await page.reload();await f('Message X').waitFor();await history();};
 const snapshot=async name=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
 let step='login';
 page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
  if(req.method()==='POST')requests.push(req.postData()||'');
  if(/\/rpc\/(.*(?:task_creation|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|create_task|claim_reward|move_reviewed|carry_forward|correct_closed_task_history))/.test(u.pathname)||['PATCH','DELETE'].includes(req.method()))writes.push(u.pathname);
  return route.continue();
 });
 try{
  await page.clock.install({time:clock});await page.goto(site);await login('agenda@example.invalid','Agenda Birch','Birch chat check');await chat();
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/day-reviews/v1/'+owner,backup='@lifequest/day-review-recovery/v1/'+owner;
  const raw=()=>page.evaluate(k=>localStorage.getItem(k),key),retained=()=>page.evaluate(k=>localStorage.getItem(k),backup),setRaw=value=>page.evaluate(({key,value})=>localStorage.setItem(key,value),{key,value});
  step='author both snapshots';
  for(const [command,note,energy] of [['Morning check-in','QA morning private reflection','Energy low'],['Evening review','QA evening private reflection','Energy steady']]){
   await send(command);await f('Private check-in note').waitFor();await page.getByRole('radio',{name:energy,exact:true}).tap();await f('Private check-in note').fill(note);
   await b('Save private check-in').tap();await t('Check-in saved on this device.').waitFor();await close();
  }
  let good=JSON.parse(await raw());assert.equal(good.length,2);assert(good.every(e=>e.note.includes('QA ')&&e.timeZone==='UTC'));
  const broken={day:'2026-12-19',stage:'morning',note:'QA_CORRUPTED_PRIVATE_SENTINEL',counts:'invalid'};
  const morning=good.find(e=>e.stage==='morning');let damaged=JSON.stringify(w===430?[...good,broken,{...morning,note:'Ambiguous private duplicate'}]:[...good,broken],null,2);
  if(w===430)good=good.filter(e=>e.stage==='evening');
  await setRaw(damaged);
  if(w===320){
   step='unreadable morning opens focused repair instead of empty editable draft';
   await page.goto(site+'#/chat');await page.reload();await f('Message X').waitFor();await send('Morning check-in');
   await panel.getByRole('heading',{name:'Some check-ins need recovery'}).waitFor();
   assert.equal(await f('Private check-in note').count(),0);assert.equal(await b('Save private check-in').count(),0);
   await b('Review readable check-ins').tap();await panel.getByText(morning.note,{exact:true}).waitFor();
   await b('Cancel check-in recovery').tap();assert.equal(await raw(),damaged);assert.equal(await retained(),null);await close();
  }
  if(w===320)await reloadHistory();
  else{
   step='actual progress journal recovery entry';
   await page.goto(site+'#/chat');await page.reload();await f('Message X').waitFor();await b('Home').tap();await b('Progress journal').tap();
   await page.getByRole('heading',{name:'Progress journal',exact:true}).waitFor();
   if(w===430)await page.getByRole('tab',{name:'Day by day',exact:true}).tap();
   const route=page.getByTestId(w===430?'journal-checkin-recovery-days':'journal-checkin-recovery').getByRole('button',{name:'Open X check-in history',exact:true});
   await route.waitFor();await route.scrollIntoViewIfNeeded();const geometry=await route.boundingBox();assert(geometry&&geometry.height>=44&&geometry.width>=44);await snapshot('journal-recovery-route');await route.tap();await page.getByRole('heading',{name:'Your check-in history',exact:true}).waitFor();
  }
  step='readable recovery review and cancellation';
  await panel.getByRole('heading',{name:'Some check-ins need recovery'}).waitFor();await panel.getByText(good.length+' of '+(w===430?4:3)+' snapshots are readable.',{exact:true}).waitFor();
  assert.equal(await page.getByTestId('daily-review-history-entry').count(),0);assert.equal(await raw(),damaged);assert.equal(await retained(),null);await snapshot('recovery-entry');
  await b('Review readable check-ins').tap();await panel.getByRole('heading',{name:'Review readable check-ins',exact:true}).waitFor();assert.equal(await reviewRows.count(),good.length);
  assert.equal(await panel.getByText('QA_CORRUPTED_PRIVATE_SENTINEL',{exact:true}).count(),0);assert.equal(await panel.getByText('Ambiguous private duplicate',{exact:true}).count(),0);
  for(const e of good)await panel.getByText(e.note,{exact:true}).waitFor();
  const recover=b('Recover '+good.length+' readable '+(good.length===1?'check-in':'check-ins'));await recover.scrollIntoViewIfNeeded();const box=await recover.boundingBox();assert(box&&box.height>=44&&box.width>=44);await snapshot('recovery-review');
  await b('Cancel check-in recovery').tap();assert.equal(await raw(),damaged);assert.equal(await retained(),null);await b('Review readable check-ins').tap();
  if(w===320){
   step='backup write failure, interrupted replacement';
   await page.evaluate(backup=>{const old=Storage.prototype.setItem;window.__restoreRecoveryStorage=()=>{Storage.prototype.setItem=old};Storage.prototype.setItem=function(k,v){if(k===backup)throw Error('fixture backup write denied');return old.call(this,k,v)}},backup);
   await recover.tap();await t('Could not confirm recovery. Reload to inspect your saved reviews and original copy.').waitFor();assert.equal(await raw(),damaged);assert.equal(await retained(),null);
   await page.evaluate(key=>{window.__restoreRecoveryStorage();const old=Storage.prototype.setItem;window.__restoreRecoveryStorage=()=>{Storage.prototype.setItem=old};Storage.prototype.setItem=function(k,v){if(k===key)throw Error('fixture replacement write denied');return old.call(this,k,v)}},key);
   await recover.tap();await t('Could not confirm recovery. Reload to inspect your saved reviews and original copy.').waitFor();assert.equal(await raw(),damaged);assert.equal(await retained(),damaged);
   await page.evaluate(()=>window.__restoreRecoveryStorage());await reloadHistory();await panel.waitFor();await b('Review readable check-ins').tap();
  }else if(w===390){
   step='stale peer source refusal';
   const peer=await ctx.newPage();await peer.goto(site+'#/chat');
   good=good.map(e=>e.stage==='morning'?{...e,note:'QA newer private morning from peer'}:e);damaged=JSON.stringify([...good,broken],null,2);
   await peer.evaluate(({key,damaged})=>localStorage.setItem(key,damaged),{key,damaged});await peer.close();
   await recover.tap();await t('The saved reviews changed. No old review was applied. Reload before trying again.').waitFor();
   assert.equal(await raw(),damaged);assert.equal(await retained(),null);await b('Cancel check-in recovery').tap();await b('Reload saved check-ins').tap();await b('Review readable check-ins').tap();
  }
  step='exact recover and cold history readback';await recover.tap();await t('Readable check-ins recovered. The exact original stays private on this device.').waitFor();
  for(const e of good)await page.getByTestId('daily-review-history-entry').getByText(e.note,{exact:true}).waitFor();
  assert.equal(await page.getByTestId('daily-review-history-entry').count(),good.length);assert.deepEqual(JSON.parse(await raw()),good);assert.equal(await retained(),damaged);
  await snapshot('recovered-history');await reloadHistory();await original.waitFor();assert.deepEqual(JSON.parse(await raw()),good);assert.equal(await retained(),damaged);
  if(w===390){
   step='owner-selected real private export and exact backup removal';
   await close();await b('Home').tap();await b('Settings').tap();await b('Your data & privacy').tap();
   await page.getByRole('checkbox',{name:'Plans and notes on this device',exact:true}).tap();await b('Prepare export').tap();await b('Save export file').waitFor();
   const download=page.waitForEvent('download');await b('Save export file').tap();const file=await download,archive=JSON.parse(fs.readFileSync(await file.path(),'utf8'));
   const rows=archive.sections.find(s=>s.id==='device-plans').device;assert.equal(rows.find(r=>r.key===backup).value,damaged);assert.equal(rows.find(r=>r.key===key).value,await raw());
   await reloadHistory();await b('Manage preserved check-in original').tap();await b('Review removal of check-in original').tap();await b('Keep preserved check-in original').tap();assert.equal(await retained(),damaged);
   await b('Review removal of check-in original').tap();await b('Remove preserved check-in original permanently').tap();await t('Preserved check-in original removed. Active reviews are unchanged.').waitFor();assert.equal(await retained(),null);assert.deepEqual(JSON.parse(await raw()),good);
   step='recovered notes also appear through the journal on its original date';await close();await b('Home').tap();await b('Progress journal').tap();await page.getByRole('heading',{name:'Progress journal',exact:true}).waitFor();
   await page.getByRole('tab',{name:'Day by day',exact:true}).tap();await t('Read 2 saved check-ins').waitFor();
   assert.equal(await b('Open X check-in history').count(),0);await b('Read saved check-ins for 23 Dec 2026').tap();
   for(const entry of good)await t(entry.note).waitFor();assert.deepEqual(JSON.parse(await raw()),good);
  }
  if(w===430){
   step='different older original refused, explicit removal and exact retry';
   const prior=damaged;good=good.map(e=>({...e,note:'QA legitimately revised evening'}));damaged=JSON.stringify([...good,{...broken,day:'2026-12-18'}]);
   await setRaw(damaged);await reloadHistory();await b('Review readable check-ins').tap();await recover.tap();
   await t('A different original is already preserved. Export it first and explicitly review its removal before recovering again.').waitFor();assert.equal(await retained(),prior);assert.equal(await raw(),damaged);
   await b('Manage preserved check-in original').tap();await b('Review removal of check-in original').tap();await b('Keep preserved check-in original').tap();assert.equal(await retained(),prior);
   await b('Review removal of check-in original').tap();await b('Remove preserved check-in original permanently').tap();await t('Preserved check-in original removed. Active reviews are unchanged.').waitFor();
   await recover.tap();await t('Readable check-ins recovered. The exact original stays private on this device.').waitFor();assert.deepEqual(JSON.parse(await raw()),good);assert.equal(await retained(),damaged);
   step='unparseable original is not reconstructed';const unrecoverable='[{"note":"QA truncated';await setRaw(unrecoverable);await reloadHistory();await panel.getByText('No safe partial recovery could be verified.',{exact:true}).waitFor();assert.equal(await b('Review readable check-ins').count(),0);assert.equal(await raw(),unrecoverable);assert.equal(await retained(),damaged);
   await setRaw(JSON.stringify(good));await reloadHistory();await original.waitFor();await close();await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();
   await login('returning@example.invalid','Returning River','River private task');await chat();await history();await t('No check-ins saved yet.').waitFor();assert.equal(await original.count(),0);assert.equal(await retained(),damaged);
  }
  assert.deepEqual(writes,[]);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);assert(!JSON.stringify(requests).includes('QA_CORRUPTED_PRIVATE_SENTINEL'));assert(!JSON.stringify(requests).includes('QA evening private reflection'));
  console.log(w+'px real credential check-in recovery, exact retained original, cold history, no writes/uploads'+(w===320?', both storage failures and retry':w===390?', actual peer refusal and selected export/removal':', duplicate group refusal, different older copy, malformed refusal, second owner')+' PASS');
 }catch(e){console.error('FAILED '+step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-3000));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});process.exitCode=1;}
 finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
