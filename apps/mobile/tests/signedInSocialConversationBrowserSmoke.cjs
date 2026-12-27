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
 step='natural greeting and immediate reply';
 await send('Hey X, how are you?',/Not much|Quiet for now|Nothing dramatic|Not doing much|Same old X|Doing alright|slow moment|Waiting for|Nothing worth|Pretty quiet|I’m all ears/);
 const day=await send('Pretty good',/good\.|good day|glad it went well|lovely|decent day|nice, pal|Good to hear|best bit|good day!/i);
 assert(!fallback.test(day));await send('I had classes all day',/All day\?|long day|stretch|energy|breather|quiet now|lot to fit|time to sit|minute for yourself/i);
 await replies.last().scrollIntoViewIfNeeded();await page.screenshot({path:out+'/social-day-'+w+'.png'});
 const friends=await send("My friend didn't reply",/sting|bothered|mattered|hurt|uncertainty|assume the worst|upsetting|bother you/i);
 const missing=await send('I miss her',/Missing someone|miss most|come and go|don’t miss|okay to care|talk about them|isn’t easy|you can miss/i);
 assert(!fallback.test(missing));assert(!fallback.test(friends));
 await send('Tell me more',/matter to you|separate what happened|read their mind|take a little space|want more time with someone/i);
 await replies.last().scrollIntoViewIfNeeded();await page.screenshot({path:out+'/social-friend-'+w+'.png'});
 const stop=await send('Not right now',/leave it there|No problem|Fair enough|no more questions|No pressure|Another time/i);assert(!stop.includes('?'));
 await send('I miss her',fallback); // the declined thread was not retained
 step='positive and difficult events, initiative, variety';
 await send('I passed my HCI exam',/great news|Nice!|Well done|look at you|worth being pleased|celebration|Congratulations|good news|Nice one/i);
 await send('I got low marks',/disappoint|Oof|sorry|frustrating|result is one piece|okay to be upset/i);
 await send('Can I tell you a story?',/Go on|What’s up|Talk away|What happened|listening|on your mind|interesting happen|go ahead|tell me/i);
 await send('Go on',/question|afternoon|dragon|chocolate|button|fictional place|Mondays|investigation|tiny thing/i);
 const first=await send('My day was rough',/long\?|a lot|rough day|complain|tiring|bothered|hardest|lecture|sounds tiring/i);
 const second=await send('My day was rough',/long\?|a lot|rough day|complain|tiring|bothered|hardest|lecture|sounds tiring/i);
 assert.notEqual(first,second);await send('Not right now',/leave it there|No problem|Fair enough|no more questions|No pressure|Another time/i);
 step='explicit plans override conversation; no casual approval';
 await send('Can we talk?',/Go on|What’s up|Talk away|What happened|listening|on your mind|interesting happen|go ahead|tell me/i);
 await send('Add tasks: QA private social draft; QA separate draft',/2 separate tasks/);
 const review=page.getByTestId('chat-task-batch');await review.waitFor();
 await send('Not right now',/task review is still open/);
 await send('yes',/task review is still open/);
 assert.equal(await review.count(),1);assert.deepEqual(writes,[]);
 await b('Discard task review').tap();await review.waitFor({state:'hidden'});
 await send('Pretty good',fallback);
 step='expiry, route and cold-reload scope';
 await send('How are you?',/Not much|Quiet for now|Nothing dramatic|Not doing much|Same old X|Doing alright|slow moment|Waiting for|Nothing worth|Pretty quiet|I’m all ears/);
 await page.clock.setSystemTime(new Date(clock.getTime()+11*60*1000));await send('Pretty good',fallback);
 await send('How are you?',/Not much|Quiet for now|Nothing dramatic|Not doing much|Same old X|Doing alright|slow moment|Waiting for|Nothing worth|Pretty quiet|I’m all ears/);
 await b('Home').tap();await b('Chat with X').tap();await send('Pretty good',fallback);
 await send('How are you?',/Not much|Quiet for now|Nothing dramatic|Not doing much|Same old X|Doing alright|slow moment|Waiting for|Nothing worth|Pretty quiet|I’m all ears/);
 await page.reload();await f('Message X').waitFor();await send('Pretty good',fallback);
 const stored=await page.evaluate(()=>Object.entries(localStorage).filter(([k])=>k.includes('chat-voice-history')||k.includes('device-chat-history')));
 assert(stored.some(([k])=>k.includes('chat-voice-history')),'authored rotation must be retained');
 assert(!stored.some(([,value])=>/My friend didn't reply|I miss her|I passed my HCI exam|QA private social draft/.test(value)));
 assert(!requests.some(x=>/My friend didn't reply|I miss her|I passed my HCI exam/.test(x)));
 if(w===430){
  await send('How are you?',/Not much|Quiet for now|Nothing dramatic|Not doing much|Same old X|Doing alright|slow moment|Waiting for|Nothing worth|Pretty quiet|I’m all ears/);
  await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();
  await login('returning@example.invalid','Returning River');await send('Pretty good',fallback);assert.equal(await t('My friend didn\'t reply').count(),0);
 }
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log('PASS '+w+'px real credentials: local social follow-ups, grounded response types, decline/expiry/reload/owner boundaries, plan precedence, authored-only rotation, no writes');
 }catch(e){console.error('FAILED at '+step,await page.locator('body').innerText().catch(()=>''),JSON.stringify({writes,errors,external}));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
