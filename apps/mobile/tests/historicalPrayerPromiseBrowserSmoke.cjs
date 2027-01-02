const {openPromiseView}=require('./promiseNavigation.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-prayer-promise-shots';fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000941',other='00000000-0000-4000-8000-000000000942',pid='00000000-0000-4000-8000-000000000943',wid='00000000-0000-4000-8000-000000000944',today='2026-12-24',zone='Asia/Karachi';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),task=id(945),user=id=>({id,aud:'authenticated',role:'authenticated',email:id===owner?'repeat-a@example.invalid':'repeat-b@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00Z'});
const session=id=>({access_token:'fixture-repeat-'+id,refresh_token:'fixture-only',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:user(id)});
const record=(promise,text,params)=>({id:promise,user_id:owner,text,check_type:'prayer_linked',params,weight:2,status:'active',starts_at:'2026-12-01T00:00:00+05:00',created_at:'2026-12-01T00:00:00+05:00',ends_at:null});
const everyday=record(pid,'Record my daily prayers',{}),weekly=record(wid,'Mark Isha',{prayer_goal:'selected',prayer:'isha',timing:'marked'});
const next=d=>new Date(Date.parse(d+'T12:00Z')+86400000).toISOString().slice(0,10);
const names=['fajr','dhuhr','asr','maghrib','isha'],hours=[5,12,16,18,20];
const mark=(d,i,late=false)=>({occurrence_id:id(1000+Number(d.slice(-2))*5+i),prayer:names[i],window_start:d+'T'+String(hours[i]).padStart(2,'0')+':00:00+05:00',window_end:i===4?next(d)+'T04:00:00+05:00':d+'T'+String(hours[i]+1).padStart(2,'0')+':00:00+05:00',marked_at:late?next(d)+'T06:00:00+05:00':d+'T'+String(hours[i]).padStart(2,'0')+':30:00+05:00',within_window:!late});
const base=(p,rule,d,marks)=>({kind:'prayer_period',owner_id:owner,promise_id:p,review_day:today,zone,source_start:d,source_day:d,rule,target:marks.length,completed:marks.length,contract_start:'2026-12-01T00:00:00+05:00',contract_end:null,marks});
const daily=d=>base(pid,'all_prayers',d,names.map((_,i)=>mark(d,i,i===4)));
const week=base(wid,'marked','2026-12-13',[mark('2026-12-13',4,true)]);
const candidates=[daily('2026-12-20'),daily('2026-12-18'),week],summary=({source_start,source_day,rule,target,completed})=>({source_start,source_day,rule,target,completed});
async function check(browser,w,h){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'});
 try{
  const page=await ctx.newPage(),errors=[],writes=[],unexpected=[],returns=new Map(),reads=[];
  let actor=owner,wrong=w===320,stale=w===390,lost=w===390,changed=w===390;
  await page.clock.install({time:new Date(today+'T12:00:00+05:00')});page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(s=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s));},session(owner));
  const savedRows=p=>[...returns.values()].filter(r=>r.promise_id===p).map(r=>r.result).sort((a,b)=>b.result_date.localeCompare(a.result_date));
  await ctx.route('https://lifequest-demo.invalid/**',async route=>{
   const u=new URL(route.request().url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
   const reply=(json,status=200)=>route.fulfill({json,status,headers});if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});let data=[];
   if(u.pathname==='/auth/v1/user')return reply(user(actor));
   if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:actor,display_name:actor===owner?'Nora':'Mira',gender:'unset',timezone:zone,onboarded_at:'2026-12-01T00:00Z',prayer_location:null,intensity:1,nags_enabled:false};
   if(u.pathname.endsWith('/rest/v1/user_state'))data={level:3,xp_total:50,coins:4,trust:20,streak_current:0,streak_best:0,shutdowns_today:0};
   if(u.pathname.endsWith('/rest/v1/promises')&&actor===owner)data=[everyday,weekly];
   if(u.pathname.endsWith('/rest/v1/promise_results')&&actor===owner){const p=u.searchParams.get('promise_id')?.slice(3);data=savedRows(p).filter(r=>!u.searchParams.get('result_date')||u.searchParams.get('result_date')==='eq.'+r.result_date);}
   if(u.pathname.includes('/rpc/')){
    const action=u.pathname.split('/').at(-1),req=route.request().postDataJSON();data={};
    if(action==='get_lifequest_promise_capacity')data={owner_id:actor,max_active:5,active_count:actor===owner?2:0,next_level:5};
    else if(action==='get_weekly_promise_progress'){assert.equal(req.expected_promise,wid);data={owner_id:owner,promise_id:wid,profile_day:today,status:'active',target:2,week_from:'2026-12-21',week_end:'2026-12-27',expected_days:3,recorded_days:2,completed_days:1};}
    else if(action==='list_missed_prayer_promise_dates'){
     assert.equal(actor,owner);assert.deepEqual(req,{expected_owner:owner,expected_zone:zone,expected_day:today,expected_promise:req.expected_promise});reads.push(action);
     data={owner_id:wrong?other:owner,promise_id:req.expected_promise,today,zone,dates:candidates.filter(c=>c.promise_id===req.expected_promise&&!savedRows(req.expected_promise).some(s=>s.result_date===c.source_day)).map(summary)};wrong=false;
    }else if(action==='review_missed_prayer_promise'){
     assert.equal(actor,owner);assert.deepEqual(req,{expected_owner:owner,expected_zone:zone,expected_day:today,expected_promise:req.expected_promise,p_source_day:req.p_source_day});reads.push(action);
     const candidate=candidates.find(c=>c.promise_id===req.expected_promise&&c.source_day===req.p_source_day);
     data={owner_id:owner,promise_id:req.expected_promise,today,zone,source_day:req.p_source_day,candidate:changed?null:candidate};changed=false;
    }else if(action==='confirm_missed_prayer_promise'){
     assert.equal(actor,owner);assert.deepEqual(Object.keys(req).sort(),['expected_day','expected_owner','expected_promise','expected_zone','p_evidence','p_request_id']);
     assert.equal(req.expected_owner,owner);assert.equal(req.expected_zone,zone);assert.equal(req.expected_day,today);
     const candidate=candidates.find(c=>c.promise_id===req.expected_promise&&c.source_day===req.p_evidence.source_day);assert.deepEqual(req.p_evidence,candidate);writes.push(req);
     if(stale){stale=false;data={owner_id:owner,promise_id:req.expected_promise,request_id:req.p_request_id,outcome:'changed'};}
     else if(returns.has(req.p_request_id))data=returns.get(req.p_request_id);
     else{
      assert(!savedRows(req.expected_promise).some(r=>r.result_date===candidate.source_day),'separate request must not duplicate result');
      data={owner_id:owner,promise_id:req.expected_promise,request_id:req.p_request_id,outcome:'saved',result:{id:req.p_request_id,user_id:owner,promise_id:req.expected_promise,result_date:candidate.source_day,result:'kept',trust_delta:0,recovery_evidence:candidate}};
      returns.set(req.p_request_id,data);
      if(lost){lost=false;return reply({message:'lost response'},503);}
     }
    }else if(action==='log_owned_event')data={client_event_id:req.p_client_event_id,logged:true};
    else if(/vow_checkin|adjust_trust|end_promise|complete_occurrence|record_promise_result|reward|purchase/.test(action))unexpected.push(action);
   }
   return reply(data);
  });
  const b=name=>page.getByRole('button',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),p=page.getByTestId('historical-prayer-'+pid),q=page.getByTestId('historical-prayer-'+wid);
  const click=(panel,name)=>panel.getByRole('button',{name,exact:true}).tap();
  const open=()=>click(p,'Check older saved prayer marks'),select=(d)=>click(p,'Review period ending '+d),confirm=()=>click(p,'Record older period as kept');
  await page.goto(site+'#/promises');await t(everyday.text).waitFor();
  await open();
  if(w===320){await p.getByText('Couldn’t verify older dates. No promise result or Trust was changed.',{exact:true}).waitFor();await click(p,'Refresh older completed periods');}
  await p.getByText('20 Dec 2026',{exact:true}).waitFor();assert.equal(writes.length,0);
  await select('2026-12-20');
  if(w===390){await p.getByText(/saved evidence may have changed/).waitFor();assert.equal(writes.length,0);await click(p,'Refresh older completed periods');await select('2026-12-20');}
  await p.getByText('Fajr · Within window',{exact:true}).waitFor();await p.getByText('Isha · Marked late',{exact:true}).waitFor();assert.equal(await b('Review end promise: '+everyday.text).isEnabled(),false);assert.equal(writes.length,0);
  await p.getByTestId('repeating-promise-exact-review').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/prayer-promise-review-'+w+'.png'});
  if(w===320){await click(p,'Back to older dates');await click(p,'Close older period review');assert.equal(await b('Review end promise: '+everyday.text).isEnabled(),true);assert.equal(writes.length,0);await open();await select('2026-12-20');}
  if(w===430){
   actor=other;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),session(other));await page.reload();await openPromiseView(page,'active');await t('No active promises yet.').waitFor();assert.equal(await p.count(),0);assert.equal(writes.length,0);
   actor=owner;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),session(owner));await page.reload();await open();await select('2026-12-20');
  }
  await confirm();
  if(w===390){
   await p.getByText(/period or its saved records changed/).waitFor();assert.equal(returns.size,0);
   await click(p,'Refresh older completed periods');await select('2026-12-20');await confirm();
   await p.getByText(/Couldn’t verify the save/).waitFor();assert.equal(returns.size,1);await click(p,'Retry exact saved period');
  }
  await p.getByText(/promise continues. No Trust, XP or Coins changed/).waitFor();
  if(w===390)assert.equal(writes[1].p_request_id,writes[2].p_request_id);
  assert.equal(await p.getByRole('button',{name:'Review period ending 2026-12-20',exact:true}).count(),0);
  await click(p,'Close older period review');await b('View saved results for '+everyday.text).tap();await t('20 Dec 2026 · Kept').waitFor();await t('Reviewed later from 5 saved prayer marks (not independent proof of worship). Recorded without retroactive Trust.').waitFor();
  // Keep the history open as a second period is recorded. The actual history
  // panel reloads and shows the new result without changing the contract.
  await open();await select('2026-12-18');await confirm();await p.getByText(/promise continues. No Trust, XP or Coins changed/).waitFor();await click(p,'Close older period review');await t('18 Dec 2026 · Kept').waitFor();
  await click(q,'Check older saved prayer marks');await click(q,'Review period ending 2026-12-13');
  await q.getByText('13 Dec 2026 · 1 / 1 saved marks',{exact:true}).waitFor();await click(q,'Record older period as kept');await q.getByText(/promise continues/).waitFor();await click(q,'Close older period review');
  await b('View saved results for '+weekly.text).tap();await t('13 Dec 2026 · Kept').waitFor();
  await page.reload();await t(everyday.text).waitFor();await b('View saved results for '+everyday.text).tap();await t('20 Dec 2026 · Kept').waitFor();await t('18 Dec 2026 · Kept').waitFor();await b('View saved results for '+weekly.text).tap();await t('13 Dec 2026 · Kept').waitFor();
  assert.equal(returns.size,3);for(const r of returns.values())assert.equal(r.result.trust_delta,0);
  assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);assert.equal(writes.length,w===390?5:3);
  await t('13 Dec 2026 · Kept').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/prayer-promise-saved-'+w+'.png'});
  console.log(w+'px older prayer promise: actual all five and selected Isha review, cancel/refusal/retry, continuing contract, history refresh/restart and owner separation PASS');
 }catch(e){console.error(w,await ctx.pages()[0]?.locator('body').innerText().catch(()=>''));await ctx.pages()[0]?.screenshot({path:out+'/prayer-promise-fail-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}
(async()=>{const browser=await chromium.launch({headless:true});try{for(const [w,h] of [[320,700],[390,844],[430,900]])await check(browser,w,h);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
