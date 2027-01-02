// Actual fictional credential flow, not a seeded browser login.
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/action-purpose';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?640:w===430?932:844},isMobile:true,hasTouch:true,timezoneId:w===430?'America/New_York':'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),tab=n=>page.getByRole('tab',{name:n,exact:true});
 const tray=page.getByTestId('chat-quick-tools'),list=page.getByTestId('chat-action-sections'),filter=b('Filter actions by purpose'),utility=page.getByTestId('chat-utility-feed'),composer=f('Message X'),errors=[],external=[],writes=[];
 let track=false,step='sign in';
 const snap=async name=>{await page.clock.runFor(180);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
 const labels=()=>list.getByRole('button').evaluateAll(items=>items.map(el=>el.getAttribute('aria-label')));
 const select=async(group,purpose)=>{await tab(group).tap();await filter.tap();await b('Show '+purpose+' actions').tap();await list.waitFor();};
 const input='My unsent thought';
 try{
  await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',r=>{const req=r.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return r.continue();if(u.origin!==fixture){external.push(u.origin);return r.abort();}if(track&&(['PATCH','DELETE'].includes(req.method())||/\/rpc\/(.*(?:create.*task|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|claim_reward|reviewed_focus_reward_action|memory_sync_(?:push|save)))/.test(u.pathname)))writes.push(u.pathname);return r.continue();});
  await page.goto(site);await f('Email').fill('agenda@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Agenda Birch').waitFor();await t('0 Coins').waitFor();
  await b('Chat with X').tap();await composer.waitFor();track=true;await composer.fill(input);await b('Quick actions').tap();await tray.waitFor();
  step='all active actions exactly once and each section has correct count';
  const all=new Map();
  for(const group of ['Today','Tasks','Study','Check-ins','X & me']){
   await tab(group).tap();const rows=await labels();assert(rows.length>0);assert.equal(new Set(rows).size,rows.length);all.set(group,rows);
   assert.equal(await list.getByTestId('chat-action-section-other').count(),0);
   assert.equal(await composer.inputValue(),input);
   const counts=await list.locator('[data-testid^="chat-action-section-"]').evaluateAll(parts=>parts.map(el=>({count:el.querySelectorAll('[role="button"]').length,text:el.textContent})));
   assert.equal(counts.reduce((sum,item)=>sum+item.count,0),rows.length);
   assert.equal(await filter.isEnabled(),true);
  }
  step='study focus browser flow with real buttons and local/global search';
  await tab('Study').tap();await utility.evaluate(el=>el.scrollTop=0);await snap('study-full');
  const visible=await filter.boundingBox(),composeBox=await composer.boundingBox();assert(visible&&composeBox&&visible.height>=44&&visible.width>=44&&visible.x>=0&&visible.x+visible.width<=w&&visible.y>=0&&visible.y+visible.height<composeBox.y);
  await filter.tap();const options=tray.getByTestId('chat-action-purpose-options');await options.waitFor();await options.getByRole('button',{name:'Show Revision & recall actions',exact:true}).scrollIntoViewIfNeeded();await snap('study-purpose-menu');
  await b('Show Revision & recall actions').tap();assert.equal(await filter.getAttribute('aria-expanded'),'false');
  const scoped=await labels();assert(scoped.includes('Review due recall')&&scoped.includes('Draft recall cards'));assert(scoped.every(n=>all.get('Study').includes(n)));
  assert(scoped.length<all.get('Study').length);assert.equal(await b('Show my exams').count(),0);assert.equal(await composer.inputValue(),input);
  await utility.evaluate(el=>el.scrollTop=0);await snap('study-revision-only');
  const messages=await page.getByTestId('chat-message-you').count();await f('Search X actions').fill('medication');await tray.getByTestId('chat-action-results').getByRole('button',{name:'Private reminders',exact:true}).waitFor();
  await b('Clear action search').tap();assert.deepEqual(await labels(),scoped);assert.equal(await page.getByTestId('chat-message-you').count(),messages);await b('Show all category actions').tap();assert.deepEqual(await labels(),all.get('Study'));
  step='purpose changes preserve composer and real template confirmation';
  await select('Tasks','Plan together');assert((await labels()).includes('Draft several tasks'));assert.equal(await b('Draft a task').count(),0);
  await b('Draft several tasks').tap();await tray.waitFor({state:'hidden'});await page.getByTestId('chat-template-review').waitFor();assert.equal(await composer.inputValue(),input);
  await b('Keep writing').tap();assert.equal(await composer.inputValue(),input);
  step='real private memories navigation safe on browse';
  await b('Quick actions').tap();await select('X & me','Private memories');assert.deepEqual(await labels(),['Write a private memory','Browse written memories','Review memory privacy']);
  await b('Browse written memories').tap();await page.getByTestId('written-memory-shelf').waitFor();await t('0 written memories').waitFor();await snap('private-memories');await b('Chat').tap();await composer.waitFor();assert.equal(await composer.inputValue(),input);
  await b('Home').tap();await t('0 Coins').waitFor();assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(writes,[]);console.log('PASS '+w+' genuine credential: '+[...all].map(([group,rows])=>group+' '+rows.length).join(', ')+'; all sections, exact scoped subset, global search, real task review and private memories, draft/zero coins/no mutation');
 }catch(e){console.error('FAIL '+step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-4000),{errors,external,writes});await snap('failure').catch(()=>{});process.exitCode=1;}
 finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
