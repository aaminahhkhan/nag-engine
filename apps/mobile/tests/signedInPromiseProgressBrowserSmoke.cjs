const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-promise-progress',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});let step='login';try{
 const ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],external=[],writes=[],reads=[],checkins=[];
 page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==new URL(site).origin&&u.origin!==fixture){external.push(u.origin);return route.abort();}
 if(u.origin===fixture){
  if(u.pathname.endsWith('/promises')&&u.searchParams.has('text'))reads.push({text:u.searchParams.get('text'),owner:u.searchParams.get('user_id')});
  if(u.pathname.endsWith('/rpc/reviewed_vow_checkin'))checkins.push(route.request().postDataJSON());
  else if(u.pathname.includes('/rpc/')&&/create.*promise|end.*promise|confirm.*promise|correct.*|checkin_vow|adjust_trust|claim_reward|complete_occurrence/.test(u.pathname))writes.push(u.pathname);
 }return route.continue();});
 const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),panel=page.getByTestId('promise-chat-progress');
 const send=async value=>{await f('Message X').fill(value);await b('Send message').tap();};
 const ready=async()=>{await b('Quick actions').tap();await page.getByRole('tab',{name:'X & me',exact:true}).tap();const p=b('Check promise progress');await p.waitFor();await page.waitForFunction(()=>{const e=Array.from(document.querySelectorAll('[aria-label="Check promise progress"]'))[0];return e&&e.getAttribute('aria-disabled')!=='true'&&!e.disabled;});await b('Close quick actions').tap();};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();await b('Chat with X').tap();await f('Message X').waitFor();await ready();};
 await page.clock.install({time:clock});await page.goto(site);await login('promise-progress@example.invalid','Promise Juniper');
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
 step='duplicate exact wording chooses active or past, no speculative result';
 await send('Show promise progress: Read 20 minutes');await panel.getByText('SAME WORDING · CHOOSE ONE',{exact:true}).waitFor();
 const radio=panel.getByRole('radio',{name:/active Read 20 minutes/});assert.equal(await radio.count(),1);assert.equal(await b('Show selected promise results').isDisabled(),true);await radio.tap();await b('Show selected promise results').tap();
 const week=panel.getByTestId('promise-week-progress');await week.getByRole('heading',{name:'Seven recorded days kept',exact:true}).waitFor();
 assert.equal(await week.getByText('0 broken · 0 corrected · 0 no result saved',{exact:true}).count(),1);
 assert.equal(await week.getByText('X: “Still going. Hm. Not bad.”',{exact:true}).count(),1);assert.equal(reads.length,2);assert(reads.every(r=>r.owner==='eq.'+owner));
 await week.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/promise-seven-'+w+'.png'});assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));
 if(w===390){
  await b('Choose another matching promise').tap();await panel.getByRole('radio',{name:/ended Read 20 minutes/}).tap();await b('Show selected promise results').tap();
  await panel.getByText('Past promise',{exact:true}).waitFor();assert.equal(await week.count(),0);await panel.getByText(/Broken/).first().waitFor();assert.equal(writes.length,0);
 }
 if(w===430){
  step='same-name selection changed during exact verification';
  await b('Choose another matching promise').tap();
  await page.route(url=>url.pathname.endsWith('/rest/v1/promises')&&url.searchParams.get('text')==='eq.Read 20 minutes',async route=>{
   const response=await route.fetch();const data=(await response.json()).map(r=>r.status==='active'?{...r,status:'ended',ends_at:clock.toISOString()}:r);
   return route.fulfill({response,json:data});
  },{times:1});
  await panel.getByRole('radio',{name:/active Read 20 minutes/}).tap();await b('Show selected promise results').tap();
  await panel.getByText(/couldn’t verify this saved history/).waitFor();assert.equal(await week.count(),0);
  await b('Retry promise progress').tap();await panel.getByText('SAME WORDING · CHOOSE ONE',{exact:true}).waitFor();
  await panel.getByRole('radio',{name:/active Read 20 minutes/}).tap();await b('Show selected promise results').tap();await week.getByRole('heading',{name:'Seven recorded days kept',exact:true}).waitFor();
 }
 await b('Close promise progress').tap();assert.equal(await panel.count(),0);
 step='corrected original, gap and actual broken not equated';
 await send('How is my promise "Keep my quiet plan" going?');await week.getByRole('heading',{name:'1 of 7 days recorded kept',exact:true}).waitFor();
 await week.getByText('1 broken · 1 corrected · 4 no result saved',{exact:true}).waitFor();assert.equal(await week.getByText(/Still going/).count(),0);
 await panel.getByText('Corrected to Broken; original retained.',{exact:true}).waitFor();
 await week.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/promise-gaps-'+w+'.png'});await b('Close promise progress').tap();
 step='weekly result never presented as daily streak';
 await send('Show promise progress: Practice weekly');await panel.getByText(/Week ending /).waitFor();assert.equal(await week.count(),0);await b('Close promise progress').tap();
 step='exact wrong title refuses, no guessing';
 await send('Show promise progress: Read 20');await panel.getByText(/No saved promise matches/).waitFor();assert.equal(await week.count(),0);await b('Close promise progress').tap();
 if(w===430){
  step='foreign result response rejected';
  await page.route(url=>url.pathname.endsWith('/rest/v1/promise_results')&&url.searchParams.has('promise_id'),async route=>{const response=await route.fetch();let data=await response.json();if(route.request().url().includes('promise_id=eq.'))data=data.map(r=>({...r,user_id:'foreign'}));return route.fulfill({response,json:data});},{times:1});
  await send('Show promise progress: Keep my quiet plan');await panel.getByText(/couldn’t verify this saved history/).waitFor();assert.equal(await week.count(),0);
  await b('Retry promise progress').tap();await week.getByRole('heading',{name:'1 of 7 days recorded kept',exact:true}).waitFor();await b('Close promise progress').tap();
 }
 step='same real summary inside ordinary Promises route';
 await send('Show promise progress: Keep my quiet plan');await week.waitFor();await panel.getByRole('button',{name:'Open Promises',exact:true}).tap();
 await page.getByRole('heading',{name:'Promises',exact:true}).waitFor();await b('View saved results for Keep my quiet plan').tap();
 const ordinary=page.getByTestId('promise-week-progress');await ordinary.getByText('1 broken · 1 corrected · 4 no result saved',{exact:true}).waitFor();
 await ordinary.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/promise-history-'+w+'.png'});
 step='daily check-in hierarchy and safe secondary controls';
 await b('Hide saved results for Keep my quiet plan').tap();
 const card=title=>page.getByTestId(/^active-promise-/).filter({has:page.getByText(title,{exact:true})});
 const first=card('Read 20 minutes'),second=card('Seven daily pages'),saved=card('Keep my quiet plan');
 const inCard=(row,label)=>row.getByRole('button',{name:label,exact:true});
 const firstKept=inCard(first,'Kept today'),firstBroke=inCard(first,'Broke it'),history=inCard(first,'View saved results for Read 20 minutes'),end=inCard(first,'Review end promise: Read 20 minutes');
 await t('2 personal check-ins to record today. Be honest, not perfect.').waitFor();
 assert(await firstKept.isEnabled());assert(await firstBroke.isEnabled());assert.equal(await inCard(saved,'Kept today').isEnabled(),false);assert.equal(await inCard(saved,'Broke it').isEnabled(),false);
 await first.scrollIntoViewIfNeeded();await page.getByRole('heading',{name:'Today’s promises',exact:true}).evaluate(el=>{for(let p=el.parentElement;p;p=p.parentElement){if(p.scrollHeight>p.clientHeight&&/auto|scroll/.test(getComputedStyle(p).overflowY)){p.scrollTop=0;break;}}});
 await page.screenshot({path:out+'/active-checkins-'+w+'.png'});assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));
 for(const target of [firstKept,firstBroke,history,end]){
  const bounds=await target.boundingBox();assert(bounds&&bounds.height>=43&&bounds.width>=43);
  const ratio=await target.evaluate(el=>{
   const label=Array.from(el.querySelectorAll('*')).find(n=>n.textContent.trim()&&n.children.length===0)||el;
   const rgb=value=>value.match(/[\d.]+/g).slice(0,3).map(Number);
   const lum=value=>rgb(value).map(x=>{const v=x/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
   let bg=el;while(bg&&['rgba(0, 0, 0, 0)','transparent'].includes(getComputedStyle(bg).backgroundColor))bg=bg.parentElement;
   const a=lum(getComputedStyle(label).color),b=lum(getComputedStyle(bg).backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
  });assert(ratio>=4.5,'Promise action contrast '+ratio);
 }
 const k=await firstKept.boundingBox(),br=await firstBroke.boundingBox();assert(Math.abs(k.y-br.y)<1&&Math.abs(k.width-br.width)<2);
 await end.tap();await t('End this promise? Future checks stop; past results and trust changes stay recorded.').waitFor();assert.equal(await firstKept.isEnabled(),false);await b('Keep promise active').tap();assert(await firstKept.isEnabled());assert.deepEqual(checkins,[]);assert.deepEqual(writes,[]);
 await history.tap();await first.getByRole('heading',{name:'Saved promise results',exact:true}).waitFor();assert.equal(await inCard(first,'Hide saved results for Read 20 minutes').getAttribute('aria-expanded'),'true');await inCard(first,'Hide saved results for Read 20 minutes').tap();
 assert.equal(await first.getByRole('heading',{name:'Saved promise results',exact:true}).count(),0);
 step='save both truthful choices via actual signed-in client, one exact day per vow';
 await firstKept.tap();await first.getByText('Saved result today: Kept',{exact:true}).waitFor();await t('1 personal check-in to record today. Be honest, not perfect.').waitFor();assert.equal(await firstKept.isEnabled(),false);assert.equal(await firstBroke.isEnabled(),false);
 await inCard(second,'Broke it').tap();await second.getByText('Saved result today: Broken',{exact:true}).waitFor();assert.equal(await inCard(second,'Kept today').isEnabled(),false);assert.equal(await t(/personal check-ins? to record today/).count(),0);
 assert.equal(checkins.length,2);assert.deepEqual(checkins.map(x=>x.p_kept),[true,false]);assert(checkins.every(x=>x.expected_owner===owner&&x.expected_zone==='UTC'&&x.expected_day===clock.toISOString().slice(0,10)&&typeof x.p_client_event_id==='string'));assert.notEqual(checkins[0].p_promise_id,checkins[1].p_promise_id);
 await first.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/active-saved-'+w+'.png'});
 await b('Chat').tap();await f('Message X').waitFor();
 await send('Show promise progress: Seven daily pages');await week.waitFor();await panel.getByRole('button',{name:'Open Promises',exact:true}).tap();await second.getByText('Saved result today: Broken',{exact:true}).waitFor();assert.equal(await inCard(second,'Broke it').isEnabled(),false);assert.equal(checkins.length,2);
 await b('Chat').tap();await f('Message X').waitFor();
 if(w===430){
  step='other owner sees no saved promise';
  await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');
  await send('Show promise progress: Keep my quiet plan');await panel.getByText(/No saved promise matches/).waitFor();assert.equal(await week.count(),0);await b('Close promise progress').tap();
 }
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log('PASS: genuine credential exact promise progress / milestones '+w+'px');
 }catch(e){console.error('FAILED at '+step);await browser.contexts()[0]?.pages()[0]?.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
 finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
