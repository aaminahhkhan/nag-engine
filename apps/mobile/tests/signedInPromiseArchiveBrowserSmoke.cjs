const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-promise-archive';
const width=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),now=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);
assert(Number.isFinite(+now));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});let step='sign in';try{
 const ctx=await browser.newContext({viewport:{width,height:width===320?700:width===430?900:844},isMobile:true,hasTouch:true,reducedMotion:width===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),reads=[],archiveReads=[],writes=[],errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(![new URL(site).origin,fixture].includes(url.origin)){external.push(url.origin);return route.abort();}
   if(url.origin===fixture&&url.pathname.endsWith('/promises')&&url.searchParams.get('limit')==='51')reads.push('recent');
   if(url.origin===fixture&&url.pathname.endsWith('/promises')&&url.searchParams.get('status')==='eq.active'){
     reads.push('active');
     if(width===320&&reads.filter(r=>r==='active').length===1){const res=await route.fetch();const data=await res.json();data[0].user_id='foreign';return route.fulfill({response:res,json:data});}
   }
   if(url.origin===fixture&&url.pathname.endsWith('/promises')&&url.searchParams.has('or')) {
     assert.equal(url.searchParams.get('limit'),'21');assert.equal(url.searchParams.get('order'),'created_at.desc,id.desc');
     assert.equal(url.searchParams.get('status'),'in.(kept,broken,ended)');assert.match(url.searchParams.get('user_id'),/^eq\./);
     archiveReads.push(url.searchParams.get('or'));
     if(width===430&&archiveReads.length===1){const res=await route.fetch();const data=await res.json();assert(data.length>0);data[0].user_id='foreign';return route.fulfill({response:res,json:data});}
   }
   if(url.origin===fixture&&url.pathname.includes('/rpc/')&&/create.*promise|end.*promise|reviewed_vow_checkin|correct|adjust_trust|claim_reward|complete_occurrence/.test(url.pathname))writes.push({path:url.pathname,args:route.request().postDataJSON()});
   return route.continue();
 });
 const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true});
 await page.clock.install({time:now});await page.goto(site);await f('Email').fill('promise-archive@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Promise Juniper').waitFor();await b('Home shortcuts').tap();await b('Promises').tap();
 if(width===320){await page.getByTestId('promises-scroll').getByText('Saved promises could not be verified.',{exact:true}).waitFor();assert.equal(await page.getByTestId(/^active-promise-/).count(),0);await b('Retry saved promises').tap();}
 await page.getByRole('heading',{name:'Active (4)',exact:true}).waitFor();await t('2 personal check-ins to record today. Be honest, not perfect.').waitFor();
 const active=page.getByTestId(/^active-promise-/);assert.equal(await active.count(),4);assert(reads.includes('active'),'older active read must not be lost');
 const old=active.filter({has:t('Read 20 minutes')});await old.getByRole('button',{name:'Kept today',exact:true}).waitFor();assert(await old.getByRole('button',{name:'Kept today',exact:true}).isEnabled());
 await page.screenshot({path:out+'/active-'+width+'.png'});
 step='archive pages retain all distinct saved records and exact bound';
 await page.getByRole('tab',{name:'Past promises',exact:true}).tap();
 const pager=page.getByTestId('promise-archive-pager'),past=page.getByTestId(/^past-promise-/),seen=new Set();
 await pager.getByText('Showing 1–10 of 50 loaded promises',{exact:true}).waitFor();
 for(const label of ['Newer promises','Older promises']){const bounds=await b(label).boundingBox();assert(bounds&&bounds.height>=43&&bounds.width>=43&&bounds.x>=0&&bounds.x+bounds.width<=width);}
 assert(await b('Newer promises').isDisabled());await page.screenshot({path:out+'/first-'+width+'.png'});
 const collect=async()=>{const ids=await past.evaluateAll(nodes=>nodes.filter(n=>!n.closest('[aria-hidden="true"]')).map(n=>n.dataset.testid));assert(ids.length>0&&ids.length<=10);for(const id of ids){assert(!seen.has(id),'duplicate '+id);seen.add(id);}return ids;};
 for(let start=1;start<=41;start+=10){await pager.getByText(new RegExp('^Showing '+start+'–'+(start+9))).waitFor();await collect();if(start<41)await b('Older promises').tap();}
 assert.equal(archiveReads.length,0,'local pages must not query the network');await b('Older promises').tap();
 if(width===430){await pager.getByRole('alert').getByText(/Could not verify older saved promises/).waitFor();assert.equal(await past.count(),10);await b('Retry older promises').tap();}
 await pager.getByText('Showing 51–60 of 70 loaded promises',{exact:true}).waitFor();if(width===430)assert.equal(archiveReads[0],archiveReads[1]);await collect();
 await b('Older promises').tap();await pager.getByText('Showing 61–70 of 70 loaded promises',{exact:true}).waitFor();await collect();
 await b('Older promises').tap();await pager.getByText('Showing 71–77 of 77 saved promises',{exact:true}).waitFor();await collect();
 assert.equal(seen.size,77);assert(await b('Older promises').isDisabled());assert.equal(archiveReads.length,width===430?3:2);
 const oldest=past.filter({has:t('Read 20 minutes')});assert.equal(await oldest.count(),1);
 await page.screenshot({path:out+'/oldest-'+width+'.png'});await oldest.getByRole('button',{name:'View saved results for Read 20 minutes',exact:true}).tap();
 await oldest.getByRole('heading',{name:'Saved promise results',exact:true}).waitFor();await oldest.getByText(/Broken/).first().waitFor();
 await b('Newer promises').tap();await pager.getByText('Showing 61–70 of 77 saved promises',{exact:true}).waitFor();assert.equal(archiveReads.length,width===430?3:2);
 await page.getByRole('tab',{name:'Active promises',exact:true}).tap();await old.getByRole('button',{name:'Kept today',exact:true}).waitFor();
 assert.equal(writes.length,0);
 if(width===390){
   step='explicit old active check-in and cold readback';
   const id=(await old.getAttribute('data-testid')).slice('active-promise-'.length);
   await old.getByRole('button',{name:'Kept today',exact:true}).tap();await old.getByText('Saved result today: Kept',{exact:true}).waitFor();
   assert.equal(writes.length,1);assert(writes[0].path.endsWith('/reviewed_vow_checkin'));assert.equal(writes[0].args.p_promise_id,id);assert.equal(writes[0].args.p_kept,true);
   await page.goto(site);await t('Promise Juniper').waitFor();await b('Home shortcuts').tap();await b('Promises').tap();await old.getByText('Saved result today: Kept',{exact:true}).waitFor();assert(await old.getByRole('button',{name:'Kept today',exact:true}).isDisabled());assert.equal(writes.length,1);
 }
 if(width===430){
   step='switch account, archived rows not retained';
   await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();
   await b('Sign in').waitFor();await f('Email').fill('returning@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Returning River').waitFor();
   await b('Home shortcuts').tap();await b('Promises').tap();await page.getByRole('tab',{name:'Past promises',exact:true}).tap();await t('Your saved history will appear here when a promise ends.').waitFor();
   assert.equal(await pager.count(),0);assert.equal(await past.count(),0);assert.equal(writes.length,0);
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));
 console.log('PASS: '+width+'px 4 old active / 77 unique past / 2 bounded reads, exact history and retry, no archive writes');
 }catch(e){console.error('FAIL',step,await browser.contexts()[0]?.pages()[0]?.locator('body').innerText().catch(()=>''));await browser.contexts()[0]?.pages()[0]?.screenshot({path:out+'/failure-'+width+'.png'}).catch(()=>{});throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
