const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-recovery-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000461',other='00000000-0000-4000-8000-000000000462',today='2026-12-23',yesterday='2026-12-22',earlier='2026-12-21',old='2026-12-11',edge='2026-11-23',zone='Asia/Karachi';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'recovery-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'};
const session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const card={id:'exam',kind:'exam',title:'January exam',dueDate:'2027-01-29',nextStep:'',progress:[],studyPlan:{targetMinutes:90,sessions:[
 {id:'missed',day:yesterday,minutes:30,topic:'Regression catchup',complete:false,onAgenda:true},
 {id:'done',day:earlier,minutes:40,topic:'Already done study',complete:true,completedOn:yesterday,onAgenda:true},
 {id:'today',day:today,minutes:20,topic:'Today study',complete:false,onAgenda:true}
]}};
const olderRow={id:'older-pending',task_id:'old-t1',status:'pending',title:'Older exact task',kind:'one_off',unavailable:false,can_correct:false,can_carry:false,correction_revision:1,corrected_status:'done',corrected_on:'2026-12-12'};
const rows=[
 {id:'past-pending',task_id:'past-t1',status:'pending',title:'A pending historical task',kind:'one_off',unavailable:false},
 {id:'past-done',task_id:'past-t2',status:'done',title:'A completed historical task',kind:'routine',unavailable:false},
 {id:'past-archived',task_id:'past-t3',status:'skipped',title:'A historical archived task',kind:'one_off',unavailable:true}
];
async function until(test){for(let i=0;i<100;i++){if(test())return;await new Promise(r=>setTimeout(r,50));}throw Error('Expected recovery request did not arrive')}
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'});
 let releaseOlder;
 try{
 const page=await ctx.newPage(),errors=[],reads=[],mutations=[];
 let wrongOwner=false,delayOlder=false;
 page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(today+'T16:00:00+05:00')});
 await page.addInitScript(({session,owner,card})=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session));const k='@lifequest/project-cards/v1/'+owner;if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify([card]));},{session,owner,card});
 await ctx.route('https://lifequest-demo.invalid/**',async route=>{
 const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
 const reply=(data,status=200)=>route.fulfill({status,headers,json:data});
 if(method==='OPTIONS')return route.fulfill({status:200,headers});
 let data=[];
 if(u.pathname==='/auth/v1/user')data=user;
 if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
 if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
 if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine')data=[{id:'today-task',title:'Today task',kind:'one_off',effort:2,important:false,schedule_time:null,duration_min:20}];
 if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+today)data=[{id:'today-occ',task_id:'today-task',occurrence_date:today,status:'pending',xp_awarded:0,coins_awarded:0,planned_clock:null,scheduled_at:null}];
 if(u.pathname.includes('/rpc/')){
 const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
 if(action==='recovery_day_snapshot'){
  reads.push(args.requested_day);assert.equal(args.expected_owner,owner);assert.equal(args.expected_zone,zone);
  if(delayOlder&&args.requested_day===earlier){await new Promise(r=>{releaseOlder=r});delayOlder=false;}
  data={owner_id:wrongOwner?other:owner,profile_day:today,profile_timezone:zone,day:args.requested_day,closed:args.requested_day===yesterday||args.requested_day===old,rows:args.requested_day===yesterday?rows:args.requested_day===old?[olderRow]:[]};
 }else if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
 else if(/(complete_occurrence|uncomplete_occurrence|create_task|move_reviewed|adjust_trust|award|purchase|correct_closed_task_history|carry_forward)/.test(action))mutations.push(action);
 }
 return reply(data);
 });
 const b=name=>page.getByRole('button',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
 await page.goto(site+'#/chat');await page.getByRole('textbox',{name:'Message X'}).waitFor();assert.equal(reads.length,0);
 // Morning check-in offers the exact existing history surface without reading
 // yesterday until tapped. Return to the same unsaved private draft.
 const sendMorning=async text=>{await page.getByRole('textbox',{name:'Message X'}).fill(text);await b('Send message').tap();};
 await sendMorning('Morning check-in');
 const morning=page.getByTestId('daily-review'),yesterdayAction=morning.getByRole('button',{name:'Review yesterday in Day history',exact:true});
 await morning.getByRole('radio',{name:'Energy low',exact:true}).tap();
 await morning.getByRole('textbox',{name:'Private check-in note',exact:true}).fill('Keep this draft');
 await morning.getByRole('radio',{name:'Focus Today task',exact:true}).tap();
 assert.equal(reads.length,0);
 await yesterdayAction.scrollIntoViewIfNeeded();assert((await yesterdayAction.boundingBox()).height>=44);
 await page.screenshot({path:out+'/morning-yesterday-'+w+'.png'});
 await yesterdayAction.tap();await page.getByTestId('previous-day-recovery').getByText('A pending historical task',{exact:true}).waitFor();
 assert.deepEqual(reads,[yesterday]);assert.deepEqual(mutations,[]);
 await b('← Chat').tap();await morning.getByRole('heading',{name:'Morning check-in',exact:true}).waitFor();
 assert.equal(await morning.getByRole('textbox',{name:'Private check-in note',exact:true}).inputValue(),'Keep this draft');
 assert.equal(await morning.getByRole('radio',{name:'Energy low',exact:true}).getAttribute('aria-checked'),'true');
 assert.equal(await morning.getByRole('radio',{name:'Focus Today task',exact:true}).getAttribute('aria-checked'),'true');
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),'@lifequest/day-reviews/v1/'+owner),null);
 await b('Close check-in').tap();await b('Discard changes and close').tap();await page.getByRole('textbox',{name:'Message X'}).waitFor();
 reads.length=0;
 if(w===320){await b('Quick actions').tap();await page.getByRole('tab',{name:'Today',exact:true}).tap();await b('Review yesterday').tap();}else{await page.getByRole('textbox',{name:'Message X'}).fill('Review yesterday');await b('Send message').tap();}
 const panel=page.getByTestId('previous-day-recovery');await panel.waitFor();await panel.getByText('A pending historical task',{exact:true}).waitFor();
 assert.deepEqual(reads,[yesterday]);
 await page.getByRole('heading',{name:'Day history',exact:true}).waitFor();assert.equal(await page.getByRole('tablist',{name:'Agenda sections'}).count(),0,'direct read keeps current-task navigation out of the history screen');
 assert.equal(await b('Add task').count(),0);
 const contrast=(fg,bg)=>{const lum=s=>{const c=s.match(/\d+/g).slice(0,3).map(n=>{const x=+n/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4});return .2126*c[0]+.7152*c[1]+.0722*c[2]};const a=lum(fg),b=lum(bg);return(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
 const tones=await Promise.all(['Done','Left open','Skipped'].map(name=>page.getByTestId('history-stat-'+name).evaluate(el=>({bg:getComputedStyle(el).backgroundColor,fg:getComputedStyle(el.firstElementChild).color}))));
 assert.equal(new Set(tones.map(x=>x.bg)).size,3);assert.ok(tones.every(t=>contrast(t.fg,t.bg)>=4.5));
 for(const name of ['Earlier day','Later day','Jump to date','Refresh previous day','Close previous day review']){const rect=await b(name).boundingBox();assert.ok(rect&&rect.height>=44&&rect.width>=44,name+' is touchable: '+JSON.stringify(rect))}

 const top=await panel.boundingBox();assert(top&&top.y<350,'direct X route should open the prior-day section above the day planner');
 await page.screenshot({path:out+'/recovery-opening-'+w+'.png'});
 await t('This day is closed. Game results stay as recorded; personal corrections are separate.').waitFor();
 await t('A historical archived task').waitFor();await t('Skipped · One-off · Archived/unavailable').waitFor();
 await t('40 min credited · 1 unfinished study block').waitFor();
 await panel.getByText('Saved Agenda history',{exact:true}).scrollIntoViewIfNeeded();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.screenshot({path:out+'/recovery-'+w+'.png'});
 // Recent-day overview uses the same exact history and device-local credit
 // dates. Choosing a date is read-only and does not lose the study plan.
 const beforeRecent=reads.length;await b('Review recent days').tap();
 const recent=page.getByTestId('recent-recovery-overview');
 await recent.getByTestId('recent-recovery-'+yesterday).getByText('Study on this device: 40 min credited · 1 unfinished',{exact:true}).waitFor();
 await recent.getByTestId('recent-recovery-'+earlier).getByText('Study on this device: 0 min credited · 0 unfinished',{exact:true}).waitFor();
 assert.deepEqual(reads.slice(beforeRecent),[yesterday,earlier,'2026-12-20']);
 assert.equal(await recent.getByTestId('recent-recovery-'+yesterday).getByText('1 done',{exact:true}).count(),1);
 await recent.getByRole('button',{name:'Review 22 Dec 2026',exact:true}).tap();
 await t('A pending historical task').waitFor();await t('40 min credited · 1 unfinished study block').waitFor();
 if(w===320){
  delayOlder=true;await b('Earlier day').tap();await until(()=>!!releaseOlder);
  assert.equal(await t('A pending historical task').count(),0,'old day hidden while new request pending');
  await b('Later day').tap();await t('A pending historical task').waitFor();releaseOlder();await page.waitForTimeout(100);
  assert.equal(await t('A pending historical task').count(),1,'late response cannot replace selected day');
 }
 if(w===430){
  await b('Plan or rest today').tap();await t('Plan your day').waitFor();assert.equal(await t('A pending historical task').count(),0);
  await b('Review a previous day').tap();await t('A pending historical task').waitFor();
 }
 await b('Earlier day').tap();await t('No saved task entries for this date. That does not mean you had nothing to do.').waitFor();
 wrongOwner=true;await b('Refresh previous day').tap();await panel.getByRole('alert').getByText(/Couldn’t confirm/).waitFor();
 assert.equal(await t('No saved task entries for this date. That does not mean you had nothing to do.').count(),0);
 wrongOwner=false;await b('Later day').tap();await t('A pending historical task').waitFor();
 // The exact selected historical date comes from the profile, never the device timezone.
 await b('← Chat').tap();await page.getByRole('textbox',{name:'Message X'}).waitFor();
 const send=async msg=>{await page.getByRole('textbox',{name:'Message X'}).fill(msg);await b('Send message').tap()};
 const beforeInvalid=reads.length;await send('What did I do 31 days ago?');await page.getByText(/older, so I won’t guess/).waitFor();assert.equal(reads.length,beforeInvalid);
 await send(w===320?'What did I do 12 days ago?':w===390?'Show my Agenda history for December 11, 2026':'What did I do on 2026-12-11?');
 await t('Older exact task').waitFor();assert.equal(reads.at(-1),old);await t('Older saved records').waitFor();await t('Your correction: Done').waitFor();
 assert.equal(await b('Correct history: Older exact task').count(),0);assert.equal(await b('Bring forward: Older exact task').count(),0);
 await page.screenshot({path:out+'/recovery-older-'+w+'.png'});
 await b('Jump to date').tap();const dateInput=page.getByRole('textbox',{name:'History date',exact:true});
 await dateInput.fill('2026-11-22');const readCount=reads.length;await b('Open date').tap();await page.getByText(/Choose a valid date in the last 30/).waitFor();assert.equal(reads.length,readCount);
 await dateInput.fill(edge);await b('Open date').tap();await t('No saved task entries for this date. That does not mean you had nothing to do.').waitFor();assert.equal(reads.at(-1),edge);assert.equal(await b('Earlier day').isDisabled(),true);
 await b('Jump to date').tap();await dateInput.fill(yesterday);await b('Open date').tap();await t('A pending historical task').waitFor();

 await b('Review study: Regression catchup').tap();await t('Regression catchup').waitFor();
 assert.equal(await t('Today study').count(),0,'opens exact missed study only');await b('Edit study: Regression catchup').tap();
 await page.getByRole('textbox',{name:'Study day',exact:true}).waitFor();
 assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)), '@lifequest/project-cards/v1/'+owner),[card],'read/review does not alter study plan');
 assert.deepEqual(mutations,[]);assert.deepEqual(errors,[]);console.log('Previous day '+w+'px: typed or tapped X recovery, correct history, stale response, wrong owner, exact study review and no mutation PASS');
 }finally{if(releaseOlder)releaseOlder();await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
