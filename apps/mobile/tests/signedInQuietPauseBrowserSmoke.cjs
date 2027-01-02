const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');const {openSettingsSection}=require('./settingsNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-quiet-shots';
const clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844;assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
const email='overdue-rest@example.invalid';
const result=async()=>{const r=await fetch(fixture+'/qa/passive-result',{method:'POST',headers:{'Content-Type':'application/json','apikey':'local-signed-in-fixture-only','X-LifeQuest-QA-Control':'local-fixture-clock'},body:JSON.stringify({email})});assert(r.ok);return r.json();};
async function until(pred,reason){for(let i=0;i<200;i++){if(await pred())return;await new Promise(r=>setTimeout(r,60));}throw Error(reason);}
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference',timezoneId:w===430?'Asia/Karachi':'UTC'}),page=await ctx.newPage();
 const patches=[],unexpected=[],claims=[],errors=[],external=[];let stage='login';
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),controls=page.getByTestId('in-app-quiet-controls'),strip=page.getByTestId('in-app-quiet-strip'),settings=page.getByRole('heading',{name:'Profile & Settings',exact:true}),cue=page.getByTestId('overdue-checkin-caption');
 const read=key=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
 const owner=()=>page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
 const login=async(user,name)=>{await f('Email').fill(user);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const close=async()=>{await b('Close settings').tap();await settings.waitFor({state:'hidden'});};
 const send=async msg=>{await f('Message X').fill(msg);await b('Send message').tap();};
 await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
   if(req.method()==='PATCH'&&u.pathname.endsWith('/rest/v1/profiles'))patches.push(req.postDataJSON());
   if(/\/rpc\/(claim_overdue_nag|claim_passive_nag)$/.test(u.pathname))claims.push(req.postDataJSON());
   if(/\/rpc\/(save_reviewed_task_creation|complete_occurrence|uncomplete_occurrence|create_chat_task_batch|x_rewards_action|adjust_trust|claim_reward|purchase_reward|delete_task)$/.test(u.pathname)||req.method()==='DELETE')unexpected.push(u.pathname);
   return route.continue();});
 try{
  await page.goto(site);await login(email,'Rest Rowan');await t('0 Coins').waitFor();
  const a=await owner(),key='@lifequest/in-app-quiet-pause/v1/'+a;
  assert.equal((await result()).attempts,0);assert.equal(await read(key),null);
  stage='natural request opens review only; duration is selected but not saved';
  await b('Chat with X').tap();await send('Pause X for 30 minutes');await settings.waitFor();await controls.waitFor();
  const selected=controls.getByRole('radio',{name:'30 minute quiet break',exact:true});await selected.waitFor();assert.equal(await selected.getAttribute('aria-checked'),'true');
  assert.equal(await page.getByRole('switch',{name:'X reminders',exact:true}).isChecked(),false);assert.equal(await read(key),null);assert.deepEqual(patches,[]);assert.equal(claims.length,0);
  for(const name of ['15 minute quiet break','30 minute quiet break','60 minute quiet break']){const target=controls.getByRole('radio',{name,exact:true});await target.scrollIntoViewIfNeeded();const box=await target.boundingBox();assert(box&&box.width>=44&&box.height>=44&&box.x>=0&&box.x+box.width<=w,JSON.stringify(box));}
  await controls.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/quiet-review-'+w+'.png'});
  stage='save only the device-local exact duration; no profile or task write';
  await controls.getByRole('button',{name:'Pause X for 30 min',exact:true}).tap();
  await controls.getByText(/X is quiet for about 30 min/).waitFor();
  const saved=await read(key);assert.equal(saved.owner,a);assert.equal(saved.version,1);assert.equal(saved.until-saved.startedAt,30*60000);assert.deepEqual(patches,[]);
  await controls.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/quiet-active-'+w+'.png'});
  await close();await strip.getByText(/X quiet · 30 min/).waitFor();await b('Home').tap();await strip.waitFor();assert.equal(await cue.count(),0);
  await page.screenshot({path:out+'/quiet-home-'+w+'.png'});
  stage='explicit profile switch on while local pause remains; no unsolicited reservation';
  await b('Settings').tap();await openSettingsSection(page,'reminders');await controls.getByText(/X is quiet/).waitFor();
  await page.getByRole('switch',{name:'X reminders',exact:true}).tap();await b('Save changes').tap();await settings.waitFor({state:'hidden'});
  assert.deepEqual(patches,[{nags_enabled:true}]);await page.clock.fastForward(32_000);assert.equal((await result()).attempts,0);assert.equal(claims.length,0);assert.deepEqual(await read(key),saved);
  stage='reload keeps quiet break, normal Agenda stays usable, no claim from cold startup';
  await page.reload();await t('Rest Rowan').waitFor();await strip.waitFor();assert.deepEqual(await read(key),saved);await page.clock.fastForward(32_000);assert.equal((await result()).attempts,0);
  await b('Agenda').tap();await page.getByRole('checkbox',{name:/Write notes/}).waitFor();await strip.waitFor();assert.equal(await page.getByRole('checkbox',{name:/Write notes/}).getAttribute('aria-checked'),'false');await b('← Home').tap();
  stage='explicit end gives normal current eligible B2 cue, not a profile change';
  await strip.getByRole('button',{name:'End quiet break',exact:true}).tap();await strip.waitFor({state:'hidden'});const ended=await read(key);assert.equal(ended.until,null);assert.equal(ended.startedAt,null);await until(async()=>(await result()).shown.length===1,'expected one real overdue cue after explicit end');await cue.waitFor();assert.equal((await result()).claims,1);assert.deepEqual(patches,[{nags_enabled:true}]);
  stage='start another short break; expiry and local-account isolation';
  await b('Settings').tap();await openSettingsSection(page,'reminders');await controls.getByRole('button',{name:'Take a quiet break'}).tap();await controls.getByRole('radio',{name:'15 minute quiet break'}).tap();await controls.getByRole('button',{name:'Pause X for 15 min'}).tap();await controls.getByText(/X is quiet for about 15 min/).waitFor();await close();await strip.waitFor();assert.equal(await cue.count(),0);
  const second=await read(key);assert.equal(second.until-second.startedAt,15*60000);
  if(w===430){
   stage='different signed-in owner cannot inherit quiet break';
   await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');assert.equal(await strip.count(),0);const foreign=await owner();assert.notEqual(foreign,a);assert.equal(await read('@lifequest/in-app-quiet-pause/v1/'+foreign),null);assert.deepEqual(await read(key),second);
   await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login(email,'Rest Rowan');await strip.waitFor();assert.deepEqual(await read(key),second);
  }
  await page.clock.setSystemTime(new Date(second.until+1000));await page.clock.fastForward(16_000);await strip.waitFor({state:'hidden'});assert.deepEqual(await read(key),second,'expiry is not a hidden write');assert.equal((await result()).shown.length,1);
  assert.deepEqual(patches,[{nags_enabled:true}]);assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log('PASS '+w+' actual credential quiet review/save, independent profile, no claims during pause/reload, normal explicit resume, expiry and owner isolation');
 }catch(e){console.error('FAILED',stage,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-4500),{patches,claims,unexpected,errors,external});await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
 finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
