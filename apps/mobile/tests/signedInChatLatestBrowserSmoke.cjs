const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-chat-latest',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);
fs.mkdirSync(out,{recursive:true});assert(Number.isFinite(+clock));
(async()=>{
 const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference',timezoneId:w===430?'Asia/Karachi':'UTC'}),page=await ctx.newPage();
 const writes=[],external=[],errors=[];let step='sign in';
 const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true});
 const feed=page.getByTestId('chat-conversation-feed'),jump=b('Jump to latest message'),review=page.getByTestId('chat-task-status-review');
 const geometry=()=>feed.evaluate(el=>({top:el.scrollTop,max:el.scrollHeight-el.clientHeight,height:el.clientHeight}));
 const atEnd=()=>page.waitForFunction(()=>{const el=document.querySelector('[data-testid="chat-conversation-feed"]');return el.scrollHeight-el.clientHeight-el.scrollTop<10;});
 const send=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
 try{
  await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();
   if(u.origin!==fixture){external.push(u.origin);return route.abort();}
   const action=u.pathname.split('/rpc/')[1];
   if(action&&/(complete_occurrence|uncomplete_occurrence|create.*task|save_reviewed_task|move.*task|archive.*task|delete.*task|adjust_trust|award|purchase|claim_reward)/.test(action)||['PATCH','DELETE'].includes(req.method()))writes.push(action||u.pathname);
   return route.continue();
  });
  await page.goto(site);await f('Email').fill('agenda@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Agenda Birch').waitFor();await b('Chat with X').tap();
  await b('Quick actions').tap();await page.getByRole('tab',{name:'Tasks',exact:true}).tap();await b('Find tasks by status or priority').waitFor();await page.waitForFunction(()=>document.querySelector('[aria-label="Find tasks by status or priority"]')?.getAttribute('aria-disabled')!=='true');await b('Close quick actions').tap();
  step='open a real duplicate task review';
  for(const msg of ['Hello X','How are you?','What is still pending today?','Thanks, X']){await send(msg);await t(msg).waitFor();}
  await send('Mark Spotlight review notes done');
  await review.getByRole('heading',{name:'Review task completion',exact:true}).waitFor();
  const choices=review.getByRole('radio'),confirm=review.getByRole('button',{name:'Confirm completion',exact:true});assert.equal(await choices.count(),2);assert.equal(await confirm.isEnabled(),false);
  await choices.nth(1).tap();assert.equal(await choices.nth(1).getAttribute('aria-checked'),'true');assert(await confirm.isEnabled());
  // An ordinary send scrolls automatically. Allow any preceding layout
  // receipt to finish before starting the new reading gesture.
  await page.waitForTimeout(550);
  if(await jump.isVisible())await jump.tap();await atEnd();await jump.waitFor({state:'hidden'});
  assert((await geometry()).max>300,'Actual long conversation must be scrollable');
  step='interrupt actual Chromium smooth motion repeatedly';
  for(let i=0;i<6;i++){
   await feed.evaluate(el=>{el.dispatchEvent(new WheelEvent('wheel',{deltaY:-1000,bubbles:true}));el.scrollTo({top:0,behavior:'smooth'});});
   await jump.waitFor();if(i%3)await page.waitForTimeout([0,35,120][i%3]);
   await jump.tap();await atEnd();await jump.waitFor({state:'hidden'});
  }
  await page.waitForTimeout(200);assert((await geometry()).max-(await geometry()).top<10);
  assert.equal(await choices.nth(1).getAttribute('aria-checked'),'true');assert(await confirm.isEnabled());assert.deepEqual(writes,[]);
  assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:out+'/latest-arrived-'+w+'.png'});
  step='new reading gesture revokes pending arrival';
  await feed.evaluate(el=>{el.dispatchEvent(new WheelEvent('wheel',{deltaY:-1000,bubbles:true}));el.scrollTo({top:0,behavior:'smooth'});});
  await jump.waitFor();
  await jump.evaluate(element=>{
   const node=document.querySelector('[data-testid="chat-conversation-feed"]'),original=node.scrollTo;
   let afterInput=false;window.__latestCalls=0;
   node.scrollTo=function(...args){if(afterInput)window.__latestCalls++;return original.apply(this,args);};
   element.click();
   node.dispatchEvent(new WheelEvent('wheel',{deltaY:-1000,bubbles:true}));
   original.call(node,{top:0,behavior:'instant'});original.call(node,{top:0,behavior:'instant'});node.scrollTop=0;afterInput=true;
   requestAnimationFrame(()=>{if(node.scrollTop>2){original.call(node,{top:0,behavior:'instant'});node.scrollTop=0;}});
   window.__restoreLatestTrace=()=>{node.scrollTo=original;};
  });
  await page.waitForFunction(()=>document.querySelector('[data-testid="chat-conversation-feed"]').scrollTop<3);
  await page.waitForTimeout(600);assert((await geometry()).top<3);assert.equal(await page.evaluate(()=>{window.__restoreLatestTrace();return window.__latestCalls;}),0);
  await jump.waitFor();await page.screenshot({path:out+'/latest-reading-'+w+'.png'});
  await jump.tap();await atEnd();await jump.waitFor({state:'hidden'});assert.equal(await choices.nth(1).getAttribute('aria-checked'),'true');
  await review.getByRole('button',{name:'Keep unchanged',exact:true}).tap();await review.waitFor({state:'hidden'});await t('Kept your task unchanged.').waitFor();
  assert.deepEqual(writes,[]);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
  console.log(w+'px credential Chat Latest: actual repeated compositor interruptions, new reading intent, exact duplicate choice retained, unchanged cancel and zero task/reward writes PASS');
 }catch(e){console.error('Latest credential failure',w,step,e,await geometry().catch(()=>null),(await page.locator('body').innerText().catch(()=>'' )).slice(-4000));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
