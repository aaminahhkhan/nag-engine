const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-protected-shots';
fs.mkdirSync(out,{recursive:true});
const today='2026-12-23',A='00000000-0000-4000-8000-000000000071',B='00000000-0000-4000-8000-000000000072',key=id=>'@lifequest/protected-time/v1/'+id;
const user={id:A,aud:'authenticated',role:'authenticated',email:'time-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
const university={id:'weekly-class',kind:'class',title:'University',day:today,time:'09:00',minutes:360,days:[1,2,3,4,5]};
const projectKey='@lifequest/project-cards/v1/'+A,project=[{id:'weekly-project',title:'Practice course',kind:'project',dueDate:'2026-12-25',nextStep:'Read',progress:[],studyPlan:{targetMinutes:20,sessions:[{id:'unlinked',day:today,topic:'Unlinked practice',minutes:20,complete:false,onAgenda:false}]}}];
const fixture={access_token:'offline-test-only',refresh_token:'fixture-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const [w,h] of [[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference',timezoneId:w===430?'UTC':'Asia/Karachi'});
  const page=await ctx.newPage(),errors=[],writes=[];
  try{
   page.on('pageerror',e=>errors.push(e.message));
   await page.clock.install({time:new Date(today+'T16:00:00+05:00')});
   await page.addInitScript(({fixture,otherKey,today,ownerKey,university,projectKey,project})=>{
    if(localStorage.getItem('protected-fixture'))return;
    localStorage.setItem('protected-fixture','yes');localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(fixture));
    localStorage.setItem(ownerKey,JSON.stringify({version:1,entries:[university]}));localStorage.setItem(projectKey,JSON.stringify(project));
    localStorage.setItem(otherKey,JSON.stringify({version:1,entries:[{id:'other-private',kind:'rest',title:'Other account private',day:today,time:'16:00',minutes:120}]}));
   },{fixture,otherKey:key(B),today,ownerKey:key(A),university,projectKey,project});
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
   const send=async text=>{await field('Message X').fill(text);await btn('Send message').tap();};
   const savedRows=async()=>JSON.parse(await page.evaluate(k=>localStorage.getItem(k),key(A))).entries;
   await page.goto(site+'#/agenda');await page.getByRole('checkbox',{name:/Review lecture/}).waitFor();
   await page.evaluate(()=>location.hash='#/chat');await field('Message X').waitFor();
   await send('Wrap up my day');
   const evening=page.getByTestId('daily-review'),nextAction=evening.getByRole('button',{name:'Open tomorrow’s saved Agenda',exact:true});
   await evening.getByRole('radio',{name:'Energy low',exact:true}).tap();
   await evening.getByRole('radio',{name:'Focus Review lecture',exact:true}).tap();
   await evening.getByRole('textbox',{name:'Private check-in note',exact:true}).fill('Leave time for rest');
   await nextAction.scrollIntoViewIfNeeded();assert((await nextAction.boundingBox()).height>=44);
   await evening.getByTestId('evening-carryover').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/evening-tomorrow-'+w+'.png'});
   await nextAction.tap();
   const nextTimeline=page.getByTestId('agenda-timeline');
   await nextTimeline.getByRole('heading',{name:'Agenda for 24 Dec 2026',exact:true}).waitFor();
   await nextTimeline.getByRole('button',{name:/Open Prepare tomorrow’s lesson/}).waitFor();
   await nextTimeline.getByRole('button',{name:/Open University/}).waitFor();
   assert.equal(await nextTimeline.getByRole('button',{name:/Open Review lecture/}).count(),0);
   assert.equal(await nextTimeline.getByRole('checkbox').count(),0);
   assert.equal(await nextTimeline.getByText('Other account private',{exact:true}).count(),0);
   await page.screenshot({path:out+'/evening-tomorrow-timeline-'+w+'.png'});
   await btn('← Chat').tap();await evening.getByRole('heading',{name:'Evening wrap-up',exact:true}).waitFor();
   assert.equal(await evening.getByRole('radio',{name:'Energy low',exact:true}).getAttribute('aria-checked'),'true');
   assert.equal(await evening.getByRole('radio',{name:'Focus Review lecture',exact:true}).getAttribute('aria-checked'),'true');
   assert.equal(await evening.getByRole('textbox',{name:'Private check-in note',exact:true}).inputValue(),'Leave time for rest');
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),'@lifequest/day-reviews/v1/'+A),null);
   assert.deepEqual(await savedRows(),[university]);assert.deepEqual(writes,[]);
   await btn('Close check-in').tap();await btn('Discard changes and close').tap();
   await send("What's on my plate this week?");

   const week=page.getByTestId('weekly-life-overview');await week.waitFor();
   assert.equal(await week.locator('[data-testid^="week-day-"]').count(),7);
   const first=week.getByTestId('week-day-2026-12-23'),tomorrow=week.getByTestId('week-day-2026-12-24');
   await first.getByText('1 open task · 0 checked',{exact:true}).waitFor();
   await first.getByRole('button',{name:'Details for 23 Dec 2026',exact:true}).tap();
   await first.getByText('09:00 · University',{exact:true}).waitFor();
   await first.getByText('No time chosen · Review lecture',{exact:true}).waitFor();
   await first.getByText('No time chosen · Unlinked practice',{exact:true}).waitFor();
   await first.getByText('In Cards only · not linked to Agenda',{exact:true}).waitFor();
   assert.equal(await first.getByTestId('week-entry-personal').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(220, 238, 230)');
   // The only study fixture is an unlinked card-only record. Its
   // new muted information tone is intentionally distinct from linked study
   // blue and from protected-time sage, just as in the optional Timeline.
   assert.equal(await first.getByTestId('week-entry-study').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(233, 225, 239)');
   assert.equal(await week.getByTestId('week-overview-actions').getByText('Open 23 Dec 2026 in Agenda',{exact:true}).count(),1);
   const primary=await week.getByRole('button',{name:'Open Agenda timeline',exact:true}).boundingBox();assert(primary.width>=44&&primary.height>=44);

   await tomorrow.getByText('0 study blocks · 0 min left · 1 protected · 0 deadlines',{exact:true}).waitFor();
   await week.getByTestId('week-day-2026-12-26').getByText('No saved entries',{exact:true}).waitFor();
   assert.equal(await week.getByText('Other account private',{exact:true}).count(),0);
   assert.deepEqual(await savedRows(),[university]);
   await first.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/weekly-life-overview-'+w+'.png'});
   await tomorrow.getByRole('button',{name:'Details for 24 Dec 2026',exact:true}).tap();
   assert.equal(await first.getByRole('button',{name:'Details for 23 Dec 2026',exact:true}).getAttribute('aria-expanded'),'false');
   await week.getByTestId('week-overview-actions').getByText('Open 24 Dec 2026 in Agenda',{exact:true}).waitFor();
   await btn('Open Agenda timeline').tap();const focused=page.getByTestId('agenda-timeline');
   await focused.getByRole('heading',{name:'Agenda for 24 Dec 2026',exact:true}).waitFor();
   assert.equal(await focused.getByRole('button',{name:/Open Review lecture/}).count(),0);
   await focused.getByRole('button',{name:/Open Prepare tomorrow’s lesson/}).waitFor();
   await btn('Show all dates').tap();await focused.getByRole('button',{name:/Open Review lecture/}).waitFor();assert.equal(await focused.getByRole('button',{name:/Open Unlinked practice/}).count(),0);
   await btn('← Chat').tap();await week.getByRole('button',{name:'Details for 24 Dec 2026',exact:true}).waitFor();
   assert.equal(await tomorrow.getByRole('button',{name:'Details for 24 Dec 2026',exact:true}).getAttribute('aria-expanded'),'true');
   assert.deepEqual(JSON.parse(await page.evaluate(k=>localStorage.getItem(k),projectKey)),project,'Recap and exact date route never mutate cards');

   await send("What do I have tomorrow?");
   const overview=page.getByTestId('dated-life-overview');await overview.getByRole('heading',{name:'Your plan for 24 Dec 2026',exact:true}).waitFor();
   assert.equal(await overview.locator('[data-testid^="week-day-"]').count(),1);
   await overview.getByText('09:00 · University',{exact:true}).waitFor();
   await overview.getByText('No time chosen · Prepare tomorrow’s lesson',{exact:true}).waitFor();
   assert.equal(await overview.getByText('No time chosen · Review lecture',{exact:true}).count(),0);
   assert.equal(await overview.getByText('Other account private',{exact:true}).count(),0);
   await overview.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/dated-life-overview-'+w+'.png'});
   await send('What do I have on Saturday?');await overview.getByRole('heading',{name:'Your plan for 26 Dec 2026',exact:true}).waitFor();await overview.getByText('No saved entries',{exact:true}).waitFor();
   await btn('Open Agenda timeline').tap();await focused.getByRole('heading',{name:'Agenda for 26 Dec 2026',exact:true}).waitFor();
   await focused.getByRole('heading',{name:'No saved Agenda entries on this date',exact:true}).waitFor();
   assert.equal(await focused.getByRole('button',{name:/Open University/}).count(),0);await btn('← Chat').tap();await overview.getByRole('heading',{name:'Your plan for 26 Dec 2026',exact:true}).waitFor();
   await send('What should I do on 2026-12-30?');await page.getByText(/beyond my seven-day planning suggestions/).waitFor();assert.equal(await overview.count(),0);
   await send('What do I have next Friday?');await page.getByText(/Which exact date do you mean/).waitFor();assert.equal(await overview.count(),0);
   await send('Show my schedule on 2026-12-24');await overview.getByRole('heading',{name:'Your plan for 24 Dec 2026',exact:true}).waitFor();
   await btn('Open Agenda timeline').tap();await page.getByTestId('agenda-timeline').getByRole('heading',{name:'Agenda for 24 Dec 2026',exact:true}).waitFor();
   await page.getByRole('button',{name:'Open University · Protected · Class / university',exact:true}).waitFor();
   assert.equal(await page.getByRole('button',{name:/Open Review lecture/}).count(),0);
   await page.screenshot({path:out+'/exact-agenda-timeline-'+w+'.png'});

   await btn('← Chat').tap();await send('What’s due today?');
   const due=page.getByTestId('outstanding-day-overview');
   await due.getByRole('heading',{name:'Still open today',exact:true}).waitFor();
   await due.getByRole('heading',{name:'2 open items',exact:true}).waitFor();
   await due.getByText('1 task · 1 study · 0 deadlines',{exact:true}).waitFor();
   await due.getByText('No time chosen · Review lecture',{exact:true}).waitFor();
   await due.getByText('No time chosen · Unlinked practice',{exact:true}).waitFor();
   await due.getByRole('heading',{name:'Fixed time & reminders',exact:true}).waitFor();
   await due.getByText('09:00 · University',{exact:true}).waitFor();
   assert.equal(await due.getByText('Other account private',{exact:true}).count(),0);
   assert.equal(await due.getByText(/Prepare tomorrow/).count(),0);
   await due.getByRole('heading',{name:'Still open today'}).scrollIntoViewIfNeeded();
   await page.screenshot({path:out+'/outstanding-day-'+w+'.png'});
   await due.getByRole('button',{name:'Open Agenda timeline',exact:true}).tap();
   await focused.getByRole('heading',{name:'Agenda for 23 Dec 2026',exact:true}).waitFor();
   await focused.getByRole('button',{name:/Open Review lecture/}).waitFor();
   assert.equal(await focused.getByRole('button',{name:/Open Prepare tomorrow/}).count(),0);
   assert.deepEqual(await savedRows(),[university]);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   console.log(w+'px weekly recap: semantic entries, unlinked study, selected exact day, empty day, all dates and return to recap, no mutation PASS');
  }catch(e){await page.screenshot({path:out+'/weekly-failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
