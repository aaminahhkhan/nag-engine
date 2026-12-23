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
  const page=await context.newPage(),errors=[],external=[];
  page.on('pageerror',e=>errors.push(e.message));
  await context.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin===new URL(site).origin||u.origin==='http://127.0.0.1:18765')return route.continue();
   external.push(u.origin);return route.abort();
  });
  const b=name=>page.getByRole('button',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
  const email=()=>page.getByRole('textbox',{name:'Email',exact:true});
  const password=()=>page.getByLabel('Password',{exact:true});
  const credentials=async (address,pass)=>{await email().fill(address);await password().fill(pass)};
  const signOut=async()=>{await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor()};
  try{
  await page.goto(site);
  await credentials('returning@example.invalid','incorrect123');await b('Sign in').tap();
  await t('Invalid login credentials').waitFor();await credentials('returning@example.invalid','fixturepass123');await b('Sign in').tap();
  await t('Returning River').waitFor();await t('River private task').waitFor();
  await page.reload();await t('Returning River').waitFor();await t('River private task').waitFor();
  await signOut();await b('Create an account').tap();await credentials('fresh@example.invalid','fixturepass123');await b('Create account').tap();
  await page.getByRole('textbox',{name:'What X should call you'}).fill('Fresh Cedar');
  await b('Next').tap();await b('Next').tap();await page.getByRole('radio',{name:/Tasks only for now/}).tap();await b('Next').tap();
  await page.getByRole('textbox',{name:'LifeQuest time zone'}).fill('UTC');
  assert.equal(await page.getByRole('radio',{name:'Keep reminders off'}).getAttribute('aria-checked'),'true');
  await b('Start').tap();await t('Fresh Cedar').waitFor();await t('PRAYERS').waitFor({state:'hidden'});
  await b('Not now').tap();await t('River private task').waitFor({state:'hidden'});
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
  await b('← Home').tap();await t('Fresh Cedar').waitFor();await t('2 Coins').waitFor();
  await signOut();await credentials('returning@example.invalid','fixturepass123');await b('Sign in').tap();
  await t('Returning River').waitFor();await t('River private task').waitFor();await t('Cedar private task').waitFor({state:'hidden'});
  await t('0 Coins').waitFor();await page.screenshot({path:out+'/returning-'+width+'.png'});
  await signOut();await credentials('fresh@example.invalid','fixturepass123');await b('Sign in').tap();
  await t('Fresh Cedar').waitFor();await t('2 Coins').waitFor();await b('Agenda').tap();await task.waitFor();
  assert.equal(await task.getAttribute('aria-checked'),'true');await task.tap();
  await page.waitForFunction(()=>[...document.querySelectorAll('[role=checkbox]')].some(el=>el.getAttribute('aria-label')?.includes('Cedar private task')&&el.getAttribute('aria-checked')==='false'));
  await b('← Home').tap();await t('0 Coins').waitFor();await signOut();await page.reload();await b('Sign in').waitFor();
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log('Real sign-in/signup, explicit onboarding, account-local task and completion, restart, separate account, undo and logout '+width+'px PASS');
  }catch(e){await page.screenshot({path:out+'/failure-'+width+'.png'}).catch(()=>{});throw e;}
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
