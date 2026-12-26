const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-protected-edit-shots';
fs.mkdirSync(out,{recursive:true});
const today='2026-12-23',A='00000000-0000-4000-8000-000000000071',B='00000000-0000-4000-8000-000000000072',key=id=>'@lifequest/protected-time/v1/'+id;
const baseRows=[{id:'tuition-a',kind:'work',title:'Tuition',day:'2026-12-20',time:'15:00',minutes:180,days:[1,2,3]},{id:'tuition-b',kind:'work',title:'Tuition',day:'2026-12-20',time:'17:00',minutes:60,days:[4,5]},{id:'lunch-a',kind:'meal',title:'Lunch',day:today,time:'13:00',minutes:30,reminderEnabled:true}];
const user={id:A,aud:'authenticated',role:'authenticated',email:'time-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
const fixture={access_token:'offline-test-only',refresh_token:'fixture-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const [w,h] of [[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':'Asia/Karachi'});
  try{
   const page=await ctx.newPage(),errors=[],writes=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.clock.install({time:new Date(today+'T16:00:00+05:00')});
   await page.addInitScript(({fixture,otherKey,today,ownKey,baseRows})=>{
    if(localStorage.getItem('protected-fixture'))return;
    localStorage.setItem('protected-fixture','yes');localStorage.setItem(ownKey,JSON.stringify({version:1,entries:baseRows}));localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(fixture));
    localStorage.setItem(otherKey,JSON.stringify({version:1,entries:[{id:'other-private',kind:'rest',title:'Other account private',day:today,time:'16:00',minutes:120}]}));
   },{fixture,otherKey:key(B),today,ownKey:key(A),baseRows});
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user;
    if(u.pathname.endsWith('/rest/v1/profiles'))data={display_name:'Nora',gender:'unset',timezone:'Asia/Karachi',onboarded_at:today+'T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:20,coins:5,trust:20,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.endsWith('/rest/v1/tasks'))data=[{id:'fictional-task',title:'Review lecture',kind:'one_off',effort:2,important:false,schedule_time:null,duration_min:15}];
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+today)data=[{id:'fictional-occurrence',task_id:'fictional-task',occurrence_date:today,status:'pending',xp_awarded:0,coins_awarded:0,scheduled_at:null}];
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')?.startsWith('gt.'))data=[{id:'tomorrow-occurrence',task_id:'tomorrow-task',occurrence_date:'2026-12-24',status:'pending',xp_awarded:0,coins_awarded:0,scheduled_at:null}];
    if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('id')?.includes('tomorrow-task'))data.push({id:'tomorrow-task',title:'Prepare tomorrow’s lesson',kind:'one_off',effort:2,important:false,schedule_time:null,duration_min:25});
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),req=route.request().postDataJSON();data={};
     if(action==='log_owned_event')data={client_event_id:req.p_client_event_id,logged:true};
     if(/complete_occurrence|create_task|create_reviewed_task|create_chat_task_batch|move_task|move_reviewed_one_off_task|x_rewards_action/.test(action))writes.push(action);
    }
    return route.fulfill({status:200,headers,json:data});
   });
   const btn=name=>page.getByRole('button',{name,exact:true});
   const field=name=>page.getByRole('textbox',{name,exact:true});
   const read=async()=>JSON.parse(await page.evaluate(k=>localStorage.getItem(k),key(A))).entries;
   const send=async text=>{await field('Message X').fill(text);await btn('Send message').tap();};
   const editor=page.getByTestId('protected-time-editor');
   await page.goto(site+'#/chat');await field('Message X').waitFor();
   await btn('Quick actions').tap();await page.getByRole('tab',{name:'Tasks',exact:true}).tap();await btn('Edit protected time').click({trial:true});await btn('Close quick actions').tap();
   await send('Change protected time: Tuition to 4');await page.getByText(/I won’t guess the time/).waitFor();
   await send('Edit protected time: Other account private');await page.getByText(/couldn’t find an editable saved window/).waitFor();assert.deepEqual(await read(),baseRows);
   if(w===320){await send('Add: Keep this draft');await field('Draft task title').waitFor();await send('Edit protected time: Lunch');await page.getByText('Finish or close your current review first. Nothing changed.',{exact:true}).waitFor();assert.equal(await field('Draft task title').inputValue(),'Keep this draft');await btn('Discard draft').tap();}
   await send('Change protected time: Lunch to 45 min');await editor.waitFor();assert.equal(await field('Window start').inputValue(),'13:00');assert.equal(await field('Window minutes').inputValue(),'45');assert.equal(await editor.getByRole('checkbox',{name:'Remind me when this window starts'}).getAttribute('aria-checked'),'true');assert.deepEqual(await read(),baseRows);await btn('Cancel').tap();await field('Message X').waitFor();assert.deepEqual(await read(),baseRows);
   await send('Change protected time: Tuition to every Monday and Friday at 7 pm');await page.getByText('Choose the saved window',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:/^Choose [12]: Tuition/}).count(),2);assert.deepEqual(await read(),baseRows);
   await page.getByRole('button',{name:/^Choose 2: Tuition/}).tap();await editor.waitFor();assert.equal(await field('Window name').inputValue(),'Tuition');assert.equal(await field('Window date').inputValue(),'2026-12-20');assert.equal(await field('Window start').inputValue(),'19:00');assert.equal(await field('Window minutes').inputValue(),'60');assert.equal(await editor.getByRole('checkbox',{name:'Repeat Monday'}).getAttribute('aria-checked'),'true');assert.equal(await editor.getByRole('checkbox',{name:'Repeat Friday'}).getAttribute('aria-checked'),'true');assert.deepEqual(await read(),baseRows);
   await page.screenshot({path:out+'/protected-edit-'+w+'.png'});
   if(w===390){
     const newer=baseRows.map(row=>row.id==='tuition-b'?{...row,minutes:95}:row);await page.evaluate(({key,rows})=>localStorage.setItem(key,JSON.stringify({version:1,entries:rows})),{key:key(A),rows:newer});await btn('Save window').tap();await page.getByTestId('protected-time-screen').getByText('The saved windows or calendar changed. Return to chat and ask again.',{exact:true}).waitFor();assert.deepEqual(await read(),newer);await btn('Chat').tap();await field('Message X').waitFor();
   }else{
     await btn('Save window').tap();await field('Message X').waitFor();await page.getByText('Saved “Tuition”. I’ll use the updated protected window when planning.',{exact:true}).waitFor();const expected=baseRows.map(row=>row.id==='tuition-b'?{...row,time:'19:00',days:[1,5]}:row);assert.deepEqual(await read(),expected);
     await page.reload();await field('Message X').waitFor();await send('Edit protected time: Tuition');await page.getByText('Choose the saved window',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:/^Choose [12]: Tuition/}).count(),2);await btn('Cancel').tap();await field('Message X').waitFor();assert.deepEqual(await read(),expected);
   }
   assert.equal(JSON.parse(await page.evaluate(k=>localStorage.getItem(k),key(B))).entries[0].title,'Other account private');assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);console.log(w+'px protected chat edit: exact duplicate choice, prefill, cancel, stale or save/reload, no task/reward writes PASS');
  }finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
