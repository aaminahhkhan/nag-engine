const assert = require('node:assert/strict');
const fs = require('node:fs');
const {chromium} = require('playwright');
const site = process.env.LIFEQUEST_QA_URL || 'http://127.0.0.1:8766/';
const out = process.env.LIFEQUEST_QA_SHOTS || '/tmp/lq-focused-home';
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
  const page=await ctx.newPage(),errors=[],writes=[],external=[],shown=[],artResponses=[];
  let many=false,done=false;
  try{
   page.on('pageerror',e=>errors.push(e.message));
   page.on('response',r=>{if(/quest-glyphs(?:\.[a-f0-9]+)?\.png/.test(r.url()))artResponses.push(r.status());});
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
    if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+day)data=rows.map(t=>({id:'occ-'+t.id,task_id:t.id,occurrence_date:day,status:t.id==='task-0'&&done?'done':'pending',xp_awarded:0,coins_awarded:0,scheduled_at:t.clock?new Date(day+'T'+t.clock+':00+05:00').toISOString():null,planned_clock:t.clock}));
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON(); data={};
     if(action==='log_owned_event'){data={client_event_id:args.p_client_event_id,logged:true};if(args.p_type==='nag_shown')shown.push(args);}
     if(action==='x_rewards_action')data={owner_id:owner,coins:4,level:2,tasks:0,best_streak:0,gift_day:1,claimed_today:false,room_open:true,owned:[],claimed:[],outcome:'view'};
     if(action==='complete_occurrence'||action==='uncomplete_occurrence'){assert.equal(args.p_occurrence_id,'occ-task-0');writes.push(action);done=action==='complete_occurrence';data={occurrence_id:'occ-task-0',level:2,xp_total:10,coins:4};}
    }
    return route.fulfill({status:200,headers,json:data});
   });
   const b=name=>page.getByRole('button',{name,exact:true});
   const home=page.getByTestId('home-blue-hour'),dock=page.getByTestId('home-primary-dock'),paper=page.getByTestId('home-task-paper'),content=page.getByTestId('home-content'),companion=page.getByTestId('home-x-companion');
   const read=paper.getByRole('checkbox',{name:/Read a chapter/});
   await page.goto(site);await home.waitFor();await read.waitFor();await page.clock.runFor(250);
   const viewport=await home.boundingBox(),card=await paper.boundingBox(),dock0=await dock.boundingBox();
   assert(viewport&&card&&dock0);assert(card.width>=viewport.width-36,'Today should use the full reading width');
   const xLayout=await companion.boundingBox();assert(xLayout&&card.y+card.height<xLayout.y+1,'Today card must not collide with the companion');
   for(const name of ['Agenda','Chat with X',"X's room",'Add task']){
    const target=dock.getByRole('button',{name,exact:true});const box=await target.boundingBox();
    assert(box&&box.width>=44&&box.height>=44&&box.y+box.height<=h,'Visible reachable dock target '+name);
   }
   assert.equal(await content.getByRole('button',{name:'Chat with X',exact:true}).count(),0,'Do not duplicate dock destinations in content');
   const progress=paper.getByRole('progressbar',{name:'Today’s task progress'});
   assert.equal(await progress.getAttribute('aria-valuenow'),'0');assert.equal(await progress.getAttribute('aria-valuemax'),'1');
   for(const [scope,id] of [[dock,'agenda'],[dock,'chat'],[dock,'x_room'],[content,'cards'],[content,'focus'],[content,'promises'],[content,'medications'],[content,'progress'],[content,'daily_gift'],[content,'shop'],[content,'achievements'],[content,'help']]){
    const glyph=scope.getByTestId('quest-glyph-'+id);await glyph.waitFor({state:'attached'});const box=await glyph.boundingBox();assert(box&&box.width===28&&box.height===28,'Original glyph fits '+id);
    assert.equal(await glyph.evaluate(el=>getComputedStyle(el).overflow),'hidden');
   }
   assert(artResponses.includes(200),'Real bundled glyph atlas must load');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await page.screenshot({path:out+'/'+w+'-home.png'});
   await read.tap();await paper.getByText('1 of 1 done',{exact:true}).waitFor();await page.clock.runFor(400);
   assert.equal(await progress.getAttribute('aria-valuenow'),'1');
   const full=await paper.getByTestId('home-progress-fill').boundingBox(),track=await progress.boundingBox();assert(full&&track&&Math.abs(full.width-track.width)<=1,'Confirmed completion fills day progress');await page.screenshot({path:out+'/'+w+'-home-completed.png'});
   await read.tap();await paper.getByText('0 of 1 done',{exact:true}).waitFor();await page.clock.runFor(400);assert.equal(await progress.getAttribute('aria-valuenow'),'0');
   const emptyFill=await paper.getByTestId('home-progress-fill').evaluate(el=>el.getBoundingClientRect().width);assert(emptyFill<=1,'Undo restores day progress');
   assert.deepEqual(writes,['complete_occurrence','uncomplete_occurrence']);
   // X is in the reading flow, not absolutely covering the task or dock.
   const x=b('Poke X');const poke=await x.boundingBox();assert(poke&&poke.y>=card.y+card.height-1&&poke.height>=44);
   const dismiss=b('Dismiss X messages');if(await dismiss.count())await dismiss.tap();
   await page.clock.fastForward(121000);await x.tap();await page.clock.runFor(1100);
   await dismiss.waitFor();const bubble=await dismiss.boundingBox();assert(bubble&&bubble.y>=card.y+card.height-1);assert(shown.some(e=>e.p_screen==='home'&&e.p_payload.rule_id.startsWith('A1_poke_')),'Real poke speech is displayed');
   await page.screenshot({path:out+'/'+w+'-home-speech.png'});await dismiss.tap();
   assert.deepEqual(await dock.boundingBox(),dock0,'Dock stays put during X reaction and task updates');assert.deepEqual(await x.boundingBox(),poke,'The X portrait stays anchored through its reaction');
   many=true;await b('Refresh').tap();await paper.getByText('0 of 6 done',{exact:true}).waitFor();
   assert.equal(await paper.getByRole('checkbox').count(),5,'Home keeps its concise five-task preview');assert.equal(await progress.getAttribute('aria-valuemax'),'6','Progress counts all tasks, not just five preview rows');
   assert.deepEqual(await x.boundingBox(),poke,'The portrait stays reachable even with five tasks');
   await page.screenshot({path:out+'/'+w+'-busy-home.png'});
   const groups=['Plan & care','Collections & extras'];
   for(const label of groups)await content.getByRole('heading',{name:label,exact:true}).waitFor();
   await b('Help').scrollIntoViewIfNeeded();await page.clock.runFor(200);
   assert.deepEqual(await dock.boundingBox(),dock0,'The dock remains accessible while the content scrolls');
   const help=await b('Help').boundingBox();assert(help&&help.height>=44&&help.y+help.height<=xLayout.y+1,'The last destination scrolls above the companion');
   // The first art candidate broke Achievements mid-word at 320px. Measure
   // the actual label height, not just overflow of its wrapping parent.
   const achievementLabel=b('Achievements').getByText('Achievements',{exact:true});
   assert(await achievementLabel.evaluate(el=>{const css=getComputedStyle(el);return el.getBoundingClientRect().height<=parseFloat(css.lineHeight)+1&&el.scrollWidth<=el.clientWidth;}),'Achievements stays on one readable line');
   await page.screenshot({path:out+'/'+w+'-destinations.png'});
   const routes=[['Agenda','agenda'],['Chat with X','chat'],["X's room",'room'],['Cards','cards'],['Focus & earn','focus-earn'],['Promises','promises'],['Health log','medications'],['Progress journal','progress'],['Daily gift','gift'],['Shop','shop'],['Achievements','achievements'],['Help','help']];
   const goHome=async()=>{await page.evaluate(()=>{location.hash='#/home';});await home.waitFor();await page.clock.runFor(220);};
   for(const [name,route] of routes){
    await goHome();await b(name).waitFor();
    await b(name).scrollIntoViewIfNeeded();
    const box=await b(name).boundingBox();assert(box&&box.height>=44&&box.width>=44,name+' target size');
    if(w===430&&name==='Agenda'){await b(name).focus();await page.keyboard.press('Enter');}else await b(name).tap();
    await page.waitForURL(new RegExp('#/'+route+'$'));
    await page.clock.runFor(220);
    assert.equal(await home.count(),0,name+' opens the actual route');
    if(name==='Agenda'){
     const agenda=page.getByTestId('agenda-blue-hour-review'),list=page.getByTestId('agenda-panel-motion'),bar=await agenda.getByRole('button',{name:'Add task',exact:true}).boundingBox();
     if(await dismiss.count())await dismiss.tap();
     await page.clock.fastForward(121000);await b('Poke X').tap();await page.clock.runFor(1100);
     const speech=page.getByTestId('agenda-x-messages');await speech.waitFor();await speech.getByRole('button',{name:'Dismiss X messages',exact:true}).waitFor();
     const listBox=await list.boundingBox(),speechBox=await speech.boundingBox();assert(listBox&&speechBox&&listBox.y+listBox.height<=speechBox.y+1,'X speech occupies its own row, not Agenda task space');
     assert.deepEqual(await agenda.getByRole('button',{name:'Add task',exact:true}).boundingBox(),bar,'Speech keeps creation dock stable');
     assert(shown.some(e=>e.p_screen==='agenda'&&e.p_payload.rule_id.startsWith('A1_poke_')),'Actual Agenda poke yields authored speech');
     await agenda.getByTestId('quest-glyph-agenda').waitFor({state:'attached'});await page.screenshot({path:out+'/'+w+'-agenda-speech.png'});await dismiss.tap();await b('← Home').tap();await home.waitFor();
    }
    console.log(w+'px navigated to '+name);
   }
   await goHome();await b('Add task').tap();
   await page.getByRole('textbox',{name:/Task title/i}).waitFor();
   assert.deepEqual(writes,['complete_occurrence','uncomplete_occurrence']);
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
   console.log(w+'px focused Home: full-width Today, 5-task preview, fixed dock, scrolling grouped navigation, X inline, task completion/undo and 12 real routes PASS');
  }catch(e){console.error('page errors',errors);await page.screenshot({path:out+'/'+w+'-failure.png'}).catch(()=>{});throw e}
  finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
