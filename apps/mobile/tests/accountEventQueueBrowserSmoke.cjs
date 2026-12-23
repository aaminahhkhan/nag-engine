const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/';
const A='00000000-0000-4000-8000-000000000071',B='00000000-0000-4000-8000-000000000072';
const A_EVENT='00000000-0000-4000-8000-000000000073',B_EVENT='00000000-0000-4000-8000-000000000074',OLD_EVENT='00000000-0000-4000-8000-000000000075';
const authKey='sb-lifequest-demo-auth-token',legacyKey='@lifequest/event_queue',key=id=>'@lifequest/account-event-queue/v1/'+id;
const today='2026-12-23';
const fakeJWT=id=>[Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url'),Buffer.from(JSON.stringify({sub:id,aud:'authenticated',role:'authenticated',exp:4102444800,iat:1798000000})).toString('base64url'),'fixture-signature'].join('.');
const session=id=>({access_token:fakeJWT(id),refresh_token:'test-only-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:{id,aud:'authenticated',role:'authenticated',email:'queue-'+id.slice(-2)+'@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'}});
const queued=(id,title)=>({client_event_id:id,type:'task_created',payload:{title},screen:'chat',occurred_at:today+'T00:00:00Z',attempts:0});
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Asia/Karachi',locale:'en-GB',isMobile:true,hasTouch:true});
  const page=await context.newPage(),errors=[],attempts=[],received=new Map();
  let current=A,failA=true;
  page.on('pageerror',error=>errors.push(error.message));
  await page.clock.install({time:new Date(today+'T16:00:00+05:00')});
  await page.addInitScript(({authKey,legacyKey,first,queueA,queueB,legacy,keyA,keyB})=>{
    if(location.hostname!=='127.0.0.1'||localStorage.getItem('queue-fixture-seeded'))return;
    localStorage.setItem(authKey,JSON.stringify(first));
    localStorage.setItem(keyA,JSON.stringify(queueA));
    localStorage.setItem(keyB,JSON.stringify(queueB));
    localStorage.setItem(legacyKey,JSON.stringify(legacy));
    localStorage.setItem('queue-fixture-seeded','1');
  },{authKey,legacyKey,first:session(A),keyA:key(A),keyB:key(B),
    queueA:[queued(A_EVENT,'A private draft')],queueB:[queued(B_EVENT,'B private draft')],legacy:[queued(OLD_EVENT,'Unknown owner')]});
  await context.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url());
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    const reply=(json,status=200)=>route.fulfill({json,status,headers});
    if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=session(current).user;
    if(u.pathname==='/auth/v1/logout')return route.fulfill({status:204,headers});
    if(u.pathname==='/auth/v1/token'){
      const email=route.request().postDataJSON().email;
      const account=[A,B].find(id=>session(id).user.email===email);
      assert(account,'Use only the synthetic sign-in accounts');
      current=account;
      return reply(session(account));
    }
    if(u.pathname.endsWith('/rest/v1/profiles'))data={display_name:current===A?'Nora':'Lina',gender:'unset',timezone:'Asia/Karachi',onboarded_at:today+'T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.includes('/rpc/')){
      data={};
      if(u.pathname.endsWith('/rpc/log_event'))throw new Error('Legacy logger must never replay queued data');
      if(u.pathname.endsWith('/rpc/log_owned_event')){
        const request=route.request().postDataJSON();
        assert.equal(request.p_expected_owner,current,'Never transmit an old account queue on a new session');
        assert.notEqual(request.p_client_event_id,OLD_EVENT);
        attempts.push({owner:current,...request});
        if(current===A&&failA)return reply({message:'simulated offline'},503);
        const receiptKey=current+':'+request.p_client_event_id;
        const logged=!received.has(receiptKey);received.set(receiptKey,request);
        return reply({client_event_id:request.p_client_event_id,logged});
      }
    }
    return reply(data);
  });
  const switchTo=async id=>{
    await page.getByRole('button',{name:'Settings',exact:true}).tap();
    await page.getByRole('button',{name:'Sign out',exact:true}).tap();
    await page.getByRole('heading',{name:'Sign in',exact:true}).waitFor();
    await page.getByRole('textbox',{name:'Email',exact:true}).fill(session(id).user.email);
    await page.getByLabel('Password',{exact:true}).fill('synthetic-password');
    await page.getByRole('button',{name:'Sign in',exact:true}).tap();
    try{await page.getByRole('button',{name:'Agenda',exact:true}).waitFor({timeout:12000});}catch(error){console.log((await page.locator('body').innerText()).slice(0,700));throw error;}
  };
  const waitFor=async predicate=>{for(let i=0;i<100;i++){if(predicate())return;await new Promise(resolve=>setTimeout(resolve,50));}throw new Error('Expected event was not observed');};
  await page.goto(site);
  await page.getByRole('button',{name:'Agenda',exact:true}).waitFor();
  await waitFor(()=>attempts.some(x=>x.p_client_event_id===A_EVENT));
  assert.equal(received.size,0);
  assert((await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key(A))).some(x=>x.client_event_id===A_EVENT));
  await switchTo(B);
  await waitFor(()=>received.has(B+':'+B_EVENT));
  assert(!received.has(B+':'+A_EVENT));
  assert(!attempts.some(x=>x.owner===B&&x.p_client_event_id===A_EVENT));
  assert((await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key(A))).some(x=>x.client_event_id===A_EVENT));
  failA=false;
  await switchTo(A);
  await waitFor(()=>received.has(A+':'+A_EVENT));
  await page.waitForFunction(({k,id})=>!JSON.parse(localStorage.getItem(k)||'[]').some(event=>event.client_event_id===id),{k:key(A),id:A_EVENT});
  assert.deepEqual(received.get(A+':'+A_EVENT).p_payload,{title:'A private draft'});
  assert.deepEqual(received.get(B+':'+B_EVENT).p_payload,{title:'B private draft'});
  assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),legacyKey),[queued(OLD_EVENT,'Unknown owner')]);
  // A corrupted account queue must remain byte-for-byte intact even as
  // startup/route events arrive.
  await page.evaluate(k=>localStorage.setItem(k,'{damaged'),key(A));
  await page.reload();
  await page.getByRole('button',{name:'Agenda',exact:true}).waitFor();
  await page.getByRole('button',{name:'Agenda',exact:true}).tap();
  await page.getByRole('heading',{name:'Agenda',exact:true}).waitFor();
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),'{damaged');
  assert.deepEqual(errors,[]);
  console.log('Owned event browser: old local queue quarantined, failed A event retained across B sign-in, B isolated, A exact retry, malformed bytes preserved.');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
