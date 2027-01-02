const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-project-progress-history-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000493',today='2026-12-23',zone='Asia/Karachi';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'project-chat@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'};
const auth={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const key='@lifequest/project-cards/v1/'+owner;
const card=(id,title,dueDate,nextStep,extra={})=>({id,title,kind:'project',dueDate,nextStep,progress:[],...extra});
const focus={id:'focus',date:today,note:'Focus session: 15 min.',focusLog:{minutes:15,finishedAtMs:Date.parse(today+'T10:00:00+05:00'),finishedZone:zone}};
const recall={id:'recall',date:today,note:'Revision practice: 1 of 1 recalled.',revisionRound:{id:'recall',day:today,timeZone:zone,answers:[{question:{id:'q',prompt:'Regression question',answer:'Hidden recall answer'},recalled:true}]}};
const plain={id:'p',date:today,note:'Read the outline'};
const old=Array.from({length:14},(_,i)=>({id:'old'+i,date:'2026-12-22',note:'Old note '+(i+1)}));
const original=card('project','Software testing','2027-02-01','Review',{progress:[plain,focus,recall,...old]});
const baseline=[original,card('exam','Other exam','2027-02-03','Study',{kind:'exam'})];
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.LIFEQUEST_CHROMIUM_PATH||undefined});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],writes=[],ai=[],taskLookups=[];
 let currentUser=user;
 try{
  page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(today+'T10:00:00+05:00')});
  await page.addInitScript(({auth,key,baseline})=>{
   if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(auth));
   if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(baseline));
  },{auth,key,baseline});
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
    if(action==='review_chat_move_sources')taskLookups.push(args.p_title);
    if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
    else if(/(uncomplete_occurrence|complete_occurrence|create_task|move_reviewed|adjust_trust|award|purchase|delete_task)/.test(action))writes.push(action);
   }else if(method==='PATCH'||method==='DELETE')writes.push(u.pathname);
   return route.fulfill({status:200,headers,json:data});
  });
  const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true});

  const stored=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
  const history=page.getByTestId('project-progress-history'),review=page.getByTestId('project-note-review'),records=page.getByRole('tab',{name:'Card records',exact:true});
  const go=async()=>{await page.goto(site+'#/cards');await page.getByTestId('project-library-card-project').tap();await records.tap();await history.waitFor();};
  const tab=name=>history.getByRole('tab',{name,exact:true}),row=id=>page.getByTestId('progress-record-'+id);
  await go();await t('17 saved records. Your notes, focus and recall.').waitFor();
  assert.equal(await history.locator('[data-testid^="progress-record-"]').count(),10);
  await history.getByRole('heading',{name:'Progress history'}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/history-'+w+'.png'});
  await b('Show more progress records (7)').tap();assert.equal(await history.locator('[data-testid^="progress-record-"]').count(),17);
  await tab('Focus').tap();await row('focus').waitFor();assert.equal(await history.locator('[data-testid^="progress-record-"]').count(),1);assert.equal(await row('focus').getByRole('button',{name:/Edit progress note|Remove progress note/}).count(),0);
  await tab('Recall').tap();await row('recall').waitFor();assert.equal(await t('Hidden recall answer').count(),0);await b('View recall details').tap();await t('Answer: Hidden recall answer').waitFor();assert.equal(await row('recall').getByRole('button',{name:/Edit progress note|Remove progress note/}).count(),0);
  await f('Search progress records').fill('Hidden recall answer');await t('No saved records match this filter.').waitFor();await b('Clear history filters').tap();
  await tab('Notes').tap();await f('Search progress records').fill('Old note');await t('14 records').waitFor();assert.equal(await history.locator('[data-testid^="progress-record-"]').count(),10);
  await b('Show more progress records (4)').tap();assert.equal(await history.locator('[data-testid^="progress-record-"]').count(),14);await b('Clear history filters').tap();
  assert.deepEqual(await stored(),baseline);
  // The exact ordinary editor shares Chat duplicate and calendar checks.
  await history.getByRole('button',{name:'Log progress',exact:true}).tap();await f('Progress note').fill('   Read  the outline   ');await b('Save progress').tap();await t('This progress note is already saved for today.').waitFor();assert.deepEqual(await stored(),baseline);await b('Cancel note').tap();
  await history.getByRole('button',{name:'Log progress',exact:true}).tap();await f('Progress note').fill('Authored working note');await b('Save progress').tap();await t('Progress note saved for 23 Dec 2026. No tasks or rewards changed.').waitFor();const added=await stored(),entry=added[0].progress[0];
  assert.equal(entry.note,'Authored working note');assert.equal(entry.date,today);assert.deepEqual(added[0].progress.slice(1),baseline[0].progress);
  await b('Edit progress note: Authored working note').tap();await review.waitFor();await f('Edit saved progress note').fill('Corrected working note');assert.equal(await b('File evidence').count(),0);assert.equal(await b('Open reference links').count(),0);
  await review.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/note-edit-'+w+'.png'});
  await page.getByRole('tab',{name:'Card plan',exact:true}).tap();await t('Leave this unfinished draft?').waitFor();await b('Keep editing').tap();assert.equal(await f('Edit saved progress note').inputValue(),'Corrected working note');
  await b('Save edited progress note').tap();await t('Progress note updated. Original date and other records are unchanged.').waitFor();const edited=await stored();
  assert.deepEqual(edited[0].progress[0],{...entry,note:'Corrected working note'});assert.deepEqual(edited[0].progress.slice(1),baseline[0].progress);
  await b('Remove progress note: Corrected working note').tap();await review.waitFor();await b('Keep progress note').tap();assert.deepEqual(await stored(),edited);
  await b('Remove progress note: Corrected working note').tap();await review.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/note-remove-'+w+'.png'});await b('Confirm remove progress note').tap();await t('Progress note removed. Focus and recall records are unchanged.').waitFor();assert.deepEqual(await stored(),baseline);
  // Earlier authored progress has an explicit selected date and actual
  // entry date, not an inferred completion or backdated timer.
  await history.getByRole('button',{name:'Log progress',exact:true}).tap();await b('Record an earlier day').tap();
  assert.equal(await f('Date of progress note').inputValue(),'2026-12-22');
  await f('Progress note').fill('Earlier working note');await f('Date of progress note').fill('2026-12-24');
  await t('Choose a real note date no later than today.').waitFor();assert.equal(await b('Save progress').isDisabled(),true);assert.deepEqual(await stored(),baseline);
  await f('Date of progress note').fill('2026-02-31');assert.equal(await b('Save progress').isDisabled(),true);
  await b('Use today instead').tap();assert.equal(await f('Date of progress note').count(),0);
  await b('Record an earlier day').tap();await t('Dated 22 Dec 2026 · recorded 23 Dec 2026.').waitFor();
  await page.getByTestId('progress-note-date').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/note-earlier-review-'+w+'.png'});
  await b('Cancel note').tap();assert.deepEqual(await stored(),baseline);
  await history.getByRole('button',{name:'Log progress',exact:true}).tap();await b('Record an earlier day').tap();await f('Progress note').fill('Earlier working note');
  await b('Save progress').tap();await t('Progress note saved for 22 Dec 2026. No tasks or rewards changed.').waitFor();
  const backdated=await stored(),back=backdated[0].progress[0];assert.deepEqual(back,{id:back.id,date:'2026-12-22',note:'Earlier working note',recordedOn:today});
  assert.deepEqual(backdated[0].progress.slice(1),baseline[0].progress);assert.deepEqual(backdated[1],baseline[1]);
  await page.reload();await b('Open card: Software testing').tap();await records.tap();await row(back.id).getByText('Recorded later on 23 Dec 2026 · Personal note',{exact:true}).waitFor();
  await row(back.id).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/note-earlier-saved-'+w+'.png'});
  await b('Remove progress note: Earlier working note').tap();await b('Confirm remove progress note').tap();await t('Progress note removed. Focus and recall records are unchanged.').waitFor();assert.deepEqual(await stored(),baseline);
  if(w===390){
   await b('Edit progress note: Read the outline').tap();await f('Edit saved progress note').fill('Old draft from first tab');
   const peer=await ctx.newPage();await peer.goto(site+'#/cards');const newest=await peer.evaluate(key=>{const cards=JSON.parse(localStorage.getItem(key));cards[0].progress.find(e=>e.id==='p').note='Newer peer note';localStorage.setItem(key,JSON.stringify(cards));return cards;},key);
   await b('Save edited progress note').tap();await t('Saved cards or the review changed. Reload the cards before retrying; nothing was overwritten.').waitFor();assert.deepEqual(await stored(),newest);await peer.close();
   await b('Try again').tap();await t('This saved note changed or is no longer available. Cancel and open a fresh review.').waitFor();assert.equal(await b('Save edited progress note').isDisabled(),true);assert.equal(await f('Edit saved progress note').inputValue(),'Old draft from first tab');await b('Cancel progress edit').tap();
   await b('Remove progress note: Newer peer note').tap();const peer2=await ctx.newPage();await peer2.goto(site+'#/cards');const last=await peer2.evaluate(key=>{const cards=JSON.parse(localStorage.getItem(key));cards[0].progress.find(e=>e.id==='p').note='Latest peer version';localStorage.setItem(key,JSON.stringify(cards));return cards;},key);
   await b('Confirm remove progress note').tap();await t('Saved cards or the review changed. Reload the cards before retrying; nothing was overwritten.').waitFor();assert.deepEqual(await stored(),last);await peer2.close();await b('Try again').tap();
   await t('This saved note changed or is no longer available. Cancel and open a fresh review.').waitFor();assert.equal(await b('Confirm remove progress note').isDisabled(),true);await b('Keep progress note').tap();await t('Latest peer version').waitFor();assert.deepEqual(await stored(),last);
  }
  if(w===430){
   await history.getByRole('button',{name:'Log progress',exact:true}).tap();await f('Progress note').fill('Do not move date');await page.clock.fastForward(16*60*60*1000);
   await t('The saved card or profile calendar changed. Cancel and open a fresh review. Nothing was saved.').waitFor();assert.equal(await b('Save progress').isDisabled(),true);assert.deepEqual(await stored(),baseline);await b('Cancel note').tap();
   const other={...user,id:'00000000-0000-4000-8000-000000000494',email:'other-project@example.invalid'},otherAuth={...auth,user:other,access_token:'other-qa-test-only',refresh_token:'other-qa-no-refresh'},otherKey='@lifequest/project-cards/v1/'+other.id;
   const otherCard=card('other','Other owner project','2027-02-02','Private',{progress:[{id:'op',date:today,note:'Other private note'}]});currentUser=other;
   await page.evaluate(({otherAuth,otherKey,otherCard})=>{localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(otherAuth));localStorage.setItem(otherKey,JSON.stringify([otherCard]));},{otherAuth,otherKey,otherCard});
   await page.reload();await b('Open card: Other owner project').tap();await records.tap();await t('Other private note').waitFor();assert.equal(await t('Read the outline').count(),0);assert.deepEqual(await stored(),baseline);
  }
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(ai,[]);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),true);
  console.log(w+'px project progress history: exact record filters/paging, structured records protected, duplicate and day guard, reviewed edit/remove, peer and owner isolation, no model/task/reward writes PASS');
 }catch(error){console.error('Progress history '+w+'px:',await page.locator('body').innerText().catch(()=>''));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw error;}finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
