const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/';
const A='00000000-0000-4000-8000-000000000051',B='00000000-0000-4000-8000-000000000052';
const makeUser=id=>({id,aud:'authenticated',role:'authenticated',email:'onboard-'+id.slice(-1)+'@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'});
const sessionFor=user=>({access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user});
const key='sb-lifequest-demo-auth-token';
const fresh=()=>({display_name:null,gender:'unset',timezone:'UTC',onboarded_at:null,prayer_location:null,intensity:2,quiet_hours_start:null,quiet_hours_end:null,nags_enabled:true});
(async()=>{
 const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'Asia/Karachi'});
 const page=await ctx.newPage();let user=makeUser(A),reject=true;const patches=[],errors=[],profiles=new Map([[A,fresh()],[B,fresh()]]);
 page.on('pageerror',e=>errors.push(e.message));
 try{
   await page.clock.install({time:new Date('2026-12-23T10:00:00+05:00')});
   await page.addInitScript(({key,session})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(session));},{key,session:sessionFor(user)});
   const fixture=async route=>{
     const u=new URL(route.request().url()),method=route.request().method();
     const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
     if(method==='OPTIONS')return route.fulfill({status:200,headers});
     let data=[];
     if(u.pathname==='/auth/v1/user')data=user;
     if(u.pathname.endsWith('/rest/v1/profiles')){
       if(method==='PATCH'){
         assert.equal(u.searchParams.get('user_id'),'eq.'+user.id);assert.equal(u.searchParams.get('onboarded_at'),'is.null');
         const body=route.request().postDataJSON();patches.push({id:user.id,body});
         if(reject){reject=false;return route.fulfill({status:503,headers,json:{message:'Synthetic save failed'}});}
         if(profiles.get(user.id).onboarded_at)data=null;else{profiles.set(user.id,{...profiles.get(user.id),...body});const saved=profiles.get(user.id);data={user_id:user.id,onboarded_at:saved.onboarded_at,nags_enabled:saved.nags_enabled};}
       }else data=profiles.get(user.id);
     }
     if(u.pathname.endsWith('/rest/v1/user_state'))data={level:1,xp_total:0,coins:0,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
     if(u.pathname.includes('/rpc/'))data={};
     await route.fulfill({json:data,headers,status:200});
   };
   await ctx.route('https://lifequest-demo.invalid/**',fixture);
   const button=name=>page.getByRole('button',{name,exact:true});
   const textbox=name=>page.getByRole('textbox',{name,exact:true});
   async function switchTo(id){user=makeUser(id);await page.evaluate(({key,session})=>localStorage.setItem(key,JSON.stringify(session)),{key,session:sessionFor(user)});await page.reload();}
   await page.goto(url);
   await textbox('What X should call you').fill('River');
   await button('Next').tap();await button('Next').tap();
   await page.getByRole('radio',{name:/Tasks only for now/}).tap();
   await button('Next').tap();
   await page.getByRole('heading',{name:'Make the day yours.'}).waitFor();
   assert.equal(await textbox('LifeQuest time zone').inputValue(),'Asia/Karachi');
   assert.equal(await page.getByRole('radio',{name:'Keep reminders off'}).getAttribute('aria-checked'),'true');
   assert.equal(patches.length,0);
   await switchTo(B);
   assert.equal(await textbox('What X should call you').inputValue(),'');
   await switchTo(A);
   await page.getByRole('heading',{name:'Make the day yours.'}).waitFor();
   await textbox('Setup quiet hours start').fill('22:00');await textbox('Setup quiet hours end').fill('07:00');
   await button('Start').tap();
   await page.getByRole('alert').filter({hasText:'Synthetic save failed'}).waitFor();
   assert.equal(patches.length,1);
   await button('Start').tap();
   await page.getByRole('heading',{name:'Make the day yours.'}).waitFor({state:'hidden'});
   assert.equal(patches.length,2);
   assert.deepEqual(patches[1].body,{display_name:'River',gender:'unset',timezone:'Asia/Karachi',nags_enabled:false,quiet_hours_start:'22:00:00',quiet_hours_end:'07:00:00',prayer_location:{method:1,school:1,enabled:false},onboarded_at:patches[1].body.onboarded_at});
   await page.reload();
   await page.getByText('River',{exact:true}).waitFor();
   assert.equal(await textbox('What X should call you').count(),0);
   // Two independent device-local browser contexts, one fictional account:
   // a genuine stale setup must be refused by the atomic server predicate,
   // not merely by a shared browser storage event.
   await switchTo(B);await textbox('What X should call you').waitFor();
   const otherDevice=await browser.newContext({viewport:{width:320,height:700},isMobile:true,hasTouch:true,timezoneId:'UTC'});
   try{
    await otherDevice.route('https://lifequest-demo.invalid/**',fixture);
    const peer=await otherDevice.newPage();peer.on('pageerror',e=>errors.push(e.message));
    await peer.clock.install({time:new Date('2026-12-23T10:00:00+05:00')});
    await peer.addInitScript(({key,session})=>localStorage.setItem(key,JSON.stringify(session)),{key,session:sessionFor(user)});
    await peer.goto(url);
    const pb=name=>peer.getByRole('button',{name,exact:true}),pf=name=>peer.getByRole('textbox',{name,exact:true});
    await pf('What X should call you').fill('Stale setup');await pb('Next').tap();await pb('Next').tap();
    await peer.getByRole('radio',{name:/Tasks only for now/}).tap();await pb('Next').tap();
    await pf('LifeQuest time zone').fill('UTC');await peer.getByRole('radio',{name:'Enable X reminders',exact:true}).tap();
    await textbox('What X should call you').fill('Current setup');await button('Next').tap();await button('Next').tap();
    await page.getByRole('radio',{name:/Tasks only for now/}).tap();await button('Next').tap();
    await textbox('LifeQuest time zone').fill('Asia/Karachi');await page.getByRole('radio',{name:'Keep reminders off',exact:true}).tap();
    await button('Start').tap();await page.getByText('Current setup',{exact:true}).waitFor();
    const saved=structuredClone(profiles.get(B)),count=patches.length;
    await pb('Start').tap();await peer.getByText('Current setup',{exact:true}).waitFor();
    assert.deepEqual(profiles.get(B),saved);assert.equal(patches.length,count+1);
    assert.equal(saved.nags_enabled,false);assert.equal(saved.timezone,'Asia/Karachi');
   }finally{await otherDevice.close();}
   assert.deepEqual(errors,[]);
   console.log('Actual signed-in onboarding path passed: per-account draft isolation, confirmed settings, explicit no-alert choice, failure retry, no setup on return, independent stale-device attempted profile/alert/timezone overwrite refused.');
 }finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
