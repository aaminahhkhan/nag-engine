const {openPromiseView}=require('./promiseNavigation.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-promise-history-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000531',today='2026-12-23',zone='Asia/Karachi';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'promise-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'};
const session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'});
 try{
  const page=await ctx.newPage(),errors=[],reads=[],writes=[],unexpected=[];
  let ended=false,wrong=w===390,correction=null,prayerCorrection=null,wrongPrayer=w===390,wrongRecent=w===390;const recentReads=[];const personalCorrections=[],personalCalls=[];let badCursor=true;const pageReads=[];const correctionCalls=[],prayerReviewCalls=[],prayerCorrectionCalls=[];
  const vow={id:'vow',text:'Read quietly',check_type:'vow',weight:1,status:'active',starts_at:'2026-12-20T00:00:00Z',created_at:'2026-12-20T00:00:00Z',ends_at:null};
  const pastVow={...vow,id:'past-vow',text:'Old quiet promise',status:'ended',starts_at:'2026-11-01T00:00:00Z',created_at:'2026-11-01T00:00:00Z',ends_at:'2026-12-22T00:00:00Z'};
  const task={id:'task',text:'Finish my tasks',check_type:'task_linked',weight:2,status:'active',starts_at:'2026-12-20T00:00:00Z',created_at:'2026-12-20T00:00:00Z',ends_at:null};
  const prayer={id:'prayer',text:'Keep Isha record',check_type:'prayer_linked',params:{prayer_goal:'selected',prayer:'isha',timing:'in_window'},weight:3,status:'active',starts_at:'2026-12-20T00:00:00Z',created_at:'2026-12-20T00:00:00Z',ends_at:null};
  const result=(id,promise_id,result_date,result,trust_delta,user_id=owner)=>({id,user_id,promise_id,result_date,result,trust_delta});
  const pastRows=[result('r6','past-vow','2026-12-21','broken',0),...Array.from({length:35},(_,i)=>{const date=new Date(Date.UTC(2026,11,20-i)).toISOString().slice(0,10);return result('old-'+i,'past-vow',date,i%2?'kept':'broken',0);})];
  const savedOlder=pastRows[15];personalCorrections.push({id:'older-saved-correction',user_id:owner,promise_id:'past-vow',result_id:savedOlder.id,result_date:savedOlder.result_date,original_result:savedOlder.result,original_trust_delta:0,result:savedOlder.result==='kept'?'broken':'kept',trust_delta:0,personal_review_day:today,review_zone:zone});
  page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(today+'T16:00:00+05:00')});
  await page.addInitScript(s=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s))},session);
  await ctx.route('https://lifequest-demo.invalid/**',async route=>{
   const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
   const reply=(data,status=200)=>route.fulfill({status,headers,json:data});
   if(method==='OPTIONS')return route.fulfill({status:200,headers});
   let data=[];
   if(u.pathname==='/auth/v1/user')data=user;
   if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
   if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:20,streak_current:0,streak_best:0,shutdowns_today:0};
   if(u.pathname.endsWith('/rest/v1/promises'))data=[vow,{...task,status:ended?'ended':'active',ends_at:ended?today+'T11:00:00Z':null},prayer,pastVow];
   if(u.pathname.endsWith('/rest/v1/promise_results')){
    const id=u.searchParams.get('promise_id');
    if(id){assert.equal(u.searchParams.get('user_id'),'eq.'+owner);assert.equal(u.searchParams.get('order'),'result_date.desc');assert.equal(u.searchParams.get('limit'),'11');reads.push(id);
     if(wrong){wrong=false;data=[result('wrong','vow',today,'kept',0,'other')];}
     else data=id==='eq.vow'?[result('r1','vow',today,'kept',0),result('r2','vow','2026-12-21','broken',-2),result('r5','vow','2026-12-20','kept',1)]:id==='eq.past-vow'?pastRows:id==='eq.prayer'?[result('r4','prayer','2026-12-22','kept',2)]:[result('r3','task','2026-12-22','kept',2)];
     if(id==='eq.past-vow'){
      const cursor=u.searchParams.get('result_date');pageReads.push(cursor);
      if(cursor){assert.match(cursor,/^lt\.\d{4}-\d{2}-\d{2}$/);
       if(badCursor){badCursor=false;data=pastRows.slice(0,11);} // server returned the wrong page; must refuse.
       else data=pastRows.filter(r=>r.result_date<cursor.slice(3)).slice(0,11);
      }else data=pastRows.slice(0,11);
     }
    }else data=[{promise_id:'vow',result:'kept'}];
   }
   if(u.pathname.endsWith('/rest/v1/vow_result_corrections')){assert.equal(u.searchParams.get('user_id'),'eq.'+owner);data=[correction,...personalCorrections].filter(Boolean).filter(c=>(!u.searchParams.get('promise_id')||u.searchParams.get('promise_id')==='eq.'+c.promise_id)&&(!u.searchParams.get('result_date')||u.searchParams.get('result_date')==='eq.'+c.result_date)&&(!u.searchParams.get('result_id')||u.searchParams.get('result_id').slice(4,-1).split(',').includes(c.result_id)));}
   if(u.pathname.endsWith('/rest/v1/prayer_promise_corrections')){assert.equal(u.searchParams.get('user_id'),'eq.'+owner);data=prayerCorrection?[prayerCorrection]:[];}
   if(u.pathname.includes('/rpc/')){
    const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
    if(action==='get_lifequest_promise_capacity'){assert.equal(args.expected_owner,owner);data={owner_id:owner,max_active:5,active_count:ended?2:3,next_level:5};}
    else if(action==='correct_vow_result'){
     assert.equal(args.expected_owner,owner);assert.equal(args.expected_zone,zone);assert.equal(args.expected_day,today);
     assert.equal(args.expected_promise,'vow');assert.equal(args.expected_result_id,'r1');assert.equal(args.expected_result,'kept');assert.equal(args.expected_delta,0);
     correctionCalls.push(args);
     if(!correction)correction={id:args.request_id,user_id:owner,promise_id:'vow',result_id:'r1',result_date:today,original_result:'kept',original_trust_delta:0,result:'broken',trust_delta:0};
     else assert.equal(args.request_id,correction.id);
     if(w===390&&correctionCalls.length===1)return reply({message:'Lost response'},503);
     data=correction;
    }else if(action==='correct_older_vow_result'){
     assert.equal(args.expected_owner,owner);assert.equal(args.expected_zone,zone);assert.equal(args.expected_day,today);
     const active=args.expected_promise==='vow';assert.equal(args.expected_promise,active?'vow':'past-vow');
     assert.equal(args.expected_result_id,active?'r5':'r6');assert.equal(args.expected_source_day,active?'2026-12-20':'2026-12-21');
     assert.equal(args.expected_result,active?'kept':'broken');assert.equal(args.expected_delta,active?1:0);
     personalCalls.push(args);let saved=personalCorrections.find(c=>c.result_id===args.expected_result_id);
     if(!saved){saved={id:args.request_id,user_id:owner,promise_id:args.expected_promise,result_id:args.expected_result_id,result_date:args.expected_source_day,original_result:args.expected_result,original_trust_delta:args.expected_delta,result:active?'broken':'kept',trust_delta:0,personal_review_day:today,review_zone:zone};personalCorrections.push(saved);}
     else assert.equal(args.request_id,saved.id);
     if(w===390&&personalCalls.length===1)return reply({...saved,user_id:'other'});
     data=saved;
    }else if(action==='review_promise_recent_evidence'){
     assert.equal(args.expected_owner,owner);assert.equal(args.expected_zone,zone);assert.equal(args.expected_day,today);
     recentReads.push(args.expected_promise);
     const row=(d,kind,observed=null,completed=null,unknown=null,target=null)=>({start_day:d,end_day:d,kind,observed,completed,unknown,target,expected_slots:null});
     data={owner_id:wrongRecent?'other':owner,promise_id:args.expected_promise,today,zone,mode:'daily',rows:args.expected_promise==='task'?[row('2026-12-21','task_records',3,1,1,2),row('2026-12-20','no_records')]:args.expected_promise==='vow'?[row('2026-12-22','voluntary')]:[row('2026-12-21','window_open'),row('2026-12-20','prayer_records',1,1,0,1)]};wrongRecent=false;
    }else if(action==='review_prayer_promise_evidence'){
     assert.equal(args.expected_owner,owner);assert.equal(args.expected_zone,zone);assert.equal(args.expected_day,today);assert.equal(args.expected_promise,'prayer');assert.equal(args.expected_result_id,'r4');assert.equal(args.expected_result,'kept');assert.equal(args.expected_delta,2);
     prayerReviewCalls.push(args);data={owner_id:wrongPrayer?'other':owner,promise_id:'prayer',result_id:'r4',result_date:'2026-12-22',original_result:'kept',original_trust_delta:2,observed_result:'broken',already_corrected:!!prayerCorrection,max_compensation:-2};wrongPrayer=false;
    }else if(action==='correct_prayer_promise_evidence'){
     assert.equal(args.expected_owner,owner);assert.equal(args.expected_observed,'broken');assert.equal(args.expected_result_id,'r4');prayerCorrectionCalls.push(args);
     if(!prayerCorrection)prayerCorrection={id:args.request_id,user_id:owner,promise_id:'prayer',result_id:'r4',result_date:'2026-12-22',original_result:'kept',original_trust_delta:2,result:'broken',trust_delta:-2};
     else assert.equal(args.request_id,prayerCorrection.id);
     if(w===390&&prayerCorrectionCalls.length===1)return reply({message:'Lost response'},503);
     data=prayerCorrection;
    }else if(action==='end_promise'){assert.deepEqual(args,{p_promise_id:'task'});writes.push(args);ended=true;data={ok:true,promise_id:'task'};}
    else if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
    else if(/checkin_vow|adjust_trust|complete_occurrence|create_task|award|purchase/.test(action))unexpected.push(action);
   }
   return reply(data);
  });
  const b=name=>page.getByRole('button',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
  await page.goto(site+'#/promises');await t('Saved result today: Kept').waitFor();await t('3 / 5 active promises').waitFor();
  assert.equal(await t('Saved result today: Kept').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(220, 235, 220)');
  for(const name of ['Active promises','New promise','Past promises']){const rect=await page.getByRole('tab',{name,exact:true}).boundingBox();assert(rect&&rect.height>=44&&rect.width>=44&&rect.y+rect.height<=h);}
  if(w===430){await page.getByRole('tab',{name:'Active promises',exact:true}).focus();await page.keyboard.press('ArrowRight');await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='New promise');assert.equal(await page.getByRole('tab',{name:'New promise',exact:true}).getAttribute('aria-selected'),'true');}else await openPromiseView(page,'new');await page.getByRole('heading',{name:'Make a Promise',exact:true}).waitFor();
  const form=page.getByRole('textbox',{name:'Promise text',exact:true});
  const list=page.getByTestId('promises-scroll');
  await form.scrollIntoViewIfNeeded();await form.fill('');assert.equal(await b('Log Promise').isEnabled(),false);
  await page.screenshot({path:out+'/promise-form-'+w+'.png'});
  const fixed=await b('Log Promise').boundingBox();assert(fixed&&fixed.height>=44&&fixed.y+fixed.height<=h);assert.equal(await page.getByTestId('promise-history-vow').isVisible(),false,'Do not mix history and the new form');await openPromiseView(page,'active');assert.equal(await form.count(),0);
  assert.equal(await b('Kept today').isEnabled(),false);assert.equal(await b('Broke it').isEnabled(),false);
  assert.equal(reads.length,0);
  const history=page.getByTestId('promise-history-vow');await history.getByRole('button',{name:'View saved results for Read quietly',exact:true}).tap();
  if(w===390){await history.getByText('Couldn’t verify saved results. Try again.',{exact:true}).waitFor();await history.getByRole('button',{name:'Retry saved results'}).tap();}
  await history.getByText('23 Dec 2026 · Kept',{exact:true}).waitFor();await history.getByText('Recorded trust change: 0',{exact:true}).waitFor();
  await history.getByText('21 Dec 2026 · Broken',{exact:true}).waitFor();await history.getByText('Recorded trust change: -2',{exact:true}).waitFor();
  await history.scrollIntoViewIfNeeded();const listBounds=await page.getByTestId('promises-scroll').boundingBox(),xBounds=await page.getByRole('button',{name:'Poke X',exact:true}).boundingBox();assert(listBounds&&xBounds&&listBounds.y+listBounds.height<=xBounds.y+1,'X must not overlap saved history');await page.screenshot({path:out+'/history-'+w+'.png'});
  await history.getByRole('button',{name:'Correct today’s check-in'}).tap();
  await history.getByText('Change today’s result to Broken?',{exact:true}).waitFor();await openPromiseView(page,'past');assert.equal(await history.isVisible(),false);assert.equal(correctionCalls.length,0);await b('Return to promise review').tap();await history.getByText('Change today’s result to Broken?',{exact:true}).waitFor();
  await page.waitForFunction(()=>[...document.querySelectorAll('[aria-label]')].some(e=>e.getAttribute('aria-label')==='Review end promise: Finish my tasks'&&(e.getAttribute('aria-disabled')==='true'||e.disabled===true)));
  assert.equal(await b('Review end promise: Finish my tasks').isEnabled(),false);
  await history.getByRole('button',{name:'Keep original result'}).tap();assert.equal(correctionCalls.length,0);
  await history.getByRole('button',{name:'Correct today’s check-in'}).tap();
  await page.screenshot({path:out+'/correction-review-'+w+'.png'});
  await history.getByRole('button',{name:'Confirm correction'}).tap();
  if(w===390){await history.getByText('Could not confirm the correction. Retry this review or refresh saved results.',{exact:true}).waitFor();await history.getByRole('button',{name:'Confirm correction'}).tap();}
  await history.getByText('Corrected to Broken',{exact:true}).waitFor();await t('Corrected result today: Broken').waitFor();
  await history.getByText('23 Dec 2026 · Kept',{exact:true}).waitFor();
  assert.equal(await history.getByRole('button',{name:'Correct today’s check-in'}).count(),0);
  const older=history.getByRole('button',{name:'Correct older personal check-in for 2026-12-20'});
  await older.tap();await history.getByText('Change your personal check-in for 20 Dec 2026 to Broken?',{exact:true}).waitFor();
  await history.getByText(/No Trust, XP, Coins or streak change/).waitFor();
  await history.getByRole('button',{name:'Keep original result'}).tap();assert.equal(personalCalls.length,0);
  await older.tap();await history.getByText('Change your personal check-in for 20 Dec 2026 to Broken?',{exact:true}).evaluate(el=>el.scrollIntoView({block:'center'}));await page.screenshot({path:out+'/older-vow-review-'+w+'.png'});
  await history.getByRole('button',{name:'Confirm correction'}).tap();
  if(w===390){await history.getByText('Could not verify the personal correction. Retry the same review or refresh the saved record.',{exact:true}).waitFor();await history.getByRole('button',{name:'Confirm correction'}).tap();}
  await history.getByText('Personal correction: Broken',{exact:true}).waitFor();await history.getByText('20 Dec 2026 · Kept',{exact:true}).waitFor();assert.equal(await older.count(),0);
  await t('Corrected result today: Broken').waitFor();
  await openPromiseView(page,'past');const pastVowHistory=page.getByTestId('promise-history-past-vow');await pastVowHistory.getByRole('button',{name:'View saved results for Old quiet promise'}).tap();
  await pastVowHistory.getByRole('button',{name:'Correct older personal check-in for 2026-12-21'}).tap();
  await pastVowHistory.getByRole('button',{name:'Confirm correction'}).tap();
  await pastVowHistory.getByText('Personal correction: Kept',{exact:true}).waitFor();await pastVowHistory.getByText('21 Dec 2026 · Broken',{exact:true}).waitFor();
  const rowIds=()=>pastVowHistory.locator('[data-testid^="promise-history-row-"]').evaluateAll(els=>els.map(el=>el.getAttribute('data-testid').replace('promise-history-row-','')));
  const next=pastVowHistory.getByRole('button',{name:'Older saved results'}),previous=pastVowHistory.getByRole('button',{name:'Newer saved results'});
  await pastVowHistory.getByText('Page 1 · Latest results',{exact:true}).waitFor();assert.equal(await previous.isEnabled(),false);
  assert.deepEqual(await rowIds(),pastRows.slice(0,10).map(r=>r.id));await pastVowHistory.getByTestId('promise-history-page').evaluate(el=>el.scrollIntoView({block:'start'}));
  for(const button of [next,previous]){const bounds=await button.boundingBox();assert(bounds&&bounds.height>=44&&bounds.width>=44&&bounds.x>=0&&bounds.x+bounds.width<=w);}
  const colors=await pastVowHistory.getByTestId('promise-history-row-r6').evaluate(el=>({row:getComputedStyle(el).backgroundColor,title:getComputedStyle(el.firstElementChild).color}));
  const keptColors=await pastVowHistory.getByTestId('promise-history-row-old-1').evaluate(el=>({row:getComputedStyle(el).backgroundColor,title:getComputedStyle(el.firstElementChild).color}));
  function contrast(f,b){const lum=x=>x.match(/\d+/g).slice(0,3).map(Number).map(n=>n/255).map(n=>n<=0.04045?n/12.92:((n+0.055)/1.055)**2.4).reduce((a,n,i)=>a+n*[0.2126,0.7152,0.0722][i],0);const l=[lum(f),lum(b)].sort((a,b)=>b-a);return (l[0]+0.05)/(l[1]+0.05);}
  assert.notEqual(colors.row,keptColors.row);assert(contrast(colors.title,colors.row)>=4.5&&contrast(keptColors.title,keptColors.row)>=4.5);
  const primaryColors=await next.evaluate(el=>({bg:getComputedStyle(el).backgroundColor,fg:getComputedStyle(el.firstElementChild).color}));assert(contrast(primaryColors.fg,primaryColors.bg)>=4.5);
  await page.screenshot({path:out+'/promise-page1-'+w+'.png'});
  await next.tap();await pastVowHistory.getByText('Couldn’t verify saved results. Try again.',{exact:true}).waitFor();assert.deepEqual(await rowIds(),[]);
  await pastVowHistory.getByRole('button',{name:'Retry saved results'}).tap();
  await pastVowHistory.getByText('Page 2 · Earlier results',{exact:true}).waitFor();await pastVowHistory.getByTestId('promise-history-row-'+savedOlder.id).getByText('Personal correction: '+(savedOlder.result==='kept'?'Broken':'Kept'),{exact:true}).waitFor();
  assert.deepEqual(await rowIds(),pastRows.slice(10,20).map(r=>r.id));assert.equal(await previous.isEnabled(),true);
  await pastVowHistory.getByTestId('promise-history-page').evaluate(el=>el.scrollIntoView({block:'start'}));await page.screenshot({path:out+'/promise-page2-'+w+'.png'});
  await next.tap();await pastVowHistory.getByText('Page 3 · Earlier results',{exact:true}).waitFor();await pastVowHistory.getByTestId('promise-history-row-'+pastRows[20].id).waitFor();
  assert.deepEqual(await rowIds(),pastRows.slice(20,30).map(r=>r.id));assert.equal(await next.isEnabled(),true);
  await next.tap();await pastVowHistory.getByText('Page 4 · Earlier results',{exact:true}).waitFor();await pastVowHistory.getByTestId('promise-history-row-'+pastRows[30].id).waitFor();
  assert.deepEqual(await rowIds(),pastRows.slice(30).map(r=>r.id));assert.equal(await next.isEnabled(),false); // These are beyond the old 30-result cutoff.
  await pastVowHistory.getByTestId('promise-history-page').evaluate(el=>el.scrollIntoView({block:'start'}));await page.screenshot({path:out+'/promise-page4-'+w+'.png'});
  await previous.tap();await pastVowHistory.getByTestId('promise-history-row-'+pastRows[20].id).waitFor();assert.deepEqual(await rowIds(),pastRows.slice(20,30).map(r=>r.id));
  await previous.tap();await pastVowHistory.getByTestId('promise-history-row-'+pastRows[10].id).waitFor();assert.deepEqual(await rowIds(),pastRows.slice(10,20).map(r=>r.id));
  await pastVowHistory.getByRole('button',{name:'Return to latest results'}).tap();await pastVowHistory.getByTestId('promise-history-row-r6').waitFor();assert.deepEqual(await rowIds(),pastRows.slice(0,10).map(r=>r.id));
  assert(pageReads.includes('lt.'+pastRows[9].result_date));assert(pageReads.includes('lt.'+pastRows[19].result_date));assert(pageReads.includes('lt.'+pastRows[29].result_date));assert.equal(personalCalls.length,w===390?3:2);
  await openPromiseView(page,'active');await b('Review end promise: Finish my tasks').tap();await t('End this promise? Future checks stop; past results and trust changes stay recorded.').waitFor();
  await b('Keep promise active').tap();assert.equal(writes.length,0);await b('Review end promise: Finish my tasks').tap();await b('Confirm end promise').tap();
  await openPromiseView(page,'past');await t('Past (2)').waitFor();assert.equal(writes.length,1);
  const past=page.getByTestId('promise-history-task');await past.getByRole('button',{name:'View saved results for Finish my tasks',exact:true}).tap();await past.getByText('22 Dec 2026 · Kept',{exact:true}).waitFor();
  await past.getByText('Recorded trust change: +2',{exact:true}).waitFor();assert.equal(recentReads.length,0);
  const recent=past.getByTestId('promise-recent-evidence-task');
  await recent.getByRole('button',{name:'Review unrecorded dates',exact:true}).tap();
  if(w===390){await recent.getByText('Couldn’t verify previous dates for this account. No results or Trust were changed.',{exact:true}).waitFor();assert.equal(await recent.getByText('21 Dec 2026',{exact:true}).count(),0);await recent.getByRole('button',{name:'Refresh unrecorded dates'}).tap();}
  await recent.getByText('1 of 3 matching saved task records show a qualifying completion. 1 completion time is unknown. Reviewed target: 2.',{exact:true}).waitFor();
  await recent.getByText('No matching source records were saved. This is not evidence of a missed promise.',{exact:true}).waitFor();
  assert.equal(await recent.getByText('No saved result',{exact:true}).count(),2);
  await recent.getByText('1 of 3 matching saved task records show a qualifying completion. 1 completion time is unknown. Reviewed target: 2.',{exact:true}).evaluate(el=>el.scrollIntoView({block:'center'}));await page.screenshot({path:out+'/recent-task-'+w+'.png'});
  await recent.getByRole('button',{name:'Hide unrecorded dates'}).tap();assert.equal(await recent.getByText('21 Dec 2026',{exact:true}).count(),0);
  assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
  await openPromiseView(page,'active');const evidence=page.getByTestId('promise-history-prayer');await evidence.getByRole('button',{name:'View saved results for Keep Isha record'}).tap();
  await evidence.getByText('22 Dec 2026 · Kept',{exact:true}).waitFor();
  const recentPrayer=evidence.getByTestId('promise-recent-evidence-prayer');await recentPrayer.getByRole('button',{name:'Review unrecorded dates'}).tap();await recentPrayer.getByText('The saved prayer window is not settled yet.',{exact:true}).waitFor();await recentPrayer.getByText('1 of 1 saved prayer records contain a qualifying mark. Saved rule: 1 prayer.',{exact:true}).waitFor();await recentPrayer.getByRole('button',{name:'Hide unrecorded dates'}).tap();
  await evidence.getByRole('button',{name:'Review saved prayer evidence'}).tap();
  if(w===390){await evidence.getByText('Could not verify the saved prayer record. Refresh and try again.',{exact:true}).waitFor();await evidence.getByRole('button',{name:'Review saved prayer evidence'}).tap();}
  await evidence.getByText('Saved prayer evidence differs',{exact:true}).waitFor();assert.equal(prayerCorrectionCalls.length,0);
  await evidence.getByText(/Current saved result: Broken/).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/prayer-correction-review-'+w+'.png'});
  await evidence.getByRole('button',{name:'Keep original result'}).tap();assert.equal(prayerCorrectionCalls.length,0);
  await evidence.getByRole('button',{name:'Review saved prayer evidence'}).tap();await evidence.getByText('Saved prayer evidence differs',{exact:true}).waitFor();
  await evidence.getByRole('button',{name:'Confirm correction'}).tap();
  if(w===390){await evidence.getByText('Could not confirm the evidence correction. Refresh the record or retry this exact review.',{exact:true}).waitFor();await evidence.getByRole('button',{name:'Confirm correction'}).tap();}
  await evidence.getByText('Prayer evidence corrected to Broken',{exact:true}).waitFor();await evidence.getByText('22 Dec 2026 · Kept',{exact:true}).waitFor();assert.equal(await evidence.getByRole('button',{name:'Review saved prayer evidence'}).count(),0);
  await page.reload();await t('Corrected result today: Broken').waitFor();assert.equal(await b('Kept today').isEnabled(),false);await openPromiseView(page,'past');await t('Past (2)').waitFor();await openPromiseView(page,'active');
  await page.getByTestId('promise-history-vow').getByRole('button',{name:'View saved results for Read quietly'}).tap();
  await page.getByTestId('promise-history-vow').getByText('Personal correction: Broken',{exact:true}).waitFor();
  await openPromiseView(page,'past');await page.getByTestId('promise-history-past-vow').getByRole('button',{name:'View saved results for Old quiet promise'}).tap();
  await openPromiseView(page,'past');await page.getByTestId('promise-history-past-vow').getByText('Personal correction: Kept',{exact:true}).waitFor();
  await openPromiseView(page,'active');await page.getByTestId('promise-history-prayer').getByRole('button',{name:'View saved results for Keep Isha record'}).tap();await page.getByText('Prayer evidence corrected to Broken',{exact:true}).waitFor();
  assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
  console.log('Promise history '+w+'px: exact saved result/trust, reload lock, wrong-owner refusal, correction review/cancel/lost receipt retry, active and ended older personal corrections, bounded exact 4-page history beyond former 30-result limit/cursor refusal/retry/back, original preserved, end review and past history PASS');
 }finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
