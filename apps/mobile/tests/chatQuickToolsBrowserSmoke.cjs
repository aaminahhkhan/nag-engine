const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-chat-tools-shots';
fs.mkdirSync(out,{recursive:true});
const day='2026-12-24',owner='00000000-0000-4000-8000-000000000071';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'tools@example.invalid',app_metadata:{},user_metadata:{},created_at:day+'T00:00:00Z'};
const session={access_token:'tools-fixture-only',refresh_token:'tools-fixture-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of(process.env.LIFEQUEST_QA_WIDTH?[[+process.env.LIFEQUEST_QA_WIDTH,+process.env.LIFEQUEST_QA_HEIGHT]]:[[320,640],[390,844],[430,932]])){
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
   const paint=async loc=>loc.evaluate(el=>{const bg=getComputedStyle(el).backgroundColor;const text=el.querySelector('[dir="auto"]')||el.firstElementChild||el;return {bg,ink:getComputedStyle(text).color};});
   const ratio=({bg,ink})=>{const light=s=>s.match(/[\d.]+/g).slice(0,3).map(v=>{const c=+v/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);const a=light(bg),b=light(ink);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);};
   for(const [label,id] of [['I have 25 minutes free','rest'],['What’s left today?','agenda'],['Play a game','chat']]){const glyph=b(label).getByTestId('quest-glyph-'+id);await glyph.waitFor({state:'attached'});const g=await glyph.boundingBox();assert(g&&g.width===28&&g.height===28,'Clear original art for '+label);}
   const starterPaint=await Promise.all(['I have 25 minutes free','What’s left today?','Play a game'].map(n=>paint(b(n))));
   assert.equal(new Set(starterPaint.map(v=>v.bg)).size,3,'Care, planning and play must be visually distinct');assert(starterPaint.every(v=>ratio(v)>=4.5));
   const sendDisabledPaint=await paint(b('Send message'));assert.equal(await b('Send message').isEnabled(),false);assert(ratio(sendDisabledPaint)>=4.5);
   const composerStart=await visible(input);assert(composerStart.height>=44);assert((await visible(b('Quick actions'))).height>=44);
   for(const name of ['X’s memory','Chat history']){const r=await visible(b(name));assert(r.height>=44&&r.width>=44,name+' is a visible utility, not hidden in another menu');}
   const thread=page.getByTestId('chat-thread-content'),utilityFeed=page.getByTestId('chat-utility-feed');
   assert(await thread.isVisible());
   await visible(page.getByText('Hey. What’s on your plate?',{exact:true}));
   await page.screenshot({path:out+'/chat-empty-'+w+'.png'});
   await input.fill('Unsent idea');assert.notEqual((await paint(b('Send message'))).bg,sendDisabledPaint.bg);assert.equal(await b('Send message').isEnabled(),true);await b('Quick actions').focus();await page.keyboard.press('Enter');
   await tray.waitFor();assert.equal(await b('Close quick actions').getAttribute('aria-expanded'),'true');
   assert.equal(await thread.isVisible(),false,'Action browsing must not display the conversation or its review underneath');
   assert.equal(await thread.getAttribute('aria-hidden'),'true');await utilityFeed.waitFor();assert.equal(await feed.getAttribute('aria-hidden'),'true');assert.equal(await thread.isVisible(),false);
   const composerWithActions=await visible(input);assert.equal(composerWithActions.y,composerStart.y,'Opening a utility keeps the composer at the same bottom edge');
   for(const name of ['Today','Tasks','Study','Check-ins','X & me']){const box=await visible(tab(name));assert(box.width>=44&&box.height>=44,name+' category target');}
   assert.equal(await input.inputValue(),'Unsent idea');
   await tab('Today').focus();await page.keyboard.press('ArrowRight');
   await page.waitForFunction(()=>document.activeElement?.getAttribute('role')==='tab'&&document.activeElement.textContent.trim()==='Tasks');
   await b('Draft timed task').waitFor();assert.equal(await tab('Tasks').getAttribute('aria-selected'),'true');assert.notEqual((await paint(tab('Tasks'))).bg,(await paint(tab('Today'))).bg);assert(ratio(await paint(tab('Tasks')))>=4.5);
   // The current action objects are grouped by authored purpose, not
   // replaced by examples. A local narrow filter is optional; selecting it
   // never sends a message, writes a task or changes a pending composer.
   const sectionList=tray.getByTestId('chat-action-sections'),purpose=tray.getByRole('button',{name:'Filter actions by purpose',exact:true});
   const actionLabels=()=>sectionList.getByRole('button').evaluateAll(rows=>rows.map(row=>row.getAttribute('aria-label')));
   const allTasks=await actionLabels();const expectedTaskActions=['Find a saved task','Draft a task','Find tasks by status or priority','Edit saved task','Draft timed task','Check a saved task reminder','Draft a task reminder','Draft routine','Edit routine','Review routine stop','Review routine calendar','Review routine history','Review routine progress','Review stopped routine history','Review named commitment dates','Draft fixed commitments','Edit protected time','Move one protected window time','Cancel one protected window date','Import a task list','Draft several tasks','Draft mixed plans','Plan several tasks','Open saved task drafts'];assert.deepEqual([...allTasks].sort(),expectedTaskActions.sort(),'All 24 promised task actions, including reviewed routine stop and saved reminder check; no duplicate or missing action');assert.equal(new Set(allTasks).size,allTasks.length);
   assert.equal(await sectionList.getByTestId('chat-action-section-other').count(),0);
   await sectionList.getByRole('heading',{name:'Everyday tasks',exact:true}).waitFor();
   await sectionList.getByRole('heading',{name:'Protected time',exact:true}).waitFor();
   await utilityFeed.evaluate(el=>el.scrollTop=0);
   await page.screenshot({path:out+'/purpose-tasks-overview-'+w+'.png'});
   await purpose.tap();const purposeOptions=tray.getByTestId('chat-action-purpose-options');await purposeOptions.waitFor();
   assert.equal(await purpose.getAttribute('aria-expanded'),'true');
   await purposeOptions.getByRole('button',{name:'Show Repeat routines actions',exact:true}).tap();
   await purposeOptions.waitFor({state:'hidden'});await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Filter actions by purpose');
   const narrowed=await actionLabels();assert(narrowed.includes('Draft routine')&&narrowed.includes('Review routine history')&&narrowed.includes('Review routine stop')&&narrowed.includes('Review routine progress')&&narrowed.includes('Review stopped routine history'));
   assert(narrowed.every(label=>allTasks.includes(label)));assert(narrowed.length<allTasks.length);
   assert.equal(await b('Draft a task').count(),0);assert.equal(await input.inputValue(),'Unsent idea');assert.deepEqual(writes,[]);
   await utilityFeed.evaluate(el=>el.scrollTop=0);await page.screenshot({path:out+'/purpose-routines-'+w+'.png'});
   // Search stays global even from a filtered subset; clearing it restores
   // that same subset, and the visible All button restores the full list.
   const purposeSearch=tray.getByRole('textbox',{name:'Search X actions',exact:true});
   await purposeSearch.fill('medicine');await tray.getByTestId('chat-action-results').getByRole('button',{name:'Private reminders',exact:true}).waitFor();
   await b('Clear action search').tap();await sectionList.waitFor();assert.deepEqual(await actionLabels(),narrowed);
   await b('Show all category actions').tap();assert.deepEqual(await actionLabels(),allTasks);
   for(const [name,id,expected,count] of [['Today','care','Record water',22],['Study','recall','Review due recall',52],['Check-ins','reflect','Morning check-in',7],['X & me','memories','Browse written memories',null]]){
    await tab(name).tap();await sectionList.waitFor();const actions=await actionLabels();if(count!==null)assert.equal(actions.length,count,'Exact offered '+name+' actions, including historical study date, 30-day plan and task reward explanation');else{assert([11,14].includes(actions.length),'Optional local AI actions must follow the current configuration, plus one exact Trust review');assert([10,13].includes(actions.filter(label=>label!=='Review Trust changes').length));}assert.equal(new Set(actions).size,actions.length);
    assert.equal(await sectionList.getByTestId('chat-action-section-other').count(),0);
    await sectionList.getByTestId('chat-action-section-'+id).getByRole('button',{name:expected,exact:true}).waitFor();
    if(name==='Today'){assert.equal(actions.filter(label=>label==='Check today’s prayer times').length,1);await sectionList.getByTestId('chat-action-section-day').getByRole('button',{name:'Check today’s prayer times',exact:true}).waitFor();assert.equal(actions.filter(label=>label==='Show my next 30 days').length,1);await sectionList.getByTestId('chat-action-section-calendar').getByRole('button',{name:'Show my next 30 days',exact:true}).waitFor();assert.equal(actions.filter(label=>label!=='Show my next 30 days'&&label!=='Check today’s prayer times').length,20);}
    if(name==='Check-ins'){assert.equal(actions.filter(label=>label==='Explain recent X nudges').length,1);await sectionList.getByTestId('chat-action-section-history').getByRole('button',{name:'Explain recent X nudges',exact:true}).waitFor();}
    if(name==='X & me'){assert.equal(actions.filter(label=>label==='Review Trust changes').length,1);await sectionList.getByTestId('chat-action-section-promises').getByRole('button',{name:'Review Trust changes',exact:true}).waitFor();}
    if(name==='Study'){assert.equal(actions.filter(label=>label==='Study on a past date').length,1);await sectionList.getByTestId('chat-action-section-work').getByRole('button',{name:'Study on a past date',exact:true}).waitFor();assert.equal(actions.filter(label=>label==='How task rewards work').length,1);assert.equal(actions.filter(label=>label==='Quiz on saved chapters').length,1);assert.equal(actions.filter(label=>label==='Review chapter practice').length,1);assert.equal(actions.filter(label=>label==='Check a study reminder').length,1);assert.equal(actions.filter(label=>label==='Edit a study reminder').length,1);assert.equal(actions.filter(label=>label==='Change a roadmap target date').length,1);assert.equal(actions.filter(label=>label==='Link a saved Agenda task').length,1);assert.equal(actions.filter(label=>label==='Compare card priorities').length,1);await sectionList.getByTestId('chat-action-section-cards').getByRole('button',{name:'Compare card priorities',exact:true}).waitFor();await sectionList.getByTestId('chat-action-section-cards').getByRole('button',{name:'Link a saved Agenda task',exact:true}).waitFor();await sectionList.getByTestId('chat-action-section-learning').getByRole('button',{name:'Change a roadmap target date',exact:true}).waitFor();await sectionList.getByTestId('chat-action-section-work').getByRole('button',{name:'How task rewards work',exact:true}).waitFor();assert.equal(actions.filter(label=>label!=='Study on a past date'&&label!=='How task rewards work'&&label!=='Quiz on saved chapters'&&label!=='Review chapter practice'&&label!=='Check a study reminder'&&label!=='Edit a study reminder'&&label!=='Change a roadmap target date'&&label!=='Link a saved Agenda task'&&label!=='Compare card priorities').length,43);await utilityFeed.evaluate(el=>el.scrollTop=0);await page.screenshot({path:out+'/purpose-study-overview-'+w+'.png'});
      await purpose.tap();await purposeOptions.getByRole('button',{name:'Show Revision & recall actions',exact:true}).tap();
      assert.equal(await sectionList.getByTestId('chat-action-section-recall').count(),1);assert.equal(await sectionList.getByTestId('chat-action-section-work').count(),0);
      assert.equal(await input.inputValue(),'Unsent idea');await utilityFeed.evaluate(el=>el.scrollTop=0);
      await page.screenshot({path:out+'/purpose-study-recall-'+w+'.png'});}
   }
   await tab('Tasks').tap();assert.deepEqual(await actionLabels(),allTasks);assert.deepEqual(writes,[]);
   assert((await b('Draft timed task').count())===1);
   await b('Draft timed task').scrollIntoViewIfNeeded();assert((await visible(b('Draft timed task'))).height>=44);
   await page.screenshot({path:out+'/chat-tools-tasks-'+w+'.png'});
   const search=tray.getByRole('textbox',{name:'Search X actions',exact:true}),results=tray.getByTestId('chat-action-results');
   assert((await search.boundingBox()).height>=44);
   const beforeMessages=await page.getByTestId('chat-message-you').count();
   await search.fill('medicine');await results.waitFor();await results.getByText('3 matches',{exact:true}).waitFor();
   await results.getByRole('button',{name:'Private reminders',exact:true}).waitFor();await results.getByRole('button',{name:'Add private reminder',exact:true}).waitFor();await results.getByRole('button',{name:'Private reminder history',exact:true}).waitFor();
   assert.equal(await results.getByRole('button',{name:'Draft a task',exact:true}).count(),0);
   assert.equal(await input.inputValue(),'Unsent idea');assert.equal(await thread.isVisible(),false);
   await search.press('Enter');assert.equal(await page.getByTestId('chat-message-you').count(),beforeMessages);assert.deepEqual(writes,[]);
   await page.screenshot({path:out+'/chat-actions-medicine-'+w+'.png'});
   await search.fill('exam date');await results.getByRole('button',{name:'Change exam date',exact:true}).waitFor();
   await page.screenshot({path:out+'/chat-actions-exam-'+w+'.png'});
   await search.fill('roadmap target date');await results.getByRole('button',{name:'Change a roadmap target date',exact:true}).waitFor();
   await search.fill('link saved agenda task');await results.getByRole('button',{name:'Link a saved Agenda task',exact:true}).waitFor();
   await search.fill('prioritize exams');await results.getByRole('button',{name:'Compare card priorities',exact:true}).waitFor();assert.equal(await input.inputValue(),'Unsent idea');assert.equal(await page.getByTestId('chat-message-you').count(),beforeMessages);assert.deepEqual(writes,[]);
   await search.fill('no-matching-private-query');await results.getByText('No matching action',{exact:true}).waitFor();
   assert.equal(await results.getByRole('button').count(),0);assert.equal(await input.inputValue(),'Unsent idea');
   await search.fill('study');const more=results.getByRole('button',{name:/Show more actions/});await more.waitFor();
   const count0=await results.getByRole('button').count();await more.tap();assert((await results.getByRole('button').count())>count0);
   await b('Clear action search').tap();await results.waitFor({state:'hidden'});assert.equal(await tab('Tasks').getAttribute('aria-selected'),'true');
   assert.equal(await search.inputValue(),'');assert.deepEqual(aiCalls,[]);assert.deepEqual(writes,[]);
   await search.fill('exam date');await results.waitFor();
   await page.keyboard.press('Escape');await tray.waitFor({state:'hidden'});
   assert.equal(await input.inputValue(),'Unsent idea');await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Quick actions');
   await open('Tasks');assert.equal(await search.inputValue(),'');await search.fill('draft a task');await results.getByRole('button',{name:'Draft a task',exact:true}).tap();await tray.waitFor({state:'hidden'});
   const replace=page.getByTestId('chat-template-review');await replace.waitFor();assert.equal(await input.inputValue(),'Unsent idea');
   await b('Keep writing').tap();await replace.waitFor({state:'hidden'});assert.equal(await input.inputValue(),'Unsent idea');
   await open('Study');await search.fill('draft a task');await results.getByRole('button',{name:'Draft a task',exact:true}).tap();await replace.waitFor();await b('Use template').tap();
   assert.equal(await input.inputValue(),'Add: ');await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Message X');assert.deepEqual(writes,[]);
   await send('Hey X');await page.getByText(/Hey\.|Oh, hi\.|Hi\./).first().waitFor();
   const human=page.getByTestId('chat-message-you').last(),x=page.getByTestId('chat-message-x').last();
   await human.waitFor();await x.waitFor();await x.getByTestId('chat-reply-portrait').waitFor();assert.equal(await human.getByTestId('chat-reply-portrait').count(),0,'No duplicate X portrait on user message');const hp=await paint(human),xp=await paint(x);assert.notEqual(hp.bg,xp.bg);assert(ratio(hp)>=4.5&&ratio(xp)>=4.5);
   const hb=await human.boundingBox(),xb=await x.boundingBox();assert(xb.x<hb.x,'X remains visually left, user right');
   await page.screenshot({path:out+'/chat-bubbles-'+w+'.png'});
   // Opening a utility must preserve a real, unsubmitted task review, and
   // hide its mutation controls instead of stacking the review under tools.
   await send('Add: Read my review notes');const draftTitle=page.getByRole('textbox',{name:'Draft task title',exact:true});await draftTitle.waitFor();
   await draftTitle.fill('Keep these exact review notes');await input.fill('Unsent while reviewing');
   await open('Tasks');assert.equal(await thread.isVisible(),false);assert.equal(await b('Add to Agenda').count(),0);await page.screenshot({path:out+'/chat-review-suspended-'+w+'.png'});
   await b('Chat history').tap();const privatePanel=page.getByTestId('device-chat-history');await privatePanel.waitFor();
   assert.equal(await tray.count(),0);assert.equal(await thread.isVisible(),false);assert.equal(await input.inputValue(),'Unsent while reviewing');
   await b('Return to review').tap();await privatePanel.waitFor({state:'hidden'});await draftTitle.waitFor();
   assert.equal(await draftTitle.inputValue(),'Keep these exact review notes');assert.equal(await input.inputValue(),'Unsent while reviewing');
   // Return to the actual review after the utility is removed from layout,
   // including its primary decision. Do not pass on a title-only glimpse.
   await page.waitForFunction(()=>{const field=document.querySelector('[aria-label="Draft task title"]'),feed=document.querySelector('[data-testid="chat-conversation-feed"]'),save=[...document.querySelectorAll('[role="button"]')].find(n=>n.textContent.trim()==='Add to Agenda');if(!field||!feed||!save)return false;const f=field.getBoundingClientRect(),r=feed.getBoundingClientRect(),s=save.getBoundingClientRect();return f.top>=r.top-1&&f.bottom<=r.bottom+1&&s.top>=r.top-1&&s.bottom<=r.bottom+1;});
   await b('Jump to latest message').waitFor({state:'hidden'});
   await page.screenshot({path:out+'/chat-review-restored-'+w+'.png'});
   await b('Discard draft').tap();await draftTitle.waitFor({state:'hidden'});assert.deepEqual(writes,[]);
   // Real action tray remains available after a conversation begins.
   await input.fill('Thought to finish');await open('X & me');await b('Play a game').tap();await page.getByTestId('x-break-menu').waitFor();assert.equal(await input.inputValue(),'Thought to finish');
   await b('Not now').tap();await page.getByTestId('x-break-menu').waitFor({state:'hidden'});
   await open('Check-ins');await b('Morning check-in').tap();const review=page.getByTestId('daily-review');await review.waitFor();
   await review.getByRole('button',{name:'Close check-in',exact:true}).tap();await review.waitFor({state:'hidden'});
   await open('Study');await b('Show my exams').tap();await tray.waitFor({state:'hidden'});await page.getByTestId('chat-project-brief').waitFor();
   await open('Today');await b('Show my week').tap();await page.getByTestId('weekly-life-overview').waitFor();
   // Keep existing conversational content as the user moves to memory and back.
   await input.fill('Keep this draft');await b('X’s memory').tap();await page.getByRole('heading',{name:'X’s memory',exact:true}).waitFor();
   // The real memory screen now labels its actual destination.
   await b('Chat').tap();
   await input.waitFor();assert.equal(await input.inputValue(),'Keep this draft');
   if(await page.getByText('Rules · Local AI optional',{exact:true}).count()){
    await open('X & me');await b('Ask local AI to explain').tap();await replace.waitFor();await b('Use template').tap();assert.equal(await input.inputValue(),'Explain with local AI: ');
    assert.deepEqual(aiCalls,[]);await send('Explain with local AI: arrays');await b('Ask local AI').waitFor();
    await b('Stay rule-based').tap();assert.deepEqual(aiCalls,[]);
    const privateRefusal=page.getByText('Keep that request in the private planner or memory review instead. Nothing was sent.',{exact:true});
    for(const command of ['Talk with local AI: Show my Trust history','Explain with local AI: Why did my Trust change?','Quiz me with local AI: Review Trust changes','Talk with local AI: Move roadmap target Write notes in project Portfolio to tomorrow','Explain with local AI: Clear target date for Write notes in project Portfolio','Quiz me with local AI: Move roadmap target Write notes to tomorrow','Talk with local AI: Link task Prepare notes to project Portfolio','Explain with local AI: Link task Prepare notes tomorrow to project Portfolio','Quiz me with local AI: Link task Prepare notes to exam Networks']){const count=await privateRefusal.count();await send(command);await privateRefusal.nth(count).waitFor();assert.equal(await b('Ask local AI').count(),0);assert.deepEqual(aiCalls,[]);assert.equal(await page.getByTestId('trust-history').count(),0);}
   }
   for(let i=0;i<8;i++)await send('Hey X');
   await page.getByText('Hey X',{exact:true}).nth(7).waitFor({state:'attached'});
   await page.waitForFunction(()=>{const el=document.querySelector('[data-testid="chat-conversation-feed"]');return el.scrollHeight-el.clientHeight>100&&el.scrollHeight-el.clientHeight-el.scrollTop<10;});
   // A real in-flight compositor movement from reading history followed by
   // an explicit Send must land on the new reply, not an intermediate offset.
   // The previous hosted browser stopped 23px short after this kind of send.
   for(let i=0;i<3;i++){
    await input.fill('Hey X');
    await feed.evaluate((el,iteration)=>{
     el.scrollTo({top:0,behavior:'smooth'});const send=document.querySelector('[aria-label="Send message"]');if(!send)throw Error('Send missing');send.click();
     if(iteration===1){
      // Deterministically deliver a large residual movement from the old
      // compositor after Send (no wheel/pointer/key gesture). Reduced-motion
      // 430px had stopped far from bottom under parallel load.
      setTimeout(()=>{el.scrollTop=Math.max(0,el.scrollHeight-el.clientHeight-240);el.dataset.qaResidualApplied='yes';},45);
     }
    },i);
    await page.getByText('Hey X',{exact:true}).nth(8+i).waitFor({state:'attached'});
    if(i===1)await page.waitForFunction(()=>document.querySelector('[data-testid="chat-conversation-feed"]').dataset.qaResidualApplied==='yes');
    await page.waitForFunction(()=>{const el=document.querySelector('[data-testid="chat-conversation-feed"]');return el.scrollHeight-el.clientHeight-el.scrollTop<10;});
   }
   // A new reader gesture retires any bounded follow corrections.
   const readBox=await feed.boundingBox();assert(readBox);await page.mouse.move(readBox.x+readBox.width/2,readBox.y+readBox.height/2);await page.mouse.wheel(0,-8000);
   await page.waitForFunction(()=>document.querySelector('[data-testid="chat-conversation-feed"]').scrollTop<3);
   // Wait beyond the full 520ms explicit follow window; a trusted reader
   // gesture must cancel every pending correction, including final settle.
   await page.waitForTimeout(650);
   await page.waitForFunction(()=>document.querySelector('[data-testid="chat-conversation-feed"]').scrollTop<3);
   await feed.evaluate(el=>el.scrollTo({top:0,behavior:'instant'}));
   await b('Jump to latest message').waitFor();
   await page.waitForFunction(()=>document.querySelector('[data-testid="chat-conversation-feed"]').scrollTop<3);
   // Opening and dismissing tools does not yank a reader away from history.
   const old=await feed.evaluate(el=>el.scrollTop);
   await open('Today');await utilityFeed.waitFor();await b('Chat history').tap();await page.getByTestId('device-chat-history').waitFor();
   assert.equal(await thread.isVisible(),false);assert.equal(await tray.count(),0);await page.waitForFunction(({old})=>Math.abs(document.querySelector('[data-testid="chat-conversation-feed"]').scrollTop-old)<3,{old});
   await b('Quick actions').tap();await tray.waitFor();assert.equal(await page.getByTestId('device-chat-history').count(),0);
   await b('Close quick actions').tap();
   await page.waitForFunction(({old})=>Math.abs(document.querySelector('[data-testid="chat-conversation-feed"]').scrollTop-old)<8,{old});
   // History by itself uses the same saved reading position and keyboard exit.
   await b('Chat history').tap();await page.getByTestId('device-chat-history').waitFor();await page.keyboard.press('Escape');
   await page.getByTestId('device-chat-history').waitFor({state:'hidden'});
   await page.waitForFunction(({old})=>Math.abs(document.querySelector('[data-testid="chat-conversation-feed"]').scrollTop-old)<8,{old});
   await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Chat history');
   // Near the bottom is not at the bottom: preserve a reader's exact
   // position even inside the old generous auto-follow threshold.
   const near=await feed.evaluate(el=>{el.scrollTop=el.scrollHeight-el.clientHeight-50;return el.scrollTop;});
   await page.waitForFunction(({near})=>Math.abs(document.querySelector('[data-testid="chat-conversation-feed"]').scrollTop-near)<8,{near});
   await b('Jump to latest message').waitFor();
   // Reopen repeatedly, change the utility's actual scroll range, then close
   // immediately and after a delayed resize. The underlying feed must retain
   // its content height and exact reading offset even while hidden.
   const size=await feed.evaluate(el=>({height:el.scrollHeight,viewport:el.clientHeight}));
   for(let i=0;i<3;i++){
    await open(i===1?'Tasks':'Today');await utilityFeed.waitFor();
    assert.deepEqual(await feed.evaluate(el=>({height:el.scrollHeight,viewport:el.clientHeight})),size);
    await utilityFeed.evaluate(el=>{el.scrollTop=el.scrollHeight});
    const hiddenOffset=await feed.evaluate(el=>el.scrollTop);assert.ok(Math.abs(hiddenOffset-near)<8,'Utility scroll must not move the conversation: '+JSON.stringify({near,hiddenOffset,iteration:i,width:w}));
    if(i===1){await b('Chat history').tap();await page.getByTestId('device-chat-history').waitFor();await page.keyboard.press('Escape');}
    else await b('Close quick actions').tap();
    await utilityFeed.waitFor({state:'hidden'});
    await page.waitForFunction(({near})=>Math.abs(document.querySelector('[data-testid="chat-conversation-feed"]').scrollTop-near)<8,{near});
    await page.waitForTimeout(250);assert.ok(Math.abs(await feed.evaluate(el=>el.scrollTop)-near)<8,'Late layout must not jump a near-bottom reader');
   }
   await b('Jump to latest message').tap();await b('Jump to latest message').waitFor({state:'hidden'});
   await visible(input);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await page.screenshot({path:out+'/chat-conversation-'+w+'.png'});
   assert.deepEqual(writes,[]);assert.deepEqual(aiCalls,[]);assert.deepEqual(errors,[]);
   console.log(w+'px compact chat, cross-category local action search, keyboard categories/Escape/focus, draft/no auto-send, real review/game/memory/AI, history scroll and latest PASS');
  }catch(e){await ctx.pages()[0]?.screenshot({path:out+'/chat-tools-failure-'+w+'.png'}).catch(()=>{});throw e;}
  finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
