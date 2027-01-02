const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright'),{openProjectCard}=require('./projectNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844;
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-learning-read',clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
const name='Kotlin course',deadline='10 Jan 2027';
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true}),errors=[],writes=[],external=[];
const send=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
const login=async(email,label)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(label).waitFor();};
const chat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor();};
await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
 if(/\/rpc\/(.*(?:task_creation|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|create_task|delete_task|claim_reward))/.test(u.pathname)||['PATCH','DELETE'].includes(req.method()))writes.push(u.pathname);return route.continue();});
let step='login';
try{
 await page.goto(site);await login('agenda@example.invalid','Agenda Birch');await b('Cards').tap();await b('New card').tap();await b('Project').tap();await f('Card name').fill(name);await f('Deadline').fill('2027-01-10');await b('Save card').tap();await heading(name).waitFor();await b('Home').tap();await chat();
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner,bytes=()=>page.evaluate(k=>localStorage.getItem(k),key);
 await send('Add learning steps to '+name+': Lesson: Arrays for 25 min; Practice: Lists for 20 min');
 await b('Review learning steps').waitFor();await b('Review learning steps').tap();await page.getByRole('checkbox',{name:'Require each selected step in order',exact:true}).tap();await b('Save selected learning steps').tap();await t('Learning roadmap saved. No tasks or rewards were added.').waitFor();
 await b('Chat').tap();await f('Message X').waitFor();
 const initial=await bytes();
 step='explicit named read';
 if(w===320&&process.env.LIFEQUEST_LEARNING_READ_BASELINE!=='1'){
   await b('Quick actions').tap();const search=page.getByRole('textbox',{name:'Search X actions',exact:true});await search.fill('open a learning path');await page.getByTestId('chat-action-results').getByRole('button',{name:'Open a learning path',exact:true}).tap();assert.equal(await f('Message X').inputValue(),'Show my learning path for ');
 }
 await send('Show my learning progress for '+name);
 if(process.env.LIFEQUEST_LEARNING_READ_BASELINE==='1'){
   await page.waitForTimeout(800);assert.equal(await page.getByTestId('chat-learning-read').count(),0);
   await page.screenshot({path:out+'/before-'+w+'.png'});console.log('BASELINE: named saved path not offered');return;
 }
 const panel=page.getByTestId('chat-learning-read');await panel.waitFor();
 const choice=panel.getByRole('button',{name:'Open learning path: '+name+' · '+deadline,exact:true});
 await choice.scrollIntoViewIfNeeded();await t('0 / 2 checked · 1 ready · 1 waiting').waitFor();assert((await choice.boundingBox()).height>=44);await page.screenshot({path:out+'/named-review-'+w+'.png'});
 await choice.tap();await heading(name).waitFor();await t('Ready now (1)').waitFor();await t('Waiting (1)').waitFor();
 await t('Ready now (1)').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/ready-'+w+'.png'});
 assert.equal(await bytes(),initial);
 step='ordinary path and return';await b('Chat').tap();await f('Message X').waitFor();
 await send('Show my learning path for Missing course');await t('No active project has that exact name. Check your saved Cards.').waitFor();assert.equal(await panel.count(),0);
 await send('Show my learning progress');await page.getByText(/Kotlin course: 0 of 2 checked, 1 ready, 1 waiting/).waitFor();
 if(w===390){
  step='distinct exact names and deadlines';await b('Home').tap();await b('Cards').tap();await b('New card').tap();await b('Project').tap();await f('Card name').fill(name);await f('Deadline').fill('2027-01-11');await b('Save card').tap();await heading(name).waitFor();await b('Home').tap();await chat();const both=await bytes();
  await send('Show my learning path for Kotlin course');await panel.waitFor();await choice.waitFor();const other=panel.getByRole('button',{name:'Open learning path: Kotlin course · 11 Jan 2027',exact:true});await other.waitFor();await t('No learning steps saved yet').waitFor();await other.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/duplicate-'+w+'.png'});
  await other.tap();await heading(name).waitFor();await t('Your learning path is empty. Add a step you want to work on.').waitFor();assert.equal(await bytes(),both);await b('Chat').tap();
 }
 if(w===430){
  await send('What should I learn next for Kotlin course?');await panel.waitFor();
  const peer=await ctx.newPage();await peer.clock.install({time:clock});await peer.goto(site+'#/cards');await openProjectCard(peer,name,{section:'Plan'});await peer.getByRole('button',{name:'Open learning path',exact:true}).tap();
  await peer.getByRole('button',{name:'Complete learning: Arrays',exact:true}).tap();await peer.getByRole('button',{name:'Confirm learning completion',exact:true}).tap();await peer.getByText('Learning step checked.',{exact:true}).waitFor();await peer.close();const changed=await bytes();assert.notEqual(changed,initial);
  if(await choice.isVisible()){await choice.tap();await t('The saved path changed. Reload Cards and ask again.').waitFor();}
  else await t('The saved path or calendar changed. Ask again before opening.').waitFor();
  assert.equal(await bytes(),changed);assert.equal(await heading(name).count(),0);
  await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await chat();await send('Show my learning path for Kotlin course');await t('No active project has that exact name. Check your saved Cards.').waitFor();assert.equal(await panel.count(),0);assert.equal(await bytes(),changed);
 }
 assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(external,[]);console.log('PASS '+w+' named learning path, exact ordinary prerequisite/ready state, return to Chat and unchanged readback'+(w===430?', stale peer and owner isolation':''));
}catch(e){console.error('FAILED '+step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-2500));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});process.exitCode=1;}
finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
