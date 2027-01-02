const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const {openSettingsSection}=require('./settingsNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',origin='http://127.0.0.1:11500',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-chat-mode';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),guide=page.getByTestId('chat-capability-guide'),replies=page.getByTestId('chat-message-x');
const errors=[],writes=[],external=[],calls=[];let step='login',track=false;
const shot=async label=>{await page.clock.runFor(120);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/'+label+'-'+w+'.png'});};
const send=async(value,pattern)=>{const n=await replies.count();await f('Message X').fill(value);await b('Send message').tap();await page.waitForFunction(n=>document.querySelectorAll('[data-testid="chat-message-x"]').length>n,n);const reply=await replies.last().innerText();assert.match(reply,pattern,value+': '+reply);return reply;};
const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
try{
 await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin===origin){calls.push(req.method()+' '+u.pathname);return route.abort();}if(u.origin!==fixture){external.push(u.origin);return route.abort();}
 if(track&&(['PATCH','DELETE'].includes(req.method())||/\/rpc\/(.*(?:create.*task|complete_occurrence|uncomplete_occurrence|adjust_trust|purchase|award|claim_reward|memory_sync|save_reviewed))/.test(u.pathname)))writes.push(u.pathname);
 return route.continue();});
 await page.goto(site);await login('agenda@example.invalid','Agenda Birch');await b('Chat with X').tap();await f('Message X').waitFor();track=true;
 step='guide is visible and does not change a draft or tool search';
 await t('Rules · No AI required').waitFor();
 // The normal route uses a fractional translation, which can make a 44px
 // logical control measure 43.999992px before the actual animation ends.
 // Check its minimum during entry, and its exact final visible target.
 assert(await b('How X works').evaluate(el=>parseFloat(getComputedStyle(el).minHeight)>=44));
 await page.clock.runFor(240);
 await page.waitForFunction(()=>{const el=document.querySelector('[data-testid="lifequest-route-stage"]');return !!el&&Number(getComputedStyle(el).opacity)===1&&['none','matrix(1, 0, 0, 1, 0, 0)'].includes(getComputedStyle(el).transform)});
 const box=await b('How X works').boundingBox();assert(box&&box.height>=44);
 assert(await b('How X works').evaluate(el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return hit===el||el.contains(hit)}),'How X works remains a real unobscured target');
 await shot('header');
 await f('Message X').fill('Private unsent idea');await b('Quick actions').tap();const search=f('Search X actions');await search.fill('medicine');await t('3 matches').waitFor();await b('How X works').tap();
 await guide.waitFor();await t('No local model enabled').waitFor();await t('What X understands').waitFor();assert.equal(await f('Message X').count(),0);assert.equal(await b('Send message').count(),0);await shot('guide');
 await guide.getByText('Only the current approved request is sent to the selected model, not your saved notes, history or tasks. AI replies are unverified and cannot save your plan.').scrollIntoViewIfNeeded();await shot('guide-privacy');
 await page.keyboard.press('Escape');await guide.waitFor({state:'hidden'});assert.equal(await f('Message X').inputValue(),'Private unsent idea');assert.equal(await search.inputValue(),'medicine');await t('3 matches').waitFor();assert.equal(await b('How X works').evaluate(el=>document.activeElement===el),true);
 await b('Close quick actions').tap();await f('Message X').fill('');
 step='real typed questions and repair';
 await send('Does it use AI?',/written conversation rules.*No local AI model is enabled here/s);
 await send('Rule based?',/written conversation rules.*No local AI model is enabled here/s);
 await send('How do u understand me?',/recognize specific requests.*won’t understand every possible sentence/s);
 await send('Rule based? but we could say a lot of things, how will it work?',/recognize specific requests.*won’t understand every possible sentence/s);
 await send('Does X send my notes to AI?',/Normal chat does not send.*not your saved notes, task list or chat history/s);
 const repair=await send('u ignore me?',/No, I’m here|I’m here|Sorry|I’m still here|got your wording wrong/i);assert(!/I didn’t quite get that|I’m not sure what you mean|I don’t want to guess/.test(repair));await replies.last().scrollIntoViewIfNeeded();await shot('typed-repair');
 step='retains actual task review and no accidental write';
 await send('Add: QA capability draft',/draft|review|Check/i);
 const draft=page.getByRole('textbox',{name:'Draft task title',exact:true});await draft.waitFor();const original=await draft.inputValue();await send('Rule based?',/written conversation rules/);assert.equal(await draft.inputValue(),original);
 await b('How X works').tap();await guide.waitFor();await b('Close how X works').tap();await guide.waitFor({state:'hidden'});assert.equal(await draft.inputValue(),original);await b('Discard draft').tap();
 step='configured but not connected, no calls or automatic AI';
 await b('Home').tap();await b('Settings').tap();await openSettingsSection(page,'localAI');await b('Set up local AI').tap();await f('Local Ollama server URL').fill(origin);await f('Local Ollama model').fill('fixture-local:3b');await b('Enable local AI on this device').tap();await t('Local AI configured. Each message still needs approval.').waitFor();
 await b('Close settings').tap();await b('Chat with X').tap();await t('Rules · Local AI optional').waitFor();await b('How X works').tap();await guide.waitFor();await t('Model selected · no live check here').waitFor();await shot('configured');await guide.getByText('Optional local AI',{exact:true}).scrollIntoViewIfNeeded();await shot('configured-detail');
 await b('Back to conversation').tap();await guide.waitFor({state:'hidden'});await send('Does this use AI?',/written conversation rules.*does not mean it is connected or used for this reply/s);
 await send('What do you send to the local model?',/current reviewed request.*not your saved notes, task list or chat history/s);assert.deepEqual(calls,[]);
 await send('Talk with local AI: Tell me a tiny joke',/Check the exact message before sending/);const consent=page.getByTestId('local-ai-conversation-consent');await consent.waitFor();await send('Does this use AI?',/written conversation rules/);assert.equal(await consent.count(),1);await consent.getByText('Talk with local AI: Tell me a tiny joke',{exact:true}).waitFor();await b('Stay rule-based').tap();await consent.waitFor({state:'hidden'});assert.deepEqual(calls,[]);
 step='distinct account and real reload';
 await page.reload();await f('Message X').waitFor();await t('Rules · Local AI optional').waitFor();assert.equal(await guide.count(),0);
 await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await b('Chat with X').tap();await b('How X works').tap();await t('No local model enabled').waitFor();await b('Close how X works').tap();
 assert.deepEqual(writes,[]);assert.deepEqual(calls,[]);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
 console.log(w+'px real credential chat capability: honest rule/AI scope, draft/review/AI-consent preservation, keyboard return and account isolation PASS');
}catch(e){console.error('FAIL',step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-5000),{errors,writes,external,calls});await shot('failure').catch(()=>{});process.exitCode=1;}finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
