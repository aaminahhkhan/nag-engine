const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const baseline=process.env.LIFEQUEST_EXPECT_AGENDA_GAP==='1';
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-agenda-filter-shots';
fs.mkdirSync(out,{recursive:true});
const A='00000000-0000-4000-8000-000000000861',day='2026-12-24',zone='Asia/Karachi';
const user={id:A,aud:'authenticated',role:'authenticated',email:'agenda-filter@example.invalid',app_metadata:{},user_metadata:{},created_at:day+'T00:00:00Z'};
const auth={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.LIFEQUEST_CHROMIUM_PATH||undefined});
 try{for(const[w,h]of(baseline?[[390,844]]:[[320,700],[390,844],[430,900]])){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'});
  const page=await ctx.newPage(),mutations=[],errors=[];
  let currentDay=day,empty=false;
  const tasks=[{id:'a',title:'Grade 10 Physics test',effort:3,important:true},{id:'b',title:'Read software notes',effort:1,important:false},{id:'c',title:'Grade 10 answer key',effort:2,important:true},{id:'d',title:'Old skipped task',effort:1,important:true},{id:'e',title:'Prepare tuition notes',effort:2,important:false}].map(r=>({...r,kind:'one_off',schedule_time:null,duration_min:r.id==='b'?null:r.id==='a'?35:20}));
  const status={a:'pending',b:'pending',c:'done',d:'skipped',e:'pending'};
  try{
   page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(day+'T10:00:00+05:00')});
   await page.addInitScript(auth=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(auth));},auth);
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(method==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user;
    if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:A,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:25,coins:7,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.endsWith('/rest/v1/tasks'))data=empty?[]:tasks;
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+currentDay&&!empty)data=tasks.map(task=>({id:'occ-'+task.id,task_id:task.id,occurrence_date:currentDay,status:status[task.id],xp_awarded:0,coins_awarded:0,scheduled_at:null}));
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
     if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
     if(action==='complete_occurrence'||action==='uncomplete_occurrence'){
      const id=args.p_occurrence_id??args.occurrence_id;assert(id?.startsWith('occ-'),JSON.stringify(args));mutations.push([action,id]);status[id.slice(4)]=action==='complete_occurrence'?'done':'pending';
      data={occurrence_id:id,xp_total:25,coins:7,level:2,xp_awarded:0,coins_awarded:0,earning_model:'focus',daily_reward_limited:false};
     }
    }
    return route.fulfill({status:200,headers,json:data});
   });
   const b=name=>page.getByRole('button',{name,exact:true}),r=name=>page.getByRole('radio',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),task=title=>page.getByRole('checkbox',{name:new RegExp(title)}),filter=page.getByTestId('agenda-task-filter'),query=page.getByRole('textbox',{name:"Search today's tasks"});
   await page.goto(site+'#/agenda');await filter.waitFor();await t('1 of 4 done').waitFor();
   const dock=await b('Add task').boundingBox();assert(dock&&dock.height>=44&&dock.y+dock.height<=h);
   assert.equal(await filter.getByRole('radio').count(),0,'Task filters stay collapsed until requested');
   await page.screenshot({path:out+'/agenda-focused-'+w+'.png'});
   const completed=task('Grade 10 answer key'),skipped=task('Old skipped task');
   if(baseline){assert.match(await completed.getAttribute('aria-label'),/Urgent/);assert.match(await skipped.getAttribute('aria-label'),/Urgent/);await skipped.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/agenda-settled-before-'+w+'.png'});console.log('Actual Agenda baseline: settled important rows falsely presented as urgent');continue;}
   assert(!/Urgent/.test(await completed.getAttribute('aria-label')));assert(!/Urgent/.test(await skipped.getAttribute('aria-label')));
   const tone=async locator=>locator.evaluate(el=>getComputedStyle(el.closest('[data-testid^="agenda-task-row-"]')).backgroundColor);
   assert.notEqual(await tone(completed),await tone(skipped),'Done and skipped need distinct semantic surfaces');
   await skipped.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/agenda-settled-after-'+w+'.png'});
   await filter.scrollIntoViewIfNeeded();
   if(w===430){await b('Filter & find').focus();await page.keyboard.press('Enter');}else await b('Filter & find').tap();
   assert.equal(await filter.getByRole('radio').count(),4);
   const controls=await Promise.all(['Show all tasks','Show open tasks','Show done tasks','Show skipped tasks'].map(name=>r(name).boundingBox()));controls.push(await b('Find tasks').boundingBox());
   assert(controls.every(x=>x&&x.height>=44&&x.width>=44),'All task controls have usable tap targets');assert(Math.max(...controls.map(x=>x.y))-Math.min(...controls.map(x=>x.y))<=1,'Status and Find stay on one row even with skipped history at narrow widths');
   assert.equal(await task('Old skipped task').isEnabled(),false);
   await b('Filter by effort and time').tap();
   await r('Filter important').tap();await t('Showing 3 of 5 tasks').waitFor();assert.equal(await task('Read software notes').count(),0);
   await r('Show open tasks').tap();await t('Showing 1 of 5 tasks').waitFor();assert.equal(await task('Grade 10 Physics test').count(),1);
   await r('Filter light effort').tap();await t('Showing 2 of 5 tasks').waitFor();assert.equal(await task('Read software notes').count(),1);
   await r('Filter 25 min or less').tap();await t('Showing 1 of 5 tasks').waitFor();assert.equal(await task('Prepare tuition notes').count(),1);assert.equal(await task('Read software notes').count(),0);
   await r('Filter needs details').tap();await t('Showing 1 of 5 tasks').waitFor();assert.equal(await task('Read software notes').count(),1);assert.equal(await task('Old skipped task').count(),0);
   const works=await Promise.all(['Filter any task','Filter important','Filter light effort','Filter 25 min or less','Filter needs details'].map(name=>r(name).boundingBox()));
   assert(works.every(x=>x&&x.height>=44&&x.width>=44));assert(!await filter.evaluate(node=>node.scrollWidth>node.clientWidth));
   await r('Filter needs details').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/agenda-work-filters-'+w+'.png'});
   await b('Clear task filters').tap();await b('Filter by effort and time').tap();await t('All 5 tasks').waitFor();assert.deepEqual(mutations,[]);

   await task('Grade 10 Physics test').waitFor();assert.equal(await r('Show all tasks').getAttribute('aria-checked'),'true');
   await r('Show open tasks').tap();await t('Showing 3 of 5 tasks').waitFor();assert.equal(await task('Grade 10 answer key').count(),0);
   await b('Find tasks').tap();await query.fill('GRADE  10');await t('Showing 1 of 5 tasks').waitFor();assert.equal(await task('Read software notes').count(),0);assert.equal(await task('Grade 10 Physics test').count(),1);
   await page.screenshot({path:out+'/agenda-search-'+w+'.png'});
   await b('Filter & find').tap();assert.equal(await query.count(),0);await t('Showing 1 of 5 tasks').waitFor();assert.equal(await task('Read software notes').count(),0);
   await b('Filter & find').tap();assert.equal(await query.inputValue(),'GRADE  10');
   assert.deepEqual(mutations,[]);
   await task('Grade 10 Physics test').tap();await t('2 of 4 done').waitFor();await t('No matching tasks').waitFor();assert.equal(await task('Grade 10 Physics test').count(),0);
   await r('Show done tasks').tap();await t('Showing 2 of 5 tasks').waitFor();assert.equal(await task('Grade 10 Physics test').getAttribute('aria-checked'),'true');assert(!/Urgent/.test(await task('Grade 10 Physics test').getAttribute('aria-label')));
   await task('Grade 10 Physics test').tap();await t('1 of 4 done').waitFor();assert.equal(await task('Grade 10 Physics test').count(),0);
   await b('Clear task filters').tap();await task('Grade 10 Physics test').waitFor();assert.equal(await query.count(),0);assert.equal(await task('Old skipped task').count(),1);
   await r('Show skipped tasks').tap();await t('Showing 1 of 5 tasks').waitFor();assert.equal(await task('Old skipped task').count(),1);assert.equal(await task('Grade 10 answer key').count(),0);
   await b('Clear task filters').tap();await b('Find tasks').tap();await query.fill('no match ever');await t('No matching tasks').waitFor();await b('Clear task filters').tap();assert.equal(await task('Grade 10 Physics test').count(),1);
   await r('Show done tasks').tap();await b('Plan or rest').tap();await page.getByText('Plan your day',{exact:true}).waitFor();assert.equal(await filter.count(),0);await b('Back to tasks').tap();assert.equal(await filter.getByRole('radio').count(),0);await b('Filter & find').tap();assert.equal(await r('Show all tasks').getAttribute('aria-checked'),'true');
   await r('Show skipped tasks').tap();await page.getByRole('tab',{name:'Coming up',exact:true}).tap();await page.getByRole('tab',{name:'Today',exact:true}).tap();assert.equal(await filter.getByRole('radio').count(),0);await b('Filter & find').tap();assert.equal(await r('Show all tasks').getAttribute('aria-checked'),'true');
   assert.deepEqual(mutations,[['complete_occurrence','occ-a'],['uncomplete_occurrence','occ-a']]);assert.deepEqual(await b('Add task').boundingBox(),dock);
   await filter.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/agenda-status-'+w+'.png'});
   await r('Show skipped tasks').tap();await page.reload();await filter.waitFor();assert.equal(await filter.getByRole('radio').count(),0);await b('Filter & find').tap();assert.equal(await r('Show all tasks').getAttribute('aria-checked'),'true');
   empty=true;await b('Refresh').tap();await t('No tasks today').waitFor();assert.equal(await filter.count(),0);await b('Add your first task').tap();await page.getByRole('textbox',{name:'Task title'}).waitFor();assert.deepEqual(mutations,[['complete_occurrence','occ-a'],['uncomplete_occurrence','occ-a']]);
   assert.deepEqual(errors,[]);console.log(w+'px Agenda filters: full counts, search, status, exact complete/undo, skipped history, reset and empty-state entry PASS');
  }catch(e){console.error(await page.locator('body').innerText().catch(()=>''));throw e;}finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
