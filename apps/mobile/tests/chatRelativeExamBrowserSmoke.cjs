const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-recall-batch-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000876',today='2026-12-24',zone='Asia/Karachi',key='@lifequest/project-cards/v1/'+owner;
const user={id:owner,aud:'authenticated',role:'authenticated',email:'relative-exam@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
const auth={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const card=(id,title,kind='exam',extra={})=>({id,title,kind,dueDate:'',nextStep:'Read notes',progress:[],...extra});
const baseline=[card('calc','Calculus','exam',{progress:[{id:'note',date:today,note:'Started'}]}),card('physics','Physics exam','exam',{dueDate:'2027-01-15'}),card('project','Software testing','project'),card('a','Shared'),card('b','Shared exam'),card('algo','Algorithms')];
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.LIFEQUEST_CHROMIUM_PATH||undefined});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'});
  const page=await ctx.newPage(),errors=[],writes=[],ai=[];let currentUser=user;
  try{
   page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(today+'T10:00:00+05:00')});
   await page.addInitScript(({auth,key,baseline})=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(auth));if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(baseline));},{auth,key,baseline});
   await ctx.route('http://127.0.0.1:11434/**',route=>{ai.push(route.request().url());return route.abort()});
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(method==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=currentUser;
    if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:currentUser.id,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
     if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
     else if(/(uncomplete_occurrence|complete_occurrence|create_task|move_reviewed|adjust_trust|award|purchase|delete_task|create_chat_task_batch)/.test(action))writes.push(action);
    }else if(method==='PATCH'||method==='DELETE')writes.push(u.pathname);
    return route.fulfill({status:200,headers,json:data});
   });

   const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
   const review=page.getByRole('heading',{name:'Review what’s on your plate',exact:true}),save=b('Save selected cards'),discard=b('Discard review');
   const stored=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
   const send=async value=>{await f('Message X').fill(value);await b('Send message').tap()};
   const radio=name=>page.getByRole('radio',{name,exact:true});
   await page.goto(site+'#/chat');await f('Message X').waitFor();
   await send('I have an exam next Thursday');await review.waitFor();await radio('Use 2026-12-31').waitFor();await radio('Use 2027-01-07').waitFor();
   assert.equal(await f('Exact exam date').inputValue(),'');assert.deepEqual(await stored(),baseline);
   await save.tap();await t('Give your exam a subject or name first.').waitFor();
   await f('Card title 1').fill('Networks exam');await save.tap();await t('Choose an exact date or explicitly leave it unknown.').waitFor();
   await radio('Use 2027-01-07').tap();assert.equal(await f('Exact exam date').inputValue(),'2027-01-07');assert.equal(await t('Choose an exact date or explicitly leave it unknown.').count(),0,'Fixed date must clear stale error');
   await page.screenshot({path:out+'/relative-choice-'+w+'.png'});await save.tap();await t('Saved 1 new card. No tasks moved or reminders were scheduled.').waitFor();
   let rows=await stored();assert.equal(rows.length,baseline.length+1);assert.equal(rows.find(c=>c.title==='Networks exam').dueDate,'2027-01-07');assert.deepEqual(rows.slice(0,baseline.length),baseline);
   await send('My Calculus exam is tomorrow');await review.waitFor();
   assert.equal(await f('Card title 1').inputValue(),'Calculus');assert.equal(await f('Exact exam date').inputValue(),'2026-12-25');assert.equal(await f('Card title 1').isEditable(),false);
   await save.tap();await t('Filled in the date on your existing exam card. No tasks moved or reminders were scheduled.').waitFor();
   rows=await stored();assert.equal(rows.length,baseline.length+1);assert.deepEqual(rows.find(c=>c.id==='calc'),{...baseline[0],dueDate:'2026-12-25'});
   await send('I have Physics exam tomorrow');await page.getByText(/I already have “Physics exam” saved/).waitFor();assert.equal(await review.count(),0);
   await send('My Shared exam is tomorrow');await page.getByText(/I found more than one exam with that name/).waitFor();assert.equal(await review.count(),0);
   await send('I have Statistics exam on Thursday');await review.waitFor();await radio('Use 2026-12-24').waitFor();await radio('Use 2026-12-31').waitFor();
   await radio('Leave date unknown').tap();await save.tap();await t('Saved 1 new card. No tasks moved or reminders were scheduled.').last().waitFor();await review.waitFor({state:'hidden'});
   assert.equal((await stored()).find(c=>c.title==='Statistics exam').dueDate,'');
   await send('My Algorithms exam is on January 18, 2027');await review.waitFor();
   assert.equal(await f('Card title 1').inputValue(),'Algorithms');await save.tap();await review.waitFor({state:'hidden'});
   assert.deepEqual((await stored()).find(c=>c.id==='algo'),{...baseline[5],dueDate:'2027-01-18'});
   await send('I have Biology exam on 2027-01-20');await review.waitFor();
   assert.equal(await f('Exact exam date').inputValue(),'2027-01-20');await save.tap();await review.waitFor({state:'hidden'});
   assert.equal((await stored()).find(c=>c.title==='Biology exam').dueDate,'2027-01-20');
   const savedBeforeTeaching=await stored();
   await send('I need to draft tests for Grade 9 and 10th');await review.waitFor();
   assert.equal(await page.getByRole('checkbox',{name:/^Include Grade/}).count(),2);await discard.tap();assert.deepEqual(await stored(),savedBeforeTeaching);
   if(w===390){
    await send('I have Databases exam tomorrow');await review.waitFor();
    const peer=await ctx.newPage();await peer.goto(site+'#/cards');await peer.evaluate(k=>{const rows=JSON.parse(localStorage.getItem(k));rows[0].nextStep='Changed on peer';localStorage.setItem(k,JSON.stringify(rows));},key);await peer.close();
    await save.tap();await page.getByText(/Could not save the cards/).waitFor();assert.equal((await stored()).some(c=>c.title==='Databases exam'),false);assert.equal((await stored())[0].nextStep,'Changed on peer');
    await discard.tap();await page.reload();await f('Message X').waitFor();
   }
   if(w===430){
    await send('I have Databases exam tomorrow');await review.waitFor();await page.clock.fastForward(16*60*60*1000);
    await save.tap();await page.getByText(/saved cards or profile calendar changed/).waitFor();assert.equal((await stored()).some(c=>c.title==='Databases exam'),false);await discard.tap();
   }
   await page.goto(site+'#/cards');await page.getByRole('button',{name:'Open card: Networks exam',exact:true}).waitFor();
   assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(ai,[]);
   console.log(w+'px natural exam date: ambiguous options, name and choice required, exact existing alias backfill, dated/duplicate refusal, unknown date, peer/day guard and no model/tasks/rewards PASS');
  }catch(error){console.error('Relative exam '+w+'px:',await page.locator('body').innerText().catch(()=>''));await page.screenshot({path:out+'/relative-failure-'+w+'.png'}).catch(()=>{});throw error;}
  finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
