const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-protected-shots';
fs.mkdirSync(out,{recursive:true});
const today='2026-12-23',A='00000000-0000-4000-8000-000000000071',B='00000000-0000-4000-8000-000000000072',key=id=>'@lifequest/protected-time/v1/'+id;
const user={id:A,aud:'authenticated',role:'authenticated',email:'time-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
const fixture={access_token:'offline-test-only',refresh_token:'fixture-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const [w,h] of [[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':'Asia/Karachi'});
  try{
   const page=await ctx.newPage(),errors=[],writes=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.clock.install({time:new Date(today+'T16:00:00+05:00')});
   await page.addInitScript(({fixture,otherKey,today})=>{
    if(localStorage.getItem('protected-fixture'))return;
    localStorage.setItem('protected-fixture','yes');localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(fixture));
    localStorage.setItem(otherKey,JSON.stringify({version:1,entries:[{id:'other-private',kind:'rest',title:'Other account private',day:today,time:'16:00',minutes:120}]}));
   },{fixture,otherKey:key(B),today});
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user;
    if(u.pathname.endsWith('/rest/v1/profiles'))data={display_name:'Nora',gender:'unset',timezone:'Asia/Karachi',onboarded_at:today+'T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:20,coins:5,trust:20,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.endsWith('/rest/v1/tasks'))data=[{id:'fictional-task',title:'Review lecture',kind:'one_off',effort:2,important:false,schedule_time:null,duration_min:15}];
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+today)data=[{id:'fictional-occurrence',task_id:'fictional-task',occurrence_date:today,status:'pending',xp_awarded:0,coins_awarded:0,scheduled_at:null}];
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')?.startsWith('gt.'))data=[{id:'tomorrow-occurrence',task_id:'tomorrow-task',occurrence_date:'2026-12-24',status:'pending',xp_awarded:0,coins_awarded:0,scheduled_at:null}];
    if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('id')?.includes('tomorrow-task'))data.push({id:'tomorrow-task',title:'Prepare tomorrow’s lesson',kind:'one_off',effort:2,important:false,schedule_time:null,duration_min:25});
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),req=route.request().postDataJSON();data={};
     if(action==='log_owned_event')data={client_event_id:req.p_client_event_id,logged:true};
     if(/complete_occurrence|create_task|create_reviewed_task|create_chat_task_batch|move_task|move_reviewed_one_off_task|x_rewards_action/.test(action))writes.push(action);
    }
    return route.fulfill({status:200,headers,json:data});
   });
   const btn=name=>page.getByRole('button',{name,exact:true});
   const field=name=>page.getByRole('textbox',{name,exact:true});
   await page.goto(site+'#/agenda');await page.getByRole('checkbox',{name:/Review lecture/}).waitFor();
   await btn('Plan or rest').tap();await btn('Manage protected time').tap();
   const screen=page.getByTestId('protected-time-screen');await screen.waitFor();
   assert.equal(await page.getByText('Other account private',{exact:true}).count(),0);
   const header=screen.getByTestId('blue-hour-screen-header');
   const backBox=await header.getByRole('button',{name:'Agenda',exact:true}).boundingBox(),addBox=await screen.getByTestId('protected-list-dock').getByRole('button',{name:'Add window',exact:true}).boundingBox();
   assert.ok(backBox.height>=44&&addBox.height>=44&&addBox.width>=44&&addBox.y+addBox.height<=h,'Return and full-width Add remain reachable at narrow widths: '+JSON.stringify({backBox,addBox,h}));
   const beforeDraft=await page.evaluate(k=>localStorage.getItem(k),key(A));
   await btn('Add window').tap();await field('Window name').fill('Discard me');
   await btn('Agenda').tap();await btn('Discard and leave').tap();await page.getByRole('checkbox',{name:/Review lecture/}).waitFor();
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),beforeDraft,'Leaving a new unsaved draft writes nothing');
   await btn('Plan or rest').tap();await btn('Manage protected time').tap();await screen.waitFor();
   await btn('Add window').tap();
   await screen.getByRole('radio',{name:'Meal break',exact:true}).tap();
   assert.equal(await screen.getByRole('radio',{name:'Meal break',exact:true}).evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(220, 238, 230)','Selected care category is sage');
   const dock=screen.getByTestId('protected-editor-dock'),save=btn('Save window');
   assert.equal(await screen.getByText('Make room for life',{exact:true}).count(),0,'Editor has one purpose, not the browsing header');
   assert.equal(await screen.getByText('No protected windows yet',{exact:true}).count(),0);
   const saveBefore=await save.boundingBox();assert.ok(saveBefore.height>=44&&saveBefore.width>=44&&saveBefore.y+saveBefore.height<=h,'Save remains visible at real phone width');
   assert.equal(await dock.getByRole('button',{name:'Save window',exact:true}).count(),1);
   const studyChoice=screen.getByRole('radio',{name:'Class / university',exact:true});
   await studyChoice.tap();assert.equal(await studyChoice.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(224, 234, 241)','Selected fixed commitment is blue');await screen.getByRole('radio',{name:'Meal break',exact:true}).tap();
   await field('Window name').fill('Unsaved draft');await btn('Agenda').tap();await screen.getByText('Leave this window without saving?',{exact:true}).waitFor();await btn('Keep editing').tap();assert.equal(await field('Window name').inputValue(),'Unsaved draft');
   await page.clock.runFor(300);await page.screenshot({path:out+'/protected-editor-'+w+'.png'});
   await field('Window name').fill('Tea and rest');await field('Window start').fill('25:00');await field('Window minutes').fill('55');
   await btn('Save window').tap();await page.getByText(/Enter a valid date/).waitFor();
   const saveAfter=await save.boundingBox();assert.ok(saveAfter.y+saveAfter.height<=h&&saveAfter.height>=44,'Error and scrolled form keep Save reachable');
   await field('Window start').fill('16:05');assert.equal(await page.getByText(/Enter a valid date/).count(),0,'Field correction clears obsolete validation');await page.clock.runFor(300);await page.screenshot({path:out+'/protected-clock-'+w+'.png'});await btn('Save window').tap();
   await page.getByText('Tea and rest',{exact:true}).waitFor();await page.getByText('16:05 – 17:00 · 55 min',{exact:true}).waitFor();
   assert.equal(await screen.getByTestId('protected-time-editor').count(),0);
   const row=screen.locator('[data-testid^="protected-window-"]').filter({hasText:'Tea and rest'});assert.equal(await row.getByText('Meal break',{exact:true}).evaluate(e=>getComputedStyle(e.parentElement).backgroundColor),'rgb(220, 238, 230)');
   await page.clock.runFor(300);await page.screenshot({path:out+'/protected-'+w+'.png'});
   await btn('Agenda').tap();await btn('Plan or rest').tap();await btn('Suggest work for 25 minutes').tap();
   await page.getByText('Time is set aside for Tea and rest. Keep the gap free.',{exact:true}).waitFor();
   await btn('Plan the rest of today').tap();await page.getByTestId('agenda-day-preview').getByText(/Tea and rest/).waitFor();
   await page.getByRole('tab',{name:'Timeline',exact:true}).tap();
   const entry=page.getByRole('button',{name:'Open Tea and rest · Protected · Meal break',exact:true});
   await entry.waitFor();assert.equal(await page.getByRole('checkbox',{name:/Tea and rest/}).count(),0,'No reward-bearing mark control');
   await page.evaluate(()=>location.hash='#/chat');await btn('I have 25 minutes free').tap();await btn('Suggest a task').tap();
   await page.getByText('You’ve set aside time for “Tea and rest”. Nothing else fits around it right now.',{exact:true}).waitFor();
   await page.evaluate(()=>location.hash='#/agenda');await page.getByRole('tab',{name:'Timeline',exact:true}).tap();await entry.tap();
   await field('Window start').fill('18:00');await btn('Save window').tap();
   await page.getByText('18:00 – 18:55 · 55 min',{exact:true}).waitFor();
   await page.reload();await page.getByText('18:00 – 18:55 · 55 min',{exact:true}).waitFor();
   // A second independent window changes the exact reviewed row. Keep its bytes;
   // after explicit reload, an old editor cannot overwrite the fresh change.
   if(w===390){
    await btn('Edit Tea and rest').tap();await field('Window start').fill('19:00');
    await ctx.route(site+'protected-peer-qa.html',r=>r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Protected time peer</title>'}));
    const peer=await ctx.newPage();await peer.goto(site+'protected-peer-qa.html');
    await peer.evaluate(k=>{const v=JSON.parse(localStorage.getItem(k));v.entries[0].minutes=60;localStorage.setItem(k,JSON.stringify(v));},key(A));
    await page.getByText('Protected time changed in another window. Reload before making changes.',{exact:true}).waitFor();
    await btn('Retry').tap();await field('Window start').waitFor();await btn('Save window').tap();
    await page.getByText('This saved window changed. Cancel, then reopen it before editing.',{exact:true}).waitFor();
    let rows=JSON.parse(await page.evaluate(k=>localStorage.getItem(k),key(A))).entries;assert.equal(rows[0].minutes,60);assert.equal(rows[0].time,'18:00');
    await btn('Cancel').tap();await btn('Edit Tea and rest').tap();await field('Window minutes').fill('55');await btn('Save window').tap();await page.getByText('18:00 – 18:55 · 55 min',{exact:true}).waitFor();
    await peer.close();
   }
   await btn('Agenda').tap();await btn('Plan or rest').tap();await btn('Suggest work for 25 minutes').tap();
   await page.getByText('Review lecture · about 15 min',{exact:true}).waitFor();
   // An exact saved-task offer is intentionally focused. Leave the transient
   // suggestion before using the ordinary protected-time management route.
   assert.equal(await btn('Manage protected time').count(),0);
   await btn('Open saved task').waitFor();
   await btn('Clear suggestion').tap();
   await btn('Manage protected time').tap();await btn('Remove Tea and rest').tap();
   assert.equal(await btn('Add window').count(),0,'Unrelated creation stays out of removal review');
   await btn('Keep window').tap();assert.equal(await page.getByText('Tea and rest',{exact:true}).count(),1);
   await btn('Remove Tea and rest').tap();
   if(w===430){
    // Even if no cross-window event arrives, compare-and-set must refuse
    // a storage update between opening a review and confirming removal.
    await page.evaluate(k=>{const v=JSON.parse(localStorage.getItem(k));v.entries[0].title='Changed tea';localStorage.setItem(k,JSON.stringify(v));},key(A));
    await btn('Confirm remove window').tap();await page.getByText('Protected time changed. Reload before editing; no saved windows were overwritten.',{exact:true}).waitFor();
    assert.equal(JSON.parse(await page.evaluate(k=>localStorage.getItem(k),key(A))).entries[0].title,'Changed tea');
    await btn('Retry').tap();await btn('Confirm remove window').tap();await page.getByText('That window changed. Nothing was removed. Open a new removal review.',{exact:true}).waitFor();
    await btn('Remove Changed tea').tap();
   }
   await btn('Confirm remove window').tap();await page.getByText('No protected windows yet',{exact:true}).waitFor();
   await btn('Add window').tap();
   await screen.getByRole('radio',{name:'Meal break',exact:true}).tap();
   await screen.getByRole('radio',{name:'Weekdays',exact:true}).tap();
   assert.equal(await screen.getByRole('checkbox',{name:'Repeat Monday',exact:true}).getAttribute('aria-checked'),'true');
   assert.equal(await screen.getByRole('checkbox',{name:'Repeat Sunday',exact:true}).getAttribute('aria-checked'),'false');
   await field('Window name').fill('Dinner break');await field('Window start').fill('18:30');await field('Window minutes').fill('30');await btn('Save window').tap();
   await page.getByText('Dinner break',{exact:true}).waitFor();
   await btn('Agenda').tap();await page.getByRole('tab',{name:'Timeline',exact:true}).tap();
   const recurring=page.getByRole('button',{name:'Open Dinner break · Protected · Meal break',exact:true});
   await recurring.first().waitFor();assert.equal(await recurring.count(),5);
   await recurring.first().tap();await btn('Cancel').tap();await btn('Remove Dinner break').tap();await btn('Confirm remove window').tap();
   await page.getByText('No protected windows yet',{exact:true}).waitFor();
   await btn('Add window').tap();await screen.getByRole('radio',{name:'Water break',exact:true}).tap();
   await field('Window name').fill('Water window');await field('Window start').fill('19:00');await field('Window minutes').fill('5');
   const reminder=screen.getByRole('checkbox',{name:'Remind me when this window starts',exact:true});
   assert.equal(await reminder.getAttribute('aria-checked'),'false');await reminder.tap();await btn('Save window').tap();
   await page.getByText('19:00 – 19:05 · 5 min · Phone alert requested',{exact:true}).waitFor();
   await page.getByText('Phone alerts require the installed mobile app. Your protected window is saved.',{exact:true}).waitFor();
   assert.equal(JSON.parse(await page.evaluate(k=>localStorage.getItem(k),key(A))).entries[0].reminderEnabled,true);
   await page.reload();await btn('Edit Water window').tap();assert.equal(await reminder.getAttribute('aria-checked'),'true');await reminder.tap();await btn('Save window').tap();
   await page.getByText('19:00 – 19:05 · 5 min',{exact:true}).waitFor();
   assert.equal(JSON.parse(await page.evaluate(k=>localStorage.getItem(k),key(A))).entries[0].reminderEnabled,undefined);
   await btn('Remove Water window').tap();await btn('Confirm remove window').tap();await page.getByText('No protected windows yet',{exact:true}).waitFor();
   // The typed request must use the same protected-window editor, never
   // a task/reward draft or silent write. Dates follow the profile zone.
   const savedRows=async()=>JSON.parse(await page.evaluate(k=>localStorage.getItem(k),key(A))).entries;
   await page.evaluate(()=>location.hash='#/chat');
   const send=async(message)=>{await field('Message X').fill(message);await btn('Send message').tap();};
   await send('Remind me to eat lunch at 1');
   await page.getByText(/Try an exact day and time/).waitFor();
   assert.deepEqual(await savedRows(),[]);
   await send('Remind me to eat lunch on Thursday at 1pm for half an hour');
   await page.getByRole('heading',{name:'Review personal time',exact:true}).waitFor();
   assert.equal(await field('Window name').inputValue(),'Lunch');
   assert.equal(await field('Window date').inputValue(),'2026-12-24');
   assert.equal(await field('Window start').inputValue(),'13:00');
   assert.equal(await field('Window minutes').inputValue(),'30');
   assert.equal(await reminder.getAttribute('aria-checked'),'true');
   assert.deepEqual(await savedRows(),[]);
   await btn('Cancel').tap();await screen.getByRole('button',{name:'Chat',exact:true}).tap();
   await send('Protect time for rest today');
   await page.getByRole('heading',{name:'Review personal time',exact:true}).waitFor();
   assert.equal(await field('Window start').inputValue(),'');assert.equal(await field('Window minutes').inputValue(),'');
   assert.equal(await reminder.count(),0);
   await btn('Cancel').tap();await screen.getByRole('button',{name:'Chat',exact:true}).tap();
   await send('Protect time for water tomorrow at 15:00 for 10 min');
   await page.getByRole('heading',{name:'Review personal time',exact:true}).waitFor();
   assert.equal(await reminder.getAttribute('aria-checked'),'false');
   await page.clock.runFor(300);await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector('[data-testid="lifequest-route-stage"]')).opacity)>=.99);await btn('Save window').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/protected-chat-'+w+'.png'});
   await btn('Save window').tap();await page.getByText('15:00 – 15:10 · 10 min',{exact:true}).waitFor();
   const saved=await savedRows();assert.equal(saved.length,1);assert.equal(saved[0].kind,'hydration');assert.equal(saved[0].day,'2026-12-24');assert.equal(saved[0].reminderEnabled,undefined);
   await btn('Remove Water break').tap();await btn('Confirm remove window').tap();await page.getByText('No protected windows yet',{exact:true}).waitFor();
   await screen.getByRole('button',{name:'Chat',exact:true}).tap();
   await send('Protect time for university weekdays at 09:00 for 360 min');
   await page.getByRole('heading',{name:'Review personal time',exact:true}).waitFor();
   assert.equal(await screen.getByRole('radio',{name:'Class / university',exact:true}).getAttribute('aria-checked'),'true');
   assert.equal(await screen.getByRole('radio',{name:'Weekdays',exact:true}).getAttribute('aria-checked'),'true');
   await page.screenshot({path:out+'/protected-university-'+w+'.png'});
   assert.equal(await field('Window name').inputValue(),'University');assert.equal(await field('Window minutes').inputValue(),'360');assert.equal(await reminder.count(),0);
   await btn('Save window').tap();await page.getByText('University',{exact:true}).waitFor();
   const university=(await savedRows())[0];assert.equal(university.kind,'class');assert.deepEqual(university.days,[1,2,3,4,5]);assert.equal(university.reminderEnabled,undefined);
   await screen.getByRole('button',{name:'Chat',exact:true}).tap();
   await send("What's on my plate this week?");
   const week=page.getByTestId('weekly-life-overview');await week.waitFor();
   assert.equal(await week.locator('[data-testid^="week-day-"]').count(),7);
   const first=week.getByTestId('week-day-2026-12-23'),tomorrow=week.getByTestId('week-day-2026-12-24');
   await first.getByText('1 open task · 0 checked',{exact:true}).waitFor();
   await first.getByRole('button',{name:'Details for 23 Dec 2026',exact:true}).tap();
   await first.getByText('09:00 · University',{exact:true}).waitFor();
   await first.getByText('No time chosen · Review lecture',{exact:true}).waitFor();
   await tomorrow.getByText('0 study blocks · 0 min left · 1 protected · 0 deadlines',{exact:true}).waitFor();
   await week.getByTestId('week-day-2026-12-26').getByText('No saved entries',{exact:true}).waitFor();
   assert.equal(await week.getByText('Other account private',{exact:true}).count(),0);
   assert.deepEqual(await savedRows(),[university]);
   await first.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/weekly-life-overview-'+w+'.png'});
   await send("What do I have tomorrow?");
   const overview=page.getByTestId('dated-life-overview');await overview.getByRole('heading',{name:'Your plan for 24 Dec 2026',exact:true}).waitFor();
   assert.equal(await overview.locator('[data-testid^="week-day-"]').count(),1);
   await overview.getByText('09:00 · University',{exact:true}).waitFor();
   await overview.getByText('No time chosen · Prepare tomorrow’s lesson',{exact:true}).waitFor();
   assert.equal(await overview.getByText('No time chosen · Review lecture',{exact:true}).count(),0);
   assert.equal(await overview.getByText('Other account private',{exact:true}).count(),0);
   await overview.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/dated-life-overview-'+w+'.png'});
   await send('What do I have on Saturday?');await overview.getByRole('heading',{name:'Your plan for 26 Dec 2026',exact:true}).waitFor();await overview.getByText('No saved entries',{exact:true}).waitFor();
   await send('What should I do on 2026-12-30?');await page.getByText(/beyond my seven-day planning suggestions/).waitFor();assert.equal(await overview.count(),0);
   await send('What do I have next Friday?');await page.getByText(/Which exact date do you mean/).waitFor();assert.equal(await overview.count(),0);
   await send('Show my schedule on 2026-12-24');await overview.getByRole('heading',{name:'Your plan for 24 Dec 2026',exact:true}).waitFor();
   await btn('Open Agenda timeline').tap();await page.getByTestId('agenda-timeline').getByRole('heading',{name:'Agenda for 24 Dec 2026',exact:true}).waitFor();
   await page.getByRole('button',{name:'Open University · Protected · Class / university',exact:true}).waitFor();
   assert.equal(await page.getByRole('button',{name:/Open Review lecture/}).count(),0);
   await page.evaluate(()=>location.hash='#/protected');
   await screen.waitFor();
   await btn('Remove University').tap();await btn('Confirm remove window').tap();await page.getByText('No protected windows yet',{exact:true}).waitFor();
   if(w===430){
    await page.evaluate(()=>location.hash='#/chat');
    await send('Protect time for rest today at 20:00 for 10 min');
    await page.getByRole('heading',{name:'Review personal time',exact:true}).waitFor();
    await page.clock.setSystemTime(new Date('2026-12-24T00:01:00+05:00'));
    await btn('Save window').tap();
    await page.getByText('Your profile date or timezone changed. Return to chat and open a fresh review.',{exact:true}).waitFor();
    assert.deepEqual(await savedRows(),[]);
   }
   assert.deepEqual(JSON.parse(await page.evaluate(k=>localStorage.getItem(k),key(A))).entries,[]);
   assert.equal(JSON.parse(await page.evaluate(k=>localStorage.getItem(k),key(B))).entries[0].title,'Other account private');
   assert.deepEqual(writes,[],'No task/reward mutation allowed for personal windows');
   assert.deepEqual(errors,[]);
   console.log(w+'px protected time: actual create, invalid time, Agenda and X conflict, timeline edit, reload, explicit removal, cross-window stale edit protection and no task/reward writes PASS');
  }finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
