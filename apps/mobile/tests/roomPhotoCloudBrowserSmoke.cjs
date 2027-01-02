const assert=require('node:assert/strict'),fs=require('node:fs');const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-photos-shots';fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000641',user={id:owner,aud:'authenticated',role:'authenticated',email:'photo-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'},session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
(async()=>{const browser=await chromium.launch({headless:true});try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
 let level=5,trust=25,earned=[],viewed=[],wrong=false,offline=false,calls=[],holdView=null;
 const start=async()=>{const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'});const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(s=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s))},session);
 await ctx.route('https://lifequest-demo.invalid/**',async r=>{const u=new URL(r.request().url()),method=r.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};const reply=(data,status=200)=>r.fulfill({status,headers,json:data});if(method==='OPTIONS')return r.fulfill({status:200,headers});let data=[];
 if(u.pathname==='/auth/v1/user')data=user;
 if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:'Nora',gender:'unset',timezone:'UTC',onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
 if(u.pathname.endsWith('/rest/v1/user_state'))data={user_id:owner,level,xp_total:500,coins:4,trust,streak_current:0,streak_best:0,shutdowns_today:0};
 if(u.pathname.includes('/rpc/')){const action=u.pathname.split('/').at(-1),args=r.request().postDataJSON();data={};if(action==='x_rewards_action')data={owner_id:owner,coins:4,level,tasks:3,best_streak:0,gift_day:1,claimed_today:false,room_open:true,owned:[],claimed:[],equipped:null,outcome:'view'};
 else if(action==='x_room_photo_progress'){assert.equal(args.expected_owner,owner);calls.push(args.p_view);if(args.p_view==='nap'&&holdView)await holdView;if(offline)return reply({message:'offline'},503);if(wrong)return reply({owner_id:'different',earned:['caught'],viewed:[],outcome:'view',first_view:false});if(level>=5&&trust>=25&&!earned.includes('nap'))earned.push('nap');const outcome=args.p_view===null?'view':earned.includes(args.p_view)?'viewed':'locked';const first_view=outcome==='viewed'&&!viewed.includes(args.p_view);if(first_view)viewed.push(args.p_view);data={owner_id:owner,earned,viewed,outcome,first_view};}
 else if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};}return reply(data);});
 const b=name=>page.getByRole('button',{name,exact:true}),t=text=>page.getByText(text,{exact:true}),album=page.getByTestId('room-photo-album'),packet=page.getByTestId('room-drawer-photo-packet');await page.goto(site);await t('Nora').waitFor();await t('Lv.'+level).waitFor();await b("X's room").tap();await b('Drawer').waitFor();return {ctx,page,b,t,album,packet,errors};};
 const a=await start();
 let releaseView;
 try{
  await a.b('Drawer').tap();
  await a.packet.waitFor();
  await a.packet.tap();
  await a.album.getByText('Original photo unlocks are saved to your account.',{exact:true}).waitFor();
  const lock='lifequest:@lifequest/room-photos/v1/'+owner;
  await a.page.evaluate(lock=>new Promise(ready=>{
    void navigator.locks.request(lock,()=>new Promise(release=>{
      window.releasePhotoLock=release;
      ready();
    }));
  }),lock);
  await a.b('Inspect photo: Caught napping').tap();
  await a.page.waitForFunction(async lock=>(await navigator.locks.query()).pending.some(entry=>entry.name===lock),lock);
  await a.b('Back to drawer').tap();
  await a.packet.waitFor();
  await a.page.waitForFunction(async lock=>!(await navigator.locks.query()).pending.some(entry=>entry.name===lock),lock);
  await a.page.evaluate(()=>window.releasePhotoLock());
  assert.equal(calls.filter(view=>view==='nap').length,0,'A cancelled inspection never calls the account view RPC');
  await a.packet.tap();
  await a.album.getByText('Not seen yet',{exact:true}).waitFor();
  holdView=new Promise(resolve=>{releaseView=resolve;});
  const requested=a.page.waitForRequest(request=>request.url().endsWith('/rpc/x_room_photo_progress')
    &&request.method()==='POST'&&request.postDataJSON().p_view==='nap');
  await a.b('Inspect photo: Caught napping').tap();
  await requested;
  await a.album.getByRole('img',{name:'Photo of X: Caught napping'}).waitFor({timeout:1800});
  await a.b('Return photo to album').waitFor();
  assert.deepEqual(viewed,[],'Artwork and Back are available while the server receipt is held');
  const receipt=a.page.waitForResponse(response=>response.url().endsWith('/rpc/x_room_photo_progress')
    &&response.request().method()==='POST'&&response.request().postDataJSON().p_view==='nap');
  releaseView();
  assert.equal((await receipt).status(),200);
  assert.deepEqual(earned,['nap']);
  assert.deepEqual(viewed,['nap']);
  await a.album.getByText('X: “why did you see them?!”',{exact:true}).waitFor();
  await a.b('Return photo to album').tap();
  await a.album.getByText('Look again',{exact:true}).waitFor();
  await a.b('Inspect photo: Caught napping').tap();
  await a.album.getByText('X: “again? really?”',{exact:true}).waitFor();
  assert.equal(calls.filter(x=>x==='nap').length,1,'Reopening the local photo does not resend its saved view');
  assert.deepEqual(a.errors,[]);
 }finally{releaseView?.();holdView=null;await a.ctx.close()}

 level=2;trust=0;wrong=true;const bdev=await start();try{await bdev.b('Drawer').tap();await bdev.b('View photo unlocks').tap();await bdev.album.getByText('0 of 3 photos earned',{exact:true}).waitFor();await bdev.album.getByText('Account photo sync could not be confirmed. Your saved photos stay available on this device.',{exact:true}).waitFor();assert.equal(await bdev.b('Inspect photo: Definitely not embarrassed').count(),0);wrong=false;await bdev.b('Retry photo sync').tap();await bdev.album.getByText('1 of 3 photos earned',{exact:true}).waitFor();await bdev.album.getByText('Original photo unlocks are saved to your account.',{exact:true}).waitFor();await bdev.album.scrollIntoViewIfNeeded();await bdev.page.screenshot({path:out+'/photo-account-restored-'+w+'.png'});await bdev.b('Inspect photo: Caught napping').tap();await bdev.album.getByText('X: “again? really?”',{exact:true}).waitFor();await bdev.b('Return photo to album').tap();assert.equal(await bdev.album.getByTestId('locked-room-photo-mic').count(),1);assert.equal(await bdev.album.getByTestId('locked-room-photo-caught').count(),1);assert.deepEqual(bdev.errors,[]);offline=true;await bdev.page.reload();await bdev.b('Drawer').tap();await bdev.packet.waitFor();await bdev.packet.tap();await bdev.album.getByText('1 of 3 photos earned',{exact:true}).waitFor();await bdev.album.getByText('Account photo sync could not be confirmed. Your saved photos stay available on this device.',{exact:true}).waitFor();await bdev.b('Inspect photo: Caught napping').tap();await bdev.album.getByText('X: “again? really?”',{exact:true}).waitFor();assert.deepEqual(viewed,['nap']);assert.deepEqual(bdev.errors,[]);}finally{await bdev.ctx.close()}
 console.log('Account photo '+w+'px: real room, earned/viewed receipt, new device after level/trust drop, wrong owner refusal, retry and local offline persistence PASS');
 }}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
