const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-month-routines',baseline=process.env.LIFEQUEST_QA_BEFORE==='1';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});const selected='2027-01-03',title='Cedar weekend review';
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,timezoneId:w===430?'America/New_York':'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),h=n=>page.getByRole('heading',{name:n,exact:true}),panel=page.getByTestId('month-life-overview'),tile=d=>panel.getByTestId('month-day-'+d),errors=[],writes=[],external=[],summaryReads=[],detailReads=[];
 let step='sign in',track=false,fail=false,foreign=false;
 const send=async msg=>{await f('Message X').waitFor();await f('Message X').fill(msg);await b('Send message').tap();};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const ready=async()=>{await b('Quick actions').tap();await page.getByRole('tab',{name:'Today',exact:true}).tap();await b('Weekly workload').waitFor();await page.waitForFunction(()=>[...document.querySelectorAll('[role=button]')].some(e=>e.textContent==='Weekly workload'&&e.getAttribute('aria-disabled')!=='true'));await b('Close quick actions').tap();};
 const snap=async n=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/'+n+'-'+w+'.png'});};
 try{
 await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',async r=>{const req=r.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return r.continue();if(u.origin!==fixture){external.push(u.origin);return r.abort();}
  if(track&&(['PATCH','DELETE'].includes(req.method())||/\/rpc\/(.*(?:create.*task|save_reviewed_task|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|claim_reward|stop_reviewed_routine))/.test(u.pathname)))writes.push(u.pathname);
  if(u.pathname.endsWith('/month_routine_summary')){summaryReads.push(req.postDataJSON());if(fail)return r.fulfill({status:503,json:{}});if(foreign){const res=await r.fetch();return r.fulfill({response:res,json:{...(await res.json()),owner_id:'00000000-0000-4000-8000-000000000099'}});}}
  if(u.pathname.endsWith('/later_routine_day'))detailReads.push(req.postDataJSON());
  return r.continue();
 });
 await page.goto(site);await login('returning@example.invalid','Returning River');const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
 await b('Agenda').tap();step='author actual future routine and separate one-off';
 await b('Add task').tap();const dialog=page.getByRole('dialog');
 await dialog.getByRole('textbox',{name:'Task title',exact:true}).fill(title);
 await dialog.getByRole('radio',{name:'Routine',exact:true}).tap();
 for(const [i,d] of ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].entries()){
  const checkbox=dialog.getByRole('checkbox',{name:d,exact:true});if((await checkbox.getAttribute('aria-checked')==='true')!==[0,6].includes(i))await checkbox.tap();
 }
 await dialog.getByRole('textbox',{name:'Task date',exact:true}).fill(selected);await dialog.getByRole('textbox',{name:'Work time in minutes',exact:true}).fill('15');await dialog.getByRole('textbox',{name:'Effort',exact:true}).fill('2');
 await dialog.getByRole('button',{name:'Add task',exact:true}).tap();await dialog.waitFor({state:'hidden'});
 await b('Add task').tap();await dialog.getByRole('textbox',{name:'Task title',exact:true}).fill('Cedar report');await dialog.getByRole('textbox',{name:'Task date',exact:true}).fill(selected);await dialog.getByRole('textbox',{name:'Schedule time',exact:true}).fill('15:00');await dialog.getByRole('textbox',{name:'Work time in minutes',exact:true}).fill('20');await dialog.getByRole('button',{name:'Add task',exact:true}).tap();await dialog.waitFor({state:'hidden'});
 await b('← Home').tap();await b('Chat with X').tap();
 await ready();track=true;step='open month date';
 await send('Show my saved plan for the next 30 days');await panel.getByText('Verified saved dates',{exact:true}).waitFor();
 await panel.getByRole('button',{name:'Next seven dates',exact:true}).tap();
 const row=tile(selected);await row.getByText('1 one-off task start',{exact:true}).waitFor();
 if(baseline){assert.equal(await row.getByText('1 repeating plan',{exact:true}).count(),0);await row.scrollIntoViewIfNeeded();await snap('before');}
 else{
  await row.getByText('1 repeating plan',{exact:true}).waitFor();assert.equal(await row.getByText('1 saved routine entry',{exact:true}).count(),0);
  assert.equal(await tile('2027-01-02').getByText('1 repeating plan',{exact:true}).count(),0);
  await tile('2027-01-04').getByText('1 repeating plan',{exact:true}).waitFor();
  assert.equal(await tile('2027-01-05').getByText('1 repeating plan',{exact:true}).count(),0);
  assert.equal(summaryReads.length,1);assert.deepEqual(summaryReads[0],{expected_owner:owner,expected_today:'2026-12-23',expected_zone:'UTC'});assert.equal(detailReads.length,0);
  await row.scrollIntoViewIfNeeded();const contrast=await row.getByText('1 repeating plan',{exact:true}).evaluate(el=>{
   const lum=c=>c.match(/\d+/g).slice(0,3).map(Number).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
   const a=lum(getComputedStyle(el).color),b=lum(getComputedStyle(el.parentElement).backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
  });assert(contrast>=4.5,contrast);await snap('month');
 }
 await row.getByRole('button',{name:'Open saved date 3 Jan 2027',exact:true}).tap();
 const plan=page.getByTestId('later-routine-starts');await plan.getByText(title,{exact:true}).waitFor();await plan.getByText('Repeating plan',{exact:false}).last().waitFor();await plan.getByText('Any time · 15 min · Effort 2/5',{exact:true}).waitFor();await plan.getByText(title,{exact:true}).scrollIntoViewIfNeeded();await snap('daily');
 if(baseline){assert.equal(summaryReads.length,0);console.log('BASELINE: actual authored later repeating routine exists on the exact day, but the month counts only the one-off.');return;}
 assert.equal(detailReads.at(-1).selected_day,selected);await b('Chat').tap();await panel.getByText('Verified saved dates',{exact:true}).waitFor();await row.getByText('1 repeating plan',{exact:true}).waitFor();
 step='unavailable routine response retains verified one-offs';fail=true;await panel.getByRole('button',{name:'Refresh saved dates',exact:true}).tap();await panel.getByText('Later routine starts could not be verified.',{exact:true}).waitFor();await row.getByText('Routine starts unavailable',{exact:true}).waitFor();await row.getByText('1 one-off task start',{exact:true}).waitFor();await row.scrollIntoViewIfNeeded();await snap('unavailable');fail=false;
 await panel.getByRole('button',{name:'Refresh saved dates',exact:true}).tap();await panel.getByText('Verified saved dates',{exact:true}).waitFor();await row.getByText('1 repeating plan',{exact:true}).waitFor();
 if(w===390){step='reject foreign response without hiding other sources';foreign=true;await panel.getByRole('button',{name:'Refresh saved dates',exact:true}).tap();await row.getByText('Routine starts unavailable',{exact:true}).waitFor();await row.getByText('1 one-off task start',{exact:true}).waitFor();foreign=false;await panel.getByRole('button',{name:'Refresh saved dates',exact:true}).tap();await row.getByText('1 repeating plan',{exact:true}).waitFor();}
 await b('Close 30-day overview').tap();
 if(w===430){step='other owner actual credential isolation';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await login('agenda@example.invalid','Agenda Birch');await b('Chat with X').tap();await ready();await send('Show my saved plan for the next 30 days');await panel.getByText('Verified saved dates',{exact:true}).waitFor();assert.notEqual(summaryReads.at(-1).expected_owner,owner);await panel.getByRole('button',{name:'Next seven dates',exact:true}).tap();
  // The distinct fictional account has an existing saved skipped
  // occurrence on Jan 1 in the routine-schedule fixture. It is a saved
  // entry, never a projected start, completion, or new reward.
  const savedRow=tile('2027-01-01');await savedRow.getByText('1 saved routine entry',{exact:true}).waitFor();assert.equal(await savedRow.getByText('1 repeating plan',{exact:true}).count(),0);await savedRow.scrollIntoViewIfNeeded();await snap('saved-entry');
  await savedRow.getByRole('button',{name:'Open saved date 1 Jan 2027',exact:true}).tap();await page.getByTestId('later-routine-starts').getByText('Saved entry · Skipped',{exact:true}).waitFor();await b('Chat').tap();await panel.getByText('Verified saved dates',{exact:true}).waitFor();
  await row.getByRole('button',{name:'Open saved date 3 Jan 2027',exact:true}).tap();await page.getByTestId('later-routine-starts').getByText(/No verified routine starts on this date|loaded · refresh to check changes/).waitFor();assert.equal(await page.getByText(title,{exact:true}).count(),0);assert.notEqual(detailReads.at(-1).expected_owner,owner);}
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log('PASS '+w+' exact authored distinct routine starts, month/routine detail, independent fallback, no writes.');
 }catch(e){console.error('FAILED '+step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-4500));await snap('failure').catch(()=>{});throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
