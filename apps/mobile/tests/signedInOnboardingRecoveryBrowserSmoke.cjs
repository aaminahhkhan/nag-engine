const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const {chromium}=require('playwright');
const width=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),height=width===320?700:width===430?932:844;
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-setup-recovery';
const damaged='{"version":1,"displayName":"Private unfinished سلام"';
const second='{"version":1,"displayName":"Another interrupted setup",';
const digest=s=>crypto.createHash('sha256').update(s,'utf8').digest('hex');
(async()=>{
 const browser=await chromium.launch({headless:true}),context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,timezoneId:'UTC',acceptDownloads:true,reducedMotion:width===430?'reduce':'no-preference'});
 const page=await context.newPage(),errors=[],external=[],patches=[];
 fs.mkdirSync(out,{recursive:true});
 try{
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',req=>{if(req.method()==='PATCH'&&req.url().includes('/rest/v1/profiles'))patches.push(req.postDataJSON());});
  await context.route('**/*',route=>{const origin=new URL(route.request().url()).origin;if(origin===new URL(site).origin||origin==='http://127.0.0.1:18765')return route.continue();external.push(origin);return route.abort();});
  if(process.env.LIFEQUEST_QA_FIXED_NOW)await page.clock.install({time:new Date(process.env.LIFEQUEST_QA_FIXED_NOW)});
  const b=name=>page.getByRole('button',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),name=page.getByRole('textbox',{name:'What X should call you'});
  const login=async address=>{await page.getByRole('textbox',{name:'Email'}).fill(address);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');};
  const bytes=key=>page.evaluate(k=>localStorage.getItem(k),key);
  const inject=(key,value)=>page.evaluate(({key,value})=>localStorage.setItem(key,value),{key,value});
  await page.goto(site);await b('Create an account').tap();await login('fresh@example.invalid');await b('Create account').tap();
  await name.fill('Original draft');await b('Next').tap();await page.getByRole('radio',{name:'Prefer not to say'}).waitFor();
  const key=await page.evaluate(()=>Object.keys(localStorage).find(k=>k.startsWith('@lifequest/onboarding-draft/v1/')));
  assert(key);const owner=key.split('/').at(-1),backup=s=>'@lifequest/onboarding-recovery/v1/'+owner+'/'+digest(s);
  await inject(key,damaged);await page.reload();
  if(process.env.LIFEQUEST_SETUP_BASELINE==='1'){
   await t('Could not open saved setup. Your draft was not overwritten.').waitFor();await b('Retry setup').tap();await t('Could not open saved setup. Your draft was not overwritten.').waitFor();
   assert.equal(await b('Next').count(),0);assert.equal(await name.count(),0);assert.equal(await bytes(key),damaged);assert.deepEqual(patches,[]);
   await page.screenshot({path:out+'/baseline-stuck-'+width+'.png'});console.log('REPRO: valid auth, unreadable setup draft blocks onboarding after retry, no recovery route.');return;
  }
  await t('Your unfinished setup could not be read.').waitFor();await page.screenshot({path:out+'/damaged-'+width+'.png'});
  assert.equal(await b('Next').count(),0);assert.equal(await bytes(key),damaged);assert.equal(await bytes(backup(damaged)),null);
  await b('Review a fresh setup').tap();await t('Keep the original and start again?').waitFor();await page.screenshot({path:out+'/review-'+width+'.png'});
  const confirm=b('Keep original & start again');const box=await confirm.boundingBox();assert(box&&box.height>=44&&box.x>=0&&box.y>=0&&box.x+box.width<=width&&box.y+box.height<=height);
  await b('Cancel fresh setup').tap();assert.equal(await bytes(key),damaged);assert.equal(await bytes(backup(damaged)),null);
  await b('Review a fresh setup').tap();
  if(width===390){
   // External peer updates exact bytes during review; stale confirmation must not overwrite.
   const peer=await context.newPage();await peer.goto(site);await peer.evaluate(({key,second})=>localStorage.setItem(key,second),{key,second});await peer.close();
   await confirm.tap();await page.getByRole('alert').filter({hasText:/changed/}).waitFor();assert.equal(await bytes(key),second);assert.equal(await bytes(backup(damaged)),null);
   await b('Retry setup').tap();await b('Review a fresh setup').tap();
  }
  const original=width===390?second:damaged;
  if(width===430){
   // Fault while preserving the original: no reset and no profile call.
   await page.evaluate(k=>{const base=Storage.prototype.setItem;window.__restoreRecovery=()=>{Storage.prototype.setItem=base};Storage.prototype.setItem=function(key,value){if(key===k)throw Error('Synthetic disk failure');return base.call(this,key,value);};},backup(original));
   await confirm.tap();await page.getByRole('alert').filter({hasText:/Could not safely/}).waitFor();assert.equal(await bytes(key),original);assert.equal(await bytes(backup(original)),null);assert.deepEqual(patches,[]);
   await page.evaluate(()=>window.__restoreRecovery());
  }
  await confirm.tap();await name.waitFor();assert.equal(await name.inputValue(),'');assert.equal(await bytes(backup(original)),original);assert.equal(JSON.parse(await bytes(key)).step,0);assert.deepEqual(patches,[]);
  await page.screenshot({path:out+'/fresh-'+width+'.png'});
  if(width===430){
   // A different damaged draft can be preserved without erasing the first.
   await inject(key,second);await page.reload();await b('Review a fresh setup').tap();await confirm.tap();await name.waitFor();
   assert.equal(await bytes(backup(second)),second);assert.equal(await bytes(backup(damaged)),damaged);
  }
  await name.fill('Recovered Cedar');await b('Next').tap();await b('Next').tap();await page.getByRole('radio',{name:/Tasks only for now/}).tap();await b('Next').tap();
  assert.equal(await page.getByRole('radio',{name:'Keep reminders off'}).getAttribute('aria-checked'),'true');
  await page.getByRole('textbox',{name:'LifeQuest time zone'}).fill('Asia/Karachi');await b('Start').tap();await t('Recovered Cedar').waitFor();
  assert.equal(patches.length,1);assert.equal(patches[0].nags_enabled,false);assert.equal(patches[0].timezone,'Asia/Karachi');
  await b('Not now').tap();await page.reload();await t('Recovered Cedar').waitFor();assert.equal(await bytes(backup(original)),original);
  const exportPlans=async(label)=>{
   await b('Settings').tap();await b('Your data & privacy').scrollIntoViewIfNeeded();await b('Your data & privacy').tap();
   await page.getByRole('checkbox',{name:'Plans and notes on this device',exact:true}).tap();await b('Prepare export').tap();
   await page.getByTestId('account-archive-review').waitFor();await page.screenshot({path:out+'/export-'+label+'-'+width+'.png'});
   const pending=page.waitForEvent('download');await b('Save export file').tap();const download=await pending;
   const contents=JSON.parse(fs.readFileSync(await download.path(),'utf8'));
   return contents.sections.find(s=>s.id==='device-plans').device;
  };
  const exported=await exportPlans('own');
  const originals=exported.filter(e=>e.key.startsWith('@lifequest/onboarding-recovery/v1/'));
  const expected=(width===430?[damaged,second]:[original]).map(value=>({key:backup(value),encoding:'raw-utf8',value})).sort((a,b)=>a.key.localeCompare(b.key));
  assert.deepEqual(originals,expected);
  await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid');await b('Sign in').tap();await t('Returning River').waitFor();await t('River private task').waitFor();
  assert.equal(await name.count(),0);assert.equal(await t('Recovered Cedar').count(),0);assert.equal(await bytes(backup(original)),original);assert.equal(patches.length,1);
  // The same physical browser has both accounts; a new account's actual
  // device-only export cannot include any previous owner's recovery originals.
  const returningExport=await exportPlans('other');assert.equal(returningExport.some(e=>e.key.startsWith('@lifequest/onboarding-recovery/v1/')),false);
  if(width===430){
   // Confirmed deletion is only for the disposable fictional signed-up
   // account; all exact recovery copies must be retired by account cleanup.
   await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('fresh@example.invalid');await b('Sign in').tap();await t('Recovered Cedar').waitFor();
   await b('Settings').tap();await b('Your data & privacy').scrollIntoViewIfNeeded();await b('Your data & privacy').tap();await b('Review account deletion').scrollIntoViewIfNeeded();await b('Review account deletion').tap();
   await page.getByLabel('Account password for deletion').fill('fixturepass123');await page.getByLabel('Type DELETE to confirm').fill('DELETE');await b('Permanently delete account').tap();
   await b('Sign in').waitFor();await page.getByText(/Account deleted. Its saved data/).waitFor();
   assert.equal(await bytes(backup(damaged)),null);assert.equal(await bytes(backup(second)),null);assert.equal(await bytes(key),null);
   await login('returning@example.invalid');await b('Sign in').tap();await t('River private task').waitFor();
  }
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('Actual credential onboarding recovery '+width+'px PASS: exact preserved bytes, explicit cancellation, safe restart, no profile writes before review, returning owner isolation.');
 }catch(e){await page.screenshot({path:out+'/failure-'+width+'.png'}).catch(()=>{});throw e;}
 finally{await context.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
