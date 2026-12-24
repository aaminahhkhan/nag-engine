const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-chat-tools-shots';
fs.mkdirSync(out,{recursive:true});
const day='2026-12-24',owner='00000000-0000-4000-8000-000000000071';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'tools@example.invalid',app_metadata:{},user_metadata:{},created_at:day+'T00:00:00Z'};
const session={access_token:'tools-fixture-only',refresh_token:'tools-fixture-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,640],[390,844],[430,932]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'});
  try{
   const page=await ctx.newPage(),errors=[],writes=[],aiCalls=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.clock.install({time:new Date(day+'T12:00:00+05:00')});
   await page.addInitScript(s=>{if(location.hostname==='127.0.0.1')localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s));},session);
   await ctx.route('**/*',async route=>{
    const u=new URL(route.request().url());if(u.origin===new URL(site).origin)return route.continue();
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(u.hostname!=='lifequest-demo.invalid'){aiCalls.push(u.href);return route.abort();}
    if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user;
    if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:'Nora',gender:'unset',timezone:'Asia/Karachi',onboarded_at:day+'T00:00:00Z',prayer_location:null,intensity:2,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0};
    if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine')data=[{id:'task1',title:'Read a chapter',kind:'one_off',effort:2,important:false,schedule_time:null,duration_min:20}];
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+day)data=[{id:'occ1',task_id:'task1',occurrence_date:day,status:'pending',xp_awarded:0,coins_awarded:0,scheduled_at:null,planned_clock:null}];
    if(u.pathname.includes('/rpc/')){
     const name=u.pathname.split('/').at(-1),args=route.request().postDataJSON()??{};data={};
     if(name==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
     if(/(create_task|save_reviewed_task|create_chat_task|complete_occurrence|uncomplete_occurrence|purchase|adjust_trust|award|claim_passive)/.test(name))writes.push(name);
    }
    return route.fulfill({status:200,headers,json:data});
   });
   const b=name=>page.getByRole('button',{name,exact:true}),tab=name=>page.getByRole('tab',{name,exact:true}),input=page.getByRole('textbox',{name:'Message X',exact:true}),tray=page.getByTestId('chat-quick-tools'),feed=page.getByTestId('chat-conversation-feed');
   const send=async text=>{await input.fill(text);await b('Send message').tap();};
   const open=async group=>{await b('Quick actions').tap();await tray.waitFor();if(group)await tab(group).tap();};
   const visible=async locator=>{const r=await locator.boundingBox();assert(r&&r.y>=0&&r.y+r.height<=h&&r.x>=0&&r.x+r.width<=w);return r;};
   await page.goto(site+'#/chat');await input.waitFor();await page.getByTestId('chat-empty-welcome').waitFor();
   assert.equal(await tray.count(),0);assert.equal(await b('Quick actions').getAttribute('aria-expanded'),'false');
   assert.equal(await b('Draft timed task').count(),0);
   assert((await visible(input)).height>=44);assert((await visible(b('Quick actions'))).height>=44);
   await visible(page.getByText('Hey. What’s on your plate?',{exact:true}));
   await page.screenshot({path:out+'/chat-empty-'+w+'.png'});
   await input.fill('Unsent idea');await b('Quick actions').focus();await page.keyboard.press('Enter');
   await tray.waitFor();assert.equal(await b('Close quick actions').getAttribute('aria-expanded'),'true');
   assert.equal(await input.inputValue(),'Unsent idea');
   await tab('Today').focus();await page.keyboard.press('ArrowRight');
   await page.waitForFunction(()=>document.activeElement?.getAttribute('role')==='tab'&&document.activeElement.textContent.trim()==='Tasks');
   await b('Draft timed task').waitFor();assert.equal(await tab('Tasks').getAttribute('aria-selected'),'true');
   await b('Draft timed task').scrollIntoViewIfNeeded();assert((await visible(b('Draft timed task'))).height>=44);
   await page.screenshot({path:out+'/chat-tools-tasks-'+w+'.png'});
   await page.keyboard.press('Escape');await tray.waitFor({state:'hidden'});
   assert.equal(await input.inputValue(),'Unsent idea');await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Quick actions');
   await open('Tasks');await b('Draft a task').tap();await tray.waitFor({state:'hidden'});
   const replace=page.getByTestId('chat-template-review');await replace.waitFor();assert.equal(await input.inputValue(),'Unsent idea');
   await b('Keep writing').tap();await replace.waitFor({state:'hidden'});assert.equal(await input.inputValue(),'Unsent idea');
   await open('Tasks');await b('Draft a task').tap();await replace.waitFor();await b('Use template').tap();
   assert.equal(await input.inputValue(),'Add: ');await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Message X');assert.deepEqual(writes,[]);
   await send('Hey X');await page.getByText(/Hey\.|Oh, hi\.|Hi\./).first().waitFor();
   // Real action tray remains available after a conversation begins.
   await input.fill('Thought to finish');await open('X & me');await b('Play a game').tap();await page.getByTestId('x-break-menu').waitFor();assert.equal(await input.inputValue(),'Thought to finish');
   await b('Not now').tap();await page.getByTestId('x-break-menu').waitFor({state:'hidden'});
   await open('Check-ins');await b('Morning check-in').tap();const review=page.getByTestId('daily-review');await review.waitFor();
   await review.getByRole('button',{name:'Close check-in',exact:true}).tap();await review.waitFor({state:'hidden'});
   await open('Study');await b('Show my exams').tap();await tray.waitFor({state:'hidden'});await page.getByTestId('chat-project-brief').waitFor();
   await open('Today');await b('Show my week').tap();await page.getByTestId('weekly-life-overview').waitFor();
   // Keep existing conversational content as the user moves to memory and back.
   await input.fill('Keep this draft');await b('X’s memory').tap();await page.getByRole('heading',{name:'X’s memory',exact:true}).waitFor();
   // The real memory screen returns to chat via its header action.
   await b('Home').tap();
   await input.waitFor();assert.equal(await input.inputValue(),'Keep this draft');
   if(await page.getByText('Rules · Local AI optional',{exact:true}).count()){
    await open('X & me');await b('Ask local AI to explain').tap();await replace.waitFor();await b('Use template').tap();assert.equal(await input.inputValue(),'Explain with local AI: ');
    assert.deepEqual(aiCalls,[]);await send('Explain with local AI: arrays');await b('Ask local AI').waitFor();
    await b('Stay rule-based').tap();assert.deepEqual(aiCalls,[]);
   }
   for(let i=0;i<8;i++)await send('Hey X');
   await page.getByText('Hey X',{exact:true}).nth(7).waitFor({state:'attached'});
   await page.waitForFunction(()=>{const el=document.querySelector('[data-testid="chat-conversation-feed"]');return el.scrollHeight-el.clientHeight>100&&el.scrollHeight-el.clientHeight-el.scrollTop<10;});
   await page.waitForTimeout(250);
   await feed.evaluate(el=>el.scrollTo({top:0,behavior:'instant'}));
   await b('Jump to latest message').waitFor();
   await page.waitForFunction(()=>document.querySelector('[data-testid="chat-conversation-feed"]').scrollTop<3);
   // Opening and dismissing tools does not yank a reader away from history.
   const old=await feed.evaluate(el=>el.scrollTop);
   await open('Today');await b('Close quick actions').tap();
   await page.waitForFunction(({old})=>Math.abs(document.querySelector('[data-testid="chat-conversation-feed"]').scrollTop-old)<8,{old});
   await b('Jump to latest message').tap();await b('Jump to latest message').waitFor({state:'hidden'});
   await visible(input);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await page.screenshot({path:out+'/chat-conversation-'+w+'.png'});
   assert.deepEqual(writes,[]);assert.deepEqual(aiCalls,[]);assert.deepEqual(errors,[]);
   console.log(w+'px compact chat, keyboard categories/Escape/focus, draft/no auto-send, real review/game/memory/AI, history scroll and latest PASS');
  }catch(e){await ctx.pages()[0]?.screenshot({path:out+'/chat-tools-failure-'+w+'.png'}).catch(()=>{});throw e;}
  finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
