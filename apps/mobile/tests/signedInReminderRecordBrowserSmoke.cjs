const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-reminder-record';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:Number(process.env.LIFEQUEST_AUTH_HEIGHT||(w===320?700:w===430?900:844))},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
let step='login',tamper=null,hold=false,release=null,skipDetail=0;
const writes=[],errors=[],external=[],detailReads=[],tampered=[];
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),panel=()=>page.getByTestId('agenda-task-reminders'),record=()=>page.getByTestId('agenda-saved-task-finder'),rows=()=>panel().locator('[data-testid^="task-reminder-review-"]'),row=n=>rows().filter({has:page.getByText(n,{exact:true})}),action=r=>r.getByRole('button',{name:/^Open saved task:/}),id=async r=>(await r.getAttribute('data-testid')).replace('task-reminder-review-','');
await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
await ctx.route('**/*',async route=>{
 const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
 if(['PATCH','DELETE','PUT'].includes(req.method())||/\/rpc\/(create_task|create_chat_task_batch|save_reviewed_task_creation|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|delete_task|update_task|reschedule)/.test(u.pathname))writes.push(u.pathname);
 const isDetail=u.pathname.endsWith('/tasks')&&u.searchParams.get('select')?.includes('archived_at,effort,important,duration_min');
 if(isDetail){
  const reply=await route.fetch();const body=await reply.json();detailReads.push(body.map(x=>({id:x.id,owner:x.user_id,minutes:x.duration_min})));
  if(hold){await new Promise(r=>{release=r;});}
  if(tamper==='after-open'&&skipDetail--<=0){tampered.push('after-open');return route.fulfill({response:reply,json:body.map(x=>({...x,duration_min:99}))});}
  if(tamper==='clock'){tampered.push('clock');return route.fulfill({response:reply,json:body.map(x=>({...x,duration_min:99}))});}
  if(tamper==='foreign'){tampered.push('foreign');return route.fulfill({response:reply,json:body.map(x=>({...x,user_id:'00000000-0000-4000-8000-000000000099',title:'FOREIGN REMINDER'}))});}
  return route.fulfill({response:reply,json:body});
 }
 return route.continue();
});
const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
const reveal=async()=>{await b('Review task reminders').tap();await panel().getByText(/This shows the reminder plan, not confirmed phone delivery/).waitFor();};
const checkRow=async(r,needle)=>{const expected=await id(r);const a=action(r);await a.scrollIntoViewIfNeeded();const box=await a.boundingBox();assert(box&&box.height>=44&&box.width>=44);await a.tap();const actual=record().getByTestId('linked-agenda-occurrence-'+expected);await actual.waitFor();assert.match(await actual.innerText(),needle);await actual.getByText(/Selected from your saved reminder plan/).waitFor();assert.equal(await record().locator('[data-testid^="linked-agenda-occurrence-"]').count(),1);assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));return actual;};
const back=async()=>{await b('Reminders').tap();await b('Hide task reminder review').waitFor();await record().waitFor({state:'hidden'});};
try{
 await page.goto(site);await login('agenda@example.invalid','Agenda Birch');await b('Agenda').tap();await page.getByRole('tab',{name:'Coming up',exact:true}).tap();await reveal();
 step='two same-name reminders, direct exact authoring record and Back';await row('Birch reminder duplicate').first().waitFor();assert.equal(await row('Birch reminder duplicate').count(),2);
 const one=row('Birch reminder duplicate').filter({hasText:'11:00'}),two=row('Birch reminder duplicate').filter({hasText:'12:30'});
 const oneId=await id(one),twoId=await id(two);assert.notEqual(oneId,twoId);
 await action(one).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/reminder-list-'+w+'.png'});
 let exact=await checkRow(one,/11:00 · 15 min/);await page.screenshot({path:out+'/first-record-'+w+'.png'});await back();await one.getByText(/Last opened/).waitFor();
 exact=await checkRow(two,/12:30 · 40 min/);await page.screenshot({path:out+'/second-record-'+w+'.png'});
 step='full saved day and original review return';
 await b('Open full saved day').tap();await b('← Agenda record').waitFor();await b('← Agenda record').tap();await record().getByTestId('linked-agenda-occurrence-'+twoId).waitFor();await back();await two.getByText(/Last opened/).waitFor();
 step='explicit expanded page retained; unresolved clock ordinary exact receipt';
 const more=panel().getByRole('button',{name:/Show more/});await more.tap();await row('Birch late reminder').waitFor();const total=await rows().count();assert(total>=6);
 await checkRow(row('Birch clock review'),/Time needs review · no alarm/);await back();assert.equal(await rows().count(),total);
 step='actual saved routine occurrence, not a predicted repeat';
 await checkRow(row('Birch routine reminder'),/14:00[\s\S]*20 min/);await record().getByRole('heading',{name:'Exact saved routine day',exact:true}).waitFor();await page.screenshot({path:out+'/routine-record-'+w+'.png'});await back();assert.equal(await rows().count(),total);
 await action(row('Birch late reminder')).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/returned-expanded-'+w+'.png'});
 if(w===390){
  step='changed metadata and foreign response fail closed without substitution';
  const target=row('Birch reminder duplicate').filter({hasText:'12:30'});
  tamper='clock';await action(target).tap();for(let i=0;i<80&&!tampered.includes('clock');i++)await page.waitForTimeout(50);assert(tampered.includes('clock'));await target.getByText(/Could not verify the same saved task/).waitFor();assert.equal(await record().count(),0);
  tamper='foreign';await action(target).tap();for(let i=0;i<80&&!tampered.includes('foreign');i++)await page.waitForTimeout(50);assert(tampered.includes('foreign'));await target.getByText(/Could not verify the same saved task/).waitFor();assert.equal(await t('FOREIGN REMINDER').count(),0);assert.equal(await record().count(),0);
  await page.screenshot({path:out+'/stale-refusal-'+w+'.png'});tamper=null;
  step='record changes after preflight but before exact reader receives details';
  tamper='after-open';skipDetail=1;await action(target).tap();await record().waitFor();await record().getByText(/Couldn’t verify the same saved record/).waitFor();
  assert(tampered.includes('after-open'));assert.equal(await record().getByTestId('linked-agenda-occurrence-'+twoId).count(),0);assert.equal(await record().getByText(/99 min/).count(),0);
  await page.screenshot({path:out+'/stale-reader-'+w+'.png'});tamper=null;
  await record().getByRole('button',{name:'Retry exact record',exact:true}).tap();await record().getByTestId('linked-agenda-occurrence-'+twoId).getByText(/12:30 · 40 min/).waitFor();await back();
  await checkRow(target,/12:30 · 40 min/);await back();
  step='collapse while exact source read is held cancels navigation';
  hold=true;await action(target).tap();for(let i=0;i<80&&!release;i++)await page.waitForTimeout(50);assert(release);
  await b('Hide task reminder review').tap();hold=false;release();release=null;await b('Review task reminders').waitFor();assert.equal(await record().count(),0);await reveal();await action(target).waitFor();await page.waitForFunction(()=>[...document.querySelectorAll('[aria-label^="Open saved task:"]')].every(e=>e.getAttribute('aria-disabled')!=='true'));assert.equal(await record().count(),0);
 }
 if(w===430){
  step='separate account does not see original reminder rows';
  await b('← Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');
  await b('Agenda').tap();await page.getByRole('tab',{name:'Coming up',exact:true}).tap();await reveal();assert.equal(await row('Birch reminder duplicate').count(),0);assert.equal(await record().count(),0);
 }
 assert(detailReads.length>=8);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('REMINDER RECORD PASS '+w+': duplicate exact clocks, unresolved and real routine, expanded return, no writes');
}catch(e){console.error('FAILED',step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-6000),{writes,errors,external,detailReads});await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{if(release)release();await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
