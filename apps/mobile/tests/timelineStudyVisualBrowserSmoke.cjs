const assert=require('node:assert/strict'), fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-timeline-study';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000681',other='00000000-0000-4000-8000-000000000682',today='2026-12-23',tomorrow='2026-12-24',zone='Asia/Karachi';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'timeline@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
const session={access_token:'fictional-timeline-only',refresh_token:'fictional-timeline-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const at=t=>new Date(today+'T'+t+':00+05:00').toISOString();
const cards=[{id:'exam',title:'Software exam',kind:'exam',dueDate:tomorrow,nextStep:'',progress:[],studyPlan:{targetMinutes:110,sessions:[
 {id:'now',topic:'Regression',day:today,minutes:30,complete:false,onAgenda:true,plannedTime:'16:20'},
 {id:'done',topic:'Test cases',day:today,minutes:15,complete:true,completedOn:today,onAgenda:true,plannedTime:'15:00'},
 {id:'other',topic:'Boundary values',day:today,minutes:25,complete:false,onAgenda:true},
 {id:'missed',topic:'Old notes',day:'2026-12-22',minutes:15,complete:false,onAgenda:true},
 {id:'future',topic:'Mock exam',day:tomorrow,minutes:25,complete:false,onAgenda:true},
]}},{id:'project',title:'Portfolio deadline',kind:'project',dueDate:today,nextStep:'',progress:[]},{id:'followup',title:'Chosen follow-up',kind:'project',dueDate:'',nextStep:'Discuss draft',checkInOn:tomorrow,progress:[]}];
const sourceTasks=[['task','Review chapter','16:12','pending'],['done','Submit outline','15:45','done'],['skip','Old errand','17:20','skipped'],['clock','Unverified clock','16:55','pending']];
const prayers=['fajr','dhuhr','asr','maghrib','isha'].map((prayer,i)=>({id:'prayer-'+prayer,user_id:owner,prayer,occurrence_date:today,status:i===0?'done':'pending',
 window_start:at(['05:00','12:00','15:30','17:30','19:00'][i]),window_end:at(['06:30','15:30','17:30','19:00','23:50'][i]),marked_at:null,within_window:null,xp_awarded:0,coins_awarded:0}));
const personal={version:1,entries:[{id:'break',title:'Dinner break',kind:'meal',day:today,time:'16:45',minutes:20}]};
const medicine={version:1,reminders:[{id:'dose',name:'DO-NOT-EXPOSE-NAME',dose:'DO-NOT-EXPOSE-DOSE',unit:'DO-NOT-EXPOSE-UNIT',instructions:'DO-NOT-EXPOSE-NOTES',source:'DO-NOT-EXPOSE-SOURCE',times:['16:10'],startDate:today,endDate:null,createdAt:today+'T00:00Z',active:true,timeZone:zone}],records:[]};
const contrast=(bg,ink)=>{const l=s=>s.match(/[\d.]+/g).slice(0,3).map(v=>{let c=+v/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);const a=l(bg),b=l(ink);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);};
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of(process.env.LIFEQUEST_QA_WIDTH?[[+process.env.LIFEQUEST_QA_WIDTH,+process.env.LIFEQUEST_QA_HEIGHT]]:[[320,640],[390,844],[430,900]])){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'});
  const page=await ctx.newPage(),errors=[],requests=[],writes=[];
  try{
   page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(today+'T16:00:00+05:00')});
   await page.addInitScript(({session,cards,personal,medicine,other})=>{const key=session.user.id;
    if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session));
    for(const [k,v] of [['project-cards',cards],['protected-time',personal],['medications',medicine]])if(!localStorage.getItem('@lifequest/'+k+'/v1/'+key))localStorage.setItem('@lifequest/'+k+'/v1/'+key,JSON.stringify(v));
    localStorage.setItem('@lifequest/protected-time/v1/'+other,JSON.stringify({version:1,entries:[{id:'hidden',title:'OTHER OWNER SECRET',kind:'rest',day:'2026-12-23',time:'16:00',minutes:45}]}));
   },{session,cards,personal,medicine,other});
   let statuses=Object.fromEntries(sourceTasks.map(([id,,time,status])=>[id,status]));
   await ctx.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();
    if(u.hostname!=='lifequest-demo.invalid')return route.abort();
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(req.method()==='OPTIONS')return route.fulfill({status:200,headers});
    const body=req.postData();if(body)requests.push(body);let data=[];
    if(u.pathname==='/auth/v1/user')data=user;
    if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:today+'T00:00Z',prayer_location:{enabled:true,lat:31.45,lng:73.14,method:1,school:1},intensity:1,nags_enabled:false};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine')data=sourceTasks.map(([id,title,time])=>({id:id+'-task',title,kind:'one_off',effort:2,important:false,schedule_time:time,duration_min:20}));
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+today)data=sourceTasks.map(([id,,time])=>({id,task_id:id+'-task',occurrence_date:today,status:statuses[id],xp_awarded:0,coins_awarded:0,scheduled_at:id==='clock'?null:at(time),planned_clock:time,clock_override:false}));
    if(u.pathname.endsWith('/rest/v1/prayer_occurrences'))data=u.searchParams.get('occurrence_date')==='eq.'+today?prayers:[];
    if(u.pathname.endsWith('/rest/v1/prayer_daily_locks'))data={locked:false,early_attempts:0,locked_until:null};
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),args=req.postDataJSON();data={};
     if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
     else if(action==='complete_occurrence'||action==='uncomplete_occurrence'){writes.push(action);statuses.task=action==='complete_occurrence'?'done':'pending';}
     else if(/mark_prayer|create_task|purchase|award|move_reviewed|delete_task/.test(action))writes.push(action);
    }
    return route.fulfill({status:200,headers,json:data});
   });
   const tab=n=>page.getByRole('tab',{name:n,exact:true}),b=n=>page.getByRole('button',{name:n,exact:true});
   const row=n=>{const all=page.getByTestId('agenda-timeline').getByRole('button',{name:new RegExp('^Open '+n+' ·')});return n==='Private reminder'?all.first():all;};
   const shot=async key=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/'+key+'-'+w+'.png'});};
   const scrollParent=async loc=>{await loc.scrollIntoViewIfNeeded();};
   const paint=async loc=>loc.evaluate(el=>{const box=el.parentElement,head=[...el.querySelectorAll('[dir="auto"]')].find(n=>n.textContent?.trim()===el.getAttribute('aria-label')?.slice(5).split(' · ')[0]);return {surface:getComputedStyle(box).backgroundColor,ink:head?getComputedStyle(head).color:null};});
   const studyPaint=async (name)=>page.getByText(name,{exact:true}).evaluate(el=>({surface:getComputedStyle(el.parentElement).backgroundColor,ink:getComputedStyle(el).color}));
   await page.goto(site+'#/agenda');await page.getByRole('checkbox',{name:/Review chapter/}).waitFor();await tab('Timeline').tap();
   await row('Review chapter').waitFor();await row('Private reminder').getByText('16:10',{exact:true}).waitFor();await row('Asr').waitFor();await row('Dinner break').waitFor();await row('Portfolio deadline').waitFor();await row('Chosen follow-up').waitFor();
   assert.equal(await page.getByRole('checkbox',{name:/Private reminder|Dinner break|Asr|Old errand|Portfolio deadline|Mock exam|Chosen follow-up/}).count(),0);
   assert.equal(await page.getByText(/DO-NOT-EXPOSE|OTHER OWNER SECRET/).count(),0);
   // Both actions move together during the deliberately animated section reveal.
   // Separate boundingBox calls may sample different frames (observed in CI).
   // Measure them simultaneously only when the actual section is fully opaque.
   await page.clock.runFor(250);
   await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector('[data-testid="agenda-panel-motion"]')).opacity)>=.999);
   const [manage,privateAction]=await page.evaluate(()=>['Manage protected time','Private reminders'].map(label=>{const el=[...document.querySelectorAll('[role="button"]')].find(el=>el.textContent.trim()===label);if(!el)return null;const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};}));
   assert(manage&&privateAction&&manage.height>=44&&privateAction.height>=44&&Math.abs(manage.y-privateAction.y)<2&&manage.x+manage.width<=privateAction.x+1,'Related actions stay together at '+w+'px: '+JSON.stringify([manage,privateAction]));
   const sources=page.getByTestId('timeline-source-filter');
   const openFilter=sources.getByRole('button',{name:'Filter timeline sources'});
   const initialRows=await page.getByTestId('agenda-timeline').getByRole('button',{name:/^Open /}).count();
   await sources.getByText(initialRows+' of '+initialRows+' saved entries',{exact:true}).waitFor();
   await openFilter.tap();await sources.getByRole('radio',{name:'All entries',exact:true}).waitFor();
   assert.equal(await sources.getByRole('radio',{name:'All entries',exact:true}).getAttribute('aria-checked'),'true');
   const filterRects=await sources.getByRole('radio').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return [r.width,r.height,r.left,r.right];}));
   const expectedSources=['All entries','Tasks & routines','Study','Deadlines','X check-ins','Protected time','Prayer','Private reminders'];
   assert.deepEqual((await sources.getByRole('radio').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label')))).sort(),expectedSources.sort());
   assert.equal(filterRects.length,8);assert(filterRects.every(([width,height,left,right])=>width>=44&&height>=44&&left>=0&&right<=w));
   const sourcePaints=await sources.getByRole('radio').evaluateAll(nodes=>nodes.map(n=>({surface:getComputedStyle(n).backgroundColor,ink:getComputedStyle(n.querySelector('[dir=auto]')).color})));
   assert(new Set(sourcePaints.map(x=>x.surface)).size>=6);assert(sourcePaints.every(x=>contrast(x.surface,x.ink)>=4.5));
   await sources.scrollIntoViewIfNeeded();await shot('timeline-source-choices');
   await sources.getByRole('radio',{name:'Study',exact:true}).tap();await row('Regression').waitFor();
   assert.equal(await row('Review chapter').count(),0);assert.equal(await row('Dinner break').count(),0);
   assert.equal(await row('Portfolio deadline').count(),0);assert.equal(await row('Asr').count(),0);
   await sources.getByText('4 of '+initialRows+' saved entries',{exact:true}).waitFor();
   await sources.scrollIntoViewIfNeeded();await shot('timeline-study-filtered');
   await openFilter.tap();await sources.getByRole('radio',{name:'Private reminders',exact:true}).tap();
   await row('Private reminder').waitFor();assert.equal(await row('Regression').count(),0);
   assert.equal(await page.getByText(/DO-NOT-EXPOSE|OTHER OWNER SECRET/).count(),0);
   await openFilter.tap();await sources.getByRole('radio',{name:'Deadlines',exact:true}).tap();await row('Portfolio deadline').waitFor();
   assert.equal(await row('Review chapter').count(),0);assert.equal(await row('Private reminder').count(),0);
   await openFilter.tap();await sources.getByRole('radio',{name:'X check-ins',exact:true}).tap();await row('Chosen follow-up').waitFor();
   assert.equal(await row('Portfolio deadline').count(),0);assert.equal(await page.getByTestId('agenda-timeline').getByRole('checkbox').count(),0);
   await sources.getByText('1 of '+initialRows+' saved entries',{exact:true}).waitFor();
   assert.match(await row('Chosen follow-up').getAttribute('aria-label'),/Optional follow-up$/);
   await row('Chosen follow-up').getByText('Check-in',{exact:true}).waitFor();
   await row('Chosen follow-up').scrollIntoViewIfNeeded();await shot('timeline-checkin-filtered');
   await row('Chosen follow-up').tap();await page.getByRole('heading',{name:'Chosen follow-up',exact:true}).waitFor();await b('Log progress').waitFor();await b('Back to Timeline').tap();await row('Chosen follow-up').waitFor();
   // Returning to the canonical Timeline may recreate the source filter.
   if(await sources.getByRole('button',{name:'Clear source filter'}).count())await sources.getByRole('button',{name:'Clear source filter'}).tap();
   await row('Review chapter').waitFor();
   assert.equal(await page.getByTestId('agenda-timeline').getByRole('button',{name:/^Open /}).count(),initialRows);
   assert.deepEqual(writes,[]);
   await sources.scrollIntoViewIfNeeded();
   await shot('timeline-top');await scrollParent(row('Regression'));await shot('timeline-mixed');
   await tab('Study').tap();const summary=page.getByTestId('study-today-summary'),priority=page.getByTestId('study-priority-block');
   await summary.getByText('15 / 70 min',{exact:true}).waitFor();await priority.getByText('Regression',{exact:true}).waitFor();await shot('study-top');
   await scrollParent(page.getByText('Old notes',{exact:true}).locator('..'));await shot('study-status');
   const sp=await Promise.all(['Regression','Test cases','Old notes','Mock exam'].map(studyPaint));assert.equal(new Set(sp.map(x=>x.surface)).size,4);assert(sp.every(x=>contrast(x.surface,x.ink)>=4.5));
   await tab('Timeline').tap();await row('Review chapter').waitFor();
   const nameList=['Review chapter','Regression','Asr','Dinner break','Portfolio deadline','Private reminder','Submit outline','Old errand','Unverified clock','Chosen follow-up'];
   const paints=await Promise.all(nameList.map(n=>paint(row(n))));assert(new Set(paints.map(x=>x.surface)).size>=7,'Distinct schedule sources and statuses');assert(paints.every(x=>x.ink&&contrast(x.surface,x.ink)>=4.5));
   assert.match(await row('Submit outline').getAttribute('aria-label'),/Done$/);assert.match(await row('Old errand').getAttribute('aria-label'),/Skipped$/);await row('Portfolio deadline').getByText('Due',{exact:true}).waitFor();
   await row('Unverified clock').getByText('Review',{exact:true}).waitFor();
   const toggle=page.getByRole('checkbox',{name:'Complete task: Review chapter',exact:true});await toggle.tap();await page.getByRole('checkbox',{name:'Undo task: Review chapter',exact:true}).waitFor();assert.equal((await paint(row('Review chapter'))).surface,paints[6].surface);
   await page.getByRole('checkbox',{name:'Undo task: Review chapter',exact:true}).tap();await toggle.waitFor();
   await row('Regression').tap();await b('All study sessions').waitFor();await page.getByRole('checkbox',{name:'Studied: Regression',exact:true}).waitFor();await b('All study sessions').tap();await priority.waitFor();
   await b('Edit study: Boundary values').tap();const draft=page.getByRole('textbox',{name:'Study topic',exact:true});await draft.fill('Exact unsaved draft');
   await page.getByRole('checkbox',{name:'Studied: Regression',exact:true}).tap();await priority.getByText('Boundary values',{exact:true}).waitFor();assert.equal(await draft.inputValue(),'Exact unsaved draft');
   await page.getByRole('checkbox',{name:'Studied: Regression',exact:true}).tap();await priority.getByText('Regression',{exact:true}).waitFor();assert.equal(await draft.inputValue(),'Exact unsaved draft');await b('Cancel edit').tap();
   await tab('Timeline').tap();await row('Regression').waitFor();await page.getByRole('checkbox',{name:'Complete study: Regression',exact:true}).tap();await page.getByRole('checkbox',{name:'Undo study: Regression',exact:true}).waitFor();await page.getByRole('checkbox',{name:'Undo study: Regression',exact:true}).tap();
   await row('Portfolio deadline').tap();await page.getByRole('heading',{name:'Portfolio deadline',exact:true}).waitFor();await b('Back to Timeline').tap();await row('Portfolio deadline').waitFor();
   await row('Dinner break').tap();const editor=page.getByTestId('protected-time-editor');await editor.waitFor();assert.equal(await editor.getByRole('textbox',{name:'Window name',exact:true}).inputValue(),'Dinner break');assert.equal(await editor.getByRole('radio',{name:'Meal break',exact:true}).getAttribute('aria-checked'),'true');assert.equal(await page.getByText(/DO-NOT-EXPOSE|OTHER OWNER SECRET/).count(),0);
   assert.deepEqual(writes,['complete_occurrence','uncomplete_occurrence']);assert(!requests.some(x=>/DO-NOT-EXPOSE|OTHER OWNER SECRET/.test(x)));assert.deepEqual(errors,[]);
   console.log(w+'px Timeline/Study visual hierarchy, source/status contrast, exact toggle/undo, linked route, private generic metadata and retained draft PASS');
  }catch(e){await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
