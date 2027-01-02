const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/';
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-signed-in-auth';
const width=Number(process.env.LIFEQUEST_AUTH_WIDTH||390);
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const context=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,timezoneId:'UTC'});
  const page=await context.newPage(),errors=[],external=[],calendar=[],auth=[],settingsWrites=[];
  page.on('request',r=>{if(r.method()==='PATCH'&&new URL(r.url()).pathname.endsWith('/profiles'))settingsWrites.push(r.postDataJSON());});
  page.on('request',r=>{if(r.method()==='POST'&&/\/auth\/v1\/(token|signup)($|\?)/.test(r.url()))auth.push(r.url().includes('/signup')?'signup':'token');});
  page.on('response',r=>{if(/\/rpc\/(close_day|evaluate_promises)$/.test(r.url()))calendar.push({method:r.url().split('/').at(-1),data:r.request().postDataJSON(),status:r.status()});});
  page.on('pageerror',e=>errors.push(e.message));
  await context.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin===new URL(site).origin||u.origin==='http://127.0.0.1:18765')return route.continue();
   external.push(u.origin);return route.abort();
  });
  const b=name=>page.getByRole('button',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
  const assertCalendar=async count=>{
   for(let attempt=0;attempt<100&&new Set(calendar.filter(e=>e.method==='evaluate_promises'&&e.status===200).map(e=>e.data.expected_owner)).size<count;attempt++)await new Promise(r=>setTimeout(r,100));
   const owners=[...new Set(calendar.filter(e=>e.method==='evaluate_promises'&&e.status===200).map(e=>e.data.expected_owner))];
   assert.equal(owners.length,count);
   for(const owner of owners){const first=calendar.findIndex(e=>e.method==='evaluate_promises'&&e.data.expected_owner===owner&&e.status===200);const days=calendar.slice(0,first).filter(e=>e.method==='close_day'&&e.data.expected_owner===owner&&e.status===200).map(e=>e.data.p_date);assert.equal(days.length,7);assert.deepEqual(days,[...days].sort());}
   assert(!calendar.some(e=>e.status>=400),'No failed owner/calendar recovery requests');
  };
  const email=()=>page.getByRole('textbox',{name:'Email',exact:true});
  const password=()=>page.getByLabel('Password',{exact:true});
  const credentials=async (address,pass)=>{await email().fill(address);await email().press('Enter');await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Password');await password().fill('');await password().pressSequentially(pass,{delay:12});assert(await password().inputValue()===pass,'Actual field retains exact typed password through rerenders')};
  let compactChecked=false;
  const signOut=async()=>{await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();assert(await password().inputValue()==='','Previous password must not survive sign-out');assert.equal(await b('Sign in').isEnabled(),false);
   if(width===320&&!compactChecked){
    compactChecked=true;await page.setViewportSize({width:320,height:640});await t('You are signed out.').waitFor();
    const create=await b('Create an account').boundingBox(),recover=await b('Forgot password?').boundingBox();
    assert(create&&recover&&create.height>=44&&recover.height>=44&&create.y>=0&&create.y+create.height<=640&&recover.y+recover.height<=640&&recover.x+recover.width<=create.x+1,'Both sign-out alternatives are fully visible and distinct on the compact phone');
    await page.screenshot({path:out+'/compact-signed-out-320.png'});await page.setViewportSize({width,height:844});
   }
  };
  try{
  if(process.env.LIFEQUEST_QA_FIXED_NOW)await page.clock.install({time:new Date(process.env.LIFEQUEST_QA_FIXED_NOW)});await page.goto(site);
  await credentials('returning@example.invalid','abc');
  // The real credential field is masked by default; explicit Show/Hide
  // must not change bytes, submit a request, or survive a route change.
  assert.equal(await password().getAttribute('type'),'password');
  await b('Show password').tap();assert.notEqual(await password().getAttribute('type'),'password');assert.equal(await password().inputValue(),'abc');
  await b('Hide password').tap();assert.equal(await password().getAttribute('type'),'password');assert.equal(await password().inputValue(),'abc');assert.deepEqual(auth,[]);
  await b('Show password').tap();await b('Create an account').tap();assert.equal(await password().getAttribute('type'),'password');assert.equal(await password().inputValue(),'abc');
  await b('Already registered? Sign in').tap();assert.equal(await password().getAttribute('type'),'password');
  await b('Show password').tap();await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=> 'hidden'});document.dispatchEvent(new Event('visibilitychange'));});await b('Show password').waitFor();assert.equal(await password().getAttribute('type'),'password');await page.evaluate(()=>{delete document.visibilityState;});
  assert.deepEqual(auth,[]);await b('Show password').tap();assert.equal(await b('Sign in').isEnabled(),false);await password().press('Enter');await t('Enter a password with at least 6 characters.').waitFor();assert.equal(await password().getAttribute('type'),'password');assert.deepEqual(auth,[],'Invalid keyboard input must not submit');await page.screenshot({path:out+'/short-password-'+width+'.png'});
  await credentials('returning@example.invalid','incorrect123');await password().press('Enter');
  await t('Invalid login credentials').waitFor();assert.deepEqual(auth,['token']);await page.screenshot({path:out+'/rejected-'+width+'.png'});await credentials('returning@example.invalid','fixturepass123');await password().press('Enter');
  await t('Returning River').waitFor();await t('River private task').waitFor();await assertCalendar(1);
  // Actual signed-in discoverability, using the normal Home → Chat path.
  const queryWrites=[];page.on('request',req=>{if(/\/rpc\/(create_task|save_reviewed_task|create_chat_task|complete_occurrence|uncomplete_occurrence|purchase|award|adjust_trust)/.test(req.url()))queryWrites.push(req.url());});
  await b('Help').tap();
  const guideSearch=page.getByRole('textbox',{name:'Find a LifeQuest feature',exact:true}),guideResults=page.getByTestId('help-search-results');
  await guideSearch.fill('River private task');await guideResults.getByText('No matching feature.',{exact:true}).waitFor();
  await guideSearch.fill('Where can I find exam date?');await guideResults.getByRole('button',{name:'Study & project cards',exact:true}).waitFor();
  await page.screenshot({path:out+'/guide-find-exam-'+width+'.png'});
  await guideResults.getByRole('button',{name:'Study & project cards',exact:true}).tap();await page.getByRole('heading',{name:'Project cards',exact:true}).waitFor();
  await b('Home').tap();await t('Returning River').waitFor();
  await b('Help').tap();assert.equal(await guideSearch.inputValue(),'');
  await guideSearch.fill('phone alerts');await guideResults.getByRole('button',{name:'X reminders & quiet hours',exact:true}).tap();await page.getByTestId('profile-settings-sheet').waitFor();await page.getByTestId('phone-alert-status').waitFor();assert.equal(await b('Reminder settings').getAttribute('aria-expanded'),'true');
  await b('Close settings').tap();await page.getByTestId('profile-settings-sheet').waitFor({state:'hidden'});assert.equal(await guideSearch.inputValue(),'phone alerts');
  await b('Clear guide search').tap();await page.getByTestId('help-topic-plan').waitFor();
  await b('Home').tap();await t('Returning River').waitFor();assert.deepEqual(queryWrites,[]);assert.deepEqual(settingsWrites,[]);
  await b('Chat with X').tap();const composer=page.getByRole('textbox',{name:'Message X',exact:true});await composer.waitFor();
  await composer.fill('Keep my unsent thought');await b('Quick actions').tap();
  const search=page.getByRole('textbox',{name:'Search X actions',exact:true}),results=page.getByTestId('chat-action-results');
  await search.fill('meds');await results.getByText('2 matches',{exact:true}).waitFor();
  await results.getByRole('button',{name:'Private reminders',exact:true}).waitFor();await results.getByRole('button',{name:'Add private reminder',exact:true}).waitFor();
  await search.fill('ollama');await results.getByText('No matching action',{exact:true}).waitFor();
  assert.equal(await results.getByRole('button').count(),0);
  await search.fill('exam date');await results.getByRole('button',{name:'Change exam date',exact:true}).waitFor();
  assert.equal(await composer.inputValue(),'Keep my unsent thought');
  await search.fill('draft a task');await results.getByRole('button',{name:'Draft a task',exact:true}).tap();
  await page.getByTestId('chat-template-review').waitFor();await b('Keep writing').tap();assert.equal(await composer.inputValue(),'Keep my unsent thought');
  await b('Quick actions').tap();assert.equal(await search.inputValue(),'');await b('Close quick actions').tap();assert.deepEqual(queryWrites,[]);
  await b('Home').tap();await t('Returning River').waitFor();
  await page.reload();await t('Returning River').waitFor();await t('River private task').waitFor();
  // Actual credential-authenticated Settings route, not a seeded session.
  await b('Settings').tap();await b('Reminder settings').tap();
  const phone=page.getByTestId('phone-alert-status');await phone.waitFor();
  assert.equal(await phone.getByTestId('phone-alert-heading').innerText(),'Phone alerts · browser');
  assert.equal(await phone.getByTestId('phone-alert-saved').innerText(),'Saved X reminders: Off');
  await page.getByRole('switch',{name:'X reminders'}).tap();assert.equal(await phone.getByTestId('phone-alert-draft').innerText(),'Draft: On · Save changes to apply.');
  await page.screenshot({path:out+'/device-vs-draft-'+width+'.png'});
  assert.deepEqual(settingsWrites,[]);
  await page.getByRole('switch',{name:'X reminders'}).tap();assert.equal(await phone.getByTestId('phone-alert-draft').count(),0);
  const startQuiet=page.getByRole('textbox',{name:'Quiet hours start',exact:true}),endQuiet=page.getByRole('textbox',{name:'Quiet hours end',exact:true}),quiet=page.getByTestId('quiet-hours-summary');
  await startQuiet.fill('22:00');await endQuiet.fill('22:00');await quiet.getByText('No quiet time · identical clocks').waitFor();
  await b('Save changes').tap();await page.getByText(/Quiet hours need different start and end times/).waitFor();assert.deepEqual(settingsWrites,[]);
  await endQuiet.fill('07:00');await quiet.getByText('9h quiet time · overnight',{exact:true}).waitFor();await b('Save changes').tap();await page.getByRole('heading',{name:'Profile & Settings',exact:true}).waitFor({state:'hidden'});await t('Returning River').waitFor();
  assert.deepEqual(settingsWrites,[{quiet_hours_start:'22:00:00',quiet_hours_end:'07:00:00'}]);
  await page.reload();await t('Returning River').waitFor();await b('Settings').tap();await b('Reminder settings').tap();await quiet.getByText('9h quiet time · overnight',{exact:true}).waitFor();
  await b('Clear quiet hours').tap();await quiet.getByText('Quiet hours off').waitFor();await b('Save changes').tap();await page.getByRole('heading',{name:'Profile & Settings',exact:true}).waitFor({state:'hidden'});await t('Returning River').waitFor();
  assert.deepEqual(settingsWrites,[{quiet_hours_start:'22:00:00',quiet_hours_end:'07:00:00'},{quiet_hours_start:null,quiet_hours_end:null}]);
  await signOut();await b('Create an account').tap();await credentials('fresh@example.invalid','fixturepass123');await password().press('Enter');
  await page.getByRole('textbox',{name:'What X should call you'}).fill('Fresh Cedar');assert.deepEqual(auth,['token','token','signup'],'One exact request per valid keyboard submit');
  await b('Next').tap();await b('Next').tap();await page.getByRole('radio',{name:/Tasks only for now/}).tap();await b('Next').tap();
  await page.getByRole('textbox',{name:'LifeQuest time zone'}).fill('UTC');
  assert.equal(await page.getByRole('radio',{name:'Keep reminders off'}).getAttribute('aria-checked'),'true');
  await b('Start').tap();await t('Fresh Cedar').waitFor();await t('PRAYERS').waitFor({state:'hidden'});await assertCalendar(2);
  await b('Not now').tap();await t('River private task').waitFor({state:'hidden'});
  // A newly registered owner can sign out in the same process, before any
  // reload resets the form. Return to Sign in, not the previous signup mode.
  await signOut();await t('You are signed out.').waitFor();
  assert.equal(await b('Create account').count(),0);
  await page.screenshot({path:out+'/fresh-signed-out-'+width+'.png'});
  await credentials('fresh@example.invalid','fixturepass123');await b('Sign in').tap();
  await t('Fresh Cedar').waitFor();assert.deepEqual(auth,['token','token','signup','token']);

  await b('Add task').tap();await page.getByLabel('Task title',{exact:true}).fill('Cedar private task');
  // There are two Add task labels while the modal is open; only the submit
  // action inside the modal may perform the write.
  await page.getByRole('button',{name:'Add task',exact:true}).last().tap();
  await t('Cedar private task').waitFor();
  await b('Agenda').tap();
  const task=page.getByRole('checkbox',{name:/Cedar private task/});
  await task.waitFor();assert.equal(await task.getAttribute('aria-checked'),'false');
  await task.tap();await page.waitForFunction(()=>[...document.querySelectorAll('[role=checkbox]')].some(el=>el.getAttribute('aria-label')?.includes('Cedar private task')&&el.getAttribute('aria-checked')==='true'));
  await page.screenshot({path:out+'/completed-'+width+'.png'});
  await page.reload();await task.waitFor();assert.equal(await task.getAttribute('aria-checked'),'true');
  await b('← Home').tap();await t('Fresh Cedar').waitFor();await t('0 Coins').waitFor();
  await signOut();await credentials('returning@example.invalid','fixturepass123');await b('Sign in').tap();
  await t('Returning River').waitFor();await t('River private task').waitFor();await t('Cedar private task').waitFor({state:'hidden'});
  await t('0 Coins').waitFor();await page.screenshot({path:out+'/returning-'+width+'.png'});
  await signOut();await credentials('fresh@example.invalid','fixturepass123');await b('Sign in').tap();
  await t('Fresh Cedar').waitFor();await t('0 Coins').waitFor();await b('Agenda').tap();await task.waitFor();
  assert.equal(await task.getAttribute('aria-checked'),'true');await task.tap();
  await page.waitForFunction(()=>[...document.querySelectorAll('[role=checkbox]')].some(el=>el.getAttribute('aria-label')?.includes('Cedar private task')&&el.getAttribute('aria-checked')==='false'));
  await b('← Home').tap();await t('0 Coins').waitFor();await signOut();await page.reload();await b('Sign in').waitFor();
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log('Real sign-in/signup, explicit onboarding, account-local task and completion, restart, separate account, undo and logout '+width+'px PASS');
  }catch(e){await page.screenshot({path:out+'/failure-'+width+'.png'}).catch(()=>{});throw e;}
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
