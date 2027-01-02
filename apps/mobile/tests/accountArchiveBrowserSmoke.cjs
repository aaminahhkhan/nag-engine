const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/';
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp';
const A='00000000-0000-4000-8000-000000000071', B='00000000-0000-4000-8000-000000000072';
const today='2026-12-23',authKey='sb-lifequest-demo-auth-token';
const session=id=>({access_token:'offline-qa-test-only-'+id,refresh_token:'fixture-only-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:{id,aud:'authenticated',role:'authenticated',email:'archive-'+id.slice(-2)+'@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'}});
const key=(part,id)=>'@lifequest/'+part+'/v1/'+id;
const exportRows=(owner)=>Array.from({length:205},(_,i)=>({user_id:owner,id:String(i).padStart(5,'0'),title:(owner===A?'A':'B')+' fictional task '+i}));
const profile=owner=>({user_id:owner,display_name:owner===A?'Nora':'Lina',gender:'unset',timezone:'Asia/Karachi',onboarded_at:today+'T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null});
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const [w,h] of [[320,700],[390,844],[430,900]].filter(([width])=>!process.env.LIFEQUEST_QA_WIDTH||width===Number(process.env.LIFEQUEST_QA_WIDTH))){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:'Asia/Karachi',acceptDownloads:true});
  try{
   const page=await ctx.newPage(),errors=[],exportReads=[],unexpectedWrites=[];
   let owner=A,failCloud=false,wrongOwner=false,failMemory=false,wrongMemory=false,memoryReads=0,focusReads=0,wrongFocus=false,failFocus=false;
   page.on('pageerror',e=>errors.push(e.message));
   await page.clock.install({time:new Date(today+'T08:00:00Z')});
   await page.addInitScript(({authKey,first,A,B})=>{
     if(localStorage.getItem('archive-fixture-seeded'))return;
     localStorage.setItem('archive-fixture-seeded','yes');
     localStorage.setItem(authKey,JSON.stringify(first));
     const k=(part,id)=>'@lifequest/'+part+'/v1/'+id;
     for(const [id,label] of [[A,'A'],[B,'B']])localStorage.setItem(k('project-cards',id),JSON.stringify([{id:'archive-ref',title:'Fictional card',kind:'project',dueDate:'',nextStep:'',progress:[],references:[{id:'resource',label:'Private reference',url:'https://example.invalid/'+label+'-private-card-reference'}]}]));
     localStorage.setItem(k('offline-agenda-draft',A),'{A-private-offline-draft');
     localStorage.setItem(k('focus-reward-retry',A),'A-technical-reward-retry');
     localStorage.setItem(k('agenda-schedule-retry',A),'A-technical-agenda-retry');
     localStorage.setItem(k('offline-agenda-draft',B),'{B-private-offline-draft');
     localStorage.setItem(k('chat-syllabus-review',A),'{A-private-syllabus-review');
     localStorage.setItem(k('chat-syllabus-review',B),'{B-private-syllabus-review');
     localStorage.setItem(k('device-chat-history',A),JSON.stringify({version:1,owner:A,messages:[],draft:'A-private-saved-chat'}));
     localStorage.setItem(k('device-chat-history',B),JSON.stringify({version:1,owner:B,messages:[],draft:'B-private-saved-chat'}));
     localStorage.setItem(k('plan-advice-pacing',A),JSON.stringify({version:1,owner:A,days:['2026-12-23']}));
     localStorage.setItem(k('plan-advice-pacing',B),JSON.stringify({version:1,owner:B,days:['2026-12-22']}));
     localStorage.setItem(k('planner-memory',A),'{A-damaged-private-note');
     localStorage.setItem(k('planner-memory',B),'{B-damaged-private-note');
     localStorage.setItem(k('medications',A),'{"version":1,"reminders":[],"records":[]}');
     localStorage.setItem(k('achievement-notes',A),'{A-written-achievement-raw');
     localStorage.setItem(k('achievement-notes',B),'{B-written-achievement-raw');
     localStorage.setItem(k('achievement-proof',A)+'/proof-1','{"photo":"A-proof-photo"}');
     localStorage.setItem(k('achievement-proof',B)+'/proof-2','{"photo":"B-proof-photo"}');
     localStorage.setItem('@lifequest/event_queue','legacy-private-unowned');
     localStorage.setItem('unrelated-secret-key','never-export-secret');
   },{authKey,first:session(A),A,B});
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    const reply=(json,status=200)=>route.fulfill({json,status,headers});
    if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});
    if(u.pathname==='/auth/v1/logout')return route.fulfill({status:204,headers});
    if(u.pathname==='/auth/v1/token'){
      const email=route.request().postDataJSON().email;owner=[A,B].find(id=>session(id).user.email===email);
      assert(owner);return reply(session(owner));
    }
    if(u.pathname==='/auth/v1/user')return reply(session(owner).user);
    if(u.pathname.includes('/rest/v1/')&&!u.pathname.includes('/rpc/')&&u.searchParams.get('select')==='*'&&u.searchParams.has('limit')){
      const table=u.pathname.split('/').at(-1);
      assert.equal(route.request().method(),'GET');assert.equal(u.searchParams.get('user_id'),'eq.'+owner);
      exportReads.push({table,owner,cursor:u.searchParams.get('id')});
      if(failCloud)return reply({message:'simulated outage'},503);
      if(wrongOwner&&table==='tasks')return reply([{user_id:owner===A?B:A,id:'00000',title:'wrong account row'}]);
      const rows=table==='profiles'?[profile(owner)]:table==='tasks'?exportRows(owner):table==='task_carry_forward_receipts'?[{user_id:owner,source_occurrence_id:'previous-'+owner,successor_occurrence_id:'next-'+owner,target_day:today}]:table==='task_history_corrections'?[{id:'task-correction-'+owner,user_id:owner,original_status:'pending',reported_status:'done'}]:table==='proof_promise_links'?[{id:'proof-link-'+owner,user_id:owner,source:'device',card_id:'fictional-memory'}]:table==='prayer_promise_corrections'?[{id:'correction-'+owner,user_id:owner,result:'broken',trust_delta:-2}]:table==='streak_grace_tokens'?[{id:'grace-'+owner,user_id:owner,source:'gift',paid_cost:0}]:table==='user_state'?[{user_id:owner,title_level_reached:5,equipped_title:'steady_steps'}]:table==='x_rewards'?[{user_id:owner,owned:[owner===A?'lamp':'plant'],outfit_owned:['starter_coat',owner===A?'blue_hour_cardigan':'moonlit_vest'],equipped_outfit:owner===A?'blue_hour_cardigan':'moonlit_vest',gift_day:3}]:[];
      const gt=u.searchParams.get('id'),filtered=rows.filter(r=>!gt||r.id>gt.slice(3)),paged=filtered.slice(0,200);
      assert((route.request().headers()['prefer']||'').includes('count=exact'));
      return route.fulfill({json:paged,status:200,headers:{...headers,'access-control-expose-headers':'Content-Range','content-range':paged.length?'0-'+(paged.length-1)+'/'+filtered.length:'*/'+filtered.length}});
    }
    let data=[];
    if(u.pathname.endsWith('/rest/v1/profiles'))data=profile(owner);
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.includes('/rpc/')){
      data={};
      const action=u.pathname.split('/').at(-1),req=route.request().postDataJSON();
      if(action==='lifequest_memory_archive_read'){
       memoryReads++;assert.equal(req.expected_owner,owner);
       if(failMemory)return reply({message:'simulated memory outage'},503);
       data={owner_id:wrongMemory?(owner===A?B:A):owner,profile_day:today,enabled:true,revision:4,
        notes:[{id:'cloud-'+owner.slice(-2),text:owner===A?'A-cloud-only-note':'B-cloud-only-note',scope:'study',kind:'preference',updatedAt:today+'T00:00:00Z',expiresOn:null,useInChat:false}]};
      }else if(action==='reviewed_focus_reward_archive'){
       focusReads++;assert.deepEqual(req,{expected_owner:owner});
       if(failFocus)return reply({message:'simulated archive outage'},503);
       data={owner_id:wrongFocus?(owner===A?B:A):owner,rows:owner===A?Array.from({length:21},(_,i)=>({id:'00000000-0000-4000-8000-'+String(i+20).padStart(12,'0'),duration_minutes:15,starts_at:new Date(Date.parse(today+'T00:00Z')-i*86400000).toISOString(),confirmed_at:null,closed_at:new Date(Date.parse(today+'T00:01Z')-i*86400000).toISOString(),status:'cancelled',xp_awarded:0,coins_awarded:0,private_receipt:'excluded'})):[]};
      }else if(action==='log_owned_event')data={client_event_id:req.p_client_event_id,logged:true};
      else if(!['ensure_occurrences','prepare_routine_week','close_day','evaluate_promises','lifequest_memory_sync_read','ensure_prayer_occurrences'].includes(action)){
        if(action.includes('delete')||action.includes('complete')||action.includes('create')||action.includes('update'))unexpectedWrites.push(action);
      }
    }
    return reply(data);
   });
   const btn=name=>page.getByRole('button',{name,exact:true});
   const box=name=>page.getByRole('checkbox',{name,exact:true});
   const open=async()=>{
     await btn('Settings').scrollIntoViewIfNeeded();await btn('Settings').tap();await page.getByTestId('profile-settings-sheet').waitFor();await btn('Your data & privacy').scrollIntoViewIfNeeded();await btn('Your data & privacy').tap();
     await page.getByTestId('account-privacy-screen').waitFor();
   };
   const source=async(kind)=>{const tab=page.getByRole('radio',{name:kind==='cloud'?'Saved in your account':'Only on this device',exact:true});if(await tab.getAttribute('aria-checked')!=='true')await tab.tap();assert.equal(await tab.getAttribute('aria-checked'),'true');};
   // The modal entry slide may still be running when the disabled action is
   // first mounted. Measure the same real fixed dock after its geometry settles.
   const settledDock=async()=>{const button=btn('Prepare export');await button.evaluate(el=>new Promise((resolve,reject)=>{const start=performance.now();let last='',since=start;const frame=()=>{if(performance.now()-start>3000){reject(Error('Export dock did not settle'));return;}const r=el.getBoundingClientRect(),key=[r.x,r.y,r.width,r.height].join(',');if(key!==last){last=key;since=performance.now();}if(performance.now()-since>=120)resolve();else requestAnimationFrame(frame);};frame();}));return button.boundingBox();};
   const select=async(name)=>{await source(/^(Cloud |Private cloud )/.test(name)?'cloud':'device');await box(name).tap()};
   const prepare=async(count)=>{await btn('Prepare export').tap();await page.getByTestId('account-archive-review').waitFor();assert.equal(await btn('Review account deletion').count(),0);assert.equal(await page.getByRole('checkbox').count(),0);if(count)await page.getByText(count,{exact:true}).waitFor();const save=await btn('Save export file').boundingBox();assert(save&&save.height>=44&&save.y+save.height<=h);await page.screenshot({path:out+'/privacy-prepared-'+w+'.png'});};
   const download=async()=>{
     const save=btn('Save export file');await save.scrollIntoViewIfNeeded();
     const pending=page.waitForEvent('download');await save.tap();const file=await pending;
     assert.match(file.suggestedFilename(),/^lifequest-data-.*\.json$/);
     const result=JSON.parse(await fs.readFile(await file.path(),'utf8'));
     return result;
   };
   await page.goto(site);await page.getByText('Nora',{exact:true}).waitFor();await open();
   assert.equal(await btn('Prepare export').isEnabled(),false);assert.equal(await btn('Prepare export').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(233, 225, 239)','Disabled export is neutral and readable');const dock=await settledDock();assert(dock&&dock.height>=44&&dock.y+dock.height<=h);await page.screenshot({path:out+'/privacy-select-device-'+w+'.png'});assert.equal(await box('Cloud profile, tasks and commitments').count(),0);
   const deviceTab=page.getByRole('radio',{name:'Only on this device',exact:true}),cloudTab=page.getByRole('radio',{name:'Saved in your account',exact:true});
   const paint=loc=>loc.evaluate(e=>getComputedStyle(e).backgroundColor);
   assert.equal(await paint(deviceTab),'rgb(224, 234, 241)');assert.match(await deviceTab.textContent(),/✓/);
   assert.equal(await paint(page.getByTestId('account-removal-section')),'rgb(243, 221, 211)','Deletion review is visibly distinct from export');
   await source('cloud');assert.equal(await paint(cloudTab),'rgb(220, 238, 230)');assert.match(await cloudTab.textContent(),/✓/);await page.screenshot({path:out+'/privacy-select-cloud-'+w+'.png'});assert.equal(await box('Plans and notes on this device').count(),0);assert.equal(await btn('Prepare export').isEnabled(),false);assert.deepEqual(exportReads,[]);await source('device');
   await select('Plans and notes on this device');await select('Achievement proof photos and notes');await source('cloud');await source('device');assert.equal(await box('Plans and notes on this device').getAttribute('aria-checked'),'true');assert.equal(await paint(box('Plans and notes on this device')),'rgb(224, 234, 241)');assert.deepEqual(await settledDock(),dock);
   await prepare('Achievement proof photos and notes: 1 saved section');
   const local=await download(),raw=JSON.stringify(local);
   const pacingEntries=local.sections.find(s=>s.id==='device-plans').device.filter(r=>r.key.includes('/plan-advice-pacing/'));
   assert.deepEqual(pacingEntries,[{key:key('plan-advice-pacing',A),encoding:'raw-utf8',value:JSON.stringify({version:1,owner:A,days:[today]})}]);
   assert(!raw.includes(key('plan-advice-pacing',B)));
   const written=local.sections.find(s=>s.id==='device-plans').device.filter(r=>r.key.includes('/achievement-notes/'));assert.deepEqual(written,[{key:key('achievement-notes',A),encoding:'raw-utf8',value:'{A-written-achievement-raw'}]);assert(!raw.includes('B-written-achievement-raw'));assert.equal(local.sections.find(s=>s.id==='device-photos').device.some(r=>r.key.includes('/achievement-notes/')),false);

   assert.equal(exportReads.length,0,'device-only export cannot query cloud snapshot');assert.equal(memoryReads,0,'device copy must not call memory archive RPC');
   assert(raw.includes('A-private-card-reference')&&!raw.includes('B-private-card-reference'));assert(raw.includes('A-private-offline-draft'));assert(!raw.includes('B-private-offline-draft'));assert(!raw.includes('agenda-readback/v1'));assert(!raw.includes('A-technical-reward-retry')&&!raw.includes('A-technical-agenda-retry'));assert(raw.includes('A-damaged-private-note'));assert(raw.includes('A-private-syllabus-review'));assert(!raw.includes('B-private-syllabus-review'));assert(raw.includes('A-proof-photo'));
   assert(!raw.includes('B-damaged-private-note')&&!raw.includes('B-proof-photo')&&!raw.includes('legacy-private-unowned')&&!raw.includes('never-export-secret')&&!raw.includes('fixture-only-refresh'));
   assert(!local.sections.some(x=>x.id==='device-health'||x.id==='device-chat'));assert(!raw.includes('A-private-saved-chat')&&!raw.includes('B-private-saved-chat'));
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),key('planner-memory',A)),'{A-damaged-private-note');
   await btn('Discard prepared copy').tap();await select('Plans and notes on this device');await select('Achievement proof photos and notes');await select('Saved X chat on this device');
   await prepare('Saved X chat on this device: 1 saved section');const chatExport=await download();assert(JSON.stringify(chatExport).includes('A-private-saved-chat'));assert(!JSON.stringify(chatExport).includes('B-private-saved-chat'));assert(!JSON.stringify(chatExport).includes('private-card-reference'));assert.equal(exportReads.length,0);
   await btn('Discard prepared copy').tap();await select('Saved X chat on this device');await select('Plans and notes on this device');await select('Achievement proof photos and notes');await select('Cloud profile, tasks and commitments');
   failCloud=true;await btn('Prepare export').tap();
   await page.getByRole('alert').getByText(/Cloud records could not be read/).waitFor();
   assert.equal(await btn('Save export file').count(),0);
   failCloud=false;wrongOwner=true;
   await btn('Prepare export').tap();await page.getByRole('alert').getByText(/Cloud account or record order changed/).waitFor();
   assert.equal(await btn('Save export file').count(),0);
   wrongOwner=false;await prepare('Cloud profile, tasks and commitments: 210 records');
   const cloud=await download();const cloudPart=cloud.sections.find(s=>s.id==='cloud-plans').cloud;
   assert.equal(cloudPart.tasks.length,205);assert.deepEqual(cloudPart.proof_promise_links,[{id:'proof-link-'+A,user_id:A,source:'device',card_id:'fictional-memory'}]);assert.deepEqual(cloudPart.prayer_promise_corrections,[{id:'correction-'+A,user_id:A,result:'broken',trust_delta:-2}]);assert.equal(cloudPart.task_carry_forward_receipts[0].user_id,A);assert.deepEqual(cloudPart.task_history_corrections,[{id:'task-correction-'+A,user_id:A,original_status:'pending',reported_status:'done'}]);assert(cloudPart.tasks.every(r=>r.user_id===A));assert(exportReads.some(r=>r.table==='tasks'&&r.cursor==='gt.00199'));
   await btn('Discard prepared copy').tap();await select('Cloud progression and wallet history');
   await prepare('Cloud progression and wallet history: 3 records');
   const progress=(await download()).sections.find(s=>s.id==='cloud-progress').cloud;
   assert.deepEqual(progress.streak_grace_tokens,[{id:'grace-'+A,user_id:A,source:'gift',paid_cost:0}]);assert.deepEqual(progress.x_rewards[0].owned,['lamp']);assert.equal(progress.x_rewards[0].equipped_outfit,'blue_hour_cardigan');
   assert.equal(progress.user_state[0].equipped_title,'steady_steps');assert.equal(memoryReads,0);
   assert.equal(focusReads,0,'focus export is separate opt-in');
   await btn('Discard prepared copy').tap();await select('Cloud focus earning history');
   failFocus=true;await btn('Prepare export').tap();await page.getByRole('alert').getByText(/Cloud focus history could not be read/).waitFor();assert.equal(await btn('Save export file').count(),0);
   failFocus=false;wrongFocus=true;await btn('Prepare export').tap();await page.getByRole('alert').getByText(/Cloud account changed/).waitFor();assert.equal(await btn('Save export file').count(),0);
   wrongFocus=false;await prepare('Cloud focus earning history: 21 records');
   const focusExport=(await download()).sections.find(s=>s.id==='cloud-focus').cloud.focus_reward_sessions;assert.equal(focusExport.length,21);assert(focusExport.every(r=>r.user_id===A&&r.status==='cancelled'&&r.private_receipt===undefined));
   await btn('Discard prepared copy').tap();await select('Cloud synced memory notes');
   failMemory=true;await btn('Prepare export').tap();await page.getByRole('alert').getByText(/Cloud memory could not be read/).waitFor();assert.equal(await btn('Save export file').count(),0);
   failMemory=false;wrongMemory=true;const beforeWrong=memoryReads;
   await btn('Prepare export').tap();await page.getByRole('alert').getByText(/Cloud account changed/).waitFor();assert.equal(memoryReads,beforeWrong+1);assert.equal(await btn('Save export file').count(),0);
   wrongMemory=false;await prepare('Cloud synced memory notes: 1 record');const memExport=await download();
   const mem=memExport.sections.find(s=>s.id==='cloud-memory').cloud.memory_notes;
   assert.equal(mem[0].text,'A-cloud-only-note');assert.equal(mem[0].user_id,A);assert.equal(mem[0].revision,undefined);assert(!JSON.stringify(memExport).includes('B-cloud-only-note'));
   await btn('Settings').tap();await btn('Sign out').tap();
   await page.getByRole('heading',{name:'Sign in',exact:true}).waitFor();
   await page.getByRole('textbox',{name:'Email',exact:true}).fill(session(B).user.email);
   await page.getByLabel('Password',{exact:true}).fill('fictional-test-only');await btn('Sign in').tap();
   await page.getByText('Lina',{exact:true}).waitFor();await open();
   assert.equal(await btn('Save export file').count(),0,'prior prepared copy must not remain after account switch');
   await select('Plans and notes on this device');await select('Achievement proof photos and notes');await source('cloud');await source('device');assert.equal(await box('Plans and notes on this device').getAttribute('aria-checked'),'true');assert.deepEqual(await settledDock(),dock);await select('Saved X chat on this device');await select('Cloud progression and wallet history');await select('Cloud synced memory notes');await select('Cloud focus earning history');
   await prepare();const bExport=await download();const bProgress=bExport.sections.find(s=>s.id==='cloud-progress').cloud;assert.deepEqual(bProgress.x_rewards[0].owned,['plant']);assert.equal(bProgress.x_rewards[0].equipped_outfit,'moonlit_vest');assert.equal(bExport.sections.find(s=>s.id==='cloud-memory').cloud.memory_notes[0].text,'B-cloud-only-note');assert.deepEqual(bExport.sections.find(s=>s.id==='cloud-focus').cloud.focus_reward_sessions,[]);const b=JSON.stringify(bExport);assert(b.includes('B-private-card-reference')&&!b.includes('A-private-card-reference'));assert(!b.includes('A-cloud-only-note'));assert(b.includes('B-damaged-private-note'));assert(b.includes('B-private-syllabus-review'));assert(!b.includes('A-private-syllabus-review'));assert(b.includes('B-proof-photo'));assert(b.includes('B-private-saved-chat')&&!b.includes('A-private-saved-chat'));assert(!b.includes('A-damaged-private-note')&&!b.includes('A-proof-photo'));
   assert.deepEqual(unexpectedWrites,[]);assert.deepEqual(errors,[]);
   await page.screenshot({path:out+'/lifequest-privacy-'+w+'.png'});
   console.log(w+'px account export: real file download, opt-in categories, corrupt bytes preserved, cloud pagination/refusal, account switching and no mutation PASS');
  }finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
