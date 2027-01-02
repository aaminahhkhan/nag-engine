const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844;
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-overdue';assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
const {openSettingsSection}=require('./settingsNavigation.cjs');
const email='overdue@example.invalid',other='overdue-other@example.invalid',restEmail='overdue-rest@example.invalid',rule='B2_tasks_piling_up';
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function until(pred,reason){for(let i=0;i<200;i++){if(await pred())return;await pause(60);}throw Error(reason);}
const result=async(email)=>{const r=await fetch(fixture+'/qa/passive-result',{method:'POST',headers:{'Content-Type':'application/json','apikey':'local-signed-in-fixture-only','X-LifeQuest-QA-Control':'local-fixture-clock'},body:JSON.stringify({email})});assert(r.ok,await r.clone().text());return r.json();};
(async()=>{const browser=await chromium.launch({headless:true});const contexts=[];const claims=[],writes=[],errors=[],external=[];
 const client=async()=>{const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'});contexts.push(ctx);
   const p=await ctx.newPage();await p.clock.install({time:clock});p.on('pageerror',e=>errors.push(e.message));
   await ctx.route('**/*',async route=>{const u=new URL(route.request().url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
     if(u.pathname.includes('/rpc/')){const rpc=u.pathname.split('/').at(-1),args=route.request().postDataJSON();
       if(rpc==='claim_overdue_nag')claims.push({p,args:args.p_request});
       if(['save_reviewed_task_creation','create_chat_task_batch','complete_occurrence','uncomplete_occurrence','x_rewards_action','adjust_trust','claim_reward','purchase_reward'].includes(rpc))writes.push(rpc);}
     return route.continue();});return p;};
 const b=(p,n)=>p.getByRole('button',{name:n,exact:true}),t=(p,n)=>p.getByText(n,{exact:true}),cue=p=>p.getByTestId('overdue-checkin-caption');
 const login=async(p,email,name)=>{await p.goto(site);await p.getByRole('textbox',{name:'Email',exact:true}).fill(email);await p.getByLabel('Password',{exact:true}).fill('fixturepass123');await b(p,'Sign in').tap();await t(p,name).waitFor();await t(p,'0 Coins').waitFor();};
 let step='login two independent devices';
 try{
  const a=await client(),z=await client();await Promise.all([login(a,email,'Overdue Rowan'),login(z,email,'Overdue Rowan')]);
  step='actual two separate signed-in contexts contend before delivery';
  await until(async()=>{const r=await result(email);return r.attempts>=2&&r.shown.length===1},'exact two claims and one displayed B2 cue');
  const r=await result(email);assert.equal(r.claims,1);assert.equal(r.shown[0].rule_id,rule);assert.equal(r.shown[0].beat_index,0);
  const winner=claims.find(x=>x.args.claim_id===r.shown[0].passive_claim_id)?.p,loser=winner===a?z:a;assert(winner);
  const target=claims.find(x=>x.args.claim_id===r.shown[0].passive_claim_id).args.target;
  assert.equal(target.count,2);assert.equal(target.important,true);assert.equal(target.duration,25);assert.match(target.task_revision,/^[0-9a-f-]{36}$/);assert.match(target.occurrence_revision,/^[0-9a-f-]{36}$/);
  assert(!JSON.stringify(target).includes('Write notes'));await cue(winner).waitFor();assert.equal(await cue(loser).count(),0);
  assert.equal(await winner.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  const action=b(winner,'Review today');
  const caption=cue(winner),captionBox=await caption.boundingBox(),actionBox=await action.boundingBox(),companion=await winner.getByTestId('home-x-companion').boundingBox();
  assert(captionBox&&actionBox&&companion&&captionBox.y>=companion.y&&actionBox.y+actionBox.height<=companion.y+companion.height&&actionBox.height>=44,'Caption and action must be fully visible without scrolling');
  await winner.screenshot({path:out+'/overdue-home-'+w+'.png'});
  step='review opens actual Agenda, never marks tasks';await b(winner,'Review today').tap();
  const notes=winner.getByRole('checkbox',{name:/Write notes/});await notes.waitFor();assert.equal(await notes.getAttribute('aria-checked'),'false');assert.equal(writes.length,0);
  await winner.screenshot({path:out+'/overdue-agenda-'+w+'.png'});
  step='cold duplicate remains silent';await loser.reload();await t(loser,'Overdue Rowan').waitFor();
  await until(async()=>(await result(email)).attempts>r.attempts,'cold receipt recheck');
  assert.equal(await cue(loser).count(),0);assert.equal((await result(email)).shown.length,1);
  // A different real owner is allowed an independent check. Delay its
  // valid response, move to Agenda and complete the named row deliberately.
  // The old claimed response must not resurrect the cue.
  step='second account, delayed claim then change exact row';
  const p=await client();let release;const hold=new Promise(r=>release=r);let held=false;
  await p.route('**/rpc/claim_overdue_nag',async route=>{const req=route.request().postDataJSON().p_request;claims.push({p,args:req});const response=await route.fetch();const body=await response.json();if(body.outcome==='claimed'&&!held){held=true;await hold;}await route.fulfill({response,body:JSON.stringify(body)}).catch(()=>{});});
  await login(p,other,'Overdue Willow');await until(()=>held,'separate owner exact claim');
  assert.equal((await result(other)).shown.length,0);
  await b(p,'Agenda').tap();const otherNotes=p.getByRole('checkbox',{name:/Write notes/});await otherNotes.waitFor();
  await otherNotes.tap();await until(async()=>await otherNotes.getAttribute('aria-checked')==='true','explicit mark');
  release();await pause(250);assert.equal(await cue(p).count(),0);assert.equal((await result(other)).shown.length,0);
  assert.deepEqual(writes,['complete_occurrence']);assert.equal((await result(email)).shown.length,1);
  if(w===390){
   step='user-authored protected rest and explicit off/quiet suppression';
   const q=await client(),f=n=>q.getByRole('textbox',{name:n,exact:true}),click=n=>b(q,n).tap();
   await login(q,restEmail,'Rest Rowan');assert.equal((await result(restEmail)).attempts,0);
   await click('Agenda');await click('Plan or rest');await click('Manage protected time');await click('Add window');
   await q.getByRole('radio',{name:'Rest',exact:true}).tap();await f('Window name').fill('Quiet lunch break');
   await f('Window start').fill('10:45');await f('Window minutes').fill('60');await click('Save window');
   await t(q,'Quiet lunch break').waitFor();await click('Agenda');await click('← Home');
   await click('Settings');await openSettingsSection(q,'reminders');await q.getByRole('switch',{name:'X reminders',exact:true}).tap();
   await click('Save changes');await q.getByRole('heading',{name:'Profile & Settings',exact:true}).waitFor({state:'hidden'});
   await q.clock.runFor(32_000);assert.equal((await result(restEmail)).attempts,0,'active private rest must not even claim');
   await click('Settings');await openSettingsSection(q,'reminders');await f('Quiet hours start').fill('10:00');await f('Quiet hours end').fill('12:00');await click('Save changes');
   await q.getByRole('heading',{name:'Profile & Settings',exact:true}).waitFor({state:'hidden'});
   await click('Agenda');await click('Plan or rest');await click('Manage protected time');await click('Remove Quiet lunch break');await click('Confirm remove window');
   await t(q,'Quiet lunch break').waitFor({state:'hidden'});await click('Agenda');await click('← Home');
   await q.clock.runFor(32_000);assert.equal((await result(restEmail)).attempts,0,'quiet hours still suppress after explicit rest removal');
   await click('Settings');await openSettingsSection(q,'reminders');await click('Clear quiet hours');await click('Save changes');
   await q.getByRole('heading',{name:'Profile & Settings',exact:true}).waitFor({state:'hidden'});
   await until(async()=>(await result(restEmail)).shown.length===1,'the valid plan cue returns after rest and quiet are explicitly cleared');
   await cue(q).waitFor();await q.screenshot({path:out+'/overdue-after-rest-'+w+'.png'});
   assert.equal((await result(restEmail)).claims,1);assert.deepEqual(writes,['complete_occurrence']);
  }
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log(w+'px actual credentials B2: independent device reservation, truthful 2 known blocks, actual Home→Agenda action, cold duplicate refusal, separate owner delayed claim invalidated by explicit mark'+(w===390?', actual authored rest and quiet/off/return':'')+' PASS');
 }catch(e){console.error({step,claims:claims.length,writes,errors,external});for(const ctx of contexts)for(const p of ctx.pages())await p.screenshot({path:out+'/failure-'+w+'-'+contexts.indexOf(ctx)+'.png'}).catch(()=>{});throw e;}
 finally{for(const ctx of contexts)await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
