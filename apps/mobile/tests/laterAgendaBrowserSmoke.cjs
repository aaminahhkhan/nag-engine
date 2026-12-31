const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/';
const A='00000000-0000-4000-8000-000000000071',B='00000000-0000-4000-8000-000000000072';
const initialDay='2026-12-24',zone='Asia/Karachi',dayOffset=(day,n)=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const session=owner=>({access_token:'fixture-'+owner,refresh_token:'fixture-refresh',expires_at:4102444800,expires_in:999999999,user:{id:owner,email:'fixture@example.invalid',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{},created_at:initialDay+'T00:00:00Z'}});
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const row=(n,day,title,owner=A)=>({owner,id:uuid(n),task_id:uuid(n+100),day,title,effort:3,important:n===1,minutes:25,status:n===2?'done':n===3?'skipped':'pending',clock:n===1?'09:30':null,at:n===1?day+'T04:30:00Z':null});
const cardKey=id=>'@lifequest/project-cards/v1/'+id;
const medicationKey=id=>'@lifequest/medications/v1/'+id;
const privateItem=(id,time,zone,start,end,active=true)=>({id,name:'PRIVATE-NAME-'+id,dose:'PRIVATE-DOSE',unit:'PRIVATE-UNIT',instructions:'PRIVATE-INSTRUCTIONS',source:'PRIVATE-SOURCE',times:[time],startDate:start,endDate:end,createdAt:initialDay+'T00:00:00Z',active,timeZone:zone});
const privateRows=[privateItem('utc','11:15','UTC','2027-01-01','2027-01-01'),privateItem('same','16:15',zone,'2027-01-01','2027-01-01'),privateItem('carry','23:30','UTC','2026-12-31','2026-12-31'),privateItem('next','17:25',zone,'2027-01-02','2027-01-02'),privateItem('paused','10:00',zone,'2027-01-01','2027-01-01',false)];
const protectedKey=id=>'@lifequest/protected-time/v1/'+id;
const protectedRows=[{id:'class',kind:'class',title:'Friday class',day:'2026-12-25',time:'09:00',minutes:90,days:[5]},{id:'overnight',kind:'sleep',title:'New year sleep',day:'2026-12-31',time:'23:00',minutes:480},{id:'sat',kind:'rest',title:'Saturday rest',day:'2027-01-02',time:'16:00',minutes:45}];
const bCards=[
 {id:'birch-study',kind:'exam',title:'Networks',dueDate:'2027-01-20',nextStep:'Practise examples',progress:[],studyPlan:{targetMinutes:25,sessions:[{id:'one',day:'2027-01-01',topic:'Subnet practice',minutes:25,plannedTime:'14:00',complete:false},{id:'two',day:'2027-01-02',topic:'Other date study',minutes:20,complete:false,onAgenda:true}]}},
 {id:'birch-deadline',kind:'project',title:'Submit prototype',dueDate:'2027-01-01',nextStep:'Check export',progress:[]},
 {id:'old',kind:'project',title:'Old finished card',dueDate:'2027-01-01',completed:true,nextStep:'',progress:[]}
];
const routine=(n,day,title,kind='plan',clock='09:30')=>({task_id:uuid(1000+n),day,title,effort:2,important:n===1,minutes:30,kind,occurrence_id:kind==='plan'?null:uuid(2000+n),status:kind==='plan'?null:'pending',clock,at:clock==='09:30'?day+'T04:30:00Z':clock==='11:00'?day+'T06:00:00Z':null});
const routineDates=[routine(1,'2027-01-01','Friday practice'),routine(2,'2027-01-01','Moved routine','exception','11:00'),routine(3,'2027-01-01','Clock review needed','plan','24:00'),...Array.from({length:20},(_,i)=>routine(i+4,'2027-01-01','Routine '+String(i+4).padStart(2,'0'),'plan',null)),routine(31,'2027-01-02','Saturday review','plan',null)];
const earlier=(n,title,clock='23:30',minutes=90,kind='plan')=>({...routine(n,'2026-12-31',title,kind,clock),minutes,at:'2026-12-31T'+(clock==='23:30'?'18:30':'18:00')+':00Z',end_at:'2026-12-31T20:00:00Z'});
const earlierDates=[earlier(71,'Late Thursday practice'),earlier(72,'Saved late exception','23:00',120,'exception'),...Array.from({length:21},(_,i)=>earlier(73+i,'Previous routine '+String(i+1).padStart(2,'0')))];
const oneOffEarlier=[earlier(101,"Late saved assignment","23:30",90,"saved"),...Array.from({length:20},(_,i)=>earlier(102+i,"Earlier one-off "+String(i+1).padStart(2,"0"),"23:30",90,"saved"))];
const prayerLoc={enabled:true,lat:31.45,lng:73.14,method:1,school:1,effective_date:'2026-12-20'};
const prayerTimes={TimeZone:zone,Fajr:'05:10',Sunrise:'07:00',Dhuhr:'12:00',Asr:'15:25',Maghrib:'17:15',Isha:'18:45',NextFajr:'05:11'};
const prayerRows=day=>[['fajr','05:10','07:00'],['dhuhr','12:00','15:25'],['asr','15:25','17:15'],['maghrib','17:15','18:45'],['isha','18:45','05:11']].map(([prayer,start,end],i)=>({id:day+'-'+i,user_id:B,prayer,occurrence_date:day,window_start:new Date(day+'T'+start+':00+05:00').toISOString(),window_end:new Date((prayer==='isha'?dayOffset(day,1):day)+'T'+end+':00+05:00').toISOString(),status:'pending',marked_at:null,within_window:null,xp_awarded:0,coins_awarded:0}));
const saved=[...Array.from({length:23},(_,i)=>row(i+1,dayOffset(initialDay,7+Math.floor(i/8)),'Later task '+String(i+1).padStart(2,'0'))),row(50,dayOffset(initialDay,365),'Far task'),row(51,dayOffset(initialDay,8),'Birch secret later',B),row(52,dayOffset(initialDay,9),'Birch next-day task',B)];
async function check(browser,width,height){
 const ctx=await browser.newContext({viewport:{width,height},timezoneId:width===430?'UTC':zone,isMobile:true,hasTouch:true,reducedMotion:width===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errs=[],reads=[],routineReads=[],writes=[],network=[],prayerPreviews=[];
 let foreign=false,hold=null,holdStarted=false,routineForeign=false,routineRevision=0,earlierRevision=0,earlierForeign=false,oneOffRevision=0,oneOffForeign=false,wrongPrayerPreview=true,holdPrayer=null,prayerHeld=false,activePrayerLoc=prayerLoc;
 page.on('pageerror',e=>errs.push(e.message));
 try{
  await page.clock.install({time:new Date(initialDay+'T10:00:00+05:00')});
  await page.addInitScript(s=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s));},session(A));
  await ctx.route('https://lifequest-demo.invalid/**',async route=>{
   const req=route.request(),u=new URL(req.url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
   if(req.postData())network.push(req.postData());
   if(req.method()==='OPTIONS')return route.fulfill({status:200,headers});
   const owner=req.headers()['authorization']?.includes(B)?B:A;
   let data=[];
   if(u.pathname==='/auth/v1/user')data=session(owner).user;
   else if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:owner===A?'Aster':'Birch',timezone:zone,gender:'unset',onboarded_at:'2026-12-01T00:00:00Z',prayer_location:owner===B?activePrayerLoc:null,intensity:1,quiet_hours_start:null,quiet_hours_end:null,nags_enabled:false};
   else if(u.pathname.endsWith('/rest/v1/user_state'))data={user_id:owner,level:1,xp_total:0,coins:0,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
   else if(u.pathname.endsWith('/rest/v1/prayer_occurrences')&&owner===B){
    const day=u.searchParams.get('occurrence_date')?.replace(/^eq\./,'');
    if(['2026-12-23','2026-12-24','2026-12-25','2026-12-31','2027-01-01','2027-01-03'].includes(day)){
     data=prayerRows(day);if(day==='2027-01-03')data=data.slice(0,2);
     if(u.searchParams.get('prayer')==='eq.isha')data=data.filter(r=>r.prayer==='isha');
    }
   }else if(u.pathname.endsWith('/rest/v1/prayer_daily_locks'))data={early_attempts:0,locked:false,locked_until:null};
   else if(u.pathname.endsWith('/functions/v1/prayer-times')){
    const args=req.postDataJSON();prayerPreviews.push(args);assert.equal(owner,B);assert.equal(args.expected_owner,B);assert.equal(args.expected_zone,zone);assert.equal(args.future_preview,true);assert.deepEqual(args.expected_location,activePrayerLoc);
    assert.equal(args.date,'2027-01-02');
    data={date:args.date,lat_rounded:31.45,lng_rounded:73.14,method:1,school:1,times:{...prayerTimes,TimeZone:wrongPrayerPreview?'UTC':zone}};
    if(holdPrayer){const resolve=holdPrayer;holdPrayer=null;prayerHeld=true;await resolve;}
   }
   else if(u.pathname.includes('/rpc/')){
    const action=u.pathname.split('/').at(-1),args=req.postDataJSON();data={};
    if(action==='later_agenda_snapshot'){
     reads.push({...args});assert.equal(args.expected_owner,owner);assert.equal(args.expected_zone,zone);
     const from=args.start_day,to=args.end_day;
     assert.ok(from>=dayOffset(args.expected_today,7)&&to<=dayOffset(args.expected_today,365));
     const all=saved.filter(r=>r.owner===owner&&r.day>=from&&r.day<=to&&(!args.after_id||r.day>args.after_day||r.day===args.after_day&&r.id>args.after_id)).sort((a,b)=>a.day.localeCompare(b.day)||a.id.localeCompare(b.id));
     data={owner_id:foreign?(owner===A?B:A):owner,today:args.expected_today,zone,start:from,end:to,after_day:args.after_day,after_id:args.after_id,rows:all.slice(0,20).map(({owner,...r})=>r),has_more:all.length>20};
     if(hold){const release=hold;hold=null;holdStarted=true;await release;}
    }else if(action==='later_routine_day'){
     routineReads.push({...args});assert.equal(args.expected_owner,owner);assert.equal(args.expected_zone,zone);
     const selected=args.selected_day,fingerprint=(routineRevision?'b':'a').repeat(32);
     if(args.after_id&&args.expected_fingerprint!==fingerprint)return route.fulfill({status:409,headers,json:{message:'page_changed'}});
     const candidates=(owner===B?routineDates:[routine(99,'2027-01-01','A private routine')]).filter(r=>r.day===selected).map(r=>routineRevision&&r.title==='Friday practice'?{...r,title:'Updated Friday practice'}:r);
     const all=candidates.filter(r=>!args.after_id||r.task_id>args.after_id);
     data={owner_id:routineForeign?(owner===A?B:A):owner,today:args.expected_today,zone,day:selected,after_id:args.after_id,rows:all.slice(0,20),has_more:all.length>20,fingerprint,unresolved:owner===B?1:0};
    }else if(action==='later_one_off_continuations'){
     assert.equal(args.expected_owner,owner);assert.equal(args.expected_zone,zone);
     const fingerprint=(oneOffRevision?'f':'e').repeat(32),selected=args.selected_day;
     if(args.after_id&&args.expected_fingerprint!==fingerprint)return route.fulfill({status:409,headers,json:{message:'page_changed'}});
     const candidates=owner===B&&selected==='2027-01-01'?oneOffEarlier.map(r=>oneOffRevision&&r.title==='Late saved assignment'?{...r,title:'Updated late assignment'}:r):[];
     const all=candidates.filter(r=>!args.after_id||r.day>args.after_day||r.day===args.after_day&&r.task_id>args.after_id);
     data={owner_id:oneOffForeign?(owner===A?B:A):owner,today:args.expected_today,zone,day:selected,after_id:args.after_id,after_day:args.after_day,rows:all.slice(0,20),has_more:all.length>20,fingerprint,unresolved:owner===B&&selected==='2027-01-01'?1:0};
    }else if(action==='later_routine_continuations'){
     assert.equal(args.expected_owner,owner);assert.equal(args.expected_zone,zone);
     const fingerprint=(earlierRevision?'d':'c').repeat(32),selected=args.selected_day;
     if(args.after_id&&args.expected_fingerprint!==fingerprint)return route.fulfill({status:409,headers,json:{message:'page_changed'}});
     const candidates=owner===B&&selected==='2027-01-01'?earlierDates.map(r=>earlierRevision&&r.title==='Late Thursday practice'?{...r,title:'Updated late practice'}:r):[];
     const all=candidates.filter(r=>!args.after_id||r.day>args.after_day||r.day===args.after_day&&r.task_id>args.after_id);
     data={owner_id:earlierForeign?(owner===A?B:A):owner,today:args.expected_today,zone,day:selected,after_id:args.after_id,after_day:args.after_day,rows:all.slice(0,20),has_more:all.length>20,fingerprint,unresolved:owner===B&&selected==='2027-01-01'?2:0};
    }else if(/^(create_task|create_reviewed_task|save_reviewed_task_creation|create_chat_task_batch|complete_occurrence|move_reviewed_one_off_task|delete_task|x_rewards_action|ensure_prayer_occurrences|mark_prayer|unmark_prayer)$/.test(action))writes.push(action);
    else if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
   }
   await route.fulfill({status:200,headers,json:data});
  });
  const b=name=>page.getByRole('button',{name,exact:true}),screen=page.getByTestId('later-agenda-screen');
  const jump=async date=>{const field=screen.getByRole('textbox',{name:'Later task start date'});if(!await field.isVisible())await b('Jump to date').tap();await field.fill(date);await b('Show date range').tap();};
  await page.goto(site+'#/agenda');await page.getByRole('tab',{name:'Coming up',exact:true}).tap();
  await b('See later dates').tap();await screen.getByText('Later task 01',{exact:true}).waitFor();
  assert.equal(await screen.getByText('Later task 21',{exact:true}).count(),0);
  assert.equal(await b('Add task on selected date').count(),0,'A date range does not implicitly select a creation date');
  await screen.getByText('09:30 · 25 min · Effort 3/5',{exact:true}).waitFor();
  await screen.getByText('Important · Pending',{exact:true}).waitFor();
  const groupBg=locator=>locator.evaluate(el=>getComputedStyle(el.parentElement).backgroundColor);
  assert.equal(await groupBg(screen.getByText('Important · Pending',{exact:true})),'rgb(247, 228, 186)');
  assert.equal(await groupBg(screen.getByText('Completed',{exact:true})),'rgb(220, 235, 220)');
  assert.equal(await groupBg(screen.getByText('Skipped',{exact:true})),'rgb(233, 225, 239)');
  assert.equal(await groupBg(screen.getByText('Pending',{exact:true}).first()),'rgb(224, 234, 241)');
  for(const target of [b('Previous range'),b('Next range'),b('Jump to date'),b('Show only this date'),b('Review task Later task 01')]){
   const box=await target.boundingBox(),minHeight=await target.evaluate(el=>parseFloat(getComputedStyle(el).minHeight));assert(box&&box.width>=44-0.001&&box.height>=44-0.001&&minHeight>=44,'Later agenda control must be at least 44px (subpixel representation only): '+JSON.stringify({box,minHeight}));
  }
  assert.equal(await b('Review task Later task 02').count(),0);
  assert.equal(await b('Review task Later task 03').count(),0);
  const firstTask=await screen.getByText('Later task 01',{exact:true}).boundingBox();assert(firstTask&&firstTask.y<height-100,'The first task should be visible without scrolling');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);

  assert.equal(await screen.getByText('Birch secret later',{exact:true}).count(),0);
  if(process.env.LIFEQUEST_QA_SHOTS){fs.mkdirSync(process.env.LIFEQUEST_QA_SHOTS,{recursive:true});await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/later-start-'+width+'.png'});}
  await b('Load more saved tasks').tap();await screen.getByText('Later task 23',{exact:true}).waitFor();
  assert.equal(await screen.getByText('Later task 01',{exact:true}).count(),1);assert.equal(await b('Load more saved tasks').count(),0);
  assert.equal(reads[1].after_id,uuid(20));assert.equal(reads[1].after_day,dayOffset(initialDay,9));
  await b('Next range').tap();await screen.getByText('No saved one-off tasks in this range.',{exact:true}).waitFor();
  const count=reads.length;await jump(dayOffset(initialDay,6));await screen.getByText(/Choose a date from seven days ahead/).waitFor();assert.equal(reads.length,count);
  await jump(dayOffset(initialDay,365));await screen.getByText('Far task',{exact:true}).waitFor();assert(await b('Next range').isDisabled());
  foreign=true;await b('Refresh').tap();await screen.getByText(/Could not verify these saved tasks/).waitFor();assert.equal(await screen.getByText('Far task',{exact:true}).count(),0);
  foreign=false;await b('Refresh saved tasks').tap();await screen.getByText('Far task',{exact:true}).waitFor();
  // A late page cannot reappear after a profile day rollover.
  let release;hold=new Promise(r=>release=r);await b('Refresh').tap();
  for(let i=0;i<30&&!holdStarted;i++)await page.waitForTimeout(100);assert(holdStarted);
  await page.clock.fastForward(15*60*60*1000);
  await screen.getByText('Later task 09',{exact:true}).waitFor();release();await page.waitForTimeout(250);
  assert.equal(await screen.getByText('Far task',{exact:true}).count(),0);assert.equal(await screen.getByText('Later task 01',{exact:true}).count(),0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await b('Agenda').tap();await page.getByRole('tab',{name:'Coming up',exact:true}).waitFor();
  assert.equal(await page.getByRole('tab',{name:'Coming up',exact:true}).getAttribute('aria-selected'),'true');
  await page.evaluate(({s,key,cards,other})=>{localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s));localStorage.setItem(key,JSON.stringify(cards));localStorage.setItem(other,JSON.stringify([{id:'privateA',kind:'project',title:'A secret card',dueDate:'2027-01-01',progress:[],nextStep:''}]));},{s:session(B),key:cardKey(B),cards:bCards,other:cardKey(A)});
  await page.evaluate(({k,a,v})=>{localStorage.setItem(k,JSON.stringify({version:1,entries:v}));localStorage.setItem(a,JSON.stringify({version:1,entries:[{id:'private',kind:'rest',title:'Owner A private window',day:'2027-01-01',time:'12:00',minutes:45}]}));},{k:protectedKey(B),a:protectedKey(A),v:protectedRows});
  await page.evaluate(({k,a,v,foreign})=>{localStorage.setItem(k,JSON.stringify({version:1,reminders:v,records:[]}));localStorage.setItem(a,JSON.stringify({version:1,reminders:foreign,records:[]}));},{k:medicationKey(B),a:medicationKey(A),v:privateRows,foreign:[privateItem('OTHER-OWNER','12:34',zone,'2027-01-01','2027-01-01')]});
  await page.goto(site+'#/agenda-later');await page.reload();await screen.getByText('Birch secret later',{exact:true}).waitFor();
  assert.equal(await screen.getByText('Later task 09',{exact:true}).count(),0);
  // Explicit X query opens the same actual later view, not a pretend answer.
  await page.goto(site+'#/chat');await page.reload();
  const msg=page.getByRole('textbox',{name:'Message X',exact:true});await msg.waitFor();
  await page.getByRole('button',{name:'Quick actions',exact:true}).tap();await page.getByRole('tab',{name:'Tasks',exact:true}).tap();await page.waitForFunction(()=>[...document.querySelectorAll('[role=button]')].some(el=>el.textContent.trim()==='Draft timed task'&&el.getAttribute('aria-disabled')!=='true'));await page.getByRole('button',{name:'Close quick actions',exact:true}).tap();
  await msg.fill('Show my later tasks');await b('Send message').tap();await screen.waitFor();
  await screen.getByText('Birch secret later',{exact:true}).waitFor();await b('Chat').tap();await msg.waitFor();
  await msg.fill('Show my tasks on January 1, 2027');await b('Send message').tap();
  await screen.getByRole('heading',{name:'Selected date',exact:true}).waitFor();
  await screen.getByText('Birch secret later',{exact:true}).waitFor();
  assert.equal(reads.at(-1).start_day,'2027-01-01');assert.equal(reads.at(-1).end_day,'2027-01-01');
  assert.equal(await screen.getByText('Birch next-day task',{exact:true}).count(),0);
  assert.equal(await screen.getByText('Later task 09',{exact:true}).count(),0);
  await screen.getByText('Only tasks saved for this exact date. This is not your full schedule.',{exact:true}).waitFor();
  if(process.env.LIFEQUEST_QA_SHOTS)await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/later-exact-date-'+width+'.png'});
  await b('Add task on selected date').tap();const creation=page.getByRole('dialog');await creation.getByRole('heading',{name:'New task for 1 Jan 2027',exact:true}).waitFor();
  assert.equal(await creation.getByRole('textbox',{name:'Task date',exact:true}).inputValue(),'2027-01-01');assert.equal(await creation.getByRole('textbox',{name:'Task title',exact:true}).inputValue(),'');
  assert.equal(await creation.getByRole('button',{name:'+2 min',exact:true}).isDisabled(),true);
  assert.deepEqual(writes,[]);await creation.getByRole('button',{name:'Close',exact:true}).tap();await creation.waitFor({state:'hidden'});assert.deepEqual(writes,[]);
  await screen.getByText('Birch secret later',{exact:true}).waitFor();
  await b('Next day').tap();await screen.getByText('Birch next-day task',{exact:true}).waitFor();
  assert.equal(reads.at(-1).start_day,'2027-01-02');assert.equal(reads.at(-1).end_day,'2027-01-02');
  assert.equal(await screen.getByText('Birch secret later',{exact:true}).count(),0);
  await b('Previous day').tap();await screen.getByText('Birch secret later',{exact:true}).waitFor();
  await b('Show 30-day range').tap();await screen.getByText('Birch next-day task',{exact:true}).waitFor();assert.equal(await b('Add task on selected date').count(),0);
  assert.equal(reads.at(-1).start_day,'2027-01-01');assert.equal(reads.at(-1).end_day,'2027-01-30');
  await b('Chat').tap();await msg.waitFor();
  await msg.fill('Show my later tasks');await b('Send message').tap();await screen.getByRole('heading',{name:'Date range',exact:true}).waitFor();
  await screen.getByText('Birch next-day task',{exact:true}).waitFor();await b('Chat').tap();await msg.waitFor();

  // Same exact date, combined with separately verified local card dates.
  await msg.fill('What do I have in 2-3 weeks?');await b('Send message').tap();
  await page.getByText(/Which exact date do you mean/).waitFor();assert.equal(await screen.count(),0);
  await msg.fill('What do I have in 366 days?');await b('Send message').tap();
  await page.getByText(/beyond the next 365 days/).waitFor();assert.equal(await screen.count(),0);
  await msg.fill('What do I have on January 1, 2027?');await b('Send message').tap();
  await screen.getByTestId('later-plan-cards').getByText('Subnet practice',{exact:true}).waitFor();
  assert.equal(reads.at(-1).start_day,'2027-01-01');assert.equal(reads.at(-1).end_day,'2027-01-01');
  await b('Chat').tap();await msg.waitFor();
  await msg.fill('What do I have in seven days?');await b('Send message').tap();
  const cards=screen.getByTestId('later-plan-cards'),protectedTime=screen.getByTestId('later-protected-time');
  await protectedTime.getByText('Friday class',{exact:true}).waitFor();await protectedTime.getByText('New year sleep',{exact:true}).waitFor();
  await protectedTime.getByText(/Continues from 31 Dec 2026 · 00:00–07:00/).waitFor();
  assert.equal(await protectedTime.getByText('Saturday rest',{exact:true}).count(),0);assert.equal(await protectedTime.getByText('Owner A private window',{exact:true}).count(),0);
  const privateTimes=screen.getByTestId('later-private-reminders');
  const showPrivate=privateTimes.getByRole('button',{name:'Show private reminder times'});
  const hidePrivate=privateTimes.getByRole('button',{name:'Hide private reminder times'});
  await showPrivate.waitFor();assert.equal(await privateTimes.getByText('16:15',{exact:true}).count(),0);
  const nav=screen.getByTestId('later-section-nav'),navToggle=nav.getByRole('button',{name:'Jump to plan section',exact:true});
  const menu=nav.getByTestId('later-section-menu');
  const jumpSection=async(label,id)=>{
   if(!await menu.count())await navToggle.tap();await menu.waitFor();
   const option=menu.getByRole('button',{name:'Go to '+label,exact:true});
   const rect=await option.boundingBox();assert(rect&&rect.height>=44&&rect.width>=44,'Section target too small: '+label);
   await option.tap();await menu.waitFor({state:'hidden'});
   await page.waitForFunction(({id})=>{
    const target=document.querySelector('[data-testid="'+id+'"]'),bar=document.querySelector('[data-testid="later-section-nav"]'),root=document.querySelector('[data-testid="later-agenda-screen"]');
    if(!target||!bar||!root)return false;
    const t=target.getBoundingClientRect(),n=bar.getBoundingClientRect(),r=root.getBoundingClientRect();
    return t.top>=n.bottom-6&&t.top<Math.min(innerHeight,r.bottom)-30;
   },{id},{timeout:5000});
  };
  await jumpSection('Date & controls','later-anchor-date');
  if(process.env.LIFEQUEST_QA_SHOTS)await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/saved-plan-after-'+width+'.png'});
  await navToggle.tap();await menu.waitFor();
  assert.equal(await menu.getByRole('button').count(),8);
  if(process.env.LIFEQUEST_QA_SHOTS)await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/saved-plan-sections-'+width+'.png'});
  await jumpSection('Routine plans','later-anchor-routines');
  await jumpSection('Saved tasks','later-anchor-tasks');
  await jumpSection('Study & deadlines','later-anchor-study');
  await jumpSection('Protected time','later-anchor-protected');
  await jumpSection('Earlier tasks','later-anchor-earlier');
  await jumpSection('Private reminders','later-anchor-private');
  assert.equal(await privateTimes.getByText('16:15',{exact:true}).count(),0);
  await jumpSection('Prayer windows','later-anchor-prayer');assert.equal(prayerPreviews.length,0);
  await jumpSection('Private reminders','later-anchor-private');
  const beforeMedication=await page.evaluate(k=>localStorage.getItem(k),medicationKey(B));
  await showPrivate.tap();await privateTimes.getByText('16:15',{exact:true}).waitFor();await privateTimes.getByText('04:30',{exact:true}).waitFor();
  await privateTimes.getByText(/2 distinct scheduled times/).waitFor();
  assert.equal(await privateTimes.getByText('12:34',{exact:true}).count(),0);
  assert.equal(await privateTimes.getByText('17:25',{exact:true}).count(),0);
  assert.equal(await privateTimes.getByText(/PRIVATE-NAME|PRIVATE-DOSE|PRIVATE-INSTRUCTIONS|PRIVATE-SOURCE/).count(),0);
  assert.equal(await privateTimes.getByRole('checkbox').count(),0);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),medicationKey(B)),beforeMedication);
  if(process.env.LIFEQUEST_QA_SHOTS){await privateTimes.getByText('Private reminders',{exact:true}).evaluate(el=>el.scrollIntoView({block:'start'}));await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/private-times-'+width+'.png'});}
  await hidePrivate.tap();assert.equal(await privateTimes.getByText('16:15',{exact:true}).count(),0);
  // A same-context stale snapshot is rejected on explicit reveal; no mutation.
  const changedPrivate=privateRows.map(r=>r.id==='utc'?{...r,times:['12:15']}:r).filter(r=>r.id!=='same');
  await page.evaluate(({k,v})=>localStorage.setItem(k,JSON.stringify({version:1,reminders:v,records:[]})),{k:medicationKey(B),v:changedPrivate});
  await showPrivate.tap();await privateTimes.getByText(/Private reminder times could not be verified/).waitFor();
  assert.equal(await privateTimes.getByText('16:15',{exact:true}).count(),0);
  await privateTimes.getByRole('button',{name:'Reload private reminders'}).tap();await privateTimes.getByText('17:15',{exact:true}).waitFor();
  assert.equal(await privateTimes.getByText('16:15',{exact:true}).count(),0);
  await hidePrivate.tap();
  assert(!network.some(body=>/PRIVATE-NAME|PRIVATE-DOSE|PRIVATE-INSTRUCTIONS|PRIVATE-SOURCE|OTHER-OWNER|private-reminder:/.test(body)));
  const prayer=screen.getByTestId('later-prayer-windows');
  assert.equal(prayerPreviews.length,0);assert.equal(await prayer.getByText('Fajr',{exact:true}).count(),0);
  await prayer.getByRole('button',{name:'Check saved prayer windows'}).tap();await prayer.getByText('Saved windows · read only',{exact:true}).waitFor();
  await prayer.getByText('Earlier Isha',{exact:true}).waitFor();await prayer.getByText('05:10 – 07:00',{exact:true}).waitFor();assert.equal(prayerPreviews.length,0);
  assert.equal(await prayer.getByRole('checkbox').count(),0);
  if(process.env.LIFEQUEST_QA_SHOTS){await prayer.getByText('Prayer windows',{exact:true}).evaluate(el=>el.scrollIntoView({block:'start'}));await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/prayer-saved-'+width+'.png'});}
  await b('Next day').tap();await prayer.getByRole('button',{name:'Check saved prayer windows'}).tap();await prayer.getByText(/No saved prayer windows for this date/).waitFor();
  assert.equal(prayerPreviews.length,0);await prayer.getByRole('button',{name:'Preview calculated prayer windows'}).tap();await prayer.getByText(/Prayer times could not be verified/).waitFor();
  assert.equal(await prayer.getByText('Fajr',{exact:true}).count(),0);assert.equal(prayerPreviews.length,1);
  wrongPrayerPreview=false;await prayer.getByRole('button',{name:'Check saved prayer windows'}).tap();await prayer.getByRole('button',{name:'Preview calculated prayer windows'}).tap();
  await prayer.getByText('Calculated preview · not saved',{exact:true}).waitFor();await prayer.getByText('05:10 – 07:00',{exact:true}).waitFor();
  assert.equal(await prayer.getByRole('checkbox').count(),0);assert.equal(prayerPreviews.length,2);
  if(process.env.LIFEQUEST_QA_SHOTS){await prayer.getByText('Prayer windows',{exact:true}).evaluate(el=>el.scrollIntoView({block:'start'}));await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/prayer-preview-'+width+'.png'});}
  let releasePrayer;holdPrayer=new Promise(resolve=>releasePrayer=resolve);
  await prayer.getByRole('button',{name:'Refresh calculated prayer preview'}).tap();
  for(let i=0;i<30&&!prayerHeld;i++)await page.waitForTimeout(100);assert(prayerHeld);
  await b('Next day').tap();releasePrayer();
  await prayer.getByRole('button',{name:'Check saved prayer windows'}).tap();
  await prayer.getByText(/incomplete or inconsistent saved prayer windows/).waitFor();
  assert.equal(await prayer.getByRole('button',{name:'Preview calculated prayer windows'}).count(),0);
  assert.equal(await prayer.getByText('Calculated preview · not saved',{exact:true}).count(),0);
  // Changed location is refused before another provider request.
  await b('Previous day').tap();activePrayerLoc={...prayerLoc,school:0};
  await prayer.getByRole('button',{name:'Check saved prayer windows'}).tap();await prayer.getByText(/Prayer times could not be verified/).waitFor();
  assert.equal(prayerPreviews.length,3);activePrayerLoc=prayerLoc;
  await b('Previous day').tap();await prayer.getByRole('button',{name:'Check saved prayer windows'}).tap();
  await prayer.getByText('Saved windows · read only',{exact:true}).waitFor();
  await cards.getByText('Subnet practice',{exact:true}).waitFor();await cards.getByText('Submit prototype',{exact:true}).waitFor();
  await screen.getByText('Birch secret later',{exact:true}).waitFor();
  const routines=screen.getByTestId('later-routine-day');
  if(process.env.LIFEQUEST_ROUTINE_BASELINE==='1'){
   assert.equal(await routines.count(),0);
   await screen.getByText(/Task routines, prayer windows and private reminders are not projected/).waitFor();
   console.log(width+'px baseline selected date omits routine plans');return;
  }
  const carry=routines.getByTestId('later-routine-continuations'),starts=routines.getByTestId('later-routine-starts');
  if(process.env.LIFEQUEST_OVERNIGHT_BASELINE==='1'){
   assert.equal(await carry.count(),0);
   await screen.getByText(/overnight routine continuations, prayer windows and private reminders are omitted/).waitFor();
   console.log(width+'px baseline omits prior-date routine windows');return;
  }
  const earlierTasks=screen.getByTestId('later-one-off-continuations');
  await earlierTasks.getByText('Late saved assignment',{exact:true}).waitFor();
  await earlierTasks.getByText('Until 01:00',{exact:true}).first().waitFor();
  await earlierTasks.getByText(/1 earlier one-off task record lacks/).waitFor();
  assert.equal(await earlierTasks.getByRole('button',{name:/complete|review task/i}).count(),0);
  if(process.env.LIFEQUEST_QA_SHOTS){await earlierTasks.getByText('Continues into this date',{exact:true}).evaluate(el=>el.scrollIntoView({block:'start'}));await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/earlier-tasks-'+width+'.png'});}
  const moreTasks=earlierTasks.getByRole('button',{name:'Show more earlier saved tasks'});
  await moreTasks.tap();await moreTasks.tap();oneOffRevision=1;await moreTasks.tap();
  await earlierTasks.getByText(/Earlier one-off task times could not be verified/).waitFor();
  assert.equal(await earlierTasks.getByText('Late saved assignment',{exact:true}).count(),0);
  await earlierTasks.getByRole('button',{name:'Reload earlier saved tasks'}).tap();await earlierTasks.getByText('Updated late assignment',{exact:true}).waitFor();
  await moreTasks.tap();await moreTasks.tap();await moreTasks.tap();await earlierTasks.getByText('Earlier one-off 20',{exact:true}).waitFor();
  await carry.getByText('Late Thursday practice',{exact:true}).waitFor();
  await carry.getByText('Saved late exception',{exact:true}).waitFor();
  await carry.getByText('Until 01:00',{exact:true}).first().waitFor();
  await carry.getByText(/2 earlier routine records lack/).waitFor();
  assert.equal(await carry.getByRole('button',{name:/complete|review task/i}).count(),0);
  if(process.env.LIFEQUEST_QA_SHOTS){await carry.scrollIntoViewIfNeeded();await carry.getByText('From earlier dates',{exact:true}).evaluate(el=>el.scrollIntoView({block:'start'}));await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/overnight-'+width+'.png'});}
  const moreCarry=carry.getByRole('button',{name:'Show more earlier routines'});
  await moreCarry.tap();await moreCarry.tap();earlierRevision=1;await moreCarry.tap();
  await carry.getByText(/Earlier routine times could not be verified/).waitFor();assert.equal(await carry.getByText('Late Thursday practice',{exact:true}).count(),0);
  await carry.getByRole('button',{name:'Reload earlier routines'}).tap();await carry.getByText('Updated late practice',{exact:true}).waitFor();
  await moreCarry.tap();await moreCarry.tap();await moreCarry.tap();await carry.getByText('Previous routine 21',{exact:true}).waitFor();
  await starts.getByText('Friday practice',{exact:true}).waitFor();
  await routines.getByText('Moved routine',{exact:true}).waitFor();await starts.getByText(/Saved exception · Pending/).waitFor();
  await routines.getByText('11:00 · 30 min · Effort 2/5',{exact:true}).waitFor();
  await routines.getByText(/Time needs review · no alarm/).waitFor();
  const positions=await Promise.all(['Friday practice','Moved routine','Clock review needed'].map(title=>routines.getByText(title,{exact:true}).boundingBox()));
  assert(positions.every(Boolean)&&positions[0].y<positions[1].y&&positions[1].y<positions[2].y,'Timed starts precede unresolved clocks in the visible plan');
  await routines.getByText(/1 routine needs a saved start date/).waitFor();
  assert.equal(await routines.getByText('A private routine',{exact:true}).count(),0);
  assert.equal(await routines.getByText('Saturday review',{exact:true}).count(),0);
  assert.equal(await starts.getByText('20+ loaded · refresh to check changes',{exact:true}).count(),1);
  const moreRoutines=routines.getByRole('button',{name:'Show more routine plans',exact:true});
  await moreRoutines.tap();await moreRoutines.tap();
  routineRevision=1;await moreRoutines.tap();
  await routines.getByText(/Routine plans could not be verified/).waitFor();
  assert.equal(await routines.getByText('Friday practice',{exact:true}).count(),0);
  await routines.getByRole('button',{name:'Reload routine plans'}).tap();
  await routines.getByText('Updated Friday practice',{exact:true}).waitFor();
  await moreRoutines.tap();await moreRoutines.tap();await moreRoutines.tap();
  await routines.getByText('Routine 23',{exact:true}).waitFor();
  assert.equal(await starts.getByText('23 loaded · refresh to check changes',{exact:true}).count(),1);
  assert(routineReads.some(r=>r.after_id&&r.expected_fingerprint==='b'.repeat(32)));
  const readCount=routineReads.length;
  await jumpSection('Date & controls','later-anchor-date');
  await jumpSection('Routine plans','later-anchor-routines');
  assert.equal(await starts.getByText('23 loaded · refresh to check changes',{exact:true}).count(),1);
  assert.equal(routineReads.length,readCount,'Jump must not remount or requery already loaded routines');

  if(process.env.LIFEQUEST_QA_SHOTS){await routines.getByText('Routine plans',{exact:true}).evaluate(el=>el.scrollIntoView({block:'start'}));await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/later-routine-'+width+'.png'});}
  assert.equal(await screen.getByText('A secret card',{exact:true}).count(),0);
  assert.equal(await screen.getByText('Old finished card',{exact:true}).count(),0);
  assert.equal(await screen.getByText('Other date study',{exact:true}).count(),0);
  assert.equal(await screen.getByText('Birch next-day task',{exact:true}).count(),0);
  assert.equal(reads.at(-1).start_day,'2027-01-01');assert.equal(reads.at(-1).end_day,'2027-01-01');
  await cards.getByText('25 min · at 14:00',{exact:true}).waitFor();
  await screen.getByText(/Not your full schedule/).waitFor();
  const selected=screen.getByRole('radio',{name:'Saved plan',exact:true});
  assert.equal(await selected.getAttribute('aria-checked'),'true');
  for(const target of [selected,b('Previous day'),b('Next day'),b('Jump to date'),b('Show 30-day range'),b('Add task on selected date')]){
   const box=await target.boundingBox();assert(box&&box.width>=44&&box.height>=44,'Saved plan touch target must be at least 44px: '+JSON.stringify({box,label:await target.getAttribute('aria-label')}));
  }
  const bg=locator=>locator.evaluate(el=>{for(let i=0;i<8&&el;i++,el=el.parentElement){const c=getComputedStyle(el).backgroundColor;if(c!=='rgba(0, 0, 0, 0)'&&c!=='transparent')return c;}return null;});
  assert.equal(await bg(cards.getByText('Subnet practice',{exact:true})),'rgb(233, 225, 239)');
  await cards.getByText('In Cards only · not linked to Agenda',{exact:true}).waitFor();
  assert.equal(await bg(cards.getByText('Submit prototype',{exact:true})),'rgb(247, 228, 186)');
  const firstCard=await cards.boundingBox();assert(firstCard&&firstCard.y<height-120,'Combined content must begin in the first viewport');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  if(process.env.LIFEQUEST_QA_SHOTS){await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/later-saved-plan-'+width+'.png'});await screen.getByText('Birch secret later',{exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/later-saved-plan-tasks-'+width+'.png'});}
  await b('Add task on selected date').tap();await creation.getByRole('heading',{name:'New task for 1 Jan 2027',exact:true}).waitFor();
  assert.equal(await creation.getByRole('textbox',{name:'Task date',exact:true}).inputValue(),'2027-01-01');
  if(process.env.LIFEQUEST_QA_SHOTS)await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/later-date-review-'+width+'.png'});
  await creation.getByRole('button',{name:'Close',exact:true}).tap();await creation.waitFor({state:'hidden'});await cards.getByText('Subnet practice',{exact:true}).waitFor();assert.deepEqual(writes,[]);
  await b('Open card Networks').tap();await page.getByRole('heading',{name:'Networks',exact:true}).waitFor();
  await b('Saved plan').tap();await cards.getByText('Subnet practice',{exact:true}).waitFor();await screen.getByText('Birch secret later',{exact:true}).waitFor();
  await screen.getByRole('radio',{name:'Tasks only',exact:true}).tap();assert.equal(await nav.count(),0);assert.equal(await cards.count(),0);assert.equal(await protectedTime.count(),0);assert.equal(await routines.count(),0);
  await screen.getByRole('radio',{name:'Saved plan',exact:true}).tap();await cards.getByText('Subnet practice',{exact:true}).waitFor();
  await showPrivate.tap();await privateTimes.getByText('17:15',{exact:true}).waitFor();await navToggle.tap();await menu.waitFor();await b('Next day').tap();await menu.waitFor({state:'hidden'});await showPrivate.waitFor();assert.equal(await privateTimes.getByText('17:15',{exact:true}).count(),0);await showPrivate.tap();await privateTimes.getByText('17:25',{exact:true}).waitFor();await hidePrivate.tap();await routines.getByText('Saturday review',{exact:true}).waitFor();assert.equal(await routines.getByText('Updated Friday practice',{exact:true}).count(),0);await protectedTime.getByText('Saturday rest',{exact:true}).waitFor();assert.equal(await protectedTime.getByText('Friday class',{exact:true}).count(),0);await cards.getByText('Other date study',{exact:true}).waitFor();await screen.getByText('Birch next-day task',{exact:true}).waitFor();
  assert.equal(await cards.getByText('Subnet practice',{exact:true}).count(),0);
  await cards.getByText('Linked to Agenda',{exact:true}).waitFor();assert.equal(await bg(cards.getByText('Other date study',{exact:true})),'rgb(224, 234, 241)');
  assert.equal(await cards.getByText('In Cards only · not linked to Agenda',{exact:true}).count(),0);
  await b('Previous day').tap();await cards.getByText('Subnet practice',{exact:true}).waitFor();
  if(process.env.LIFEQUEST_QA_SHOTS){await protectedTime.getByText('Friday class',{exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/later-protected-'+width+'.png'});}
  const peer=await ctx.newPage();await peer.goto(site+'#/agenda-later');
  const nextProtected=protectedRows.map(r=>r.id==='class'?{...r,title:'Updated Friday class'}:r);
  await peer.evaluate(({k,v})=>localStorage.setItem(k,JSON.stringify({version:1,entries:v})),{k:protectedKey(B),v:nextProtected});
  await protectedTime.getByText(/Protected time could not be verified/).waitFor();assert.equal(await protectedTime.getByText('Friday class',{exact:true}).count(),0);
  await protectedTime.getByRole('button',{name:'Reload protected time'}).tap();await protectedTime.getByText('Updated Friday class',{exact:true}).waitFor();await peer.close();
  // Peer edit must fail the next exact open; do not display stale data as empty.
  const changed=bCards.map(c=>c.id==='birch-deadline'?{...c,title:'Updated prototype'}:c);
  await page.evaluate(({k,v})=>localStorage.setItem(k,JSON.stringify(v)),{k:cardKey(B),v:changed});
  await b('Open card Networks').tap();await cards.getByText(/Saved cards could not be verified/).waitFor();
  assert.equal(await cards.getByText('Subnet practice',{exact:true}).count(),0);
  await b('Reload saved cards').tap();await cards.getByText('Updated prototype',{exact:true}).waitFor();
  assert.equal(await cards.getByText('Submit prototype',{exact:true}).count(),0);
  assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),cardKey(B)),changed);
  // The verified card dates do not make an unavailable task source look empty.
  foreign=true;routineForeign=true;earlierForeign=true;oneOffForeign=true;await b('Refresh').tap();await carry.getByText(/Earlier routine times could not be verified/).waitFor();await routines.getByText(/Routine plans could not be verified/).waitFor();assert.equal(await routines.getByText('Updated Friday practice',{exact:true}).count(),0);await screen.getByText(/Could not verify these saved tasks/).waitFor();
  await cards.getByText('Updated prototype',{exact:true}).waitFor();
  assert.equal(await screen.getByText('Birch secret later',{exact:true}).count(),0);
  assert.equal(await screen.getByText('No saved one-off tasks start on this date.',{exact:true}).count(),0);
  assert.equal(await b('Add task on selected date').isDisabled(),true,'Unverified tasks cannot seed creation');
  foreign=false;routineForeign=false;earlierForeign=false;await b('Refresh saved tasks').tap();await carry.getByText('Updated late practice',{exact:true}).waitFor();await routines.getByText('Updated Friday practice',{exact:true}).waitFor();await screen.getByText('Birch secret later',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.deepEqual(writes,[]);assert.deepEqual(errs,[]);
  console.log('Later Agenda actual paginated one-offs and routine starts/exceptions, stale plan pages, 365-day jump, account/calendar switch, X handoff, date prefill/cancel, zero task writes PASS',width,height);
 }catch(e){if(process.env.LIFEQUEST_QA_SHOTS)await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/later-fail-'+width+'.png'}).catch(()=>{});throw e;}
 finally{await ctx.close();}
}
(async()=>{const browser=await chromium.launch({headless:true});try{for(const [w,h] of ((process.env.LIFEQUEST_ROUTINE_BASELINE==='1'||process.env.LIFEQUEST_OVERNIGHT_BASELINE==='1')?[[390,844]]:[[320,640],[390,844],[430,932]]))await check(browser,w,h);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
