const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-weekly-overlaps';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
const dates=Array.from({length:7},(_,i)=>new Date(Date.parse(clock.toISOString().slice(0,10)+'T00:00Z')+i*86400000).toISOString().slice(0,10));
const fmt=day=>new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'}).format(new Date(day+'T00:00:00Z'));
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const rpc=[],writes=[],errors=[],external=[];let stage='login',damageNext=false;
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),panel=page.getByTestId('weekly-agenda-conflicts'),day=i=>panel.getByTestId('weekly-conflict-day-'+dates[i]),summary=panel.getByTestId('weekly-conflict-summary');
 const send=async msg=>{await f('Message X').fill(msg);await b('Send message').tap();};
 const countReads=()=>rpc.filter(x=>x.name==='reviewed_multi_agenda_plan_snapshot').length;
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();await b('Chat with X').tap();await f('Message X').waitFor();await b('Quick actions').tap();await page.getByRole('tab',{name:'Today',exact:true}).tap();await page.waitForFunction(()=>{const el=document.querySelector('[aria-label="Check open time"]');return el&&el.getAttribute('aria-disabled')!=='true';});await b('Close quick actions').tap();};
 const owner=()=>page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
 const check=async()=>{const before=countReads();await b('Check next seven days').tap();await summary.waitFor();assert.equal(countReads(),before+1);assert.equal(await panel.locator('[data-testid^="weekly-conflict-day-"]').count(),7);};
 const open=async()=>{const before=countReads();await send('Do I have any schedule conflicts this week?');await panel.waitFor();await b('Check next seven days').waitFor();assert.equal(countReads(),before,'opening review must not read before its explicit action');await check();};
 const expand=async i=>{await day(i).getByRole('button',{name:'Review '+fmt(dates[i])+' schedule clashes'}).tap();};
 await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',async route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
  if(u.pathname.includes('/rpc/')){const name=u.pathname.split('/').at(-1),body=req.postDataJSON();rpc.push({name,body});
   if(/save_reviewed_.*agenda_schedule|create.*task|complete_occurrence|uncomplete_occurrence|adjust_trust|purchase_reward|claim_reward|x_rewards_action/.test(name))writes.push(name);
   if(name==='reviewed_multi_agenda_plan_snapshot'&&damageNext){damageNext=false;const response=await route.fetch(),data=await response.json();data.snapshots[6].owner_id='00000000-0000-4000-8000-000000000000';return route.fulfill({response,json:data});}
  }else if(['PATCH','DELETE'].includes(req.method()))writes.push(u.pathname);
  return route.continue();});
 try{
  await page.goto(site);await login('agenda@example.invalid','Agenda Birch');const a=await owner(),key='@lifequest/medications/v1/'+a,read=()=>page.evaluate(k=>localStorage.getItem(k),key);
  stage='seven date atomic review: read-only, known overlap, unknown duration and past time excluded';
  await open();assert.deepEqual(rpc.filter(x=>x.name==='reviewed_multi_agenda_plan_snapshot').at(-1).body,{expected_owner:a,expected_zone:'UTC',expected_today:dates[0],target_days:dates});
  await summary.getByRole('heading',{name:'1 date with overlaps',exact:true}).waitFor();await summary.getByText(/2 dates need more checking/).waitFor();await day(1).getByText('No known overlaps',{exact:true}).waitFor();
  await day(3).getByText('1 overlapping pair',{exact:true}).waitFor();await day(4).getByText('Needs checking',{exact:true}).waitFor();await day(5).getByText('Needs checking',{exact:true}).waitFor();
  assert.equal(await panel.getByText('Birch night study',{exact:true}).count(),0,'details collapsed initially');
  for(let i=0;i<7;i++){const target=day(i).getByRole('button');await target.scrollIntoViewIfNeeded();const box=await target.boundingBox();assert(box&&box.height>=44&&box.x>=0&&box.x+box.width<=w);}
  const foot=panel.getByTestId('weekly-conflict-footnote');await foot.scrollIntoViewIfNeeded();
  const contrast=await foot.evaluate(el=>{const lum=c=>c.match(/[\d.]+/g).slice(0,3).map(x=>{const v=+x/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);const css=getComputedStyle(el),a=lum(css.color),z=lum(css.backgroundColor);return (Math.max(a,z)+.05)/(Math.min(a,z)+.05);});assert(contrast>=4.5,'Footnote must stay readable on its actual surface');
  await page.screenshot({path:out+'/weekly-footer-'+w+'.png'});
  await panel.getByRole('heading',{name:'Schedule clashes',exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/weekly-clashes-'+w+'.png'});
  await expand(3);await day(3).getByText('00:30 – 01:00 · same time',{exact:true}).waitFor();await day(3).getByText('Birch night study',{exact:true}).waitFor();await day(3).getByText('Birch early reading',{exact:true}).waitFor();
  await day(3).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/weekly-details-'+w+'.png'});
  await expand(4);await day(4).getByText('Birch unknown length',{exact:true}).waitFor();assert.equal(await day(3).getByText('Birch night study',{exact:true}).count(),0);
  await b('Chat').tap();await f('Message X').waitFor();assert.equal(await read(),null);
  stage='actual private reminder creates another known clash; only the generic one-minute point appears';
  await send('Private reminder: Weekly fictional secret tomorrow at 10:15 am');await f('Medication name').waitFor();await f('Dose as written').fill('sample test dose');await f('Dose unit').fill('sample unit');await f('Medication instruction source').fill('Fictional label');await b('Save reminder').tap();await t('Your private reminder is saved on this device. I won’t include its details in chat.').waitFor();
  const saved=await read();assert(saved.includes('Weekly fictional secret'));await open();await summary.getByRole('heading',{name:'2 dates with overlaps',exact:true}).waitFor();await expand(1);await day(1).getByText('10:15 – 10:16 · same time',{exact:true}).waitFor();await day(1).getByText('Birch fixed class',{exact:true}).waitFor();assert.equal(await day(1).getByText('Private reminder',{exact:true}).count(),1);
  assert(!(await panel.innerText()).includes('Weekly fictional secret'));assert(!(await panel.innerText()).includes('sample test dose'));assert.deepEqual(await read(),saved);
  const exact=b('Open '+fmt(dates[1])+' in Agenda');await exact.scrollIntoViewIfNeeded();const box=await exact.boundingBox();assert(box&&box.height>=44&&box.x>=0&&box.x+box.width<=w);await exact.tap();
  const agenda=page.getByTestId('agenda-timeline');await agenda.getByRole('heading',{name:'Agenda for '+fmt(dates[1]),exact:true}).waitFor();await agenda.getByRole('button',{name:/Open Birch fixed class/}).waitFor();assert.equal(await agenda.getByRole('button',{name:/Open Birch chat check/}).count(),0);await b('← Chat').tap();await f('Message X').waitFor();
  if(w===320){
   stage='discoverable quick action opens the explicit read review without a premature request';
   const before=countReads();await b('Quick actions').tap();await page.getByRole('tab',{name:'Today',exact:true}).tap();await b('Check weekly clashes').tap();await panel.waitFor();await b('Check next seven days').waitFor();assert.equal(countReads(),before);await check();await summary.getByRole('heading',{name:'2 dates with overlaps',exact:true}).waitFor();await b('Chat').tap();await f('Message X').waitFor();
  }
  if(w===390){
   stage='peer private reminder edit invalidates all displayed details before any route';await open();await expand(1);await day(1).getByText('Birch fixed class',{exact:true}).waitFor();const peer=await ctx.newPage();await peer.goto(site);
   const newer=await peer.evaluate(k=>{const store=JSON.parse(localStorage.getItem(k));store.reminders[0].times=['11:15'];localStorage.setItem(k,JSON.stringify(store));return JSON.stringify(store);},key);
   await t('Saved data or your calendar changed. Check all seven dates again before relying on the review.').waitFor();assert.equal(await day(1).count(),0);assert.equal(await exact.count(),0);assert.deepEqual(await read(),newer);
   await peer.close();await b('Reload planning data').tap();await panel.waitFor();await check();await summary.getByRole('heading',{name:'1 date with overlaps',exact:true}).waitFor();await b('Back to day review').tap();await f('Window start').waitFor();await b('Review next seven days').tap();await check();await summary.getByRole('heading',{name:'1 date with overlaps',exact:true}).waitFor();await b('Chat').tap();await f('Message X').waitFor();
  }
  if(w===430){
   stage='reject malformed atomic response, reveal no partial dates';await send('Check my schedule conflicts this week');await b('Check next seven days').waitFor();damageNext=true;await b('Check next seven days').tap();await t('Couldn’t verify all seven saved dates. No conclusion about overlaps was made. Reload planning data and try again.').waitFor();assert.equal(await summary.count(),0);assert.equal(await panel.locator('[data-testid^="weekly-conflict-day-"]').count(),0);await check();await summary.getByRole('heading',{name:'2 dates with overlaps',exact:true}).waitFor();
   stage='five minute review expiry hides all dated results; explicit recheck restores current view';await page.clock.fastForward(301_000);await t('Saved data or your calendar changed. Check all seven dates again before relying on the review.').waitFor();assert.equal(await day(1).count(),0);assert.equal(await exact.count(),0);await b('Check seven days again').tap();await summary.getByRole('heading',{name:'2 dates with overlaps',exact:true}).waitFor();
   await b('Chat').tap();await f('Message X').waitFor();await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');assert.notEqual(await owner(),a);await open();await summary.getByRole('heading',{name:'No known clashes',exact:true}).waitFor();for(let i=0;i<7;i++)assert.equal(await day(i).getByText('No known overlaps',{exact:true}).count(),1);assert.equal(await panel.getByText('Birch fixed class',{exact:true}).count(),0);assert.deepEqual(await read(),saved);
  }
  assert(!rpc.some(x=>JSON.stringify(x.body).includes('Weekly fictional secret')||JSON.stringify(x.body).includes('sample test dose')));assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  console.log('PASS '+w+' actual credential atomic seven-date clashes, overnight clipping, unknown duration, private redaction, exact Agenda route, stale/foreign refusal');
 }catch(e){console.error('FAILED',stage,e,{rpc:rpc.filter(x=>x.name==='reviewed_multi_agenda_plan_snapshot'),writes,errors,external},(await page.locator('body').innerText().catch(()=>'' )).slice(-3500));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
 finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
