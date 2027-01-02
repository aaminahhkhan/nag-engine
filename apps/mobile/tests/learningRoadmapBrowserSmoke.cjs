const {openProjectCard}=require('./projectNavigation.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-roadmap-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000495',today='2026-12-23',zone='Asia/Karachi',key='@lifequest/project-cards/v1/'+owner;
const user={id:owner,aud:'authenticated',role:'authenticated',email:'roadmap@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
const session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const original={id:'course',title:'Kotlin course',kind:'project',dueDate:'2027-01-30',nextStep:'Practice',progress:[{id:'note',date:today,note:'Already learned'}],learningPath:[
 {id:'existing',kind:'skill',title:'Basics',minutes:null,prerequisites:[],completedOn:today},
 {id:'waiting',kind:'practice',title:'Existing exercise',minutes:25,prerequisites:['existing']}]};
const draft='Lesson: Collections for 25 min; Practice: Build a list for half an hour\nMilestone: Ship demo';
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.LIFEQUEST_CHROMIUM_PATH||undefined});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],writes=[];
 try{
  page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(today+'T10:00:00+05:00')});
  await page.addInitScript(({session,key,original})=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session));if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify([original]));},{session,key,original});
  await ctx.route('https://lifequest-demo.invalid/**',async route=>{
   const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
   if(method==='OPTIONS')return route.fulfill({status:200,headers});
   let data=[];
   if(u.pathname==='/auth/v1/user')data=user;
   if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
   if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
   if(u.pathname.includes('/rpc/')){
    const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
    if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
    else if(/(uncomplete_occurrence|complete_occurrence|create_task|move_reviewed|adjust_trust|award|purchase|delete_task)/.test(action))writes.push(action);
   }else if(method==='PATCH'||method==='DELETE')writes.push(u.pathname);
   return route.fulfill({status:200,headers,json:data});
  });
  const b=name=>page.getByRole('button',{name,exact:true}),c=name=>page.getByRole('checkbox',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
  const stored=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key))[0],key);
  const open=async()=>{await openProjectCard(page,'Kotlin course',{section:'Plan'});await b('Open learning path').tap();await b('Add several learning steps').tap();};
  const review=async text=>{await f('Learning roadmap text').fill(text);await b('Review learning steps').tap();await t('Review learning roadmap').waitFor();};
  await page.goto(site+'#/cards');await t('Kotlin course').waitFor();await open();
  await t('2 saved steps stay unchanged during this review.').waitFor();assert.equal(await b('Complete learning: Existing exercise').count(),0);
  await f('Learning roadmap text').fill('Lesson: Collections; Lesson: collections');await b('Review learning steps').tap();await t('Give each step a distinct name of up to 100 characters.').waitFor();
  await review('Lesson: Basics; Practice: New exercise');await b('Save selected learning steps').tap();await t('That learning step name already exists in this path.').waitFor();assert.deepEqual(await stored(),original);
  await b('Back to roadmap text').tap();assert.equal(await f('Learning roadmap text').inputValue(),'Lesson: Basics; Practice: New exercise');
  await review(draft);assert.equal(await c('Require each selected step in order').getAttribute('aria-checked'),'false');
  await b('Cancel learning roadmap').tap();await b('Complete learning: Existing exercise').waitFor();assert.deepEqual(await stored(),original);
  await b('Add several learning steps').tap();await review(draft);
  await c('Include Build a list').tap();assert.equal(await c('Include Build a list').getAttribute('aria-checked'),'false');
  await c('Require each selected step in order').tap();await t('Requires Collections').waitFor();
  await b('Edit reviewed step: Collections').tap();await f('Reviewed step minutes').fill('35');await b('Cancel step edit').tap();
  await c('Include Collections').getByText('Lesson · 25 min',{exact:true}).waitFor();assert.equal(await c('Include Build a list').getAttribute('aria-checked'),'false');assert.equal(await c('Require each selected step in order').getAttribute('aria-checked'),'true');assert.deepEqual(await stored(),original);
  if(w===390){
   const peer=await ctx.newPage();await peer.goto(site+'#/cards');await peer.evaluate(key=>{const cards=JSON.parse(localStorage.getItem(key));cards[0].nextStep='Peer edit';localStorage.setItem(key,JSON.stringify(cards));},key);
   await peer.close();await b('Save selected learning steps').tap();await page.getByText(/Saved cards or the review changed/).waitFor();assert.deepEqual(await stored(),{...original,nextStep:'Peer edit'});assert.equal(await b('Save selected learning steps').isEnabled(),false);assert.equal(await b('Cancel learning roadmap').isEnabled(),true);
   await page.reload();await t('Next: Peer edit').waitFor();await open();await review(draft);await c('Include Build a list').tap();await c('Require each selected step in order').tap();
  }
  if(w===430){
   await page.clock.fastForward(16*60*60*1000);await t('The saved path or profile calendar changed. Close this review and start again.').waitFor();
   assert.equal(await b('Save selected learning steps').isEnabled(),false);assert.deepEqual(await stored(),original);
   await b('Back to roadmap text').tap();await b('Review learning steps').tap();
   await t('The saved path or profile calendar changed. Close this review and start again.').waitFor();assert.equal(await b('Save selected learning steps').count(),0);assert.deepEqual(await stored(),original);
   await b('Cancel learning roadmap').tap();await b('Add several learning steps').tap();await review(draft);
   await c('Include Build a list').tap();await c('Require each selected step in order').tap();
  }
  await b('Save selected learning steps').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/roadmap-review-'+w+'.png'});
  await b('Save selected learning steps').tap();await t('Learning roadmap saved. No tasks or rewards were added.').waitFor();
  const saved=await stored(),path=saved.learningPath;assert.deepEqual(path.slice(0,2),original.learningPath);
  assert.equal(path.length,4);assert.equal(path[2].title,'Collections');assert.equal(path[2].kind,'lesson');assert.equal(path[2].minutes,25);assert.deepEqual(path[2].prerequisites,[]);
  assert.equal(path[3].title,'Ship demo');assert.equal(path[3].kind,'milestone');assert.equal(path[3].minutes,null);assert.deepEqual(path[3].prerequisites,[path[2].id]);
  assert(!path[2].completedOn&&!path[3].completedOn);assert.deepEqual(saved.progress,original.progress);
  if(w===320){
   await b('Add several learning steps').tap();await review('Review: Notes; Practice: Extra exercise for 15 min');
   assert.equal(await c('Require each selected step in order').getAttribute('aria-checked'),'false');
   await b('Save selected learning steps').tap();await page.getByRole('heading',{name:'Extra exercise',exact:true}).waitFor();
   const more=(await stored()).learningPath;assert.equal(more.length,6);assert.deepEqual(more.slice(0,4),path);
   assert.deepEqual(more.slice(4).map(step=>({title:step.title,prerequisites:step.prerequisites,done:step.completedOn??null})),[{title:'Notes',prerequisites:[],done:null},{title:'Extra exercise',prerequisites:[],done:null}]);
  }
  assert.equal(await b('Complete learning: Ship demo').isEnabled(),false);await b('Complete learning: Collections').tap();await b('Confirm learning completion').tap();
  await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key))[0].learningPath[2].completedOn!==undefined,key);
  assert.equal((await stored()).learningPath[2].completedOn,w===430?'2026-12-24':today);assert.equal(await b('Complete learning: Ship demo').isEnabled(),true);
  await page.reload();await openProjectCard(page,'Kotlin course',{section:'Plan'});await b('Open learning path').tap();await t('Ship demo').last().waitFor();assert.equal(await b('Complete learning: Ship demo').isEnabled(),true);
  assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  console.log('Learning roadmap '+w+'px: explicit parse, duplicate atomic refusal, edit/cancel, selected chain, preserved completed steps, stale peer/day, exact progression and restart, no business writes PASS');
 }catch(error){await page.screenshot({path:out+'/roadmap-failure-'+w+'.png'}).catch(()=>{});console.error(await page.locator('body').innerText().catch(()=>''));throw error;}finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
