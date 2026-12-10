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
  const ctx=await browser.newContext({viewport:{width:w,height:h},timezoneId:'Asia/Karachi',locale:'en-GB',isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'});
  try{
   const page=await ctx.newPage();
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   const today='2026-12-10', user={id:'00000000-0000-4000-8000-000000000001',aud:'authenticated',role:'authenticated',email:'agenda-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
   let done=false,giftClaimed=false; let giftWrites=0; const changed=[];
   let profile={display_name:'Nora',gender:'unset',timezone:'Asia/Karachi',onboarded_at:today+'T00:00:00Z',
     prayer_location:{enabled:true,method:3,school:0},intensity:2,quiet_hours_start:null,quiet_hours_end:null,nags_enabled:false};
   const settingsWrites=[];
   let failedSave=false;
   const fixture={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
   await page.clock.install({time:new Date(today+'T16:00:00+05:00')});
   await page.addInitScript(session=>{
     if(location.hostname!=='127.0.0.1') return;
     localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session));
     localStorage.setItem('@lifequest/project-cards/v1/'+session.user.id,JSON.stringify([{
       id:'sample-card',title:'Practice exam',kind:'exam',dueDate:'2027-01-29',nextStep:'Review arrays',
       progress:[],studyPlan:{targetMinutes:30,sessions:[]},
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
         settingsWrites.push(route.request().postDataJSON());
         if(!failedSave){
           failedSave=true;
           return route.fulfill({json:{message:'Temporary save failure'},headers,status:503});
         }
         profile={...profile,...settingsWrites.at(-1)};
         return route.fulfill({json:{user_id:user.id},headers,status:200});
       }
       data=profile;
     }
     if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
     if(u.pathname.endsWith('/rest/v1/task_occurrences') && u.searchParams.get('occurrence_date')?.startsWith('eq.'))data=[{id:'fictional-occurrence',task_id:'fictional-task',occurrence_date:today,status:done?'done':'pending',xp_awarded:0,coins_awarded:0,scheduled_at:null}];
     if(u.pathname.endsWith('/rest/v1/tasks'))data=[{id:'fictional-task',title:'Read a chapter',kind:'one_off',effort:1,important:false,schedule_time:null,duration_min:15}];
     if(u.pathname.includes('/rpc/')){
       const action=u.pathname.split('/').at(-1);
       data={};
       if(action==='x_rewards_action'){
         const args=route.request().postDataJSON();
         if(args.p_action==='gift'&&!giftClaimed){giftClaimed=true;giftWrites++;}
         data={coins:giftClaimed?55:45,level:6,tasks:2,best_streak:1,gift_day:2,claimed_today:giftClaimed,
           room_open:true,owned:['lamp'],claimed:[],equipped:'lamp',star_jar_available:true,outcome:args.p_action==='gift'?'gift_claimed':'view'};
       }
       if(action==='complete_occurrence'||action==='uncomplete_occurrence'){
        done=action==='complete_occurrence';changed.push(action);
       }
     }
     await route.fulfill({json:data,headers,status:200});
   });
   const screen=route=>page.goto(route==='home'?site:site+'#/'+route);
   const verify=async(title,key,header=true)=>{
     await page.getByRole('heading',{name:title,exact:true}).waitFor();
     if(header) await page.getByTestId('blue-hour-screen-header').filter({hasText:title}).waitFor();
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,key+' must not overflow horizontally');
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
   await page.goto(site);
   const tile=await chrome(page.getByRole('button',{name:'Agenda',exact:true}));
   const primary=await chrome(page.getByRole('button',{name:'Add task',exact:true}));
   assert.deepEqual(tile,['rgb(57, 51, 82)','3px','rgb(25, 24, 43)','4px']);
   assert.deepEqual(primary,['rgb(129, 63, 72)','3px','rgb(25, 24, 43)','6px']);
   await page.getByRole('button',{name:'Agenda',exact:true}).tap({timeout:15000});
   await page.waitForURL(/#\/agenda$/);
   if (w===430) {
     assert.deepEqual(await page.getByTestId('blue-hour-route-content').evaluate(node=>{
       const style=getComputedStyle(node);
       return [style.opacity,new DOMMatrix(style.transform).m42];
     }),['1',0],'Reduced motion skips the route entrance');
   }
   const agenda=page.getByTestId('agenda-blue-hour-review');
   await agenda.waitFor();
   const task=agenda.getByRole('checkbox',{name:/Read a chapter/});
   await task.waitFor();
   await hasChrome(agenda.getByRole('tab',{name:'Study',exact:true}),tile);
   await hasChrome(agenda.getByRole('button',{name:'Add task',exact:true}),primary);
   await hasChrome(agenda.getByRole('button',{name:'Edit Read a chapter',exact:true}),tile);
   const add=await agenda.getByRole('button',{name:'Add task',exact:true}).boundingBox();
   assert(add && add.height>=44 && add.y+add.height<=h,'Add task remains visible');
   await task.tap();
   await page.getByText('1 of 1 done',{exact:true}).waitFor();
   await task.tap();
   await page.getByText('0 of 1 done',{exact:true}).waitFor();
   assert.deepEqual(changed,['complete_occurrence','uncomplete_occurrence']);
   await page.getByRole('tab',{name:'Coming up',exact:true}).tap();
   await page.getByRole('heading',{name:'Nothing coming up',exact:true}).waitFor();
   await page.getByRole('tab',{name:'Study',exact:true}).tap();
   await page.getByRole('heading',{name:'Study sessions',exact:true}).waitFor();
   await page.getByRole('tab',{name:'Today',exact:true}).tap();
   await task.waitFor();
   await page.reload();
   await agenda.waitFor();
   await task.waitFor();
   await page.screenshot({path:out+'/'+w+'x'+h+'-agenda.png'});
   await agenda.getByRole('button',{name:/Home/}).tap();
   await page.getByRole('button',{name:'Agenda',exact:true}).waitFor();
   assert.equal(await agenda.count(),0,'Home did not adopt Agenda appearance');
   const homeLinks=['Achievements','Cards','Help','Add task'];
   for(const label of homeLinks){
     const link=await page.getByRole('button',{name:label,exact:true}).boundingBox();
     assert(link&&link.y>=0&&link.height>=44&&link.y+link.height<=h,label+' stays within the viewport');
   }
   await page.screenshot({path:out+'/'+w+'x'+h+'-home.png'});
   await page.getByRole('button',{name:'Settings',exact:true}).tap();
   await page.getByText('Profile & Settings',{exact:true}).waitFor();
   await page.waitForFunction(()=>[...document.querySelectorAll('input')]
     .some(input=>input.placeholder==='Your name'&&input.getBoundingClientRect().top<innerHeight*.6));
   const settingsButton=label=>page.getByRole('button',{name:label,exact:true});
   const settingToggle=label=>page.getByRole('switch',{name:label,exact:true});
   const field=label=>page.getByRole('textbox',{name:label,exact:true});
   await hasChrome(settingsButton('Close settings'),tile);
   const save=settingsButton('Save changes');
   await hasChrome(save,primary);
   const saveBounds=await save.boundingBox();
   assert(saveBounds && saveBounds.y+saveBounds.height<=h,'Save stays in the viewport');
   await field('Display name').fill('Unsaved draft');
   await settingsButton('Close settings').tap();
   await settingsButton('Settings').tap();
   assert.equal(await field('Display name').inputValue(),'Nora','Cancel discards the draft');
   await field('Display name').fill('Nora QA');
   await page.getByRole('radio',{name:'Female',exact:true}).tap();
   await settingToggle('Daily Prayer Tracker').tap();
   await settingToggle('X reminders').tap();
   await page.getByRole('radio',{name:'Direct',exact:true}).tap();
   await field('Quiet hours start').fill('22:00');
   await save.tap();
   await page.getByText(/Set both quiet-hours/).waitFor();
   assert.equal(settingsWrites.length,0,'Invalid quiet hours must not reach the server');
   await field('Quiet hours end').fill('07:00');
   await save.tap();
   await page.getByRole('dialog').getByText('Temporary save failure',{exact:true}).waitFor();
   assert.equal(await field('Display name').inputValue(),'Nora QA','Failed save keeps draft');
   await save.tap();
   await page.getByText('Profile & Settings',{exact:true}).waitFor({state:'hidden'});
   assert.equal(settingsWrites.length,2);
   assert.deepEqual(settingsWrites[1],{
     display_name:'Nora QA',gender:'female',prayer_location:{enabled:false,method:3,school:0},
     intensity:3,nags_enabled:true,quiet_hours_start:'22:00:00',quiet_hours_end:'07:00:00',
   });
   await page.reload();
   await settingsButton('Settings').tap();
   assert.equal(await field('Display name').inputValue(),'Nora QA');
   assert.equal(await field('Quiet hours start').inputValue(),'22:00');
   assert.equal(await field('Quiet hours end').inputValue(),'07:00');
   assert.equal(await page.getByRole('radio',{name:'Direct',exact:true}).getAttribute('aria-checked'),'true');
   assert.equal(await settingToggle('Daily Prayer Tracker').isChecked(),false);
   assert.equal(await settingToggle('X reminders').isChecked(),true);
   const settingsDialog=await page.getByRole('dialog').boundingBox();
   const quietEnd=await field('Quiet hours end').boundingBox();
   assert(settingsDialog && quietEnd && quietEnd.x+quietEnd.width<=settingsDialog.x+settingsDialog.width,
     'Quiet hours inputs must fit inside Settings');
   await page.screenshot({path:out+'/'+w+'x'+h+'-settings.png',animations:'disabled'});
   await settingsButton('Close settings').tap();
   await page.getByText('Profile & Settings',{exact:true}).waitFor({state:'hidden'});
   await screen('chat');await page.getByRole('button',{name:'I have 25 minutes free',exact:true}).tap();
   await page.getByRole('button',{name:'Rest',exact:true}).tap();
   await page.getByText(/rest/i).first().waitFor();
   await verify('Chat with X','chat');
   const send=page.getByRole('button',{name:'Send message',exact:true});
   await hasChrome(send,primary);
   const composer=await send.boundingBox();
   assert(composer&&composer.height>=44&&composer.y+composer.height<=h,'Chat composer stays on screen');
   await page.getByRole('button',{name:'X’s memory',exact:true}).tap();
   await verify('X’s memory','memory');
   await hasChrome(page.getByRole('button',{name:'Add memory',exact:true}),tile);
   await screen('cards');await page.getByText('Practice exam',{exact:true}).waitFor();await verify('Project cards','cards');
   await hasChrome(page.getByRole('button',{name:'Open Agenda',exact:true}),tile);
   await screen('promises');await verify('Promises','promises');
   await screen('help');await verify('Help','help');
   await screen('shop');await verify('Shop','shop');
   await page.getByText('Equipped',{exact:true}).waitFor();
   const plant=page.getByRole('button',{name:'Preview Desk plant',exact:true});
   await hasChrome(plant,primary);
   await plant.tap();
   await hasChrome(page.getByRole('button',{name:'Confirm purchase',exact:true}),primary);
   await page.getByRole('button',{name:'Cancel purchase',exact:true}).tap();
   await screen('gift');await verify('Daily gift','gifts');
   await hasChrome(page.getByRole('button',{name:/Open gift/}),primary);
   await page.getByRole('button',{name:/Open gift/}).tap();
   await page.getByText(/Today’s gift is collected/).waitFor();
   assert.equal(giftWrites,1);
   assert.equal(await page.getByRole('button',{name:/Open gift/}).count(),0);
   await screen('achievements');await verify('Achievements','achievements');
   await page.getByText('First steps',{exact:true}).waitFor();
   assert.equal(await page.getByText('Today’s gift is yours.',{exact:true}).count(),0,'gift notice must not leak into Achievements');
   await screen('room');await verify('X’s room','room',false);
   await hasChrome(page.getByRole('button',{name:'Cupboard ›',exact:true}),tile);
   await hasChrome(page.getByRole('button',{name:'More room actions',exact:true}),tile);
   assert.deepEqual(errors,[]);
   console.log(w+'x'+h+' signed-in Blue Hour routes, Agenda toggle/undo/reload, Settings, reward preview and mock gift passed');
  } finally {await ctx.close();}
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
