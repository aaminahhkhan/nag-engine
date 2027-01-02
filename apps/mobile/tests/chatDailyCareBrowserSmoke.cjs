const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-chat-care-shots';fs.mkdirSync(out,{recursive:true});
const A='00000000-0000-4000-8000-000000000071',B='00000000-0000-4000-8000-000000000072',today='2026-12-23',zone='Asia/Karachi';
const session=id=>({access_token:'offline-test-'+id,refresh_token:'fictional-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:{id,aud:'authenticated',role:'authenticated',email:id.slice(-2)+'@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'}});
const key=id=>'@lifequest/daily-care/v1/'+id;
const other=JSON.stringify({version:1,entries:[{id:'b-water',kind:'water',day:today,time:'12:00',zone,at:today+'T07:00:00.000Z',ml:777,recordedAt:today+'T08:00:00.000Z'}]});
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.LIFEQUEST_QA_CHROMIUM?{executablePath:process.env.LIFEQUEST_QA_CHROMIUM}:{})});
 try{for(const [w,h] of [[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'America/Los_Angeles':'UTC',reducedMotion:w===430?'reduce':'no-preference',acceptDownloads:true});
  try{
   const page=await ctx.newPage(),errors=[],writes=[],external=[],network=[];let owner=A,holdCareCalendar=false,calendarBlocked=false,releaseCalendar;
   const heldCalendar=new Promise(resolve=>{releaseCalendar=resolve;});
   page.on('pageerror',error=>errors.push(error.message));
   await page.clock.install({time:new Date(today+'T16:00:00+05:00')});
   await page.addInitScript(({first,otherKey,other})=>{
     if(localStorage.getItem('care-fixture-seeded'))return;
     localStorage.setItem('care-fixture-seeded','yes');
     localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(first));
     localStorage.setItem(otherKey,other);
   },{first:session(A),otherKey:key(B),other});
   await ctx.route('**/*',async route=>{
    const u=new URL(route.request().url());
    if(u.origin===new URL(site).origin)return route.continue();
    if(u.host!=='lifequest-demo.invalid'){external.push(u.host);return route.abort();}
    const method=route.request().method(),body=route.request().postData();if(body)network.push(body);
    // The profile has been returned before its config/Agenda refresh. Hold
    // this real route after cold reload to reproduce the observed draft loss.
    if(holdCareCalendar&&method==='GET'&&u.pathname.endsWith('/rest/v1/config')){calendarBlocked=true;await heldCalendar;}const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    const reply=(json,status=200)=>route.fulfill({json,status,headers});
    if(method==='OPTIONS')return route.fulfill({status:200,headers});
    if(u.pathname==='/auth/v1/logout')return route.fulfill({status:204,headers});
    if(u.pathname==='/auth/v1/token'){
      const email=route.request().postDataJSON().email;owner=[A,B].find(id=>session(id).user.email===email);assert(owner);return reply(session(owner));
    }
    if(u.pathname==='/auth/v1/user')return reply(session(owner).user);
    let data=[];
    if(u.pathname.endsWith('/rest/v1/profiles'))data={display_name:owner===A?'Nora':'Lina',gender:'unset',timezone:zone,onboarded_at:today+'T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:5,trust:20,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON()??{};data={};
     if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
     if(/complete_occurrence|create_task|create_reviewed_task|create_chat_task_batch|move_task|move_reviewed_one_off_task|x_rewards_action|mark_prayer/.test(action))writes.push(action);
    }
    return reply(data);
   });
   const btn=name=>page.getByRole('button',{name,exact:true}),field=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
   const screen=page.getByTestId('daily-care-screen'),editor=page.getByTestId('daily-care-editor');
   const water=page.getByTestId('water-total'),sleep=page.getByTestId('sleep-total');
   const historyKey='@lifequest/device-chat-history/v1/'+A;
   const raw=()=>page.evaluate(k=>localStorage.getItem(k),historyKey),read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key(A));
   const waitHistory=()=>page.waitForFunction(k=>{const raw=localStorage.getItem(k);return raw&&JSON.parse(raw).draft==='';},historyKey);
   const send=async text=>{await field('Message X').fill(text);await btn('Send message').tap();};
   const hint='Private request. Details stay out of the saved chat draft and open separately for review.';
   const assertPrivate=async()=>{const data=await raw();assert(data);assert(!/Log water|Log sleep|412 mL|09:13|23:17|07:43|mystery cups|11:37|12:07/i.test(data),'Private details must not be persisted in Chat');};
   const openChat=async()=>{await page.goto(site+'#/chat');await field('Message X').waitFor();await page.waitForFunction(()=>!document.querySelector('[aria-label="Message X"]').disabled);};
   const goChat=async()=>{await screen.getByRole('button',{name:'Chat',exact:true}).tap();await field('Message X').waitFor();};
   const command='Log water: 412 mL at 09:13 today';
   await openChat();await btn('Chat history').tap();await btn('Keep future messages').tap();await t('History is on · Saved on this device').waitFor();await btn('Back to chat').tap();
   await field('Message X').fill('A normal draft');await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).draft==='A normal draft',historyKey);
   await field('Message X').fill(command);await t(hint).waitFor();await waitHistory();await assertPrivate();
   if(w===320){holdCareCalendar=true;await page.reload();await field('Message X').waitFor();await page.waitForFunction(()=>!document.querySelector('[aria-label="Message X"]').disabled);assert.equal(await field('Message X').inputValue(),'');}
   if(w===430){
    await send('Add: Keep the task draft');await field('Draft task title').waitFor();
    await send(command);await t('Finish or close your current review first. No care record was saved.').waitFor();
    assert.equal(await field('Draft task title').inputValue(),'Keep the task draft');await btn('Discard draft').tap();await assertPrivate();assert.equal(await read(),null);
   }
   await send('Log water: 2 mystery cups at 3');await editor.waitFor();assert.equal(await field('Amount (mL)').inputValue(),'');assert.equal(await field('Water date').inputValue(),'');assert.equal(await field('Water time').inputValue(),'');
   if(w===320){
    assert(calendarBlocked,'Held config refresh must follow the restored profile');
    await t('Waiting for your profile calendar. Your private review is kept; nothing was saved.').waitFor();
    assert.equal(await btn('Save care record').isEnabled(),false);assert.equal(await read(),null);
    await page.screenshot({path:out+'/care-chat-held-calendar-'+w+'.png'});holdCareCalendar=false;releaseCalendar();
    await page.waitForFunction(()=>document.querySelector('[aria-label="Save care record"]')?.getAttribute('aria-disabled')!=='true');
    assert.equal(await field('Amount (mL)').inputValue(),'');assert.equal(await field('Water date').inputValue(),'');assert.equal(await field('Water time').inputValue(),'');
   }
   assert.equal(await read(),null);await btn('Cancel care record').tap();assert.equal(await read(),null);await goChat();
   await send(command);await editor.waitFor();assert.equal(await field('Amount (mL)').inputValue(),'412');assert.equal(await field('Water date').inputValue(),today);assert.equal(await field('Water time').inputValue(),'09:13');
   assert.equal(await read(),null);await btn('Chat').tap();await page.getByTestId('care-draft-leave').waitFor();await btn('Keep editing').tap();assert.equal(await field('Amount (mL)').inputValue(),'412');assert.equal(await read(),null);
   await page.screenshot({path:out+'/care-chat-water-review-'+w+'.png'});
   await btn('Save care record').tap();await water.getByText('412 mL',{exact:true}).waitFor();
   const first=await read();assert.equal(first.entries.length,1);assert.deepEqual({...first.entries[0],id:'id',recordedAt:'recorded'},{kind:'water',id:'id',day:today,time:'09:13',zone,at:today+'T04:13:00.000Z',ml:412,recordedAt:'recorded'});
   await goChat();await t('Your care record is saved privately on this device. I won’t repeat its details in chat.').waitFor();await waitHistory();await assertPrivate();
   await send(command);await editor.waitFor();await btn('Save care record').tap();await t('This identical care record is already saved. Nothing was added.').waitFor();assert.deepEqual(await read(),first);
   await btn('Cancel care record').tap();await goChat();
   await send('Log water: 389 mL at 17:00 today');await editor.waitFor();await btn('Save care record').tap();await page.getByText('Record water you actually drank, not a future time.',{exact:true}).first().waitFor();assert.deepEqual(await read(),first);await btn('Cancel care record').tap();await goChat();
   await send('Log sleep: yesterday 23:17 to today 07:43');await editor.waitFor();
   assert.equal(await field('Sleep start date').inputValue(),'2026-12-22');assert.equal(await field('Sleep start time').inputValue(),'23:17');
   assert.equal(await field('Wake date').inputValue(),today);assert.equal(await field('Wake time').inputValue(),'07:43');assert.deepEqual(await read(),first);
   await page.screenshot({path:out+'/care-chat-sleep-review-'+w+'.png'});
   await btn('Save care record').tap();await sleep.getByText('8h 26m',{exact:true}).waitFor();
   const both=await read();assert.equal(both.entries.length,2);const interval=both.entries.find(r=>r.kind==='sleep');assert.equal(interval.startsAt,'2026-12-22T18:17:00.000Z');assert.equal(interval.endsAt,today+'T02:43:00.000Z');assert.equal(interval.zone,zone);
   await page.screenshot({path:out+'/care-chat-saved-'+w+'.png'});
   await goChat();await send('Log sleep: yesterday 23:20 to today 07:40');await editor.waitFor();await btn('Save care record').tap();await page.getByText(/overlaps another saved sleep interval/).first().waitFor();assert.deepEqual(await read(),both);await btn('Cancel care record').tap();await goChat();
   if(w===390){
    await send('Log water: 389 mL at 11:37 today');await editor.waitFor();
    const peerUrl=site+'care-peer-test';await ctx.route(peerUrl,route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Care fixture peer</title>'}));
    const peer=await ctx.newPage();await peer.goto(peerUrl);
    const bytes=await peer.evaluate(k=>{const current=JSON.parse(localStorage.getItem(k));current.entries.push({id:'peer-water',kind:'water',day:'2026-12-23',time:'08:00',zone:'Asia/Karachi',at:'2026-12-23T03:00:00.000Z',ml:100,recordedAt:'2026-12-23T06:00:00.000Z'});const raw=JSON.stringify(current);localStorage.setItem(k,raw);return raw;},key(A));
    await t('Daily care records changed. Reload before making changes. Nothing was overwritten.').waitFor();assert.equal(await btn('Save care record').isEnabled(),false);
    await btn('Retry daily care').tap();await t('The account, profile calendar or records changed. Cancel and reopen from Chat. Nothing was saved.').waitFor();
    assert.equal(await btn('Save care record').isEnabled(),false);assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(A)),bytes);
    await peer.close();await btn('Cancel care record').tap();await goChat();
   }
   if(w===430){
    await send('Log water: 333 mL at 12:07 today');await editor.waitFor();
    const before=await read();
    // Hold the actual local account Web Lock so the save is in flight while
    // the profile date changes. The final CAS guard must refuse the old draft.
    await page.evaluate(k=>new Promise(resolve=>{navigator.locks.request('lifequest:'+k,()=>new Promise(release=>{window.__releaseCareLock=release;resolve(true);}));}),key(A));
    await btn('Save care record').tap();
    await page.waitForFunction(()=>document.querySelector('[aria-label="Save care record"]')?.getAttribute('aria-disabled')==='true');
    await page.clock.fastForward(9*60*60*1000);
    await t('The account, profile calendar or records changed. Cancel and reopen from Chat. Nothing was saved.').waitFor();
    await page.evaluate(()=>{window.__releaseCareLock();});
    await t('The private review expired. Open a fresh review. Nothing was overwritten.').waitFor();
    assert.equal(await btn('Save care record').isEnabled(),false);assert.equal(await btn('Cancel care record').isEnabled(),true);assert.deepEqual(await read(),before);
    await btn('Cancel care record').tap();await goChat();
    await send('Log water: 333 mL at 12:07 yesterday');await editor.waitFor();assert.equal(await field('Water date').inputValue(),today);
    await btn('Save care record').tap();await water.getByText('745 mL',{exact:true}).waitFor();await goChat();
   }
   await send('Open daily care');await screen.waitFor();assert.equal(await editor.count(),0);
   const saved=await read();assert.equal(saved.entries.length,w===320?2:3);
   await goChat();await waitHistory();await assertPrivate();
   const privateOther=await page.evaluate(k=>localStorage.getItem(k),key(B));assert.equal(privateOther,other);
   if(w===430){
    await send('Log water: 389 mL at 11:37 yesterday');await editor.waitFor();
    owner=B;await page.evaluate(auth=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(auth)),session(B));await page.reload();
    await screen.waitFor();assert.equal(await editor.count(),0);await btn('Previous day').tap();await water.getByText('777 mL',{exact:true}).waitFor();
    assert.deepEqual(await read(),saved);assert.equal(await page.evaluate(k=>localStorage.getItem(k),key(B)),other);
   }
   const outsideCare=await page.evaluate(keys=>Object.entries(localStorage).filter(([k])=>!keys.includes(k)).map(([,value])=>value).join('\n'),[key(A),key(B)]);
   assert(!/Log water|Log sleep|412 mL|09:13|23:17|07:43|mystery cups/i.test(outsideCare),'Private care details must stay in the local care log only');
   assert(!network.some(body=>/Log water|Log sleep|412 mL|09:13|23:17|07:43|mystery cups/i.test(body)),'Private care text must not leave device');
   assert.deepEqual(writes,[]);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
   console.log(w+'px private Chat care: redacted unsent/sent history, explicit water/sleep review, no inferred fields, cancel, duplicate, future/overlap, peer/day/account guards, no network or reward writes PASS');
  }catch(error){console.error(await ctx.pages()[0].locator('body').innerText().catch(()=>''));await ctx.pages()[0].screenshot({path:out+'/care-chat-failure-'+w+'.png'}).catch(()=>{});throw error;}finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
