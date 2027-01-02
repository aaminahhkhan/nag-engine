const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',width=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),height=width===320?700:width===430?900:844;
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-private-queue',clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:width===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),tab=n=>page.getByRole('tab',{name:n,exact:true});
 const errors=[],external=[],writes=[],leaks=[];let step='login',key;
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const send=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
 const chat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor();};
 const raw=()=>page.evaluate(k=>localStorage.getItem(k),key);
 await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
  if(/Fictional private queue|sample-value|sample-source/.test((req.postData()||'')+decodeURIComponent(u.href)))leaks.push(u.pathname);
  if(req.method()==='PATCH'||req.method()==='DELETE'||/\/rpc\/.*(?:complete_occurrence|create.*task|mark_prayer|purchase_reward|claim_reward|save_reviewed)/.test(u.pathname))writes.push(u.pathname);
  return route.continue();});
 try{
  await page.goto(site);await login('agenda@example.invalid','Agenda Birch');await chat();
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);key='@lifequest/medications/v1/'+owner;
  step='actual saved private reminder';await send('Private reminder: Fictional private queue tomorrow at 9 am');await f('Medication name').waitFor();await f('Dose as written').fill('sample-value');await f('Dose unit').fill('sample unit');await f('Medication instruction source').fill('sample-source');await b('Save reminder').tap();await page.getByText(/Your private reminder is saved on this device/).waitFor();
  await f('Message X').waitFor();await send('Open private reminders');await tab('Saved schedules').tap();await t('Fictional private queue · Scheduled').waitFor();const before=await raw();assert.equal(JSON.parse(before).reminders.length,1);
  const entry=b('Check pending private alerts'),panel=page.getByTestId('private-medication-queue-result');
  if(process.env.LIFEQUEST_MED_QUEUE_BASELINE==='1'){assert.equal(await entry.count(),0);await page.screenshot({path:out+'/before-'+width+'.png'});console.log('BASELINE: ordinary schedule view cannot check actual private pending queue');return;}
  step='focused saved schedules before any scrolling';
  const list=page.getByTestId('medication-saved-schedules'),safety=page.getByTestId('medication-schedule-safety'),first=t('Fictional private queue · Scheduled');
  await list.waitFor();await safety.getByText('Your instructions only',{exact:true}).waitFor();
  await safety.getByText(/Never take a second dose based on this log/).waitFor();
  await t('Device alerts are available in the installed Android or iOS app.').waitFor();
  const firstBox=await first.boundingBox(),firstAction=await b('Pause reminder: Fictional private queue').boundingBox();
  assert(firstBox.y>=0&&firstBox.y+firstBox.height<=height-12,'First saved schedule must be visible at entry: '+JSON.stringify(firstBox));
  assert(firstAction.height>=44&&firstAction.width>=44&&firstAction.y+firstAction.height<=height,'Pause must be visible and reachable without scrolling: '+JSON.stringify(firstAction));
  assert.equal(await panel.count(),0);assert.equal(await raw(),before);
  assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));
  await page.screenshot({path:out+'/top-'+width+'.png'});fs.copyFileSync(out+'/top-'+width+'.png',out+'/entry-'+width+'.png');console.log('INITIAL ROW',firstBox,'PRIMARY PAUSE',firstAction,'HEIGHT',height);
  step='browser truthful unsupported private queue';await entry.waitFor();const box=await entry.boundingBox();assert(box.width>=44&&box.height>=44);
  const contrast=await entry.evaluate(el=>{const label=el.querySelector('div')||el;const rgb=s=>s.match(/\d+(?:\.\d+)?/g).slice(0,3).map(Number);const lum=c=>c.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);const a=lum(rgb(getComputedStyle(label).color)),b=lum(rgb(getComputedStyle(el).backgroundColor));return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);});assert(contrast>=4.5,'Compact phone check contrast '+contrast);
  if(width===430){await entry.focus();assert(await entry.evaluate(el=>el===document.activeElement));await page.keyboard.press('Enter');}else await entry.tap();
  await panel.getByText('Android queue unavailable in this browser',{exact:true}).waitFor();assert.equal(await panel.getByText(/verified pending alert/).count(),0);assert.equal(await panel.getByText(/Fictional private queue|sample-value|sample-source/).count(),0);
  await panel.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/unavailable-'+width+'.png'});assert.equal(await raw(),before);
  await b('Close private alert check').tap();assert.equal(await panel.count(),0);assert.equal(await raw(),before);
  await tab('Paused & ended').tap();await t('No reminders match this filter.').waitFor();assert.equal(await first.count(),0);
  await tab('Active & future').tap();await first.waitFor();await tab('All').tap();await first.waitFor();assert.equal(await raw(),before);
  if(width===390){
   step='actual peer change invalidates read';await entry.tap();await panel.waitFor();
   const peer=await ctx.newPage();await peer.goto(site);const changed=JSON.parse(before);changed.reminders[0].active=false;await peer.evaluate(({key,changed})=>localStorage.setItem(key,JSON.stringify(changed)),{key,changed});await peer.close();await b('Retry records').waitFor();assert.equal(await entry.count(),0);await b('Retry records').tap();await t('Fictional private queue · Paused').waitFor();assert.equal(JSON.parse(await raw()).reminders[0].active,false);
  }
  if(width===430){step='actual different owner';await b('Chat').tap();await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await chat();await send('Open private reminders');await tab('Saved schedules').tap();await entry.waitFor();await entry.tap();await panel.getByText('Android queue unavailable in this browser',{exact:true}).waitFor();assert.equal(await page.getByText(/Fictional private queue/).count(),0);assert.equal(await raw(),before);const gated=new URL(site);gated.searchParams.set('fixture','medication-queue-review');await page.goto(gated.toString());await t('Returning River').waitFor();assert.equal(await page.getByText('Fictional private Android queue · visual QA only',{exact:true}).count(),0);}
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(writes,[]);assert.deepEqual(leaks,[]);console.log('PASS '+width+' actual private alert queue entry, truthful browser refusal, no record/reward/network changes'+(width===390?', stale peer':width===430?', owner isolation':''));
 }catch(e){console.error('FAILED '+step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-3000));await page.screenshot({path:out+'/failure-'+width+'.png'}).catch(()=>{});process.exitCode=1;}
 finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
