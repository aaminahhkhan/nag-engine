const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const url=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',shots=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-guest-shots';
fs.mkdirSync(shots,{recursive:true});
const owner='00000000-0000-4000-8000-000000000081',other='00000000-0000-4000-8000-000000000082',authKey='sb-lifequest-demo-auth-token',zone='Asia/Karachi';
const user=id=>({id,aud:'authenticated',role:'authenticated',email:'guest-import@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'});
const session=id=>({access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:user(id)});
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]].filter(([width])=>!process.env.LIFEQUEST_QA_WIDTH||width===Number(process.env.LIFEQUEST_QA_WIDTH))){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:zone,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const errors=[],imports=[],checks=[],rewardCalls=[],receipts=new Map();let currentOwner=owner,failDaily=true;
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.clock.install({time:new Date('2026-12-23T10:00:00+05:00')});
  await ctx.route('https://lifequest-demo.invalid/**',async route=>{
   const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
   if(method==='OPTIONS')return route.fulfill({status:200,headers});
   let data=[];
   if(u.pathname==='/auth/v1/user')data=user(currentOwner);
   if(u.pathname.endsWith('/rest/v1/profiles'))data={display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:2,quiet_hours_start:null,quiet_hours_end:null,nags_enabled:false};
   if(u.pathname.endsWith('/rest/v1/user_state'))data={level:1,xp_total:0,coins:0,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
   if(u.pathname.includes('/rpc/')){
    const name=u.pathname.split('/').at(-1),args=route.request().postDataJSON()||{};
    if(/(x_rewards_action|complete_occurrence|award)/.test(name))rewardCalls.push(args);
    if(name==='import_guest_plan_v2'){
     imports.push(args);assert.equal(args.p_expected_owner,currentOwner);
     const id=currentOwner+':'+args.p_import_id;
     const payload={title:args.p_title,kind:args.p_kind,effort:args.p_effort,important:args.p_important,schedule_time:args.p_schedule_time??null,duration_min:args.p_duration_min??null,recurrence:args.p_recurrence??null,occurrence_date:args.p_occurrence_date??null};
     const old=receipts.get(id);
     if(old){
      assert.deepEqual(old.request,payload);data={...old,imported:false};
     }else{
      data={owner_id:currentOwner,import_id:args.p_import_id,task_id:'00000000-0000-4000-8000-0000000000'+String(90+receipts.size),occurrence_id:null,request:payload,imported:true};
      if(args.p_title==='Daily reading'&&failDaily){
       failDaily=false;
       if(w!==430)receipts.set(id,data); // lost response after durable commit
       return route.fulfill({status:503,headers,json:{message:'Synthetic import interruption'}});
      }
      receipts.set(id,data);
     }
    }
    if(name==='check_guest_plan_import_v2'){
     checks.push(args);assert.equal(args.p_expected_owner,currentOwner);
     const saved=receipts.get(currentOwner+':'+args.p_import_id);
     if(saved){assert.deepEqual(saved.request,args.p_request);data={...saved,imported:false,status:'confirmed'};}
     else data={owner_id:currentOwner,import_id:args.p_import_id,status:'not_found'};
    }
   }
   return route.fulfill({status:200,headers,json:data});
  });
  const b=name=>page.getByRole('button',{name,exact:true}),r=name=>page.getByRole('radio',{name,exact:true}),c=name=>page.getByRole('checkbox',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
  const stored=()=>page.evaluate(()=>{const id=localStorage.getItem('@lifequest/guest-installation/v1');return JSON.parse(localStorage.getItem('@lifequest/guest-plan/v1/'+id));});
  await page.goto(url);await b('Plan offline as guest').tap();await page.getByRole('heading',{name:'Plan here, even offline.'}).waitFor();
  const tab=name=>page.getByRole('tab',{name,exact:true});
  assert.equal(await f('Offline task title').count(),0,'Empty guest opens a focused Today view, not an unsolicited form');
  if(w===430){
   await tab('Today').focus();await page.keyboard.press('ArrowRight');assert.equal(await tab('Upcoming').getAttribute('aria-selected'),'true');
   await tab('Upcoming').focus();await page.keyboard.press('End');assert.equal(await tab('History').getAttribute('aria-selected'),'true');
   await tab('History').focus();await page.keyboard.press('Home');assert.equal(await tab('Today').getAttribute('aria-selected'),'true');
  }
  const add=b('New task'),importLink=b('Sign in or create account to import');
  for(const control of [add,importLink]){const box=await control.boundingBox();assert(box&&box.width>=44&&box.height>=44&&box.x>=0&&box.x+box.width<=w&&box.y+box.height<=h,'Guest actions fit the phone');}
  assert.equal(await add.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(129, 63, 72)','Add is the main action');
  assert.equal(await importLink.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(224, 234, 241)','Optional import is visually secondary');
  await page.screenshot({path:shots+'/guest-empty-'+w+'.png'});
  await b('New task').tap();await f('Offline task title').fill('Unsent draft');
  assert.equal(await tab('Today').count(),0,'No list competes with the actual editor');assert.equal(await f('Offline task duration').count(),0,'Optional timing stays collapsed until requested');
  await b('Close form').tap();await page.getByTestId('guest-draft-leave').waitFor();await b('Keep editing').tap();
  assert.equal(await f('Offline task title').inputValue(),'Unsent draft');
  await b('Cancel local task').tap();await b('Discard draft and continue').tap();await tab('Today').waitFor();
  assert.equal((await stored())?.tasks?.length??0,0);
  await b('New task').tap();await f('Offline task title').fill('Prepare exam');await b('Add offline task').tap();await t('Prepare exam').waitFor();
  if(w===430){
   const peer=await ctx.newPage();
   try{
    await peer.clock.install({time:new Date('2026-12-23T10:00:00+05:00')});await peer.goto(url);
    const otherCheck=peer.getByRole('checkbox',{name:'Complete Prepare exam',exact:true});await otherCheck.waitFor();
    await page.evaluate(()=>new Promise(resolve=>{const id=localStorage.getItem('@lifequest/guest-installation/v1');navigator.locks.request('lifequest:@lifequest/guest-plan/v1/'+id,async()=>{await new Promise(release=>{window.__qaReleaseGuestLock=release;resolve();});});}));
    try{await Promise.all([c('Complete Prepare exam').tap(),otherCheck.tap()]);}
    finally{await page.evaluate(()=>window.__qaReleaseGuestLock());}
    await peer.getByText('✓ Prepare exam',{exact:true}).waitFor();await t('✓ Prepare exam').waitFor();
    assert.equal((await stored()).tasks.find(x=>x.title==='Prepare exam').completedOn,'2026-12-23');
   }finally{await peer.close();}
  }else{await c('Complete Prepare exam').tap();await t('✓ Prepare exam').waitFor();}
  await b('New task').tap();await f('Offline task title').fill('Email notes');await f('Offline task date').fill('2026-12-24');await b('Timing and effort details').tap();await f('Offline task time').fill('17:30');await f('Offline task duration').fill('25');await c('Priority').tap();await b('Add offline task').tap();await t('Email notes').waitFor();
  assert.equal(await c('Complete Email notes').isEnabled(),false,'Future one-off cannot be completed before its day');
  assert.equal(await tab('Upcoming').getAttribute('aria-selected'),'true');
  assert.equal(await t('✓ Prepare exam').count(),0,'Upcoming does not render completed Today cards');
  await b('Task options: Email notes').tap();await b('Edit Email notes').tap();await f('Offline task duration').fill('31');
  // A real second tab uses the same local planner. The first unsent editor
  // must stay mounted; an old exact edit must not overwrite the peer.
  const peer=await ctx.newPage();
  try{
   await peer.clock.install({time:new Date('2026-12-23T10:00:00+05:00')});
   await peer.goto(url);const pb=name=>peer.getByRole('button',{name,exact:true});
   await peer.getByRole('tab',{name:'Upcoming',exact:true}).tap();
   await pb('Task options: Email notes').tap();await pb('Edit Email notes').tap();
   await peer.getByRole('textbox',{name:'Offline task duration'}).fill('28');
   await pb('Save local changes').tap();await peer.getByText('Local changes saved.',{exact:true}).waitFor();
   await page.getByText(/The saved task changed in another window/).waitFor();
   assert.equal(await f('Offline task duration').inputValue(),'31');
   assert.equal(await b('Save local changes').isEnabled(),false);
   assert.equal((await stored()).tasks.find(x=>x.title==='Email notes').durationMinutes,28);
   // Leaving guest in another tab cannot force this one to abandon the form.
   await pb('Account').tap();await pb('Plan offline as guest').waitFor();
   assert.equal(await f('Offline task duration').inputValue(),'31');
  }finally{await peer.close();}
  await b('Cancel local edit').tap();await b('Discard draft and continue').tap();
  await b('Task options: Email notes').tap();await b('Edit Email notes').tap();
  assert.equal(await f('Offline task duration').inputValue(),'28');
  await f('Offline task duration').fill('30');await b('Save local changes').tap();await t('Email notes').waitFor();await page.waitForFunction(()=>{const id=localStorage.getItem('@lifequest/guest-installation/v1');return JSON.parse(localStorage.getItem('@lifequest/guest-plan/v1/'+id)).tasks.find(t=>t.title==='Email notes').durationMinutes===30;});
  await b('New task').tap();await f('Offline task title').fill('Daily reading');await r('Daily routine').tap();await r('Custom days').tap();await c('Repeat Wednesday').tap();await c('Repeat Thursday').tap();const footer=page.getByTestId('guest-editor-footer');await footer.waitFor();const bounds=await b('Add offline task').boundingBox();assert(bounds&&bounds.y+bounds.height<=h&&bounds.height>=44,'Save stays visible and touchable while editing');await page.screenshot({path:shots+'/guest-routine-editor-'+w+'.png'});await b('Add offline task').tap();await t('Daily reading').waitFor();await c('Complete Daily reading').tap();await t('✓ Daily reading').waitFor();await page.getByRole('heading',{name:'Checked locally · 2',exact:true}).waitFor();assert.equal(await f('Offline task title').count(),0);
  await page.screenshot({path:shots+'/guest-day1-'+w+'.png'});
  await page.clock.fastForward(24*60*60*1000);await t('Daily reading').waitFor();assert.equal(await c('Complete Daily reading').getAttribute('aria-checked'),'false');await c('Complete Daily reading').tap();await t('✓ Daily reading').waitFor();
  await b('History: Daily reading').tap();await t('✓ 23 Dec 2026').waitFor();await t('✓ 24 Dec 2026').waitFor();
  // This tab retains its choice through reload after the peer left guest mode.
  await page.reload();await t('✓ Daily reading').waitFor();await t('Email notes').waitFor();assert.equal(await c('Complete Email notes').isEnabled(),true);
  assert.equal(await t('✓ Prepare exam').count(),0,'Yesterday’s completed one-off is not counted in Today');
  await page.getByRole('heading',{name:'Checked locally · 1',exact:true}).waitFor();
  await tab('History').tap();await t('✓ Prepare exam').waitFor();await t('✓ Daily reading').waitFor();
  await page.screenshot({path:shots+'/guest-history-'+w+'.png'});
  assert.equal(await t('Email notes').count(),0,'History does not render uncompleted tasks');
  let s=await stored();assert.equal(s.tasks.find(x=>x.title==='Prepare exam').completedOn,'2026-12-23');assert.deepEqual(s.tasks.find(x=>x.title==='Daily reading').completedDays,['2026-12-23','2026-12-24']);assert.deepEqual(s.tasks.find(x=>x.title==='Daily reading').routineDays,[3,4]);assert.equal(imports.length,0);
  await b('Sign in or create account to import').tap();await page.evaluate(({key,s})=>localStorage.setItem(key,JSON.stringify(s)),{key:authKey,s:session(owner)});await page.reload();await page.getByRole('heading',{name:'Import your offline plan?'}).waitFor();await page.getByText('Original date 23 Dec 2026 has passed. This review starts the account task on 24 Dec 2026; the original date stays in local history.',{exact:true}).waitFor();await page.getByText('Original date 23 Dec 2026 has passed. This review starts the account routine on 24 Dec 2026; the original date stays in local history.',{exact:true}).waitFor();const sheet=page.getByTestId('guest-import-sheet');await sheet.waitFor();assert.equal(await sheet.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(246, 237, 214)');
  const paint=loc=>loc.evaluate(e=>({bg:getComputedStyle(e).backgroundColor,fg:getComputedStyle(e.firstElementChild||e).color}));
  const contrast=({bg,fg})=>{const lum=s=>s.match(/\d+/g).slice(0,3).map(n=>{const c=+n/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);const a=lum(bg),b=lum(fg);return(Math.max(a,b)+.05)/(Math.min(a,b)+.05);};
  const count=page.getByTestId('guest-import-selection-count');await t('3 of 3 selected').waitFor();assert.equal(await count.textContent(),'3 of 3 selected');
  assert.equal(await page.getByTestId('guest-import-intro').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(220, 238, 230)');
  const chosen=c('Import Email notes');await chosen.waitFor();assert.equal(await chosen.getAttribute('aria-checked'),'true');assert.equal((await paint(chosen)).bg,'rgb(224, 234, 241)');assert(contrast(await paint(chosen))>=4.5);
  await chosen.tap();await t('2 of 3 selected').waitFor();assert.equal(await count.textContent(),'2 of 3 selected');assert.equal(await chosen.getAttribute('aria-checked'),'false');assert.equal(imports.length,0);await chosen.tap();await t('3 of 3 selected').waitFor();assert.equal(await count.textContent(),'3 of 3 selected');
  await page.waitForFunction(()=>[...document.querySelectorAll('[role=button]')].some(e=>e.getAttribute('aria-label')==='Import all local tasks'&&e.getAttribute('aria-disabled')!=='true'));
  for(const [label,bg] of [['Import all local tasks','rgb(129, 63, 72)'],['Refresh local review','rgb(224, 234, 241)'],['Not now — keep local copy','rgb(246, 237, 214)']]){const button=b(label),p=await paint(button),box=await button.boundingBox();assert.equal(p.bg,bg);assert(contrast(p)>=4.5);assert(box&&box.height>=44&&box.y>=0&&box.y+box.height<=h,'Review action is visible at '+w);}
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),w);await page.screenshot({path:shots+'/guest-import-'+w+'.png'});
  // Inject a synthetic peer storage update while the real signed-in import review is open.
  // It is not a user-approved review just because a different local tab changed its source.
  const importPeer=await ctx.newPage();try{
   await importPeer.goto(url);
   await importPeer.evaluate(()=>{const id=localStorage.getItem('@lifequest/guest-installation/v1'),key='@lifequest/guest-plan/v1/'+id,plan=JSON.parse(localStorage.getItem(key));plan.tasks.find(x=>x.title==='Email notes').durationMinutes=35;localStorage.setItem(key,JSON.stringify(plan));});
   await sheet.getByText(/A selected local task changed or was removed/).waitFor();assert.equal(await b('Import all local tasks').isEnabled(),false);assert.equal((await paint(b('Import all local tasks'))).bg,'rgb(233, 225, 239)');assert(contrast(await paint(b('Import all local tasks')))>=4.5);assert.equal(imports.length,0);
   await b('Refresh local review').tap();await sheet.getByText(/35 min/).waitFor();assert.equal(await b('Import all local tasks').isEnabled(),true);assert.equal(imports.length,0);
  }finally{await importPeer.close();}
  await b('Import all local tasks').tap();await t('2 imported. The remaining local tasks were kept for retry.').waitFor();
  assert.equal(await c('Import Prepare exam').count(),0);assert.equal(await c('Import Email notes').count(),0);await c('Import Daily reading').waitFor();
  assert.equal(imports.length,3);assert.equal(imports[0].p_occurrence_date,'2026-12-24');assert.equal(imports[1].p_duration_min,35);assert.equal(imports[1].p_important,true);assert.deepEqual(imports[2].p_recurrence,{days:[3,4]});assert.equal(imports[2].p_occurrence_date,'2026-12-24');
  s=await stored();assert.equal(s.importArchive.length,2);assert.equal(s.tasks.length,1);assert.equal(s.pendingImports.length,1);const retryId=imports[2].p_import_id;
  if(w===390){
   // A different signed-in account cannot finish the first account's
   // uncertain request, even though it can see the shared guest plan.
   currentOwner=other;await page.evaluate(({key,s})=>localStorage.setItem(key,JSON.stringify(s)),{key:authKey,s:session(other)});await page.reload();
   await page.getByText(/A different account owns this pending review/).waitFor();assert.equal(await c('Import Daily reading').isEnabled(),false);assert.equal(imports.length,3);
   currentOwner=owner;await page.evaluate(({key,s})=>localStorage.setItem(key,JSON.stringify(s)),{key:authKey,s:session(owner)});await page.reload();
   await b('Verify pending: Daily reading').tap();await t('The previous import receipt was confirmed. Your original task is archived locally.').waitFor();assert.equal(imports.length,3);assert.equal(checks.length,1);
  }else if(w===430){
   await b('Verify pending: Daily reading').tap();await t('No server receipt was found. This task can be reviewed again; nothing was imported.').waitFor();assert.equal((await stored()).pendingImports.length,0);
   await b('Import all local tasks').tap();await t('1 local task was imported without changing your reward ledger.').waitFor();assert.equal(imports.length,4);assert.equal(imports[3].p_import_id,retryId);
  }else{
   await b('Import all local tasks').tap();await t('1 local task was imported without changing your reward ledger.').waitFor();assert.equal(imports.length,4);assert.equal(imports[3].p_import_id,retryId);
  }
  s=await stored();assert.equal(s.tasks.length,0);assert.equal(s.pendingImports.length,0);assert.equal(s.importArchive.length,3);assert.deepEqual(s.importArchive.find(a=>a.task.title==='Daily reading').task.completedDays,['2026-12-23','2026-12-24']);assert.equal(receipts.size,3);assert.deepEqual(rewardCalls,[]);assert.deepEqual(errors,[]);
  console.log('Guest '+w+'px PASS: focused guest sections, retained/discarded draft, real peer stale edit refusal, dated recurring local history, future date/priority/duration editing, reviewed pending import, exact receipt and lossless local archive, owner isolation and zero reward mutations.');
 }finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
