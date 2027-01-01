const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=+process.env.LIFEQUEST_AUTH_WIDTH||390,h=w===320?640:w===360?780:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-focus-history';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},timezoneId:'Asia/Karachi',isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),panel=page.getByTestId('focus-history-panel'),rows=panel.getByTestId('focus-history-row'),count=panel.getByTestId('focus-history-count');
 const calls=[],external=[],errors=[];let owner='',stage='login',fault='',hold=false,held=false,release=null,archiveRows=[];
 await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',async r=>{
  const q=r.request(),u=new URL(q.url());if(u.origin===new URL(site).origin)return r.continue();if(u.origin!==fixture){external.push(u.origin);return r.abort();}
  if(u.pathname.includes('/rpc/reviewed_focus_reward_')){
   const name=u.pathname.split('/').at(-1),body=q.postDataJSON();calls.push({name,body});if(owner)assert.equal(body.expected_owner,owner);
   if(name==='reviewed_focus_reward_history')assert.deepEqual(Object.keys(body).sort(),['expected_owner','p_limit']);
   if(name==='reviewed_focus_reward_archive'){
    assert.deepEqual(Object.keys(body),['expected_owner']);const res=await r.fetch(),data=await res.json();archiveRows=data.rows;
    if(hold){hold=false;held=true;await new Promise(resolve=>release=resolve);return r.fulfill({response:res}).catch(()=>{});}
    if(fault==='foreign')return r.fulfill({response:res,json:{...data,owner_id:'00000000-0000-4000-8000-000000000099'}});
    if(fault==='missing')return r.fulfill({response:res,json:{...data,rows:data.rows.slice(1,24)}});
    if(fault==='invalid')return r.fulfill({response:res,json:{...data,rows:[...data.rows.slice(0,25),{...data.rows[25],xp_awarded:999},data.rows[26]]}});
    return r.fulfill({response:res,json:data});
   }
  }
  return r.continue();
 });
 const actionCount=()=>calls.filter(x=>x.name==='reviewed_focus_reward_action').length;
 const archiveCount=()=>calls.filter(x=>x.name==='reviewed_focus_reward_archive').length;
 const login=async(email,display)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(display).waitFor();owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);};
 const open=async()=>{await b('Show focus history').scrollIntoViewIfNeeded();await b('Show focus history').tap();await panel.waitFor();};
 const close=async()=>{await b('Close focus history').tap();await panel.waitFor({state:'hidden'});};
 const shot=async name=>{assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
 // Text is contained in the same RN element; use locator text matcher.
 const displayed=async text=>{await count.waitFor();await page.waitForFunction(({text})=>document.querySelector('[data-testid="focus-history-count"]')?.textContent===text,{text});};
 const recent=async()=>{await displayed('Showing 1–6 of 20 matching recent sessions');assert.equal(await rows.count(),6);const close=b('Close focus history'),box=await close.boundingBox();assert(box&&box.width>=44&&box.height>=44&&box.y+box.height<=h+1);assert(await close.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}));if(w===320){const first=await rows.first().boundingBox(),footer=await panel.getByTestId('focus-history-pagination').boundingBox();assert(first&&footer&&first.y+first.height<=footer.y+1,'first complete record is visible at 320px');}};
 const all=async()=>{await displayed('Showing 1–6 of 27 matching saved sessions');assert.equal(await rows.count(),6);};
 const browse=async()=>{await b('Browse all saved sessions').tap();await all();};
 const pointer=()=>page.evaluate(()=>{const key=Object.keys(localStorage).find(k=>k.startsWith('@lifequest/focus-reward-retry/v1/'));return key?localStorage.getItem(key):null;});
 const selectStatus=async label=>{await page.getByRole('radio',{name:label,exact:true}).tap();};
 const contrast=locator=>locator.evaluate(el=>{const rgb=x=>x.match(/[\d.]+/g).map(Number),l=c=>{const a=c.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});return .2126*a[0]+.7152*a[1]+.0722*a[2];};let bg=el;while(bg&&getComputedStyle(bg).backgroundColor==='rgba(0, 0, 0, 0)')bg=bg.parentElement;const a=l(rgb(getComputedStyle(el).color)),b=l(rgb(getComputedStyle(bg).backgroundColor));return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);});
 try{
  await page.goto(site);await login('returning@example.invalid','Returning River');await b('Focus & earn').tap();await t('SERVER-TIMED SESSION · 15 MIN').waitFor();const initialActions=actionCount(),initialPointer=await pointer();await open();await recent();assert.equal(archiveCount(),0);assert(await contrast(count)>=4.5);await shot('recent');
  if(w===320){
   stage='bounded recent pages and explicitly all 27';for(let i=0;i<3;i++)await b('Next focus page').tap();await displayed('Showing 19–20 of 20 matching recent sessions');assert.equal(await rows.count(),2);assert.equal(await b('Next focus page').isEnabled(),false);await shot('recent-end');
   await browse();await shot('archive-first');for(let i=0;i<4;i++)await b('Next focus page').tap();await displayed('Showing 25–27 of 27 matching saved sessions');assert.equal(await rows.count(),3);assert.equal(await b('Next focus page').isEnabled(),false);await shot('archive-oldest');
   // Exact same date can have two independent saved records. The complete
   // archived order is preserved, even across the old 20-row boundary.
   await b('Filter focus history').tap();await selectStatus('Claimed');await displayed('Showing 1–6 of 8 matching saved sessions');assert((await rows.allInnerTexts()).every(x=>x.includes('Claimed')));await b('Next focus page').tap();await displayed('Showing 7–8 of 8 matching saved sessions');await shot('claimed-filter');await b('Filter focus history').tap();await selectStatus('All statuses');await b('Filter focus history').tap();
   await f('Focus history UTC date').fill('2026-11-28');await b('Apply date').tap();await displayed('Showing 1–2 of 2 matching saved sessions');assert.equal(await rows.count(),2);assert((await rows.allInnerTexts()).every(x=>x.includes('28 Nov 2026')));await shot('old-date-filter');
   await b('Filter focus history').tap();await f('Focus history UTC date').fill('2026-02-29');await b('Apply date').tap();await panel.getByRole('alert').filter({hasText:'Enter a real UTC date as YYYY-MM-DD.'}).waitFor();await displayed('Showing 1–2 of 2 matching saved sessions');await b('Clear date').tap();await all();assert.equal(archiveCount(),1);await close();await t('SERVER-TIMED SESSION · 15 MIN').waitFor();assert.equal(actionCount(),initialActions);assert.equal(await pointer(),initialPointer);
  }else if(w===360){
   stage='held read close and actual resume event must stay read-only';hold=true;await b('Browse all saved sessions').tap();await new Promise((resolve,reject)=>{const t=setInterval(()=>{if(held){clearInterval(t);resolve();}},20);setTimeout(()=>{clearInterval(t);reject(Error('archive not held'));},5000);});await page.keyboard.press('Escape');await panel.waitFor({state:'hidden'});release?.();await page.waitForTimeout(250);assert.equal(await panel.count(),0);assert.equal(actionCount(),initialActions);await open();await recent();await browse();
   await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await panel.getByRole('alert').filter({hasText:'Check saved history again.'}).waitFor();assert.equal(await rows.count(),0);assert.equal(actionCount(),initialActions);assert.equal(await pointer(),initialPointer);await shot('resume-stale');
   await b('Check saved history again').tap();await all();assert.match(await rows.first().innerText(),/Last saved: active/);
   const advance=await fetch(fixture+'/qa/advance-focus',{method:'POST',headers:{apikey:'local-signed-in-fixture-only','Content-Type':'application/json','X-LifeQuest-QA-Control':'local-fixture-clock'},body:JSON.stringify({email:'returning@example.invalid',seconds:20*60})});assert(advance.ok,await advance.clone().text());await page.clock.fastForward(20*60*1000);
   await b('Refresh focus history').tap();await all();assert.match(await rows.first().innerText(),/Last saved: active/);assert.equal(actionCount(),initialActions);await shot('read-only-after-server-time');
   await close();await t('Check your current saved session again after returning. History is read-only.').waitFor();assert.equal(await b('Claim focus reward').count(),0);assert.equal(actionCount(),initialActions);await b('Check').tap();await t('Session expired').waitFor();assert.equal(actionCount(),initialActions+1);await shot('explicit-session-check');
  }else if(w===390){
   stage='foreign archive, omitted known records, invalid claim and explicit retry';fault='foreign';await b('Browse all saved sessions').tap();await panel.getByRole('alert').filter({hasText:'Couldn’t verify your saved focus history.'}).waitFor();assert.equal(await rows.count(),0);await shot('foreign-refused');fault='';await b('Retry focus history').tap();await all();
   fault='missing';await b('Refresh focus history').tap();await panel.getByRole('alert').filter({hasText:'Couldn’t verify your saved focus history.'}).waitFor();assert.equal(await rows.count(),0);await shot('missing-refused');fault='';await b('Return to recent sessions').tap();await recent();await browse();
   fault='invalid';await b('Refresh focus history').tap();await panel.getByRole('alert').filter({hasText:'Couldn’t verify your saved focus history.'}).waitFor();assert.equal(await rows.count(),0);fault='';await b('Retry focus history').tap();await all();await close();assert.equal(actionCount(),initialActions);assert.equal(await pointer(),initialPointer);
  }else{
   stage='archive available with no render spill, distinct account isolation';await browse();await b('Filter focus history').tap();await selectStatus('Saved active');await displayed('Showing 1–1 of 1 matching saved sessions');assert.match(await rows.first().innerText(),/Last saved: active/);await shot('saved-active-filter');await close();assert.equal(actionCount(),initialActions);assert.equal(await pointer(),initialPointer);await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('agenda@example.invalid','Agenda Birch');await b('Focus & earn').tap();await b('Start focus session').waitFor();await open();await t('No saved focus sessions yet.').waitFor();assert.equal(await rows.count(),0);assert.equal(await b('Browse all saved sessions').count(),0);await shot('other-owner-empty');await close();
  }
  assert(calls.filter(x=>x.name==='reviewed_focus_reward_action').every(x=>x.body.p_action==='view'));assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('PASS '+w+' genuine credentials, complete older focus history, exact paging/filter/owner, read-only foreground/close and no new session/reward');
 }catch(e){console.error('FAILED',stage,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-3500),{calls,external,errors});await shot('failure').catch(()=>{});throw e;}finally{release?.();await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
