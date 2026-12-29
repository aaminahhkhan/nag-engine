const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-catchup-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000831',today='2026-12-23',tomorrow='2026-12-24',later='2026-12-31',zone='Asia/Karachi';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'catchup@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'},session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const item=(id,topic,day,minutes,more={})=>({id,topic,day,minutes,complete:false,onAgenda:true,...more});
const cards=[{id:'urgent',title:'Software testing',kind:'exam',dueDate:tomorrow,nextStep:'',progress:[],studyPlan:{targetMinutes:60,sessions:[
 item('first','Arrays','2026-12-22',20,{plannedTime:'19:00',reminderTime:'19:00'}),
 item('second','Graphs','2026-12-21',30,{onAgenda:false}),
 item('done','Proofs','2026-12-22',5,{complete:true})]}},
 {id:'later',title:'Networks',kind:'exam',dueDate:'2027-01-29',nextStep:'',progress:[],studyPlan:{targetMinutes:90,sessions:[
 item('later-first','Routing','2026-12-20',20),item('future','Switching','2026-12-26',15,{plannedTime:'18:00',reminderTime:'18:00'})]}}];
const store='@lifequest/project-cards/v1/'+owner,privateKey='@lifequest/protected-time/v1/'+owner;
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,780],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'});
  const page=await ctx.newPage(),errors=[],writes=[],external=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.clock.install({time:new Date(today+'T16:00:00+05:00')});
   await page.addInitScript(({session,cards,store,privateKey,w,tomorrow})=>{
    if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session));
    if(!localStorage.getItem(store))localStorage.setItem(store,JSON.stringify(cards));
    if(!localStorage.getItem(privateKey))localStorage.setItem(privateKey,JSON.stringify({version:1,entries:w===430?[{id:'protected-rest',title:'Rest',kind:'rest',day:tomorrow,time:'18:45',minutes:45}]:[]}));
   },{session,cards,store,privateKey,w,tomorrow});
   await ctx.route('**/*',async route=>{
    const u=new URL(route.request().url()),method=route.request().method();
    if(u.origin===new URL(site).origin)return route.continue();
    if(u.origin!=='https://lifequest-demo.invalid'){external.push(u.origin);return route.abort();}
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(method==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user;
    if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={user_id:owner,level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.includes('/rpc/')){data={};const action=u.pathname.split('/').at(-1);
     if(/(complete_occurrence|uncomplete_occurrence|create_task|adjust_trust|award|purchase|claim_reward)/.test(action))writes.push(action);
    }else if(method==='PATCH')writes.push(u.pathname);
    return route.fulfill({status:200,headers,json:data});
   });
   const root=page.getByTestId('study-catch-up-review'),b=n=>root.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),field=n=>root.getByLabel('Free minutes '+n,{exact:true});
   const saved=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),store);
   const send=async()=>{await page.getByRole('textbox',{name:'Message X'}).fill('Help me catch up on study');await page.getByRole('button',{name:'Send message',exact:true}).tap();await root.waitFor()};
   await page.goto(site+'#/chat');await page.getByRole('textbox',{name:'Message X'}).waitFor();await t('Rules · Local AI optional').waitFor();
   const composer=page.getByRole('textbox',{name:'Message X'}),chatButton=n=>page.getByRole('button',{name:n,exact:true});
   const say=async msg=>{await composer.fill(msg);await chatButton('Send message').tap();};
   const returnPanel=page.getByTestId('chat-return-choice');
   const returnBaseline=await saved();
   await say('I missed three days');await returnPanel.waitFor();
   await returnPanel.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/gentle-return-'+w+'.png'});
   assert.deepEqual(await saved(),returnBaseline);
   for(const label of ['Review today','Review the last 3 days','Review one missed study session','Not now']){
    const box=await returnPanel.getByRole('button',{name:label,exact:true}).boundingBox();assert(box&&box.height>=44&&box.width>=44);
   }
   await returnPanel.getByRole('button',{name:'Not now',exact:true}).tap();assert.equal(await returnPanel.count(),0);
   await say('I missed three days');await returnPanel.waitFor();
   await page.clock.fastForward(121000);await returnPanel.waitFor({state:'detached'});
   await say('I missed three days');await returnPanel.waitFor();
   await composer.fill('unsent thought');await returnPanel.getByRole('button',{name:'Review one missed study session',exact:true}).tap();
   await root.getByText('One small study step',{exact:true}).waitFor();assert.equal(await composer.inputValue(),'unsent thought');
   await field('Today').fill('35');
   assert.equal(await root.getByRole('textbox').count(),1);await b('Next study date').tap();
   await field('24 Dec 2026').fill('25');assert.equal(await field('Today').count(),0);
   await b('Previous study date').tap();assert.equal(await field('Today').inputValue(),'35');
   await root.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/gentle-return-time-'+w+'.png'});
   await b('Review one session').tap();
   await root.getByText('Review one move',{exact:true}).waitFor();
   assert.equal(await root.getByRole('checkbox').count(),1);
   await root.getByText(/Only one fitting session is suggested/).waitFor();
   await root.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/gentle-return-one-'+w+'.png'});
   assert.deepEqual(await saved(),returnBaseline);await b('Leave it as is').tap();assert.deepEqual(await saved(),returnBaseline);
   await say('I missed three days');await returnPanel.waitFor();await returnPanel.getByRole('button',{name:'Review today',exact:true}).tap();
   await page.getByRole('button',{name:'← Home',exact:true}).waitFor();
   await page.goto(site+'#/chat');await composer.waitFor();
   assert.deepEqual(await saved(),returnBaseline);
   await send();await root.getByText('STEP 1 OF 2 · YOUR TIME',{exact:true}).waitFor();
   await root.evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));await page.screenshot({path:out+'/catch-up-opening-'+w+'.png'});
   const baseline=await saved(),privateBaseline=await page.evaluate(k=>localStorage.getItem(k),privateKey);
   const before=await b('Review catch-up plan').boundingBox();assert(before&&before.height>=44&&before.width>=44);
   assert.equal(await root.getByTestId('catch-up-time-summary').getByText('0 min',{exact:true}).count(),1);
   if(w===320){
    await b('Review catch-up plan').tap();await t('No time entered. Leave your schedule as-is, or enter free minutes for a day.').waitFor();
    await field('Today').fill('241');await b('Review catch-up plan').tap();await t('Use a whole number from 0 to 240 for each day.').waitFor();
    assert.deepEqual(await saved(),baseline);
   }
   if(w===390){
    await b('Show second week').tap();await field('31 Dec 2026').fill('30');await b('Show one week').tap();
    assert.equal(await field('31 Dec 2026').count(),0);assert.equal(await root.getByTestId('catch-up-time-summary').getByText('0 min',{exact:true}).count(),1);
    await b('Show second week').tap();assert.equal(await field('31 Dec 2026').inputValue(),'30');
    await b('Review catch-up plan').tap();await root.getByRole('checkbox',{name:'Move Routing',exact:true}).waitFor();
    assert.equal(await root.getByRole('checkbox').count(),1);assert.deepEqual(await saved(),baseline);
    const peer=await ctx.newPage();await peer.goto(site);
    await peer.evaluate(k=>{const v=JSON.parse(localStorage.getItem(k));v[1].studyPlan.sessions[0].minutes=21;localStorage.setItem(k,JSON.stringify(v))},store);
    await b('Save selected moves').tap();await t('Your study plan or private commitments changed. Go back and review a fresh draft. Nothing moved.').waitFor();
    const changed=await saved();assert.equal(changed[1].studyPlan.sessions[0].minutes,21);assert.equal(changed[1].studyPlan.sessions[0].day,'2026-12-20');await peer.close();
    await page.reload();await page.getByRole('textbox',{name:'Message X'}).waitFor();await send();await b('Show second week').tap();await field('31 Dec 2026').fill('30');
    await b('Review catch-up plan').tap();await root.getByRole('checkbox',{name:'Move Routing',exact:true}).waitFor();
    await root.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/catch-up-second-week-'+w+'.png'});
    await b('Save selected moves').tap();await t('Moved one study session. Your other plans stayed put.').waitFor();
    const final=await saved();assert.equal(final[1].studyPlan.sessions[0].day,later);assert.equal(final[1].studyPlan.sessions[0].minutes,21);assert.deepEqual(final[0],baseline[0]);
   }else{
    await field('Today').fill('35');await field('24 Dec 2026').fill('25');
    await root.getByTestId('catch-up-time-summary').getByText('60 min',{exact:true}).waitFor();
    await root.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/catch-up-time-'+w+'.png'});
    await b('Review catch-up plan').tap();await root.getByRole('checkbox',{name:'Move Graphs',exact:true}).waitFor();
    const pick=root.getByRole('checkbox',{name:'Move Arrays',exact:true});
    await pick.waitFor();assert.equal(await pick.getAttribute('aria-checked'),'true');
    assert.deepEqual(await saved(),baseline);
    await root.getByRole('checkbox',{name:'Move Graphs',exact:true}).tap();await root.getByTestId('catch-up-move-summary').getByText('1 selected · 20 min',{exact:true}).waitFor();
    assert.equal(await root.getByRole('checkbox',{name:'Move Graphs',exact:true}).getAttribute('aria-checked'),'false');
    assert.equal(await pick.getAttribute('aria-checked'),'true');
    await root.getByText(/Clears old 19:00 reminder. New session is untimed/).waitFor();
    const surface=locator=>locator.evaluate(el=>getComputedStyle(el).backgroundColor);
    assert.equal(await surface(pick),'rgb(220, 238, 230)');assert.equal(await surface(root.getByRole('checkbox',{name:'Move Graphs',exact:true})),'rgb(233, 225, 239)');
    assert.notEqual(await surface(b('Save selected moves')),await surface(b('Leave it as is')));
    for(const target of [pick,b('Save selected moves'),b('Change available time'),b('Leave it as is')]){
     const rect=await target.boundingBox();assert(rect&&rect.width>=44&&rect.height>=44,'Real review control must have a 44px target');
    }
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await root.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/catch-up-review-'+w+'.png'});
    if(w===320){
     await pick.tap();assert.equal(await b('Save selected moves').isEnabled(),false);await pick.tap();
     await b('Change available time').tap();assert.equal(await field('Today').inputValue(),'35');assert.deepEqual(await saved(),baseline);
     await b('Review catch-up plan').tap();await root.getByRole('checkbox',{name:'Move Graphs',exact:true}).tap();
    }
    await b('Save selected moves').tap();await t('Moved one study session. Your other plans stayed put.').waitFor();
    const final=await saved(),a=final[0].studyPlan.sessions.find(s=>s.id==='first');
    assert.equal(a.day,tomorrow);assert.equal(a.plannedTime,null);assert.equal(a.reminderTime,null);
    for(const id of ['second','done'])assert.deepEqual(final[0].studyPlan.sessions.find(s=>s.id===id),baseline[0].studyPlan.sessions.find(s=>s.id===id));
    assert.deepEqual(final[1],baseline[1]);
   }
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),privateKey),privateBaseline);
   assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
   await page.reload();await page.getByRole('textbox',{name:'Message X'}).waitFor();const restored=await saved();
   assert.equal(w===390?restored[1].studyPlan.sessions[0].day:restored[0].studyPlan.sessions[0].day,w===390?later:tomorrow);
   if(w===430){
    // While a second explicit preview is open, a profile-day rollover must
    // invalidate it rather than silently reinterpret previously entered days.
    await send();await field('Today').fill('35');await b('Review catch-up plan').tap();await root.getByText('STEP 2 OF 2 · REVIEW',{exact:true}).waitFor();
    await page.clock.setSystemTime(new Date(tomorrow+'T00:01:00+05:00'));
    await page.clock.fastForward(2*60000);
    await t('Your account date or time zone changed. Close this review and start again. Nothing moved.').waitFor();
    assert.equal(await b('Save selected moves').count(),0);assert.deepEqual(await saved(),restored);
    await b('Leave it as is').tap();
   }
   if(w!==430){
    await say('I was away for 3 days');await returnPanel.waitFor();
    await returnPanel.getByRole('button',{name:'Review one missed study session',exact:true}).tap();
    await field('Today').fill('120');await b('Review one session').tap();
    await root.getByText('Review one move',{exact:true}).waitFor();
    const choices=root.getByRole('checkbox');assert.equal(await choices.count(),1);
    const chosen=(await choices.first().getAttribute('aria-label')).replace(/^Move /,'');
    const old=await saved();const expected=structuredClone(old);
    const target=expected.flatMap(x=>x.studyPlan.sessions).find(x=>x.topic===chosen);
    assert(target&&!target.complete&&target.day<today);Object.assign(target,{day:today,reminderTime:null,...(target.plannedTime!==undefined?{plannedTime:null}:{})});
    await b('Save this study move').tap();await t('Moved one study session. Your other plans stayed put.').last().waitFor();
    await root.waitFor({state:'detached'});
    const actual=await saved();assert.deepEqual(actual,expected);
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),privateKey),privateBaseline);
    assert.deepEqual(writes,[]);await page.reload();await composer.waitFor();assert.deepEqual(await saved(),expected);
   }
   console.log('Catch-up '+w+'px PASS: actual X route, exact availability/review/selection, '+(w===390?'second week and changed-source refusal':w===430?'old time cleared despite destination protected rest':'validation, no writes before explicit save')+', cold restore and no rewards.');
  }catch(e){await page.screenshot({path:out+'/catch-up-failure-'+w+'.png'}).catch(()=>{});console.log({errors,writes,external});throw e;}finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
