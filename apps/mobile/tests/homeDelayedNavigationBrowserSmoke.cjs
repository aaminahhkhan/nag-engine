const assert = require('node:assert/strict');
const fs = require('node:fs');
const {chromium} = require('playwright');
const site = process.env.LIFEQUEST_QA_URL || 'http://127.0.0.1:8766/';
const out = process.env.LIFEQUEST_QA_SHOTS || '/tmp/lq-home-navigation';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000543',day='2026-12-23',zone='Asia/Karachi';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'home-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:day+'T00:00Z'};
const session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const tasks=[
 {id:'task-0',title:'Read a chapter',clock:null,important:false},
 {id:'task-1',title:'Prepare tomorrow’s detailed tuition notes and practice questions',clock:'17:00',important:true},
 {id:'task-2',title:'Submit assignment',clock:'15:00',important:true},
 {id:'task-3',title:'Review arrays',clock:null,important:false},
 {id:'task-4',title:'Plan a project meeting',clock:null,important:false},
 {id:'task-5',title:'Organise next week’s notes',clock:null,important:false},
];
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const [w,h] of [[320,700],[390,844],[430,900]].filter(([w])=>!process.env.LIFEQUEST_AUTH_WIDTH||w===Number(process.env.LIFEQUEST_AUTH_WIDTH))){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference',timezoneId:'UTC'});
  const page=await ctx.newPage(),errors=[],writes=[],external=[];
  let many=true,done=false,requested=false; let releaseRows,gate;
  const delayRows=()=>{requested=false;gate=new Promise(r=>releaseRows=r);};delayRows();
  try{
   page.on('pageerror',e=>errors.push(e.message));
   await page.clock.install({time:new Date(day+'T16:00:00+05:00')});
   await page.addInitScript(s=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s));},session);
   await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===new URL(site).origin)return route.continue();external.push(u.origin);return route.abort();});
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(method==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user;
    if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:day+'T00:00Z',prayer_location:null,intensity:2,nags_enabled:true,quiet_hours_start:null,quiet_hours_end:null};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
    const rows=tasks.slice(0,many?6:1);
    if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine')data=rows.map(t=>({id:t.id,title:t.title,kind:'one_off',effort:1,important:t.important,schedule_time:t.clock,duration_min:15}));
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+day){requested=true;await gate;}
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+day)data=rows.map(t=>({id:'occ-'+t.id,task_id:t.id,occurrence_date:day,status:t.id==='task-0'&&done?'done':'pending',xp_awarded:0,coins_awarded:0,scheduled_at:t.clock?new Date(day+'T'+t.clock+':00+05:00').toISOString():null,planned_clock:t.clock}));
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON(); data={};
     if(action==='log_owned_event'){data={client_event_id:args.p_client_event_id,logged:true};}
     if(action==='x_rewards_action'&&args.p_action!=='view')writes.push(action+':'+args.p_action);
     if(action==='x_rewards_action')data={owner_id:owner,coins:4,level:2,tasks:0,best_streak:0,gift_day:1,claimed_today:false,room_open:true,owned:[],claimed:[],equipped:null,outcome:'view',gift_photo_pieces:0,gift_note_pages:0};
     if(action==='complete_occurrence'||action==='uncomplete_occurrence'){assert.equal(args.p_occurrence_id,'occ-task-0');writes.push(action);done=action==='complete_occurrence';data={occurrence_id:'occ-task-0',level:2,xp_total:10,coins:4};}
    }
    return route.fulfill({status:200,headers,json:data});
   });
   const b=name=>page.getByRole('button',{name,exact:true});
   const home=page.getByTestId('home-blue-hour'),dock=page.getByTestId('home-primary-dock'),paper=page.getByTestId('home-task-paper'),content=page.getByTestId('home-content');
   const flow=page.getByTestId('home-today-flow');
   const cdp=await ctx.newCDPSession(page);
   const hit=({x,y})=>page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[role=button]')?.getAttribute('aria-label'),{x,y});
   // RN layout measurements round fractional CSS pixels; the hosted 390px
   // run reported one pixel (613→614), not a displaced gesture. The
   // original 303px miss still fails, and we independently hit-test the
   // same finger and require the actual route/cancellation.
   const stable=(after,before,label)=>{assert(after&&before);for(const k of ['x','y','width','height'])assert(Math.abs(after[k]-before[k])<=1,label+' '+k);};
   const touch=async(name)=>{
    const target=b(name);await target.scrollIntoViewIfNeeded();await page.clock.runFor(250);
    const box=await target.boundingBox(),scroll=await content.boundingBox();assert(box&&scroll&&box.width>=44&&box.height>=44);
    const point={x:box.x+box.width/2,y:box.y+box.height/2};
    assert(point.y>=scroll.y&&point.y<scroll.y+scroll.height);
    assert.equal(await hit(point),name,'The actual finger lands on the named destination');
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
    return {box,point,target};
   };
   await page.goto(site);await home.waitFor();await page.getByText('Loading tasks…',{exact:true}).waitFor();
   // A cold start goes from the little spinner to six tasks while a
   // real touch is held. Prior 390px build moved Daily gift down 303px.
   const initial=await touch('Daily gift');assert(requested,'Actual occurrence request is held');
   const height=(await flow.boundingBox()).height,dock0=await dock.boundingBox();
   releaseRows();await paper.getByText('0 of 6 done',{exact:true}).waitFor();await page.clock.runFor(300);
   stable(await initial.target.boundingBox(),initial.box,'The tile may not move before touch release');
   assert.equal(await hit(initial.point),'Daily gift');assert(Math.abs((await flow.boundingBox()).height-height)<=1);
   assert.deepEqual(await dock.boundingBox(),dock0);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.clock.runFor(400);
   await page.waitForURL(/#\/gift$/);await page.getByTestId('daily-gift-view').waitFor();
   assert.deepEqual(writes,[],'Navigating never claims a reward or changes a task');
   await page.screenshot({path:out+'/'+w+'-gift-open.png'});
   await b('Home').tap();await home.waitFor();await paper.getByText('0 of 6 done',{exact:true}).waitFor();
   assert.equal(await paper.getByRole('checkbox').count(),5,'The real task card is not clipped or replaced after return');
   const loadedHeight=(await flow.boundingBox()).height;assert(loadedHeight>height);
   // Cancel a second touch during a deliberate refresh: layout releases,
   // no accidental selection, then a new genuine press works normally.
   many=false;delayRows();await b('Refresh').tap();await page.getByText('Loading tasks…',{exact:true}).waitFor();
   const canceled=await touch('Cards');assert(requested);const loadingHeight=(await flow.boundingBox()).height;
   releaseRows();await paper.getByText('0 of 1 done',{exact:true}).waitFor();await page.clock.runFor(300);
   stable(await canceled.target.boundingBox(),canceled.box,'Cancelled touch target stays fixed');assert(Math.abs((await flow.boundingBox()).height-loadingHeight)<=1);assert.equal(await hit(canceled.point),'Cards');
   await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});await page.clock.runFor(400);
   assert.equal(await home.count(),1,'A cancelled touch must never navigate');
   assert((await flow.boundingBox()).height>loadingHeight,'Cancel releases the temporary reservation');
   const liveRow=await paper.getByRole('checkbox',{name:/Read a chapter/}).boundingBox(),liveFlow=await flow.boundingBox();
   assert(liveRow&&liveFlow&&liveRow.y+liveRow.height<=liveFlow.y+liveFlow.height);
   await canceled.target.scrollIntoViewIfNeeded();
   if(w===430){await canceled.target.focus();await page.keyboard.press('Enter');}
   else await canceled.target.tap();
   await page.waitForURL(/#\/cards$/);
   assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
   console.log(w+'px Home delayed hydration: fixed touch target, exact Daily gift, canceled Cards, restored Today and fresh route PASS');
  }catch(e){console.error('page errors',errors);await page.screenshot({path:out+'/'+w+'-failure.png'}).catch(()=>{});throw e}
  finally{releaseRows();await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
