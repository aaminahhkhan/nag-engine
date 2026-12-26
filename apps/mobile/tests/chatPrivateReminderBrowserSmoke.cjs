const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-chat-private-reminder-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000541',other='00000000-0000-4000-8000-000000000542',today='2026-12-23',zone='Asia/Karachi';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'private-planning@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
const session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const key='@lifequest/medications/v1/'+owner,otherKey='@lifequest/medications/v1/'+other,cardKey='@lifequest/project-cards/v1/'+owner;
const cards=[{id:'exam',kind:'exam',title:'Sample exam',dueDate:'2027-01-22',nextStep:'',progress:[],studyPlan:{targetMinutes:25,sessions:[{id:'study',day:today,topic:'Arrays',minutes:25,complete:false,onAgenda:true}]}}];
const make=(id,time,more={})=>({id,name:'PRIVATE-NAME-'+id,dose:'PRIVATE-DOSE',unit:'PRIVATE-UNIT',instructions:'PRIVATE-INSTRUCTIONS',source:'PRIVATE-SOURCE',times:[time],
 startDate:today,endDate:null,createdAt:today+'T00:00Z',active:true,timeZone:'UTC',...more});
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'America/Los_Angeles':'UTC',reducedMotion:w===430?'reduce':'no-preference'});
  const page=await ctx.newPage(),errors=[],moves=[],unexpected=[],network=[],external=[];
  try{
   page.on('pageerror',e=>errors.push(e.message));
   await page.clock.install({time:new Date(today+'T16:00:00+05:00')});
   const otherStore=JSON.stringify({version:1,reminders:[make('OTHER-ACCOUNT','11:00')],records:[]});
   await page.addInitScript(({session,key,otherKey,otherStore,cardKey,cards})=>{
    if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session));
    if(!localStorage.getItem(cardKey))localStorage.setItem(cardKey,JSON.stringify(cards));
    if(!localStorage.getItem(otherKey))localStorage.setItem(otherKey,otherStore);
   },{session,key,otherKey,otherStore,cardKey,cards});
   let clock=null,at=null;
   await ctx.route('**/*',route=>{const target=new URL(route.request().url());if(target.origin===new URL(site).origin)return route.continue();external.push(target.origin);return route.abort();});
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(method==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    const body=route.request().postData();if(body)network.push(body);
    if(u.pathname==='/auth/v1/user')data=user;
    if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:today+'T00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:1,xp_total:0,coins:1,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine')data=[{id:'task',title:'Prepare lecture',kind:'one_off',effort:2,important:false,schedule_time:clock,duration_min:25}];
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+today)data=[{id:'occ',task_id:'task',occurrence_date:today,status:'pending',xp_awarded:0,coins_awarded:0,scheduled_at:at,planned_clock:clock}];
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
     if(action==='study_slot_snapshot')data={owner_id:owner,day:today,zone,at:today+'T11:00:00Z',tasks:at?[{id:'occ',day:today,clock,at,minutes:25}]:[]};
     else if(action==='move_reviewed_one_off_task'){
      moves.push(args);assert.deepEqual(args.p_study_blocks,[],'Private health times must stay local');
      clock=args.p_time;at=new Date(today+'T'+clock+':00+05:00').toISOString();data={outcome:'moved',scheduled_at:at,occurrence_date:today};
     }else if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
     else if(/complete_occurrence|create_task|reward|purchase|mark_|delete_task/.test(action)&&action!=='x_rewards_action')unexpected.push(action);
    }else if(u.pathname.includes('/rest/v1/')&&method!=='GET')unexpected.push(u.pathname);
    return route.fulfill({status:200,headers,json:data});
   });
   const btn=name=>page.getByRole('button',{name,exact:true}),field=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
   const historyKey='@lifequest/device-chat-history/v1/'+owner;
   const raw=()=>page.evaluate(k=>localStorage.getItem(k),historyKey),read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
   const waitHistory=()=>page.waitForFunction(k=>{const raw=localStorage.getItem(k);return raw&&JSON.parse(raw).draft==='';},historyKey);
   const send=async text=>{await field('Message X').fill(text);await btn('Send message').tap();};
   const editor=page.getByTestId('medication-reminder-editor'),hint='Private request. Details stay out of the saved chat draft and open separately for review.';
   const assertPrivate=async()=>{const data=await raw();assert(data);assert(!/PRIVATE-ALPHA|PRIVATE-BETA|PRIVATE-GAMMA|PRIVATE-DOSE-X|PRIVATE-SOURCE-X|PRIVATE-UNIT-X/.test(data),'Recognized private data must never appear in the device chat history/draft');};
   const openChat=async()=>{await page.goto(site+'#/chat');await field('Message X').waitFor();await page.waitForFunction(()=>!document.querySelector('[aria-label="Message X"]').disabled);};
   await openChat();await btn('Chat history').tap();await btn('Keep future messages').tap();await t('History is on · Saved on this device').waitFor();await btn('Back to chat').tap();
   if(w===430){await send('Add: Keep the task draft');await field('Draft task title').waitFor();await send('Private reminder: PRIVATE-ALPHA daily at 7 pm');await t('Finish or close your current review first. No private reminder was saved.').waitFor();assert.equal(await field('Draft task title').inputValue(),'Keep the task draft');await btn('Discard draft').tap();await waitHistory();await assertPrivate();assert.equal(await read(),null);}
   await field('Message X').fill('Private reminder: PRIVATE-ALPHA daily at 7 am and 7 pm');await t(hint).waitFor();await waitHistory();await assertPrivate();
   if(w===320){await page.reload();await field('Message X').waitFor();await page.waitForFunction(()=>!document.querySelector('[aria-label="Message X"]').disabled);assert.equal(await field('Message X').inputValue(),'');assert.equal(await read(),null);await field('Message X').fill('Private reminder: PRIVATE-ALPHA daily at 7 am and 7 pm');}
   await btn('Send message').tap();await editor.waitFor();assert.equal(await field('Medication name').inputValue(),'PRIVATE-ALPHA');assert.equal(await field('Medication reminder time').inputValue(),'07:00, 19:00');assert.equal(await field('Medication start date').inputValue(),today);assert.equal(await field('Medication end date').inputValue(),'');assert.equal(await field('Dose as written').inputValue(),'');assert.equal(await field('Dose unit').inputValue(),'');assert.equal(await field('Medication instruction source').inputValue(),'');assert.equal(await read(),null);assert.equal(await field('Medication reminder timezone').count(),0);assert.equal(await btn('Add reminder').count(),0);const footer=await page.getByTestId('medication-review-actions').boundingBox();assert(footer&&footer.y+footer.height<=h+1,'Primary review actions remain in viewport');await page.screenshot({path:out+'/private-focus-'+w+'.png'});await btn('Save reminder').tap();await page.getByTestId('medication-review-actions').getByText('Enter the dose exactly as written and its unit.',{exact:true}).waitFor();assert.equal(await read(),null);await page.screenshot({path:out+'/private-draft-'+w+'.png'});await btn('Cancel reminder').tap();await field('Message X').waitFor();await waitHistory();await assertPrivate();assert.equal(await read(),null);
   if(w===320){await send('Private reminder: PRIVATE-GAMMA at 7 pm');await editor.waitFor();assert.equal(await field('Medication name').inputValue(),'');assert.equal(await field('Medication reminder time').inputValue(),'');await btn('Cancel reminder').tap();await field('Message X').waitFor();await waitHistory();await assertPrivate();}
   const follow='Private reminder: PRIVATE-BETA tomorrow at 7 pm';await send(follow);await editor.waitFor();assert.equal(await field('Medication name').inputValue(),'PRIVATE-BETA');assert.equal(await field('Medication reminder time').inputValue(),'19:00');assert.equal(await field('Medication start date').inputValue(),'2026-12-24');assert.equal(await field('Medication end date').inputValue(),'2026-12-24');
   const finish=async()=>{await field('Dose as written').fill('PRIVATE-DOSE-X');await field('Dose unit').fill('PRIVATE-UNIT-X');await field('Medication instruction source').fill('PRIVATE-SOURCE-X');};await finish();
   let before={version:1,reminders:[],records:[]};
   if(w===390){before={version:1,reminders:[make('PEER','19:30')],records:[]};await page.evaluate(({key,value})=>localStorage.setItem(key,JSON.stringify(value)),{key,value:before});await btn('Save reminder').tap();await page.getByTestId('medication-review-actions').getByText(/private reminder records or calendar changed/).waitFor();assert.deepEqual(await read(),before);await btn('Chat').tap();await page.getByTestId('medication-draft-leave').waitFor();await btn('Discard draft and continue').tap();await field('Message X').waitFor();await send('Open private reminders');await btn('Retry records').tap();await page.getByText('PRIVATE-NAME-PEER',{exact:true}).waitFor();await btn('Chat').tap();await field('Message X').waitFor();await send(follow);await editor.waitFor();await finish();}
   await btn('Save reminder').tap();await field('Message X').waitFor();await t('Your private reminder is saved on this device. I won’t include its details in chat.').waitFor();await waitHistory();await assertPrivate();const saved=await read();assert.equal(saved.reminders.length,before.reminders.length+1);assert.deepEqual(saved.reminders.slice(0,-1),before.reminders);const exact=saved.reminders.at(-1);assert.equal(exact.name,'PRIVATE-BETA');assert.equal(exact.dose,'PRIVATE-DOSE-X');assert.equal(exact.unit,'PRIVATE-UNIT-X');assert.equal(exact.source,'PRIVATE-SOURCE-X');assert.deepEqual(exact.times,['19:00']);assert.equal(exact.startDate,'2026-12-24');assert.equal(exact.endDate,'2026-12-24');assert.equal(exact.timeZone,zone);assert.deepEqual(saved.records,[]);
   await page.reload();await field('Message X').waitFor();await assertPrivate();await send('Open private reminders');await t('Medication & supplements').waitFor();await page.getByRole('tab',{name:'Saved schedules',exact:true}).tap();await page.getByText('PRIVATE-BETA · Scheduled',{exact:true}).waitFor();assert.equal(await page.getByText('PRIVATE-NAME-OTHER-ACCOUNT',{exact:true}).count(),0);await btn('Chat').tap();await field('Message X').waitFor();
   await send('Add private reminder');await editor.waitFor();assert.equal(await field('Medication name').inputValue(),'');await btn('Cancel reminder').tap();await field('Message X').waitFor();assert.deepEqual(await read(),saved);await waitHistory();await assertPrivate();assert.equal(await page.evaluate(k=>localStorage.getItem(k),otherKey),otherStore);const otherStorage=await page.evaluate(k=>Object.entries(localStorage).filter(([name])=>name!==k).map(([,value])=>value).join('\n'),key);assert(!/PRIVATE-ALPHA|PRIVATE-BETA|PRIVATE-GAMMA|PRIVATE-DOSE-X|PRIVATE-SOURCE-X|PRIVATE-UNIT-X/.test(otherStorage),'private details must only be in the medication store');assert(!network.some(body=>/PRIVATE-ALPHA|PRIVATE-BETA|PRIVATE-GAMMA|PRIVATE-DOSE-X|PRIVATE-SOURCE-X|PRIVATE-UNIT-X/.test(body)));assert.deepEqual(moves,[]);assert.deepEqual(unexpected,[]);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);console.log(w+'px private chat reminder: redacted draft/history, exact private review, cancel/missing dose, stale guard, save/reload, isolation and no network or reward writes PASS');
  }catch(e){console.error('Observed errors',errors);await page.screenshot({path:out+'/private-failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
