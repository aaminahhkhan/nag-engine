const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-home-visual-states';
const baseline=process.env.LIFEQUEST_EXPECT_HOME_GAP==='1';
const widths=process.env.LIFEQUEST_AUTH_WIDTH?[Number(process.env.LIFEQUEST_AUTH_WIDTH)]:[320,390,430];
const owner='00000000-0000-4000-8000-000000000594',day='2026-12-23',zone='Asia/Karachi',clock=day+'T16:00:00+05:00';
const pk='@lifequest/protected-time/v1/'+owner,authKey='sb-lifequest-demo-auth-token';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'home-visual@example.invalid',app_metadata:{},user_metadata:{},created_at:day+'T00:00Z'};
const session={access_token:'home-visual-fixture-only',refresh_token:'no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const rows={
 busy:[
 {id:'due',title:'Submit assignment',clock:'15:00',important:true,status:'pending'},
 {id:'later',title:'Prepare tomorrow’s tuition notes',clock:'17:00',important:true,status:'pending'},
 {id:'read',title:'Read a chapter',status:'pending'},
 {id:'review',title:'Review arrays',status:'pending'},
 {id:'done',title:'Finished revision',status:'done'},
 {id:'skipped',title:'Skipped older task',clock:'14:00',status:'skipped',important:true}
 ],
 empty:[],
 done:[{id:'done',title:'Finished revision',status:'done'}],
 skipped:[{id:'skipped',title:'Skipped older task',clock:'14:00',status:'skipped',important:true}],
 locked:[{id:'locked',title:'Locked task',clock:'15:00',important:true,status:'pending'}],
 clock:[{id:'clock',title:'Clock needs review',clock:'15:00',needsReview:true,status:'pending'}],
 rest:[{id:'due',title:'Submit assignment',clock:'15:00',important:true,status:'pending'}],
};
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 for(const w of widths){
 const h=w===320?700:w===430?900:844;
 const ctx=await browser.newContext({viewport:{width:w,height:h},timezoneId:w===430?'UTC':zone,isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],writes=[],external=[];let mode='busy';const b=name=>page.getByRole('button',{name,exact:true});
 try{
  await page.clock.install({time:new Date(clock)});
  await page.addInitScript(({authKey,session})=>{if(!localStorage.getItem(authKey))localStorage.setItem(authKey,JSON.stringify(session));},{authKey,session});
  page.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',route=>{const o=new URL(route.request().url()).origin;if(o===new URL(site).origin)return route.continue();external.push(o);return route.abort();});
  await ctx.route('https://lifequest-demo.invalid/**',async route=>{
   const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'}; if(method==='OPTIONS')return route.fulfill({status:200,headers});
   const active=rows[mode];let data=[];
   if(u.pathname==='/auth/v1/user')data=user;
   if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:day+'T00:00Z',prayer_location:{enabled:false},intensity:2,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
   if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
   if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine')data=active.map(t=>({id:t.id,title:t.title,kind:'one_off',effort:1,important:!!t.important,schedule_time:t.clock??null,duration_min:15}));
   if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+day)data=active.map(t=>({id:'occ-'+t.id,task_id:t.id,occurrence_date:day,status:t.status,xp_awarded:0,coins_awarded:0,scheduled_at:t.clock&&!t.needsReview?new Date(day+'T'+t.clock+':00+05:00').toISOString():null,planned_clock:t.clock??null}));
   if(u.pathname.endsWith('/rest/v1/task_locks')&&mode==='locked')data=[{task_id:'locked',locked_until:new Date(day+'T16:10:00+05:00').toISOString()}];
   if(u.pathname.includes('/rpc/')){const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};if(/^(complete_occurrence|uncomplete_occurrence|create_reviewed_task|reviewed_focus_reward_action|mark_prayer)$/.test(action))writes.push(action);}
   return route.fulfill({status:200,headers,json:data});
  });
  await page.goto(site);const home=page.getByTestId('home-blue-hour'),paper=page.getByTestId('home-task-paper');
  await paper.getByRole('checkbox',{name:/Submit assignment/}).waitFor();
  const shot=async name=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/'+w+'-'+name+'.png'});console.log(w,name,'observed');};
  const set=async(next,label)=>{mode=next;await b('Refresh').tap();if(label)await paper.getByText(label,{exact:true}).waitFor();await page.clock.runFor(200)};
  const priority=()=>paper.getByTestId('home-priority-task');
  await shot('busy');
  if(!baseline){await priority().getByText('Submit assignment',{exact:true}).waitFor();assert.equal(await priority().count(),1);assert.equal(await paper.getByRole('checkbox').count(),5);assert.equal(await priority().getByText('First on your list',{exact:true}).count(),1);}
  await set('empty','No tasks today');await shot('empty');
  if(!baseline){assert.equal(await priority().count(),0);assert.equal(await paper.getByRole('progressbar').count(),0,'No phantom progress on empty day');await paper.getByTestId('quest-glyph-rest').waitFor();const box=await paper.boundingBox();assert(box&&box.height<=215,'Empty Today should not dominate');}
  // An actual saved, active exam due on the profile day is not an empty
  // responsibility list even when there are no Agenda tasks.
  const deadlineKey='@lifequest/project-cards/v1/'+owner,deadlineCard={id:'home-deadline-exam',kind:'exam',title:'Fictional exam today',dueDate:day,nextStep:'Review notes',progress:[]};
  await page.evaluate(({key,card})=>localStorage.setItem(key,JSON.stringify([card])),{key:deadlineKey,card:deadlineCard});
  await page.reload();await paper.getByText('No tasks today',{exact:true}).waitFor();await page.clock.runFor(500);
  if(process.env.LIFEQUEST_HOME_DEADLINE_BASELINE==='1'){
    await paper.getByText('A little breathing room. Add a task only if you need to.',{exact:true}).waitFor();await shot('empty-with-exam-before');continue;
  }
  const deadlineTile=paper.getByTestId('home-card-deadline');await deadlineTile.waitFor();await deadlineTile.getByText('Fictional exam today',{exact:true}).waitFor();
  assert.equal(await paper.getByText('A little breathing room. Add a task only if you need to.',{exact:true}).count(),0);
  assert.equal(await paper.getByRole('progressbar').count(),0);assert.equal(await priority().count(),0);
  await paper.getByText('Your saved card below has a deadline. No Agenda task is added automatically.',{exact:true}).waitFor();
  await shot('empty-with-exam');
  await b('Open saved deadline: Fictional exam today').tap();await page.getByRole('heading',{name:'Fictional exam today',exact:true}).waitFor();await b('Home').tap();
  await deadlineTile.waitFor();assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),deadlineKey),[deadlineCard]);
  if(!baseline){
   const chosen={...deadlineCard,kind:'project',title:'Fictional follow-up today',dueDate:'',checkInOn:day};
   await page.evaluate(({deadlineKey,chosen})=>localStorage.setItem(deadlineKey,JSON.stringify([chosen])),{deadlineKey,chosen});await page.reload();
   const followTile=paper.getByTestId('home-card-checkin');await followTile.getByText('Fictional follow-up today',{exact:true}).waitFor();
   await paper.getByText('Your saved card below has an optional X check-in. No Agenda task is added automatically.',{exact:true}).waitFor();
   assert.equal(await deadlineTile.count(),0);assert.equal(await paper.getByRole('checkbox').count(),0);assert.equal(await paper.getByRole('progressbar').count(),0);
   await shot('empty-with-chosen-checkin');await b('Open saved X check-in: Fictional follow-up today').tap();await page.getByRole('heading',{name:'Fictional follow-up today',exact:true}).waitFor();await b('Log progress').waitFor();await b('Home').tap();
   await followTile.waitFor();assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),deadlineKey),[chosen]);
  }
  await page.evaluate(k=>localStorage.removeItem(k),deadlineKey);await page.reload();await paper.getByText('A little breathing room. Add a task only if you need to.',{exact:true}).waitFor();assert.equal(await deadlineTile.count(),0);
  await set('done','Finished revision');await shot('done');
  if(!baseline){await paper.getByText('No pending tasks',{exact:true}).waitFor();assert.equal(await priority().count(),0);assert.equal(await paper.getByRole('checkbox',{name:/Finished revision/}).getAttribute('aria-checked'),'true');assert.equal(await paper.getByRole('progressbar').getAttribute('aria-valuenow'),'1');}
  await set('skipped','Skipped older task');const skipped=paper.getByRole('checkbox',{name:/Skipped older task/});await shot('skipped');
  if(baseline){assert.equal(await skipped.getByText('Due',{exact:true}).count(),1,'Old skipped row falsely says due');assert.equal(await skipped.getByText('Urgent',{exact:true}).count(),1);}
  else{await skipped.getByText('Skipped',{exact:true}).waitFor();await paper.getByText('Skipped items stay in history. Review them in Agenda if needed.',{exact:true}).waitFor();assert.equal(await skipped.getByText('Due',{exact:true}).count(),0);assert.equal(await skipped.getByText('Urgent',{exact:true}).count(),0);assert.equal(await priority().count(),0);assert.equal(await paper.getByRole('progressbar').count(),0,'Skipped history does not create progress denominator');}
  await set('locked','Locked task');await paper.getByText(/Locked ·/).waitFor();await shot('locked');
  if(!baseline){assert.equal(await priority().count(),0);await paper.getByText('First task is temporarily locked',{exact:true}).waitFor();}
  await set('clock','Clock needs review');await paper.getByText('Time needs review · no alarm',{exact:true}).waitFor();await shot('clock');
  if(!baseline){assert.equal(await priority().count(),0);await paper.getByText('Check the first task’s time',{exact:true}).waitFor();}
  mode='rest';await page.evaluate(({pk,day})=>localStorage.setItem(pk,JSON.stringify({version:1,entries:[{id:'rest',kind:'rest',title:'Private rest window',day,time:'15:55',minutes:35}]})),{pk,day});
  await page.reload();await paper.getByRole('checkbox',{name:/Submit assignment/}).waitFor();await page.clock.runFor(400);await shot('rest');
  if(!baseline){await paper.getByText('Time set aside',{exact:true}).waitFor();assert.equal(await priority().count(),0);assert.equal(await paper.getByText('Private rest window',{exact:true}).count(),0);const card=await b('Cards').evaluate(el=>getComputedStyle(el).backgroundColor);const care=await b('Health log').evaluate(el=>getComputedStyle(el).backgroundColor);assert.notEqual(card,care,'Related destinations use purposeful distinct color');}
  if(!baseline){
   // A damaged saved work-card snapshot must not be mistaken for a free day
   // or an absent planned study. Never flatten or overwrite these bytes.
   const projectKey='@lifequest/project-cards/v1/'+owner,damaged='damaged fictional project store';
   await page.evaluate(({projectKey,damaged})=>localStorage.setItem(projectKey,damaged),{projectKey,damaged});
   await page.reload();await paper.getByText('Schedule not verified',{exact:true}).waitFor();assert.equal(await priority().count(),0);assert.equal(await paper.getByTestId('home-saved-window').count(),0);
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),projectKey),damaged);
   await shot('unverified');
  }
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(external,[]);console.log(w+'px Home visual states '+(baseline?'BASELINE REPRODUCED':'PASS'));
 }catch(e){console.error(w,mode,await page.locator('body').innerText().catch(()=>''),{errors,writes,external});await page.screenshot({path:out+'/'+w+'-failure.png'}).catch(()=>{});throw e;}finally{await ctx.close()}
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
