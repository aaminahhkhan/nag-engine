const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8817/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-promise-memory-owner-shots';
const width=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),height=width===320?700:width===430?900:844;
const fixture='http://127.0.0.1:18765',zone='Asia/Karachi',note='I like reading testing notes in the morning';
const fixedClock=process.env.LIFEQUEST_QA_FIXED_NOW;if(!fixedClock)throw Error('Set the same explicit synthetic clock for the loopback fixture and journey');
const baseTime=new Date(fixedClock);assert(Number.isFinite(baseTime.getTime()));
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:width===430?'reduce':'no-preference',timezoneId:width===430?'UTC':zone});
 const page=await ctx.newPage(),errors=[],external=[],rpc=[],bad=[];
 const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),tab=name=>page.getByRole('tab',{name,exact:true});
 let stage='signup',owner;const checkpoint=async name=>{stage=name;assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/'+name+'-'+width+'.png'});console.log('PASS stage',width,name);};
 const send=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
 const auth=async()=>page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))?.[1]||'null'));
 const read=async()=>page.evaluate(k=>{const v=JSON.parse(localStorage.getItem(k)||'null');return Array.isArray(v)?v:v?.entries??[]},'@lifequest/planner-memory/v1/'+owner);
 const credentials=async(email)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');};
 const signOut=async()=>{await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();};
 const noPromiseWrite=()=>assert(!rpc.some(r=>/create.*promise|promise.*create|record_promise_result|check.*vow|end_promise|lifequest_memory_sync_write/.test(r.name)));
 const noNoteRpc=()=>assert(!rpc.some(r=>JSON.stringify(r.body??{}).includes(note)));
 try{
  page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{const u=new URL(r.url());if(u.origin===fixture&&u.pathname.includes('/rpc/'))rpc.push({name:u.pathname.split('/').at(-1),status:r.status(),body:r.request().postDataJSON()});if(u.origin===fixture&&r.status()>=400)bad.push({path:u.pathname,status:r.status()});});
  await ctx.route('**/*',route=>{const origin=new URL(route.request().url()).origin;if(origin===new URL(site).origin||origin===fixture)return route.continue();external.push(origin);return route.abort();});
  await page.clock.install({time:baseTime});await page.goto(site);await b('Create an account').tap();await credentials('fresh@example.invalid');await b('Create account').tap();
  await f('What X should call you').fill('Promise Nora');await b('Next').tap();await b('Next').tap();await page.getByRole('radio',{name:/Tasks only for now/}).tap();await b('Next').tap();await f('LifeQuest time zone').fill(zone);await b('Start').tap();await page.getByTestId('starter-plan-invitation').waitFor();owner=(await auth()).user.id;await b('Not now').tap();await t('Promise Nora').waitFor();await checkpoint('01-onboard');
  await b('Promises').tap();await t('0 / 5 active promises').waitFor();await tab('New promise').tap();await f('Promise text').fill('Review my testing notes');await page.getByRole('radio',{name:'At least a number',exact:true}).tap();await f('Minimum tasks per day').fill('2');await checkpoint('02-promise-draft');
  await b('Log Promise').tap();const review=page.getByTestId('promise-creation-review');await review.getByText('At least 2 tasks marked done each day',{exact:true}).waitFor();assert.equal(await b('Confirm promise').isEnabled(),true);noPromiseWrite();await checkpoint('03-promise-review');
  await b('Cancel promise review').tap();await review.waitFor({state:'hidden'});await tab('Active promises').tap();await t('0 / 5 active promises').waitFor();noPromiseWrite();
  await b('Home').tap();await page.getByTestId('promise-unsaved-leave').waitFor();await b('Discard and continue').tap();await b('Chat with X').tap();await b('X’s memory').tap();await t('No saved memories yet.').waitFor();await b('Add memory').tap();await f('Memory note').fill(note);
  assert.equal(await page.getByRole('switch',{name:'Let X use this in chat',exact:true}).isChecked(),false);await b('Save memory').tap();const card=page.getByTestId('saved-memory-note').filter({hasText:note});await card.getByText('Not used in chat',{exact:true}).waitFor();assert.equal((await read())[0].useInChat,false);await checkpoint('04-private-device-note');
  await b('Chat').tap();await send('What do you remember about my study?');await t('No current notes are enabled for chat in that selection.').waitFor();assert.equal(await t('From your saved notes: '+note).count(),0);
  await b('X’s memory').tap();await card.getByRole('button',{name:'Edit memory'}).tap();await page.getByRole('switch',{name:'Let X use this in chat',exact:true}).tap();await b('Save memory').tap();await card.getByText('Can be used in chat',{exact:true}).waitFor();assert.equal((await read())[0].useInChat,true);await b('Chat').tap();await send('What do you remember about my study?');await t('From your saved notes: '+note).waitFor();await checkpoint('05-explicit-chat-consent');
  await send('What do you remember about testing notes?');const topic=page.getByTestId('x-topic-memory-results');await topic.getByText(note,{exact:true}).waitFor();await topic.getByRole('button',{name:'Review memory note 1'}).tap();await page.getByTestId('memory-note-editor').waitFor();assert.equal(await f('Memory note').inputValue(),note);assert.equal((await read())[0].useInChat,true);await checkpoint('05-topic-exact-note');await b('Cancel').tap();await b('Chat').tap();

  await b('X’s memory').tap();await page.reload();await card.getByText('Can be used in chat',{exact:true}).waitFor();await card.getByRole('button',{name:'Forget memory'}).tap();await page.getByTestId('memory-forget-review').waitFor();await b('Keep memory').tap();await card.waitFor();await card.getByRole('button',{name:'Forget memory'}).tap();await b('Confirm forget').tap();await t('No saved memories yet.').waitFor();assert.deepEqual(await read(),[]);await checkpoint('06-exact-forget');
  await b('Chat').tap();await b('Home').tap();await signOut();await credentials('returning@example.invalid');await b('Sign in').tap();await t('Returning River').waitFor();await b('Chat with X').tap();await b('X’s memory').tap();await t('No saved memories yet.').waitFor();assert.equal(await card.count(),0);await checkpoint('07-owner-isolation');
  noPromiseWrite();noNoteRpc();assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert(!bad.length,JSON.stringify(bad));console.log('PROMISE/MEMORY OWNER JOURNEY PASS',width);
 }catch(e){console.error('FAIL stage',stage,await page.locator('body').innerText().catch(()=>''),JSON.stringify({bad,external,errors}));await page.screenshot({path:out+'/failure-'+width+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
