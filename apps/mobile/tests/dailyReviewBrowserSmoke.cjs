const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-daily-review-shots';
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const [w,h] of [[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},timezoneId:w===430?'UTC':'Asia/Karachi',locale:'en-GB',isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'});
  try{
    const page=await ctx.newPage(),errors=[],mutations=[];
    page.on('pageerror',e=>errors.push(e.message));
    const today='2026-12-23',A='00000000-0000-4000-8000-000000000071',B='00000000-0000-4000-8000-000000000072';
    let owner=A,profileZone='Asia/Karachi',pendingStatus='pending',carryMismatch=false,holdCarry=false,releaseCarry=null;
    const carryId='00000000-0000-4000-8000-000000000081',carryTask='00000000-0000-4000-8000-000000000082',carryReads=[];
    const key=id=>'@lifequest/day-reviews/v1/'+id,authKey='sb-lifequest-demo-auth-token';
    const user=id=>({id,aud:'authenticated',role:'authenticated',email:'daily-'+id.slice(-2)+'@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'});
    const session=id=>({access_token:'fixture-only-'+id,refresh_token:'fixture-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:user(id)});
    const project={id:'exam',kind:'exam',title:'Software exam',dueDate:'2026-12-24',nextStep:'',progress:[],studyPlan:{targetMinutes:60,sessions:[
      {id:'past',day:'2026-12-22',complete:true,completedOn:today,topic:'Arrays',minutes:20,onAgenda:true},
      {id:'pending',day:today,complete:false,topic:'Graphs',minutes:30,onAgenda:true}
    ]}};
    await page.clock.install({time:new Date(today+'T23:50:00+05:00')});
    await page.addInitScript(({authKey,first,project})=>{
      if(location.hostname!=='127.0.0.1')return;
      if(!localStorage.getItem(authKey))localStorage.setItem(authKey,JSON.stringify(first));
      localStorage.setItem('@lifequest/project-cards/v1/'+first.user.id,JSON.stringify([project]));
    },{authKey,first:session(A),project});
    await ctx.route('https://lifequest-demo.invalid/**',async route=>{
      const u=new URL(route.request().url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
      if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});
      let data=[];
      if(u.pathname==='/auth/v1/user')data=user(owner);
      if(u.pathname.endsWith('/rest/v1/profiles'))data={display_name:'Nora',gender:'unset',timezone:profileZone,onboarded_at:today+'T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
      if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
      if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine'&&owner===A)data=[
        {id:'t1',title:'Read a chapter',kind:'one_off',effort:1,important:false,duration_min:15,schedule_time:null},
        {id:carryTask,title:'Check tests',kind:'one_off',effort:3,important:true,duration_min:20,schedule_time:'23:55'},
        {id:'t3',title:'Draft notes',kind:'one_off',effort:1,important:false,duration_min:25,schedule_time:null},
      ];
      if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+today&&owner===A)data=[
        {id:'o1',task_id:'t1',occurrence_date:today,status:'done',xp_awarded:0,coins_awarded:0,scheduled_at:null},
        {id:carryId,task_id:carryTask,occurrence_date:today,status:pendingStatus,xp_awarded:0,coins_awarded:0,scheduled_at:today+'T18:55:00Z'},
        {id:'o3',task_id:'t3',occurrence_date:today,status:'skipped',xp_awarded:0,coins_awarded:0,scheduled_at:null},
      ];
      if(u.pathname.includes('/rpc/')){
        const action=u.pathname.split('/').at(-1);data={};
        if(action==='review_one_off_edit'){const request=route.request().postDataJSON();carryReads.push(request);assert.equal(request.occurrence_id,carryId);if(holdCarry)await new Promise(resolve=>{releaseCarry=resolve;});data={owner_id:owner,today,zone:profileZone,occurrence_id:carryId,outcome:'review',source:{id:carryId,task_id:carryTask,day:today,title:carryMismatch?'Peer changed task':'Check tests',effort:3,important:true,minutes:20,status:'pending',clock:'23:55:00',task_clock:'23:55:00',at:today+'T18:55:00Z',override:false}};}
        if(action==='log_owned_event'){const request=route.request().postDataJSON();data={client_event_id:request.p_client_event_id,logged:true};}
        if(/^(create_(task|reviewed_task|chat_task_batch)|complete_occurrence|uncomplete_occurrence|move_one_off_task|move_reviewed_one_off_task|mark_prayer|unmark_prayer|record_promise_result|x_rewards_action)$/.test(action))mutations.push(action);
      }
      return route.fulfill({status:200,headers,json:data});
    });
    const message=page.getByRole('textbox',{name:'Message X',exact:true});
    const review=page.getByTestId('daily-review');
    const send=async(text)=>{await message.fill(text);await page.getByRole('button',{name:'Send message',exact:true}).tap()};
    const go=async()=>{await page.goto(site+'#/chat');await page.reload();await message.waitFor()};
    const saved=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key(A));
    await go();
    await page.getByRole('button',{name:'Quick actions',exact:true}).tap();await page.getByRole('tab',{name:'Check-ins',exact:true}).tap();await page.getByRole('button',{name:'Morning check-in',exact:true}).tap();
    await review.getByText('Study: 20 min logged today · 30 min left today',{exact:true}).waitFor();
    await review.getByText('Next deadline: Software exam · 2026-12-24',{exact:true}).waitFor();
    const saveAction=review.getByRole('button',{name:'Save private check-in',exact:true});
    await saveAction.waitFor();
    assert.equal(await message.count(),0,'Chat composer is not in the accessibility tree while reviewing');
    assert.equal(await page.getByRole('button',{name:'Quick actions',exact:true}).count(),0,'Unrelated tools are not competing with the check-in');
    const saveDock=await saveAction.boundingBox();assert(saveDock&&saveDock.height>=44&&saveDock.y+saveDock.height<=h,'Save remains visible before scrolling the review');
    await page.screenshot({path:out+'/morning-focused-'+w+'.png'});
    await review.getByRole('radio',{name:'Energy low',exact:true}).tap();
    await review.getByRole('radio',{name:'Focus Check tests',exact:true}).tap();
    await review.getByRole('textbox',{name:'Private check-in note',exact:true}).fill('Need time to rest');
    if(w===390){
      await review.getByRole('button',{name:'Open Agenda',exact:true}).tap();await page.getByRole('checkbox',{name:/Check tests/}).waitFor();
      await page.getByRole('button',{name:'← Home',exact:true}).tap();await page.getByRole('button',{name:'Chat with X',exact:true}).tap();
      await review.waitFor();assert.equal(await review.getByRole('textbox',{name:'Private check-in note',exact:true}).inputValue(),'Need time to rest');
      assert.equal(await review.getByRole('radio',{name:'Energy low',exact:true}).getAttribute('aria-checked'),'true');
      await review.getByRole('button',{name:'Close check-in',exact:true}).tap();await review.getByRole('heading',{name:'Leave this unfinished check-in?',exact:true}).waitFor();
      assert.equal((await saved()).length,0);await review.getByRole('button',{name:'Keep editing',exact:true}).tap();
      assert.equal(await review.getByRole('textbox',{name:'Private check-in note',exact:true}).inputValue(),'Need time to rest');
    }
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await review.getByRole('heading',{name:'Morning check-in',exact:true}).scrollIntoViewIfNeeded();
    await page.screenshot({path:out+'/morning-'+w+'.png'});
    assert.equal((await saved()).length,0);
    await review.getByRole('button',{name:'Save private check-in',exact:true}).tap();
    await review.getByText('Check-in saved on this device.',{exact:true}).waitFor();
    const morning=(await saved())[0];
    assert.deepEqual(morning.counts,{done:1,pending:1,skipped:1,studyDoneMinutes:20,studyPendingMinutes:30});
    assert.equal(morning.timeZone,'Asia/Karachi');assert.equal(morning.note,'Need time to rest');assert.equal(morning.energy,'low');assert.equal(morning.focusTitle,'Check tests');
    await review.getByRole('radio',{name:'Energy steady',exact:true}).tap();
    await review.getByRole('button',{name:'Update private check-in',exact:true}).tap();
    await review.getByText('Check-in saved on this device.',{exact:true}).waitFor();
    assert.equal((await saved()).length,1);assert.equal((await saved())[0].energy,'steady');

    if(w===390){
      // Real same-origin dev sync refreshes the canonical fixture while the
      // private write waits behind an actual browser Web Lock. Do not let
      // the queued snapshot replace the newly displayed Agenda counts.
      const beforePlanChange=await saved();
      await review.getByRole('textbox',{name:'Private check-in note',exact:true}).fill('Review racing a refresh');
      await page.evaluate(k=>new Promise(resolve=>{navigator.locks.request('lifequest:'+k,()=>new Promise(release=>{window.__releaseCheckinPlanLock=release;resolve(true);}));}),key(A));
      await review.getByRole('button',{name:'Update private check-in',exact:true}).tap();
      await review.getByRole('button',{name:'Saving…',exact:true}).waitFor();
      const refreshFromPeer=async()=>{const peer=await ctx.newPage();const peerUrl=site+'peer-storage-probe.html';await peer.route(peerUrl,route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Fictional peer refresh</title>'}));await peer.goto(peerUrl);await peer.evaluate(()=>localStorage.setItem('lifequest_dev_sync_ts',String(Math.random())));await peer.close();};
      pendingStatus='done';await refreshFromPeer();
      const stats=review.getByText('Done',{exact:true}).locator('..');
      await stats.getByText('2',{exact:true}).waitFor();
      await review.getByRole('button',{name:'Saving…',exact:true}).waitFor();
      await page.evaluate(()=>window.__releaseCheckinPlanLock());
      await review.getByText('Your profile day or plan changed. Nothing was saved.',{exact:true}).waitFor();
      assert.deepEqual(await saved(),beforePlanChange);
      pendingStatus='pending';await refreshFromPeer();await stats.getByText('1',{exact:true}).waitFor();
      await review.getByRole('textbox',{name:'Private check-in note',exact:true}).fill('Need time to rest');
      await review.getByRole('button',{name:'Update private check-in',exact:true}).tap();
      await review.getByText('Check-in saved on this device.',{exact:true}).waitFor();
      const unchanged=await saved();pendingStatus='done';await refreshFromPeer();
      await review.getByText('Saved check-in is unchanged. Your current counts have changed; updating is optional.',{exact:true}).waitFor();
      assert.deepEqual(await saved(),unchanged);
      pendingStatus='pending';await refreshFromPeer();await review.getByText('Check-in saved on this device.',{exact:true}).waitFor();
    }

    // Simulate a newer saved revision with the same timestamp, as another
    // tab could save within the same millisecond. Refuse to replace its bytes.
    const revised=(await saved()).map(row=>({...row,note:'Newer note from another window'}));
    await page.evaluate(({key,rows})=>localStorage.setItem(key,JSON.stringify(rows)),{key:key(A),rows:revised});
    await review.getByRole('textbox',{name:'Private check-in note',exact:true}).fill('Stale draft');
    await review.getByRole('button',{name:'Update private check-in',exact:true}).tap();
    await review.getByText('Your saved check-ins changed. Reload before editing so nothing is overwritten.',{exact:true}).waitFor();
    assert.deepEqual(await saved(),revised);
    await review.getByRole('button',{name:'Reload saved check-ins',exact:true}).tap();
    await review.getByRole('textbox',{name:'Private check-in note',exact:true}).waitFor();
    assert.equal(await review.getByRole('textbox',{name:'Private check-in note',exact:true}).inputValue(),'Newer note from another window');
    await review.getByRole('textbox',{name:'Private check-in note',exact:true}).fill('Need time to rest');
    await review.getByRole('button',{name:'Update private check-in',exact:true}).tap();
    await review.getByText('Check-in saved on this device.',{exact:true}).waitFor();
    await review.getByRole('button',{name:'Close check-in',exact:true}).tap();await message.waitFor();await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Message X');
    await send('Wrap up my day');
    await review.getByRole('heading',{name:'Evening wrap-up',exact:true}).waitFor();
    const carry=review.getByTestId('evening-carryover'),carryAction=carry.getByRole('button',{name:/Review tomorrow: Check tests/}),editor=page.getByTestId('reviewed-one-off-editor');
    await carry.getByRole('button',{name:'Review unfinished tasks'}).tap();
    await carryAction.waitFor();assert((await carryAction.boundingBox()).height>=44);
    const contrast=await carry.getByText('Unfinished tasks ↑',{exact:true}).evaluate(el=>{const rgb=value=>value.match(/\d+/g).slice(0,3).map(Number),lum=rgb=>rgb.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);let bg=el;while(bg&&getComputedStyle(bg).backgroundColor==='rgba(0, 0, 0, 0)')bg=bg.parentElement;const a=lum(rgb(getComputedStyle(el).color)),b=lum(rgb(getComputedStyle(bg).backgroundColor));return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);});assert(contrast>=4.5,'Paper disclosure contrast '+contrast);
    assert.equal(await carry.getByText('Read a chapter',{exact:true}).count(),0);assert.equal(await carry.getByText('Draft notes',{exact:true}).count(),0);assert.equal(await carry.getByText('Graphs',{exact:true}).count(),0);
    const prior=await saved();carryMismatch=true;await carryAction.tap();await review.getByText(/That saved task or calendar changed/).waitFor();assert.equal(await editor.count(),0);assert.equal(carryReads.length,1);assert.deepEqual(await saved(),prior);
    carryMismatch=false;await carryAction.tap();await editor.getByRole('textbox',{name:'Task title',exact:true}).waitFor();
    assert.equal(await editor.getByRole('textbox',{name:'Task title',exact:true}).inputValue(),'Check tests');
    assert.equal(await editor.getByRole('textbox',{name:'Task date',exact:true}).inputValue(),'2026-12-24');
    assert.equal(await editor.getByRole('textbox',{name:'Schedule time',exact:true}).inputValue(),'');
    assert.equal(await editor.getByRole('textbox',{name:'Work time in minutes',exact:true}).inputValue(),'20');
    assert.equal(carryReads.length,3);await page.screenshot({path:out+'/evening-carryover-editor-'+w+'.png'});
    await editor.getByRole('button',{name:'Close',exact:true}).tap();await editor.waitFor({state:'hidden'});assert.deepEqual(await saved(),prior);assert.deepEqual(mutations,[]);
    await carryAction.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/evening-carryover-'+w+'.png'});
    await carry.getByRole('button',{name:'Hide unfinished tasks'}).tap();
    if(w===430){
      await carry.getByRole('button',{name:'Review unfinished tasks'}).tap();holdCarry=true;await carryAction.tap();
      for(let i=0;i<100&&!releaseCarry;i++)await new Promise(r=>setTimeout(r,20));
      assert(releaseCarry,'The exact lookup started');await review.getByRole('button',{name:'Close check-in'}).tap();await message.waitFor();
      holdCarry=false;releaseCarry();await new Promise(r=>setTimeout(r,150));assert.equal(await editor.count(),0);assert.deepEqual(await saved(),prior);
      await send('Evening review');await review.getByRole('heading',{name:'Evening wrap-up'}).waitFor();
    }

    await review.getByRole('radio',{name:'Energy steady',exact:true}).tap();
    await review.getByRole('textbox',{name:'Private check-in note',exact:true}).fill('Finished one thing');
    await review.getByRole('button',{name:'Save private check-in',exact:true}).tap();
    await review.getByRole('button',{name:'Update private check-in',exact:true}).waitFor();
    assert.equal((await saved()).length,2);
    await review.getByRole('button',{name:'Close check-in',exact:true}).tap();
    await send('Daily review history');
    await review.getByText('Need time to rest',{exact:true}).waitFor();
    await review.getByText('Finished one thing',{exact:true}).waitFor();
    const filter=name=>review.getByRole('tab',{name,exact:true}),dateField=review.getByRole('textbox',{name:'Check-in history date',exact:true}),entries=review.getByTestId('daily-review-history-entry');
    await review.getByText('2 of 2 saved check-ins',{exact:true}).waitFor();
    assert.equal(await entries.count(),2);assert.equal(await review.getByText('Saved in Asia/Karachi',{exact:true}).count(),2);
    assert.equal(await entries.getByText('1 done · 1 left · 1 skipped',{exact:true}).count(),2);
    assert.equal(await entries.getByText('Study: 20 min logged · 30 min left',{exact:true}).count(),2);
    const beforeFilter=await saved();
    await filter('Morning').tap();await review.getByText('Need time to rest',{exact:true}).waitFor();assert.equal(await entries.count(),1);
    assert.equal(await review.getByText('Finished one thing',{exact:true}).count(),0);
    await filter('Evening').tap();await review.getByText('Finished one thing',{exact:true}).waitFor();assert.equal(await entries.count(),1);
    await dateField.fill('2026-02-30');await review.getByText('Enter a valid date in YYYY-MM-DD format.',{exact:true}).waitFor();assert.equal(await entries.count(),0);
    await dateField.fill('2026-12-22');await review.getByText('No saved check-ins match this filter.',{exact:true}).waitFor();
    await dateField.fill(today);await review.getByText('Finished one thing',{exact:true}).waitFor();assert.equal(await entries.count(),1);
    await review.getByRole('button',{name:'Clear history date',exact:true}).tap();await filter('All').tap();assert.equal(await entries.count(),2);
    assert.deepEqual(await saved(),beforeFilter);
    await page.screenshot({path:out+'/history-calendar-'+w+'.png'});
    await review.getByRole('button',{name:'Remove evening review for '+today,exact:true}).tap();
    assert.equal((await saved()).length,2,'Removal requires explicit confirmation');
    const updatedEvening=(await saved()).map(row=>row.stage==='evening'?{...row,note:'Newer evening note'}:row);
    await page.evaluate(({key,rows})=>localStorage.setItem(key,JSON.stringify(rows)),{key:key(A),rows:updatedEvening});
    await review.getByRole('button',{name:'Confirm remove review',exact:true}).tap();
    await review.getByText('Your saved check-ins changed. Reload before editing so nothing is overwritten.',{exact:true}).waitFor();
    assert.deepEqual(await saved(),updatedEvening);
    await review.getByRole('button',{name:'Reload saved check-ins',exact:true}).tap();
    await review.getByText('Newer evening note',{exact:true}).waitFor();
    await review.getByRole('button',{name:'Remove evening review for '+today,exact:true}).tap();
    await review.getByRole('button',{name:'Confirm remove review',exact:true}).tap();
    await review.getByText('Newer evening note',{exact:true}).waitFor({state:'hidden'});
    assert.equal((await saved()).length,1);
    await go();await send('Daily review history');await review.getByText('Need time to rest',{exact:true}).waitFor();
    owner=B;await page.evaluate(({authKey,next})=>localStorage.setItem(authKey,JSON.stringify(next)),{authKey,next:session(B)});
    await go();await send('Daily review history');await review.getByText('No check-ins saved yet.',{exact:true}).waitFor();
    assert.equal(await review.getByText('Need time to rest',{exact:true}).count(),0);
    assert.equal((await saved()).length,1);
    owner=A;await page.evaluate(({authKey,next})=>localStorage.setItem(authKey,JSON.stringify(next)),{authKey,next:session(A)});
    await go();await send('Daily review history');await review.getByText('Need time to rest',{exact:true}).waitFor();
    // Same displayed date, different profile zone: preserving the old
    // snapshot is the default. It takes an explicit replacement and Save.
    const originalCalendar=await saved();profileZone='UTC';await go();await send('Morning check-in');
    const calendar=review.getByTestId('checkin-calendar-replacement');await calendar.waitFor();
    const update=review.getByRole('button',{name:'Update private check-in',exact:true});
    await calendar.getByText(/saved in Asia\/Karachi/).waitFor();assert.equal(await update.isDisabled(),true);
    const replace=calendar.getByRole('checkbox',{name:'Replace snapshot using current calendar',exact:true});
    await replace.tap();assert.equal(await update.isEnabled(),true);
    await review.getByRole('button',{name:'Close check-in',exact:true}).tap();
    await review.getByRole('button',{name:'Discard changes and close',exact:true}).tap();await message.waitFor();
    assert.deepEqual(await saved(),originalCalendar);
    await send('Morning check-in');await calendar.waitFor();assert.equal(await update.isDisabled(),true);await replace.tap();
    await page.screenshot({path:out+'/replace-calendar-'+w+'.png'});
    await update.tap();await review.getByText('Check-in saved on this device.',{exact:true}).waitFor();
    assert.equal((await saved()).length,1);assert.equal((await saved())[0].timeZone,'UTC');assert.equal((await saved())[0].note,'Need time to rest');
    await review.getByRole('button',{name:'Close check-in',exact:true}).tap();await message.waitFor();
    await send('Daily review history');await review.getByText('Saved in UTC',{exact:true}).waitFor();
    if(w===390){
      // A legacy private snapshot has no recoverable original zone.
      const legacy={...(await saved())[0],stage:'evening',note:'Legacy private review'};delete legacy.timeZone;
      const rows=[legacy,...await saved()];
      await page.evaluate(({key,rows})=>localStorage.setItem(key,JSON.stringify(rows)),{key:key(A),rows});
      await go();await send('Daily review history');await review.getByText('Original timezone not recorded',{exact:true}).waitFor();
      await review.getByRole('button',{name:'Close check-in',exact:true}).tap();await message.waitFor();await send('Evening review');
      await calendar.waitFor();await calendar.getByText(/original timezone.*not recorded/i).waitFor();
      assert.equal(await update.isDisabled(),true);assert.deepEqual(await saved(),rows);
      await review.getByRole('button',{name:'Close check-in',exact:true}).tap();await message.waitFor();
      await send('Daily review history');await review.getByRole('button',{name:'Remove evening review for '+today,exact:true}).tap();await review.getByRole('button',{name:'Confirm remove review',exact:true}).tap();
      await review.getByText('Legacy private review',{exact:true}).waitFor({state:'hidden'});assert.equal((await saved()).length,1);
    }
    profileZone='Asia/Karachi';await go();await send('Daily review history');await review.getByText('Saved in UTC',{exact:true}).waitFor();
    if(w===430){
      await review.getByRole('button',{name:'Close check-in',exact:true}).tap();
      await send('Evening review');
      const saveButton=review.getByRole('button',{name:'Save private check-in',exact:true});await saveButton.waitFor();
      const before=await saved();
      await page.evaluate(k=>new Promise(resolve=>{navigator.locks.request('lifequest:'+k,()=>new Promise(release=>{window.__releaseCheckinLock=release;resolve(true);}));}),key(A));
      await saveButton.tap();await review.getByRole('button',{name:'Saving…',exact:true}).waitFor();
      await page.clock.fastForward(11*60000);
      await review.getByText('Your profile day changed. Close this review and open the new day.',{exact:true}).waitFor();
      await page.evaluate(()=>window.__releaseCheckinLock());await review.getByText('Your profile day or plan changed. Nothing was saved.',{exact:true}).waitFor();
      assert.equal(await review.getByRole('button',{name:'Save private check-in',exact:true}).count(),0);
      assert.deepEqual(await saved(),before);assert.equal(await review.getByRole('button',{name:'Close check-in',exact:true}).isEnabled(),true);
    }
    assert.deepEqual(mutations,[]);assert.deepEqual(errors,[]);
    console.log('Daily X review '+w+'px: actual dated counts, focus, exact history filters, pinned/legacy calendar replacement, private save, evening, two-step delete, conflicting-write refusal, reload, isolation and no task/reward writes PASS');
  }finally{await ctx.close();}
 }}finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
