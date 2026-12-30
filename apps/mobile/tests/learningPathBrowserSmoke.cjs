const {openProjectCard,cardSection}=require('./projectNavigation.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-learning-shots';
fs.mkdirSync(out,{recursive:true});
const A='00000000-0000-4000-8000-000000000871',B='00000000-0000-4000-8000-000000000872',today='2026-12-23',zone='Asia/Karachi',authKey='sb-lifequest-demo-auth-token';
const user=id=>({id,aud:'authenticated',role:'authenticated',email:'learning-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'});
const session=id=>({access_token:'learning-qa-only',refresh_token:'learning-qa-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:user(id)});
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
  const errors=[],writes=[];let owner=A;
  page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.clock.install({time:new Date(today+'T10:00:00+05:00')});
   await page.addInitScript(({key,s})=>{if(!localStorage.getItem('learning-fixture')){localStorage.setItem('learning-fixture','1');localStorage.setItem(key,JSON.stringify(s));}},{key:authKey,s:session(A)});
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user(owner);
    if(u.pathname.endsWith('/rest/v1/profiles'))data={display_name:owner===A?'Learning A':'Learning B',gender:'unset',timezone:zone,onboarded_at:today+'T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:1,xp_total:0,coins:0,trust:20,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
     if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
     if(/create_task|create_reviewed_task|create_chat_task_batch|complete_occurrence|award|adjust_trust|reward|purchase/.test(action))writes.push(action);
    }
    return route.fulfill({status:200,headers,json:data});
   });
   const b=name=>page.getByRole('button',{name,exact:true}),r=name=>page.getByRole('radio',{name,exact:true}),c=name=>page.getByRole('checkbox',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
   const saved=()=>page.evaluate(id=>JSON.parse(localStorage.getItem('@lifequest/project-cards/v1/'+id)||'[]'),A);
   await page.goto(site+'#/cards');await t('No cards yet. Add an exam or ongoing project when you’re ready.').waitFor();
   await b('New card').tap();await b('Project').tap();await f('Card name').fill('Kotlin course');await f('Deadline').fill('2027-01-10');await b('Save card').tap();
   await page.getByRole('heading',{name:'Kotlin course',exact:true}).waitFor();
   await cardSection(page,'Plan');await b('Build learning path').tap();
   async function step(kind,title,minutes,requires){
    await b('Add learning step').tap();await r(kind).tap();await f('Learning step name').fill(title);
    if(minutes!==null)await f('Learning step minutes').fill(String(minutes));
    if(requires)await c('Requires '+requires).tap();
    await b('Save learning step').tap();await page.getByRole('heading',{name:title,exact:true}).waitFor();
   }
   await step('Skill','Kotlin basics',null,null);await step('Practice','Build a list',25,'Kotlin basics');await step('Milestone','Ship demo',30,'Build a list');
   await t('Ready now (1)').waitFor();await t('Waiting (2)').waitFor();assert.equal(await b('Complete learning: Build a list').isEnabled(),false);
   assert.equal((await saved())[0].learningPath[0].minutes,null);
   await b('Edit learning: Kotlin basics').tap();await c('Requires Ship demo').tap();await b('Save learning step').tap();await t('That change would create a circular prerequisite, missing step or invalid learning history.').waitFor();await b('Cancel learning edit').tap();
   await page.screenshot({path:out+'/learning-path-ready-'+w+'.png'});
   await b('Complete learning: Kotlin basics').tap();await b('Keep learning step').tap();assert.equal((await saved())[0].learningPath[0].completedOn,undefined);
   await b('Complete learning: Kotlin basics').tap();await b('Confirm learning completion').tap();await t('Checked (1)').waitFor();assert.equal((await saved())[0].learningPath[0].completedOn,today);
   await page.evaluate(()=>location.hash='#/chat');await f('Message X').fill('What should I learn next?');await b('Send message').tap();
   await t('Next on Kotlin course: Build a list (Practice, about 25 min). This is the first ready step in your saved path. Nothing moved.').waitFor();
   await f('Message X').fill('Show my learning progress');await b('Send message').tap();await t('Kotlin course: 1 of 3 checked, 1 ready, 1 waiting.').waitFor();
   await page.evaluate(()=>location.hash='#/cards');await openProjectCard(page,'Kotlin course',{section:'Plan'});await b('Open learning path').tap();
   await b('Complete learning: Build a list').tap();await b('Confirm learning completion').tap();await t('Checked (2)').waitFor();
   await b('Undo learning: Kotlin basics').tap();await b('Confirm learning undo').tap();await t('Undo dependent completed steps first so the learning history stays consistent.').waitFor();await b('Keep learning step').tap();
   await cardSection(page,'Overview');await b('Mark complete').tap();await t('Finish or remove the remaining learning steps before closing this card.').waitFor();assert.equal((await saved())[0].completed,undefined);assert.equal(await b('Confirm card completion').isDisabled(),true);await b('Cancel card status review').tap();
   await page.reload();await openProjectCard(page,'Kotlin course',{section:'Plan'});await b('Open learning path').tap();await t('Checked (2)').waitFor();assert.equal(await b('Complete learning: Ship demo').isEnabled(),true);
   await b('Complete learning: Ship demo').tap();await b('Confirm learning completion').tap();await t('Checked (3)').waitFor();
   await page.screenshot({path:out+'/learning-path-complete-'+w+'.png'});
   owner=B;await page.evaluate(({key,s})=>localStorage.setItem(key,JSON.stringify(s)),{key:authKey,s:session(B)});await page.reload();await t('No cards yet. Add an exam or ongoing project when you’re ready.').waitFor();assert.equal(await t('Kotlin course').count(),0);
   owner=A;await page.evaluate(({key,s})=>localStorage.setItem(key,JSON.stringify(s)),{key:authKey,s:session(A)});await page.reload();await openProjectCard(page,'Kotlin course',{section:'Plan'});await b('Open learning path').tap();await t('Checked (3)').waitFor();assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
   console.log('Learning '+w+'px PASS: real prerequisite tree, cycle refusal, dated completion, review/cancel, blocked undo, X read-only next/progress, reopen and owner isolation.');
  }finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
