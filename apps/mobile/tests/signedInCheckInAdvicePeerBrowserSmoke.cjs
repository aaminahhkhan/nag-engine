const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright'),{cardSection}=require('./projectNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-checkin-advice-peer',baseline=process.env.LIFEQUEST_CHECKIN_ADVICE_BASELINE==='1';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference',timezoneId:w===430?'Asia/Karachi':'UTC'}),page=await ctx.newPage();
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true}),offer=page.getByTestId('chat-checkin-advice'),timeline=page.getByTestId('agenda-timeline');
const errors=[],external=[],writes=[],reads=[];
const send=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
const login=async(email,label)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(label).waitFor();};
const chat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor();};
const snap=async(name,loc)=>{await loc.scrollIntoViewIfNeeded();await page.clock.runFor(150);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),w);await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
let step='login';
try{
 await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
 if(u.pathname.endsWith('/rpc/reviewed_agenda_plan_snapshot'))reads.push(req.postDataJSON());
 if(/\/rpc\/(.*(?:task_creation|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|create_task|delete_task|claim_reward))/.test(u.pathname)||['PATCH','DELETE'].includes(req.method()))writes.push(u.pathname);return route.continue();});
 await page.goto(site);await login('returning@example.invalid','Returning River');
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner,bytes=()=>page.evaluate(k=>localStorage.getItem(k),key);
 await b('Cards').tap();await b('New card').tap();await b('Project').tap();await f('Card name').fill('Kotlin practice course');await f('Deadline').fill('2027-01-10');await b('Save card').tap();await heading('Kotlin practice course').waitFor();await b('Home').tap();await chat();
 step='author actual roadmap';await send('Add learning steps to Kotlin practice course: Lesson: Arrays for 10 min; Practice: Lists for 5 min');await b('Review learning steps').waitFor();await b('Review learning steps').tap();await page.getByRole('checkbox',{name:'Require each selected step in order',exact:true}).tap();await b('Save selected learning steps').tap();await t('Learning roadmap saved. No tasks or rewards were added.').waitFor();await b('Chat').tap();await f('Message X').waitFor();const original=await bytes();


 step='actual home check-in before remote peer inserts a fixed task';
 await send('I’m home now');await f('Rest minutes').fill('5');await f('Free minutes after rest').fill('25');await b('See what fits').tap();await offer.waitFor();await offer.getByText('Arrays · 10 min',{exact:true}).waitFor();const localBefore=await bytes(),beforeWrites=writes.length;
 const peer=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:'UTC'}),peerPage=await peer.newPage();try{
  await peer.route('**/*',r=>{const u=new URL(r.request().url());if([fixture,new URL(site).origin].includes(u.origin))return r.continue();external.push(u.origin);return r.abort();});
  await peerPage.clock.install({time:clock});await peerPage.goto(site);
  const pb=n=>peerPage.getByRole('button',{name:n,exact:true}),pf=n=>peerPage.getByRole('textbox',{name:n,exact:true});
  await pf('Email').fill('returning@example.invalid');await peerPage.getByLabel('Password',{exact:true}).fill('fixturepass123');await pb('Sign in').tap();await peerPage.getByText('Returning River',{exact:true}).waitFor();await pb('Chat with X').tap();await pf('Message X').fill('Add task: Peer fixed commitment today at 11:10 for 20 minutes');await pb('Send message').tap();const dialog=peerPage.getByRole('dialog');await dialog.getByRole('textbox',{name:'Task title',exact:true}).waitFor();await dialog.getByRole('button',{name:'Add task',exact:true}).tap();if(await dialog.getByRole('button',{name:'Keep and add task',exact:true}).count())await dialog.getByRole('button',{name:'Keep and add task',exact:true}).tap();await dialog.waitFor({state:'hidden'});await peerPage.getByText(/Saved “Peer fixed commitment”/).waitFor();
 }finally{await peer.close();}
 // Keep the first page's original local data, so this must use the canonical
 // date snapshot, not a simulated local storage edit or another task.
 await offer.getByRole('button',{name:'Open saved learning step',exact:true}).tap();await t('That estimate, saved entry or calendar changed. Ask me again before choosing work. Nothing changed.').waitFor();assert.equal(await heading('Kotlin practice course').count(),0);assert.equal(await offer.count(),0);assert.equal(await bytes(),localBefore);assert.equal(writes.length,beforeWrites);assert.equal(reads.length,1);assert.deepEqual(Object.keys(reads[0]).sort(),['expected_owner','expected_today','expected_zone','target_day']);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await snap('peer-refused',t('That estimate, saved entry or calendar changed. Ask me again before choosing work. Nothing changed.'));console.log('PASS actual remote peer commitment changed gap, original suggestion refused without mutation');
 }catch(e){console.error('FAILED '+step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-3500),JSON.stringify({writes,external,errors,reads}));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});process.exitCode=1;}finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
