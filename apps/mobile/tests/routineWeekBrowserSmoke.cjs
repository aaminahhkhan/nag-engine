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
 const page=await ctx.newPage();const errors=[],calls=[];let routine=null, rejectEdit=false,loseEdit=false,remoteConflict=false,staleProjection=0,today='2026-12-23';const prepared=[],receipts=new Map(),stops=new Map();let loseStop=false,archiveCount=0;const privateKey="@lifequest/protected-time/v1/"+user.id,projectionToken="0123456789abcdef0123456789abcdef";const routineId="00000000-0000-4000-8000-000000000042",revision="00000000-0000-4000-8000-000000000043";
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
       if(name==='review_routine_edit_projection'){
         const task=args.p_review;assert.equal(args.expected_owner,user.id);assert.equal(task.series.id,routineId);
         assert(!JSON.stringify(args).includes('Private class secret'));
         const {projection_token,conflict_policy,...proposal}=task;
         const rows=Array.from({length:365},(_,i)=>dayOffset(today,i+1)).filter(day=>task.days.includes(weekday(day))).map(day=>({day,clock:task.clock+':00',at:new Date(day+'T'+task.clock+':00+05:00').toISOString()}));
         data={outcome:'review',owner_id:user.id,day:today,zone:'Asia/Karachi',task_id:routineId,revision:task.series.revision,proposal,rows,token:staleProjection&&++staleProjection===3?'f'.repeat(32):projectionToken};
       }
       if(name==='save_reviewed_task_creation'){
         calls.push({name,args});assert.equal(args.expected_owner,user.id);assert.equal(args.expected_zone,'Asia/Karachi');assert.equal(args.expected_today,today);
         const task=args.p_review;assert.equal(task.kind,'routine');
         const identity={zone:args.expected_zone,today:args.expected_today,task};
         const previous=receipts.get(args.p_request_id);
         if(previous){assert.deepEqual(previous.review,identity);data=previous;}
         else if(task.series){
          assert.equal(task.series.id,routineId);assert.equal(task.series.revision,revision);assert.deepEqual(task.series.days,[1,5]);assert.deepEqual(task.days,[4]);assert.equal(task.series.clock,'19:00:00');assert.equal(task.clock,'18:15');assert.equal(task.projection_token,projectionToken);assert(!JSON.stringify(args).includes('Private class secret'));assert(!('private_ack_token' in task));
          if(remoteConflict&&task.conflict_policy==='check'){remoteConflict=false;data={owner_id:user.id,request_id:args.p_request_id,outcome:'conflict',review:identity,conflict_day:'2027-02-04'};}
          else if(rejectEdit){rejectEdit=false;data={owner_id:user.id,request_id:args.p_request_id,outcome:'series_changed',review:identity};}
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
       if(name==='delete_task')throw Error('Routine stop must never fall back to ID-only delete_task');
       if(name==='stop_reviewed_routine'){
        calls.push({name,args});assert.equal(args.expected_owner,user.id);assert.equal(args.expected_today,today);assert.equal(args.expected_zone,'Asia/Karachi');assert.equal(args.p_source.id,routineId);
        const prior=stops.get(args.p_request_id);
        if(prior){assert.deepEqual(args,prior.args);data=prior.result;}
        else{
         const source=routine?{id:routine.id,revision:routine.offline_revision,start:routine.routine_start_date,title:routine.title,effort:routine.effort,important:routine.important,duration:routine.duration_min,clock:routine.schedule_time,days:routine.recurrence.days}:null;
         const base={owner_id:user.id,request_id:args.p_request_id,task_id:routineId,revision:args.p_source.revision,day:today,zone:'Asia/Karachi'};
         if(source&&JSON.stringify(source)===JSON.stringify(args.p_source)){routine=null;archiveCount++;data={...base,outcome:'stopped',pending_removed:2};}
         else data={...base,outcome:'series_changed'};
         stops.set(args.p_request_id,{args,result:data});
        }
        if(loseStop){loseStop=false;return route.fulfill({json:{message:'response lost'},headers,status:503});}
       }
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
   const scheduled=page.getByTestId('agenda-upcoming-scheduled'),definitions=page.getByTestId('agenda-upcoming-routines');
   await scheduled.waitFor();assert.equal(await tab('Scheduled tasks').getAttribute('aria-selected'),'true');
   assert.equal(await scheduled.getByText('Read together',{exact:true}).count(),2,'Two real upcoming occurrences, not the routine definition');
   assert.equal(await definitions.count(),0);
   assert.equal(await scheduled.locator('[data-testid^="agenda-upcoming-date-"]').count(),2);
   const dateIds=await scheduled.locator('[data-testid^="agenda-upcoming-date-"]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('data-testid')));
   assert.deepEqual(dateIds,[...dateIds].sort(),'calendar date groups chronological');
   const later=btn('See later dates');await later.waitFor();
   const before=await later.boundingBox(),first=await scheduled.locator('[data-testid^="agenda-upcoming-date-"]').first().boundingBox();
   assert(before&&first&&before.y<first.y,'Plan ahead actions precede the scheduled list');
   if(process.env.LIFEQUEST_QA_SHOTS)await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/upcoming-scheduled-'+width+'.png'});
   await tab('Scheduled tasks').focus();await page.keyboard.press('ArrowRight');
   await definitions.waitFor();assert.equal(await tab('Routines').getAttribute('aria-selected'),'true');
   assert.equal(await scheduled.count(),0);assert.equal(await later.count(),0);
   assert.equal(await definitions.getByText('Read together',{exact:true}).count(),1);
   if(process.env.LIFEQUEST_QA_SHOTS)await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/upcoming-routines-'+width+'.png'});
   await tab('Scheduled tasks').tap();await scheduled.waitFor();assert.equal(await definitions.count(),0);
   await tab('Routines').tap();
   assert.equal(calls.length,1,'Navigating focused views must not change any saved task');
   await btn('Edit routine Read together').waitFor();
   await btn('Edit routine Read together').scrollIntoViewIfNeeded();
   await page.getByText('Mon · Fri · 19:00',{exact:true}).waitFor();
   assert.equal(await page.getByText('Read together',{exact:true}).count(),1,'Only the routine definition in its dedicated view');
   await btn('Edit routine Read together').tap();
   await page.getByText('Repeat · Mon · Fri',{exact:true}).waitFor();
   await checkDay('Monday').tap();await checkDay('Friday').tap();await checkDay('Thursday').tap();
   await page.getByRole('textbox',{name:'Schedule time'}).fill('18:15');
   await page.getByTestId('routine-clock-review').getByText(/Saved clock: 19:00 · Proposed: 18:15/).waitFor();
   rejectEdit=true;await btn('Save changes').tap();await page.getByRole('dialog').getByText('This routine changed. Close the form, refresh Agenda, and try again.',{exact:true}).waitFor();
   await btn('Close').tap();
   await page.evaluate(({key})=>localStorage.setItem(key,JSON.stringify({version:1,entries:[{id:'late-private-class',kind:'class',title:'Private class secret',day:'2027-01-28',time:'18:20',minutes:30}]})),{key:privateKey});
   await page.reload();await tab('Coming up').tap();await tab('Routines').tap();await btn('Edit routine Read together').tap();
   await checkDay('Monday').tap();await checkDay('Friday').tap();await checkDay('Thursday').tap();
   await page.getByRole('textbox',{name:'Schedule time'}).fill('18:15');
   if(process.env.LIFEQUEST_QA_SHOTS)await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/routine-clock-edit-'+width+'.png'});
   staleProjection=1;await btn('Save changes').tap();
   await page.getByText('This routine or an individual occurrence changed. Close the form and review it again.',{exact:true}).waitFor();
   assert.equal(calls.length,2,'stale projection never sends edit');staleProjection=0;
   await btn('Save changes').tap();
   await page.getByText(/overlaps a saved study or private commitment near 2027-01-28/).waitFor();
   assert.equal(calls.length,2,'no edit sent until private conflict reviewed');
   // Private conflict acknowledgements are exact to the local snapshot, not
   // a blanket exemption when a peer modifies private commitments.
   await page.evaluate(k=>{const x=JSON.parse(localStorage.getItem(k));x.entries.push({id:'another-private-class',kind:'rest',title:'Another private secret',day:'2027-02-04',time:'18:20',minutes:20});localStorage.setItem(k,JSON.stringify(x));},privateKey);
   await btn('Keep overlapping time').tap();
   await page.getByText(/Saved private commitments could not be verified|Your private commitments changed|Your private plan changed/).waitFor();
   assert.equal(calls.length,2,'changed private snapshot needs new review');
   await page.reload();await tab('Coming up').tap();await tab('Routines').tap();await btn('Edit routine Read together').tap();
   await checkDay('Monday').tap();await checkDay('Friday').tap();await checkDay('Thursday').tap();
   await page.getByRole('textbox',{name:'Schedule time'}).fill('18:15');
   remoteConflict=true;await btn('Save changes').tap();
   await page.getByText(/overlaps a saved study or private commitment near 2027-01-28/).waitFor();
   await btn('Keep overlapping time').tap();
   await page.getByText(/overlaps a saved scheduled task or routine near 2027-02-04/).waitFor();
   if(process.env.LIFEQUEST_QA_SHOTS)await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/routine-year-conflict-'+width+'.png'});
   loseEdit=true;await btn('Keep overlapping time').tap();await page.getByText('The save was not confirmed. Retry this exact task; it will not be added twice.',{exact:true}).waitFor();
   await page.reload();await tab('Today').tap();await btn('Add task').tap();
   await page.getByText('Edit existing routine · Read together',{exact:true}).waitFor();
   await btn('Retry same task').tap();await tab('Coming up').tap();await tab('Routines').tap();await page.getByText('Thu · 18:15',{exact:true}).waitFor();
   assert.equal(await page.getByText('Read together',{exact:true}).count(),1);await tab('Scheduled tasks').tap();await scheduled.getByText('Read together',{exact:true}).waitFor();assert.equal(await scheduled.getByText('Read together',{exact:true}).count(),1);
   await page.reload();await tab('Coming up').tap();await tab('Routines').tap();await btn('Stop routine Read together').waitFor();
   const stopReview=page.getByTestId('routine-stop-review');
   await btn('Stop routine Read together').tap();await stopReview.waitFor();await tab('Scheduled tasks').tap();await tab('Routines').tap();assert.equal(await stopReview.count(),0);
   await btn('Stop routine Read together').tap();await btn('Keep routine').tap();assert.equal(calls.filter(c=>c.name==='stop_reviewed_routine').length,0);
   await btn('Stop routine Read together').tap();await stopReview.getByText('Read together',{exact:true}).waitFor();await stopReview.getByText('Thu · 18:15',{exact:true}).waitFor();
   assert.equal(await definitions.count(),0);assert.equal(await btn('Add task').count(),0,'Focused stop review suppresses the unrelated Add task dock');const target=await btn('Stop routine').boundingBox(),keep=await btn('Keep routine').boundingBox(),panel=await stopReview.boundingBox();assert(target&&keep&&panel&&target.height>=44&&keep.height>=44&&target.x>=panel.x&&target.x+target.width<=panel.x+panel.width+1&&target.x+target.width<=width&&keep.y>target.y&&target.y+target.height<=height,'Focused vertical review actions must stay within the phone');assert.equal(await stopReview.evaluate(el=>getComputedStyle(el).flexDirection),'column');
   if(process.env.LIFEQUEST_QA_SHOTS)await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/routine-stop-review-'+width+'.png'});
   // A peer changes the definition while the real first editor's stop is open.
   routine={...routine,title:'Peer revised',recurrence:{days:[3,4]},offline_revision:'00000000-0000-4000-8000-000000000045'};
   await btn('Stop routine').tap();await stopReview.getByText(/The saved routine or calendar changed/).waitFor();assert.equal(archiveCount,0);assert.equal(await btn('Stop routine').count(),0);
   await btn('Close review').tap();await definitions.getByText('Peer revised',{exact:true}).waitFor();
   // Today's task action opens the same reviewed routine, not the legacy ID-only delete.
   await tab('Today').tap();await btn('Actions for Peer revised').tap();await btn('Delete Peer revised').tap();await stopReview.getByText('Peer revised',{exact:true}).waitFor();await stopReview.getByText('Wed · Thu · 18:15',{exact:true}).waitFor();
   loseStop=true;await btn('Stop routine').tap();await stopReview.getByText(/The stop result could not be confirmed/).waitFor();assert.equal(archiveCount,1);
   await btn('Stop routine').tap();await page.getByText('No routines yet',{exact:true}).waitFor();await tab('Scheduled tasks').tap();await page.getByText('Nothing coming up',{exact:true}).waitFor();
   assert.equal(archiveCount,1);const requests=calls.filter(c=>c.name==='stop_reviewed_routine');assert.equal(requests.length,3);assert.deepEqual(requests[1].args,requests[2].args);
   assert.deepEqual(calls.map(c=>c.name),['save_reviewed_task_creation','save_reviewed_task_creation','save_reviewed_task_creation','save_reviewed_task_creation','stop_reviewed_routine','stop_reviewed_routine','stop_reviewed_routine']);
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
   assert.equal(calls.length,7);await btn('Close').tap();
   assert.deepEqual(errors,[]);
   console.log('Selected weekday routine browser PASS',width,height);
 } catch(e){await page.screenshot({path:'/tmp/routine-failure-'+width+'.png'});throw e;}finally{await ctx.close();}
}
(async()=>{const browser=await chromium.launch({headless:true});try{for(const [w,h] of [[320,700],[390,844],[430,932]])await check(browser,w,h);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
