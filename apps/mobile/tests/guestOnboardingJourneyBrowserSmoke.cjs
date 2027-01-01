const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8818/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-guest-onboarding-shots';
const inboxQA=process.env.LIFEQUEST_QA_HOME_INBOX==='1',beforeInbox=process.env.LIFEQUEST_QA_HOME_INBOX_BEFORE==='1';
const width=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),height=width===320?(inboxQA?640:700):width===430?900:844;
const fixture='http://127.0.0.1:18765',zone='Asia/Karachi',task='Study testing notes';
const fixedClock=process.env.LIFEQUEST_QA_FIXED_NOW;if(!fixedClock)throw Error('Use the identical synthetic clock in the fixture');
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,acceptDownloads:true,timezoneId:width===430?'UTC':zone,reducedMotion:width===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],external=[],rpc=[],bad=[];let stage='login',offline=false;
 const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),tab=name=>page.getByRole('tab',{name,exact:true});
 const importHeading=page.getByRole('heading',{name:'Import your offline plan?',exact:true});
 const check=page.getByRole('checkbox',{name:'Complete '+task,exact:true});
 const shot=async n=>{stage=n;assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);await page.screenshot({path:out+'/'+n+'-'+width+'.png'});console.log('PASS stage',width,n)};
 const color=loc=>loc.evaluate(e=>getComputedStyle(e).backgroundColor);
 const noImport=async()=>{assert.equal(await importHeading.count(),0,'Import review must not be mounted during first setup');assert(!rpc.some(n=>/import_guest|guest_import/.test(n)));};
 const kept=async()=>page.evaluate(()=>Object.entries(localStorage).filter(([k])=>k.startsWith('@lifequest/guest-plan/v1/')).map(([,v])=>JSON.parse(v)).flatMap(v=>v.tasks||[]));
 try{
  page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{const u=new URL(r.url());if(u.origin===fixture&&u.pathname.includes('/rpc/'))rpc.push(u.pathname.split('/').at(-1));if(u.origin===fixture&&r.status()>=400)bad.push({path:u.pathname,status:r.status()})});
  await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===fixture&&offline)return r.abort('internetdisconnected');if(u.origin===new URL(site).origin||u.origin===fixture)return r.continue();external.push(u.origin);return r.abort()});
  await page.clock.install({time:new Date(fixedClock)});await page.goto(site);await b('Sign in').waitFor();assert.equal(await page.getByTestId('auth-x-portrait').count(),1);assert.equal(await color(page.getByTestId('auth-welcome')),'rgb(220, 238, 230)');assert.equal(await color(b('Sign in')),'rgb(233, 225, 239)');assert.equal(await b('Sign in').isEnabled(),false);assert.equal(await color(b('Plan offline as guest')),'rgb(224, 234, 241)');await shot('01-sign-in');
  await b('Plan offline as guest').tap();await tab('Today').waitFor();for(const [label,bg] of [['To do','rgb(224, 234, 241)'],['Checked today','rgb(220, 235, 220)'],['Coming up','rgb(247, 228, 186)']])assert.equal(await color(t(label).locator('..')),bg);await shot('02-guest-empty');
  await b('New task').tap();await f('Offline task title').fill(task);await shot('03-guest-task');await b('Add offline task').tap();await check.waitFor();await check.tap();await page.waitForFunction(task=>[...document.querySelectorAll('[role=checkbox]')].some(e=>e.getAttribute('aria-label')==='Complete '+task&&e.getAttribute('aria-checked')==='true'),task);assert.equal((await kept())[0].completed,true);await shot('04-guest-checked');
  const priorGuest=await kept(),priorRPC=rpc.slice();await tab('History').tap();await b('Review a private copy').tap();await page.getByRole('heading',{name:'1 local · 0 imported',exact:true}).waitFor();await t('1 dated local check · 0 awaiting import confirmation').waitFor();await shot('04b-private-guest-copy');
  const downloadEvent=page.waitForEvent('download');await b('Save private text file').tap();const saved=await downloadEvent;assert.equal(saved.suggestedFilename(),'lifequest-offline-plan-2026-12-23.txt');const fileText=fs.readFileSync(await saved.path(),'utf8');assert(fileText.includes(task)&&fileText.includes('2026-12-23'));assert.deepEqual(await kept(),priorGuest);assert.deepEqual(rpc,priorRPC);await b('Back to offline plan').tap();await tab('History').waitFor();
  await b('Account').tap();await b('Create an account').tap();await f('Email').fill('fresh@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await shot('05-sign-up');await b('Create account').tap();await f('What X should call you').waitFor();await noImport();await shot('06-onboard-name');await f('What X should call you').fill('Guest Cedar');await b('Next').tap();await noImport();await shot('07-onboard-pronouns');await b('Next').tap();await page.getByRole('radio',{name:/Tasks only for now/}).waitFor();await noImport();await shot('08-onboard-prayer');await page.getByRole('radio',{name:/Tasks only for now/}).tap();await b('Next').tap();await f('LifeQuest time zone').fill(zone);await noImport();assert.equal(await page.getByRole('radio',{name:'Keep reminders off'}).getAttribute('aria-checked'),'true');await shot('09-onboard-clock');
  await b('Start').tap();await importHeading.waitFor();await page.getByText('✓ · '+task,{exact:true}).waitFor();assert.equal((await kept())[0].completed,true);assert.equal(await color(page.getByTestId('guest-import-intro')),'rgb(220, 238, 230)');await t('1 of 1 selected').waitFor();const pick=page.getByRole('checkbox',{name:'Import '+task,exact:true});assert.equal(await pick.getAttribute('aria-checked'),'true');assert.equal(await color(pick),'rgb(224, 234, 241)');await page.waitForFunction(()=>[...document.querySelectorAll('[role=button]')].some(e=>e.getAttribute('aria-label')==='Import all local tasks'&&e.getAttribute('aria-disabled')!=='true'));assert.equal(await color(b('Import all local tasks')),'rgb(129, 63, 72)');await shot('10-reviewed-import');await b('Not now — keep local copy').tap();await importHeading.waitFor({state:'hidden'});await t('Guest Cedar').waitFor();await b('Import offline plan').waitFor();assert.equal((await kept())[0].title,task);assert(!rpc.some(n=>/import_guest|guest_import|award/.test(n)));await shot('11-import-later');
  if(width===430||inboxQA){
   const guestBytes=await kept();await b('Agenda').tap();offline=true;await b('Refresh').tap();
   const offlinePanel=page.getByTestId('offline-agenda');await offlinePanel.waitFor({timeout:60000});await b('Go to task drafts').tap();await b('New task draft').tap();await f('Task 1 title').fill('Account-local notes');
   await b('Save drafts on this device').tap();await t('Saved on this device. Nothing was sent, scheduled or rewarded.').waitFor();
   offline=false;await b('Refresh').tap();const review=b('Review drafts');await review.or(offlinePanel.getByText('Connected · review only',{exact:true})).first().waitFor({timeout:60000});
   if(!await review.isVisible())await b('Home').tap();
   const inbox=page.getByTestId('offline-reconnect-banner');await inbox.waitFor();await review.waitFor();await b('Import offline plan').waitFor();
   assert.equal(await inbox.getByRole('button').count(),2,'A guest plan and account-local drafts have distinct review actions');
   await shot('12-guest-and-account-queues');
   if(inboxQA){
    const home=page.getByTestId('home-blue-hour'),content=page.getByTestId('home-content'),starter=page.getByTestId('starter-plan-invitation'),head=page.getByTestId('home-header-flow'),dock=page.getByTestId('home-primary-dock');
    if(!await home.count())await b('← Home').or(b('Home')).first().tap();await home.waitFor();await inbox.waitFor();await starter.waitFor();
    const inside=async locator=>await locator.evaluate(el=>!!el.closest('[data-testid="home-content"]'));
    assert.equal(await inside(inbox),!beforeInbox,'Offline reviews must be in the Home scroll, not take fixed screen height.');assert.equal(await inside(starter),!beforeInbox,'First-plan invite must share the Home scroll.');
    const hb=await head.boundingBox(),db=await dock.boundingBox(),ib=await inbox.boundingBox(),sb=await starter.boundingBox();assert(hb&&db&&ib&&sb);
    const body=await content.boundingBox();assert(body&&body.height>0);
    await shot(beforeInbox?'inbox-before-fixed':'inbox-inline-top');
    await content.evaluate(el=>el.scrollTop=el.scrollHeight);
    await page.waitForFunction(()=>document.querySelector('[data-testid="home-content"]').scrollTop>0);
    const afterHead=await head.boundingBox(),afterDock=await dock.boundingBox(),afterInbox=await inbox.boundingBox(),afterStarter=await starter.boundingBox();
    assert(Math.abs(afterHead.y-hb.y)<2&&Math.abs(afterDock.y-db.y)<2,'Identity header and main dock stay fixed while the list scrolls.');
    if(beforeInbox){assert(Math.abs(afterInbox.y-ib.y)<2&&Math.abs(afterStarter.y-sb.y)<2,'Prior external notices cannot scroll away.');console.log('BASELINE',width,'fixed notice height',Math.round(ib.height+sb.height),'scroll height',Math.round(body.height));}
    else{assert(afterInbox.y<ib.y-40&&afterStarter.y<sb.y-40,'Setup and recovery notices scroll away together.');assert(body.height>=height*.42,'The regular Home scroll has useful space at short heights.');}
    await shot(beforeInbox?'inbox-before-scrolled':'inbox-inline-scrolled');
    await content.evaluate(el=>el.scrollTop=0);await inbox.scrollIntoViewIfNeeded();
    if(!beforeInbox){
     await b('Agenda').tap();const agenda=page.getByTestId('agenda-blue-hour-review'),agendaFlow=page.getByTestId('agenda-panel-motion');await agenda.waitFor();await inbox.waitFor();assert.equal(await starter.count(),0);assert.equal(await inbox.evaluate(el=>!!el.closest('[data-testid="agenda-panel-motion"]')),true,'Agenda recovery banner belongs to the scrollable list.');
     await inbox.scrollIntoViewIfNeeded();await shot('agenda-inline-inbox');await b('← Home').or(b('Home')).first().tap();await home.waitFor();await inbox.waitFor();await starter.waitFor();
    }
    assert.deepEqual(await kept(),guestBytes);assert.equal(await inbox.getByRole('button').count(),2);
   }
   await review.tap();await f('Task 1 title').waitFor();assert.equal(await f('Task 1 title').inputValue(),'Account-local notes');assert.equal(await importHeading.count(),0);assert.deepEqual(await kept(),guestBytes);
   await b('Discard offline drafts').tap();await t('Local draft closed. Nothing was removed from Agenda.').waitFor();await b('Home').tap();await b('Import offline plan').tap();await importHeading.waitFor();await t('✓ · '+task).waitFor();await b('Not now — keep local copy').tap();assert.deepEqual(await kept(),guestBytes);
   assert(!rpc.some(n=>/import_guest|guest_import|create_chat_task_batch|award/.test(n)));
  }
  assert.deepEqual(bad,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('GUEST/ONBOARDING OWNER JOURNEY PASS',width);
 }catch(e){console.error('FAIL',stage,await page.locator('body').innerText(),JSON.stringify({bad,external,errors}));await page.screenshot({path:out+'/failure-'+width+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
