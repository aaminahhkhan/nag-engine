const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright'),{openPromiseView}=require('./promiseNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-proof-library',baseline=process.env.LIFEQUEST_QA_BASELINE==='1';
const pixel='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference',timezoneId:'UTC'}),p=await ctx.newPage();
const b=n=>p.getByRole('button',{name:n,exact:true}),t=n=>p.getByText(n,{exact:true}),f=n=>p.getByRole('textbox',{name:n,exact:true});
let step='login',track=false,failList=false,failRead=false,refuseBackup=false,lost=false;
const writes=[],listReads=[],selectedReads=[],errors=[],external=[];
const login=async(email,display)=>{await f('Email').fill(email);await p.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(display).waitFor();};
const active=async name=>{await p.goto(site+'#/promises');await openPromiseView(p,'active');return p.locator('[data-testid^="active-promise-"]').filter({has:p.getByText(name,{exact:true})});};
const open=async name=>{const card=await active(name);await card.getByRole('button',{name:'Attach photo and note',exact:true}).tap();return card.locator('[data-testid^="proof-editor-"]');};
const snap=async(target,filename)=>{await target.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));await p.screenshot({path:out+'/'+filename+'-'+w+'.png',animations:'disabled'});};
const tap=async target=>{await target.scrollIntoViewIfNeeded();const box=await target.boundingBox();assert(box&&box.height>=44&&box.x>=0&&box.x+box.width<=w,JSON.stringify(box));await target.tap();};
const loaded=async()=>{await p.getByRole('img',{name:'Reviewed proof photo'}).waitFor();await p.waitForFunction(()=>{const im=document.querySelector('[aria-label="Reviewed proof photo"]');return im?.querySelector('img')?.naturalWidth>0||im?.naturalWidth>0;});await p.waitForFunction(()=>[...document.querySelectorAll('[role=button]')].some(n=>n.textContent==='Confirm proof reference'&&n.getAttribute('aria-disabled')!=='true'&&!n.disabled));};
await p.clock.install({time:clock});p.on('pageerror',e=>errors.push(e.message));
await ctx.route('**/*',async route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
 if(track&&u.pathname.endsWith('/rpc/lifequest_achievement_backups')){listReads.push(req.postDataJSON());if(failList){failList=false;return route.fulfill({status:503,json:{message:'Unavailable'}});}}
 if(track&&u.pathname.endsWith('/rpc/lifequest_read_achievement_backup')){selectedReads.push(req.postDataJSON());if(failRead){failRead=false;return route.fulfill({status:409,json:{message:'proof_backup_changed'}});}}
 if(track&&u.pathname.endsWith('/rpc/complete_proof_promise')){writes.push(req.postDataJSON());if(refuseBackup){refuseBackup=false;return route.fulfill({status:409,json:{message:'proof_backup_changed'}});}if(lost){lost=false;const response=await route.fetch();assert.equal(response.status(),200);return route.fulfill({status:503,json:{message:'Lost response'}});}}
 return route.continue();});
