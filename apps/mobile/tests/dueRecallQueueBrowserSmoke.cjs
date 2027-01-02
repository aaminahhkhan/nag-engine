const {cardSection}=require('./projectNavigation.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-due-recall-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000871',today='2026-12-23',zone='Asia/Karachi',key='@lifequest/project-cards/v1/'+owner;
const user={id:owner,aud:'authenticated',role:'authenticated',email:'due-recall@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
const auth={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const question=(id,prompt,answer)=>({id,prompt,answer});
const baseline=[
 {id:'early',kind:'exam',title:'January exam',dueDate:'2027-01-10',nextStep:'Study',progress:[{id:'prior-note',date:today,note:'Earlier study'}],revisionQuestions:[{...question('regression','What is regression?','Check unchanged behavior'),explanation:'Changes can break working code'},question('boundary','What is a boundary?','Edge of an input range'),{...question('later','Future-due question','Not due yet'),schedule:{stage:3,lastReviewedOn:'2026-12-20',dueOn:'2027-01-01'}}]},
 {id:'project',kind:'project',title:'Kotlin course',dueDate:'2027-01-30',nextStep:'Practice',progress:[],revisionQuestions:[question('arrays','What is an array?','Ordered data')]},
 {id:'closed',kind:'project',title:'Closed course',dueDate:'',nextStep:'',progress:[],completed:true,revisionQuestions:[question('closed-q','Closed question','Not active')]},
 {id:'tomorrow',kind:'exam',title:'Later exam',dueDate:'2027-02-01',nextStep:'',progress:[],revisionQuestions:[{...question('tomorrow-q','Tomorrow question','Saved answer'),schedule:{stage:1,lastReviewedOn:today,dueOn:'2026-12-24'}}]}
];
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
   const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),heading=name=>page.getByRole('heading',{name,exact:true});
   const queue=page.getByTestId('due-recall-queue'),stored=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
   const send=async value=>{await f('Message X').fill(value);await b('Send message').tap()};
   const ensureChat=async()=>{await f('Message X').waitFor();await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Review due recall').click({trial:true});await b('Close quick actions').tap();};
   const chat=async()=>{await page.goto(site+'#/chat');await page.reload();await ensureChat();};
   const dueLink=b('Open due revision card');
   await page.goto(site+'#/cards');await b("Open today's recall queue").tap();await queue.waitFor();
   await t('3 due across 2 saved cards.').waitFor();assert.equal(await queue.getByRole('button').count(),2);
   await b('Review due card 2: Kotlin course').tap();await heading('Kotlin course').waitFor();assert.equal(await heading('January exam').count(),0);
   await b('Open revision practice').tap();await b('Review due cards').tap();await heading('What is an array?').waitFor();assert.equal(await t('Ordered data').count(),0);
   assert.equal(await b('Back to recall queue').isEnabled(),false,'Unsaved round is protected');await b('End round').tap();await b('Back to recall queue').tap();await queue.waitFor();
   assert.deepEqual(await stored(),baseline);await queue.getByRole('heading').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/due-queue-'+w+'.png'});
   await b('Close recall queue').tap();await b('Open card: January exam').waitFor();assert.equal(await page.getByTestId('project-card-detail').count(),0);await chat();
   if(w===320){
    await send('Add: Keep this draft');await f('Draft task title').waitFor();await send('What should I revise today?');
    await page.getByText(/You have 3 recall cards due today/).waitFor();assert.equal(await dueLink.count(),0);assert.equal(await f('Draft task title').inputValue(),'Keep this draft');await b('Discard draft').tap();
   }
   await send('What should I revise today?');await dueLink.waitFor();assert.deepEqual(await stored(),baseline);
   if(w===390){
    const peer=await ctx.newPage();await peer.goto(site+'#/cards');await peer.evaluate(key=>{const rows=JSON.parse(localStorage.getItem(key));rows.find(card=>card.id==='early').nextStep='Peer study edit';localStorage.setItem(key,JSON.stringify(rows));},key);await peer.close();
    await dueLink.tap();await t('I couldn’t verify the saved recall cards. Reload Cards and ask again. Nothing was changed.').waitFor();assert.equal(await queue.count(),0);
    assert.equal((await stored()).find(card=>card.id==='early').nextStep,'Peer study edit');await page.reload();await ensureChat();await send('What should I revise today?');await dueLink.waitFor();
   }
   if(w===430){
    await page.clock.fastForward(16*60*60*1000);await dueLink.waitFor({state:'hidden'});await send('What should I revise today?');await page.getByText(/You have 4 recall cards due today/).waitFor();await dueLink.waitFor();
   }
   await dueLink.tap();await heading('January exam').waitFor();assert.equal(await heading('Kotlin course').count(),0);
   await b('Open revision practice').tap();await t('2 due · 3 total').waitFor();await b('Review due cards').tap();await heading('What is regression?').waitFor();
   assert.equal(await t('Check unchanged behavior').count(),0);await b('Reveal answer').tap();await t('Changes can break working code').waitFor();await b('I remembered').tap();
   await heading('What is a boundary?').waitFor();await b('Reveal answer').tap();await b('Practise again').tap();await t('1 of 2 recalled').waitFor();
   await b('Log revision result').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/due-round-'+w+'.png'});await b('Log revision result').tap();await b('Revision result saved').waitFor();
   const after=(await stored()).find(card=>card.id==='early');assert.equal(after.progress.length,2);assert.equal(after.progress[0].revisionRound.answers.length,2);
   assert.equal(after.revisionQuestions[0].schedule.stage,1);assert.equal(after.revisionQuestions[1].schedule.stage,0);assert.deepEqual(after.revisionQuestions[2],baseline[0].revisionQuestions[2]);
   assert.deepEqual(after.progress[1],baseline[0].progress[0]);await b('Back to questions').tap();await t('0 due · 3 total').waitFor();await b('Back to recall queue').tap();
   await queue.waitFor();assert.equal(await queue.getByText('January exam',{exact:true}).count(),0);await t(w===430?'2 due across 2 saved cards.':'1 due across 1 saved card.').waitFor();
   await b('Review due card 1: Kotlin course').tap();await b('Open revision practice').tap();await b('Review due cards').tap();await heading('What is an array?').waitFor();await b('Reveal answer').tap();await b('I remembered').tap();await b('Log revision result').tap();await b('Revision result saved').waitFor();
   await b('Open full card').tap();await cardSection(page,'Records');await t('Progress history').waitFor();await b('View recall details').waitFor();const final=await stored();
   assert.equal(final.find(card=>card.id==='project').progress.length,1);assert.deepEqual(final.find(card=>card.id==='closed'),baseline[2]);assert.deepEqual(final.find(card=>card.id==='tomorrow'),baseline[3]);
   await page.reload();await b("Open today's recall queue").tap();await queue.waitFor();if(w===430)await t('1 due across 1 saved card.').waitFor();else await t('Nothing is due on active cards today.').waitFor();assert.deepEqual(await stored(),final);
   if(w===430){
    await chat();await send('What should I revise today?');await dueLink.waitFor();const other={...user,id:'00000000-0000-4000-8000-000000000872',email:'other@example.invalid'},otherAuth={...auth,user:other,access_token:'other-qa-test-only',refresh_token:'other-qa-no-refresh'},otherKey='@lifequest/project-cards/v1/'+other.id,otherCard={...baseline[0],id:'other',title:'Other exam'};
    await dueLink.tap();await heading('Later exam').waitFor();currentUser=other;
    const otherCards=[otherCard,...Array.from({length:21},(_,i)=>({id:'extra-'+i,kind:'project',title:'Extra recall '+i,dueDate:'2027-02-01',nextStep:'',progress:[],revisionQuestions:[question('extra-q-'+i,'Question '+i,'Answer '+i)]}))];
    await page.evaluate(({otherAuth,otherKey,otherCards})=>{localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(otherAuth));localStorage.setItem(otherKey,JSON.stringify(otherCards));},{otherAuth,otherKey,otherCards});await page.reload();
    await b('Open card: Other exam').waitFor();assert.equal(await b('Open card: Later exam').count(),0);assert.equal(await page.getByTestId('project-card-detail').count(),0);assert.equal(await queue.count(),0);assert.deepEqual(await stored(),final);
    await b("Open today's recall queue").tap();await queue.waitFor();await t('23 due across 22 saved cards.').waitFor();
    assert.equal(await queue.getByRole('button',{name:/^Review due card /}).count(),20);await b('Show more due cards (2)').tap();await queue.getByRole('button',{name:/^Review due card /}).nth(21).waitFor();assert.equal(await queue.getByRole('button',{name:/^Review due card /}).count(),22);
    assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),otherKey),otherCards);
   }
   assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(ai,[]);
   console.log(w+'px due recall queue: actual manual and X entry, saved due order, protected rounds, exact local history/schedules, peer/day/owner guard, no model or rewards PASS');
  }catch(error){console.error('Due recall '+w+'px:',await page.locator('body').innerText().catch(()=>''));await page.screenshot({path:out+'/due-failure-'+w+'.png'}).catch(()=>{});throw error;}
  finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
