const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright'),{cardSection}=require('./projectNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-month-plan';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});const far='2027-01-03',baseline=process.env.LIFEQUEST_QA_BEFORE==='1';
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,timezoneId:w===430?'America/New_York':'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),h=n=>page.getByRole('heading',{name:n,exact:true}),errors=[],writes=[],external=[],reads=[];
 let step='sign in',track=false,failRange=false,changedRange=false,changedCount=0;
 const send=async msg=>{await f('Message X').waitFor();await f('Message X').fill(msg);await b('Send message').tap();};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const snap=async n=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/'+n+'-'+w+'.png'});};
 const ready=async()=>{await b('Quick actions').tap();await page.getByRole('tab',{name:'Today',exact:true}).tap();await b('Weekly workload').waitFor();await page.waitForFunction(()=>document.querySelector('[aria-label="Weekly workload"]')?.getAttribute('aria-disabled')!=='true'||[...document.querySelectorAll('[role=button]')].some(e=>e.textContent==='Weekly workload'&&e.getAttribute('aria-disabled')!=='true'));await b('Close quick actions').tap();};
 try{
 await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===new URL(site).origin)return r.continue();if(u.origin!==fixture){external.push(u.origin);return r.abort();}if(track&&(['PATCH','DELETE'].includes(r.request().method())||/\/rpc\/(.*(?:create.*task|save_reviewed_task|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|claim_reward))/.test(u.pathname)))writes.push(u.pathname);
 if(u.pathname.endsWith('/later_agenda_snapshot')){reads.push(r.request().postDataJSON());if(failRange)return r.fulfill({status:503,contentType:'application/json',body:'{}'});if(changedRange&&r.request().postDataJSON().start_day==='2026-12-30'&&++changedCount===2){return r.fetch().then(async response=>{const data=await response.json();assert(data.rows.length);data.rows[0].title+=' changed during read';return r.fulfill({response,json:data});});}}return r.continue();});
 await page.goto(site);await login('agenda@example.invalid','Agenda Birch');
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),keys=['@lifequest/project-cards/v1/'+owner,'@lifequest/protected-time/v1/'+owner];
 const bytes=()=>page.evaluate(ks=>ks.map(k=>localStorage.getItem(k)),keys);
 step='author an exact task, exam and protected time';
 await b('Chat with X').tap();await ready();await send('Add task: Cedar report on January 3, 2027 at 3 pm for an hour');await f('Task date').waitFor();assert.equal(await f('Task date').inputValue(),far);await page.getByRole('dialog').getByRole('button',{name:'Add task',exact:true}).tap();await f('Task date').waitFor({state:'hidden'});
 await send('Set aside time for tuition on 2027-01-03 at 17:00 for 60 min');await f('Window date').waitFor();assert.equal(await f('Window date').inputValue(),far);await b('Save window').tap();await t('Tuition').waitFor();await b('Chat').tap();await ready();
 await send('I have Cedar exam on 2027-01-03');await h('Review what’s on your plate').waitFor();await b('Save selected cards').tap();await h('Review what’s on your plate').waitFor({state:'hidden'});
 await b('Home').tap();await b('Cards').tap();await b('Open card: Cedar exam').tap();await cardSection(page,'Plan');await b('Weekly study plan').tap();await f('Study topic').fill('Cedar reading');await f('Study day').fill(far);const link=page.getByRole('checkbox',{name:'Show in Agenda',exact:true});if(await link.getAttribute('aria-checked')==='true')await link.tap();await b('Add study session').tap();await t('Study session saved').waitFor();
 await b('Home').tap();await b('Chat with X').tap();await ready();
 if(!baseline&&w===320){
  step='author enough later tasks to require real cursor pages';
  for(const [offset,n] of [[0,8],[8,8],[16,4]]){
   await send('Add tasks: '+Array.from({length:n},(_,i)=>'Cedar page item '+(offset+i+1)+' on 2027-01-04').join('; '));
   const batch=page.getByTestId('chat-task-batch');await batch.waitFor();await batch.getByRole('button',{name:'Add '+n+' selected tasks',exact:true}).tap();
   await t('Saved '+n+' tasks to your Agenda. No reminders set.').last().waitFor();await batch.waitFor({state:'hidden'});
  }
 }
 const initial=await bytes();track=true;step='ask for full 30 dates';
 await send("What's on my plate over the next 30 days?");
 if(baseline){await page.waitForTimeout(1500);assert.equal(await page.getByTestId('month-life-overview').count(),0);console.log('BASELINE:',(await page.locator('body').innerText()).slice(-1000));await snap('before');return;}
 const panel=page.getByTestId('month-life-overview');await panel.waitFor();
 await panel.getByText('Verified saved dates',{exact:true}).waitFor();
 assert.equal(await panel.getByText('23 Dec 2026 – 21 Jan 2027',{exact:true}).count(),1);
 if(w===390){
  await panel.getByTestId('month-day-2026-12-24').getByRole('button',{name:'Open saved date 24 Dec 2026',exact:true}).tap();
  await h('Agenda for 24 Dec 2026').waitFor();await b('← Chat').tap();await panel.getByText('Verified saved dates',{exact:true}).waitFor();
 }
 await panel.getByRole('button',{name:'Next seven dates',exact:true}).tap();
 if(w===320){
  await panel.getByTestId('month-day-2027-01-04').getByText('20 one-off task starts',{exact:true}).waitFor();
  assert(reads.filter(x=>x.start_day==='2026-12-30'&&x.end_day==='2027-01-21'&&x.after_id).length>=2);
  for(let i=0;i<3;i++)await panel.getByRole('button',{name:'Next seven dates',exact:true}).tap();
  await panel.getByTestId('month-day-2027-01-21').waitFor();assert.equal(await panel.getByTestId('month-day-2027-01-22').count(),0);assert.equal(await panel.getByRole('button',{name:'Next seven dates',exact:true}).isDisabled(),true);
  for(let i=0;i<3;i++)await panel.getByRole('button',{name:'Previous seven dates',exact:true}).tap();
 }
 const day=panel.getByTestId('month-day-'+far);await day.waitFor();
 for(const label of ['1 one-off task start','1 study session','1 deadline','1 protected window'])await day.getByText(label,{exact:true}).waitFor();
 assert.equal(await day.getByText('Cedar report',{exact:true}).count(),0);
 await day.scrollIntoViewIfNeeded();const contrast=await day.evaluate(el=>{
  const lin=x=>{const v=x/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;};
  const lum=x=>{const v=x.match(/\d+/g).slice(0,3).map(Number).map(lin);return .2126*v[0]+.7152*v[1]+.0722*v[2];};
  return [...el.querySelectorAll('[dir="auto"]')].filter(p=>/^(?:1 one-off task start|1 study session|1 deadline|1 protected window)$/.test(p.textContent)).map(p=>{const a=lum(getComputedStyle(p).color),b=lum(getComputedStyle(p.parentElement).backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);});
 });assert.equal(contrast.length,4);assert(contrast.every(v=>v>=4.5),JSON.stringify(contrast));
 const action=day.getByRole('button',{name:'Open saved date 3 Jan 2027',exact:true});await action.scrollIntoViewIfNeeded();assert((await action.boundingBox()).height>=44);
 await snap('month-far');await day.getByRole('button',{name:'Open saved date 3 Jan 2027',exact:true}).tap();
 const later=page.getByTestId('later-agenda-screen');await later.getByRole('heading',{name:'Saved plan',exact:true}).waitFor();await later.getByText('Cedar report',{exact:true}).waitFor();await later.getByText('Cedar reading',{exact:true}).waitFor();await later.getByText('Cedar exam',{exact:true}).first().waitFor();await later.getByText('Tuition',{exact:true}).waitFor();await snap('exact-date');
 assert.deepEqual(await bytes(),initial);await b('Chat').tap();await panel.getByText('Verified saved dates',{exact:true}).waitFor();await b('Close 30-day overview').tap();await f('Message X').waitFor();
 step='unavailable later source is not an empty month';failRange=true;await send('Show my saved plan for the next 30 days');await panel.getByText('Later task starts could not be verified.',{exact:true}).waitFor();await panel.getByRole('button',{name:'Next seven dates',exact:true}).tap();await panel.getByTestId('month-day-'+far).getByText('Task starts unavailable',{exact:true}).waitFor();await snap('unavailable');failRange=false;await panel.getByRole('button',{name:'Refresh saved dates',exact:true}).tap();await panel.getByText('Verified saved dates',{exact:true}).waitFor();await panel.getByTestId('month-day-'+far).getByText('1 one-off task start',{exact:true}).waitFor();if(w===390){
  step='inconsistent second complete range must fail closed';changedRange=true;changedCount=0;await panel.getByRole('button',{name:'Refresh saved dates',exact:true}).tap();await panel.getByText('Later task starts could not be verified.',{exact:true}).waitFor();await panel.getByTestId('month-day-'+far).getByText('Task starts unavailable',{exact:true}).waitFor();assert.equal(changedCount,2);
  changedRange=false;await panel.getByRole('button',{name:'Refresh saved dates',exact:true}).tap();await panel.getByText('Verified saved dates',{exact:true}).waitFor();await panel.getByTestId('month-day-'+far).getByText('1 one-off task start',{exact:true}).waitFor();
 }
 await b('Close 30-day overview').tap();
 assert.deepEqual(await bytes(),initial);
 if(w===430){
  step='other owner cannot inherit prior month dates';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await b('Chat with X').tap();await ready();await b('Quick actions').tap();await page.getByRole('tab',{name:'Today',exact:true}).tap();await b('Show my next 30 days').tap();await panel.getByText('Verified saved dates',{exact:true}).waitFor();await panel.getByRole('button',{name:'Next seven dates',exact:true}).tap();
  const other=panel.getByTestId('month-day-'+far);await other.getByText('No records in the counted sources.',{exact:true}).waitFor();for(const label of ['1 one-off task start','1 study session','1 deadline','1 protected window'])assert.equal(await other.getByText(label,{exact:true}).count(),0);
  await other.scrollIntoViewIfNeeded();await snap('other-owner');await b('Close 30-day overview').tap();
 }
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert(reads.some(x=>x.start_day==='2026-12-30'&&x.end_day==='2027-01-21'&&x.expected_owner===owner));
 console.log('PASS verified 30-day saved-plan navigation, exact source distinction, failure and retry '+w+'px');
 }catch(e){console.error('FAILED '+step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-4500));await snap('failure').catch(()=>{});throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
