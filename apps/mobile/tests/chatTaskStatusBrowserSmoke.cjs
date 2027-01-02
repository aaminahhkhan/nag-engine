const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-chat-status-shots';
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const [w,h,motion] of [[320,700,"no-preference"],[390,844,"no-preference"],[430,900,"no-preference"],[320,700,"reduce"]]){
  const label=w+(motion==="reduce"?"-reduced":"");
  const ctx=await browser.newContext({viewport:{width:w,height:h},timezoneId:w===430?'UTC':'Asia/Karachi',locale:'en-GB',isMobile:true,hasTouch:true,reducedMotion:motion});
  try{
   const page=await ctx.newPage(),errors=[],writes=[],exactReads=[];
   page.on('pageerror',e=>errors.push(e.message));
   const today='2026-12-23',tomorrow='2026-12-24',user={id:'00000000-0000-4000-8000-000000000071',aud:'authenticated',role:'authenticated',email:'status-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
   const fixture={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
   const rows=[{id:'a',title:'Read a chapter',day:today,status:'pending',effort:1},{id:'b',title:'Check tests',day:today,status:'pending',effort:2},{id:'c',title:'Check tests',day:today,status:'pending',effort:4},{id:'d',title:'Future exam',day:tomorrow,status:'pending',effort:2}];
   let fail=false,staleBroad=false,foreignRead=false;
   await page.clock.install({time:new Date(today+'T23:50:00+05:00')});
   await page.addInitScript(session=>{if(location.hostname==='127.0.0.1')localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session))},fixture);
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user;
    if(u.pathname.endsWith('/rest/v1/profiles'))data={display_name:'Nora',gender:'unset',timezone:'Asia/Karachi',onboarded_at:today+'T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine')data=rows.map(row=>({id:'t'+row.id,title:row.title,kind:'one_off',effort:row.effort,important:false,schedule_time:null,duration_min:15}));
    if(u.pathname.endsWith('/rest/v1/task_occurrences')){
     const queries=u.searchParams.getAll('occurrence_date'),exact=u.searchParams.has('id');
     if(exact){
      assert.equal(u.searchParams.get('user_id'),'eq.'+user.id);assert.equal(u.searchParams.get('task_id'),'eq.t'+u.searchParams.get('id').slice(3));
      assert.equal(u.searchParams.get('occurrence_date'),'eq.'+today);exactReads.push(u.searchParams.get('id').slice(3));
     }
     data=rows.filter(row=>(!exact||u.searchParams.get('id')==='eq.'+row.id)&&queries.every(q=>q.startsWith('eq.')?row.day===q.slice(3):q.startsWith('gt.')?row.day>q.slice(3):q.startsWith('lte.')?row.day<=q.slice(4):true))
      .map(row=>({id:row.id,user_id:exact&&foreignRead?'foreign-owner':user.id,task_id:'t'+row.id,occurrence_date:row.day,status:!exact&&staleBroad&&row.id==='c'?'pending':row.status,xp_awarded:0,coins_awarded:0,scheduled_at:null}));
     if(exact){staleBroad=false;foreignRead=false;}
    }
    if(u.pathname.includes('/rpc/')){
      const action=u.pathname.split('/').at(-1),request=route.request().postDataJSON();data={};
      if(action==='log_owned_event')data={client_event_id:request.p_client_event_id,logged:true};
      if(action==='complete_occurrence'||action==='uncomplete_occurrence'){
        writes.push([action,request.p_occurrence_id]);assert(request.p_client_event_id);
        if(fail){fail=false;return route.fulfill({status:503,headers,json:{message:'Test unavailable'}});}
        const row=rows.find(r=>r.id===request.p_occurrence_id);
        assert(row&&row.day===today);
        row.status=action==='complete_occurrence'?'done':'pending';if(w===390&&row.id==='c')staleBroad=true;
      }
    }
    return route.fulfill({status:200,headers,json:data});
   });
   const message=page.getByRole('textbox',{name:'Message X',exact:true}),review=page.getByTestId('chat-task-status-review');
   const send=async s=>{await message.fill(s);await page.getByRole('button',{name:'Send message',exact:true}).tap()};
   await page.goto(site);await page.getByRole('button',{name:'Agenda',exact:true}).tap();
   await page.getByTestId('agenda-blue-hour-review').getByRole('checkbox',{name:/Read a chapter/}).waitFor();
   await page.goto(site+'#/chat');await message.waitFor();
   await send('What’s left today?');await page.getByText(/0 done, 3 left/).waitFor();
   await send('I finished Read a chapter');await review.getByRole('heading',{name:'Review task completion',exact:true}).waitFor();
   const change=review.getByTestId('chat-task-status-change');
   await change.getByText('Now · Pending',{exact:true}).waitFor();await change.getByText('After · Done',{exact:true}).waitFor();
   await send('yes');await page.getByText(/Saying yes won’t mark another task/).waitFor();assert.deepEqual(writes,[]);
   await review.getByRole('button',{name:'Confirm completion',exact:true}).tap();
   // The authored X reply bank intentionally avoids repeating a single line.
   // Accept only its exact, title-bound confirmations, not a generic success.
   const confirmedReply=async(kind,title)=>{
    const t='“'+title+'”',lines=kind==='done'?['Nice, '+t+' is marked done in Agenda.','Done. '+t+' is checked off in Agenda.','There we go. Agenda shows '+t+' as finished.','One less thing: '+t+' is marked done.','I checked the list. '+t+' is done.']:
     [t+' is back on your pending list.','Alright, '+t+' is open again in Agenda.','Kept '+t+' pending; you can mark it later.','There. '+t+' is no longer marked done.','I checked Agenda: '+t+' is pending again.'];
    const actual=lines.map(x=>page.getByText(x,{exact:true})).reduce((a,b)=>a.or(b));
    await actual.waitFor();assert(lines.includes(await actual.innerText()));
   };
   await confirmedReply('done','Read a chapter');
   assert.deepEqual(writes,[['complete_occurrence','a']]);assert.deepEqual(exactReads,['a']);
   await page.getByRole('button',{name:'Agenda',exact:true}).tap();
   const agendaTask=page.getByTestId('agenda-blue-hour-review').getByRole('checkbox',{name:/Read a chapter/});
   await agendaTask.waitFor();assert.equal(await agendaTask.getAttribute('aria-checked'),'true');
   await page.goto(site+'#/chat');await message.waitFor();
   await send('Undo completion of Read a chapter');
   await change.getByText('Now · Done',{exact:true}).waitFor();await change.getByText('After · Pending',{exact:true}).waitFor();
   await review.getByRole('button',{name:'Confirm undo',exact:true}).tap();
   await confirmedReply('pending','Read a chapter');
   assert.deepEqual(writes,[['complete_occurrence','a'],['uncomplete_occurrence','a']]);assert.deepEqual(exactReads,['a','a']);
   await send('Mark Check tests done');
   const confirm=review.getByRole('button',{name:'Confirm completion',exact:true});
   await confirm.waitFor();
   assert.equal(await confirm.isEnabled(),false,'Two matching task titles require selection');
   assert.equal(await change.count(),0);await review.getByText('Choose one task to see the change.',{exact:true}).waitFor();
   const selected=review.getByRole('radio',{name:'Task choice 2: Check tests',exact:true});
   await selected.tap();
   assert.equal(await confirm.isEnabled(),true,'Confirm requires the exact selected occurrence');
   await change.getByText('Check tests',{exact:true}).waitFor();
   await change.getByText('Now · Pending',{exact:true}).waitFor();await change.getByText('After · Done',{exact:true}).waitFor();
   const geometry=await review.evaluate(el=>({width:el.clientWidth,scrollWidth:el.scrollWidth,choices:[...el.querySelectorAll('[role=radio]')].map(r=>({height:r.getBoundingClientRect().height,bg:getComputedStyle(r).backgroundColor})),buttons:[...el.querySelectorAll('[role=button]')].map(r=>({height:r.getBoundingClientRect().height,bg:getComputedStyle(r).backgroundColor}))}));
   assert(geometry.width>=geometry.scrollWidth-1);assert(geometry.choices.every(r=>r.height>=44));assert(geometry.buttons.every(r=>r.height>=44));
   assert.notEqual(geometry.choices[0].bg,geometry.choices[1].bg,'Selected task must be visibly distinct');
   assert.notEqual(geometry.buttons[0].bg,geometry.buttons[1].bg,'Confirm and cancel must be visibly distinct');
   // A scroll away from the newest message can cross the jump-control threshold
   // while a review is open. Its appearance must not resize the conversation
   // viewport and move a control underneath an impending tap.
   const feed=page.getByTestId('chat-conversation-feed'),jump=page.getByRole('button',{name:'Jump to latest message'});
   // Do not mistake Chromium canceling a previous compositor scroll for a
   // reading movement. Require the real feed to reach the top before testing
   // Latest; two immediate commands cancel then set the target. The separate
   // smooth-in-progress case below still intentionally presses Latest mid-scroll.
   const away=async()=>{
     await feed.evaluate(el=>{el.dispatchEvent(new WheelEvent('wheel',{deltaY:-1000,bubbles:true}));el.scrollTo({top:0,behavior:'instant'});el.scrollTo({top:0,behavior:'instant'});el.scrollTop=0;});
     await page.waitForFunction(()=>document.querySelector('[data-testid="chat-conversation-feed"]').scrollTop<3);
   };

   await away();await jump.waitFor();
   const heightAway=await feed.evaluate(el=>el.clientHeight);
   await jump.tap();await jump.waitFor({state:'hidden'});
   const heightAtLatest=await feed.evaluate(el=>el.clientHeight);
   assert.equal(heightAway,heightAtLatest,'Latest control must not resize the review feed during a scroll: '+JSON.stringify({heightAtLatest,heightAway}));
   await page.waitForFunction(()=>{const el=document.querySelector('[data-testid="chat-conversation-feed"]');return el.scrollHeight-el.clientHeight-el.scrollTop<10;});
   // A second reading movement can occur before the web scroll event catches
   // up with the just-pressed Latest button. Delayed follow must not erase it.
   await away();await jump.waitFor();
   await jump.evaluate(element=>{
     const node=document.querySelector('[data-testid="chat-conversation-feed"]');
     // Deliberately delay the scroll event just as a throttled browser can,
     // while the actual geometry changes immediately.
     const hold=event=>{if(event.target===node)event.stopImmediatePropagation();};
     document.addEventListener('scroll',hold,true);
     try{element.click();node.scrollTop=0;}finally{setTimeout(()=>document.removeEventListener('scroll',hold,true),120);}
   });
   await page.waitForTimeout(150);assert(await feed.evaluate(el=>el.scrollTop)<3,'A late Latest correction must not override the next reading movement');
   await jump.waitFor();await jump.tap();await page.waitForFunction(()=>{const el=document.querySelector('[data-testid="chat-conversation-feed"]');return el.scrollHeight-el.clientHeight-el.scrollTop<10;});await jump.waitFor({state:'hidden'});
   // Chromium can report the instant target synchronously, then roll
   // back to an intermediate compositor position on the next frame.
   // Exercise variable interruption timings, including immediate repeats.
   // Both the real end geometry and the control state must settle.
   for(let i=0;i<(w===320?10:1);i++){
     await feed.evaluate(el=>{el.dispatchEvent(new WheelEvent('wheel',{deltaY:-1000,bubbles:true}));el.scrollTo({top:0,behavior:'smooth'});});
     await jump.waitFor();
     if(i%5)await page.waitForTimeout([0,16,45,90,160][i%5]);
     await jump.tap();
     await page.waitForFunction(()=>{const el=document.querySelector('[data-testid="chat-conversation-feed"]');return el.scrollHeight-el.clientHeight-el.scrollTop<10;});
     await jump.waitFor({state:'hidden'});
   }
   // A new wheel input intent during that same interruption must retire
   // every delayed command, not just one issued after a settled jump.
   if(w===320){
     await feed.evaluate(el=>{el.dispatchEvent(new WheelEvent('wheel',{deltaY:-1000,bubbles:true}));el.scrollTo({top:0,behavior:'smooth'});});
     await jump.waitFor();
     await jump.evaluate(element=>{
       const node=document.querySelector('[data-testid="chat-conversation-feed"]'),original=node.scrollTo;
       let following=false;window.__lateLatestCalls=0;
       node.scrollTo=function(...args){if(following)window.__lateLatestCalls++;return original.apply(this,args);};
       element.click();
       node.dispatchEvent(new WheelEvent('wheel',{deltaY:-1000,bubbles:true}));
       // This separate target represents the new reader's movement; a
       // synthetic WheelEvent alone does not drive Chromium's scrollbar.
       original.call(node,{top:0,behavior:'instant'});original.call(node,{top:0,behavior:'instant'});node.scrollTop=0;following=true;
       requestAnimationFrame(()=>{if(node.scrollTop>2){original.call(node,{top:0,behavior:'instant'});node.scrollTop=0;}});
       window.__restoreLatestTrace=()=>{node.scrollTo=original;};
     });
     await page.waitForFunction(()=>document.querySelector('[data-testid="chat-conversation-feed"]').scrollTop<3);
     await page.waitForTimeout(600);
     assert(await feed.evaluate(el=>el.scrollTop)<3,'New reading gesture during Latest settlement must own the feed');
     assert.equal(await page.evaluate(()=>{window.__restoreLatestTrace();return window.__lateLatestCalls;}),0,'No delayed scroll command after a newer reading gesture');
     await jump.waitFor();await jump.tap();await page.waitForFunction(()=>{const el=document.querySelector('[data-testid="chat-conversation-feed"]');return el.scrollHeight-el.clientHeight-el.scrollTop<10;});await jump.waitFor({state:'hidden'});
   }
   // A real new wheel intent cancels the bounded compositor correction even
   // when the subsequent reading movement is only a few lines.
   await away();await jump.waitFor();
   const requested=await jump.evaluate(element=>{
     const node=document.querySelector('[data-testid="chat-conversation-feed"]');
     element.click();const target=node.scrollHeight-node.clientHeight-40;
     node.dispatchEvent(new WheelEvent('wheel',{deltaY:-40,bubbles:true}));
     node.scrollTo({top:target,behavior:'instant'});node.scrollTop=target;return target;
   });
   await page.waitForTimeout(180);
   assert(Math.abs(await feed.evaluate(el=>el.scrollTop)-requested)<3,'A new small wheel reading movement must not be undone by Latest');
   await jump.waitFor();await jump.tap();await page.waitForFunction(()=>{const el=document.querySelector('[data-testid="chat-conversation-feed"]');return el.scrollHeight-el.clientHeight-el.scrollTop<10;});
   await jump.waitFor({state:'hidden'});
   // A delayed/skipped animation frame must not make Latest disappear before
   // scrolling (the exact hosted 1485ddc run did this at an open review).
   for(let repeat=0;repeat<3;repeat++){
     await away();
     await jump.waitFor().catch(async e=>{console.log('Latest geometry at missing control',await feed.evaluate(el=>({top:el.scrollTop,height:el.clientHeight,extent:el.scrollHeight})));throw e;});
     if(repeat<2){await jump.tap();await page.waitForFunction(()=>{const el=document.querySelector('[data-testid="chat-conversation-feed"]');return el.scrollHeight-el.clientHeight-el.scrollTop<10;}).catch(async e=>{console.log('Latest geometry after tap',await feed.evaluate(el=>({top:el.scrollTop,height:el.clientHeight,extent:el.scrollHeight,focus:document.activeElement?.getAttribute('aria-label')})));throw e;});await jump.waitFor({state:'hidden'});}
   }
   await jump.evaluate(element=>{
     const raf=window.requestAnimationFrame;
     window.requestAnimationFrame=()=>0;
     try{element.click();}finally{window.requestAnimationFrame=raf;}
   });
   await page.waitForFunction(()=>{const el=document.querySelector('[data-testid="chat-conversation-feed"]');return el.scrollHeight-el.clientHeight-el.scrollTop<10;});
   await jump.waitFor({state:'hidden'});
   assert.equal(await selected.getAttribute('aria-checked'),'true');assert.equal(await confirm.isEnabled(),true);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await review.getByRole('heading',{name:'Review task completion',exact:true}).scrollIntoViewIfNeeded();
   await page.screenshot({path:out+'/status-'+label+'.png'});
   await confirm.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/status-decision-'+label+'.png'});
   await confirm.tap();
   await confirmedReply('done','Check tests');
   assert.equal(writes.at(-1)[0],'complete_occurrence');assert.equal(writes.at(-1)[1],'c');
   assert.equal(rows.find(r=>r.id==='b').status,'pending');assert.deepEqual(exactReads,['a','a','c']);
   await send('Mark Future exam done');
   await page.getByText(/couldn’t find that exact task in today’s Agenda/).waitFor();
   assert.equal(await review.count(),0);assert.equal(writes.length,3);
   await send('Mark Read a chapter done');
   await review.getByRole('button',{name:'Keep unchanged',exact:true}).tap();
   await page.getByText('Kept your task unchanged.',{exact:true}).waitFor();
   assert.equal(writes.length,3);
   await send('Mark Read a chapter done');fail=true;
   await review.getByRole('button',{name:'Confirm completion',exact:true}).tap();
   await page.getByText(/couldn’t verify the change in Agenda/).waitFor();
   assert.equal(rows.find(r=>r.id==='a').status,'pending');assert.equal(writes.length,4);
   if(w===390){
     // A foreign exact read must not be reported as confirmed even if the server
     // accepted the write. No retry/write is triggered by the verification.
     await page.goto(site+'#/agenda');await page.reload();
     await page.getByTestId('agenda-blue-hour-review').getByRole('checkbox',{name:/Read a chapter/}).waitFor();
     await page.goto(site+'#/chat');await message.waitFor();await send('Mark Read a chapter done');foreignRead=true;
     await review.getByRole('button',{name:'Confirm completion',exact:true}).tap();
     await page.getByText(/couldn’t verify the change in Agenda/).waitFor();
     assert.equal(rows.find(r=>r.id==='a').status,'done');assert.equal(writes.length,5);assert.deepEqual(exactReads,['a','a','c','a','a']);
   }
   if(w===430){
     await page.goto(site+'#/agenda');await page.reload();
     await page.getByTestId('agenda-blue-hour-review').getByRole('checkbox',{name:/Read a chapter/}).waitFor();
     await page.goto(site+'#/chat');await message.waitFor();
     await send('Mark Read a chapter done');
     await review.getByRole('button',{name:'Confirm completion',exact:true}).waitFor();
     await page.clock.fastForward(11*60000);
     await review.getByText('Your profile day changed. Close this review and open a new one.',{exact:true}).waitFor();
     assert.equal(await review.getByRole('button',{name:'Confirm completion',exact:true}).isEnabled(),false);
     assert.equal(writes.length,4);assert.equal(await change.count(),0);assert.equal(await review.getByRole('radio').first().isEnabled(),false);
   }
   assert.deepEqual(errors,[]);
   console.log('X task status '+label+'px: explicit review, no yes shortcut, canonical complete/undo, duplicate selection, future exclusion, cancel/error PASS');
  }catch(e){console.error('X task status QA failure',label,await ctx.pages()[0]?.locator('body').innerText().catch(()=>''));await ctx.pages()[0]?.screenshot({path:out+'/status-failure-'+label+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
