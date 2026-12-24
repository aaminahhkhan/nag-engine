const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs');
const url=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/';
const user={id:'00000000-0000-4000-8000-000000000041',aud:'authenticated',role:'authenticated',email:'routine@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'};
const session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const dayOffset=(day,n)=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const weekday=day=>((new Date(day+'T00:00:00Z').getUTCDay()+6)%7)+1;
async function check(browser,width,height){
 const ctx=await browser.newContext({viewport:{width,height},timezoneId:'Asia/Karachi',isMobile:true,hasTouch:true});
 const page=await ctx.newPage();const errors=[],calls=[];let routine=null, rejectEdit=false,loseEdit=false,today='2026-12-23';const prepared=[],receipts=new Map();const routineId="00000000-0000-4000-8000-000000000042",revision="00000000-0000-4000-8000-000000000043";
 page.on('pageerror',e=>errors.push(e.message));
 const row=day=>({id:'routine-'+day,task_id:routineId,occurrence_date:day,status:'pending',xp_awarded:0,coins_awarded:0,scheduled_at:new Date(day+'T'+routine.schedule_time.slice(0,5)+':00+05:00').toISOString(),planned_clock:routine.schedule_time,clock_override:false});
 try{
   await page.clock.install({time:new Date('2026-12-23T10:00:00+05:00')});
   await page.addInitScript(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),session);
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
     const u=new URL(route.request().url()),method=route.request().method();
     const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
     if(method==='OPTIONS')return route.fulfill({status:200,headers});
     let data=[];
     if(u.pathname==='/auth/v1/user')data=user;
     if(u.pathname.endsWith('/rest/v1/profiles'))data={display_name:'Nora',gender:'unset',timezone:'Asia/Karachi',onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:2,quiet_hours_start:null,quiet_hours_end:null,nags_enabled:false};
     if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
     if(u.pathname.endsWith('/rest/v1/tasks'))data=routine?[routine]:[];
     if(u.pathname.endsWith('/rest/v1/task_occurrences')&&routine){
       const dates=u.searchParams.get('occurrence_date')?.startsWith('eq.')?[today]:Array.from({length:6},(_,i)=>dayOffset(today,i+1));
       data=dates.filter(d=>routine.recurrence.days.includes(weekday(d))).map(row);
     }
     if(u.pathname.includes('/rpc/')){
       const name=u.pathname.split('/').at(-1),args=route.request().postDataJSON();
       data={};
       if(name==='prepare_routine_week'){assert.equal(args.p_date,today);prepared.push(args.p_date);data=0;}
       if(name==='save_reviewed_task_creation'){
         calls.push({name,args});assert.equal(args.expected_owner,user.id);assert.equal(args.expected_zone,'Asia/Karachi');assert.equal(args.expected_today,today);
         const task=args.p_review;assert.equal(task.kind,'routine');
         const identity={zone:args.expected_zone,today:args.expected_today,task};
         const previous=receipts.get(args.p_request_id);
         if(previous){assert.deepEqual(previous.review,identity);data=previous;}
         else if(task.series){
          assert.equal(task.series.id,routineId);assert.equal(task.series.revision,revision);assert.deepEqual(task.series.days,[1,5]);assert.deepEqual(task.days,[4]);assert.equal(task.series.clock,'19:00:00');assert.equal(task.clock,'18:15');
          if(rejectEdit){rejectEdit=false;data={owner_id:user.id,request_id:args.p_request_id,outcome:'series_changed',review:identity};}
          else{routine={...routine,title:task.title,effort:task.effort,important:task.important,duration_min:task.duration,schedule_time:task.clock+':00',recurrence:{days:task.days},offline_revision:'00000000-0000-4000-8000-000000000044'};data={owner_id:user.id,request_id:args.p_request_id,outcome:'saved',task_id:routineId,occurrence_id:null,review:identity};}
          receipts.set(args.p_request_id,data);
          if(loseEdit){loseEdit=false;return route.fulfill({json:{message:'response lost'},headers,status:503});}
         }else{
          assert.equal(task.conflict_policy,'check');assert.deepEqual(task.days,[1,5]);
          routine={id:routineId,title:task.title,kind:'routine',effort:task.effort,important:task.important,schedule_time:task.clock+':00',duration_min:task.duration,recurrence:{days:task.days},offline_revision:revision,routine_start_date:null};
          data={owner_id:user.id,request_id:args.p_request_id,outcome:'saved',task_id:routineId,occurrence_id:null,review:identity};
          receipts.set(args.p_request_id,data);
         }
       }
       if(name==='reviewed_task_creation_status'){data=receipts.get(args.p_request_id)??{owner_id:user.id,request_id:args.p_request_id,outcome:'none'};}
       if(name==='delete_task'){calls.push({name,args});assert.equal(args.p_task_id,routineId);routine=null;}
     }
     await route.fulfill({json:data,headers,status:200});
   });
   const btn=name=>page.getByRole('button',{name,exact:true});
   const tab=name=>page.getByRole('tab',{name,exact:true});
   const checkDay=name=>page.getByRole('checkbox',{name,exact:true});
   await page.goto(url+'#/agenda');
   await btn('Add task').tap();
   await page.getByRole('textbox',{name:'Task title'}).fill('Read together');
   await page.getByRole('radio',{name:'Routine',exact:true}).tap();
   await btn('Weekdays').tap();
   await checkDay('Tuesday').tap();await checkDay('Wednesday').tap();await checkDay('Thursday').tap();
   await page.getByText('Repeat · Mon · Fri',{exact:true}).waitFor();
   assert.equal(await checkDay('Monday').getAttribute('aria-checked'),'true');
   assert.equal(await checkDay('Sunday').getAttribute('aria-checked'),'false');
   const submit=page.getByRole('button',{name:'Add task',exact:true}).last();
   await checkDay('Monday').tap();await checkDay('Friday').tap();
   await submit.tap();await page.getByText('Choose at least one day for this routine.',{exact:true}).waitFor();
   assert.equal(calls.length,0);
   await checkDay('Monday').tap();await checkDay('Friday').tap();
   await page.getByRole('textbox',{name:'Schedule time'}).fill('19:00');
   await page.getByRole('textbox',{name:'Work time in minutes'}).fill('15');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   if(process.env.LIFEQUEST_QA_SHOTS){fs.mkdirSync(process.env.LIFEQUEST_QA_SHOTS,{recursive:true});await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/routine-create-'+width+'.png'});}
   await submit.tap();await page.getByRole('heading',{name:'No tasks today',exact:false}).or(page.getByText('No tasks today',{exact:true})).waitFor();
   await tab('Coming up').tap();
   await btn('Edit routine Read together').waitFor();
   await btn('Edit routine Read together').scrollIntoViewIfNeeded();
   await page.getByText('Mon · Fri · 19:00',{exact:true}).waitFor();
   assert.equal(await page.getByText('Read together',{exact:true}).count(),3,'Two real upcoming occurrences plus the routine definition');
   await btn('Edit routine Read together').tap();
   await page.getByText('Repeat · Mon · Fri',{exact:true}).waitFor();
   await checkDay('Monday').tap();await checkDay('Friday').tap();await checkDay('Thursday').tap();
   await page.getByRole('textbox',{name:'Schedule time'}).fill('18:15');
   await page.getByTestId('routine-clock-review').getByText(/Saved clock: 19:00 · Proposed: 18:15/).waitFor();
   rejectEdit=true;await btn('Save changes').tap();await page.getByRole('dialog').getByText('This routine changed. Close the form, refresh Agenda, and try again.',{exact:true}).waitFor();
   await btn('Close').tap();await btn('Edit routine Read together').tap();
   await checkDay('Monday').tap();await checkDay('Friday').tap();await checkDay('Thursday').tap();
   await page.getByRole('textbox',{name:'Schedule time'}).fill('18:15');
   if(process.env.LIFEQUEST_QA_SHOTS)await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/routine-clock-edit-'+width+'.png'});
   loseEdit=true;await btn('Save changes').tap();await page.getByText('The save was not confirmed. Retry this exact task; it will not be added twice.',{exact:true}).waitFor();
   await page.reload();await tab('Today').tap();await btn('Add task').tap();
   await page.getByText('Edit existing routine · Read together',{exact:true}).waitFor();
   await btn('Retry same task').tap();await tab('Coming up').tap();await page.getByText('Thu · 18:15',{exact:true}).waitFor();
   assert.equal(await page.getByText('Read together',{exact:true}).count(),2);
   await page.reload();await tab('Coming up').tap();await btn('Stop routine Read together').waitFor();
   await btn('Stop routine Read together').tap();await btn('Keep routine').tap();assert.equal(calls.filter(c=>c.name==='delete_task').length,0);
   await btn('Stop routine Read together').tap();await btn('Stop routine').tap();
   await page.getByText('Nothing coming up',{exact:true}).waitFor();
   assert.deepEqual(calls.map(c=>c.name),['save_reviewed_task_creation','save_reviewed_task_creation','save_reviewed_task_creation','delete_task']);
   await tab('Today').tap();await btn('Add task').tap();
   await page.getByRole('textbox',{name:'Task title'}).fill('Stale form after midnight');
   await page.getByRole('textbox',{name:'Schedule time'}).fill('18:30');
   today='2026-12-24';
   await page.clock.fastForward(15*60*60*1000);
   const dateLabel=await page.evaluate(()=>new Intl.DateTimeFormat(undefined,{weekday:'short',day:'numeric',month:'long',timeZone:'Asia/Karachi'}).format(new Date('2026-12-24T01:00:00+05:00')));
   await page.getByText(dateLabel,{exact:true}).waitFor();
   for(let attempts=0;attempts<20&&!prepared.includes(today);attempts++)await page.waitForTimeout(100);
   assert.ok(prepared.includes(today),'An active app re-prepares the rolling week across profile midnight');
   await page.getByRole('button',{name:'Add task',exact:true}).last().tap();
   await page.getByText('Your calendar changed. Close this editor and review the task again.',{exact:true}).waitFor();
   assert.equal(calls.length,4);await btn('Close').tap();
   assert.deepEqual(errors,[]);
   console.log('Selected weekday routine browser PASS',width,height);
 } catch(e){await page.screenshot({path:'/tmp/routine-failure-'+width+'.png'});throw e;}finally{await ctx.close();}
}
(async()=>{const browser=await chromium.launch({headless:true});try{for(const [w,h] of [[320,700],[390,844],[430,932]])await check(browser,w,h);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
