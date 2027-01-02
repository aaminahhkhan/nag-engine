const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8774/';
const A='00000000-0000-4000-8000-000000000071',B='00000000-0000-4000-8000-000000000072',today='2026-12-24',zone='Asia/Karachi';
const dayOffset=(day,n)=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const session=owner=>({access_token:'fixture-'+owner,refresh_token:'fixture-refresh',expires_at:4102444800,expires_in:999999999,user:{id:owner,email:'fixture@example.invalid',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'}});
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),key=owner=>'@lifequest/one-off-edit-review/v1/'+owner;
const row=(n,day,title,owner=A,clock=null)=>({owner,id:uuid(n),task_id:uuid(n+100),day,title,effort:2,important:false,minutes:25,status:'pending',clock,task_clock:clock,at:clock?new Date(day+'T'+clock+'+05:00').toISOString():null,override:false});
async function check(browser,width,height){
 const ctx=await browser.newContext({viewport:{width,height},timezoneId:width===430?'UTC':zone,isMobile:true,hasTouch:true});
 const page=await ctx.newPage(),errors=[],calls=[],written=[],receipts=new Map();
 let rows=[row(1,dayOffset(today,8),'Far essay',A,'09:30:00'),row(2,dayOffset(today,9),'Far project'),row(3,today,'Today work'),row(4,dayOffset(today,8),'Birch secret',B)];
 let drop='commit',serverConflict=false,reviewForeign=false,lookupForeign=false,peerAfterLookup=false,tooMany=false;
 page.on('pageerror',e=>errors.push(e.message));
 const localProtected={version:1,entries:[{id:'private-class',title:'Private class',kind:'class',day:today,time:'14:10',minutes:60,days:[1,2,3,4,5,6,7]}]};
 try{
  await page.clock.install({time:new Date(today+'T10:00:00+05:00')});
  await page.addInitScript(({session,protectedRows})=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session));if(!localStorage.getItem('@lifequest/protected-time/v1/'+session.user.id))localStorage.setItem('@lifequest/protected-time/v1/'+session.user.id,JSON.stringify(protectedRows));},{session:session(A),protectedRows:localProtected});
  await ctx.route('https://lifequest-demo.invalid/**',async route=>{
   const req=route.request(),u=new URL(req.url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
   if(req.method()==='OPTIONS')return route.fulfill({status:200,headers});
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
    if(action==='later_agenda_snapshot'){
     assert.equal(args.expected_owner,owner);
     const all=rows.filter(r=>r.owner===owner&&r.day>=args.start_day&&r.day<=args.end_day).sort((a,b)=>a.day.localeCompare(b.day)||a.id.localeCompare(b.id));
     data={owner_id:owner,today:args.expected_today,zone,start:args.start_day,end:args.end_day,after_day:args.after_day,after_id:args.after_id,rows:all.map(({owner,task_clock,override,...r})=>({...r,clock:r.clock?.slice(0,5)??null})),has_more:false};
    }else if(action==='review_chat_move_sources'){
     assert.equal(args.expected_owner,owner);
     const norm=t=>t.trim().replace(/\s+/g,' ').toLowerCase();
     const found=rows.filter(r=>r.owner===owner&&norm(r.title)===norm(args.p_title)).sort((a,b)=>a.day.localeCompare(b.day)||a.id.localeCompare(b.id));
     data={owner_id:lookupForeign?B:owner,today:args.expected_today,zone,title:args.p_title,outcome:tooMany?'too_many':'review',sources:tooMany?[]:found.map(({owner,...r})=>r)};
     if(peerAfterLookup&&found.length){peerAfterLookup=false;found[0].minutes=(found[0].minutes??0)+15;}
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
  const screen=page.getByTestId('later-agenda-screen'),editor=page.getByTestId('reviewed-one-off-editor'),b=name=>page.getByRole('button',{name,exact:true}),eb=name=>editor.getByRole('button',{name,exact:true}),f=name=>editor.getByRole('textbox',{name,exact:true});
  const review=async title=>{await screen.getByRole('button',{name:'Review task '+title,exact:true}).tap();await f('Task title').waitFor();};
  const jump=async date=>{await b('Jump to date').tap();await screen.getByRole('textbox',{name:'Later task start date'}).fill(date);await b('Show date range').tap();};
  await page.goto(site+'#/agenda');await page.getByRole('tab',{name:'Coming up',exact:true}).tap();await b('See later dates').tap();await review('Far essay');
  assert.equal(await f('Task title').inputValue(),'Far essay');assert.equal(await f('Schedule time').inputValue(),'09:30');
  const far=dayOffset(today,100);await f('Task title').fill('Revised essay');await f('Task date').fill(far);await f('Schedule time').fill('14:00');await f('Work time in minutes').fill('30');
  // Target far outside the next-week materialization. Private class data never leaves the device.
  await eb('Save reviewed changes').tap();await editor.getByText(/overlaps a saved study or private commitment/).waitFor();assert.equal(calls.length,0);
  if(process.env.LIFEQUEST_QA_SHOTS){fs.mkdirSync(process.env.LIFEQUEST_QA_SHOTS,{recursive:true});await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/oneoff-conflict-'+width+'.png'});}
  await f('Schedule time').fill('15:30');
  if(process.env.LIFEQUEST_QA_SHOTS){fs.mkdirSync(process.env.LIFEQUEST_QA_SHOTS,{recursive:true});await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/oneoff-review-'+width+'.png'});}
  await eb('Save reviewed changes').tap();await editor.getByText(/edit was not confirmed/).waitFor();assert.equal(written.length,1);
  const original=calls[0].args;assert.equal(original.p_change.day,far);assert.equal(original.p_change.clock,'15:30');assert(!JSON.stringify(original).includes('Private class'));
  const raw=await page.evaluate(k=>localStorage.getItem(k),key(A));assert(raw);await eb('Close').tap();
  await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),session(B));await page.reload();await screen.getByText('Birch secret',{exact:true}).waitFor();
  await screen.getByRole('button',{name:'Check unfinished edit',exact:true}).tap();await editor.getByText('No unfinished task edit is saved on this device.',{exact:true}).waitFor();
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),raw);assert.equal(await editor.getByText(/Revised essay/).count(),0);await eb('Close').tap();
  await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),session(A));await page.reload();await screen.getByText('Far project',{exact:true}).waitFor();
  await screen.getByRole('button',{name:'Check unfinished edit',exact:true}).tap();await editor.getByText('Exact saved review',{exact:true}).waitFor();
  await eb('Check or retry exact edit').tap();await editor.waitFor({state:'hidden'});
  assert.equal(written.length,1);assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),null);
  await jump(far);await screen.getByText('Revised essay',{exact:true}).waitFor();
  await screen.getByText('15:30 · 30 min · Effort 2/5',{exact:true}).waitFor();
  await jump(dayOffset(today,7));await review('Far project');
  // Peer edit after review: exact old source rejected. Then refresh and cancel uncertain new request.
  rows.find(r=>r.id===uuid(2)).title='Peer revision';
  await f('Task title').fill('Stale edit');await eb('Save reviewed changes').tap();await editor.getByText(/This task changed on another screen/).waitFor();assert.equal(written.length,1);
  await eb('Refresh saved task').tap();await f('Task title').waitFor();assert.equal(await f('Task title').inputValue(),'Peer revision');
  serverConflict=true;await f('Schedule time').fill('18:00');await eb('Save reviewed changes').tap();await editor.getByText(/overlaps an existing scheduled commitment/).waitFor();serverConflict=false;assert.equal(written.length,1);
  drop='before';await f('Schedule time').fill('19:00');await eb('Save reviewed changes').tap();await editor.getByText(/edit was not confirmed/).waitFor();
  await eb('Close unsaved edit').tap();await eb('Confirm close edit').tap();await editor.getByText(/unsaved edit was closed/).waitFor();assert.equal(written.length,1);
  await eb('Refresh saved task').tap();await f('Task title').waitFor();await eb('Review archive').tap();
  assert.equal(written.length,1);await editor.getByText('Archive this task?',{exact:true}).waitFor();
  drop='commit';await eb('Confirm archive task').tap();await editor.getByText(/edit was not confirmed/).waitFor();assert.equal(written.length,2);
  // Cancel must return the already-archived receipt, not pretend to undo it.
  await eb('Close unsaved edit').tap();await eb('Confirm close edit').tap();await editor.waitFor({state:'hidden'});
  await screen.getByText('No saved one-off tasks in this range.',{exact:true}).waitFor();assert.equal(written.length,2);
  // Ordinary pending edit uses the same canonical editor instead of direct PATCH.
  await b('Agenda').tap();await page.getByRole('tab',{name:'Today',exact:true}).tap();await b('Actions for Today work').tap();await b('Edit Today work').tap();await f('Task title').waitFor();
  await f('Task title').fill('Today revised');await eb('Save reviewed changes').tap();await editor.waitFor({state:'hidden'});await page.getByRole('checkbox',{name:/Today revised/}).waitFor();
  assert.equal(written.length,3);
  // Wrong owner response never appears in editable fields.
  await b('Actions for Today revised').tap();reviewForeign=true;await b('Edit Today revised').tap();
  await editor.getByText(/pending task could not be verified/).waitFor();assert.equal(await f('Task title').count(),0);assert.equal(written.length,3);
  await eb('Close').tap();reviewForeign=false;
  // Damaged recovery must remain until exact bytes are explicitly closed;
  // a peer update between confirmation taps must not be overwritten.
  await page.evaluate(k=>localStorage.setItem(k,'damaged{'),key(A));
  await page.getByRole('tab',{name:'Coming up',exact:true}).tap();await b('Check unfinished edit').tap();
  await editor.getByText(/local edit recovery could not be read/).waitFor();
  await eb('Close unreadable recovery').tap();
  await page.evaluate(k=>localStorage.setItem(k,'newer damaged{'),key(A));
  await eb('Confirm close unreadable copy').tap();await editor.getByText(/Recovery changed/).waitFor();
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),'newer damaged{');
  await eb('Close').tap();await b('Check unfinished edit').tap();await eb('Close unreadable recovery').tap();await eb('Confirm close unreadable copy').tap();
  await editor.getByText('No unfinished task edit is saved on this device.',{exact:true}).waitFor();assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),null);
  await eb('Close').tap();
  // Actual X search spans all 365 days, including duplicate names outside
  // the near-week snapshot. Source changed after search must never prefill.
  rows.push(row(5,dayOffset(today,30),'Shared notes',A,'09:00:00'),row(6,dayOffset(today,70),'Shared notes',A,'10:00:00'));
  await page.goto(site+'#/chat');const composer=page.getByRole('textbox',{name:'Message X',exact:true});await composer.waitFor();
  const send=async value=>{await composer.fill(value);await b('Send message').tap();};
  const target=dayOffset(today,120),moveText='Move Shared notes to '+target+' at 6 pm';
  await send(moveText);await page.getByText('More than one task has that name. Pick the exact date and time you mean. Nothing moved.',{exact:true}).waitFor();
  await page.getByRole('button',{name:/Shared notes.*09:00/}).tap();await f('Task title').waitFor();
  assert.equal(await f('Task date').inputValue(),target);assert.equal(await f('Schedule time').inputValue(),'18:00');assert.equal(written.length,3);
  if(process.env.LIFEQUEST_QA_SHOTS)await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/chat-far-review-'+width+'.png'});
  await eb('Close').tap();await editor.waitFor({state:'hidden'});assert.equal(written.length,3);
  await send(moveText);await page.getByRole('button',{name:/Shared notes.*10:00/}).tap();await f('Task title').waitFor();
  assert.equal(await f('Task date').inputValue(),target);await eb('Save reviewed changes').tap();await editor.waitFor({state:'hidden'});
  assert.equal(rows.find(r=>r.id===uuid(6)).day,target);assert.equal(rows.find(r=>r.id===uuid(5)).day,dayOffset(today,30));assert.equal(written.length,4);
  await page.getByText(/Shared notes.*is saved for/).waitFor();
  peerAfterLookup=true;await send('Move Revised essay to '+target+' at 7 pm');await editor.getByText(/saved task changed since X found it/).waitFor();
  assert.equal(await f('Task title').count(),0);assert.equal(written.length,4);await eb('Close').tap();
  lookupForeign=true;await send('Move Revised essay to '+target+' at 7 pm');await page.getByText('I couldn’t verify your saved tasks just now. Nothing moved.',{exact:true}).waitFor();lookupForeign=false;
  assert.equal(await editor.count(),0);tooMany=true;await send(moveText);await page.getByText(/too many saved tasks with that name/).waitFor();tooMany=false;
  assert.equal(written.length,4);
  // Identical-looking rows must not offer a destructive ambiguous selection.
  rows.push(row(7,dayOffset(today,40),'Indistinguishable notes',A,'09:00:00'),row(8,dayOffset(today,40),'Indistinguishable notes',A,'09:00:00'));
  await send('Archive task Indistinguishable notes');await page.getByText(/Some saved entries look identical/).waitFor();
  assert.equal(await editor.count(),0);assert.equal(await page.getByRole('button',{name:/Indistinguishable notes ·/}).count(),0);
  // A source which changed after lookup cannot be archived by a stale seed.
  peerAfterLookup=true;await send('Archive task Revised essay');await editor.getByText(/saved task changed since X found it/).waitFor();
  assert.equal(await eb('Confirm archive task').count(),0);assert.equal(written.length,4);await eb('Close').tap();
  assert.deepEqual(errors,[]);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  console.log('Reviewed later and ordinary edit, private far-date conflict, lost response, stale source, cancel, archive, owner refusal and exact X far-date lookup/duplicate choice PASS',width,height);
 }catch(e){if(process.env.LIFEQUEST_QA_SHOTS)await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/oneoff-fail-'+width+'.png'}).catch(()=>{});throw e;}
 finally{await ctx.close();}
}
(async()=>{const browser=await chromium.launch({headless:true});try{for(const [w,h] of [[320,640],[390,844],[430,932]])await check(browser,w,h);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
