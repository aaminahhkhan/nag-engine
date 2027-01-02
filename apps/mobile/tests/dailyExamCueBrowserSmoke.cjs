const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-exam-cue-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000461',today='2026-12-23',yesterday='2026-12-22',earlier='2026-12-21',zone='Asia/Karachi';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'recovery-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'};
const session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const card={id:'exam',kind:'exam',title:'Software exam',dueDate:'2026-12-26',nextStep:'',progress:[],studyPlan:{targetMinutes:90,sessions:[
 {id:'missed',day:yesterday,minutes:30,topic:'Regression catchup',complete:false,onAgenda:true},
 {id:'done',day:earlier,minutes:40,topic:'Already done study',complete:true,completedOn:yesterday,onAgenda:true},
 {id:'today',day:today,minutes:20,topic:'Today study',complete:false,onAgenda:true}
]}};
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'});
 try{
 const page=await ctx.newPage(),errors=[],mutations=[];
 let enabled=true,quiet=false;
 page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(today+'T16:00:00+05:00')});
 await page.addInitScript(({session,owner,card})=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session));const k='@lifequest/project-cards/v1/'+owner;if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify([card,{id:'other',title:'Earlier project',kind:'project',dueDate:'2026-12-24',progress:[],nextStep:''}]));},{session,owner,card});
 await ctx.route('https://lifequest-demo.invalid/**',async route=>{
 const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
 const reply=(data,status=200)=>route.fulfill({status,headers,json:data});
 if(method==='OPTIONS')return route.fulfill({status:200,headers});
 let data=[];
 if(u.pathname==='/auth/v1/user')data=user;
 if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:enabled,quiet_hours_start:quiet?'15:00':null,quiet_hours_end:quiet?'17:00':null};
 if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
 if(u.pathname.endsWith('/rest/v1/tasks')&&u.searchParams.get('kind')!=='eq.routine')data=[{id:'today-task',title:'Today task',kind:'one_off',effort:2,important:false,schedule_time:null,duration_min:20}];
 if(u.pathname.endsWith('/rest/v1/task_occurrences')&&u.searchParams.get('occurrence_date')==='eq.'+today)data=[{id:'today-occ',task_id:'today-task',occurrence_date:today,status:'pending',xp_awarded:0,coins_awarded:0,planned_clock:null,scheduled_at:null}];
 if(u.pathname.includes('/rpc/')){
 const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
 if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
 else if(/(complete_occurrence|uncomplete_occurrence|create_task|move_reviewed|adjust_trust|award|purchase|correct_closed_task_history|carry_forward)/.test(action))mutations.push(action);
 }
 return reply(data);
 });
 const b=name=>page.getByRole('button',{name,exact:true});
 await page.goto(site+'#/chat');await page.getByRole('textbox',{name:'Message X'}).waitFor();

 const store='@lifequest/project-cards/v1/'+owner;
 const before=await page.evaluate(k=>localStorage.getItem(k),store);
 const send=async msg=>{await page.getByRole('textbox',{name:'Message X'}).fill(msg);await b('Send message').tap();};
 const daily=page.getByTestId('daily-review'),cue=daily.getByTestId('daily-exam-cue');
 await send('Morning check-in');await cue.getByText('Software exam is in 3 days.',{exact:true}).waitFor();
 await cue.getByText(/1 unchecked study block saved before the exam/).waitFor();
 await daily.getByText('Next deadline: Earlier project · 2026-12-24',{exact:true}).waitFor();
 await daily.getByRole('radio',{name:'Energy low',exact:true}).tap();assert.equal(await cue.count(),0);
 await daily.getByRole('radio',{name:'Energy steady',exact:true}).tap();await cue.waitFor();
 await daily.getByRole('textbox',{name:'Private check-in note',exact:true}).fill('Retain this draft');
 const review=cue.getByRole('button',{name:'Review saved exam plan',exact:true});
 await review.scrollIntoViewIfNeeded();assert((await review.boundingBox()).height>=44);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.screenshot({path:out+'/exam-cue-'+w+'.png'});
 await review.tap();await page.getByRole('heading',{name:'Software exam',exact:true}).waitFor();
 assert.equal(await page.getByRole('tab',{name:'Card plan',exact:true}).getAttribute('aria-selected'),'true');
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),store),before);
 await b('Chat').tap();await daily.getByRole('heading',{name:'Morning check-in',exact:true}).waitFor();await cue.waitFor();
 assert.equal(await daily.getByRole('textbox',{name:'Private check-in note',exact:true}).inputValue(),'Retain this draft');
 // A peer changes the actual saved deadline, while the cue is visible. The old
 // source must not open a card or overwrite the peer edit.
 if(w===390){
  const peer=await ctx.newPage(),peerUrl=new URL('peer-qa',site).href;
  await peer.route(peerUrl,r=>r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Peer</title>'}));await peer.goto(peerUrl);
  const changed=await peer.evaluate(k=>{const rows=JSON.parse(localStorage.getItem(k));rows[0].dueDate='2026-12-30';const bytes=JSON.stringify(rows);localStorage.setItem(k,bytes);return bytes;},store);
  await review.tap();await daily.getByText(/Your plan is still loading/).waitFor();assert.equal(await cue.count(),0);assert.equal(await page.evaluate(k=>localStorage.getItem(k),store),changed);
  await peer.evaluate(({k,v})=>localStorage.setItem(k,v),{k:store,v:before});await peer.close();
 }else{
  await b('Close check-in').tap();await b('Discard changes and close').tap();await page.getByRole('textbox',{name:'Message X'}).waitFor();
 }
 // Explicit muted/quiet/rest modes suppress the extra coaching prompt, not the
 // ordinary user-requested saved-date summary.
 if(w===320)enabled=false;
 if(w===390)quiet=true;
 if(w===430)await page.evaluate(({owner,today})=>localStorage.setItem('@lifequest/protected-time/v1/'+owner,JSON.stringify({version:1,entries:[{id:'rest',kind:'rest',title:'Protected rest',day:today,time:'15:40',minutes:60}]})),{owner,today});
 await page.reload();await page.getByRole('textbox',{name:'Message X'}).waitFor();await send('Evening review');
 await daily.getByText('Next deadline: Earlier project · 2026-12-24',{exact:true}).waitFor();
 await page.waitForTimeout(500);assert.equal(await cue.count(),0,'mute, quiet or rest suppresses exam cue');assert.equal(await daily.getByTestId('daily-card-cue').count(),0,'mute, quiet or rest also suppresses fallback project cue');
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),store),before);
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),'@lifequest/day-reviews/v1/'+owner),null);
 assert.deepEqual(mutations,[]);assert.deepEqual(errors,[]);
 console.log('Daily exam cue '+w+'px: exact exam, lower energy, check-in return, '+(w===320?'mute':w===390?'peer change and quiet':'protected rest')+', no writes PASS');
 }finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
