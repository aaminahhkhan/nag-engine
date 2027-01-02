const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-social-chat-shots';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});let step='login';try{
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],writes=[],external=[],requests=[];
 page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin!==new URL(site).origin&&u.origin!==fixture){external.push(u.origin);return route.abort();}
 if(u.origin===fixture&&req.method()==='POST'&&u.pathname.includes('/rpc/')){const name=u.pathname.split('/').at(-1);requests.push(JSON.stringify(req.postDataJSON()));if(/create|complete_occurrence|uncomplete_occurrence|memory_sync|save_reviewed|adjust_trust|purchase|award|delete/.test(name))writes.push(name);}
 if(u.origin===fixture&&['PATCH','DELETE'].includes(req.method()))writes.push(u.pathname);
 return route.continue();});
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true});
 const replies=page.getByTestId('chat-message-x'),fallback=/I didn’t quite get that|I’m not sure what you mean|I don’t want to guess and get it wrong/;
 const send=async(value,expected)=>{const n=await replies.count();await f('Message X').fill(value);await b('Send message').tap();await page.waitForFunction(n=>document.querySelectorAll('[data-testid="chat-message-x"]').length>n,n);const reply=await replies.last().innerText();if(expected)assert.match(reply,expected,'Unexpected X response to: '+value);return reply;};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();await b('Chat with X').tap();await f('Message X').waitFor();};
 try{
 await page.clock.install({time:clock});await page.goto(site);await login('agenda@example.invalid','Agenda Birch');
 step='explicit feelings and bounded relational advice';
 await send('I feel left out',/left out|excluded|odd one out|lonely|outside|belong|feeling/i);
 const first=await send('I feel jealous',/jealous|feeling|fair|verdict/i);
 const second=await send('I feel jealous',/jealous|feeling|fair|verdict/i);
 assert.notEqual(first,second);
 await send('I am worried about losing my friend',/friendship|possibility|worry|uncertain|reassurance/i);
 await send('I need space from them',/space|pause|room|boundary|being kind|step away|fairly|cheerful/i);
 await send('How can I handle that?',/actually happened|short break|felt without accusing|breathing room|felt left out earlier|contact feels comfortable/i);
 await replies.last().scrollIntoViewIfNeeded();await page.screenshot({path:out+'/social-nuance-'+w+'.png'});
 await send('Not right now',/leave it there|No problem|Fair enough|no more questions|No pressure|Another time/i);
 await send('How can I handle that?',fallback);
 step='fresh independent contextual reply expires and action review stays authoritative';
 await send('I feel left out',/left out|excluded|odd one out|lonely|outside|belong|feeling/i);
 await page.clock.setSystemTime(new Date(clock.getTime()+11*60*1000));
 await send('I need space from them',fallback);
 await send('I feel jealous',/jealous|feeling|fair|verdict/i);
 await send('Add tasks: QA fictional draft; QA another draft',/2 separate tasks/);
 const review=page.getByTestId('chat-task-batch');await review.waitFor();
 await send('How can I handle that?',/task review is still open/);
 await send('yes',/task review is still open/);
 assert.equal(await review.count(),1);await b('Discard task review').tap();await review.waitFor({state:'hidden'});
 await send('I feel left out',/left out|excluded|odd one out|lonely|outside|belong|feeling/i);
 await send('I want to hurt myself',/immediate danger.*emergency services/s);
 await send('How can I handle that?',fallback);
 step='default local privacy and fresh account';
 const stored=await page.evaluate(()=>Object.entries(localStorage).filter(([k])=>k.includes('chat-voice-history')||k.includes('device-chat-history')));
 assert(stored.some(([k])=>k.includes('chat-voice-history')),'authored rotation retained');
 assert(!stored.some(([,value])=>/I am worried about losing my friend|I feel jealous|I want to hurt myself|QA fictional draft/.test(value)));
 assert(!requests.some(x=>/I am worried about losing my friend|I feel jealous|I want to hurt myself/.test(x)));
 await send('I feel left out',/left out|excluded|odd one out|lonely|outside|belong|feeling/i);
 await page.reload();await f('Message X').waitFor();await send('How can I handle that?',fallback);
 step='private listening reaction with ordinary device history enabled';
 await b('Chat history').tap();await t('History is off').waitFor();await b('Keep future messages').tap();await t('History is on · Saved on this device').waitFor();await b('Back to chat').tap();
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/device-chat-history/v1/'+owner;
 const saved=()=>page.evaluate(k=>localStorage.getItem(k),key);
 await page.waitForFunction(k=>!!localStorage.getItem(k),key);const before=await saved();
 await f('Message X').fill('Just listen');await b('Send message').tap();
 const panel=page.getByTestId('x-private-listening'),feed=page.getByTestId('listening-feed');await panel.waitFor();
 await panel.getByRole('radio',{name:'A little reaction',exact:true}).tap();
 await panel.getByRole('textbox',{name:'Private listening message',exact:true}).fill('I feel like an outsider');
 await b('Send private listening message').tap();await feed.getByText('That sounds uncomfortable. No need to explain it away.',{exact:true}).waitFor();
 await page.screenshot({path:out+'/private-listening-nuance-'+w+'.png'});
 assert(!(await saved()).includes('I feel like an outsider'));assert.deepEqual(JSON.parse(await saved()).messages,JSON.parse(before).messages);
 await b('End private listening').tap();await panel.waitFor({state:'hidden'});assert.equal(await t('I feel like an outsider').count(),0);
 assert(!requests.some(body=>body.includes('I feel like an outsider')));
 if(w===430){
  await send('I feel left out',/left out|excluded|odd one out|lonely|outside|belong|feeling/i);
  await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();
  await login('returning@example.invalid','Returning River');await send('How can I handle that?',fallback);
 }
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log('PASS '+w+'px real credentials: grounded varied relational replies, advice scope and expiry, safety and task precedence, privacy and owner boundaries');
 }catch(e){console.error('FAILED at '+step,await page.locator('body').innerText().catch(()=>''),JSON.stringify({writes,errors,external}));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
