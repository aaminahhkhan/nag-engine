const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-checkin-settings';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});let step='signin';try{
 const ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],external=[],patches=[],unexpected=[];
 page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin!==new URL(site).origin&&u.origin!==fixture){external.push(u.origin);return route.abort();}
 if(u.origin===fixture&&req.method()==='PATCH'&&u.pathname.endsWith('/profiles'))patches.push({fields:req.postDataJSON(),filters:Object.fromEntries(u.searchParams)});
 else if(u.origin===fixture&&(/\/rpc\/.*(?:reward|purchase|adjust_trust|complete_occurrence|create_task)/.test(u.pathname)||['PATCH','DELETE'].includes(req.method())))unexpected.push(u.pathname);
 return route.continue();});
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),sheet=page.getByTestId('profile-settings-sheet');
 const settings=async()=>{await b('Settings').tap();await sheet.waitFor();};
 const section=async()=>{await b('Daily check-in settings').tap();await f('Morning check-in time').waitFor();};
 const close=async label=>{await b(label).tap();await sheet.waitFor({state:'hidden'});};
 const contrast=async item=>item.evaluate(el=>{const label=Array.from(el.querySelectorAll('*')).find(n=>n.textContent.trim()&&n.children.length===0)||el;const lum=value=>value.match(/[\d.]+/g).slice(0,3).map(x=>{const c=+x/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);let bg=el;while(bg&&['rgba(0, 0, 0, 0)','transparent'].includes(getComputedStyle(bg).backgroundColor))bg=bg.parentElement;const a=lum(getComputedStyle(label).color),b=lum(getComputedStyle(bg).backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);});
 await page.clock.install({time:clock});await page.goto(site);await f('Email').fill('agenda@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Agenda Birch').waitFor();await page.getByTestId('home-priority-task').waitFor();
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
 step='clean settings close, visible shared guidance, no writes';
 await settings();await section();const guide=page.getByTestId('settings-checkin-guide');await guide.getByText('In-app only · UTC',{exact:true}).waitFor();assert.match(await guide.innerText(),/No phone alarm, automatic tasks or day closure/);
 const done=b('Done'),footer=await done.boundingBox(),before=await done.evaluate(el=>getComputedStyle(el).backgroundColor);assert(footer&&footer.height>=44&&footer.y+footer.height<=page.viewportSize().height);
 assert.equal(await b('Save changes').count(),0);assert(await contrast(done)>=4.5);assert(await contrast(guide)>=4.5);await page.screenshot({path:out+'/checkins-clean-'+w+'.png'});await close('Done');assert.deepEqual(patches,[]);
 step='reverting a draft returns to clean state; validation and review';
 await settings();await section();await f('Morning check-in time').fill('08:00');await b('Save changes').waitFor();assert.notEqual(await b('Save changes').evaluate(el=>getComputedStyle(el).backgroundColor),before);assert.deepEqual(await b('Save changes').boundingBox(),footer);assert(await contrast(b('Save changes'))>=4.5);await f('Morning check-in time').fill('');await done.waitFor();assert.equal(patches.length,0);
 await f('Morning check-in time').fill('24:00');await b('Profile settings').tap();await b('Save changes').tap();await t('Enter a morning check-in time in 24-hour HH:MM format, or leave it blank.').waitFor();assert.equal(await b('Daily check-in settings').getAttribute('aria-expanded'),'true');assert.equal(patches.length,0);
 await f('Morning check-in time').fill('08:00');await f('Evening review time').fill('21:00');await page.screenshot({path:out+'/checkins-edited-'+w+'.png'});await close('Save changes');
 assert.equal(patches.length,1);assert.deepEqual(patches[0].fields,{morning_review_time:'08:00:00',evening_review_time:'21:00:00'});assert.equal(patches[0].filters.user_id,'eq.'+owner);assert.equal(patches[0].filters.timezone,'eq.UTC');assert.equal(patches[0].filters.morning_review_time,'is.null');assert.equal(patches[0].filters.evening_review_time,'is.null');
 step='reload exact saved clocks, turn off one without touching the other';
 await page.reload();await t('Agenda Birch').waitFor();await settings();await section();assert.equal(await f('Morning check-in time').inputValue(),'08:00');assert.equal(await f('Evening review time').inputValue(),'21:00');await b('Turn off morning check-in').tap();await close('Save changes');assert.equal(patches.length,2);assert.deepEqual(patches[1].fields,{morning_review_time:null});assert.equal(patches[1].filters.morning_review_time,'eq.08:00:00');
 await settings();await section();assert.equal(await f('Morning check-in time').inputValue(),'');assert.equal(await f('Evening review time').inputValue(),'21:00');await close('Done');assert.equal(patches.length,2);assert.deepEqual(unexpected,[]);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
 console.log('PASS: actual signed-in clean/dirty Settings, exact check-in clocks, save/clear and reload '+w+'px');
 }catch(e){console.error('FAILED at '+step);await browser.contexts()[0]?.pages()[0]?.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
