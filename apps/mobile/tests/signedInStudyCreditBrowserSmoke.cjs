const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright'),{cardSection}=require('./projectNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-study-credit';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
const today='2026-12-23',day=n=>new Date(Date.parse(today+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,timezoneId:w===430?'America/New_York':'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),h=n=>page.getByRole('heading',{name:n,exact:true}),replies=page.getByTestId('chat-message-x'),errors=[],external=[],writes=[];
let step='login',track=false;
const send=async msg=>{await f('Message X').waitFor();await f('Message X').fill(msg);await b('Send message').tap();};
const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
const waitChatReady=async()=>{await f('Message X').waitFor();await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Plan a saved next step').waitFor();await page.waitForFunction(()=>document.querySelector('[aria-label="Plan a saved next step"]')?.getAttribute('aria-disabled')!=='true');await b('Close quick actions').tap();};
const readyChat=async()=>{await b('Chat with X').tap();await waitChatReady();};
const read=k=>page.evaluate(k=>localStorage.getItem(k),k);
const expectReply=async(msg,match)=>{const before=await replies.count();await send(msg);await page.waitForFunction(n=>document.querySelectorAll('[data-testid="chat-message-x"]').length>n,before);const reply=replies.last().getByText(match);await reply.waitFor();return reply;};
const snap=async(msg,name)=>{
 await page.waitForFunction(()=>{const feed=document.querySelector('[data-testid="chat-conversation-feed"]');const last=[...document.querySelectorAll('[data-testid="chat-message-x"]')].at(-1);if(!feed||!last)return false;const a=feed.getBoundingClientRect(),b=last.getBoundingClientRect();return b.top>=a.top-2&&b.bottom<=a.bottom+2;});
 const geometry=await page.evaluate(()=>{const feed=document.querySelector('[data-testid="chat-conversation-feed"]');const last=[...document.querySelectorAll('[data-testid="chat-message-x"]')].at(-1);const composer=document.querySelector('[aria-label="Message X"]');return {feed:feed.getBoundingClientRect().toJSON(),msg:last.getBoundingClientRect().toJSON(),composer:composer.getBoundingClientRect().toJSON(),scrollTop:feed.scrollTop,scrollHeight:feed.scrollHeight,clientHeight:feed.clientHeight};});
 fs.writeFileSync(out+'/'+name+'-geometry-'+w+'.json',JSON.stringify(geometry));
 await page.screenshot({path:out+'/'+name+'-'+w+'.png'});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
};
try{
 await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===new URL(site).origin)return r.continue();if(u.origin!==fixture){external.push(u.origin);return r.abort();}if(track&&(['PATCH','DELETE'].includes(r.request().method())||/\/rpc\/(.*(?:create.*task|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|claim_reward))/.test(u.pathname)))writes.push(u.pathname);return r.continue();});
 await page.goto(site);await login('agenda@example.invalid','Agenda Birch');const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner;
 await readyChat();
 step='author actual study block and check it';
 await send('Add cards: exam: Cedar present due '+day(37)+'; exam: Cedar closed due '+day(37)+'; exam: Cedar archive due '+day(37)+'; exam: Cedar fourth due '+day(37)+'; exam: Cedar old due '+day(37));
 await page.getByTestId('card-batch-review').waitFor();await b('Save selected cards').tap();await t('Saved 5 new cards. No tasks moved or reminders were scheduled.').waitFor();
 await b('Home').tap();await b('Cards').tap();await b('Open card: Cedar present').tap();await h('Cedar present').waitFor();await cardSection(page,'Plan');await b('Weekly study plan').tap();await f('Study topic').fill('Real checked study');await b('Add study session').tap();await t('Study session saved').waitFor();await b('Mark studied').tap();await b('Undo studied').waitFor();
 const authored=JSON.parse(await read(key));const real=authored.find(c=>c.title==='Cedar present').studyPlan.sessions[0];assert.equal(real.minutes,25);assert.equal(real.complete,true);assert.equal(real.completedOn,today);
 // These additional historical rows represent fictional older saved records:
 // the normal app does not allow fabricating a past completion via the editor.
 // Card names were created using the actual reviewed app above.
 const base=await page.evaluate(({key,today})=>{
   const cards=JSON.parse(localStorage.getItem(key)),shift=n=>new Date(Date.parse(today+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
   const get=title=>cards.find(c=>c.title===title),s=(id,offset,minutes,complete,creditedOffset)=>({id,day:shift(offset),minutes,complete,topic:id,onAgenda:false,...(creditedOffset===undefined?{}:{completedOn:shift(creditedOffset)})});
   get('Cedar present').studyPlan.sessions.push(s('missed',-1,15,false),s('future',1,60,false));
   get('Cedar closed').completed=true;get('Cedar closed').studyPlan={targetMinutes:100,sessions:[s('closed',-1,30,true,-1)]};
   get('Cedar archive').archived={day:today,zone:'UTC'};get('Cedar archive').studyPlan={targetMinutes:100,sessions:[s('archive',-8,20,true,0),s('archived future',1,120,false)]};
   get('Cedar fourth').studyPlan={targetMinutes:100,sessions:[s('fourth',0,5,true,0)]};
   get('Cedar old').studyPlan={targetMinutes:100,sessions:[s('old',-5,45,true,-5)]};
   get('Cedar old').progress=[{id:'timer',date:today,note:'Saved focus',focusLog:{minutes:25,finishedAtMs:Date.parse(today+'T10:00:00Z'),finishedZone:'UTC'}}];
   const bytes=JSON.stringify(cards);localStorage.setItem(key,bytes);return bytes;
 },{key,today});
 await page.reload();await b('Home').waitFor();await b('Home').tap();await readyChat();track=true;
 step='exact current week includes four credited cards and separate focus';
 let msg=await expectReply('How much did I study this week?',/80 min checked as studied · 25 min in saved focus timers/);
 const body=await msg.innerText();assert.match(body,/21 Dec 2026 – 23 Dec 2026/);assert.match(body,/\+1 more card included in the total/);assert.match(body,/60 min still planned through 27 Dec 2026/);assert.match(body,/15 min of past planned blocks are unchecked/);assert.doesNotMatch(body,/Cedar old: 45 min|180 min/);await snap(msg,'weekly-study-recap');
 step='day, past week, rolling range and original completion date';
 msg=await expectReply('How much have I studied today?',/50 min checked as studied · 25 min in saved focus timers/);
 assert.match(await msg.innerText(),/Cedar archive: 20 min/);await snap(msg,'today-study-recap');
 msg=await expectReply('How much did I study yesterday?',/30 min checked as studied/);assert.match(await msg.innerText(),/22 Dec 2026/);assert.match(await msg.innerText(),/Cedar closed: 30 min/);assert.doesNotMatch(await msg.innerText(),/focus timers/);
 msg=await expectReply('Show my study progress last week',/45 min checked as studied/);assert.match(await msg.innerText(),/14 Dec 2026 – 20 Dec 2026/);
 msg=await expectReply('Show my study time for the last 14 days',/125 min checked as studied · 25 min in saved focus timers/);assert.match(await msg.innerText(),/10 Dec 2026 – 23 Dec 2026/);assert.doesNotMatch(await msg.innerText(),/60 min still planned/);
 await expectReply('Study progress on 2026-12-15',/No study checks or timer minutes are saved for this period/);
 await expectReply('Show my study progress last 60 days',/Which study period/);
 await expectReply('How much did I study tomorrow?',/Which study period/);
 await expectReply('How much have I studied for Cedar present?',/There aren’t any saved chapters for “Cedar present” yet/);
 await expectReply('How much have I studied for the last 7 days?',/125 min checked as studied · 25 min in saved focus timers/);
 assert.equal(await read(key),base);
 step='discover quick action without auto-send';const userMessages=await page.getByTestId('chat-message-you').count();
 await b('Quick actions').tap();await f('Search X actions').fill('review study minutes');await b('Review study minutes').tap();await f('Message X').waitFor();assert.equal(await f('Message X').inputValue(),'How much did I study ');assert.equal(await page.getByTestId('chat-message-you').count(),userMessages);
 if(w===390){
  step='peer changed bytes before reply';const newBytes=await page.evaluate(key=>{const cards=JSON.parse(localStorage.getItem(key));cards.find(c=>c.title==='Cedar fourth').studyPlan.sessions[0].minutes=15;const text=JSON.stringify(cards);localStorage.setItem(key,text);return text;},key);
  await expectReply('How much did I study today?',/saved study records or calendar changed|can’t verify your saved study records/);assert.equal(await read(key),newBytes);
  step='peer revised data cold reload';await page.reload();await waitChatReady();await expectReply('How much did I study today?',/60 min checked as studied · 25 min in saved focus timers/);
  await page.evaluate(({key,base})=>localStorage.setItem(key,base),{key,base});await page.reload();await waitChatReady();
 }
 step='distinct account and reload';track=false;
 await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await readyChat();track=true;
 await expectReply('How much did I study this week?',/No study checks or timer minutes are saved for this period/);assert.equal(await read(key),base);
 track=false;await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('agenda@example.invalid','Agenda Birch');await page.reload();await t('Agenda Birch').waitFor();await readyChat();track=true;
 await expectReply('How much did I study today?',/50 min checked as studied · 25 min in saved focus timers/);assert.equal(await read(key),base);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(writes,[]);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 console.log('PASS '+w+' actual credential study recap, full active/archived/closed totals, exact day/week/date, no inferred minutes, stale/owner/reload and no writes');
}catch(e){console.error('FAIL '+step,e,await page.locator('body').innerText().catch(()=>'').then(x=>x.slice(-3000)),{writes,errors,external});await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});process.exitCode=1;}finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
