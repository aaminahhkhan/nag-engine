const assert=require('node:assert/strict');
async function addPeerCommitment(browser,page,{site,fixture,w,h,clock,email,label}){
 const peer=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:'UTC'}),pp=await peer.newPage();
 try{
  await pp.clock.install({time:clock});await peer.route('**/*',r=>[fixture,new URL(site).origin].includes(new URL(r.request().url()).origin)?r.continue():r.abort());
  const b=n=>pp.getByRole('button',{name:n,exact:true}),f=n=>pp.getByRole('textbox',{name:n,exact:true});
  await pp.goto(site);await f('Email').fill(email);await pp.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await pp.getByText(label,{exact:true}).waitFor();
  await b('Agenda').tap();await b('Add task').tap();const d=pp.getByRole('dialog'),df=n=>d.getByRole('textbox',{name:n,exact:true});
  await df('Task title').fill('Peer fixed commitment');await df('Task date').fill(clock.toISOString().slice(0,10));await df('Schedule time').fill('11:05');await df('Work time in minutes').fill('20');
  const saved=pp.waitForResponse(r=>r.url().endsWith('/rpc/save_reviewed_task_creation')&&r.request().method()==='POST');await d.getByRole('button',{name:'Add task',exact:true}).tap();assert((await saved).ok());await d.waitFor({state:'hidden'});await pp.getByText('Peer fixed commitment',{exact:true}).waitFor();
 }catch(e){console.error('Peer setup:',(await pp.locator('body').innerText().catch(()=>'' )).slice(-2500));throw e;}finally{await peer.close();}
 await page.bringToFront();await page.waitForFunction(()=>document.visibilityState==='visible');
}
async function verifyPeerRefusal({browser,page,offer,button,opened,refusal,site,fixture,w,h,clock,email,label,snap,original,readBytes}){
 await addPeerCommitment(browser,page,{site,fixture,w,h,clock,email,label});
 const baseline=process.env.LIFEQUEST_GAP_PEER_BASELINE==='1';
 const reads=[],writes=[],errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.url().endsWith('/rpc/reviewed_agenda_plan_snapshot'))reads.push(r.postDataJSON());if(/\/rpc\/(.*(?:task_creation|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|save_reviewed_.*agenda_schedule|create.*task|edit.*task|move.*task|archive.*task))/.test(r.url())||['PATCH','DELETE'].includes(r.method()))writes.push(r.url());});
 await offer.getByRole('button',{name:button,exact:true}).tap();
 if(baseline){await opened.waitFor();assert.equal(reads.length,0);await snap('baseline-stale-'+process.env.LIFEQUEST_GAP_PEER,opened);console.log('REPRODUCED stale '+button+' after real peer commitment');}
 else{
  await refusal.waitFor();assert.equal(await opened.count(),0);assert.equal(reads.length,1);
  assert.deepEqual(Object.keys(reads[0]).sort(),['expected_owner','expected_today','expected_zone','target_day']);
  await snap('peer-refused-'+process.env.LIFEQUEST_GAP_PEER,refusal);console.log('PASS '+button+' refuses real peer commitment, date-only read');
 }
 assert.deepEqual(await readBytes(),original);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
}
module.exports={verifyPeerRefusal};
