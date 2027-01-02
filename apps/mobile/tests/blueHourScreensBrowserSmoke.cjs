const {openPromiseView}=require('./promiseNavigation.cjs');
const {openSettingsSection}=require('./settingsNavigation.cjs');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8765/';
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-blue-hour-shots';
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true,channel:process.env.LIFEQUEST_QA_BROWSER_CHANNEL || undefined});
 try{
 for(const [w,h] of [[360,780],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},timezoneId:w===430?'UTC':'Asia/Karachi',locale:'en-GB',isMobile:true,hasTouch:true});
  try{
   const page=await ctx.newPage();
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   const today='2026-12-10', user={id:'00000000-0000-4000-8000-000000000001',aud:'authenticated',role:'authenticated',email:'agenda-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
   let done=false,giftClaimed=false,uncertainCommitment=false; let giftWrites=0,giftAttempts=0; const changed=[];
   let failGift=w===360;
   let prayerScenario=false,prayerDone=false;
   const prayerWrites=[];
   const testPrayers=[
     ['fajr','00:00','01:30'],['dhuhr','07:30','10:30'],['asr','10:45','13:00'],
     ['maghrib','13:15','14:30'],['isha','14:45','18:59'],
   ];
   let profile={display_name:'Nora',gender:'unset',timezone:'Asia/Karachi',onboarded_at:today+'T00:00:00Z',
     prayer_location:null,intensity:2,quiet_hours_start:null,quiet_hours_end:null,nags_enabled:false};
   let rejectProfileWrite=true; const writes=[];
   const fixture={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
   await page.clock.install({time:new Date(today+'T16:00:00+05:00')});
   await page.addInitScript(session=>{
     if(location.hostname!=='127.0.0.1') return;
     localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session));
     localStorage.setItem('@lifequest/project-cards/v1/'+session.user.id,JSON.stringify([{
       id:'sample-card',title:'Practice exam',kind:'exam',dueDate:'2027-01-29',nextStep:'Review arrays',
       progress:[],studyPlan:{targetMinutes:30,sessions:[{
         id:'timed-study',day:'2026-12-10',topic:'Arrays',minutes:20,complete:false,
         onAgenda:true,reminderTime:'16:10',
       }]},
     }]));
   },fixture);
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
     const u=new URL(route.request().url());
     const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
     if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});
     let data=[];
     if(u.pathname==='/auth/v1/user')data=user;
     if(u.pathname.endsWith('/rest/v1/profiles')){
       if(route.request().method()==='PATCH'){
         assert.equal(u.searchParams.get('user_id'),'eq.'+user.id,'Settings write stays account-scoped');
         const update=route.request().postDataJSON(); writes.push(update);
         assert.equal(u.searchParams.get('timezone'),'eq.'+profile.timezone,'Settings calendar must remain exact');
         for(const field of Object.keys(update)){
           const before=profile[field]??null;
           assert.equal(u.searchParams.get(field),before===null?'is.null':'eq.'+(typeof before==='object'?JSON.stringify(before):String(before)),field+' has the previous value guard');
         }
         if(rejectProfileWrite){rejectProfileWrite=false;return route.fulfill({json:{message:'Test save failed'},headers,status:400});}
         profile={...profile,...update};
         return route.fulfill({json:{user_id:user.id},headers,status:200});
       }
       data=profile;
     }
     if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
     if(u.pathname.endsWith('/rest/v1/task_occurrences') && u.searchParams.get('occurrence_date')?.startsWith('eq.'))data=[{id:'fictional-occurrence',task_id:'fictional-task',occurrence_date:today,status:done?'done':'pending',xp_awarded:0,coins_awarded:0,scheduled_at:null},...(uncertainCommitment?[{id:'unknown-occurrence',task_id:'unknown-task',occurrence_date:today,status:'pending',xp_awarded:0,coins_awarded:0,scheduled_at:today+'T10:00:00Z'}]:[])];
     if(prayerScenario&&u.pathname.endsWith('/rest/v1/prayer_occurrences'))data=testPrayers.map(([prayer,start,end])=>({
       id:'fictional-'+prayer,prayer,occurrence_date:today,window_start:today+'T'+start+':00Z',window_end:today+'T'+end+':00Z',
       status:prayer==='asr'&&prayerDone?'done':'pending',marked_at:null,within_window:null,xp_awarded:0,coins_awarded:0,
     }));
     if(prayerScenario&&u.pathname.endsWith('/rest/v1/prayer_daily_locks'))data={locked:false,early_attempts:0,locked_until:null};
     if(u.pathname.endsWith('/rest/v1/tasks'))data=[{id:'fictional-task',title:'Read a chapter',kind:'one_off',effort:1,important:false,schedule_time:null,duration_min:15},...(uncertainCommitment?[{id:'unknown-task',title:'Tuition class',kind:'one_off',effort:1,important:false,schedule_time:'15:00',duration_min:null}]:[])];
     if(u.pathname.includes('/rpc/')){
       const action=u.pathname.split('/').at(-1);
       data={};
       if(action==='x_rewards_action'){
         const args=route.request().postDataJSON();assert.equal(args.expected_owner,user.id);
         let outcome='view';
         if(args.p_action==='gift'){
           giftAttempts++;
           if(failGift){failGift=false;return route.fulfill({json:{message:'Test gift failed'},headers,status:503});}
           outcome=giftClaimed?'already_claimed':'gift_claimed';
           if(!giftClaimed){giftClaimed=true;giftWrites++;}
         }
         data={owner_id:user.id,coins:giftClaimed?55:45,level:6,tasks:2,best_streak:1,gift_day:2,claimed_today:giftClaimed,
           room_open:true,owned:['lamp'],claimed:[],equipped:'lamp',star_jar_available:true,outcome};
       }
       if(action==='mark_prayer'||action==='unmark_prayer'){
         const args=route.request().postDataJSON();
         assert.equal(args.p_prayer,'asr');assert.equal(args.p_date,today);
         prayerWrites.push(action);prayerDone=action==='mark_prayer';data={ok:true,within_window:true};
       }
       if(action==='complete_occurrence'||action==='uncomplete_occurrence'){
        done=action==='complete_occurrence';changed.push(action);
       }
     }
     await route.fulfill({json:data,headers,status:200});
   });
   let aiCalls=0, aiPreflights=0, failAI=false;
   await ctx.route('http://127.0.0.1:11434/api/tags',async route=>{
     const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,OPTIONS','access-control-allow-private-network':'true'};
     if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});
     assert.equal(route.request().method(),'GET');assert.equal(route.request().postData(),null);aiPreflights++;
     return route.fulfill({status:200,headers,json:{models:[{name:'fixture-local-model',size:398000000}]}});
   });
   await ctx.route('http://127.0.0.1:11434/api/chat',async route=>{
     const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST,OPTIONS','access-control-allow-private-network':'true'};
     if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});
     aiCalls++;
     const body=route.request().postDataJSON();
     assert.equal(body.model,'fixture-local-model');
     assert.equal(body.messages.length,2,'Do not include saved memories or chat history');
     assert.equal(body.messages[1].content,'Today please help me prepare the slides for 20 minutes');
     if(failAI)return route.fulfill({status:503,json:{error:'offline'},headers});
     return route.fulfill({status:200,headers,json:{message:{content:JSON.stringify({
       kind:'draft',title:'Prepare the slides',durationMinutes:20,
     })}}});
   });
   const screen=route=>page.goto(route==='home'?site:site+'#/'+route);
   const verify=async(title,key,header=true)=>{
     await page.getByRole('heading',{name:title,exact:true}).waitFor();
     if(header) await page.getByTestId('blue-hour-screen-header').filter({hasText:title}).waitFor();
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,key+' must not overflow horizontally');
     // Inspect the final frame, not the intentionally translucent route transition.
     await page.clock.runFor(220);
     await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector('[data-testid="lifequest-route-stage"]')).opacity)>=.99);
     await page.screenshot({path:out+'/'+w+'x'+h+'-'+key+'.png'});
   };
   const chrome=button=>button.evaluate(node=>{
     const style=getComputedStyle(node);
     return [style.backgroundColor,style.borderBottomWidth,style.borderBottomColor,style.borderRadius];
   });
   const hasChrome=async(button,expected)=>{
     await button.waitFor();
     assert.deepEqual(await chrome(button),expected,(await button.textContent())+' should use Home button styling');
   };
   console.log(w+'px Blue Hour: Home and Agenda');
   await page.goto(site);
   const tile=await chrome(page.getByRole('button',{name:'Agenda',exact:true}));
   const primary=await chrome(page.getByRole('button',{name:'Add task',exact:true}));
   assert.deepEqual(tile,['rgb(57, 51, 82)','3px','rgb(25, 24, 43)','4px']);
   assert.deepEqual(primary,['rgb(129, 63, 72)','3px','rgb(25, 24, 43)','6px']);
   await page.getByRole('button',{name:'Agenda',exact:true}).tap({timeout:15000});
   await page.waitForURL(/#\/agenda$/);
   const agenda=page.getByTestId('agenda-blue-hour-review');
   await agenda.waitFor();
   const task=agenda.getByRole('checkbox',{name:/Read a chapter/});
   await task.waitFor();
   await hasChrome(agenda.getByRole('tab',{name:'Study',exact:true}),tile);
   await hasChrome(agenda.getByRole('button',{name:'Add task',exact:true}),primary);
   const actions=agenda.getByRole('button',{name:'Actions for Read a chapter',exact:true});
   await hasChrome(actions,tile);
   assert.equal(await agenda.getByRole('button',{name:'Edit Read a chapter',exact:true}).count(),0);
   await actions.tap();
   await hasChrome(agenda.getByRole('button',{name:'Edit Read a chapter',exact:true}),tile);
   await actions.tap();
   const add=await agenda.getByRole('button',{name:'Add task',exact:true}).boundingBox();
   assert(add && add.height>=44 && add.y+add.height<=h,'Add task remains visible');
   await task.tap();
   await page.getByText('1 of 1 done',{exact:true}).waitFor();
   const fill=agenda.getByTestId('agenda-progress-fill');
   await page.waitForFunction(()=>document.querySelector('[data-testid="agenda-progress-fill"]')?.style.width==='100%');
   await task.tap();
   await page.getByText('0 of 1 done',{exact:true}).waitFor();
   await page.waitForFunction(()=>document.querySelector('[data-testid="agenda-progress-fill"]')?.style.width==='0%');
   assert.equal(await fill.count(),1);
   assert.deepEqual(changed,['complete_occurrence','uncomplete_occurrence']);
   await page.getByRole('tab',{name:'Coming up',exact:true}).tap();
   await page.getByRole('heading',{name:'Nothing coming up',exact:true}).waitFor();
   await page.getByRole('tab',{name:'Study',exact:true}).tap();
   await page.getByRole('heading',{name:'Study sessions',exact:true}).waitFor();
   await page.getByRole('tab',{name:'Timeline',exact:true}).tap();
   const timeline=page.getByTestId('agenda-timeline');
   const studyCheck=timeline.getByRole('checkbox',{name:'Complete study: Arrays',exact:true});
   await studyCheck.waitFor();
   // A realistic local write error must not change the visible record or
   // silently strand the control. Simulate a single device-storage failure.
   await page.evaluate(()=>{
     const original=Storage.prototype.setItem;
     Storage.prototype.setItem=function(key,value){
       if(key.startsWith('@lifequest/project-cards/v1/')){
         Storage.prototype.setItem=original;
         throw new DOMException('QA write failure','QuotaExceededError');
       }
       return original.call(this,key,value);
     };
   });
   await studyCheck.tap();
   await timeline.getByText(/Could not save/).waitFor();
   assert.equal(await studyCheck.getAttribute('aria-checked'),'false');
   const reloadPlans=timeline.getByRole('button',{name:'Reload study plans',exact:true});
   await reloadPlans.tap();
   await timeline.getByText(/Could not save/).waitFor({state:'hidden'});
   await studyCheck.tap();
   const undoStudy=timeline.getByRole('checkbox',{name:'Undo study: Arrays',exact:true});
   await undoStudy.waitFor();
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('@lifequest/project-cards/v1/00000000-0000-4000-8000-000000000001'))[0].studyPlan.sessions[0].complete),true);
   await undoStudy.tap();await studyCheck.waitFor();
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('@lifequest/project-cards/v1/00000000-0000-4000-8000-000000000001'))[0].studyPlan.sessions[0].complete),false);
   await timeline.getByRole('button',{name:/Open Arrays/}).tap();
   await page.getByRole('button',{name:'All study sessions',exact:true}).waitFor();
   await page.getByRole('checkbox',{name:'Studied: Arrays',exact:true}).waitFor();
   await page.getByRole('tab',{name:'Timeline',exact:true}).tap();
   await timeline.getByRole('button',{name:/Open Practice exam/}).tap();
   await page.waitForURL(/#\/cards$/);
   await page.getByRole('heading',{name:'Practice exam',exact:true}).waitFor();
   await page.getByRole('button',{name:'Show all cards',exact:true}).waitFor();
   await page.getByRole('button',{name:'Back to Timeline',exact:true}).tap();
   await page.waitForURL(/#\/agenda$/);
   await timeline.waitFor();
   await page.getByRole('tab',{name:'Today',exact:true}).tap();
   await task.waitFor();
   await page.reload();
   await agenda.waitFor();
   await task.waitFor();
   await page.screenshot({path:out+'/'+w+'x'+h+'-agenda.png'});
   await agenda.getByRole('button',{name:/Home/}).tap();
   await page.getByRole('button',{name:'Agenda',exact:true}).waitFor();
   assert.equal(await agenda.count(),0,'Home did not adopt Agenda appearance');
   const homeBody=page.getByTestId('home-content'),homeDock=page.getByTestId('home-primary-dock');
   const shortcut=page.getByRole('button',{name:'Home shortcuts',exact:true});
   const homeWindow=page.getByTestId('home-saved-window');
   await homeWindow.getByText('Next saved window',{exact:true}).waitFor();
   await page.clock.runFor(220);
   await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector('[data-testid="lifequest-route-stage"]')).opacity)>=.99);
   const dockBefore=await homeDock.boundingBox();
   await page.screenshot({path:out+'/'+w+'x'+h+'-home.png'});
   const hit=async(target,scroll)=>{
     const box=await target.boundingBox(),region=scroll?await homeBody.boundingBox():await homeDock.boundingBox();
     assert(box&&region&&box.width>=44&&box.height>=44&&box.y>=region.y-1&&box.y+box.height<=region.y+region.height+1,'Target fits its actual visible region');
     assert(await target.evaluate(el=>{const r=el.getBoundingClientRect(),top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return top===el||el.contains(top);}), 'Target is not clipped or covered');
   };
   await hit(shortcut,true);
   if(w===430){await shortcut.focus();await page.keyboard.press('Enter');await page.getByRole('button',{name:'Cards',exact:true}).waitFor();await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Cards');}
   else await shortcut.tap();
   await page.clock.runFor(200);
   const cards=page.getByRole('button',{name:'Cards',exact:true});
   await hit(cards,true); // The jump must actually expose the destination.
   for(const label of ['Achievements','Help']){
     const target=page.getByRole('button',{name:label,exact:true});
     await target.scrollIntoViewIfNeeded();await hit(target,true);await target.tap({trial:true});
   }
   await hit(page.getByRole('button',{name:'Add task',exact:true}),false);
   assert.deepEqual(await homeDock.boundingBox(),dockBefore,'Dock stays fixed while using shortcuts with a saved study window');
   await page.screenshot({path:out+'/'+w+'x'+h+'-home-shortcuts.png'});
   await page.getByRole('button',{name:'Settings',exact:true}).tap();
   await page.getByText('Profile & Settings',{exact:true}).waitFor();
   await page.waitForFunction(()=>[...document.querySelectorAll('input')]
     .some(input=>input.placeholder==='Your name'&&input.getBoundingClientRect().top<innerHeight*.6));
   await hasChrome(page.getByRole('button',{name:'Close settings',exact:true}),tile);
   console.log(w+'px Blue Hour: Settings and exact preference save');
   const cleanDoneButton=page.getByRole('button',{name:'Done',exact:true});
   // Clean Settings has an honest Done action, not a pretend save. It uses
   // the secondary Home colour with the fixed Settings dock geometry.
   await hasChrome(cleanDoneButton,[...tile.slice(0,3),primary[3]]);
   const doneTile=await cleanDoneButton.boundingBox();
   assert(doneTile && doneTile.height>=44 && doneTile.y+doneTile.height<=h,'Done stays in the viewport');
   assert.equal(await page.getByRole('button',{name:'Save changes',exact:true}).count(),0);
   assert.equal(writes.length,0);
   const start=page.getByRole('textbox',{name:'Quiet hours start'});
   const end=page.getByRole('textbox',{name:'Quiet hours end'});
   const modal=page.getByText('Profile & Settings',{exact:true});
   const save=page.getByRole('button',{name:'Save changes',exact:true});
   await page.getByPlaceholder('Your name').fill('Nora QA');
   await hasChrome(save,primary);
   const saveTile=await save.boundingBox();
   assert(saveTile && saveTile.height>=44 && saveTile.y+saveTile.height<=h,'Save stays in the viewport after an actual edit');
   assert.equal(await cleanDoneButton.count(),0);
   await page.getByRole('radio',{name:'Female',exact:true}).tap();
   await openSettingsSection(page,'reminders');await page.getByRole('radio',{name:'Direct',exact:true}).tap();
   await openSettingsSection(page,'calendar');await page.getByLabel('Daily Prayer Tracker',{exact:true}).tap();
   await openSettingsSection(page,'reminders');await page.getByLabel('X reminders',{exact:true}).tap();
   await start.fill('22:15');
   await save.tap();
   await page.getByText(/Set both quiet-hours/).waitFor();
   assert.equal(writes.length,0,'Partial quiet hours must not save');
   await end.fill('07:30');
   await save.tap();
   await page.getByRole('dialog').getByText('Test save failed',{exact:true}).waitFor();
   assert.equal(await start.inputValue(),'22:15','Failed save keeps edits');
   await save.tap();
   await modal.waitFor({state:'hidden'});
   assert.deepEqual(writes.at(-1),{display_name:'Nora QA',gender:'female',prayer_location:{enabled:false,method:1,school:1},
     intensity:3,nags_enabled:true,quiet_hours_start:'22:15:00',quiet_hours_end:'07:30:00'}); // Untouched morning/evening preferences must not be written.
   await page.getByText('Nora QA',{exact:true}).waitFor();
   assert.equal(await page.getByText('PRAYERS',{exact:true}).count(),0,'Prayer strip hides on Home after saving');
   await page.reload();
   await page.getByRole('button',{name:'Settings',exact:true}).tap();
   await openSettingsSection(page,'reminders');await start.waitFor();
   assert.equal(await start.inputValue(),'22:15');
   assert.equal(await end.inputValue(),'07:30');
   await openSettingsSection(page,'calendar');assert.equal(await page.getByLabel('Daily Prayer Tracker',{exact:true}).isChecked(),false);
   await openSettingsSection(page,'reminders');assert.equal(await page.getByLabel('X reminders',{exact:true}).isChecked(),true);
   const dialogBounds=await page.getByRole('dialog').boundingBox();
   const endBounds=await end.boundingBox();
   assert(dialogBounds && endBounds && endBounds.x+endBounds.width<=dialogBounds.x+dialogBounds.width,
     'Quiet hours controls fit inside Settings');
   await page.screenshot({path:out+'/'+w+'x'+h+'-settings.png',animations:'disabled'});
   await page.getByRole('button',{name:'Close settings',exact:true}).tap();
   await page.getByText('Profile & Settings',{exact:true}).waitFor({state:'hidden'});
   uncertainCommitment=true;
   await screen('agenda');await page.reload();await page.getByRole('checkbox',{name:/Tuition class/}).waitFor();
   await page.getByRole('button',{name:'Plan or rest',exact:false}).tap();
   await page.getByRole('button',{name:'Suggest work for 25 minutes',exact:true}).tap();
   await page.getByText('I don’t know how long Tuition class lasts. I won’t fill that gap.',{exact:true}).waitFor();
   await screen('chat');await page.getByRole('button',{name:'I have 25 minutes free',exact:true}).tap();
   await page.getByRole('button',{name:'Suggest a task',exact:true}).tap();
   await page.getByText('I don’t know when “Tuition class” ends. I won’t squeeze anything else in.',{exact:true}).waitFor();
   uncertainCommitment=false;
   await screen('agenda');await page.reload();await page.getByRole('checkbox',{name:/Read a chapter/}).waitFor();
   assert.equal(await page.getByRole('checkbox',{name:/Tuition class/}).count(),0);
   await screen('chat');await page.getByRole('button',{name:'I have 25 minutes free',exact:true}).tap();
   await page.getByRole('button',{name:'Suggest a task',exact:true}).tap();
   await page.getByText('Nothing fits around your scheduled tasks and timed study sessions. You can leave that time free.',{exact:true}).waitFor();
   assert.deepEqual(changed,['complete_occurrence','uncomplete_occurrence'],'An advisory chat suggestion must not change tasks');
   const composerInput=page.getByRole('textbox',{name:'Message X',exact:true});
   await composerInput.fill('I have 25 minutes free');
   await page.getByRole('button',{name:'Send message',exact:true}).tap();
   await page.getByRole('button',{name:'Rest',exact:true}).tap();
   await page.getByText(/rest/i).first().waitFor();
   const sendTyped=async text=>{await composerInput.fill(text);await page.getByRole('button',{name:'Send message',exact:true}).tap();};
   await sendTyped('Hey X');await page.getByText('Hey.',{exact:true}).waitFor();
   await sendTyped('Hey X');await page.getByText('Oh, hi.',{exact:true}).waitFor();
   await sendTyped('What’s left today?');await page.getByText(/0 done, 1 left\. Here’s what’s on your task list:/).waitFor();
   await sendTyped('I’m exhausted');await page.getByText('You sound wiped out. Don’t add more work right now.',{exact:true}).waitFor();
   await sendTyped('I have 25 minutes free');
   await sendTyped('yes');await page.getByText('Rest, a task suggestion, or leave the time open? Your choice.',{exact:true}).waitFor();
   await sendTyped('rest');await page.getByRole('button',{name:'Rest',exact:true}).waitFor({state:'hidden'});
   await sendTyped('I have 25 minutes free');
   await sendTyped('one small thing please');
   await page.getByRole('button',{name:'Suggest a task',exact:true}).waitFor({state:'hidden'});
   assert.deepEqual(changed,['complete_occurrence','uncomplete_occurrence'],'Chat answers never silently change tasks');
   assert.equal(aiCalls,0,'Rule-based chat never invokes local AI');assert.equal(aiPreflights,0,'No local metadata request before approval');
   const localAIAvailable=await page.getByText('Rules · Local AI optional',{exact:true}).count();
   if(process.env.LIFEQUEST_EXPECT_LOCAL_AI==='1')assert.equal(localAIAvailable,1,'Configured AI option must be visible');
   if(localAIAvailable){
     const requestAI=async()=>{
       await composerInput.fill('Today please help me prepare the slides for 20 minutes');
       await page.getByRole('button',{name:'Send message',exact:true}).tap();
       await page.getByRole('button',{name:'Ask local AI',exact:true}).waitFor();
     };
     await requestAI();
     assert.equal(aiCalls,0,'Unrecognised message is not sent automatically');
     await page.getByRole('button',{name:'Stay rule-based',exact:true}).tap();
     assert.equal(aiCalls,0);
     await requestAI();
     await page.getByRole('button',{name:'Ask local AI',exact:true}).tap();
     const draft=page.getByRole('textbox',{name:'Draft task title',exact:true});
     await draft.waitFor();
     assert.equal(await draft.inputValue(),'Prepare the slides');
     await page.getByRole('button',{name:'Discard draft',exact:true}).tap();
     assert.equal(aiCalls,1);assert.equal(aiPreflights,1);
     failAI=true;
     await requestAI();
     await page.getByRole('button',{name:'Ask local AI',exact:true}).tap();
     await page.getByText(/The local AI could not respond/).waitFor();
     assert.equal(aiCalls,2);assert.equal(aiPreflights,2);
     assert.equal(await draft.count(),0);
     assert.deepEqual(changed,['complete_occurrence','uncomplete_occurrence'],'AI and discard cannot alter tasks');
   }
   console.log(w+'px Blue Hour: Chat and memory');
   await verify('Chat with X','chat');
   const send=page.getByRole('button',{name:'Send message',exact:true});
   assert.equal(await send.isEnabled(),false);await hasChrome(send,['rgb(233, 225, 239)','3px','rgb(197, 185, 208)','6px']);
   await composerInput.fill('Unsent styling check');assert.equal(await send.isEnabled(),true);await hasChrome(send,primary);await composerInput.fill('');assert.equal(await send.isEnabled(),false);
   const composer=await send.boundingBox();
   assert(composer&&composer.height>=44&&composer.y+composer.height<=h,'Chat composer stays on screen');
   await page.getByRole('button',{name:'X’s memory',exact:true}).tap();
   await verify('X’s memory','memory');
   await hasChrome(page.getByRole('button',{name:'Add memory',exact:true}),primary);
   await hasChrome(page.getByRole('button',{name:'Check cloud memory',exact:true}),['rgb(224, 234, 241)','3px','rgb(49, 78, 102)','4px']);
   const memoryAction=name=>page.getByRole('button',{name,exact:true});
   const enterChat=async text=>{
     await composerInput.fill(text);
     await memoryAction('Send message').tap();
   };
   const note='I prefer a quiet start before study.';
   const switchConsent=page.getByRole('switch',{name:'Let X use this in chat',exact:true});
   const sharedText=page.getByText('From your saved notes: '+note,{exact:true});
   await memoryAction('Chat').tap();
   await enterChat('Remember for rest: '+note);
   await page.getByRole('heading',{name:'X’s memory',exact:true}).waitFor();
   assert.equal(await page.getByRole('textbox',{name:'Memory note',exact:true}).inputValue(),note);
   assert.equal(await switchConsent.isChecked(),false);assert((await switchConsent.boundingBox()).height>=44,'Memory consent has a full accessible touch target');
   await memoryAction('Save memory').tap();
   await page.getByText('Not used in chat',{exact:true}).waitFor();
   await memoryAction('Chat').tap();
   await enterChat('What do you remember about my rest?');
   await page.getByText('No current notes are enabled for chat in that selection.',{exact:true}).waitFor();
   assert.equal(await sharedText.count(),0,'Private note must stay out of chat');
   await memoryAction('X’s memory').tap();
   await memoryAction('Edit memory').tap();
   await switchConsent.tap();
   await memoryAction('Save memory').tap();
   await page.getByText('Can be used in chat',{exact:true}).waitFor();
   await memoryAction('Chat').tap();
   await enterChat('What do you remember about my rest?');
   await sharedText.waitFor();
   await memoryAction('X’s memory').tap();
   await memoryAction('Forget memory').tap();
   await memoryAction('Confirm forget').tap();
   await page.getByText('No saved memories yet.',{exact:true}).waitFor();
   await memoryAction('Chat').tap();
   await page.getByText('This reply used a note that is no longer available to chat.',{exact:true}).waitFor();
   assert.equal(await sharedText.count(),0,'Forgetting must remove previously recalled text from chat');
   console.log(w+'px Blue Hour: Medication, planner and cards');
   await screen('medications');await verify('Medication & supplements','medications');
   await page.getByText('Device alerts are available in the installed Android or iOS app.',{exact:true}).waitFor();
   const medKey='@lifequest/medications/v1/'+user.id;
   await page.getByRole('button',{name:'Add reminder',exact:true}).tap();
   await page.getByRole('textbox',{name:'Medication name',exact:true}).fill('Iron syrup');
   await page.getByRole('textbox',{name:'Dose as written',exact:true}).fill('5');
   await page.getByRole('textbox',{name:'Dose unit',exact:true}).fill('mL');
   await page.getByRole('button',{name:'Reminder timezone and optional notes',exact:true}).tap();
   await page.getByRole('textbox',{name:'Saved instructions',exact:true}).fill('Use the saved label instructions.');
   await page.getByRole('textbox',{name:'Medication reminder time',exact:true}).fill('09:00, 21:00');
   await page.getByRole('textbox',{name:'Medication instruction source',exact:true}).fill('Prescription label');
   await page.getByRole('button',{name:'Save reminder',exact:true}).tap();
   await page.getByRole('heading',{name:'Iron syrup',exact:true}).waitFor();
   await page.getByText('09:00 · no entry',{exact:true}).waitFor();
   await page.getByText('21:00 · no entry',{exact:true}).waitFor();
   await page.getByRole('button',{name:'Not sure: Iron syrup at 09:00',exact:true}).tap();
   await page.getByText('09:00 · Not sure',{exact:true}).waitFor();
   await page.getByRole('button',{name:'Taken: Iron syrup at 09:00',exact:true}).tap();
   await page.getByText('09:00 · Taken · corrected',{exact:true}).waitFor();
   await page.getByRole('tab',{name:'Correction history',exact:true}).tap();
   await page.getByText('Iron syrup · Taken · correction',{exact:true}).waitFor();
   const savedMedication=await page.evaluate(key=>localStorage.getItem(key),medKey);
   assert(savedMedication&&JSON.parse(savedMedication).records.length===2,'Not-sure and correction history persist');
   assert.equal(JSON.parse(savedMedication).records[0].scheduledTime,'09:00','Each medication outcome keeps its exact scheduled time');
   await page.getByRole('tab',{name:'Today’s reminders',exact:true}).tap();await page.getByText('21:00 · no entry',{exact:true}).waitFor();
   const otherMedicationKey=medKey.replace(user.id,'another-account');
   assert.equal(await page.evaluate(key=>localStorage.getItem(key),otherMedicationKey),null,'Medication storage is account-scoped');
   await page.reload();
   await page.getByRole('heading',{name:'Iron syrup',exact:true}).waitFor();
   await page.getByText('09:00 · Taken · corrected',{exact:true}).waitFor();
   await page.evaluate(key=>localStorage.setItem(key,'{broken'),medKey);
   await page.reload();
   await page.getByText('Could not open saved medication records. Nothing was overwritten.',{exact:true}).waitFor();
   assert.equal(await page.evaluate(key=>localStorage.getItem(key),medKey),'{broken','Unreadable private bytes are preserved');
   await page.evaluate(([key,value])=>localStorage.setItem(key,value),[medKey,savedMedication]);
   await page.getByRole('button',{name:'Retry records',exact:true}).tap();
   await page.getByRole('heading',{name:'Iron syrup',exact:true}).waitFor();
   // Simulate a historical entry for the same reminder, not the current day.
   const yesterday='2026-12-09';
   const dated=JSON.parse(savedMedication);
   dated.reminders[0].startDate=yesterday;
   dated.records.push({id:'old-evening',reminderId:dated.reminders[0].id,scheduledDate:yesterday,
     scheduledTime:'21:00',outcome:'not_sure',recordedAt:yesterday+'T16:05:00Z',correctionOf:null});
   await page.evaluate(([key,value])=>localStorage.setItem(key,JSON.stringify(value)),[medKey,dated]);
   await page.reload();
   await page.getByRole('tab',{name:'Correction history',exact:true}).tap();
   await page.getByRole('button',{name:'Review Iron syrup on '+yesterday+' at 21:00',exact:true}).tap();
   await page.getByText('21:00 · '+yesterday,{exact:true}).waitFor();
   assert.equal(await page.getByRole('button',{name:'Taken: Iron syrup at 09:00',exact:true}).count(),0);
   assert.equal(await page.getByRole('button',{name:'Snoozed: Iron syrup at 21:00',exact:true}).count(),0);
   await page.getByRole('button',{name:'Skipped: Iron syrup at 21:00',exact:true}).tap();
   await page.getByText('21:00 · Skipped · corrected',{exact:true}).waitFor();
   const corrected=JSON.parse(await page.evaluate(key=>localStorage.getItem(key),medKey));
   assert.equal(corrected.records.at(-1).scheduledDate,yesterday);
   assert.equal(corrected.records.at(-1).correctionOf,'old-evening');
   assert.equal(corrected.records.filter(r=>r.scheduledDate===today&&r.scheduledTime==='21:00').length,0);
   await page.getByRole('button',{name:'Show today’s reminders',exact:true}).tap();
   await page.getByText('21:00 · no entry',{exact:true}).waitFor();
   await page.getByRole('tab',{name:'Saved schedules',exact:true}).tap();
   await page.getByRole('button',{name:'Pause reminder: Iron syrup',exact:true}).tap();
   await page.getByText('Iron syrup · Paused',{exact:true}).waitFor();
   await page.getByRole('tab',{name:'Today’s reminders',exact:true}).tap();
   assert.equal(await page.getByRole('button',{name:'Taken: Iron syrup at 09:00',exact:true}).count(),0);
   await page.reload();await page.getByRole('tab',{name:'Saved schedules',exact:true}).tap();
   await page.getByRole('button',{name:'Resume reminder: Iron syrup',exact:true}).tap();
   await page.getByRole('tab',{name:'Today’s reminders',exact:true}).tap();
   await page.getByText('09:00 · Taken · corrected',{exact:true}).waitFor();
   const resumed=JSON.parse(await page.evaluate(key=>localStorage.getItem(key),medKey));
   assert.deepEqual(resumed.records,corrected.records,'Pause/resume cannot erase dose history');
   assert.equal(resumed.reminders[0].active,true);
   resumed.reminders.push({...resumed.reminders[0],id:'future-med',name:'Fictional future item',startDate:'2026-12-11',times:['12:00']});
   resumed.reminders.push({...resumed.reminders[0],id:'ended-med',name:'Fictional ended item',startDate:'2026-12-08',endDate:'2026-12-09'});
   await page.evaluate(([key,value])=>localStorage.setItem(key,JSON.stringify(value)),[medKey,resumed]);
   await page.reload();
   await page.getByRole('tab',{name:'Saved schedules',exact:true}).tap();await page.getByText('Fictional future item · Scheduled',{exact:true}).waitFor();
   await page.getByText('Fictional ended item · Ended',{exact:true}).waitFor();
   assert.equal(await page.getByRole('button',{name:'Resume reminder: Fictional ended item',exact:true}).count(),0);
   await page.getByRole('tab',{name:'Today’s reminders',exact:true}).tap();
   assert.equal(await page.getByRole('button',{name:'Taken: Fictional future item at 12:00',exact:true}).count(),0);
   await page.getByRole('tab',{name:'Saved schedules',exact:true}).tap();
   await page.getByRole('button',{name:'Pause reminder: Fictional future item',exact:true}).tap();
   await page.getByText('Fictional future item · Paused',{exact:true}).waitFor();
   await page.getByRole('button',{name:'Resume reminder: Fictional future item',exact:true}).tap();
   await page.getByText('Fictional future item · Scheduled',{exact:true}).waitFor();
   await page.screenshot({path:out+'/'+w+'x'+h+'-medications.png'});
   assert.deepEqual(changed,['complete_occurrence','uncomplete_occurrence'],'Medication records must not mutate tasks or rewards');
   await screen('cards');await page.getByText('Practice exam',{exact:true}).waitFor();await verify('Project cards','cards');
   await hasChrome(page.getByRole('button',{name:'Open Agenda',exact:true}),['rgb(224, 234, 241)','3px','rgb(49, 78, 102)','4px']);
   await hasChrome(page.getByRole('button',{name:'New card',exact:true}),primary);
   await screen('promises');await verify('Promises','promises');
   await openPromiseView(page,'new');await page.getByRole('button',{name:'Open app-use promise',exact:true}).tap();
   await page.getByRole('heading',{name:'App-use promise',exact:true}).waitFor();
   await page.getByText('Android 15 or newer required',{exact:true}).waitFor();
   assert.equal(await page.getByRole('button',{name:'Open Android Usage Access',exact:true}).count(),0);
   assert.equal(await page.getByRole('button',{name:'Check selected app activity',exact:true}).count(),0);
   await page.getByRole('button',{name:'Promises',exact:true}).tap();
   await page.getByRole('heading',{name:'Promises',exact:true}).waitFor();
   console.log(w+'px Blue Hour: Help, Shop, gifts, room and reload');
   await screen('help');await verify('Help','help');
   await screen('shop');await verify('Shop','shop');
   await page.getByTestId('shop-catalog-grid').getByText('Equipped',{exact:true}).waitFor();
   await page.getByTestId('wardrobe-catalog-grid').getByText('Wearing',{exact:true}).waitFor();
   const plant=page.getByRole('button',{name:'Preview Desk plant',exact:true});
   await hasChrome(plant,primary);
   await plant.tap();
   await hasChrome(page.getByRole('button',{name:'Confirm purchase',exact:true}),primary);
   await page.getByRole('button',{name:'Cancel purchase',exact:true}).tap();
   const reduced=w===360;
   await page.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'});
   await screen('gift');await verify('Daily gift','gifts');
   if(reduced){
     assert.equal(await page.getByTestId('lifequest-route-stage').evaluate(node=>getComputedStyle(node).transform),'none');
   }
   const open=page.getByRole('button',{name:/Open gift/});
   await hasChrome(open,primary);
   await page.getByTestId('gift-letter-sealed').waitFor();
   await page.getByText('For Nora QA',{exact:true}).waitFor();
   assert.equal(await page.getByTestId('daily-gift-trail').getByLabel(/^Gift \d: /).count(),7);
   await page.getByLabel('Gift 2: 10 Coins, Ready',{exact:true}).waitFor();
   const giftTap=await open.boundingBox();
   assert(giftTap && giftTap.height>=44 && giftTap.y+giftTap.height<=h,'Claim fits on one phone viewport');
   await page.screenshot({path:out+'/'+w+'x'+h+'-gift-ready.png'});
   await page.evaluate(()=>{
     window.giftFrames=[];
     const capture=()=>{
       const frame=document.querySelector('[data-testid="gift-letter-lift"],[data-testid="gift-letter-open"]')?.dataset.testid;
       if(frame && window.giftFrames.at(-1)!==frame) window.giftFrames.push(frame);
     };
     new MutationObserver(capture).observe(document.body,{attributes:true,childList:true,subtree:true,attributeFilter:['data-testid']});
   });
   await open.tap();
   if(w===360){
     await page.getByText(/Rewards couldn’t load or save/).waitFor();
     assert.equal(await open.isDisabled(),true,'Ambiguous error must be checked before retrying a claim');
     assert.equal(await page.getByTestId('gift-letter-open').count(),0,'No optimistic opening on error');
     assert.equal(await page.getByTestId('confirmed-reward-glint').count(),0,'No celebration on error');
     await page.getByRole('button',{name:'Try again',exact:true}).tap();
     await page.getByText(/Rewards couldn’t load or save/).waitFor({state:'hidden'});
     await open.tap();
   }
   await page.getByText(/Today’s gift is collected/).waitFor();
   const glint=page.getByTestId('confirmed-reward-glint');
   await glint.waitFor();
   assert.equal(await glint.getByTestId('reward-glint-particle').count(),reduced?0:3);
   await page.getByTestId('gift-letter-open').waitFor();
   assert.deepEqual(await page.evaluate(()=>window.giftFrames),reduced?['gift-letter-open']:['gift-letter-lift','gift-letter-open']);
   await page.getByTestId('gift-letter-open').getByText('+10 Coins',{exact:true}).waitFor();
   await page.getByText('55 Coins · Lv. 6',{exact:true}).waitFor();
   await page.screenshot({path:out+'/'+w+'x'+h+'-gift-confirmed.png'});
   assert.equal(giftWrites,1);
   assert.equal(giftAttempts,w===360?2:1);
   assert.equal(await open.count(),0);
   await page.getByTestId('gift-letter-open').waitFor();
   await page.getByLabel('Gift 2: 10 Coins, Collected',{exact:true}).waitFor();
   await page.reload();
   await page.getByTestId('gift-letter-open').waitFor();
   assert.equal(await open.count(),0,'Reload does not offer a second claim');
   assert.equal(await page.getByTestId('confirmed-reward-glint').count(),0,'Reload does not replay celebration');
   await screen('achievements');await verify('Achievements','achievements');
   await page.getByText('First steps',{exact:true}).waitFor();
   assert.equal(await page.getByText('Today’s gift is yours.',{exact:true}).count(),0,'gift notice must not leak into Achievements');
   await screen('room');await verify('X’s room','room',false);
   await hasChrome(page.getByRole('button',{name:'Cupboard ›',exact:true}),tile);
   await hasChrome(page.getByRole('button',{name:'More room actions',exact:true}),tile);
   // A deliberately different device timezone must not change the times
   // saved for the account. Timeline navigation is read-only; the actual
   // Home prayer control goes through the same existing mark/unmark RPCs.
   if(w===430)assert.equal(await page.evaluate(()=>Intl.DateTimeFormat().resolvedOptions().timeZone),'UTC');
   prayerScenario=true;
   profile={...profile,prayer_location:{enabled:true,lat:0,lng:0,method:1,school:1}};
   await screen('agenda');await page.reload();
   await page.getByRole('tab',{name:'Timeline',exact:true}).tap();
   const prayerTimeline=page.getByTestId('agenda-timeline');
   const asr=prayerTimeline.getByRole('button',{name:/Open Asr/});
   await asr.getByText('15:45',{exact:true}).waitFor();
   assert.equal(await prayerTimeline.getByRole('checkbox',{name:/Asr/}).count(),0);
   await page.getByText('Some plans are still loading or unavailable. This is not the complete timeline yet.',{exact:true}).waitFor({state:'hidden'});
   // The card appears while the tab is still loading / its entry transition moves.
   // Test the actual tap once both readiness and the animated target are settled.
   await page.waitForFunction(()=>{const panel=document.querySelector('[data-testid="agenda-panel-motion"]');return panel&&Number(getComputedStyle(panel).opacity)>=.999;});
   await asr.tap();
   try{await page.getByTestId('selected-prayer-window').waitFor();}catch(error){await page.screenshot({path:out+'/prayer-route-failure-'+w+'.png'});console.error('Prayer route after tap',page.url(),(await page.locator('body').innerText()).slice(0,800));throw error;}
   assert.equal(await page.getByTestId('selected-prayer-window').textContent(),'Asr · 15:45–18:00');
   const selected=page.getByTestId('selected-prayer-chip');
   await selected.getByText('15:45',{exact:true}).waitFor();
   assert.deepEqual(prayerWrites,[]);
   await selected.tap();
   await selected.getByText('✓',{exact:true}).waitFor();
   await selected.tap();
   await selected.getByText('Due',{exact:true}).waitFor();
   assert.deepEqual(prayerWrites,['mark_prayer','unmark_prayer']);
   await page.getByRole('button',{name:'Agenda',exact:true}).tap();
   await prayerTimeline.getByRole('button',{name:/Open Asr/}).waitFor();
   assert.deepEqual(errors,[]);
   console.log(w+'x'+h+' signed-in Blue Hour routes, Agenda toggle/undo/reload, Settings, timed study protection, memory consent/forget, gift and reduced motion passed');
  } finally {await ctx.close();}
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
