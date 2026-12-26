const {openPromiseView}=require('./promiseNavigation.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-proof-promise-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000781',other='00000000-0000-4000-8000-000000000782',day='2026-12-23',now=day+'T12:00:00.000Z';
const uid=id=>({id,aud:'authenticated',role:'authenticated',email:'proof-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'}),ses=id=>({access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:uid(id)});
const pixel='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
const backup={id:'backup-proof',title:'Private account achievement',note:'Only my private note',createdAt:day+'T12:15:00.000Z',photo:{mime:'image/png',base64:pixel}},backupToken='00000000-0000-4000-8000-000000000783';
const file=path.resolve(__dirname,'../assets/room-props/x-room-crossing-panorama.webp');
const key=id=>'@lifequest/achievement-proof/v1/'+id+'/';
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h] of [[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference',timezoneId:'UTC'}),page=await ctx.newPage();
  const records=[],links=[],results=[],requests=[],errors=[],photoWrites=[],backupReads=[];let current=owner,lost=w===390,releaseCapacity,capacityHeld=false;const release=new Promise(r=>{releaseCapacity=r});
  try{
   page.on('pageerror',e=>errors.push(e.message));await page.clock.setFixedTime(new Date(now));
   await page.addInitScript(({session,owner,other,pixel,day})=>{
    if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session));
    if(!localStorage.getItem('@lifequest/achievement-proof/v1/'+owner+'/old-proof'))localStorage.setItem('@lifequest/achievement-proof/v1/'+owner+'/old-proof',JSON.stringify({id:'old-proof',title:'Old personal memory',note:'Old note',createdAt:day+'T09:00:00.000Z',photo:{mime:'image/png',base64:pixel}}));
    if(!localStorage.getItem('@lifequest/achievement-proof/v1/'+other+'/other-proof'))localStorage.setItem('@lifequest/achievement-proof/v1/'+other+'/other-proof',JSON.stringify({id:'other-proof',title:'Other owner secret',note:'Other note',createdAt:day+'T12:15:00.000Z',photo:{mime:'image/png',base64:pixel}}));
   },{session:ses(owner),owner,other,pixel,day});
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),method=route.request().method(),raw=route.request().postData()??'',headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'},reply=(data,status=200)=>route.fulfill({status,headers,json:data});
    if(method==='OPTIONS')return route.fulfill({status:200,headers});
    if(method==='POST'&&(/iVBORw0KGgo|\/9j\//.test(raw)||raw.includes('Only my private note')||raw.includes('Locally saved photo note')))photoWrites.push(raw);
    if(u.pathname==='/auth/v1/user')return reply(uid(current));
    if(u.pathname.endsWith('/rest/v1/profiles'))return reply({user_id:current,display_name:current===owner?'Nora':'Other account',gender:'unset',timezone:'UTC',onboarded_at:'2026-12-01T00:00:00Z',prayer_location:{enabled:false},intensity:1,nags_enabled:false});
    if(u.pathname.endsWith('/rest/v1/user_state'))return reply({user_id:current,level:6,xp_total:20,coins:45,trust:30,streak_current:0,streak_best:0,shutdowns_today:0,title_level_reached:6});
    if(u.pathname.endsWith('/rest/v1/promises'))return reply(records.filter(r=>r.user_id===current));
    if(u.pathname.endsWith('/rest/v1/promise_results'))return reply(results.filter(r=>r.user_id===current&&(!u.searchParams.get('promise_id')||'eq.'+r.promise_id===u.searchParams.get('promise_id'))));
    if(u.pathname.endsWith('/rest/v1/proof_promise_links')){assert.equal(u.searchParams.get('user_id'),'eq.'+current);return reply(links.find(r=>r.user_id===current&&'eq.'+r.promise_id===u.searchParams.get('promise_id'))??null);}
    if(u.pathname.includes('/rpc/')){
     const a=route.request().postDataJSON(),name=u.pathname.split('/').at(-1);
     if(name==='get_lifequest_promise_capacity'){if(!capacityHeld){capacityHeld=true;await release;}return a.expected_owner!==current?reply({message:'account_changed'},403):reply({owner_id:current,max_active:6,active_count:records.filter(r=>r.user_id===current&&r.status==='active').length,next_level:10});}
     if(name==='create_reviewed_promise'){
      assert.equal(a.expected_owner,current);assert.equal(a.p_check_type,'proof');assert.deepEqual(a.p_params,{proof_goal:'photo_note'});
      const record={id:crypto.randomUUID(),user_id:current,text:a.p_text,check_type:'proof',params:a.p_params,weight:1,status:'active',starts_at:now,created_at:now,ends_at:null};records.push(record);
      return reply({ok:true,owner_id:current,request_id:a.p_request_id,promise_id:record.id,text:record.text,params:record.params,check_type:'proof',replayed:false});
     }
     if(name==='x_rewards_action')return reply({owner_id:current,coins:45,level:6,tasks:2,best_streak:1,gift_day:2,claimed_today:false,room_open:true,owned:['lamp'],claimed:[],equipped:'lamp',star_jar_available:true,outcome:'view'});
     if(name==='lifequest_achievement_backups'){assert.equal(a.expected_owner,current);backupReads.push('list');return reply({owner_id:current,revision:1,used_bytes:1024,rows:current===owner?[{id:backup.id,token:backupToken,title:backup.title,created_at:backup.createdAt,backed_up_at:backup.createdAt,photo_chars:pixel.length}]:[]});}
     if(name==='lifequest_read_achievement_backup'){assert.equal(a.expected_owner,current);assert.equal(a.selected_id,backup.id);assert.equal(a.selected_token,backupToken);backupReads.push('selected');return reply({owner_id:current,outcome:'found',id:backup.id,token:backupToken,card:backup});}
     if(name==='complete_proof_promise'){
      assert.equal(a.expected_owner,current);assert.deepEqual(Object.keys(a).sort(),['expected_day','expected_owner','expected_promise','expected_zone','p_backup_token','p_card_created_at','p_card_id','p_source','request_id']);
      requests.push(a);const prior=links.find(x=>x.id===a.request_id);if(prior)return reply({...prior,replayed:true});
      const record=records.find(x=>x.id===a.expected_promise&&x.status==='active'&&x.user_id===current);assert(record);
      if(a.p_source==='backup'){assert.equal(a.p_card_id,backup.id);assert.equal(a.p_backup_token,backupToken);}else assert.equal(a.p_backup_token,null);
      const result={id:crypto.randomUUID(),user_id:current,promise_id:record.id,result_date:a.expected_day,result:'kept',trust_delta:0};results.push(result);
      const link={id:a.request_id,user_id:current,promise_id:record.id,result_id:result.id,source:a.p_source,card_id:a.p_card_id,card_created_at:a.p_card_created_at,review_day:a.expected_day,review_zone:a.expected_zone,backup_token:a.p_backup_token};
      links.push(link);record.status='kept';if(lost){lost=false;return reply({message:'Lost response'},503);}return reply({...link,replayed:false});
     }
     if(name==='log_owned_event')return reply({client_event_id:a.p_client_event_id,logged:true});
     return reply({});
    }
    return reply([]);
   });
   const b=name=>page.getByRole('button',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
   const create=async(name)=>{await openPromiseView(page,'new');await page.getByRole('textbox',{name:'Promise text'}).fill(name);await page.getByRole('radio',{name:'Photo proof',exact:true}).tap();await b('Log Promise').tap();await page.getByTestId('promise-creation-review').getByText('One reviewed photo and note',{exact:true}).waitFor();await b('Confirm promise').tap();await t('Promise saved.').waitFor();};
   await page.goto(site+'#/promises');await openPromiseView(page,'new');await page.getByRole('textbox',{name:'Promise text'}).fill('Document my demo');
   await page.getByRole('radio',{name:'Photo proof',exact:true}).tap();
   const log=b('Log Promise');await log.scrollIntoViewIfNeeded();const before=await log.boundingBox();
   releaseCapacity();await t('0 / 6 active promises').waitFor();const after=await log.boundingBox();
   assert(Math.abs(before.y-after.y)<2,'capacity must not move promise submit');
   await create('Document my demo');assert.equal(links.length,0);assert.deepEqual(backupReads,[]);
   await b('Attach photo and note').tap();await t('No matching photo and note saved after this promise started.').waitFor();assert.equal(await b('Review memory: Old personal memory').count(),0);
   await b('Open personal achievements').tap();await page.getByRole('heading',{name:'Personal achievements'}).waitFor();
   await page.clock.setFixedTime(new Date(day+'T12:05:00Z'));await b('New achievement').tap();await page.getByRole('textbox',{name:'Achievement title'}).fill('New demo memory');await page.getByRole('textbox',{name:'Achievement note'}).fill('Locally saved photo note');
   const chosen=page.waitForEvent('filechooser');await b('Choose photo').tap();await (await chosen).setFiles(file);
   await page.waitForFunction(()=>{const e=document.querySelector('[data-testid="achievement-draft-photo"]'),img=e?.matches('img')?e:e?.querySelector('img');return img?.complete&&img.naturalWidth>0;});
   await b('Review achievement').tap();await b('Keep as memory').tap();await t('New demo memory').waitFor();await b('Promises').tap();
   await b('Attach photo and note').tap();await b('Review memory: New demo memory').tap();await page.getByRole('img',{name:'Reviewed proof photo'}).waitFor();
   await page.getByText('Memory on this device. Only its ID and saved date are sent.',{exact:true}).waitFor();
   await b('Confirm proof reference').scrollIntoViewIfNeeded();await page.waitForFunction(()=>{const el=[...document.querySelectorAll('[role=button]')].find(n=>n.textContent==='Confirm proof reference');return el&&el.getAttribute('aria-disabled')!=='true'&&!el.disabled;});await page.waitForTimeout(250);await page.screenshot({path:out+'/local-proof-review-'+w+'.png'});
   assert.equal(requests.length,0);await b('Choose a different memory').tap();await b('Review memory: New demo memory').tap();
   if(w===390){
    const removed=await page.evaluate(prefix=>{const hit=Object.entries(localStorage).find(([k,v])=>k.startsWith(prefix)&&v.includes('New demo memory'));if(!hit)throw Error('Expected saved card');localStorage.removeItem(hit[0]);return hit;},key(owner));
    await b('Confirm proof reference').tap();await t('This device memory changed or was removed. Open your memories again.').waitFor();assert.equal(requests.length,0);
    await page.evaluate(([k,v])=>localStorage.setItem(k,v),removed);await b('Close proof review').tap();await b('Attach photo and note').tap();await b('Review memory: New demo memory').tap();
   }
   await b('Confirm proof reference').tap();
   if(w===390){await t('Could not confirm this proof reference. Retry the same review or refresh saved promises.').waitFor();await b('Confirm proof reference').tap();}
   await openPromiseView(page,'past');await t('Past (1)').waitFor();assert.equal(links.length,1);if(w===390){assert.equal(requests.length,2);assert.equal(requests[0].request_id,requests[1].request_id);}
   await page.getByTestId('proof-receipt-'+records[0].id).getByRole('button',{name:'View proof reference'}).tap();await t('Device memory reference').waitFor();
   await create('Document another milestone');await b('Attach photo and note').tap();await b('Account copies').tap();await b('Review account copy: Private account achievement').tap();await t('Already-approved private account copy. Only its reference is saved.').waitFor();assert.deepEqual(backupReads,['list','selected']);
   await b('Confirm proof reference').tap();await openPromiseView(page,'past');await t('Past (2)').waitFor();assert.equal(links.length,2);assert.deepEqual(photoWrites,[]);
   await page.reload();await openPromiseView(page,'past');await t('Past (2)').waitFor();await page.getByTestId('proof-receipt-'+records[1].id).getByRole('button',{name:'View proof reference'}).tap();await t('Private account copy reference').waitFor();
   current=other;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),ses(other));await page.reload();await t('0 / 6 active promises').waitFor();assert.equal(await page.getByText('Document my demo',{exact:true}).count(),0);
   assert.deepEqual(errors,[]);assert.equal(links.length,2);console.log('Proof promise '+w+'px: actual creation, photo-and-note memory, explicit local/backup reference, no upload/reward, lost receipt recovery and account isolation PASS');
  }catch(e){await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
