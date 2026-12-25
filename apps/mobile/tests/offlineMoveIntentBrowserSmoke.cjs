const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8774/';
const A='00000000-0000-4000-8000-000000000071',B='00000000-0000-4000-8000-000000000072',today='2026-12-24',zone='Asia/Karachi';
const dayOffset=(day,n)=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const session=owner=>({access_token:'fixture-'+owner,refresh_token:'fixture-refresh',expires_at:4102444800,expires_in:999999999,user:{id:owner,email:'fixture@example.invalid',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'}});
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),key=owner=>'@lifequest/one-off-edit-review/v1/'+owner;
const row=(n,day,title,owner=A,clock=null)=>({owner,id:uuid(n),task_id:uuid(n+100),day,title,effort:2,important:false,minutes:25,status:'pending',clock,task_clock:clock,at:clock?new Date(day+'T'+clock+'+05:00').toISOString():null,override:false});
async function check(browser,width,height){
 const details=process.env.LIFEQUEST_OFFLINE_EDIT_DETAILS==='1'||(process.env.LIFEQUEST_OFFLINE_EDIT_DETAILS!=='0'&&width===390);
 const ctx=await browser.newContext({viewport:{width,height},timezoneId:width===430?'UTC':zone,isMobile:true,hasTouch:true});
 const page=await ctx.newPage(),errors=[],calls=[],written=[],receipts=new Map();
 let rows=[row(1,today,'Read notes',A,'09:30:00'),row(2,today,'Peer changed'),row(3,today,'Birch secret',B)];
 let offline=false,revision=10;const rev=new Map(rows.map(r=>[r.id,uuid(revision++)]));
 let drop='commit',serverConflict=false,reviewForeign=false,lookupForeign=false,peerAfterLookup=false,tooMany=false;
 page.on('pageerror',e=>errors.push(e.message));
 const localProtected={version:1,entries:[{id:'private-class',title:'Private class',kind:'class',day:today,time:'14:10',minutes:60,days:[1,2,3,4,5,6,7]}]};
 try{
  await page.clock.install({time:new Date(today+'T10:00:00+05:00')});
  await page.addInitScript(({session,protectedRows})=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session));if(!localStorage.getItem('@lifequest/protected-time/v1/'+session.user.id))localStorage.setItem('@lifequest/protected-time/v1/'+session.user.id,JSON.stringify(protectedRows));},{session:session(A),protectedRows:localProtected});
  await ctx.route('https://lifequest-demo.invalid/**',async route=>{
   const req=route.request(),u=new URL(req.url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
   if(req.method()==='OPTIONS')return route.fulfill({status:200,headers});
   if(offline)return route.abort('internetdisconnected');
   const owner=req.headers()['authorization']?.includes(B)?B:A;
   let data=[];
   if(u.pathname==='/auth/v1/user')data=session(owner).user;
   else if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:owner===A?'Aster':'Birch',timezone:zone,gender:'unset',onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:1,quiet_hours_start:null,quiet_hours_end:null,nags_enabled:false};
   else if(u.pathname.endsWith('/rest/v1/user_state'))data={user_id:owner,level:1,xp_total:0,coins:0,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
   else if(u.pathname.endsWith('/rest/v1/tasks')){
    if(req.method()!=='GET'){written.push('direct task edit');throw Error('Direct task edit forbidden');}
    data=u.searchParams.get('kind')==='eq.routine'?[]:rows.filter(r=>r.owner===owner).map(r=>({id:r.task_id,title:r.title,kind:'one_off',effort:r.effort,important:r.important,schedule_time:r.task_clock,duration_min:r.minutes}));
   }else if(u.pathname.endsWith('/rest/v1/task_occurrences')){
    const q=u.searchParams.getAll('occurrence_date');data=rows.filter(r=>r.owner===owner&&q.every(x=>x.startsWith('eq.')?r.day===x.slice(3):x.startsWith('gt.')?r.day>x.slice(3):x.startsWith('lte.')?r.day<=x.slice(4):true)).map(r=>({id:r.id,task_id:r.task_id,occurrence_date:r.day,status:r.status,xp_awarded:0,coins_awarded:0,scheduled_at:r.at,planned_clock:r.clock,clock_override:r.override}));
   }else if(u.pathname.includes('/rpc/')){
    const action=u.pathname.split('/').at(-1),args=req.postDataJSON();data={};
    if(action==='offline_status_snapshot'){assert.equal(args.expected_owner,owner);data={owner_id:owner,day:args.expected_today,zone,outcome:'snapshot',rows:rows.filter(r=>r.owner===owner&&r.day===today).map(r=>({id:r.id,task_id:r.task_id,title:r.title,day:r.day,status:r.status,clock:r.clock,at:r.at,minutes:r.minutes,task_revision:rev.get(r.id),occurrence_revision:uuid(777)}))};
    }else if(action==='later_agenda_snapshot'){
     assert.equal(args.expected_owner,owner);
     const all=rows.filter(r=>r.owner===owner&&r.day>=args.start_day&&r.day<=args.end_day).sort((a,b)=>a.day.localeCompare(b.day)||a.id.localeCompare(b.id));
     data={owner_id:owner,today:args.expected_today,zone,start:args.start_day,end:args.end_day,after_day:args.after_day,after_id:args.after_id,rows:all.map(({owner,task_clock,override,...r})=>({...r,clock:r.clock?.slice(0,5)??null})),has_more:false};
    }else if(action==='review_chat_move_sources'){
     assert.equal(args.expected_owner,owner);
     const norm=t=>t.trim().replace(/\s+/g,' ').toLowerCase();
     const found=rows.filter(r=>r.owner===owner&&norm(r.title)===norm(args.p_title)).sort((a,b)=>a.day.localeCompare(b.day)||a.id.localeCompare(b.id));
     data={owner_id:lookupForeign?B:owner,today:args.expected_today,zone,title:args.p_title,outcome:tooMany?'too_many':'review',sources:tooMany?[]:found.map(({owner,...r})=>r)};
     if(peerAfterLookup&&found.length){peerAfterLookup=false;found[0].minutes=45;}
    }else if(action==='review_one_off_edit'){
     assert.equal(args.expected_owner,owner);
     const task=rows.find(r=>r.owner===owner&&r.id===args.occurrence_id);
     data={owner_id:reviewForeign?B:owner,today:args.expected_today,zone,occurrence_id:args.occurrence_id,outcome:task?'review':'unavailable',...(task?{source:Object.fromEntries(Object.entries(task).filter(([k])=>k!=='owner'))}:{})};
    }else if(action==='reviewed_one_off_edit_status'){
     assert.equal(args.expected_owner,owner);
     calls.push({action,args});data=receipts.get(args.p_request_id)?.data??{owner_id:owner,request_id:args.p_request_id,outcome:'none'};
    }else if(action==='save_reviewed_one_off_edit'||action==='cancel_reviewed_one_off_edit'){
     assert.equal(args.expected_owner,owner);calls.push({action,args});
     const prior=receipts.get(args.p_request_id);
     if(prior){assert.deepEqual(args,prior.args);data=prior.data;}
     else if(action==='cancel_reviewed_one_off_edit'){
      data={owner_id:owner,request_id:args.p_request_id,outcome:'cancelled',review:{zone:args.expected_zone,today:args.expected_today,source:args.p_source,change:args.p_change}};receipts.set(args.p_request_id,{args,data});
     }else{
      const index=rows.findIndex(r=>r.owner===owner&&r.id===args.p_source.id),task=rows[index];
      if(!task||JSON.stringify(Object.fromEntries(Object.entries(task).filter(([k])=>k!=='owner')))!==JSON.stringify(args.p_source))data={owner_id:owner,request_id:args.p_request_id,outcome:'changed'};
      else if(serverConflict)data={owner_id:owner,request_id:args.p_request_id,outcome:'conflict'};
      else if(drop==='before'){drop=null;return route.abort();}
      else {
       const c=args.p_change,base={owner_id:owner,request_id:args.p_request_id,task_id:task.task_id,occurrence_id:task.id,review:{zone:args.expected_zone,today:args.expected_today,source:args.p_source,change:args.p_change}};
       if(c.action==='archive'){rows.splice(index,1);data={...base,outcome:'archived'};}
       else{
        const exactClock=c.clock&&c.clock.length===5?c.clock+':00':c.clock,at=exactClock?new Date(c.day+'T'+exactClock+'+05:00').toISOString():null;
        rows[index]={...task,title:c.title,day:c.day,clock:exactClock,task_clock:exactClock,at,minutes:c.minutes,effort:c.effort,important:c.important};data={...base,outcome:'saved',day:c.day,clock:exactClock,at};
       }
       written.push(args.p_change.action);receipts.set(args.p_request_id,{args,data});
       if(drop==='commit'){drop=null;return route.abort();}
      }
     }
    }else if(/^(create_task|create_reviewed_task|save_reviewed_task_creation|create_chat_task_batch|complete_occurrence|move_reviewed_one_off_task|delete_task|x_rewards_action)$/.test(action))throw Error('Unexpected write '+action);
    else if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
   }
   await route.fulfill({status:200,headers,json:data});
  });
  const panel=page.getByTestId('offline-move-intentions'),editor=page.getByTestId('reviewed-one-off-editor'),b=name=>page.getByRole('button',{name,exact:true}),eb=name=>editor.getByRole('button',{name,exact:true}),f=name=>editor.getByRole('textbox',{name,exact:true});
  const openMoveReview=async()=>{
   const live=b('Review live edit for Read notes').and(page.locator(':not([disabled])'));
   await live.or(b('Review offline edits')).first().waitFor({timeout:60000});
   if(await b('Review offline edits').isVisible())await b('Review offline edits').tap();
   await live.waitFor({timeout:60000});
  };
  const t=name=>page.getByText(name,{exact:true}),cache=owner=>'@lifequest/agenda-readback/v1/'+owner,queue=owner=>'@lifequest/offline-move-intent/v1/'+owner;
  const read=k=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),k),raw=k=>page.evaluate(k=>localStorage.getItem(k),k);
  await page.goto(site+'#/agenda');await page.getByRole('checkbox',{name:/Read notes/}).waitFor();
  await page.waitForFunction(k=>{const v=JSON.parse(localStorage.getItem(k));return v?.rows?.length===2&&v.rows.every(r=>r.kind==='one_off'&&!!r.offlineSource);},cache(A));
  offline=true;await page.reload();await b('Record edit note for Read notes').waitFor({timeout:60000});
  for(const [name,color] of [['Record completion intention for Read notes','rgb(220, 238, 230)'],['Record edit note for Read notes','rgb(224, 234, 241)']]){const control=b(name),box=await control.boundingBox();assert(box&&box.width>=44&&box.height>=44&&box.x>=0&&box.x+box.width<=width);assert.equal(await control.evaluate(e=>getComputedStyle(e).backgroundColor),color);}
  const next=dayOffset(today,1);await b('Record edit note for Read notes').tap();await page.getByRole('textbox',{name:'Proposed task date'}).fill(next);
  if(details){
   await b('Change task details').tap();await page.getByRole('textbox',{name:'Proposed task title'}).fill('Read lecture notes');await page.getByRole('textbox',{name:'Proposed work minutes'}).fill('35');
   await page.getByRole('radio',{name:'Propose effort 4',exact:true}).tap();await page.getByRole('radio',{name:'Propose important',exact:true}).tap();assert.equal(await page.getByRole('radio',{name:'Propose effort 4',exact:true}).getAttribute('aria-checked'),'true');assert.equal(await page.getByRole('radio',{name:'Propose important',exact:true}).getAttribute('aria-checked'),'true');
   for(let effort=1;effort<=5;effort++){const box=await page.getByRole('radio',{name:'Propose effort '+effort,exact:true}).boundingBox();assert(box&&box.width>=44&&box.height>=44&&box.x>=0&&box.x+box.width<=width);}
   if(process.env.LIFEQUEST_QA_SHOTS){fs.mkdirSync(process.env.LIFEQUEST_QA_SHOTS,{recursive:true});await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/offline-priority-'+width+'.png'});}
   await page.getByRole('checkbox',{name:'Remove fixed time'}).tap();
   if(process.env.LIFEQUEST_QA_SHOTS){fs.mkdirSync(process.env.LIFEQUEST_QA_SHOTS,{recursive:true});await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/offline-details-'+width+'.png'});}
  }else await page.getByRole('textbox',{name:'Proposed task time'}).fill('15:30');
  await b('Record edit note').tap();
  await t('Edit note saved on this device. The task and its reminders are unchanged.').waitFor();
  await b('Record edit note for Peer changed').tap();await page.getByRole('textbox',{name:'Proposed task date'}).fill(next);await b('Record edit note').tap();
  await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.items.length===2,queue(A));assert.equal(written.length,0);assert.equal(calls.length,0);
  if(details)assert.deepEqual((await read(queue(A))).items.find(i=>i.source.id===uuid(1)).destination,{day:next,clock:null,clearClock:true,title:'Read lecture notes',minutes:35,effort:4,important:true});
  await page.reload();await b('Review live edit for Read notes').waitFor({timeout:60000});assert.equal(await b('Review live edit for Read notes').isEnabled(),false);
  if(process.env.LIFEQUEST_QA_SHOTS){fs.mkdirSync(process.env.LIFEQUEST_QA_SHOTS,{recursive:true});await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/move-note-'+width+'.png'});}
  const original=await raw(queue(A));if(width===430){offline=false;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),session(B));await page.reload();const foreign=page.getByRole('checkbox',{name:/Birch secret/});await foreign.or(b('Home')).or(b('Agenda')).first().waitFor({timeout:60000});if(!await foreign.isVisible()){if(!await b('Agenda').isVisible())await b('Home').tap();await b('Agenda').tap();}await foreign.waitFor();assert.equal(await b('Review offline edits').count(),0);assert.equal(await raw(queue(A)),original);assert.equal(await raw(queue(B)),null);await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),session(A));offline=true;await page.reload();await b('Review live edit for Read notes').waitFor({timeout:60000});}
  rev.set(uuid(2),uuid(999));offline=false;await b('Refresh').tap();
  await openMoveReview();await b('Review live edit for Read notes').waitFor();assert.equal(written.length,0);
  await b('Review live edit for Peer changed').tap();await t('The saved task changed or is no longer a pending one-off. Nothing changed.').waitFor();assert.equal(await editor.count(),0);
  await b('Discard edit note for Peer changed').tap();await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.items.length===1,queue(A));
  if(details){
   // Adversarial same-source durable recovery with a different proposal. No
   // production requests: this is an isolated fixture's private local copy.
   const {owner,...source}=rows.find(r=>r.id===uuid(1));const unrelated={owner:A,id:uuid(555),day:today,zone,source,change:{action:'edit',title:'Unrelated review',effort:source.effort,important:source.important,minutes:source.minutes,day:source.day,clock:source.clock}};
   const previous=await raw(queue(A));await page.evaluate(({k,r})=>localStorage.setItem(k,JSON.stringify(r)),{k:key(A),r:unrelated});await b('Review live edit for Read notes').tap();await t('Another exact task edit is waiting. Check unfinished edits in Agenda before reviewing this note.').waitFor();assert.equal(await editor.count(),0);assert.equal(await raw(queue(A)),previous);assert.deepEqual(await read(key(A)),unrelated);assert.equal(written.length,0);await page.evaluate(k=>localStorage.removeItem(k),key(A));
  }

  await b('Review live edit for Read notes').tap();await f('Task title').waitFor();assert.equal(await f('Task date').inputValue(),next);assert.equal(await f('Schedule time').inputValue(),details?'':'15:30');if(details){assert.equal(await f('Task title').inputValue(),'Read lecture notes');assert.equal(await f('Work time in minutes').inputValue(),'35');assert.equal(await editor.getByRole('radio',{name:'Effort 4',exact:true}).getAttribute('aria-checked'),'true');assert.equal(await editor.getByRole('checkbox',{name:'Important task'}).getAttribute('aria-checked'),'true');}assert.equal(written.length,0);
  await eb('Close').tap();await b('Review live edit for Read notes').waitFor();assert.equal((await read(queue(A))).items.length,1);
  await b('Review live edit for Read notes').tap();await f('Task title').waitFor();await eb('Save reviewed changes').tap();await editor.getByText(/edit was not confirmed/).waitFor();assert.equal(written.length,1);assert.equal((await read(queue(A))).items.length,1);
  await eb('Close').tap();await page.reload();await openMoveReview();await b('Review live edit for Read notes').tap();await editor.getByText('Exact saved review',{exact:true}).waitFor();await eb('Check or retry exact edit').tap();await editor.waitFor({state:'hidden'});await page.waitForFunction(k=>localStorage.getItem(k)===null,queue(A));assert.equal(written.length,1);assert.equal(rows.find(r=>r.id===uuid(1)).day,next);assert.equal(rows.find(r=>r.id===uuid(1)).clock,details?null:'15:30:00');if(details){const saved=rows.find(r=>r.id===uuid(1));assert.equal(saved.title,'Read lecture notes');assert.equal(saved.minutes,35);assert.equal(saved.effort,4);assert.equal(saved.important,true);}
  assert.deepEqual(errors,[]);console.log('Offline '+(details?'detail edit':'move note')+' '+width+'px: actual saved cache and offline note, cold restore, reconnect no write, stale revision, ordinary review/cancel, exact lost receipt retry and isolated account PASS');
 }catch(e){console.error(await page.locator('body').innerText().catch(()=>''));if(process.env.LIFEQUEST_QA_SHOTS){fs.mkdirSync(process.env.LIFEQUEST_QA_SHOTS,{recursive:true});await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/failure-'+width+'.png'}).catch(()=>{});}throw e;}finally{await ctx.close();}
}
(async()=>{const browser=await chromium.launch({headless:true});try{for(const[w,h]of[[320,700],[390,844],[430,900]].filter(([w])=>!process.env.LIFEQUEST_QA_WIDTH||w===Number(process.env.LIFEQUEST_QA_WIDTH)))await check(browser,w,h);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
