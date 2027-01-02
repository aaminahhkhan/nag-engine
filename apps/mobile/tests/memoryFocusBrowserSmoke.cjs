const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs');
const url=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8765/';
const A='00000000-0000-4000-8000-000000000033',B='00000000-0000-4000-8000-000000000034';
const makeUser=id=>({id,aud:'authenticated',role:'authenticated',email:'memory-'+id.slice(-1)+'@example.invalid',
 app_metadata:{},user_metadata:{},created_at:'2026-12-09T00:00:00Z'});
const sessionFor=user=>({access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user});
const authKey='sb-lifequest-demo-auth-token';
const deviceKey=owner=>'@lifequest/planner-memory/v1/'+owner;
const first={id:'same',text:'Keep my evenings free',scope:'rest',kind:'preference',updatedAt:'2026-12-22T00:00:00.000Z',expiresOn:null,useInChat:false,plannerRestMinutes:20};
const privateNote={...first,id:'private',text:'Device-only preference'};
const remoteEdit={...first,text:'Keep mornings free',updatedAt:'2026-12-23T03:00:00.000Z'};
const remoteNew={...first,id:'shared-study',text:'Review arrays with X',scope:'study',useInChat:true,plannerRestMinutes:undefined};
async function check(browser,width,height){
 const ctx=await browser.newContext({viewport:{width,height},timezoneId:'Asia/Karachi',isMobile:true,hasTouch:true,reducedMotion:width===430?'reduce':'no-preference'});
 const page=await ctx.newPage();
 let user=makeUser(A),profileZone='Asia/Karachi';const calls=[],errors=[];
 const states=new Map([[A,{revision:0,enabled:false,notes:[]}],[B,{revision:0,enabled:false,notes:[]}]]);
 page.on('pageerror',e=>errors.push(e.message));
 try{
   await page.clock.install({time:new Date('2026-12-23T10:00:00+05:00')});
   await page.addInitScript(({authKey,session,first,privateNote,key})=>{
     if(location.hostname!=='127.0.0.1')return;
     if(!localStorage.getItem(authKey))localStorage.setItem(authKey,JSON.stringify(session));
     if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify([first,privateNote]));
   },{authKey,session:sessionFor(user),first,privateNote,key:deviceKey(A)});
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
     const u=new URL(route.request().url()),method=route.request().method();
     const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
     if(method==='OPTIONS')return route.fulfill({status:200,headers});
     let data=[];
     if(u.pathname==='/auth/v1/user')data=user;
     if(u.pathname.endsWith('/rest/v1/profiles'))data={display_name:'Nora',gender:'unset',timezone:profileZone,onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:2,quiet_hours_start:null,quiet_hours_end:null,nags_enabled:false};
     if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
     if(u.pathname.includes('/rpc/')){
       const name=u.pathname.split('/').at(-1);data={};
       if(name.startsWith('lifequest_memory_sync_')){
         const args=route.request().postDataJSON();
         assert.equal(args.expected_owner,user.id,'Every call is bound to the current signed-in owner');
         calls.push({name,...args});
         const cloud=states.get(user.id);
         if(name.endsWith('_read'))data=cloud;
         else {
           if(args.action!=='disable'&&args.reviewed_revision!==cloud.revision)
             return route.fulfill({json:{code:'P0001',message:'stale_review'},headers,status:400});
           const next={revision:cloud.revision+1,enabled:args.action!=='disable',
             notes:args.action==='replace'?args.selected_notes:[]};
           states.set(user.id,next);data={revision:next.revision,enabled:next.enabled};
         }
       }
     }
     await route.fulfill({json:data,headers,status:200});
   });
   const button=name=>page.getByRole('button',{name,exact:true});
   const panel=page.getByTestId('memory-cloud-sync');
   const cloudStatus=(n)=>panel.getByText('Sync enabled · '+n+' cloud notes',{exact:true});
   const writes=()=>calls.filter(c=>c.name.endsWith('_write'));
   const local=()=>page.evaluate(key=>{const v=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(v)?v:v.entries;},deviceKey(A));
   const shots=process.env.LIFEQUEST_QA_SHOTS;
   async function shot(name){if(shots){fs.mkdirSync(shots,{recursive:true});await page.screenshot({path:shots+'/'+name+'-'+width+'.png'});}}
   const noteCard=text=>page.getByTestId('saved-memory-note').filter({hasText:text});
   const noteField=page.getByRole('textbox',{name:'Memory note',exact:true});
   const editor=page.getByTestId('memory-note-editor');
   const leave=page.getByTestId('memory-leave-review');
   const snapshot=()=>page.evaluate(key=>localStorage.getItem(key),deviceKey(A));
   await page.goto(url+'#/memory');
   await noteCard(first.text).waitFor();assert.equal(calls.length,0);
   assert.equal(await page.getByTestId('memory-filters').count(),0);await button('Filter notes').tap();
   const tabs=page.getByRole('tablist',{name:'Memory categories'});
   for(const name of ['All','Study','Routine','Rest']){
    const tab=tabs.getByRole('tab',{name,exact:true}),rect=await tab.boundingBox();
    assert(rect&&rect.height>=44&&rect.width>=44&&rect.x>=0&&rect.x+rect.width<=width,'Accessible category '+name+' at '+width);
   }
   const initialActions=await Promise.all(['Add memory','Check cloud memory'].map(name=>button(name).boundingBox()));
   assert(initialActions.every(rect=>rect&&rect.height>=44));assert(Math.abs(initialActions[0].height-initialActions[1].height)<2,'Equal-height main actions');
   const intro=page.getByTestId('memory-library-intro'),paint=loc=>loc.evaluate(el=>({bg:getComputedStyle(el).backgroundColor,fg:getComputedStyle(el.firstElementChild||el).color}));
   assert.equal(await intro.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(220, 238, 230)');
   const startColors=await Promise.all(['Add memory','Check cloud memory'].map(n=>paint(button(n))));assert.deepEqual(startColors.map(t=>t.bg),['rgb(129, 63, 72)','rgb(224, 234, 241)']);
   const statColors=await Promise.all(['Saved notes','Enabled in chat'].map(n=>paint(intro.getByText(n,{exact:true}).locator('..'))));assert.deepEqual(statColors.map(t=>t.bg),['rgb(233, 225, 239)','rgb(220, 235, 220)']);
   const privateBadge=noteCard(privateNote.text).getByText('Not used in chat',{exact:true});assert.equal(await privateBadge.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(233, 225, 239)');
   const availability=page.getByRole('tablist',{name:'Memory availability'});
   const avail=name=>availability.getByRole('tab',{name,exact:true});
   for(const name of ['Any','Chat enabled','Chat disabled','Expired']){
     const r=await avail(name).boundingBox();assert(r&&r.height>=44&&r.width>=44&&r.x>=0&&r.x+r.width<=width,'Status filter touch target '+name);
   }
   const rest=page.getByTestId('memory-active-rest');
   await rest.getByText('20 min',{exact:true}).waitFor();
   await noteCard(first.text).getByText('Active planner rest · 20 min',{exact:true}).waitFor();
   await noteCard(privateNote.text).getByText('Older rest setting · 20 min',{exact:true}).waitFor();
   assert.equal(await rest.getByText(/independent of chat consent/i).count(),1);
   await avail('Chat enabled').tap();await page.getByText('No notes match this view.').waitFor();
   await avail('Chat disabled').tap();await page.getByText('Showing 2 of 2 notes').waitFor();
   await tabs.getByRole('tab',{name:'Study',exact:true}).tap();await page.getByText('Showing 0 of 2 notes').waitFor();
   await button('Clear filters').tap();await page.getByText('Showing 2 of 2 notes').waitFor();
   assert.equal(await avail('Any').getAttribute('aria-selected'),'true');
   await button('Hide filters').tap();assert.equal(await page.getByTestId('memory-filters').count(),0);
   await intro.getByText('What X remembers',{exact:true}).scrollIntoViewIfNeeded();await shot('device-library');
   await button('Filter notes').tap();
   await tabs.getByRole('tab',{name:'Study',exact:true}).tap();await page.getByText('No notes match this view.').waitFor();
   if(width===430){
    const study=tabs.getByRole('tab',{name:'Study',exact:true});
    await study.focus();await study.press('ArrowRight');await tabs.getByRole('tab',{name:'Routine',exact:true,selected:true}).waitFor();
    await study.press('Home');await tabs.getByRole('tab',{name:'All',exact:true,selected:true}).waitFor();
   }else await tabs.getByRole('tab',{name:'All',exact:true}).tap();
   const search=page.getByRole('textbox',{name:'Search saved notes'});
   // Simulate the next independent focus immediately after a keyboard tab
   // command. An older queued focus must never steal the active search field.
   await tabs.getByRole('tab',{name:'Study',exact:true}).tap();
   await tabs.getByRole('tab',{name:'Study',exact:true}).evaluate(el=>{
     el.focus();el.dispatchEvent(new KeyboardEvent('keydown',{key:'Home',bubbles:true,cancelable:true}));
     document.querySelector('input[aria-label="Search saved notes"]').focus();
   });
   await tabs.getByRole('tab',{name:'All',exact:true,selected:true}).waitFor();
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   assert.equal(await search.evaluate(el=>document.activeElement===el),true,'Independent search focus must survive tab selection');
   await search.fill('device-only');await noteCard(privateNote.text).waitFor();assert.equal(await page.getByTestId('saved-memory-note').count(),1);
   await search.fill('');await noteCard(first.text).waitFor();
   // One editor only; neither the notes list nor cloud entry remains in the way.
   // A newly saved note must not disappear behind an incompatible status.
   await avail('Chat enabled').tap();
   await button('Add memory').tap();await editor.waitFor();
   assert.equal(await page.getByTestId('saved-memory-note').count(),0);
   assert.equal(await button('Check cloud memory').count(),0);
   await noteField.fill('A private note about tomorrow');
   await button('Temporary').tap();
   await page.getByRole('textbox',{name:'Expires on'}).fill('bad-date');
   const initial=await snapshot();
   await button('Save memory').tap();await page.getByText(/Temporary notes need an expiry date/).waitFor();assert.equal(await snapshot(),initial);
   await button('Preference').tap();
   await shot('device-edit');
   // Browser navigation cannot silently lose an unsaved private note.
   if(width===390){
    await page.evaluate(()=>{location.hash='#/agenda';});
    await leave.waitFor();assert.equal(new URL(page.url()).hash,'#/memory');
   }else {await button('Chat').tap();await leave.waitFor();}
   await button('Keep editing').tap();await editor.waitFor();
   assert.equal(await noteField.inputValue(),'A private note about tomorrow');assert.equal(await snapshot(),initial);
   await button('Save memory').tap();await noteCard('A private note about tomorrow').waitFor();
   assert.equal(await avail('Any').getAttribute('aria-selected'),'true');
   assert.equal((await local()).filter(n=>n.text==='A private note about tomorrow').length,1);assert.equal(calls.length,0);
   const saved=await snapshot();
   // Repeating the same note is a true duplicate, not a new stored entry.
   await button('Add memory').tap();await noteField.fill('A private note about tomorrow');await button('Save memory').tap();
   await page.getByText('This exact memory is already saved.').waitFor();assert.equal(await snapshot(),saved);
   await noteCard(privateNote.text).getByRole('button',{name:'Edit memory'}).tap();await noteField.fill('Stale local draft');
   let peer;
   if(width===390){
    // Two real application tabs: the peer writes via its own editor.
    peer=await ctx.newPage();await peer.goto(url+'#/memory');await peer.getByTestId('saved-memory-note').filter({hasText:privateNote.text}).getByRole('button',{name:'Edit memory'}).tap();
    await peer.getByRole('textbox',{name:'Memory note'}).fill('New peer note');await peer.getByRole('button',{name:'Save memory',exact:true}).tap();
    await peer.getByTestId('saved-memory-note').filter({hasText:'New peer note'}).waitFor();
   }else{
    const original=JSON.parse(await snapshot());original.entries=original.entries.map(n=>n.id===privateNote.id?{...n,text:'New peer note',updatedAt:'2026-12-23T08:00:00Z'}:n);
    await page.evaluate(({key,original})=>localStorage.setItem(key,JSON.stringify(original)),{key:deviceKey(A),original});
    await button('Save memory').tap();
   }
   await page.getByText(/Saved memory changed in another window/).waitFor();
   const peerBytes=await snapshot();assert.equal(await noteField.inputValue(),'Stale local draft');
   await button('Reload saved memory').tap();await page.getByText(/The original saved note changed or was removed/).waitFor();
   assert.equal(await button('Save memory').isEnabled(),false);assert.equal(await snapshot(),peerBytes);
   await button('Cancel').tap();await button('Keep editing').tap();assert.equal(await noteField.inputValue(),'Stale local draft');
   await button('Cancel').tap();await button('Discard draft and continue').tap();await noteCard('New peer note').waitFor();
   if(peer)await peer.close();
   // Stale delete is also not allowed to remove a newer version.
   await noteCard('New peer note').getByRole('button',{name:'Forget memory'}).tap();await page.getByTestId('memory-forget-review').waitFor();
   const updated=JSON.parse(await snapshot());updated.entries=updated.entries.map(n=>n.id===privateNote.id?{...n,text:'Newer note before deletion'}:n);
   await page.evaluate(({key,updated})=>localStorage.setItem(key,JSON.stringify(updated)),{key:deviceKey(A),updated});
   await button('Confirm forget').tap();await page.getByText(/Saved memory changed in another window/).waitFor();
   await button('Reload saved memory').tap();await page.getByText('This note changed. Choose its current version before removing it.').waitFor();
   assert.equal(await button('Confirm forget').isEnabled(),false);assert.deepEqual(await local(),updated.entries);
   await button('Keep memory').tap();await noteCard('Newer note before deletion').waitFor();
   // Actual cloud page, never alongside local list and editor. Leaving a review
   // keeps exact explicit choices until the owner discards them.
   await button('Check cloud memory').tap();await panel.getByText('Sync off · no cloud notes',{exact:true}).waitFor();
   await shot('cloud-off');assert.equal(await page.getByTestId('saved-memory-note').count(),0);
   await button('Enable private sync').tap();await button('Confirm enable sync').tap();await cloudStatus(0).waitFor();
   await button('Manage cloud copies').tap();
   await panel.getByText(first.text,{exact:true}).locator('..').getByRole('button',{name:'Share device note',exact:true}).tap();
   await button('Review cloud changes').tap();await button('Close cloud memory').tap();await page.getByTestId('memory-cloud-leave').waitFor();
   assert.equal(writes().length,1);await button('Keep selection').tap();
   await panel.getByText(first.text,{exact:true}).waitFor();assert.equal(writes().length,1);
   const cloudDock=page.getByTestId('memory-cloud-actions');
   for(const name of ['Confirm cloud changes','Cancel cloud review']){
    const rect=await cloudDock.getByRole('button',{name,exact:true}).boundingBox();
    assert(rect&&rect.height>=44&&rect.y+rect.height<=height&&rect.x+rect.width<=width,'Cloud review controls remain in viewport');
   }
   await shot('cloud-review');await button('Close cloud memory').tap();await button('Discard cloud selection and continue').tap();
   await noteCard(first.text).waitFor();assert.equal(writes().length,1);
   // A remote note is explicitly imported. A no-op save must not detach it.
   const incoming={...remoteNew,updatedAt:'2026-12-23T09:00:00Z'};
   states.set(A,{enabled:true,revision:states.get(A).revision+1,notes:[incoming]});
   await button('Check cloud memory').tap();await cloudStatus(1).waitFor();
   await button('Copy notes to this device').tap();await button('Copy cloud note').tap();
   await button('Review device copies').tap();await button('Confirm device copies').tap();
   await panel.getByText(/Selected copies saved on this device/).waitFor();
   await button('Close cloud memory').tap();await noteCard(incoming.text).waitFor();
   const imported=await snapshot();assert.deepEqual(JSON.parse(imported).managedIds,[incoming.id]);
   await noteCard(incoming.text).getByRole('button',{name:'Edit memory'}).tap();
   await button('Save memory').tap();await page.getByText('No changes to save.').waitFor();assert.equal(await snapshot(),imported);
   // Regression proven in the previous app: revocation during edit recreated the
   // removed note with chat consent. Preserve the draft but do not revive this ID.
   await noteCard(incoming.text).getByRole('button',{name:'Edit memory'}).tap();
   await noteField.fill('Unsaved imported note edit');
   states.set(A,{enabled:false,revision:states.get(A).revision+1,notes:[]});
   await page.evaluate(()=>window.dispatchEvent(new Event('online')));
   await page.getByText(/Cloud change: 1 imported copy was removed/).waitFor();
   await page.getByText(/The original saved note changed or was removed/).waitFor();
   assert.equal(await button('Save memory').isEnabled(),false);assert.equal(await noteField.inputValue(),'Unsaved imported note edit');
   assert.equal((await local()).some(n=>n.id===incoming.id),false);
   await shot('revoked-draft');
   await button('Cancel').tap();await button('Discard draft and continue').tap();
   assert.equal(await noteCard(incoming.text).count(),0);
   assert.equal((await local()).some(n=>n.id===incoming.id),false);assert.equal(writes().length,1);
   // Expired notes are retained as history; malformed duplicates do not become
   // chat/rest context and are not overwritten on a failed decode.
   const healthy=JSON.parse(await snapshot());
   const expired={...first,id:'expired',kind:'temporary',expiresOn:'2026-12-21',text:'Expired rest note',useInChat:true};
   healthy.entries.push(expired);
   await page.evaluate(({key,healthy})=>localStorage.setItem(key,JSON.stringify(healthy)),{key:deviceKey(A),healthy});
   await page.reload();await noteCard(expired.text).waitFor();await noteCard(expired.text).getByText('Expired · Not used in chat',{exact:true}).waitFor();
   await button('Filter notes').tap();await avail('Expired').tap();await page.getByText('Showing 1 of '+healthy.entries.length+' notes').waitFor();await noteCard(expired.text).getByText('Expired after 2026-12-21').waitFor();
   assert.equal(await page.getByTestId('saved-memory-note').count(),1);
   await button('Hide filters').tap();assert.equal(await noteCard(expired.text).count(),1);
   await noteCard(expired.text).scrollIntoViewIfNeeded();await shot('device-expired');await button('Filter notes').tap();
   await avail('Chat enabled').tap();await page.getByText('No notes match this view.').waitFor();
   await button('Clear filters').tap();await noteCard(expired.text).waitFor();
   const damaged={...healthy,entries:[...healthy.entries,{...expired,text:'Duplicate ID must not become active'}]};
   await page.evaluate(({key,damaged})=>localStorage.setItem(key,JSON.stringify(damaged)),{key:deviceKey(A),damaged});
   await page.reload();await page.getByText('Memory could not load. No data was replaced.').waitFor();
   assert.equal(await button('Add memory').count(),0);assert.deepEqual(JSON.parse(await snapshot()),damaged);
   await page.evaluate(({key,healthy})=>localStorage.setItem(key,JSON.stringify(healthy)),{key:deviceKey(A),healthy});
   await button('Reload saved memory').tap();await noteCard(expired.text).waitFor();assert.deepEqual(JSON.parse(await snapshot()),healthy);
   // An expired consented note is neither offered for upload nor recalled by X.
   states.set(A,{enabled:true,revision:states.get(A).revision+1,notes:[]});
   await button('Check cloud memory').tap();await cloudStatus(0).waitFor();await button('Manage cloud copies').tap();
   assert.equal(await panel.getByText(expired.text,{exact:true}).locator('..').getByRole('button',{name:'Share device note',exact:true}).isEnabled(),false);
   await button('Cancel selection').tap();await button('Close cloud memory').tap();
   await button('Chat').tap();
   const composer=page.getByRole('textbox',{name:'Message X',exact:true});
   await composer.fill('What do you remember about my rest?');await button('Send message').tap();
   await page.getByText('No current notes are enabled for chat in that selection.',{exact:true}).waitFor();
   assert.equal(await page.getByText('From your saved notes: '+expired.text,{exact:true}).count(),0);assert.equal(writes().length,1);
   if(width===390){
     // Baseline d3d8978: a temporary note was actually written already expired
     // after the profile day changed while waiting on the owner Web Lock.
     await page.goto(url+'#/memory');await noteCard(expired.text).waitFor();
     // A same-date profile timezone change must also refuse a pending write.
     await button('Add memory').tap();await noteField.fill('Review this calendar first');await button('Temporary').tap();
     await page.getByRole('textbox',{name:'Expires on'}).fill('2026-12-23');
     const priorZoneBytes=await snapshot();
     await page.evaluate(k=>new Promise(resolve=>{navigator.locks.request('lifequest:'+k,()=>new Promise(release=>{window.__releaseZoneLock=release;resolve(true);}));}),deviceKey(A));
     await button('Save memory').tap();await page.getByRole('button',{name:'Save memory',disabled:true}).waitFor();
     profileZone='UTC';
     // The normal browser peer-sync event initiates a canonical profile read;
     // simply advancing a clock does not fetch same-day server profile changes.
     const calendarPeer=await ctx.newPage(),peerURL=url+'memory-calendar-peer.html';
     await calendarPeer.route(peerURL,route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Fictional profile refresh</title>'}));
     await calendarPeer.goto(peerURL);await calendarPeer.evaluate(()=>localStorage.setItem('lifequest_dev_sync_ts',String(Math.random())));await calendarPeer.close();
     await editor.getByText(/Profile day: 2026-12-23 · UTC/).waitFor();
     await page.evaluate(()=>window.__releaseZoneLock());
     await page.getByText('Your profile day or timezone changed. Review your note again. Nothing was saved.',{exact:true}).waitFor();
     assert.equal(await snapshot(),priorZoneBytes);assert.equal(await noteField.inputValue(),'Review this calendar first');
     await button('Cancel').tap();await button('Discard draft and continue').tap();
     profileZone='Asia/Karachi';await page.reload();await noteCard(expired.text).waitFor();
     await page.clock.setSystemTime(new Date('2026-12-23T23:59:30+05:00'));
     await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
     await button('Add memory').tap();await noteField.fill('Only for this profile day');
     await button('Temporary').tap();const expiry=page.getByRole('textbox',{name:'Expires on'});
     await expiry.fill('2026-12-23');
     const before=await snapshot();
     await page.evaluate(k=>new Promise(resolve=>{navigator.locks.request('lifequest:'+k,()=>new Promise(release=>{window.__releaseMemoryLock=release;resolve(true);}));}),deviceKey(A));
     await button('Save memory').tap();await page.getByRole('button',{name:'Save memory',disabled:true}).waitFor();
     await page.clock.fastForward(61000);
     await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
     await editor.getByText(/Profile day: 2026-12-24/).waitFor();
     await page.evaluate(()=>window.__releaseMemoryLock());
     await page.getByText('Your profile day or timezone changed. Review your note again. Nothing was saved.',{exact:true}).waitFor();
     assert.equal(await snapshot(),before);assert.equal(await noteField.inputValue(),'Only for this profile day');
     await page.getByText('Your profile day or time zone changed. Cancel and reopen this note review. Nothing was saved.',{exact:true}).waitFor();
     assert.equal(await button('Save memory').isEnabled(),false);assert.equal(await snapshot(),before);
     await button('Cancel').tap();await button('Discard draft and continue').tap();assert.equal(await snapshot(),before);
     await button('Add memory').tap();await noteField.fill('Only for this profile day');await button('Temporary').tap();await expiry.fill('2026-12-23');
     await button('Save memory').tap();await page.getByText(/Temporary notes need an expiry date/).waitFor();assert.equal(await snapshot(),before);
     await expiry.fill('2026-12-24');await button('Save memory').tap();await noteCard('Only for this profile day').waitFor();
     assert.equal((await local()).filter(n=>n.text==='Only for this profile day').length,1);
     assert.equal((await local()).find(n=>n.text==='Only for this profile day').expiresOn,'2026-12-24');
     // A cloud replacement reviewed on the previous day must not send the
     // now-expired selection or erase another cloud note.
     await page.clock.setSystemTime(new Date('2026-12-24T23:59:30+05:00'));
     await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
     await button('Check cloud memory').tap();await cloudStatus(0).waitFor();
     await button('Manage cloud copies').tap();
     await panel.getByText('Only for this profile day',{exact:true}).locator('..').getByRole('button',{name:'Share device note',exact:true}).tap();
     await button('Review cloud changes').tap();await panel.getByText('Review exact cloud selection',{exact:true}).waitFor();
     const beforeCloud=writes().length,bytesBeforeCloud=await snapshot();
     await page.clock.fastForward(61000);await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
     await panel.getByText(/Expired · Not used in chat.*Until 2026-12-24/).waitFor();
     await button('Confirm cloud changes').tap();
     await panel.getByText('Your profile calendar changed. Refresh cloud status and select the notes again.',{exact:true}).waitFor();
     assert.equal(writes().length,beforeCloud);assert.equal(await snapshot(),bytesBeforeCloud);

   }
   assert.deepEqual(errors,[]);
   console.log(width+'px focused memory: real editor, validation/duplicate, draft navigation, stale edit/delete, cloud review, no-op, revoked note refusal, status filters, active rest and guarded rollover PASS');
 }finally{await ctx.close();}
}
(async()=>{const b=await chromium.launch();try{for(const [w,h] of [[320,640],[390,844],[430,932]])await check(b,w,h);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
