const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-memory-management';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});let step='login';try{
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage(),errors=[],external=[],writes=[],requests=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(r.method()==='POST'&&r.url().includes('/rpc/')){const name=r.url().split('/').at(-1);requests.push(JSON.stringify(r.postDataJSON()));if(/memory_sync|save_reviewed|complete_occurrence|adjust_trust|create(?:_chat)?_task|x_rewards_action/.test(name)&&!(name==='x_rewards_action'&&r.postDataJSON()?.p_action==='view'))writes.push(name);}});
 await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===new URL(site).origin||u.origin===fixture)return route.continue();external.push(u.origin);return route.abort()});
 const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true});
 const panel=page.getByTestId('memory-management-review'),library=page.getByTestId('memory-library-intro'),records=page.getByTestId('saved-memory-note');
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const chat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor();};
 const send=async value=>{await f('Message X').fill(value);await b('Send message').tap()};
 await page.clock.install({time:clock});await page.goto(site);await login('agenda@example.invalid','Agenda Birch');await t('Birch chat check').waitFor();await chat();
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/planner-memory/v1/'+owner,historyKey='@lifequest/device-chat-history/v1/'+owner,stored=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),key);
 const history=()=>page.evaluate(k=>localStorage.getItem(k)||'',historyKey);
 const shared='Birch quiet revision phrase',privateText='Birch hidden preference';
 await b('Chat history').tap();await t('History is off').waitFor();await b('Keep future messages').tap();await t('History is on · Saved on this device').waitFor();await b('Back to chat').tap();
 step='actual private notes and separate rest preference';
 await send('Remember these: study: '+shared+'; rest: '+shared+'; routine: '+privateText);await page.getByTestId('memory-batch-review').waitFor();
 await page.getByRole('switch',{name:'Let X use note 1 in chat',exact:true}).tap();await page.getByRole('switch',{name:'Let X use note 2 in chat',exact:true}).tap();
 await b('Save 3 notes').tap();await library.waitFor();await t('3 notes saved on this device. Chat consent follows your individual choices.').waitFor();
 const restRow=records.filter({hasText:'Rest · Preference'});await restRow.getByRole('button',{name:'Edit memory',exact:true}).tap();await f('Minutes to keep for rest').fill('15');await b('Save memory').tap();await t('Active planner rest · 15 min').waitFor();const base=await stored();assert.equal(base.entries.length,3);
 await b('Chat').tap();await f('Message X').waitFor();
 step='discoverability and no private transcript draft';await b('Quick actions').tap();await page.getByRole('tab',{name:'X & me',exact:true}).tap();await b('Review memory privacy').tap();assert.equal(await f('Message X').inputValue(),'Forget memory: ');
 await f('Message X').fill('Ordinary unsent phrase');await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)||'{}').draft==='Ordinary unsent phrase',historyKey);
 await f('Message X').fill('Pause memory in chat: '+shared);await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)||'{}').draft==='',historyKey);assert(!(await history()).includes(shared));
 await b('Send message').tap();await panel.waitFor();await panel.getByRole('radio').first().waitFor();assert.equal(await panel.getByRole('radio').count(),2);assert.equal(await b('Turn off chat access for selected note').isDisabled(),true);assert.deepEqual(await stored(),base);
 await panel.getByRole('radio',{name:/Rest · Chat on/}).tap();for(const item of [b('Turn off chat access for selected note'),b('Keep notes unchanged'),panel.getByRole('radio').first()]){await item.scrollIntoViewIfNeeded();const box=await item.boundingBox();assert(box&&box.height>=44&&box.width>=44)}
 await b('Keep notes unchanged').tap();await f('Message X').waitFor();assert.deepEqual(await stored(),base);
 await send('Pause memory in chat: '+shared);await panel.getByRole('radio',{name:/Rest · Chat on/}).tap();await b('Turn off chat access for selected note').waitFor();await page.screenshot({path:out+'/pause-review-'+w+'.png'});
 if(w===430){
  step='stale peer storage refuses exact review';const peer=await ctx.newPage();await ctx.route('**/memory-management-peer',r=>r.fulfill({status:200,contentType:'text/html',body:'<html>Private fixture peer</html>'}));await peer.goto(new URL('/memory-management-peer',site).href);
  const edited={...base,entries:base.entries.map(n=>n.scope==='routine'?{...n,text:'Birch peer changed'}:n)};
  await peer.evaluate(({key,value})=>localStorage.setItem(key,value),{key,value:JSON.stringify(edited)});await panel.getByText(/could not be verified/).waitFor();assert.equal(await b('Turn off chat access for selected note').isDisabled(),true);assert.deepEqual(await stored(),edited);
  await peer.evaluate(({key,value})=>localStorage.setItem(key,value),{key,value:JSON.stringify(base)});await peer.close();await b('Keep notes unchanged').tap();await f('Message X').waitFor();await b('X’s memory').tap();await b('Reload saved memory').tap();await library.waitFor();await b('Chat').tap();await f('Message X').waitFor();await send('Pause memory for rest: '+shared);await panel.getByRole('radio',{name:/Rest · Chat on/}).waitFor();
 }
 step='consent only, exact selection and private history';await b('Turn off chat access for selected note').tap();await heading('Chat access paused').waitFor();await b('Return to X').tap();await t('Chat access is off for that device note. Your other notes and planner settings stayed the same.').waitFor();
 const after={...base,entries:base.entries.map(n=>n.scope==='rest'?{...n,useInChat:false}:n)};assert.deepEqual(await stored(),after);
 await send('What do you remember about my rest?');await t('No current notes are enabled for chat in that selection.').waitFor();
 await send('What do you remember about my study?');await t('From your saved notes: '+shared).waitFor();
 await b('X’s memory').tap();await library.waitFor();await page.reload();await t('Active planner rest · 15 min').waitFor();assert.deepEqual(await stored(),after);await b('Chat').tap();await f('Message X').waitFor();
 step='forget exact private note, cancel review then confirm';await send('Forget memory: Birch hidden');await page.getByText(/couldn’t find a matching editable device note/).waitFor();assert.equal(await panel.count(),0);assert.deepEqual(await stored(),after);
 await send('Forget memory for routine: '+privateText);await panel.getByRole('radio').waitFor();assert.equal(await panel.getByRole('radio').getAttribute('aria-checked'),'true');await page.screenshot({path:out+'/forget-review-'+w+'.png'});
 await b('Keep notes unchanged').tap();await f('Message X').waitFor();assert.deepEqual(await stored(),after);
 await send('Forget memory for routine: '+privateText);await panel.getByRole('radio').waitFor();await b('Confirm forget selected note').tap();await heading('Device note forgotten').waitFor();await b('Return to X').tap();
 const final={...after,entries:after.entries.filter(n=>n.scope!=='routine')};assert.deepEqual(await stored(),final);await b('X’s memory').tap();await records.getByText(shared,{exact:true}).first().waitFor();assert.equal(await records.getByText(privateText,{exact:true}).count(),0);await page.screenshot({path:out+'/library-'+w+'.png'});
 // No management query or recalled private text leaks to history, models or RPCs.
 assert(!(await history()).includes(shared));assert(!(await history()).includes(privateText));
 assert(!requests.some(x=>x.includes(shared)||x.includes(privateText)));
 if(w===430){await b('Chat').tap();await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await chat();await send('Forget memory: '+shared);await page.getByText(/couldn’t find a matching editable device note/).waitFor();assert.deepEqual(await stored(),final);}
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(writes,[]);console.log(w+'px actual auth private memory management: exact choices, pause with rest retained, cancel/forget private note, cold readback and redacted history PASS');
 }catch(e){console.error('FAILED AT '+step,e);await browser.contexts()[0]?.pages()[0]?.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e}
 finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
