const assert=require('node:assert/strict'),fs=require('node:fs');const {chromium}=require('playwright');const {openPromiseView}=require('./promiseNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-task-promise-comparison-shots';fs.mkdirSync(out,{recursive:true});
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),owner=id(101),other=id(102),pid=id(103),pastId=id(104),rid=id(105),pastRid=id(106),occ=id(107),task=id(108),today='2026-12-24',source='2026-12-21',zone='Asia/Karachi';
const user=id=>({id,aud:'authenticated',role:'authenticated',email:id===owner?'comparison@example.invalid':'other@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00Z'});
const session=id=>({access_token:'fixture-comparison-'+id,refresh_token:'fixture-only',expires_at:4102444800,expires_in:99999999,token_type:'bearer',user:user(id)});
const promise=(p,text,status,params)=>({id:p,user_id:owner,text,check_type:'task_linked',params,weight:2,status,starts_at:'2026-12-01T00:00:00+05:00',created_at:'2026-12-01T00:00:00+05:00',ends_at:status==='active'?null:'2026-12-22T12:00:00+05:00'});
const active=promise(pid,'Finish assigned work','active',{task_goal:'all'}),past=promise(pastId,'Read the old paper','broken',{task_goal:'selected',task_id:task,task_kind:'one_off',task_title:'Read the old paper'});
const result=(p,r)=>({id:r,user_id:owner,promise_id:p,result_date:source,result:'broken',trust_delta:-2,recovery_evidence:null});
async function check(browser,w,h){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'});
 try{
 const page=await ctx.newPage(),errors=[],reads=[],changes=[],unexpected=[];let actor=owner,wrong=w===320,missing=w===390,revision=1,reported='done';
 await page.clock.install({time:new Date(today+'T12:00:00+05:00')});page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(s=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s))},session(owner));
 const row=()=>({occurrence_id:occ,task_id:task,day:source,title:'Read the old paper',title_source:'current',canonical_status:'pending',completed_at:null,evidence:'not_completed',personal_report:{revision,recorded_at:today+'T11:00:00+05:00',reviewed_title:'Read the old paper',original_status:'pending',reported_status:reported}});
 const orphan={occurrence_id:id(109),task_id:id(110),day:source,title:'Removed worksheet',title_source:'personal_report',canonical_status:null,completed_at:null,evidence:'source_unavailable',personal_report:{revision:1,recorded_at:today+'T11:00:00+05:00',reviewed_title:'Removed worksheet',original_status:'pending',reported_status:'done'}};
 const comparison=(p,r)=>({owner_id:owner,promise_id:p,result_id:r,result_date:source,original_result:'broken',original_delta:-2,review_day:today,zone,rule:p===pid?'all':'selected',start_day:source,end_day:source,scope_status:'available',target:p===pid?null:1,cutoff:null,source_task_id:p===pid?null:task,contract_start:'2026-12-01T00:00:00+05:00',rows:p===pid?[row(),orphan]:[row()]});
 await ctx.route('https://lifequest-demo.invalid/**',async route=>{
  const req=route.request(),u=new URL(req.url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'},reply=(json,status=200)=>route.fulfill({json,status,headers});
  if(req.method()==='OPTIONS')return route.fulfill({status:200,headers});let data=[];
  if(u.pathname==='/auth/v1/user')data=user(actor);
  if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:actor,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:'2026-12-01T00:00Z',prayer_location:null,intensity:1,nags_enabled:false};
  if(u.pathname.endsWith('/rest/v1/user_state'))data={level:3,xp_total:50,coins:4,trust:20,streak_current:0,streak_best:0,shutdowns_today:0};
  if(u.pathname.endsWith('/rest/v1/promises')&&actor===owner)data=[active,past];
  if(u.pathname.endsWith('/rest/v1/promise_results')&&actor===owner){const p=u.searchParams.get('promise_id')?.slice(3);data=p===pid?[result(pid,rid)]:p===pastId?[result(pastId,pastRid)]:[];}
  if(u.pathname.includes('/rpc/')){
   const action=u.pathname.split('/').at(-1),args=req.postDataJSON();data={};
   if(action==='get_lifequest_promise_capacity')data={owner_id:actor,max_active:5,active_count:actor===owner?1:0,next_level:5};
   else if(action==='review_saved_task_promise_records'){
    assert.equal(actor,owner);const p=args.expected_promise,r=p===pid?rid:pastRid;assert.deepEqual(args,{expected_owner:owner,expected_zone:zone,expected_day:today,expected_promise:p,expected_result_id:r,expected_result:'broken',expected_delta:-2});reads.push(p);
    data=comparison(p,r);if(wrong){wrong=false;data.owner_id=other;}if(missing){missing=false;data={...data,scope_status:'no_records',rows:[]};}
   }else if(action==='recovery_day_snapshot'){
    assert.equal(args.expected_owner,owner);assert.equal(args.expected_zone,zone);assert.equal(args.requested_day,source);
    data={owner_id:owner,profile_day:today,profile_timezone:zone,day:source,closed:true,rows:[{id:occ,task_id:task,status:'pending',title:'Read the old paper',kind:'one_off',unavailable:false,carried_on:null,effort:2,important:false,duration_min:25,can_correct:true,correction_revision:revision,corrected_status:reported,corrected_on:today,can_carry:reported==='pending'}]};
   }else if(action==='correct_closed_task_history'){
    changes.push(args);assert.equal(args.expected_owner,owner);assert.equal(args.expected_day,source);assert.equal(args.expected_revision,revision);assert.equal(args.source_id,occ);assert.equal(args.expected_original,'pending');revision++;reported=args.reported;
    data={outcome:'saved',receipt:{id:args.request_id,user_id:owner,occurrence_id:occ,review_zone:zone,review_day:today,source_day:source,reviewed_title:'Read the old paper',original_status:'pending',reported_status:reported,revision}};
   }else if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
   else if(/correct_.*promise|adjust_trust|award|complete_occurrence|end_promise|create_task|record_promise_result/.test(action))unexpected.push(action);
  }
  return reply(data);
 });
 const b=name=>page.getByRole('button',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),compare=page.getByTestId('saved-task-promise-comparison');
 const open=async(p)=>{await openPromiseView(page,p.status==='active'?'active':'past');await b('View saved results for '+p.text).tap();const history=page.getByTestId('promise-history-'+p.id);await history.getByRole('button',{name:'Compare saved task records for '+source,exact:true}).tap();};
 await page.goto(site+'#/promises');await t(active.text).waitFor();await open(active);
 if(w===320){await compare.getByText(/Couldn’t verify this exact saved result/).waitFor();await b('Refresh task history comparison').tap();}
 if(w===390){await compare.getByText(/No matching retained records/).waitFor();await b('Refresh task history comparison').tap();}
 await compare.getByText(/Current saved status: Pending/).waitFor();await compare.getByText('Reported: Completed · originally Pending',{exact:true}).first().waitFor();
 await compare.getByText('Original task record is no longer available.',{exact:true}).waitFor();assert.equal(changes.length,0);
 await compare.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/saved-promise-comparison-'+w+'.png'});
 if(w===430){
  actor=other;await page.evaluate(x=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(x)),session(other));await page.reload();await openPromiseView(page,'active');await t('No active promises yet.').waitFor();assert.equal(await compare.count(),0);
  actor=owner;await page.evaluate(x=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(x)),session(owner));await page.reload();await open(active);await compare.getByText(/Current saved status: Pending/).waitFor();
 }
 // Hand off the exact non-yesterday date to the real existing history screen.
 await compare.getByRole('button',{name:'Open Agenda history for '+source,exact:true}).tap();
 const recovery=page.getByTestId('previous-day-recovery');await recovery.getByText('Read the old paper',{exact:true}).waitFor();await recovery.getByText('Your correction: Done',{exact:true}).waitFor();await page.screenshot({path:out+'/comparison-agenda-handoff-'+w+'.png'});
 await b('Correct history: Read the old paper').tap();await b('I left this task unfinished').tap();await b('Confirm history correction').tap();await recovery.getByText('Your correction: Left open',{exact:true}).waitFor();
 assert.equal(changes.length,1);await b('← Promises').tap();await open(active);await compare.getByText('Reported: Pending · originally Pending',{exact:true}).waitFor();
 await compare.getByText(/Current saved status: Pending/).waitFor();await t('Recorded trust change: -2').waitFor();await b('Close task history comparison').tap();
 await open(past);await compare.getByText('Reported: Pending · originally Pending',{exact:true}).waitFor();assert.equal(await compare.getByText('Removed worksheet (personal report title)',{exact:true}).count(),0);
 await b('Close task history comparison').tap();await page.reload();await open(past);await compare.getByText('Reported: Pending · originally Pending',{exact:true}).waitFor();
 assert.equal(changes.length,1);assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
 console.log(w+'px saved task promise: exact active/ended history, personal versus canonical, unknown source, stale/foreign refusal, direct date and existing correction, unchanged result after restart PASS');
 }catch(e){console.error(w,await ctx.pages()[0]?.locator('body').innerText().catch(()=>''));await ctx.pages()[0]?.screenshot({path:out+'/comparison-fail-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}
(async()=>{const browser=await chromium.launch({headless:true});try{for(const [w,h] of [[320,700],[390,844],[430,900]])await check(browser,w,h);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
