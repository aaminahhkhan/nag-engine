const {openProjectCard,cardSection}=require('./projectNavigation.cjs');
const {selectedContrast}=require('./selectedThemeContrast.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-learning-focus-shots';
fs.mkdirSync(out,{recursive:true});
const A='00000000-0000-4000-8000-000000000881',B='00000000-0000-4000-8000-000000000882',today='2026-12-23',zone='Asia/Karachi',authKey='sb-lifequest-demo-auth-token',key='@lifequest/project-cards/v1/'+A;
const user=id=>({id,aud:'authenticated',role:'authenticated',email:'learning-focus@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'});
const auth=id=>({access_token:'learning-focus-qa-only',refresh_token:'learning-focus-qa-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:user(id)});
const first={id:'basics',kind:'skill',title:'Kotlin basics',minutes:15,prerequisites:[],completedOn:'2026-12-22'};
const ready={id:'practice',kind:'practice',title:'Build a list',minutes:25,prerequisites:['basics']};
const blocked={id:'milestone',kind:'milestone',title:'Ship demo',minutes:30,prerequisites:['practice']};
const unlinked={id:'lesson',kind:'lesson',title:'Read data types',minutes:15,prerequisites:[]};
const baseline=[{id:'project',kind:'project',title:'Kotlin course',dueDate:'2027-01-29',nextStep:'Build a list',progress:[],learningPath:[first,ready,blocked,unlinked]}];
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of(process.env.LIFEQUEST_BASELINE_ONLY?[[390,844]]:[[320,700],[390,844],[430,900]])){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
  let owner=A;const errors=[],writes=[],ai=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.clock.install({time:new Date(today+'T10:00:00+05:00')});
   await page.addInitScript(({authKey,a,key,baseline})=>{if(!localStorage.getItem('learning-focus-fixture')){localStorage.setItem('learning-focus-fixture','1');localStorage.setItem(authKey,JSON.stringify(a));localStorage.setItem(key,JSON.stringify(baseline));}},{authKey,a:auth(A),key,baseline});
   await ctx.route('http://127.0.0.1:11434/**',route=>{ai.push(route.request().url());return route.abort()});
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user(owner);
    if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:owner===A?'Learning A':'Learning B',gender:'unset',timezone:zone,onboarded_at:today+'T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:1,xp_total:0,coins:0,trust:20,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
     if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
     if(/create_task|create_reviewed_task|create_chat_task_batch|complete_occurrence|award|adjust_trust|reward|purchase/.test(action))writes.push(action);
    }else if(['PATCH','DELETE'].includes(route.request().method()))writes.push(u.pathname);
    return route.fulfill({status:200,headers,json:data});
   });
   const b=name=>page.getByRole('button',{name,exact:true}),r=name=>page.getByRole('radio',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
   const stored=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
   await page.goto(site+'#/cards');await openProjectCard(page,'Kotlin course',{section:'Practice'});await b('Focus for 15 min').tap();await b('Pause focus').waitFor();
   await page.clock.fastForward(15*60_000);await b('Log focus session').tap();await page.getByRole('heading',{name:'Review completed focus',exact:true}).waitFor();
   const review=page.getByTestId('focus-log-review');await review.waitFor();await review.scrollIntoViewIfNeeded();
   if(process.env.LIFEQUEST_BASELINE_ONLY){await page.screenshot({path:out+'/learning-focus-before-'+w+'.png'});continue;}
   assert.equal(await r('Log focus only').getAttribute('aria-checked'),'true');assert.equal((await stored())[0].progress.length,0);
   const openChoices=()=>b('Change how to log focus').tap();
   await openChoices();await page.getByTestId('focus-credit-options').waitFor();
   await r('Record focus for Practice: Build a list').waitFor();await r('Record focus for Lesson: Read data types').waitFor();
   assert.equal(await r('Record focus for Milestone: Ship demo').count(),0);assert.equal(await r('Record focus for Skill: Kotlin basics').count(),0);
   await page.screenshot({path:out+'/learning-focus-choices-'+w+'.png'});
   await r('Record focus for Practice: Build a list').tap();assert.equal(await r('Record focus for Practice: Build a list').getAttribute('aria-checked'),'true');
   await selectedContrast(page,r('Record focus for Practice: Build a list'),w+'px selected learning credit');
   await selectedContrast(page,b('Confirm focus log'),w+'px confirm focus log');
   await review.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/learning-focus-review-'+w+'.png'});
   await b('Cancel focus review').tap();await b('Log focus session').waitFor();assert.equal((await stored())[0].progress.length,0);
   await b('Log focus session').tap();await r('Log focus only').waitFor();await openChoices();await r('Record focus for Practice: Build a list').tap();
   // A peer changed the exact source after selection: the device CAS must not overwrite its independent edit.
   if(w===390){const peer=await ctx.newPage();await peer.goto(site+'#/cards');await peer.evaluate(key=>{const c=JSON.parse(localStorage.getItem(key));c[0].learningPath[1].title='Build a revised list';localStorage.setItem(key,JSON.stringify(c));},key);await peer.close();
     await b('Confirm focus log').tap();await t('Saved cards or the review changed. Reload the cards before retrying; nothing was overwritten.').waitFor();const after=await stored();assert.equal(after[0].progress.length,0);assert.equal(after[0].learningPath[1].title,'Build a revised list');assert.ok(after[0].focusSession);
     await page.reload();await openProjectCard(page,'Kotlin course',{section:'Practice'});await b('Log focus session').tap();await openChoices();await r('Record focus for Practice: Build a revised list').tap();
   }
   const picked=w===390?'Build a revised list':'Build a list';
   const before=await stored(),beforeSession=before[0].focusSession;
   await b('Confirm focus log').tap();await b('Focus for 15 min').waitFor();
   let saved=await stored();assert.deepEqual(saved[0].learningPath,before[0].learningPath);assert.equal(saved[0].studyPlan,undefined);assert.equal(saved[0].focusSession,undefined);assert.equal(saved[0].progress.length,1);
   assert.equal(saved[0].progress[0].focusLog.learningTarget.step.title,picked);assert.equal(saved[0].progress[0].focusLog.learningTarget.step.id,'practice');
   assert.equal(saved[0].progress[0].id,beforeSession.id);assert.equal(saved[0].progress[0].focusLog.minutes,15);assert.deepEqual(saved[0].progress[0].focusLog.learningTarget.prerequisites,[{id:'basics',completedOn:'2026-12-22'}]);
   await cardSection(page,'Records');await t('Focus session: 15 min.').waitFor();await t('Learning focus: '+picked+' · Asia/Karachi').waitFor();await t('Recorded time only · learning completion unchanged').waitFor();
   await t('Learning focus: '+picked+' · Asia/Karachi').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/learning-focus-history-'+w+'.png'});
   await page.reload();await openProjectCard(page,'Kotlin course',{section:'Plan'});await b('Open learning path').tap();await t('15 min focus logged').waitFor();assert.equal(await b('Complete learning: '+picked).isEnabled(),true);assert.equal(await b('Complete learning: Ship demo').isEnabled(),false);
   await t('15 min focus logged').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/learning-focus-path-'+w+'.png'});assert.deepEqual(await stored(),saved);
   // Separate optional note remains possible, without additional learning evidence.
   await cardSection(page,'Practice');await b('Focus for 15 min').tap();await b('Pause focus').waitFor();await page.clock.fastForward(15*60_000);await b('Log focus session').tap();await r('Log focus only').waitFor();await b('Confirm focus log').tap();await b('Focus for 15 min').waitFor();
   saved=await stored();assert.equal(saved[0].progress.length,2);assert.equal(saved[0].progress[0].focusLog.learningTarget,undefined);assert.equal(saved[0].progress[1].focusLog.learningTarget.step.id,'practice');assert.deepEqual(saved[0].learningPath,before[0].learningPath);
   // Early stop is not a completion; link only actual whole minutes to
   // a ready learning step. This also tests the generic card timer.
   await b('Focus for 15 min').tap();await b('Pause focus').waitFor();await page.clock.fastForward(4*60000+5000);
   await b('End early').tap();await b('Review elapsed time').waitFor();await t('4 of 15 min').waitFor();
   const early=await stored();assert.equal(early[0].progress.length,2);assert.deepEqual(early[0].learningPath,saved[0].learningPath);
   await page.reload();await openProjectCard(page,'Kotlin course',{section:'Practice'});await b('Review elapsed time').tap();
   await page.getByRole('heading',{name:'Review elapsed focus',exact:true}).waitFor();
   await openChoices();await r('Record focus for Practice: '+picked).tap();await review.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/learning-focus-early-review-'+w+'.png'});
   await b('Confirm focus log').tap();await b('Focus for 15 min').waitFor();
   const prior=saved;saved=await stored();assert.equal(saved[0].progress.length,3);assert.deepEqual(saved[0].progress.slice(1),prior[0].progress);assert.deepEqual(saved[0].learningPath,prior[0].learningPath);
   assert.equal(saved[0].progress[0].focusLog.minutes,4);assert.equal(saved[0].progress[0].focusLog.plannedMinutes,15);
   assert.equal(saved[0].progress[0].focusLog.learningTarget.step.id,'practice');
   if(w===430){owner=B;await page.evaluate(({authKey,a})=>localStorage.setItem(authKey,JSON.stringify(a)),{authKey,a:auth(B)});await page.reload();await t('No cards yet. Add an exam or ongoing project when you’re ready.').waitFor();assert.equal(await t(picked).count(),0);owner=A;await page.evaluate(({authKey,a})=>localStorage.setItem(authKey,JSON.stringify(a)),{authKey,a:auth(A)});await page.reload();await openProjectCard(page,'Kotlin course',{section:'Records'});await page.getByTestId('progress-record-'+saved[0].progress[0].id).getByText('Learning focus: '+picked+' · Asia/Karachi',{exact:true}).waitFor();assert.equal(await t('Learning focus: '+picked+' · Asia/Karachi').count(),2);assert.deepEqual(await stored(),saved);}
   assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(ai,[]);
   console.log(w+'px project learning focus PASS: reviewed ready-only exact step evidence, no pre-save or completion/reward writes, peer conflict, note-only, reload, owner isolation, visual contrast.');
  }catch(error){console.error('Learning focus '+w+'px:',await page.locator('body').innerText().catch(()=>''));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw error;}finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
