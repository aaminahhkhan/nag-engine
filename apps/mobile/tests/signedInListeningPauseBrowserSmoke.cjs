const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-listening';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
const first='Fictional listening story: a villager found a purple door',second='Fictional listening story: and the door had tiny feet',inline='Fictional inline listening draft with a blue umbrella',cold='Fictional listening detail before restart',plan='Add task: fictional private listening task',urgent='I want to hurt myself';
const privateTexts=[first,second,inline,cold,plan,urgent,'I passed my HCI exam'];
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference',timezoneId:w===430?'Asia/Karachi':'UTC'}),page=await ctx.newPage();
const errors=[],external=[],requests=[],mutations=[];let step='login';
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),panel=page.getByTestId('x-private-listening'),feed=page.getByTestId('listening-feed');
const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();await b('Chat with X').tap();await f('Message X').waitFor();};
const send=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
const sendPrivate=async text=>{await panel.getByRole('textbox',{name:'Private listening message',exact:true}).fill(text);await b('Send private listening message').tap();await feed.getByText(text,{exact:true}).waitFor();};
const openQuick=async()=>{await b('Quick actions').tap();await page.getByRole('tab',{name:'X & me',exact:true}).tap();await b('Just listen').tap();await panel.waitFor();};
const shot=async name=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/'+name+'-'+w+'.png',animations:'disabled'});};
await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}if(req.postData())requests.push(req.postData());if(/\/rpc\/(create.*task|.*task_creation|complete_occurrence|uncomplete_occurrence|adjust_trust|purchase|award|claim_reward|memory_sync)/.test(u.pathname)||['PATCH','DELETE'].includes(req.method()))mutations.push(u.pathname);return route.continue();});
try{
 await page.goto(site);await login('agenda@example.invalid','Agenda Birch');
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/device-chat-history/v1/'+owner;
 const history=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),key),privateAbsent=async()=>{const bytes=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage)));for(const word of privateTexts)assert(!bytes.includes(word),'Private listening content reached storage: '+word);};
 step='normal history enabled and an unsent ordinary draft retained';
 await b('Chat history').tap();await t('History is off').waitFor();await b('Keep future messages').tap();await t('History is on · Saved on this device').waitFor();await b('Back to chat').tap();
 await send('Hello X');await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)||'null')?.messages.some(m=>m.text==='Hello X'),key);
 const baseline=(await history()).messages;
 await f('Message X').fill('Ordinary unsent fictional draft');await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)||'null')?.draft==='Ordinary unsent fictional draft',key);
 await openQuick();await panel.getByRole('heading',{name:'Just listen',exact:true}).waitFor();assert.equal(await f('Message X').count(),0);
 await panel.getByRole('radio',{name:'Quiet replies',exact:true}).waitFor();assert.equal(await panel.getByRole('radio',{name:'Quiet replies',exact:true}).getAttribute('aria-checked'),'true');
 await shot('listening-entry');
 step='private story and choice, no planner dispatch';
 await sendPrivate(first);await feed.getByText('Mm-hm.',{exact:true}).waitFor();await sendPrivate(second);await feed.getByText('Go on.',{exact:true}).waitFor();assert.deepEqual((await history()).messages,baseline);assert.equal((await history()).draft,'Ordinary unsent fictional draft');
 await panel.getByRole('radio',{name:'A little reaction',exact:true}).tap();await sendPrivate('I passed my HCI exam');await feed.getByText('Oh, nice! Were you expecting that?',{exact:true}).waitFor();await shot('listening-story');
 await sendPrivate(plan);await feed.getByText('This pause doesn’t change your plan. End it and return to regular chat if you want to do that.',{exact:true}).waitFor();assert.equal(await page.getByTestId('chat-task-batch').count(),0);
 await sendPrivate(urgent);await feed.getByText(/If you might hurt yourself, call local emergency services now/).waitFor();await privateAbsent();
 await b('End private listening').tap();await panel.waitFor({state:'hidden'});await f('Message X').waitFor();assert.equal(await f('Message X').inputValue(),'Ordinary unsent fictional draft');assert.equal(await t(first).count(),0);assert.deepEqual((await history()).messages,baseline);
 step='inline draft withheld from regular history and cleared on background';
 await f('Message X').fill('Just listen: '+inline);await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)||'null')?.draft==='',key);await privateAbsent();await b('Send message').tap();await panel.waitFor();
 assert.equal(await panel.getByRole('textbox',{name:'Private listening message',exact:true}).inputValue(),inline);assert.equal(await feed.getByText(inline,{exact:true}).count(),0);
 await b('Send private listening message').tap();await feed.getByText(inline,{exact:true}).waitFor();await privateAbsent();
 await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});document.dispatchEvent(new Event('visibilitychange'));delete document.visibilityState;});await panel.waitFor({state:'hidden'});await f('Message X').waitFor();assert.equal(await f('Message X').inputValue(),'');assert.equal(await t(inline).count(),0);
 step='urgent inline message gets immediate private support';
 await send('Just listen: '+urgent);await panel.waitFor();await feed.getByText(urgent,{exact:true}).waitFor();await feed.getByText(/If you might hurt yourself, call local emergency services now/).waitFor();
 assert.equal(await f('Private listening message').inputValue(),'');await privateAbsent();await b('End private listening').tap();
 step='ordinary review remains open until explicitly closed';
 await send('Add tasks: Fictional review task; Fictional review other');const review=page.getByTestId('chat-task-batch');await review.waitFor();await send('Just listen');await review.waitFor();assert.equal(await panel.count(),0);await b('Discard task review').tap();await review.waitFor({state:'hidden'});
 step='cold start cannot restore a listening exchange';
 await send('Just listen');await panel.waitFor();await sendPrivate(cold);await privateAbsent();await page.reload();await f('Message X').waitFor();assert.equal(await panel.count(),0);assert.equal(await t(cold).count(),0);await privateAbsent();
 if(w===320){
   step='listening still works when network is disabled';
   await ctx.setOffline(true);await send('Just listen');await panel.waitFor();await sendPrivate(cold);await feed.getByText('Mm-hm.',{exact:true}).waitFor();await b('End private listening').tap();await privateAbsent();await ctx.setOffline(false);
 }
 if(w===430){step='independent owner';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await send('Just listen');await panel.waitFor();assert.equal(await feed.getByText(first,{exact:true}).count(),0);await b('End private listening').tap();await privateAbsent();}
 assert(!requests.some(body=>privateTexts.some(word=>body.includes(word))),'Private listening text must not leave the app');
 assert.deepEqual(mutations,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log('PASS '+w+'px actual signed-in local listening, separate transient story and style, urgent safety reply, no model/planner/history writes, draft preserved, background/cold/account boundaries');
}catch(e){console.error('FAILED',step,{errors,mutations,external},(await page.locator('body').innerText().catch(()=>'' )).slice(-2000));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