try{
 await p.goto(site);await login('agenda@example.invalid','Agenda Birch');
 const owner=await p.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),prefix='@lifequest/achievement-proof/v1/'+owner+'/';
 const cards=Array.from({length:18},(_,i)=>({id:'device-proof-'+String(i+1).padStart(2,'0'),title:'Same device memory',note:'Exact device note '+String(i+1).padStart(2,'0'),createdAt:new Date(+clock-(i<16?1:25)*3600000).toISOString(),photo:{mime:'image/png',base64:pixel}}));
 // Header passes the bounded PNG guard but browser cannot decode truncated bytes.
 const damaged={...cards[0],id:'damaged-memory',title:'Damaged photo',note:'Not usable',photo:{mime:'image/png',base64:pixel.slice(0,32)}};
 const old={...cards[0],id:'old-memory',title:'Too old',createdAt:new Date(+clock-3*86400000).toISOString()};
 await p.evaluate(({prefix,rows})=>rows.forEach(c=>localStorage.setItem(prefix+c.id,JSON.stringify(c))),{prefix,rows:[...cards,damaged,old]});
 track=true;step='device list baseline';let panel=await open('Dense device proof');await f('Find proof memory').fill('Same device memory');await panel.getByText('Same device memory',{exact:false}).first().waitFor();
 if(baseline){
  assert.equal(await panel.getByRole('button',{name:'Review memory: Same device memory',exact:true}).count(),12);
  await snap(panel.getByRole('button',{name:'Review memory: Same device memory',exact:true}).last(),'baseline-device');
  await b('Account copies').tap();await f('Find proof memory').fill('Same account memory');
  await panel.getByRole('button',{name:'Review account copy: Same account memory',exact:true}).first().waitFor();
  assert.equal(await panel.getByRole('button',{name:'Review account copy: Same account memory',exact:true}).count(),12);
  await snap(panel.getByRole('button',{name:'Review account copy: Same account memory',exact:true}).last(),'baseline-account');
  assert.equal(writes.length,0);console.log('REPRODUCED 18 eligible same-title device/account memories, only 12 indistinguishable choices each, no writes');return;
 }
 // Final checks below use the actual UI and owner-specific fixture, never invent a proof outcome.
 const next=b('Next proof memories'),prev=b('Previous proof memories');
 await f('Find proof memory').fill('Too old');await t('No matching photo and note saved after this promise started.').waitFor();assert.equal(await panel.getByTestId('proof-memory-option-old-memory').count(),0);
 await f('Find proof memory').fill('Same device memory');
 const pageText=(start,end,total)=>t(start+'–'+end+' of '+total);
 await pageText(1,6,18).waitFor();assert.equal(await prev.isDisabled(),true);
 const identityLabels=await panel.getByTestId(/proof-memory-option-/).evaluateAll(rows=>rows.map(row=>row.getAttribute('aria-label')));
 assert.equal(new Set(identityLabels).size,6);assert(identityLabels.every(label=>label.includes('Saved')&&label.includes('of 18 with this title')));
 const contrast=await panel.getByTestId('proof-memory-option-device-proof-01').evaluate(row=>{
   const colors=v=>v.match(/[\d.]+/g).slice(0,3).map(n=>Number(n)/255),lum=v=>colors(v).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0);
   const bg=lum(getComputedStyle(row).backgroundColor),title=lum(getComputedStyle(row.querySelector('[dir="auto"]')||row.firstElementChild.firstElementChild).color);return (Math.max(bg,title)+.05)/(Math.min(bg,title)+.05);
 });
 assert(contrast>=4.5,'proof memory title contrast '+contrast);
 assert.equal(await p.getByTestId('promise-capacity').count(),0);assert.equal(await p.getByText('Dense account proof',{exact:true}).count(),0);
 await snap(panel.getByText('Choose a proof memory',{exact:true}),'device-first');
 if(w===430){await openPromiseView(p,'new');await b('Return to promise review').waitFor();assert.equal(await b('Log Promise').isDisabled(),true);await b('Return to promise review').tap();await pageText(1,6,18).waitFor();assert.equal(await f('Find proof memory').inputValue(),'Same device memory');}
 await tap(next);await pageText(7,12,18).waitFor();await tap(prev);await pageText(1,6,18).waitFor();await tap(next);await pageText(7,12,18).waitFor();await tap(next);await pageText(13,18,18).waitFor();assert.equal(await next.isDisabled(),true);
 const row=panel.getByTestId('proof-memory-option-device-proof-18');await row.waitFor();await snap(row,'device-last');await tap(row);await t('Exact device note 18').waitFor();await loaded();await snap(b('Confirm proof reference'),'device-review');assert.equal(writes.length,0);
 await b('Choose a different memory').tap();await pageText(13,18,18).waitFor();
 // An explicitly narrowed date includes the same-title originals without replacement.
 await f('Find proof memory').fill('2026-12-22');await pageText(1,2,2).waitFor();await row.waitFor();await tap(row);await loaded();
 if(w===390){step='same owner source changed';await p.evaluate(({key,c})=>localStorage.setItem(key,JSON.stringify({...c,note:'Changed same-ID bytes'})),{key:prefix+cards[17].id,c:cards[17]});await b('Confirm proof reference').tap();await t('This device memory changed or was removed. Open your memories again.').waitFor();assert.equal(writes.length,0);await p.evaluate(({key,c})=>localStorage.setItem(key,JSON.stringify(c)),{key:prefix+cards[17].id,c:cards[17]});await b('Close proof review').tap();await p.getByTestId('promise-capacity').waitFor();await t('Dense account proof').waitFor();panel=await open('Dense device proof');await f('Find proof memory').fill('2026-12-22');await row.waitFor();await tap(row);await loaded();}
 if(w===320){step='undecodable image cannot confirm';await b('Choose a different memory').tap();await f('Find proof memory').fill('Damaged photo');await panel.getByTestId('proof-memory-option-damaged-memory').tap();await t('This photo could not be opened. Choose another memory.').waitFor();assert.equal(await b('Confirm proof reference').isDisabled(),true);assert.equal(writes.length,0);await b('Choose a different memory').tap();await f('Find proof memory').fill('2026-12-22');await row.tap();await loaded();}
 step='device exact receipt';if(w===390)lost=true;await tap(b('Confirm proof reference'));if(w===390){await t('Could not confirm this proof reference. Retry the same review or refresh saved promises.').waitFor();await Promise.all([p.waitForRequest(r=>r.url().endsWith('/rpc/complete_proof_promise')),tap(b('Confirm proof reference'))]);}
 await openPromiseView(p,'past');await t('Past (1)').waitFor();if(w===390){assert.equal(writes.length,2);assert.equal(writes[0].request_id,writes[1].request_id);}assert.equal(writes.at(-1).p_card_id,'device-proof-18');assert.equal(writes.at(-1).p_backup_token,null);
 await p.getByRole('button',{name:'View proof reference',exact:true}).tap();await t('Device memory reference').waitFor();await t('Memory reference: device-proof-18').waitFor();
 step='account list and exact old copy';panel=await open('Dense account proof');if(w===430)failList=true;await b('Account copies').tap();
 if(w===430){await t('Couldn’t read your private backup list. Try again; your local memories stay here.').waitFor();assert.equal(await panel.getByTestId(/proof-memory-option-/).count(),0);await b('Refresh account copies').tap();}
 await f('Find proof memory').fill('Same account memory');await pageText(1,6,18).waitFor();assert.equal(selectedReads.length,0);await tap(next);await tap(next);await pageText(13,18,18).waitFor();const copy=panel.getByTestId('proof-memory-option-account-proof-18');await snap(copy,'account-last');
 if(w===430){failRead=true;await tap(copy);await t('This cloud copy changed or could not be read. Refresh your backup list.').waitFor();await b('Refresh account copies').tap();await f('Find proof memory').fill('2026-12-22');await copy.waitFor();}
 await tap(copy);await t('Exact account note 18').waitFor();await loaded();await snap(b('Confirm proof reference'),'account-review');
 if(w===430){refuseBackup=true;await tap(b('Confirm proof reference'));await t('The saved promise or memory changed. Review it again.').waitFor();await b('Refresh account copies').tap();await f('Find proof memory').fill('2026-12-22');await copy.tap();await loaded();}
 await tap(b('Confirm proof reference'));await openPromiseView(p,'past');await t('Past (2)').waitFor();assert.equal(writes.at(-1).p_card_id,'account-proof-18');assert.equal(writes.at(-1).p_backup_token,selectedReads.at(-1).selected_token);
 for(const request of writes){assert.equal(request.expected_owner,owner);assert.deepEqual(Object.keys(request).sort(),['expected_day','expected_owner','expected_promise','expected_zone','p_backup_token','p_card_created_at','p_card_id','p_source','request_id']);}
 await p.reload();await openPromiseView(p,'past');await t('Past (2)').waitFor();const past=p.locator('[data-testid^="proof-receipt-"]');assert.equal(await past.count(),2);await past.nth(0).getByRole('button',{name:'View proof reference',exact:true}).tap();await past.nth(1).getByRole('button',{name:'View proof reference',exact:true}).tap();await t('Memory reference: device-proof-18').waitFor();await t('Memory reference: account-proof-18').waitFor();await snap(t('Memory reference: account-proof-18'),'receipt');
 const rawBefore=await p.evaluate(key=>Object.entries(localStorage).filter(([k])=>k.startsWith(key)).length,prefix);assert.equal(rawBefore,20);
 await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await p.goto(site+'#/promises');await openPromiseView(p,'active');await t('No active promises yet.').waitFor();assert.equal(await p.locator('[data-testid^="proof-editor-"]').count(),0);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);console.log('PASS '+w+'px real credentials: all duplicate device/account memories reachable, date identity, exact receipt, stale/retry, no photo payload, independent owner.');
}catch(e){console.error('FAILED',step,e,(await p.locator('body').innerText().catch(()=>'' )).slice(-4000));await p.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
