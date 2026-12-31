const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const {verifyPeerRefusal}=require('./directGapPeer.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-free-learning',baseline=process.env.LIFEQUEST_FREE_LEARNING_BASELINE==='1';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference',timezoneId:w===430?'Asia/Karachi':'UTC'}),page=await ctx.newPage();
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true}),offer=page.getByTestId('chat-free-learning-offer'),agendaOffer=page.getByTestId('free-time-learning-suggestion');
const errors=[],external=[],writes=[];
const send=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
const login=async(email,label)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(label).waitFor();};
const chat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor();};
const snap=async(name,loc)=>{await loc.scrollIntoViewIfNeeded();await page.clock.runFor(150);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),w);await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
let step='login';
try{
 await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
 if(/\/rpc\/(.*(?:task_creation|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|create_task|delete_task|claim_reward))/.test(u.pathname)||['PATCH','DELETE'].includes(req.method()))writes.push(u.pathname);return route.continue();});
 await page.goto(site);await login('returning@example.invalid','Returning River');
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner,bytes=()=>page.evaluate(k=>localStorage.getItem(k),key);
 await b('Cards').tap();await b('New card').tap();await b('Project').tap();await f('Card name').fill('Kotlin practice course');await f('Deadline').fill('2027-01-10');await b('Save card').tap();await heading('Kotlin practice course').waitFor();await b('Home').tap();await chat();
 step='author actual roadmap';await send('Add learning steps to Kotlin practice course: Lesson: Arrays for 10 min; Practice: Lists for 5 min');await b('Review learning steps').waitFor();await b('Review learning steps').tap();await page.getByRole('checkbox',{name:'Require each selected step in order',exact:true}).tap();await b('Save selected learning steps').tap();await t('Learning roadmap saved. No tasks or rewards were added.').waitFor();await b('Chat').tap();await f('Message X').waitFor();const original=await bytes();
 step='quick X review';await send('What can I do in 25 minutes');
 if(baseline){await t('I need a time estimate to know what fits. You can add one in Agenda.').waitFor();assert.equal(await offer.count(),0);await snap('before',t('I need a time estimate to know what fits. You can add one in Agenda.'));assert.equal(await bytes(),original);console.log('BASELINE: no learning step offered despite ready item');return;}
 await offer.waitFor();assert.equal(await offer.getByText('Arrays · 10 min',{exact:true}).count(),1);assert.equal(await offer.getByText(/Lists/).count(),0);
 const open=offer.getByRole('button',{name:'Open saved learning step',exact:true});assert((await open.boundingBox()).height>=44);await snap('chat-review',offer);assert.equal(await bytes(),original);
 if(w===430){
   const edited=JSON.parse(original);edited[0].learningPath[0].minutes=40;
   await page.evaluate(({k,v})=>localStorage.setItem(k,v),{k:key,v:JSON.stringify(edited)});
   await open.tap();await t('That gap or learning step changed. Ask me again before starting. Nothing changed.').waitFor();assert.equal(await heading('Kotlin practice course').count(),0);assert.equal(await bytes(),JSON.stringify(edited));
   await page.evaluate(({k,v})=>localStorage.setItem(k,v),{k:key,v:original});await page.reload();await f('Message X').waitFor();
   await b('Agenda').tap();await b('Plan or rest').tap();await b('Suggest work for 25 minutes').waitFor();await page.waitForFunction(()=>{const e=document.querySelector('[aria-label="Suggest work for 25 minutes"]');return e&&e.getAttribute('aria-disabled')!=='true';});await b('← Home').tap();await chat();await send('What can I do in 25 minutes');await offer.waitFor();
 }
 if(process.env.LIFEQUEST_GAP_PEER==='chat'){
  await verifyPeerRefusal({browser,page,offer,button:'Open saved learning step',opened:page.getByTestId('free-time-selected-learning-step'),refusal:t('That gap or learning step changed. Ask me again before starting. Nothing changed.'),site,fixture,w,h,clock,email:'returning@example.invalid',label:'Returning River',snap,original,readBytes:bytes});return;
 }
 await open.tap();await heading('Kotlin practice course').waitFor();const exact=page.getByTestId('free-time-selected-learning-step');await exact.waitFor();await exact.getByRole('heading',{name:'Arrays',exact:true}).waitFor();await t('Waiting (1)').waitFor();assert.equal(await bytes(),original);await page.clock.runFor(150);const lead=await exact.getByRole('heading',{name:'Arrays',exact:true}).boundingBox();assert(lead&&lead.y>=0&&lead.y+lead.height<h,'selected step name must be in the initial viewport');await page.screenshot({path:out+'/exact-open-'+w+'.png'});await snap('exact-learning',exact);
 await b('Chat').tap();await f('Message X').waitFor();await send('What can I do in 25 minutes');await offer.waitFor();await offer.getByRole('button',{name:'Not now',exact:true}).tap();await offer.waitFor({state:'hidden'});assert.equal(await bytes(),original);
 step='Agenda identical choice';await b('Home').tap();await b('Agenda').tap();await b('Plan or rest').tap();await b('Suggest work for 25 minutes').tap();await agendaOffer.waitFor();await agendaOffer.getByText('Arrays · 10 min',{exact:true}).waitFor();assert.equal(await b('Suggest work for 15 minutes').count(),0);await snap('agenda-review',agendaOffer);
 if(process.env.LIFEQUEST_GAP_PEER==='agenda'){
  await verifyPeerRefusal({browser,page,offer:agendaOffer,button:'Open saved learning step',opened:page.getByTestId('free-time-selected-learning-step'),refusal:t('That gap or learning step changed. Ask again before starting. Nothing changed.'),site,fixture,w,h,clock,email:'returning@example.invalid',label:'Returning River',snap,original,readBytes:bytes});return;
 }
 if(w===390){
   const changed=JSON.parse(original);changed[0].learningPath[0].minutes=40;
   await page.evaluate(({k,v})=>localStorage.setItem(k,v),{k:key,v:JSON.stringify(changed)});
   await agendaOffer.getByRole('button',{name:'Open saved learning step',exact:true}).tap();
   await t('That gap or learning step changed. Ask again before starting. Nothing changed.').waitFor();assert.equal(await exact.count(),0);assert.equal(await bytes(),JSON.stringify(changed));
   await page.evaluate(({k,v})=>localStorage.setItem(k,v),{k:key,v:original});await page.reload();
   await b('Plan or rest').waitFor();await b('Plan or rest').tap();await b('Suggest work for 25 minutes').tap();await agendaOffer.waitFor();
 }
 await agendaOffer.getByRole('button',{name:'Open saved learning step',exact:true}).tap();await exact.waitFor();assert.equal(await bytes(),original);await b('Agenda').tap();await b('Plan or rest').waitFor();await b('Plan or rest').tap();await b('Suggest work for 25 minutes').tap();await agendaOffer.waitFor();await b('Keep gap free').tap();await t('Take a break. Your tasks will still be here.').waitFor();assert.equal(await agendaOffer.count(),0);
 step='travel review and buffer';await b('← Home').tap();await chat();await send('I’m home now');await page.getByTestId('travel-rest-check-in').waitFor();await f('Rest minutes').fill('5');await f('Free minutes after rest').fill('25');await b('See what fits').tap();await page.getByText(/If you want to learn, “Arrays” \(10 min\) from Kotlin practice course fits/).waitFor();assert.equal(await bytes(),original);
 if(w===390){
   await send('I’m home now');await page.getByTestId('travel-rest-check-in').waitFor();await f('Rest minutes').fill('5');await f('Free minutes after rest').fill('25');await b('See what fits').tap();await page.getByText(/Nothing on your flexible list fits/).waitFor();assert.equal(await bytes(),original);
 }
 step='owner switch';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('agenda@example.invalid','Agenda Birch');await t('Birch chat check').waitFor();await b('Agenda').tap();await b('Plan or rest').tap();await b('Suggest work for 25 minutes').waitFor();await page.waitForFunction(()=>{const e=document.querySelector('[aria-label="Suggest work for 25 minutes"]');return e&&e.getAttribute('aria-disabled')!=='true';});await b('← Home').tap();await chat();await send('What can I do in 25 minutes');await page.getByText(/“Birch chat check” fits/).waitFor();assert.equal(await offer.count(),0);assert.equal(await bytes(),original);
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS '+w+' genuine credential one ready authored learning step, exact route from X and Agenda, rest, stale guard and other owner, no writes');
}catch(e){console.error('FAILED '+step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-3500),JSON.stringify({writes,external,errors}));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});process.exitCode=1;}
finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
