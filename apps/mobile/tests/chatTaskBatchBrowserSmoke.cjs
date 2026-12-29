const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/';
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-chat-batch-shots';
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true});
 try {
  for(const [w,h] of [[320,700],[390,844],[430,900]]){
   const ctx=await browser.newContext({viewport:{width:w,height:h},timezoneId:w===430?'UTC':'Asia/Karachi',locale:'en-GB',isMobile:true,hasTouch:true});
   try{
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const today='2026-12-23', tomorrow='2026-12-24', user={id:'00000000-0000-4000-8000-000000000001',aud:'authenticated',role:'authenticated',email:'batch-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
    const other={...user,id:'00000000-0000-4000-8000-000000000002',email:'other-qa@example.invalid'};
    let currentUser=user;
    const profile={display_name:'Nora',gender:'unset',timezone:'Asia/Karachi',onboarded_at:today+'T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
    const fixture={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
    await page.clock.install({time:new Date(today+'T23:50:00+05:00')});
    await page.addInitScript(session=>{
      if(location.hostname!=='127.0.0.1')return;
      if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session));
    },fixture);
    let attempts=0,canonical=[],receipt=null;
    const sent=[];
    await ctx.route('https://lifequest-demo.invalid/**',async route=>{
      const u=new URL(route.request().url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
      const reply=(data,status=200)=>route.fulfill({json:data,headers,status});
      if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});
      let data=[];
      if(u.pathname==='/auth/v1/user')data=currentUser;
      if(u.pathname.endsWith('/rest/v1/profiles'))data=profile;
      if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
      if(u.pathname.endsWith('/rest/v1/tasks'))data=(u.searchParams.get('kind')==='eq.routine'||currentUser.id!==user.id?[]:canonical).map(x=>({id:x.id,title:x.title,kind:'one_off',effort:x.effort,important:x.important,schedule_time:null,duration_min:x.durationMinutes}));
      if(u.pathname.endsWith('/rest/v1/task_occurrences')){
        const queries=u.searchParams.getAll('occurrence_date');
        data=canonical.filter(x=>currentUser.id===user.id&&queries.every(q=>q.startsWith('eq.')?q.slice(3)===x.day:q.startsWith('gt.')?x.day>q.slice(3):q.startsWith('lte.')?x.day<=q.slice(4):true)).map(x=>({id:'occ-'+x.id,task_id:x.id,occurrence_date:x.day,status:'pending',xp_awarded:0,coins_awarded:0,scheduled_at:null}));
      }
      if(u.pathname.includes('/rpc/')){
        const action=u.pathname.split('/').at(-1);data={};
        if(action==='create_chat_task_batch'){
          const input=route.request().postDataJSON();attempts++;sent.push(input);
          assert.equal(input.p_expected_owner,user.id);
          if(input.p_rows[0].title==='Old review only'){
            assert.equal(input.p_expected_zone,null);assert.equal(input.p_expected_day,null);
            return reply({code:'40001',message:'The saved task batch has no verified calendar. Review the tasks again.'},400);
          }
          assert.equal(input.p_expected_zone,'Asia/Karachi');assert.equal(input.p_expected_day,today);
          if(input.p_rows[0].title==='Stale server calendar')return reply({code:'40001',message:'The saved calendar changed. Refresh and review the task again.'},400);
          if(input.p_rows[0].title==='Prepare notes'){
            assert.deepEqual(input.p_rows,[{title:'Prepare notes',day:tomorrow,effort:2,important:false,durationMinutes:25}]);
            assert(!canonical.some(x=>x.id==='dated-task'));
            canonical.push({...input.p_rows[0],id:'dated-task'});
            return reply({task_ids:['dated-task'],created:true});
          }
          if(input.p_rows[0].title==='Expired review')return reply({code:'22023',message:'Choose a date from today through the next year.'},400);
          if(!receipt){
            assert.deepEqual(input.p_rows,[{title:'Read notes',day:today,effort:5,important:true,durationMinutes:25},{title:'Check tests and marks',day:tomorrow,effort:2,important:false,durationMinutes:null}]);
            canonical=input.p_rows.map((x,i)=>({...x,id:'task-'+i}));
            receipt={task_ids:canonical.map(x=>x.id),created:true};
            // Server committed, but client never receives the response.
            return reply({message:'simulated lost response'},503);
          }
          assert.deepEqual(input,sent[0],'retry must use exact payload and request ID');
          return reply({...receipt,created:false});
        }
      }
      return reply(data);
    });
    const message=page.getByRole('textbox',{name:'Message X',exact:true});
    const send=async(text)=>{await message.fill(text);await page.getByRole('button',{name:'Send message',exact:true}).tap()};
    const goChat=async()=>{await page.goto(site+'#/chat');await page.reload();await message.waitFor()};
    await goChat();
    await page.getByRole('button',{name:'Quick actions',exact:true}).tap();await page.getByRole('tab',{name:'Tasks',exact:true}).tap();await page.getByRole('button',{name:'Draft several tasks',exact:true}).tap();
    // Wait for local recovery check, then ensure ambiguity never triggers a write.
    await send('Add tasks: Read tomorrow at 5; Check tests');
    await page.getByText(/List two to eight tasks separated by semicolons/).waitFor();
    await send('Add tasks: Read tomorrow; Check tests');
    const compact=page.getByTestId('chat-task-batch');await compact.waitFor();
    assert.equal(await compact.getByRole('textbox').count(),0);
    await compact.getByRole('button',{name:'Edit task 1',exact:true}).tap();
    assert.equal(await compact.getByRole('textbox',{name:'Task 1 date'}).inputValue(),tomorrow);
    await compact.getByRole('button',{name:'Edit task 2',exact:true}).tap();
    assert.equal(await compact.getByRole('textbox',{name:'Task 1 date'}).count(),0);
    assert.equal(await compact.getByRole('textbox',{name:'Task 2 date'}).inputValue(),today);
    await compact.getByRole('button',{name:'Discard task review',exact:true}).tap();await compact.waitFor({state:'hidden'});
    assert.equal(attempts,0);
    await send('Add tasks: A future task tomorrow; Another future task on Friday');await compact.waitFor();
    await page.clock.setSystemTime(new Date(tomorrow+'T00:01:00+05:00'));
    await compact.getByRole('button',{name:'Add 2 selected tasks',exact:true}).tap();
    await compact.getByText(/profile day or time zone changed/).waitFor();assert.equal(attempts,0);
    await compact.getByRole('button',{name:'Discard task review',exact:true}).tap();await compact.waitFor({state:'hidden'});
    await page.clock.setSystemTime(new Date(today+'T23:50:00+05:00'));await goChat();
    // Even a plain review with every edited row still in the future is
    // calendar-bound; it is not reinterpreted after profile midnight.
    await send('Add tasks: Plain calendar one; Plain calendar two');await compact.waitFor();
    await compact.getByRole('textbox',{name:'Task 1 date'}).fill(tomorrow);
    await compact.getByRole('textbox',{name:'Task 2 date'}).fill(tomorrow);
    await page.clock.setSystemTime(new Date(tomorrow+'T00:01:00+05:00'));
    await compact.getByRole('button',{name:'Add 2 selected tasks',exact:true}).tap();
    await compact.getByText(/profile day or time zone changed/).waitFor();assert.equal(attempts,0);
    await compact.getByRole('button',{name:'Discard task review',exact:true}).tap();
    await page.clock.setSystemTime(new Date(today+'T23:50:00+05:00'));await goChat();
    await send('Add tasks: Read notes for an hour; Check tests and marks; Buy pencils');
    const review=page.getByTestId('chat-task-batch');
    await review.waitFor();
    assert.equal(attempts,0);
    assert.equal(await review.getByRole('textbox',{name:'Task 1 minutes',exact:true}).inputValue(),'60');
    await review.getByRole('textbox',{name:'Task 1 minutes',exact:true}).fill('25');
    await review.getByRole('radio',{name:'Task 1 effort 5',exact:true}).tap();
    await review.getByRole('checkbox',{name:'Task 1 important',exact:true}).tap();
    await review.getByRole('checkbox',{name:'Include task 3',exact:true}).tap();
    await review.getByRole('textbox',{name:'Task 2 date',exact:true}).fill('2026-02-30');
    await review.getByRole('button',{name:'Add 2 selected tasks',exact:true}).tap();
    await review.getByText(/Check each title, date, effort/).waitFor();
    assert.equal(attempts,0);
    await review.getByRole('textbox',{name:'Task 2 date',exact:true}).fill(tomorrow);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await review.getByRole('textbox',{name:'Task 1 title',exact:true}).scrollIntoViewIfNeeded();
    await page.screenshot({path:out+'/chat-task-review-'+w+'.png'});
    await review.getByRole('button',{name:'Add 2 selected tasks',exact:true}).tap();
    // This fixture is deliberately 23:50: a 25-minute estimate cannot
    // fit before midnight. Confirm the new factual advisory, not a changed
    // payload. The original lost-response and exact-retry assertions follow.
    await review.getByText(/known estimates for today add up to 25 min, but at most/).waitFor();
    assert.equal(attempts,0);
    await review.getByRole('button',{name:'Keep and add selected tasks',exact:true}).tap();
    await review.getByRole('button',{name:'Retry same review',exact:true}).waitFor();
    await review.getByText(/Could not confirm the save/).waitFor();
    assert.equal(attempts,1);assert.equal(canonical.length,2);
    // Another account cannot see this recovery copy.
    await page.evaluate(session=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session)),{...fixture,user:other});
    currentUser=other;await goChat();await message.waitFor();
    assert.equal(await review.count(),0);
    await page.evaluate(session=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session)),fixture);
    currentUser=user;await goChat();
    await review.getByRole('button',{name:'Retry same review',exact:true}).waitFor();
    assert.equal(await review.getByRole('textbox',{name:'Task 1 title',exact:true}).isEditable(),false);
    await review.getByRole('button',{name:'Retry same review',exact:true}).tap();
    await page.getByText('Saved 2 tasks to your Agenda. No reminders set.',{exact:true}).waitFor();
    assert.equal(attempts,2);assert.equal(canonical.length,2);
    await page.getByRole('button',{name:'Agenda',exact:true}).tap();
    const agenda=page.getByTestId('agenda-blue-hour-review');
    await agenda.getByRole('checkbox',{name:/Read notes/}).waitFor();
    assert.equal(await agenda.getByRole('checkbox',{name:/Check tests and marks/}).count(),0);
    assert.equal(await agenda.getByRole('checkbox',{name:/Read notes/}).count(),1);
    await agenda.getByRole('tab',{name:'Coming up',exact:true}).tap();
    await agenda.getByText('Check tests and marks',{exact:true}).waitFor();
    await goChat();assert.equal(await review.count(),0);
    await send('Add tasks: One; Two');
    await review.getByRole('button',{name:'Discard task review',exact:true}).tap();
    await page.getByText('Discarded the review. Nothing was sent.',{exact:true}).waitFor();
    assert.equal(attempts,2);
    // A definitive stale-date rejection proves no receipt exists. Unlock
    // the review for correction instead of trapping the user in retries.
    await send('Add tasks: Expired review; Another task');
    await review.getByRole('button',{name:'Add 2 selected tasks',exact:true}).tap();
    await review.getByText(/Those dates are no longer valid/).waitFor();
    assert.equal(await review.getByRole('textbox',{name:'Task 1 date',exact:true}).isEditable(),true);
    assert.equal(await review.getByRole('button',{name:'Retry same review',exact:true}).count(),0);
    assert.equal(attempts,3);assert.equal(canonical.length,2);
    await goChat();
    assert.equal(await review.count(),0);
    // Reload begins asynchronous calendar/recovery checks. Wait for the same
    // timed-task readiness that the actual clock clarification uses.
    await page.getByRole('button',{name:'Quick actions',exact:true}).tap();
    await page.getByRole('tab',{name:'Tasks',exact:true}).tap();
    await page.getByRole('button',{name:'Draft timed task',exact:true}).waitFor();
    await page.waitForFunction(()=>{const node=document.querySelector('[aria-label="Draft timed task"]');return !!node&&node.getAttribute('aria-disabled')!=='true';});
    await page.getByRole('button',{name:'Close quick actions',exact:true}).tap();
    await send('Add task: Read tomorrow at 3');
    const clockChoice=page.getByTestId('chat-task-clock-choice');await clockChoice.waitFor();await clockChoice.getByRole('button',{name:'Use 3:00 PM'}).waitFor();assert.equal(await review.count(),0);assert.equal(attempts,3);await clockChoice.getByRole('button',{name:'Cancel clock choice'}).tap();await clockChoice.waitFor({state:'hidden'});
    const beforeNamedDate=attempts;
    await send('Add task: Submit HCI report on January 29, 2027');await review.waitFor();
    assert.equal(await review.getByRole('textbox',{name:'Task 1 title',exact:true}).inputValue(),'Submit HCI report');
    assert.equal(await review.getByRole('textbox',{name:'Task 1 date',exact:true}).inputValue(),'2027-01-29');
    assert.equal(attempts,beforeNamedDate);
    await page.screenshot({path:out+'/chat-written-date-'+w+'.png'});
    await review.getByRole('button',{name:'Discard task review',exact:true}).tap();
    await review.waitFor({state:'hidden'});assert.equal(attempts,beforeNamedDate);
    await send('Add task: Prepare notes on Thursday for 25 minutes');await review.waitFor();
    assert.equal(await review.getByRole('textbox',{name:'Task 1 title',exact:true}).inputValue(),'Prepare notes');
    assert.equal(await review.getByRole('textbox',{name:'Task 1 date',exact:true}).inputValue(),tomorrow);
    assert.equal(await review.getByRole('textbox',{name:'Task 1 minutes',exact:true}).inputValue(),'25');
    assert.equal(attempts,3);await review.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/dated-task-review-'+w+'.png'});
    await review.getByRole('button',{name:'Add 1 selected task',exact:true}).tap();await page.getByText(/Saved 1 task/).waitFor();
    assert.equal(attempts,4);assert.equal(canonical.length,3);
    await page.getByRole('button',{name:'Agenda',exact:true}).tap();await agenda.getByRole('tab',{name:'Coming up',exact:true}).tap();
    await agenda.getByText('Prepare notes',{exact:true}).waitFor();
    // Simulate a peer calendar change between reviewed UI and server
    // transaction. A definitive rejection removes the frozen retry only.
    await goChat();await send('Add tasks: Stale server calendar tomorrow; Another future task tomorrow');
    await review.waitFor();await review.getByRole('button',{name:'Add 2 selected tasks',exact:true}).tap();
    await review.getByText(/Those dates are no longer valid/).waitFor();
    assert.equal(attempts,5);assert.equal(canonical.length,3);
    await review.getByRole('button',{name:'Discard task review',exact:true}).tap();await review.waitFor({state:'hidden'});
    // Pre-upgrade unscoped review must be receipt-only, never promoted
    // using whichever calendar happened to be current when it was loaded.
    await page.evaluate(({owner,tomorrow})=>localStorage.setItem('@lifequest/chat-task-review/v1/'+owner,JSON.stringify({id:'00000000-0000-4000-8000-000000000088',rows:[{title:'Old review only',day:tomorrow,durationMinutes:25,effort:2,important:false}]})),{owner:user.id,tomorrow});
    await goChat();await review.getByText(/Older recovery copy/).waitFor();
    await review.getByRole('button',{name:'Retry same review',exact:true}).tap();await review.getByText(/Those dates are no longer valid/).waitFor();
    assert.equal(attempts,6);assert.equal(canonical.length,3);
    assert.deepEqual(errors,[]);
    console.log('Chat task review '+w+'px: date + effort + selection, no premature write, ambiguous response recovery, account isolation, exact retry, Agenda, discard and definitive stale rejection PASS');
   }catch(error){const p=ctx.pages()[0];if(p){console.error('Chat task review failed at '+w+'px:',await p.locator('body').innerText().catch(()=>''));await p.screenshot({path:out+'/chat-task-failure-'+w+'.png'}).catch(()=>{});}throw error;}finally{await ctx.close()}
  }
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
