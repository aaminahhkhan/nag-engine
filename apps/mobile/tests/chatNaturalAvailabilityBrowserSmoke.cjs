const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-natural-availability-shots';
fs.mkdirSync(out,{recursive:true});
const today='2026-12-23',owner='00000000-0000-4000-8000-000000000071';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'availability-fixture@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
const session={access_token:'offline-qa-test-only',refresh_token:'fixture-only',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const altTheme=process.env.LIFEQUEST_AVAILABILITY_THEME==='plum_glow'?'plum_glow':null;
const message='Tell me how much time is actually free right now (up to 4 hours), after your commitments. For later, choose a day and time in Agenda. Nothing moved.';
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const [w,h] of [[320,700],[390,844],[430,900]].filter(([width])=>!process.env.LIFEQUEST_QA_WIDTH||width===Number(process.env.LIFEQUEST_QA_WIDTH))){
  const ctx=await browser.newContext({viewport:{width:w,height:h},timezoneId:w===430?'UTC':'Asia/Karachi',locale:'en-GB',isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'});
  const page=await ctx.newPage(),errors=[],writes=[],external=[],events=[];
  try{
   await page.clock.install({time:new Date(today+'T11:00:00+05:00')});
   page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(s=>{if(location.hostname==='127.0.0.1')localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s));},session);
   await ctx.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();
    if(u.hostname!=='lifequest-demo.invalid'){external.push(u.origin);return route.abort();}
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(req.method()==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user;
    if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:'Nora',gender:'unset',timezone:'Asia/Karachi',onboarded_at:today+'T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,...(altTheme?{user_id:owner,level:3,title_level_reached:3,equipped_theme:altTheme}:{})};
    if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine')data=[
     {id:'task1',title:'Read a chapter',kind:'one_off',effort:2,important:false,schedule_time:null,duration_min:10},
     {id:'task2',title:'Tuition class',kind:'one_off',effort:2,important:true,schedule_time:'13:00:00',duration_min:60}];
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+today)data=[
     {id:'occ1',task_id:'task1',occurrence_date:today,status:'pending',xp_awarded:0,coins_awarded:0,scheduled_at:null},
     {id:'occ2',task_id:'task2',occurrence_date:today,status:'pending',xp_awarded:0,coins_awarded:0,scheduled_at:today+'T08:00:00.000Z'}];
    if(u.pathname.endsWith('/rest/v1/events'))data=events.slice().reverse();
    if(u.pathname.includes('/rpc/')){
      const action=u.pathname.split('/').at(-1),args=req.postDataJSON()??{};data={};
      if(action==='log_owned_event'){if(!events.some(e=>e.client_event_id===args.p_client_event_id))events.push({id:args.p_client_event_id,client_event_id:args.p_client_event_id,received_at:args.p_occurred_at,occurred_at:args.p_occurred_at,type:args.p_type,payload:args.p_payload,screen:args.p_screen});data={client_event_id:args.p_client_event_id,logged:true};}
      if(/create_task|complete_occurrence|adjust_trust|award|purchase|move_task|release_protected|create_reviewed_task/.test(action))writes.push(action);
    }else if(req.method()==='PATCH'||req.method()==='DELETE')writes.push(req.method()+' '+u.pathname);
    return route.fulfill({status:200,headers,json:data});
   });
   const b=name=>page.getByRole('button',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),f=name=>page.getByRole('textbox',{name,exact:true});
   await page.goto(site+'#/chat');await f('Message X').waitFor();await page.clock.runFor(1000);
   const send=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
   const leaving=page.getByRole('heading',{name:'Leaving check-in',exact:true});
   // Baseline visual check is available before the new parser paths.
   await send('I’m leaving uni right now');await leaving.waitFor();await page.screenshot({path:out+'/leaving-initial-'+w+'.png'});await b('Cancel check-in').tap();await leaving.waitFor({state:'hidden'});
   await send('I need to sleep');await page.getByText(/Your plan stays as it is\./).waitFor();assert.equal(await f('Draft task title').count(),0);assert.equal(await b('Ask local AI').count(),0);await page.screenshot({path:out+'/sleep-is-not-task-'+w+'.png'});
   await send('I’ve got half an hour free, but I’m tired.');await b('Rest').waitFor();await b('Suggest a task').waitFor();await b('Leave it open').waitFor();
   const choicePanel=page.getByTestId('chat-free-time-choice');await choicePanel.waitFor();await choicePanel.getByRole('heading',{name:'Your free time',exact:true}).waitFor();
   const choiceColors=['rgb(220, 238, 230)','rgb(224, 234, 241)','rgb(233, 225, 239)'];
   for(const [index,label] of ['Rest','Suggest a task','Leave it open'].entries()){const control=choicePanel.getByRole('button',{name:label,exact:true});const box=await control.boundingBox();assert(box&&box.width>=44&&box.height>=44&&box.x>=0&&box.x+box.width<=w);assert.equal(await control.evaluate(e=>getComputedStyle(e).backgroundColor),choiceColors[index]);}
   await page.screenshot({path:out+'/free-choice-'+w+'.png'});
   await send('I need to take a break');await choicePanel.waitFor({state:'hidden'});assert.equal(await f('Draft task title').count(),0);assert.equal(await b('Ask local AI').count(),0);
   await send('I’ve got half an hour free, but I’m tired.');await choicePanel.waitFor();await b('Leave it open').tap();await b('Suggest a task').waitFor({state:'hidden'});
   for(const [index,phrase] of ['I have 25 minutes free tomorrow','I have 25 minutes free but my class starts in 5 minutes','I am free for 1 hour and 60 minutes'].entries()){
     const before=await t(message).count();await send(phrase);await t(message).nth(before).waitFor();assert.equal(await b('Suggest a task').count(),0);assert.equal(await b('Ask local AI').count(),0);
     if(index===0)await page.screenshot({path:out+'/future-clarify-'+w+'.png'});
   }
   await send('What can I do in an hour?');
   await page.getByText(/“Read a chapter”.*10 minutes/).waitFor();
   assert.equal(await f('Draft task title').count(),0,'A work suggestion is not a draft or a task write');
   await send('I just left uni early, I’m on my way home.');await leaving.waitFor();
   assert.equal(await f('Travel minutes').inputValue(),'');assert.equal(await f('Free minutes after rest').inputValue(),'');
   await send('It’ll take me 1 hour and 15 minutes to get home, then I need half an hour to rest and I’ll have an hour free');
   await t('Got it. Check the estimates below, then ask me to see what fits.').waitFor();
   assert.equal(await f('Travel minutes').inputValue(),'75');assert.equal(await f('Rest minutes').inputValue(),'30');assert.equal(await f('Free minutes after rest').inputValue(),'60');
   const panel=page.getByTestId('travel-rest-check-in');await panel.waitFor();
   for(const label of ['Travel home','Rest','Free time after rest'])await panel.getByText(label,{exact:true}).waitFor();
   for(const name of ['Travel minutes','Rest minutes','Free minutes after rest','See what fits','Just rest','Cancel check-in']){
    const loc=name.endsWith('minutes')||name==='Free minutes after rest'?f(name):b(name);
    const box=await loc.boundingBox();assert(box&&box.width>=44&&box.height>=44&&box.x>=0&&box.x+box.width<=w,'Readable labeled control '+name);
   }
   assert.equal(await b('See what fits').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(129, 63, 72)');
   assert.equal(await b('Just rest').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(220, 238, 230)');
   if(altTheme)assert.equal(await panel.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(249, 234, 223)','Earned Plum palette reaches the actual check-in card');
   const lum=value=>value.match(/\d+/g).slice(0,3).map(n=>{const c=+n/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
   const labels=[...['Travel home','Rest','Free time after rest','See what fits','Just rest','Cancel check-in'].map(label=>panel.getByText(label,{exact:true})),f('Travel minutes'),f('Rest minutes'),f('Free minutes after rest')];
   for(const label of labels){const {fg,bg}=await label.evaluate(el=>{let p=el;while(p&&getComputedStyle(p).backgroundColor==='rgba(0, 0, 0, 0)')p=p.parentElement;return {fg:getComputedStyle(el).color,bg:getComputedStyle(p).backgroundColor};});const a=lum(bg),c=lum(fg);assert((Math.max(a,c)+.05)/(Math.min(a,c)+.05)>=4.5,'Readable estimate or action: '+fg+' on '+bg);}

   await f('Rest minutes').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/natural-estimates-'+w+'.png'});
   await send('travel 20 and maybe an hour free');
   await t('Which minutes are for travel, rest, or free time after rest? I’m keeping your estimates until you tell me.').waitFor();
   assert.equal(await f('Travel minutes').inputValue(),'75');assert.equal(await f('Rest minutes').inputValue(),'30');assert.equal(await f('Free minutes after rest').inputValue(),'60');
   await b('See what fits').tap();
   await page.getByText(/Estimated home at 12:15.*12:45 to 13:00 is open before “Tuition class”.*“Read a chapter” fits/).waitFor();
   await page.screenshot({path:out+'/advisory-result-'+w+'.png'});
   await send('I just left uni early, I’ve got half an hour free but I’m tired.');await leaving.waitFor();
   assert.equal(await f('Travel minutes').inputValue(),'');assert.equal(await f('Free minutes after rest').inputValue(),'','reported free time before travel is not assumed after rest');
   await b('Just rest').tap();await t('Take the time to rest. Nothing moved and no reminder was added.').waitFor();await leaving.waitFor({state:'hidden'});
   assert.deepEqual(writes,[]);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),w);
   console.log(w+'px natural availability: hour/minute conversation, no future guessing, labeled atomic travel/rest, actual commitment cutoff, explicit choice and zero business/AI writes PASS');
  }catch(e){await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});console.error(await page.locator('body').innerText().catch(()=>''));throw e;}finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
