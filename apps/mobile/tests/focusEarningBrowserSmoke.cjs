const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-focus-earning-shots';
fs.mkdirSync(out,{recursive:true});
const A='00000000-0000-4000-8000-000000000821',B='00000000-0000-4000-8000-000000000822',day='2026-12-23',zone='Asia/Karachi';
const user=id=>({id,aud:'authenticated',role:'authenticated',email:id===A?'focus-a@example.invalid':'focus-b@example.invalid',app_metadata:{},user_metadata:{},created_at:day+'T00:00Z'});
const session=id=>({access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:user(id)});
const key=id=>'@lifequest/focus-reward-retry/v1/'+id;
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference',locale:'en-GB'});
  try{
   const page=await ctx.newPage(),errors=[],actions=[],taskWrites=[];
   page.on('pageerror',e=>errors.push(e.message));
   let now=Date.parse(day+'T11:00:00Z'),owner=A,wrongReceipt=false,wrongRecovery=false,loseStart=true,loseClaim=true,status='pending',holdWallet=null,releaseWallet=null;
   const balances={[A]:{xp:800,coins:70},[B]:{xp:0,coins:0}},sessions=new Map();
   await page.clock.install({time:new Date(now)});
   await page.addInitScript(({session,key,B})=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session));if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({version:1,owner:B,id:'00000000-0000-4000-8000-000000000999',minutes:25,stage:'known'}));},{session:session(A),key:key(B),B});
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(method==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user(owner);
    if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:owner===A?'Nora':'Mira',gender:'unset',timezone:zone,onboarded_at:day+'T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false};
    if(u.pathname.endsWith('/rest/v1/user_state')){if(holdWallet)await holdWallet;data={level:owner===A?5:1,xp_total:balances[owner].xp,coins:balances[owner].coins,trust:0,streak_current:0,streak_best:0,shutdowns_today:0,cooldown_until:null};}
    if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine')data=[{id:'task1',title:'Read a chapter',kind:'one_off',effort:2,important:false,schedule_time:null,duration_min:20}];
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+day)data=[{id:'occ1',task_id:'task1',occurrence_date:day,status,xp_awarded:0,coins_awarded:0,scheduled_at:null}];
    if(u.pathname.includes('/rpc/')){
     const name=u.pathname.split('/').at(-1),req=route.request().postDataJSON();data={};
     if(name==='log_owned_event')data={client_event_id:req.p_client_event_id,logged:true};
     if(name==='complete_occurrence'||name==='uncomplete_occurrence'){taskWrites.push(name);status=name==='complete_occurrence'?'done':'pending';data={occurrence_id:'occ1',xp_total:balances[owner].xp,coins:balances[owner].coins,level:owner===A?5:1,xp_awarded:0,coins_awarded:0,earning_model:'focus',daily_reward_limited:false};}
     if(name==='reviewed_focus_reward_action'){
      assert.equal(req.expected_owner,owner,'explicit owner check');
      actions.push({...req});
      const id=req.p_session_id,action=req.p_action;
      for(const s of sessions.values())if(s.owner===owner&&s.status==='active'&&(now>=s.ends+1800000||!s.confirmed&&now>=s.ends))s.status='expired';
      let row=id?sessions.get(id):[...sessions.values()].find(s=>s.owner===owner&&s.status==='active');
      if(row?.owner!==owner)row=undefined;
      let outcome=row?.status||'none',abort=false;
      if(action==='start'&&!row){
       row=[...sessions.values()].find(s=>s.owner===owner&&s.status==='active');
       if(row)outcome='active_exists';
       else{
        if(loseStart&&w===390){loseStart=false;return route.abort('failed');}
        row={owner,id,minutes:req.p_minutes,start:now,half:now+req.p_minutes*30000,ends:now+req.p_minutes*60000,confirmed:null,status:'active',xp:0,coins:0};sessions.set(id,row);outcome='active';if(loseStart){loseStart=false;abort=true;}
       }
      }else if(row?.status==='active'&&action==='confirm'){
       if(now<row.half)outcome='too_early';else{row.confirmed=row.confirmed||now;outcome='confirmed';}
      }else if(row?.status==='active'&&action==='claim'){
       if(!row.confirmed)outcome='needs_confirmation';else if(now<row.ends)outcome='too_early';else{row.status='claimed';row.closed=now;outcome='claimed';row.xp=row.minutes;row.coins=Math.floor(row.minutes/15);balances[owner].xp+=row.xp;balances[owner].coins+=row.coins;if(loseClaim){loseClaim=false;abort=true;}}
      }else if(row?.status==='active'&&action==='cancel'){row.status='cancelled';row.closed=now;outcome='cancelled';}
      const iso=t=>new Date(t).toISOString();
      data={owner_id:wrongReceipt?(owner===A?B:A):owner,outcome,id:row?.id??null,...(row?{duration_minutes:row.minutes,server_now:iso(now),confirm_at:iso(row.half),ends_at:iso(row.ends),confirmed_at:row.confirmed?iso(row.confirmed):null,xp_awarded:row.xp,coins_awarded:row.coins}:{})};
      if(abort)return route.abort('failed');
     }
     if(name==='reviewed_focus_reward_recovery'){
      assert.deepEqual(req,{expected_owner:owner});const iso=t=>new Date(t).toISOString();
      const rows=[...sessions.values()].filter(r=>r.owner===owner).sort((a,b)=>b.start-a.start).map(r=>({id:r.id,duration_minutes:r.minutes,starts_at:iso(r.start),confirmed_at:r.confirmed?iso(r.confirmed):null,closed_at:r.status==='active'?null:iso(r.closed??now),status:r.status,xp_awarded:r.xp,coins_awarded:r.coins}));
      data={owner_id:wrongRecovery?(owner===A?B:A):owner,active:rows.find(r=>r.status==='active')??null,latest:rows[0]??null};
     }
     if(name==='reviewed_focus_reward_history'){
      assert.equal(req.expected_owner,owner);assert.equal(req.p_limit,20);
      const iso=t=>new Date(t).toISOString();
      data={owner_id:owner,has_more:false,rows:[...sessions.values()].filter(r=>r.owner===owner).sort((a,b)=>b.start-a.start).map(r=>({id:r.id,duration_minutes:r.minutes,starts_at:iso(r.start),confirmed_at:r.confirmed?iso(r.confirmed):null,closed_at:r.status==='active'?null:iso(r.closed??now),status:r.status,xp_awarded:r.xp,coins_awarded:r.coins}))};
     }
     if(name==='x_rewards_action'){
      assert.equal(req.expected_owner,owner);
      const count=[...sessions.values()].filter(x=>x.owner===owner&&x.status==='claimed').length;
      data={owner_id:owner,coins:balances[owner].coins,level:owner===A?5:1,tasks:1000,best_streak:5,gift_day:1,claimed_today:false,room_open:true,owned:[],claimed:[],equipped:null,outfit_owned:['starter_coat'],equipped_outfit:'starter_coat',outcome:'view',star_jar_available:true,earning_model:'focus',focus_sessions:count,focus_days:count?1:0,first_steps_ready:false,showed_up_ready:false};
     }
    }
    return route.fulfill({status:200,headers,json:data});
   });
   const b=name=>page.getByRole('button',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),panel=page.getByTestId('focus-reward-screen');
   const read=async id=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key(id));
   const mutations=()=>actions.filter(r=>r.p_action!=='view');
   await page.goto(site+'#/agenda');const task=page.getByRole('checkbox',{name:/Read a chapter/});await task.waitFor();await task.tap();await t('Done · Progress recorded').waitFor();assert.equal(balances[A].coins,70);
   await b('← Home').tap();await b('Focus & earn').tap();await panel.waitFor();
   if(w===320){
    await page.evaluate(k=>localStorage.setItem(k,'{damaged no active'),key(A));await page.reload();
    await t('Recover your saved session').waitFor();assert.equal(await b('Start focus session').count(),0);
    wrongRecovery=true;await b('Review saved server session').tap();await t('Couldn’t confirm the session. Your exact saved request is kept. Check the server before trying again.').waitFor();assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),'{damaged no active');
    wrongRecovery=false;await b('Review saved server session').tap();await t('No active session was saved at this check.').waitFor();await page.screenshot({path:out+'/focus-recovery-'+w+'.png'});assert.equal(mutations().length,0);
    await b('Close damaged retry copy and check').tap();await b('Start focus session').waitFor();assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),null);
   }
   await b('Start focus session').waitFor();assert.equal(await b('Start focus session').isEnabled(),false);assert.equal(mutations().length,0);
   const tones=['rgb(220, 238, 230)','rgb(224, 234, 241)','rgb(247, 228, 186)'];
   for(const [i,n] of [15,25,45].entries()){
    const option=b(n+' min'),bounds=await option.boundingBox();assert(bounds&&bounds.height>=44&&bounds.width>=44&&bounds.x>=0&&bounds.x+bounds.width<=w);
    assert.equal(await option.getAttribute('aria-pressed'),'false');assert.equal(await option.evaluate(e=>getComputedStyle(e).backgroundColor),tones[i]);
   }
   await page.screenshot({path:out+'/focus-choose-'+w+'.png'});await b('15 min').tap();assert.equal(await b('15 min').getAttribute('aria-pressed'),'true');assert.equal(await b('25 min').getAttribute('aria-pressed'),'false');assert.equal(await b('Start focus session').isEnabled(),true);assert.equal(mutations().length,0);await page.screenshot({path:out+'/focus-selected-'+w+'.png'});await b('Start focus session').tap();
   await t('Couldn’t confirm the session. Your exact saved request is kept. Check the server before trying again.').waitFor();
   const pending=await read(A);assert.equal(pending.stage,'start_pending');assert.equal(sessions.size,w===390?0:1);assert.equal(mutations()[0].p_session_id,pending.id);
   await page.reload();await panel.waitFor();
   if(w===390)await b('Retry saved start').tap();
   await b('Confirm halfway check-in').waitFor();
   if(w===390)assert.equal(mutations()[1].p_session_id,pending.id);
   assert.equal((await read(A)).stage,'known');assert.equal(mutations().length,w===390?2:1);assert.equal(sessions.size,1);
   assert.equal(await b('Confirm halfway check-in').isEnabled(),false);assert.equal(await b('Claim focus reward').isEnabled(),false);
   const meter=page.getByRole('progressbar',{name:'Estimated session time elapsed'});
   const startMeter=await meter.getAttribute('aria-valuenow');assert(startMeter!==null&&Number(startMeter)>=0&&Number(startMeter)<=2,'New session elapsed meter starts near zero');
   if(w===390||w===430){
    const before=mutations().length;
    await page.evaluate(k=>localStorage.setItem(k,'{damaged active'),key(A));
    holdWallet=new Promise(resolve=>{releaseWallet=resolve;});await page.reload();
    const reviewButton=b('Review saved server session');
    let beforeWallet;
    try{
     await t('Recover your saved session').waitFor();await reviewButton.scrollIntoViewIfNeeded();
     assert.equal(await t('Lv. 5 · 70 Coins').count(),0,'Wallet has not loaded yet');
     beforeWallet=await reviewButton.boundingBox();assert(beforeWallet);
    }finally{releaseWallet();holdWallet=null;}
    await t('Lv. 5 · 70 Coins').waitFor();
    const afterWallet=await reviewButton.boundingBox();assert(afterWallet);
    assert(Math.abs(afterWallet.y-beforeWallet.y)<=1&&Math.abs(afterWallet.x-beforeWallet.x)<=1,'Loading the wallet must not move the recovery button under an in-progress tap: '+JSON.stringify({beforeWallet,afterWallet}));
    await reviewButton.tap();await t('A saved 15-minute active session was found. Its current timing still needs a Check.').waitFor();await t('Recover your saved session').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/focus-recovery-'+w+'.png'});
    if(w===430){
     await page.evaluate(k=>localStorage.setItem(k,'{new damaged bytes'),key(A));
     await b('Restore and check session').tap();await t('The saved session changed in another window. Check it again before acting.').waitFor();
     assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),'{new damaged bytes');
     await b('Check').tap();await t('Recover your saved session').waitFor();await b('Review saved server session').tap();await t('A saved 15-minute active session was found. Its current timing still needs a Check.').waitFor();
    }
    await b('Restore and check session').tap();await b('Confirm halfway check-in').waitFor();
    assert.equal((await read(A)).id,pending.id);assert.equal(mutations().length,before);assert.equal(sessions.size,1);
   }
   // Changing only the device clock cannot unlock a server-clock claim.
   await page.clock.setSystemTime(new Date(now+3600000));assert.equal(await b('Claim focus reward').isEnabled(),false);
   await page.clock.setSystemTime(new Date(now));
   now+=8*60000;await page.clock.fastForward(8*60000);
   await b('Confirm halfway check-in').waitFor({state:'visible'});await b('Confirm halfway check-in').tap();await t('Halfway check-in saved. Finish at your own pace.').waitFor();
   assert.equal(await b('Claim focus reward').isEnabled(),false);
   const elapsed=Number(await meter.getAttribute('aria-valuenow'));assert(elapsed>=53&&elapsed<=55,'Only server-anchored elapsed estimate after halfway; got '+elapsed);
   const meterBounds=await meter.boundingBox();assert(meterBounds&&meterBounds.width>180&&meterBounds.x>=0&&meterBounds.x+meterBounds.width<=w,'Timer meter fits viewport');
   await page.screenshot({path:out+'/focus-active-'+w+'.png'});
   const claimBounds=await b('Claim focus reward').boundingBox();assert(claimBounds.height>=44&&claimBounds.y+claimBounds.height<h,'claim control fits active phone view');
   now+=7*60000;await page.clock.fastForward(7*60000);await b('Claim focus reward').tap();
   await t('Couldn’t confirm the session. Your exact saved request is kept. Check the server before trying again.').waitFor();
   assert.equal(balances[A].coins,71);
   await page.reload();await t('Reward received').waitFor();await t('+15 XP · +1 Coin').waitFor();assert.equal(balances[A].xp,815);
   assert.equal(mutations().filter(r=>r.p_action==='claim').length,1);assert.equal((await read(A)).id,pending.id);
   await page.screenshot({path:out+'/focus-claimed-'+w+'.png'});
   const previous=mutations().length;await b('Show focus history').tap();await t('15 minutes · Claimed').waitFor();assert.equal(await page.getByTestId('focus-session-panel').count(),0,'History has its own view, not a competing timer');await page.getByTestId('focus-history-panel').waitFor();const close=await b('Close focus history').boundingBox();assert(close&&close.height>=44&&close.x>=0&&close.x+close.width<=w);await t('15 minutes · Claimed').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/focus-history-'+w+'.png'});assert.equal(mutations().length,previous);await b('Close focus history').tap();await t('Reward received').waitFor();assert.equal(await page.getByTestId('focus-history-panel').count(),0);assert.equal(mutations().length,previous);
   await b('Home').tap();await b('Chat with X').tap();await page.getByRole('textbox',{name:'Message X'}).fill('Open focus & earn');await b('Send message').tap();await t('Reward received').waitFor();
   const prior=mutations().length;
   if(w===320){
    const old=await read(A);
    await page.evaluate(({k,rec})=>localStorage.setItem(k,JSON.stringify({...rec,id:'00000000-0000-4000-8000-000000000998'})),{k:key(A),rec:old});
    await b('25 min').tap();await b('Start focus session').tap();
    await t('The saved session changed in another window. Check it again before acting.').waitFor();assert.equal(mutations().length,prior);
    await page.evaluate(({k,rec})=>localStorage.setItem(k,JSON.stringify(rec)),{k:key(A),rec:old});
    await b('Check').tap();await t('Reward received').waitFor();
   }
   await b('25 min').tap();await b('Start focus session').tap();await b('Cancel session').waitFor();
   await b('Cancel session').tap();assert.equal(mutations().length,prior+1);await b('Keep session').tap();await b('Cancel session').tap();await b('Confirm cancellation').tap();await t('Session cancelled').waitFor();
   assert.equal(balances[A].coins,71);assert.equal(mutations().filter(r=>r.p_action==='start').length,w===390?3:2);
   await b('Chat').tap();await b('Home').tap();await b('Achievements').tap();await t('Claim three focus sessions. 1/3').waitFor();assert.equal(await b('Claim First steps · 10 Coins').isEnabled(),false);
   await b('Focus & earn').tap();await t('Session cancelled').waitFor();
   if(w===430){
    const aCopy=await read(A);
    owner=B;wrongReceipt=true;await page.evaluate(f=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(f)),session(B));await page.reload();
    await t('Couldn’t confirm the session. Your exact saved request is kept. Check the server before trying again.').waitFor();assert.equal(await b('Start focus session').count(),0);
    wrongReceipt=false;await b('Check').tap();await b('Start focus session').waitFor();assert.equal(await b('Start focus session').isEnabled(),false);assert.deepEqual(await read(A),aCopy);assert.equal(balances[B].coins,0);await b('Show focus history').tap();await t('No saved focus sessions yet.').waitFor();
   }
   assert.deepEqual(taskWrites,['complete_occurrence']);assert.deepEqual(errors,[]);
   console.log(w+'px focus earn: real signed-in Home/Chat/Rewards entry, task no credit, start and claim lost receipt recovery, server clock, explicit halfway and cancel, owner isolation PASS');
  }catch(e){console.error('Focus QA failure',w,await ctx.pages()[0]?.locator('body').innerText().catch(()=>''));await ctx.pages()[0]?.screenshot({path:out+'/focus-failed-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
