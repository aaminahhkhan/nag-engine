const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844;
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-protected-date',clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});let step='login';try{
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],writes=[],external=[];
 page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==new URL(site).origin&&u.origin!==fixture){external.push(u.origin);return route.abort();}if(u.origin===fixture&&/\/rpc\/(save_reviewed_task|create.*task|complete_occurrence|uncomplete_occurrence|move_task|purchase_reward|claim_reward|adjust_trust)/.test(u.pathname))writes.push(u.pathname);return route.continue();});
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true}),panel=page.getByTestId('protected-date-review'),overview=page.getByTestId('dated-life-overview');
 const send=async value=>{await f('Message X').fill(value);await b('Send message').tap();};
 const chat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor()};
 const ready=async()=>{await b('Quick actions').tap();await page.getByRole('tab',{name:'Today',exact:true}).tap();const check=b('Check open time');await check.waitFor();await page.waitForFunction(()=>document.querySelector('[aria-label="Check open time"]')?.getAttribute('aria-disabled')!=='true');await b('Close quick actions').tap();};
 await page.clock.install({time:clock});await page.goto(site);await f('Email').fill('agenda@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Agenda Birch').waitFor();await chat();await ready();
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/protected-time/v1/'+owner,store=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'{"version":1,"entries":[]}'),key);
 step='actual reviewed recurring commitments';await send('I have university from 9 am to 3 pm weekdays; tuition from 3 pm to 7 pm weekdays');await heading('Review your schedule').waitFor();await b('Save 2 selected windows').tap();await heading('Time reserved').waitFor();await b('Return to X').tap();await ready();
 const base=await store(),uni=base.entries.find(r=>r.title==='University');assert.deepEqual(uni.days,[1,2,3,4,5]);
 step='discovery and refusal';await b('Quick actions').tap();await page.getByRole('tab',{name:'Tasks',exact:true}).tap();await b('Cancel one protected window date').tap();assert.equal(await f('Message X').inputValue(),'Cancel protected window: ');assert.deepEqual(await store(),base);
 await send('Cancel protected window: University | 2026-12-26');await page.getByText(/couldn’t find a matching future active/).waitFor();assert.equal(await panel.count(),0);
 await send('University is cancelled tomorrow');await panel.waitFor();await panel.getByRole('radio').waitFor();assert.equal(await panel.getByRole('radio').getAttribute('aria-checked'),'true');assert.equal(await store().then(x=>JSON.stringify(x)),JSON.stringify(base));
 const confirm=b('Confirm cancel date');for(const item of [confirm,b('Keep schedule unchanged'),panel.getByRole('radio')]){const box=await item.boundingBox();assert(box&&box.height>=44&&box.width>=44);}
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),w);await page.screenshot({path:out+'/cancel-review-'+w+'.png'});
 await b('Keep schedule unchanged').tap();await f('Message X').waitFor();assert.deepEqual(await store(),base);
 await send('University is cancelled tomorrow');await panel.waitFor();
 if(w===430){step='stale peer refuses write';const peer=await ctx.newPage();await peer.goto(site);const change={version:1,entries:[...base.entries,{id:'peer-window',kind:'rest',title:'Peer rest',day:'2026-12-24',time:'20:00',minutes:30}]};
  await peer.evaluate(({k,v})=>localStorage.setItem(k,JSON.stringify(v)),{k:key,v:change});await panel.getByText(/Your saved schedule or profile date changed/).waitFor();assert.equal(await confirm.isDisabled(),true);assert.deepEqual(await store(),change);
  await peer.evaluate(({k,v})=>localStorage.setItem(k,JSON.stringify(v)),{k:key,v:base});await peer.close();await b('Keep schedule unchanged').tap();await page.reload();await f('Message X').waitFor();await ready();await send('University is cancelled tomorrow');await panel.waitFor();}
 step='commit single date and verify exact unchanged series';await confirm.tap();await heading('Date cancelled').waitFor();await b('Return to X').tap();await f('Message X').waitFor();await ready();
 const cancelled=await store(),expected={...base,entries:base.entries.map(r=>r.id===uni.id?{...r,cancelledDates:[{date:'2026-12-24',kind:'class',fromDay:'2026-12-23',clock:'09:00',minutes:360,days:[1,2,3,4,5]}]}:r)};assert.deepEqual(cancelled,expected);
 await send('What do I have tomorrow?');await overview.getByText('15:00 · Tuition',{exact:true}).waitFor();assert.equal(await overview.getByText('09:00 · University',{exact:true}).count(),0);
 await send('What do I have on 2026-12-25?');await overview.getByText('09:00 · University',{exact:true}).waitFor();
 step='cold readback and released planning window';await page.reload();await f('Message X').waitFor();await ready();await send('Check my free time tomorrow from 11 am to noon');await f('Window start').waitFor();await f('Rest minutes at start').fill('0');await b('Check unassigned time').tap();
 const open=page.getByTestId('agenda-open-time');await open.getByRole('heading',{name:'60 min unassigned',exact:true}).waitFor();await page.screenshot({path:out+'/released-'+w+'.png'});await b('Keep time free').tap();await f('Message X').waitFor();assert.deepEqual(await store(),expected);
 step='manual restore from actual protected list';await send('What do I have tomorrow?');await overview.getByText('15:00 · Tuition',{exact:true}).waitFor();await b('Open Agenda timeline').tap();
 const sourceFilter=page.getByTestId('timeline-source-filter'),timeline=page.getByTestId('agenda-timeline');
 const filter=sourceFilter.getByRole('button',{name:'Filter timeline sources'});
 await filter.tap();await sourceFilter.getByRole('radio',{name:'Protected time',exact:true}).tap();
 await sourceFilter.getByText(/1 of \d+ scheduled entries/).waitFor();await timeline.getByRole('button',{name:/^Open Tuition ·/}).waitFor();
 assert.equal(await timeline.getByRole('button',{name:/^Open University ·/}).count(),0);
 assert.equal(await timeline.getByRole('button',{name:/^Open /}).count(),1);await sourceFilter.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/selected-date-protected-filter-'+w+'.png'});
 await filter.tap();await sourceFilter.getByRole('radio',{name:'Prayer',exact:true}).tap();await timeline.getByText('No matching entries',{exact:true}).waitFor();await page.screenshot({path:out+'/selected-date-empty-filter-'+w+'.png'});
 await sourceFilter.getByRole('button',{name:'Clear source filter'}).tap();await timeline.getByRole('button',{name:/^Open Tuition ·/}).waitFor();
 assert.deepEqual(await store(),expected);
 await b('Manage protected time').tap();
 await t('Cancelled on 2026-12-24 only. The regular schedule is unchanged.').waitFor();await b('Review restore date 2026-12-24').tap();await f('Exception date').waitFor();assert.equal(await f('Exception date').inputValue(),'2026-12-24');await b('Review date').tap();await b('Confirm restore date').tap();await heading('Date restored').waitFor();await b('Return to windows').tap();assert.deepEqual(await store(),base);
 await b('Agenda').tap();await b('← Chat').tap();await f('Message X').waitFor();await ready();await send('What do I have tomorrow?');await overview.getByText('09:00 · University',{exact:true}).waitFor();
 await send('Check my free time tomorrow from 11 am to noon');await f('Window start').waitFor();await f('Rest minutes at start').fill('0');await b('Check unassigned time').tap();await open.getByRole('heading',{name:'0 min unassigned',exact:true}).waitFor();assert.deepEqual(await store(),base);
 if(w===430){
  step='normal UI cancel another date, X natural restore and independent account';
  await b('Keep time free').tap();await f('Message X').waitFor();await send('What do I have tomorrow?');await overview.getByText('09:00 · University',{exact:true}).waitFor();await b('Open Agenda timeline').tap();await b('Manage protected time').tap();
  await b('Cancel one date: University').tap();await f('Exception date').fill('2026-12-25');await b('Review date').tap();await b('Confirm cancel date').tap();await heading('Date cancelled').waitFor();await b('Return to windows').tap();await t('Cancelled on 2026-12-25 only. The regular schedule is unchanged.').waitFor();
  await b('Agenda').tap();await b('← Chat').tap();await f('Message X').waitFor();await ready();await send('What do I have on 2026-12-25?');await overview.getByText('15:00 · Tuition',{exact:true}).waitFor();assert.equal(await overview.getByText('09:00 · University',{exact:true}).count(),0);
  await send('Restore protected window: University | 2026-12-25');await panel.waitFor();await b('Confirm restore date').tap();await heading('Date restored').waitFor();await b('Return to X').tap();await f('Message X').waitFor();assert.deepEqual(await store(),base);
  step='review does not switch to another same-name occurrence when selected time starts';
  await ready();await send('I have class from 12 pm to 1 pm weekdays; class from 1 pm to 2 pm weekdays');await heading('Review your schedule').waitFor();await b('Save 2 selected windows').tap();await heading('Time reserved').waitFor();await b('Return to X').tap();await ready();
  const withClasses=await store();await send('Class is cancelled today');await panel.waitFor();assert.equal(await panel.getByRole('radio').count(),2);assert.equal(await confirm.isDisabled(),true);
  await panel.getByRole('radio',{name:/Class · 12:00/}).tap();await page.clock.fastForward(65*60*1000);await confirm.tap();await panel.getByText(/Could not confirm this date|Your saved schedule changed/).waitFor();assert.deepEqual(await store(),withClasses);await b('Keep schedule unchanged').tap();await f('Message X').waitFor();
  await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await f('Email').fill('returning@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Returning River').waitFor();await chat();await ready();await send('What do I have tomorrow?');await overview.waitFor();assert.equal(await overview.getByText('09:00 · University',{exact:true}).count(),0);assert.deepEqual(await store(),withClasses);
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(writes,[]);console.log(w+'px actual auth recurring commitments: cancel one date, cold actual availability, restore in normal UI and protected again, no server/reward writes PASS');
 }catch(e){console.error('FAIL at '+step,e);await browser.contexts()[0]?.pages()[0]?.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e}
 finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
