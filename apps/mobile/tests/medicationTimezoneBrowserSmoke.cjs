const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/';
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-medzone-shots';
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true,channel:process.env.LIFEQUEST_QA_BROWSER_CHANNEL||undefined});
 try{
 for(const [width,height] of [[320,700],[390,844],[430,900]]){
  const context=await browser.newContext({viewport:{width,height},timezoneId:'America/Los_Angeles',locale:'en-GB',isMobile:true,hasTouch:true});
  try{
   const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
   const user={id:'00000000-0000-4000-8000-000000000001',aud:'authenticated',role:'authenticated',email:'medication-test@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-22T00:00:00Z'};
   const fixture={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
   const key='@lifequest/medications/v1/'+user.id,otherKey='@lifequest/medications/v1/another-account';
   let profile={display_name:'Test',gender:'unset',timezone:'Asia/Karachi',onboarded_at:'2026-12-22T00:00:00Z',prayer_location:null,intensity:2,quiet_hours_start:null,quiet_hours_end:null,nags_enabled:false};
   const previous={id:'old',reminderId:'legacy',scheduledDate:'2026-12-22',scheduledTime:'05:00',outcome:'not_sure',recordedAt:'2026-12-22T00:05:00Z',correctionOf:null};
   const legacy={version:1,reminders:[{name:'Sample reminder',dose:'as written',unit:'sample unit',instructions:'',source:'Sample label',times:['05:00','09:00'],startDate:'2026-12-22',endDate:null,id:'legacy',active:true,createdAt:'2026-12-22T00:00:00Z'}],records:[previous]};
   legacy.reminders.push({...legacy.reminders[0],id:'paused',name:'Paused sample',active:false},{...legacy.reminders[0],id:'ended',name:'Ended sample',endDate:'2026-12-22'});
   await page.clock.install({time:new Date('2026-12-23T00:30:00Z')});
   await page.addInitScript(({fixture,key,otherKey,legacy})=>{
     if(location.hostname!=='127.0.0.1')return;
     localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(fixture));
     if(!localStorage.getItem(key)){localStorage.setItem(key,JSON.stringify(legacy));localStorage.setItem(otherKey,'unchanged');}
   },{fixture,key,otherKey,legacy});
   let unexpectedWrites=[];
   await context.route('https://lifequest-demo.invalid/**',async route=>{
     const u=new URL(route.request().url()), method=route.request().method();
     const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
     if(method==='OPTIONS')return route.fulfill({status:200,headers});
     let data=[];
     if(u.pathname==='/auth/v1/user')data=user;
     if(u.pathname.endsWith('/rest/v1/profiles'))data=profile;
     if(u.pathname.endsWith('/rest/v1/user_state'))data={level:1,xp_total:0,coins:0,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
     if(u.pathname.includes('/rpc/')){
       const action=u.pathname.split('/').at(-1);
       if(/complete|uncomplete|mark_|reward|purchase/.test(action)&&action!=='x_rewards_action')unexpectedWrites.push(action);
       if(action==='x_rewards_action'&&route.request().postDataJSON()?.p_action!=='view')unexpectedWrites.push(action);
       data={};
     }else if(u.pathname.includes('/rest/v1/')&&method!=='GET')unexpectedWrites.push(u.pathname);
     await route.fulfill({json:data,headers,status:200});
   });
   const btn=name=>page.getByRole('button',{name,exact:true});
   const input=name=>page.getByRole('textbox',{name,exact:true});
   const read=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
   await page.goto(site+'#/medications');
   await page.getByText('Schedule timezone: Asia/Karachi · 2026-12-23',{exact:true}).waitFor();
   const summary=page.getByTestId('medication-slot-summary');
   const statuses=page.getByTestId('medication-slot-status');
   const color=async(el)=>el.evaluate(node=>getComputedStyle(node).backgroundColor);
   const checkSummary=async(saved,empty)=>{await summary.waitFor();assert.deepEqual(await summary.getByText(/^[0-9]+$/).allTextContents(),[String(saved),String(empty)]);};
   await checkSummary(0,2);
   assert.equal(await color(statuses.first()),'rgb(233, 225, 239)');
   for(const label of ['Taken','Skipped','Snoozed','Not sure']){
    const action=btn(label+': Sample reminder at 05:00');const rect=await action.boundingBox();assert(rect&&rect.width>=44&&rect.height>=43.999,'Outcome control needs a 44px target');
   }
   await page.screenshot({path:out+'/'+width+'-today-initial.png'});
   const pinned=await read();assert.equal(pinned.reminders[0].timeZone,'Asia/Karachi');assert.deepEqual(pinned.records,[previous]);
   // Simulate a later, separately confirmed profile change, not a medication edit.
   profile={...profile,timezone:'America/Los_Angeles'};
   await page.reload();
   await page.getByText('Schedule timezone: Asia/Karachi · 2026-12-23',{exact:true}).waitFor();
   await btn('Snoozed: Sample reminder at 05:00').waitFor();
   assert.equal(await btn('Snoozed: Sample reminder at 09:00').count(),0);
   await btn('Not sure: Sample reminder at 05:00').tap();
   await page.getByText('05:00 · Not sure',{exact:true}).waitFor();
   await checkSummary(1,1);
   assert.equal(await color(statuses.first()),'rgb(247, 228, 186)');
   assert.equal(await btn('Not sure: Sample reminder at 05:00').getAttribute('aria-pressed'),'true');
   await page.screenshot({path:out+'/'+width+'-today-recorded.png'});
   const recorded=await read();assert.equal(recorded.records.at(-1).scheduledDate,'2026-12-23');assert.deepEqual(recorded.records[0],previous);
   await btn('Taken: Sample reminder at 05:00').tap();
   await page.getByText('05:00 · Taken · corrected',{exact:true}).waitFor();
   assert.equal(await color(statuses.first()),'rgb(220, 235, 220)');
   assert.equal((await read()).records.at(-1).correctionOf,recorded.records.at(-1).id);
   const justCorrected=await read();await btn('Taken: Sample reminder at 05:00').tap();assert.deepEqual(await read(),justCorrected);
   await page.reload();await page.getByText('05:00 · Taken · corrected',{exact:true}).waitFor();
   assert.equal(await color(statuses.first()),'rgb(220, 235, 220)');
   await page.getByRole('tab',{name:'Saved schedules',exact:true}).tap();
   const filter=name=>page.getByRole('tab',{name,exact:true});
   await filter('Paused & ended').tap();assert.equal(await page.getByTestId('medication-schedule-status').count(),2);
   await page.getByText('Paused sample · Paused',{exact:true}).waitFor();await page.getByText('Ended sample · Ended',{exact:true}).waitFor();
   assert.equal(await page.getByText('Sample reminder · Active',{exact:true}).count(),0);await page.screenshot({path:out+'/'+width+'-schedules-filtered.png'});
   await filter('Active & future').tap();await page.getByText('Sample reminder · Active',{exact:true}).waitFor();assert.equal(await page.getByTestId('medication-schedule-status').count(),1);
   assert.equal(await filter('Active & future').getAttribute('aria-selected'),'true');
   await filter('All').tap();assert.equal(await page.getByTestId('medication-schedule-status').count(),3);
   assert.deepEqual(await read(),justCorrected);
   // Actual pause/resume changes only the chosen fictional schedule, never
   // the recorded history. The currently selected list follows the change.
   await filter('Active & future').tap();await btn('Pause reminder: Sample reminder').tap();
   await page.getByText('No reminders match this filter.',{exact:true}).waitFor();
   assert.deepEqual((await read()).records,justCorrected.records);
   await filter('Paused & ended').tap();await page.getByText('Sample reminder · Paused',{exact:true}).waitFor();
   assert.equal(await page.getByTestId('medication-schedule-status').count(),3);
   await btn('Resume reminder: Sample reminder').tap();
   await page.getByText('Sample reminder · Paused',{exact:true}).waitFor({state:'hidden'});
   await filter('Active & future').tap();await page.getByText('Sample reminder · Active',{exact:true}).waitFor();
   assert.deepEqual(await read(),justCorrected);
   // A newly saved future reminder must not remain hidden by the inactive filter.
   await filter('Paused & ended').tap();
   await page.getByRole('tab',{name:'Correction history',exact:true}).tap();
   await btn('Review Sample reminder on 2026-12-22 at 05:00').tap();
   await page.getByText('Original schedule timezone: Asia/Karachi',{exact:true}).waitFor();
   assert.equal(await btn('Snoozed: Sample reminder at 05:00').count(),0);
   await btn('Show today’s reminders').tap();
   await btn('Add reminder').tap();
   await btn('Reminder timezone and optional notes').tap();
   assert.equal(await input('Medication reminder timezone').inputValue(),'America/Los_Angeles');
   await input('Medication name').fill('Clock change sample');
   await input('Dose as written').fill('as written');
   await input('Dose unit').fill('sample unit');
   await input('Medication reminder time').fill('02:30');
   await input('Medication instruction source').fill('Sample label');
   await input('Medication start date').fill('2027-03-07');
   await input('Medication reminder timezone').fill('Not/A-Zone');
   await btn('Save reminder').tap();
   await page.getByText(/Enter a valid timezone/).waitFor();
   await input('Medication reminder timezone').fill('America/Los_Angeles');
   await btn('Save reminder').tap();
   await page.getByText('Clock change sample · Scheduled',{exact:true}).waitFor();
   assert.equal((await read()).reminders.find(r=>r.name==='Clock change sample').timeZone,'America/Los_Angeles');
   await page.clock.setSystemTime(new Date('2027-03-07T12:00:00Z'));
   await page.reload();
   await page.getByRole('heading',{name:'Reminder coverage needs review',exact:true}).waitFor();
   await page.getByText('Clock change sample · 2027-03-14 02:30 · America/Los_Angeles',{exact:true}).waitFor();
   assert.equal(await page.evaluate(key=>localStorage.getItem(key),otherKey),'unchanged');
   assert.deepEqual(unexpectedWrites,[]);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   assert.deepEqual(errors,[]);
   await page.screenshot({path:out+'/'+width+'-medication-timezones.png'});
   console.log(width+'px: legacy pin, profile calendar, exact entry counts, meaningful status colors, correction/persistence, schedule filters, historical slot, invalid zone, DST gap, isolation passed');
  }finally{await context.close();}
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
