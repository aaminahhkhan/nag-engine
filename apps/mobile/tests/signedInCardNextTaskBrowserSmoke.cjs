const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),today=clock.toISOString().slice(0,10),day=n=>new Date(Date.parse(today+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-card-next-task';fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
const errors=[],reads=[],writes=[],otherWrites=[],external=[];let step='login',holdAdvice=false,startAdvice,releaseAdvice;
const adviceStarted=new Promise(resolve=>{startAdvice=resolve}),adviceGate=new Promise(resolve=>{releaseAdvice=resolve});
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),dialog=()=>page.getByRole('dialog'),intro=()=>page.getByTestId('card-next-task-intro');
const send=async msg=>{await f('Message X').waitFor();await f('Message X').fill(msg);await b('Send message').tap();};
const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();await b('Chat with X').tap();
 // A visible composer can mount before the account-specific Agenda and cards
 // have loaded. Wait for the actual action's enabled state, not a fixed delay
 // or a weaker acceptance of the honest unavailable reply.
 await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();
 await b('Plan a saved next step').waitFor();await page.waitForFunction(()=>document.querySelector('[aria-label="Plan a saved next step"]')?.getAttribute('aria-disabled')!=='true');
 await b('Close quick actions').tap();
};
const modal=async(title,date,mins)=>{await intro().waitFor();assert.equal(await f('Task title').inputValue(),title);assert.equal(await f('Task title').isEditable(),false);assert.equal(await f('Task date').inputValue(),date);assert.equal(await f('Work time in minutes').inputValue(),mins);assert.equal(await f('Schedule time').inputValue(),'');assert.equal(await page.getByRole('radio',{name:'Routine',exact:true}).count(),0);};
await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
await ctx.route('**/*',async route=>{const u=new URL(route.request().url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
 if(u.pathname.includes('/rpc/')){const rpc=u.pathname.split('/').at(-1),args=route.request().postDataJSON();if(rpc==='check_learning_task_day')reads.push(args);if(holdAdvice&&rpc==='chat_saved_task_lookup'&&args.p_title==='Review subnetting'){startAdvice();await adviceGate;return route.continue().catch(()=>{});}if(rpc==='save_reviewed_learning_task_creation')writes.push(args);if(['save_reviewed_task_creation','create_chat_task_batch','complete_occurrence','uncomplete_occurrence','claim_reward','purchase_reward','adjust_trust'].includes(rpc))otherWrites.push(rpc);}return route.continue();});
try{
 await page.goto(site);await login('agenda@example.invalid','Agenda Birch');const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner;
 const cards=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key);
 step='author exact saved project and exam next steps';
 await send('Add cards: project: QA Portfolio | next: Draft case study outline; exam: QA Networks | next: Review subnetting; project: QA Undecided');
 await page.getByTestId('card-batch-review').waitFor();await b('Save selected cards').tap();await t('Saved 3 new cards. No tasks moved or reminders were scheduled.').waitFor();
 const original=await cards();assert.equal(original.find(c=>c.title==='QA Portfolio').nextStep,'Draft case study outline');assert.equal(original.find(c=>c.title==='QA Networks').nextStep,'Review subnetting');
 step='no guessed dates or steps';
 await send('Plan my next step for project QA Portfolio next week');await page.getByText(/Tell me the exact saved exam or project and date/).waitFor();
 await send('Plan my next step for project QA Undecided tomorrow');await page.getByText(/There is no task-sized next step saved/).waitFor();
 await send('Plan my next step for project missing tomorrow');await page.getByText(/couldn’t find that active saved project/).waitFor();
 assert.equal(writes.length,0);assert.deepEqual(await cards(),original);
 step='exact exam review leaves unknown estimate blank and cancel is safe';
 await send('Draft next step for exam QA Networks tomorrow');await modal('Review subnetting',day(1),'');
 await dialog().getByRole('button',{name:'Close',exact:true}).tap();await intro().waitFor({state:'hidden'});assert.equal(writes.length,0);
 step='review project and commit an ordinary separate far-dated task';
 const cmd='Plan my next step for project QA Portfolio on '+day(20)+' for 25 minutes';
 await send(cmd);await modal('Draft case study outline',day(20),'25');
 await page.screenshot({path:out+'/card-to-agenda-'+w+'.png',animations:'disabled'});
 assert.equal(writes.length,0);assert.deepEqual(await cards(),original);
 await dialog().getByRole('button',{name:'Add task',exact:true}).tap();
 await intro().waitFor({state:'hidden'});await page.getByText(/Saved “Draft case study outline” for .*Your card is unchanged/).waitFor();
 assert.equal(writes.length,1);assert.deepEqual(writes[0].p_review,{title:'Draft case study outline',kind:'one_off',effort:2,important:false,duration:25,clock:null,days:null,target_day:day(20),distinct_title:true});
 assert.deepEqual(await cards(),original);
 const label=new Date(day(20)+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
 await b('Open '+label).tap();const later=page.getByTestId('later-agenda-screen');await later.waitFor();await later.getByText('Draft case study outline',{exact:true}).waitFor();await later.getByText(label,{exact:true}).first().waitFor();await later.getByText('Draft case study outline',{exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/card-to-agenda-saved-'+w+'.png',animations:'disabled'});
 await b('Chat').tap();await f('Message X').waitFor();await send(cmd);await page.getByText(/already has a saved entry on/).waitFor();assert.equal(writes.length,1);
 if(w===320){
  step='same-owner source edit while advice is in flight';
  await send('Plan next step for exam QA Networks tomorrow for 15 minutes');await modal('Review subnetting',day(1),'15');
  holdAdvice=true;await dialog().getByRole('button',{name:'Add task',exact:true}).tap();
  await Promise.race([adviceStarted,page.waitForTimeout(6000).then(()=>{throw Error('Expected actual advice query was not started');})]);
  const url=site+'card-peer-inflight.html';await ctx.route(url,r=>r.fulfill({contentType:'text/html',body:'<title>Fictional peer</title>'}));
  const peer=await ctx.newPage();await peer.goto(url);const newer=await peer.evaluate(k=>{const rows=JSON.parse(localStorage.getItem(k));rows.find(c=>c.title==='QA Networks').nextStep='Peer changed while checking plan';localStorage.setItem(k,JSON.stringify(rows));return rows;},key);await peer.close();holdAdvice=false;releaseAdvice();
  await page.getByText(/saved next step changed/i).waitFor();assert.deepEqual(await cards(),newer);assert.equal(writes.length,1);assert.deepEqual(otherWrites,[]);
  await page.screenshot({path:out+'/card-to-agenda-stale-inflight-'+w+'.png'});await dialog().getByRole('button',{name:'Close',exact:true}).tap();await intro().waitFor({state:'hidden'});
 }
 if(w===390){
  step='same-owner peer changes exact source card during review';
  await send('Plan next step for exam QA Networks tomorrow for 15 minutes');await modal('Review subnetting',day(1),'15');
  const url=site+'card-peer.html';await ctx.route(url,r=>r.fulfill({contentType:'text/html',body:'<title>Fictional peer</title>'}));
  const peer=await ctx.newPage();await peer.goto(url);const newer=await peer.evaluate(k=>{const rows=JSON.parse(localStorage.getItem(k));rows.find(c=>c.title==='QA Networks').nextStep='Review routing instead';localStorage.setItem(k,JSON.stringify(rows));return rows;},key);await peer.close();
  await dialog().getByRole('button',{name:'Add task',exact:true}).tap();await page.getByText(/saved next step changed|private commitments could not be verified/i).waitFor();assert.deepEqual(await cards(),newer);assert.equal(writes.length,1);
  await dialog().getByRole('button',{name:'Close',exact:true}).tap();await intro().waitFor({state:'hidden'});
 }
 if(w===430){
  step='another account cannot read the first owner card';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await send(cmd);await page.getByText(/couldn’t find that active saved project/).waitFor();assert.equal(writes.length,1);assert.deepEqual(await cards(),original);
 }
 assert(reads.every(r=>Object.keys(r).sort().join(',')==='expected_owner,expected_today,expected_zone,p_title,target_day'));assert(!JSON.stringify(reads).includes('QA Portfolio'));assert.deepEqual(otherWrites,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS '+w+' actual credential next step reviewed, future date readback, duplicate refusal and unchanged card');
}catch(e){console.error('FAILED',step,{reads:reads.length,writes,otherWrites,errors,external},(await page.locator('body').innerText().catch(()=>'' )).slice(-2500));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
finally{releaseAdvice();await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
