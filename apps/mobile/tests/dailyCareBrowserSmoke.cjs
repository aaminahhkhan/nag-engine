const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-care-shots';
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/';
const A='00000000-0000-4000-8000-000000000071',B='00000000-0000-4000-8000-000000000072',today='2026-12-23',zone='Asia/Karachi';
const session=id=>({access_token:'offline-test-'+id,refresh_token:'fictional-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:{id,aud:'authenticated',role:'authenticated',email:id.slice(-2)+'@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'}});
const key=id=>'@lifequest/daily-care/v1/'+id;
const other=JSON.stringify({version:1,entries:[{id:'b-water',kind:'water',day:today,time:'12:00',zone,at:today+'T07:00:00.000Z',ml:777,recordedAt:today+'T08:00:00.000Z'}]});
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const browser=await chromium.launch({headless:true,...(process.env.LIFEQUEST_QA_CHROMIUM?{executablePath:process.env.LIFEQUEST_QA_CHROMIUM}:{})});
 try{for(const calendarOnly of (process.env.LIFEQUEST_CARE_CALENDAR_ONLY==='1'?[true]:[false,true]))for(const [w,h] of [[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,acceptDownloads:true,reducedMotion:w===430?'reduce':'no-preference'});
  try{
   const page=await ctx.newPage(),errors=[],writes=[],external=[];let owner=A,profileZone=zone;
   page.on('pageerror',error=>errors.push(error.message));
   await page.addInitScript(()=>{
     window.__careRouteTouch=[];
     for(const kind of ['pointerdown','click'])document.addEventListener(kind,event=>{
       const health=document.querySelector('[aria-label="Health log"]');
       if(!health)return;
       const target=event.target.closest('[role="button"]')?.getAttribute('aria-label');
       window.__careRouteTouch.push({kind,target,top:health.getBoundingClientRect().top});
     },true);
   });
   await page.clock.install({time:new Date(today+'T16:00:00+05:00')});
   await page.addInitScript(({first,otherKey,other})=>{
     if(localStorage.getItem('care-fixture-seeded'))return;
     localStorage.setItem('care-fixture-seeded','yes');
     localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(first));
     localStorage.setItem(otherKey,other);
   },{first:session(A),otherKey:key(B),other});
   await ctx.route('**/*',async route=>{
    const u=new URL(route.request().url());
    if(u.origin===new URL(site).origin)return route.continue();
    if(u.host!=='lifequest-demo.invalid'){external.push(u.host);return route.abort();}
    const method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    const reply=(json,status=200)=>route.fulfill({json,status,headers});
    if(method==='OPTIONS')return route.fulfill({status:200,headers});
    if(u.pathname==='/auth/v1/logout')return route.fulfill({status:204,headers});
    if(u.pathname==='/auth/v1/token'){
      const email=route.request().postDataJSON().email;owner=[A,B].find(id=>session(id).user.email===email);assert(owner);return reply(session(owner));
    }
    if(u.pathname==='/auth/v1/user')return reply(session(owner).user);
    let data=[];
    if(u.pathname.endsWith('/rest/v1/profiles'))data={display_name:owner===A?'Nora':'Lina',gender:'unset',timezone:profileZone,onboarded_at:today+'T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:5,trust:20,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON()??{};data={};
     if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
     if(/complete_occurrence|create_task|create_reviewed_task|create_chat_task_batch|move_task|move_reviewed_one_off_task|x_rewards_action|mark_prayer/.test(action))writes.push(action);
    }
    return reply(data);
   });
   const btn=name=>page.getByRole('button',{name,exact:true});
   const field=name=>page.getByRole('textbox',{name,exact:true});
   const screen=page.getByTestId('daily-care-screen');
   const water=page.getByTestId('water-total'),sleep=page.getByTestId('sleep-total');
   const history=page.getByTestId('care-history'),historyTab=page.getByRole('tab',{name:'7-day history',exact:true}),dayTab=page.getByRole('tab',{name:'Day',exact:true});
   const historyDay=day=>page.getByTestId('care-history-day-'+day);
   async function openHistory(){await historyTab.tap();await history.waitFor();}
   async function openDay(date){await historyDay(date).tap();await water.waitFor();}
   async function open(){
     await page.evaluate(()=>{window.__careRouteTouch=[];});
     await btn('Health log').tap();
     await page.waitForFunction(()=>window.__careRouteTouch.some(e=>e.kind==='click'));
     const trace=await page.evaluate(()=>window.__careRouteTouch);
     const down=trace.find(e=>e.kind==='pointerdown'),click=trace.find(e=>e.kind==='click');
     // Cold layout can change during a touch. The actual previous failure
     // recorded Health log at pointerdown but Progress journal at click,
     // after a 35px shift caused by a stale async layout measurement.
     assert(down&&click&&down.target==='Health log'&&click.target==='Health log',JSON.stringify(trace));
     assert(Math.abs(down.top-click.top)<2,'Health log moved under a stationary touch: '+JSON.stringify(trace));
     await btn('Water & sleep log').tap();await screen.waitFor();
   }
   async function recordWater(ml,time){
     await btn('Record water').tap();await field('Water time').fill(time);await field('Amount (mL)').fill(ml);await btn('Save care record').tap();
   }
   await page.goto(site);await page.getByText('Nora',{exact:true}).waitFor();await open();
   await water.getByText('0 mL',{exact:true}).waitFor();assert.equal(await page.getByText(/777 mL/).count(),0);
   // Change the wall clock within a tick so a cached Home/Agenda timestamp is
   // visibly wrong. Recording is always based on the clock at the actual tap.
   await page.clock.setSystemTime(new Date(today+'T16:01:05+05:00'));
   await btn('Record water').tap();
   assert.equal(await field('Water time').inputValue(),'16:01');
   await btn('Cancel care record').tap();
   if(calendarOnly){
     await btn('Record water').tap();await field('Amount (mL)').fill('175');
     // Ordinary storage lock contention, then the real profile calendar crosses
     // midnight. No write is allowed while the review's old day is in flight.
     await page.evaluate(k=>{window.careLockReady=false;void navigator.locks.request('lifequest:'+k,async()=>{window.careLockReady=true;await new Promise(resolve=>window.releaseCareLock=resolve);});},key(A));
     await page.waitForFunction(()=>window.careLockReady===true);
     await btn('Save care record').tap();
     await page.clock.setSystemTime(new Date('2026-12-24T00:00:05+05:00'));
     await page.evaluate(()=>window.releaseCareLock());
     await page.getByTestId('care-calendar-changed').waitFor();
     assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),null);
     await page.clock.fastForward(31000);
     const changed=page.getByTestId('care-calendar-changed');await changed.waitFor();
     assert.equal(await field('Water date').inputValue(),today);
     assert.equal(await field('Amount (mL)').inputValue(),'175');
     assert.equal(await btn('Save care record').getAttribute('aria-disabled'),'true');
     await btn('Review these dates again').waitFor();
     await page.screenshot({path:out+'/care-calendar-review-'+w+'.png'});
     await btn('Review these dates again').tap();await btn('Save care record').tap();
     await water.getByText('175 mL',{exact:true}).waitFor();
     const saved=JSON.parse(await page.evaluate(k=>localStorage.getItem(k),key(A)));
     assert.equal(saved.entries.length,1);assert.equal(saved.entries[0].day,today);assert.equal(saved.entries[0].time,'16:01');assert.equal(saved.entries[0].at,today+'T11:01:00.000Z');
     assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(B)),other);
     const original=await page.evaluate(k=>localStorage.getItem(k),key(A));
     await btn('Edit water record').tap();await field('Amount (mL)').fill('180');
     profileZone='UTC';
     await page.clock.setSystemTime(new Date('2026-12-25T00:00:05+05:00'));
     await page.clock.fastForward(31000);
     await page.getByText('Cancel and reopen to use the current timezone.',{exact:true}).waitFor();
     assert.equal(await btn('Review these dates again').count(),0);
     assert.equal(await btn('Save care record').getAttribute('aria-disabled'),'true');
     assert.equal(await field('Amount (mL)').inputValue(),'180');
     assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),original);
     await btn('Cancel care record').tap();
     await btn('Edit water record').tap();
     await page.getByText('Actual dates and times · Asia/Karachi (original record timezone)',{exact:true}).waitFor();
     await field('Amount (mL)').fill('180');await btn('Save care record').tap();
     await water.getByText('180 mL',{exact:true}).waitFor();
     const revised=JSON.parse(await page.evaluate(k=>localStorage.getItem(k),key(A)));
     assert.equal(revised.entries[0].zone,zone);assert.equal(revised.entries[0].at,saved.entries[0].at);
     assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
     console.log(w+'px manual care: live clock, held write across midnight refused, explicit same-zone date re-review preserved original date, zone-change draft refused, original-zone edit and owner isolation PASS');
     continue;
   }
   await page.clock.runFor(250);
   const metricPaint=l=>l.evaluate(e=>({ink:getComputedStyle(e).color,surface:getComputedStyle(e.parentElement).backgroundColor}));
   const paints=await Promise.all([metricPaint(water),metricPaint(sleep)]);assert.deepEqual(paints,[{ink:'rgb(49, 78, 102)',surface:'rgb(224, 234, 241)'},{ink:'rgb(36, 87, 71)',surface:'rgb(220, 238, 230)'}]);
   for(const label of ['Record water','Record sleep']){const box=await btn(label).boundingBox();assert(box&&box.height>=44&&box.width>=44);}
   assert.equal(await field('View date').count(),0,'Date details do not crowd the daily overview');
   await page.screenshot({path:out+'/care-overview-'+w+'.png'});
   for(const tab of [historyTab,dayTab]){const box=await tab.boundingBox();assert(box&&box.width>=44&&box.height>=44);}
   await openHistory();
   assert.equal(await water.count(),0,'History is its own focused view, not another panel below day actions');
   assert.equal(await btn('Record water').count(),0);assert.equal(await history.getByTestId('care-week-water-total').innerText(),'Not logged');
   assert.equal(await history.getByTestId('care-week-sleep-total').innerText(),'Not logged');
   assert.equal(await history.locator('[data-testid^="care-history-day-"]').count(),7);
   assert.equal(await historyDay(today).getByText('Not logged',{exact:true}).count(),2);
   assert.equal(await btn('Newer 7 days').isEnabled(),false);
   for(const label of ['Earlier 7 days','Newer 7 days']){const box=await btn(label).boundingBox();assert(box&&box.height>=44&&box.width>=44);}
   await btn('Earlier 7 days').tap();await historyDay('2026-12-16').waitFor();assert.equal(await historyDay(today).count(),0);
   await btn('Latest 7 days').tap();await historyDay(today).waitFor();await openDay('2026-12-22');await sleep.getByText('Not logged',{exact:true}).waitFor();await btn('Today').tap();
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),null,'Browsing weekly history never creates records');
   await btn('Choose record date').tap();await field('View date').fill('2099-12-31');await btn('Show date').tap();
   await page.getByText('Choose today or a date in the past.').waitFor();
   await field('View date').fill('2026-12-22');await btn('Show date').tap();await page.getByRole('button',{name:'Today',exact:true}).waitFor();
   assert.equal(await page.getByTestId('care-date-picker').count(),0,'Successful date navigation closes the picker');
   await btn('Today').tap();await water.getByText('0 mL',{exact:true}).waitFor();
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),null,'Browsing dates never writes records');
   await recordWater('250','17:00');await page.getByText(/Record water you actually drank/).waitFor();
   await btn('Health log').tap();await page.getByTestId('care-draft-leave').waitFor();await btn('Keep editing').tap();assert.equal(await field('Amount (mL)').inputValue(),'250');assert.equal(await field('Water time').inputValue(),'17:00');
   await field('Water time').fill('15:00');await btn('250 mL').tap();
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),null,'preset is not a record');
   await btn('Save care record').tap();await water.getByText('250 mL',{exact:true}).waitFor();
   await recordWater('500','15:10');await water.getByText('750 mL',{exact:true}).waitFor();
   await page.getByRole('button',{name:'Edit water record',exact:true}).first().tap();
   await field('Amount (mL)').fill('300');
   if(w===320||w===390){
     const mutate=k=>{const data=JSON.parse(localStorage.getItem(k));data.entries[0].ml=275;localStorage.setItem(k,JSON.stringify(data));return localStorage.getItem(k);};
     let peer,bytes;
     if(w===390){const peerUrl=site+'care-peer-qa.html';await ctx.route(peerUrl,r=>r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Care fixture peer</title>'}));peer=await ctx.newPage();await peer.goto(peerUrl);bytes=await peer.evaluate(mutate,key(A));}
     else {bytes=await page.evaluate(mutate,key(A));await btn('Save care record').tap();}
     await page.getByText('Daily care records changed. Reload before making changes. Nothing was overwritten.',{exact:true}).waitFor();
     assert.equal(await field('Amount (mL)').inputValue(),'300');assert.equal(await btn('Save care record').isEnabled(),false);assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),bytes);
     await btn('Retry daily care').tap();await page.waitForFunction(()=>!document.querySelector('[aria-label="Amount (mL)"]').disabled);
     assert.equal(await field('Amount (mL)').inputValue(),'300');await btn('Save care record').tap();await page.getByText('This record changed since you opened it. Close this edit and choose the saved record again.',{exact:true}).waitFor();
     assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),bytes);if(peer)await peer.close();
     await btn('Cancel care record').tap();await water.getByText('775 mL',{exact:true}).waitFor();await btn('Edit water record').first().tap();await field('Amount (mL)').fill('300');
   }
   await btn('Save care record').tap();await water.getByText('800 mL',{exact:true}).waitFor();
   await page.getByRole('button',{name:'Remove water record',exact:true}).last().tap();await btn('Keep care record').tap();
   await water.getByText('800 mL',{exact:true}).waitFor();
   await page.getByRole('button',{name:'Remove water record',exact:true}).last().tap();
   if(w===430){
     const bytes=await page.evaluate(k=>{const data=JSON.parse(localStorage.getItem(k));data.entries[1].ml=550;localStorage.setItem(k,JSON.stringify(data));return localStorage.getItem(k);},key(A));
     await btn('Confirm remove care record').tap();await page.getByText('Daily care records changed. Reload before making changes. Nothing was overwritten.',{exact:true}).waitFor();
     assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),bytes);
     await btn('Retry daily care').tap();await water.getByText('850 mL',{exact:true}).waitFor();await btn('Confirm remove care record').tap();
     await page.getByText('This record changed. Close this review and choose the saved record again.',{exact:true}).waitFor();assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),bytes);
     await btn('Keep care record').tap();assert.equal(await page.getByText('This record changed. Close this review and choose the saved record again.',{exact:true}).count(),0);await btn('Remove water record').last().tap();
   }
   await btn('Confirm remove care record').tap();await water.getByText('300 mL',{exact:true}).waitFor();
   await btn('Record sleep').tap();assert.equal(await btn('Save care record').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(129, 63, 72)');await field('Sleep start time').fill('23:00');await field('Wake time').fill('07:30');
   await page.getByText('8h 30m',{exact:true}).waitFor();await btn('Save care record').tap();await sleep.getByText('8h 30m',{exact:true}).waitFor();await page.clock.runFor(250);await page.screenshot({path:out+'/care-records-'+w+'.png'});
   await page.getByRole('tab',{name:'Water',exact:true}).tap();assert.equal(await btn('Edit sleep record').count(),0);await btn('Edit water record').waitFor();
   await page.getByRole('tab',{name:'Sleep',exact:true}).tap();assert.equal(await btn('Edit water record').count(),0);await btn('Edit sleep record').waitFor();await water.getByText('300 mL',{exact:true}).waitFor();
   await page.getByRole('tab',{name:'All records',exact:true}).tap();
   await btn('Record sleep').tap();await field('Sleep start time').fill('23:30');await field('Wake time').fill('07:00');
   await btn('Save care record').tap();await page.getByText(/overlaps another saved sleep interval/).waitFor();await btn('Cancel care record').tap();
   await sleep.getByText('8h 30m',{exact:true}).waitFor();
   await btn('Previous day').tap();await sleep.getByText('Not logged',{exact:true}).waitFor();
   await btn('Today').tap();await sleep.getByText('8h 30m',{exact:true}).waitFor();
   await page.reload();await water.getByText('300 mL',{exact:true}).waitFor();await sleep.getByText('8h 30m',{exact:true}).waitFor();
   await btn('Edit sleep record').tap();await field('Sleep start time').fill('22:30');await btn('Save care record').tap();await sleep.getByText('9h 0m',{exact:true}).waitFor();
   // Add real historical records through the saved date picker and the normal reviewed form.
   await btn('Previous day').tap();await recordWater('150','14:00');await water.getByText('150 mL',{exact:true}).waitFor();
   await btn('Choose record date').tap();await field('View date').fill('2026-12-15');await btn('Show date').tap();
   await recordWater('250','13:00');await water.getByText('250 mL',{exact:true}).waitFor();
   await btn('Record meal').tap();assert.equal(await field('Meal date').inputValue(),'2026-12-15');await btn('Dinner').tap();await field('Meal time').fill('18:25');await btn('Save care record').tap();await page.getByTestId('meal-total').getByText('1 meal recorded',{exact:true}).waitFor();
   const beforeHistory=await page.evaluate(k=>localStorage.getItem(k),key(A));
   await openHistory();await historyDay('2026-12-15').waitFor();await historyDay('2026-12-15').getByText('250 mL',{exact:true}).waitFor();assert.equal(await historyDay(today).count(),0);
   await btn('Latest 7 days').tap();await historyDay(today).getByText('300 mL',{exact:true}).waitFor();await historyDay(today).getByText('9h 0m',{exact:true}).waitFor();
   await historyDay('2026-12-22').getByText('150 mL',{exact:true}).waitFor();assert.equal(await historyDay('2026-12-22').getByText('Not logged',{exact:true}).count(),1);
   assert.equal(await history.getByTestId('care-week-water-total').innerText(),'450 mL');assert.equal(await history.getByTestId('care-week-sleep-total').innerText(),'9h 0m');
   assert.equal(await history.getByText('2 of 7 dates',{exact:true}).count(),1);assert.equal(await history.getByText('1 of 7 dates',{exact:true}).count(),1);
   const colors=await historyDay(today).evaluate(el=>Array.from(el.querySelectorAll('div')).map(e=>getComputedStyle(e).backgroundColor));
   assert(colors.includes('rgb(224, 234, 241)')&&colors.includes('rgb(220, 238, 230)'));
   const contrast=(f,b)=>{const lum=x=>x.match(/\d+/g).slice(0,3).map(Number).map(n=>n/255).map(n=>n<=0.04045?n/12.92:((n+0.055)/1.055)**2.4).reduce((a,n,i)=>a+n*[0.2126,0.7152,0.0722][i],0);const l=[lum(f),lum(b)].sort((a,b)=>b-a);return (l[0]+0.05)/(l[1]+0.05);};
   for(const metric of ['300 mL','9h 0m']){const paint=await historyDay(today).getByText(metric,{exact:true}).evaluate(el=>({ink:getComputedStyle(el).color,surface:getComputedStyle(el.parentElement).backgroundColor}));assert(contrast(paint.ink,paint.surface)>=4.5);}
   const rowBounds=await historyDay(today).boundingBox();assert(rowBounds&&rowBounds.height>=44&&rowBounds.width>=44&&rowBounds.x>=0&&rowBounds.x+rowBounds.width<=w);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await history.getByTestId('care-history-range').evaluate(el=>el.scrollIntoView({block:'center'}));
   await page.screenshot({path:out+'/care-history-'+w+'.png'});
   await btn('Earlier 7 days').tap();await historyDay('2026-12-15').getByText('250 mL',{exact:true}).waitFor();assert.equal(await history.getByTestId('care-week-water-total').innerText(),'250 mL');assert.equal(await history.getByTestId('care-week-sleep-total').innerText(),'Not logged');assert.equal(await history.getByTestId('care-week-meal-total').innerText(),'1 saved · 1 of 7 dates');
   await btn('Newer 7 days').tap();await historyDay(today).getByText('9h 0m',{exact:true}).waitFor();await openDay(today);
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),beforeHistory,'History browsing leaves all records byte-exact');
   const real=JSON.parse(beforeHistory);
   assert.equal(real.entries.length,5);assert.deepEqual(real.entries.find(e=>e.kind==='meal'),{id:real.entries.find(e=>e.kind==='meal').id,kind:'meal',meal:'dinner',day:'2026-12-15',time:'18:25',zone,at:'2026-12-15T13:25:00.000Z',recordedAt:real.entries.find(e=>e.kind==='meal').recordedAt});assert.equal(real.entries.find(e=>e.kind==='water').at,today+'T10:00:00.000Z');
   assert(real.entries.every(e=>e.zone===zone));assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(B)),other);
   if(process.env.LIFEQUEST_QA_SHOTS)await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/care-'+w+'.png'});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await btn('Health log').tap();await btn('Home').tap();await btn('Settings').tap();await btn('Your data & privacy').tap();
   await page.getByRole('checkbox',{name:'Health and daily care records',exact:true}).tap();await btn('Prepare export').tap();
   await page.getByTestId('account-archive-review').waitFor();const download=page.waitForEvent('download');await btn('Save export file').tap();
   const file=JSON.parse(await fs.readFile(await (await download).path(),'utf8')),health=file.sections.find(s=>s.id==='device-health');
   assert.deepEqual(JSON.parse(health.device.find(d=>d.key===key(A)).value),real);assert(!JSON.stringify(file).includes('b-water'));
   await btn('Settings').tap();await btn('Sign out').tap();await page.getByRole('heading',{name:'Sign in',exact:true}).waitFor();
   await field('Email').fill(session(B).user.email);await page.getByLabel('Password',{exact:true}).fill('test-only');await btn('Sign in').tap();
   await page.getByText('Lina',{exact:true}).waitFor();await open();await water.getByText('777 mL',{exact:true}).waitFor();await sleep.getByText('Not logged',{exact:true}).waitFor();await page.getByTestId('meal-total').getByText('Not logged',{exact:true}).waitFor();
   await openHistory();assert.equal(await history.getByTestId('care-week-water-total').innerText(),'777 mL');assert.equal(await history.getByTestId('care-week-sleep-total').innerText(),'Not logged');assert.equal(await history.getByText('450 mL',{exact:true}).count(),0);await openDay(today);
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),JSON.stringify(real));
   // A malformed owned store is left untouched and cannot be replaced by an empty log.
   await page.evaluate(k=>localStorage.setItem(k,'{unreadable-care'),key(B));await page.reload();
   await page.getByText(/Daily care records could not load/).waitFor();
   assert.equal(await page.getByRole('button',{name:'Record water',exact:true}).count(),0);assert.equal(await historyTab.count(),0);
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(B)),'{unreadable-care');
   assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
   console.log(w+'px Daily care: actual water rounds, overnight sleep, overlap, future, edit/remove, 7-day history exact totals/earlier range/unknown/byte-exact browsing, reload, private export, account switch and damaged data PASS');
  }finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
