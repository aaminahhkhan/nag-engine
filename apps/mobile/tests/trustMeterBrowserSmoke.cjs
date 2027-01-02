const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-trust-meter-shots';fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000581';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'trust-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'};
const session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
(async()=>{const browser=await chromium.launch({headless:true});try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'});try{
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));let trust=20;
 await page.clock.install({time:new Date('2026-12-23T11:00:00Z')});
 await page.addInitScript(s=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s))},session);
 await ctx.route('https://lifequest-demo.invalid/**',async r=>{const u=new URL(r.request().url()),method=r.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};const reply=(data,status=200)=>r.fulfill({status,headers,json:data});if(method==='OPTIONS')return r.fulfill({status:200,headers});let data=[];
 if(u.pathname==='/auth/v1/user')data=user;
 if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:'Nora',gender:'unset',timezone:'UTC',onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
 if(u.pathname.endsWith('/rest/v1/user_state'))data={user_id:owner,level:5,xp_total:500,coins:4,trust,streak_current:0,streak_best:0,shutdowns_today:0};
 if(u.pathname.includes('/rpc/')){const action=u.pathname.split('/').at(-1),args=r.request().postDataJSON();data={};if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};}
 return reply(data);});
 const b=name=>page.getByRole('button',{name,exact:true}),t=text=>page.getByText(text,{exact:true}),delta=page.getByTestId('trust-meter-delta');
 const ratio=async()=>page.evaluate(()=>document.querySelector('[data-testid="trust-meter-fill"]').getBoundingClientRect().width/document.querySelector('[data-testid="trust-meter-track"]').getBoundingClientRect().width*100);
 const settled=async(value)=>page.waitForFunction(v=>{const f=document.querySelector('[data-testid="trust-meter-fill"]'),p=document.querySelector('[data-testid="trust-meter-track"]');return !!f&&!!p&&Math.abs(f.getBoundingClientRect().width/p.getBoundingClientRect().width*100-v)<.75},value);
 await page.goto(site);await t('Nora').waitFor();await settled(20);assert.equal(await delta.count(),0);
 await page.evaluate(()=>{window.trustSample=[];window.trustSampling=true;const sample=()=>{if(!window.trustSampling)return;const f=document.querySelector('[data-testid="trust-meter-fill"]'),p=document.querySelector('[data-testid="trust-meter-track"]');if(f&&p)window.trustSample.push(f.getBoundingClientRect().width/p.getBoundingClientRect().width*100);requestAnimationFrame(sample)};sample()});
 trust=8;await b('Refresh').tap();await delta.waitFor();assert.equal(await delta.textContent(),'−12');await page.screenshot({path:out+'/trust-drop-'+w+'.png'});await settled(8);
 const samples=await page.evaluate(()=>{window.trustSampling=false;return window.trustSample});const intermediate=samples.filter(v=>v>9.5&&v<18.5);if(w===430)assert.equal(intermediate.length,0,'Reduced motion must jump directly');else assert.ok(intermediate.length>1,'Actual descending animation samples: '+JSON.stringify(samples));
 await delta.waitFor({state:'hidden'});await b('Refresh').tap();await settled(8);assert.equal(await delta.count(),0);
 await b('Agenda').tap();await page.getByTestId('agenda-blue-hour-review').waitFor();trust=14;await page.getByTestId('agenda-blue-hour-review').getByRole('button',{name:/Home/}).tap();await b('Refresh').tap();await delta.waitFor();assert.equal(await delta.textContent(),'+6');await settled(14);await delta.waitFor({state:'hidden'});
 await page.reload();await t('Nora').waitFor();await settled(14);assert.equal(await delta.count(),0,'Do not replay a previous account transition on reload');assert.ok(Math.abs(await ratio()-14)<.75);
 // The authoritative gain is a real app refresh, not a manufactured fill.
 // Freeze only the QA presentation clock and roll back civil time mid-gain.
 await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+3000));
 trust=22;await b('Refresh').press('Enter');await delta.waitFor();assert.equal(await delta.textContent(),'+8');
 await page.clock.runFor(32);const mid=await ratio();
 if(w===430)assert.ok(Math.abs(mid-22)<.75);else assert(mid>14&&mid<22,'Normal gain should have an intermediate visual fraction: '+mid);
 const wall=await page.evaluate(()=>Date.now());await page.clock.setSystemTime(new Date(wall-600000));await page.clock.runFor(80);const rolled=await ratio();
 assert(rolled>=mid-.75&&rolled<=22.75,'Rollback must not reverse or overfill confirmed trust: '+rolled);
 await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});document.dispatchEvent(new Event('visibilitychange'));});
 await page.clock.runFor(16);assert.ok(Math.abs(await ratio()-22)<.75,'Leaving the foreground settles the confirmed meter');
 await page.evaluate(()=>{delete document.visibilityState;document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('focus'));});
 await page.clock.setSystemTime(new Date(wall+96));await page.clock.runFor(16);assert.ok(Math.abs(await ratio()-22)<.75);
 await page.screenshot({path:out+'/trust-foreground-'+w+'.png'});await page.clock.resume();await delta.waitFor({state:'hidden'});
 assert.deepEqual(errors,[]);console.log('Trust meter '+w+'px: confirmed drop, '+(w===430?'reduced motion':'sampled motion')+', gain, no replay, bounded clock rollback and foreground PASS');
 }finally{await ctx.close()}
 }}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
