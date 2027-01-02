const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-overlap-actual';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference',timezoneId:w===430?'Asia/Karachi':'UTC'});
const page=await ctx.newPage(),errors=[],external=[],rpc=[],writes=[];let step='login';
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true}),panel=page.getByTestId('agenda-conflict-review');
const send=async msg=>{await f('Message X').fill(msg);await b('Send message').tap();};
const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();await b('Chat with X').tap();await f('Message X').waitFor();await b('Quick actions').tap();await page.getByRole('tab',{name:'Today',exact:true}).tap();await page.waitForFunction(()=>{const el=document.querySelector('[aria-label="Check open time"]');return el&&el.getAttribute('aria-disabled')!=='true';});await b('Close quick actions').tap();};
const openAudit=async()=>{await send('Do I have overlapping commitments tomorrow?');await f('Window start').waitFor();assert.equal(await f('Window start').inputValue(),'');await b('Review time overlaps').tap();await panel.getByRole('heading',{name:'Saved time overlaps',exact:true}).waitFor();};
await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}if(u.pathname.includes('/rpc/')){const name=u.pathname.split('/').at(-1),body=route.request().postDataJSON();rpc.push({name,body});if(/save_reviewed_.*agenda_schedule|create.*task|complete_occurrence|uncomplete_occurrence|adjust_trust|purchase_reward|claim_reward/.test(name))writes.push(name);}return route.continue();});
try{
 await page.goto(site);await login('agenda@example.invalid','Agenda Birch');
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/medications/v1/'+owner,read=()=>page.evaluate(k=>localStorage.getItem(k),key);
 step='read-only saved date with no overlap';
 await openAudit();await panel.getByRole('heading',{name:'No known overlaps',exact:true}).waitFor();await panel.getByText('1 timed commitment checked. Some overlaps may be intentional. Nothing is moved.',{exact:true}).waitFor();
 assert.equal(await panel.getByText('Birch read chapter',{exact:true}).count(),0);assert.equal(await read(),null);
 await b('Back to time review').tap();assert.equal(await f('Window start').inputValue(),'');await b('Chat').tap();await f('Message X').waitFor();
 step='actual private reminder and exact saved class overlap';
 await send('Private reminder: Fictional overlap secret tomorrow at 10:15 am');await f('Medication name').waitFor();assert.equal(await f('Medication reminder time').inputValue(),'10:15');
 await f('Dose as written').fill('sample test dose');await f('Dose unit').fill('sample unit');await f('Medication instruction source').fill('Fictional label');await b('Save reminder').tap();await t('Your private reminder is saved on this device. I won’t include its details in chat.').waitFor();
 const original=await read();assert(original.includes('Fictional overlap secret'));
 await openAudit();await panel.getByRole('heading',{name:'1 overlapping pair',exact:true}).waitFor();
 await panel.getByText('10:15 – 10:16 · same time',{exact:true}).waitFor();await panel.getByText('Birch fixed class',{exact:true}).waitFor();await panel.getByText('Private reminder',{exact:true}).waitFor();
 assert(!(await panel.innerText()).includes('Fictional overlap secret'));assert(!(await panel.innerText()).includes('sample test dose'));assert.deepEqual(await read(),original);
 await panel.getByRole('heading',{name:'Saved time overlaps'}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/saved-overlap-'+w+'.png',animations:'disabled'});
 const exact=b('Open saved date in Agenda');const box=await exact.boundingBox();assert(box&&box.height>=44&&box.x>=0&&box.x+box.width<=w);
 await exact.tap();const agenda=page.getByTestId('agenda-timeline');await agenda.getByRole('heading',{name:'Agenda for 24 Dec 2026',exact:true}).waitFor();await agenda.getByRole('button',{name:/Open Birch fixed class/}).waitFor();assert.equal(await agenda.getByRole('button',{name:/Open Birch chat check/}).count(),0);
 await b('← Chat').tap();await f('Message X').waitFor();assert.deepEqual(await read(),original);
 if(w===390){
   step='stale local private schedule blocks reliance';
   await openAudit();await panel.getByRole('heading',{name:'1 overlapping pair',exact:true}).waitFor();
   const peer=await ctx.newPage();await peer.goto(site);
   const newer=await peer.evaluate(k=>{const store=JSON.parse(localStorage.getItem(k));store.reminders[0].times=['11:15'];localStorage.setItem(k,JSON.stringify(store));return JSON.stringify(store);},key);
   await t('Saved data or calendar changed. Check again before relying on these times.').waitFor();
   assert.equal(await panel.getByText('Birch fixed class',{exact:true}).count(),0);assert.equal(await b('Open saved date in Agenda').count(),0);assert.equal(await read(),newer);
   await peer.close();await b('Reload planning data').tap();await f('Window start').waitFor();
   await b('Review time overlaps').tap();await panel.getByRole('heading',{name:'No known overlaps',exact:true}).waitFor();
   await b('Back to time review').tap();await b('Chat').tap();await f('Message X').waitFor();
 }
 if(w===430){
   step='independent account';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await openAudit();await panel.getByRole('heading',{name:'No known overlaps',exact:true}).waitFor();assert.equal(await panel.getByText('Birch fixed class',{exact:true}).count(),0);assert.deepEqual(await read(),original);
 }
 assert(!rpc.some(x=>JSON.stringify(x.body).includes('Fictional overlap secret')||JSON.stringify(x.body).includes('sample test dose')));
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 assert(rpc.filter(x=>x.name==='reviewed_agenda_plan_snapshot').length>=2);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 console.log('PASS '+w+' real owner exact-date overlap, actual reminder redaction, no writes, stale-source refusal and owner isolation');
}catch(e){console.error('FAILED',step,{errors,writes,external},(await page.locator('body').innerText().catch(()=>'' )).slice(-3000));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
