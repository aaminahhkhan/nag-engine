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
 const ctx=await browser.newContext({viewport:{width,height},timezoneId:'Asia/Karachi',isMobile:true,hasTouch:true});
 const page=await ctx.newPage();
 let user=makeUser(A);const calls=[],errors=[];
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
     if(u.pathname.endsWith('/rest/v1/profiles'))data={display_name:'Nora',gender:'unset',timezone:'Asia/Karachi',onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:2,quiet_hours_start:null,quiet_hours_end:null,nags_enabled:false};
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
   await page.goto(url+'#/memory');
   await page.getByText(first.text,{exact:true}).waitFor();
   assert.equal(calls.length,0,'Opening memory must not access cloud data');
   await button('Check cloud memory').tap();
   await panel.getByText('Sync off · no cloud notes',{exact:true}).waitFor();
   await button('Enable private sync').tap();
   assert.equal(writes().length,0,'Enable must be confirmed');
   await button('Confirm enable sync').tap();
   await cloudStatus(0).waitFor();
   assert.equal(writes().length,1);
   assert.deepEqual(states.get(A).notes,[]);
   await button('Manage cloud copies').tap();
   const deviceRows=panel.getByText('DEVICE NOTE',{exact:true});
   assert.equal(await deviceRows.count(),2);
   await panel.getByText(first.text,{exact:true}).locator('..').getByRole('button',{name:'Share device note',exact:true}).tap();
   await button('Review cloud changes').tap();
   await button('Cancel cloud review').tap();
   assert.equal(writes().length,1,'Canceling review never writes');
   await button('Review cloud changes').tap();
   await button('Confirm cloud changes').tap();
   await cloudStatus(1).waitFor();
   assert.deepEqual(states.get(A).notes.map(n=>n.id),['same']);
   assert.equal(states.get(A).notes[0].useInChat,false,'Sharing to cloud does not grant chat consent');
   assert.deepEqual(await local(),[first,privateNote]);

   // Another device updates while the review is open.
   await button('Manage cloud copies').tap();
   await button('Review cloud changes').tap();
   const changed={revision:states.get(A).revision+1,enabled:true,notes:[remoteEdit,remoteNew,privateNote]};
   states.set(A,changed);
   await button('Confirm cloud changes').tap();
   await panel.getByText(/Another device changed these notes/).waitFor();
   assert.deepEqual(states.get(A),changed,'Stale review cannot erase the other device’s edits');
   await button('Refresh cloud status').tap();await cloudStatus(3).waitFor();
   await button('Copy notes to this device').tap();
   await button('Replace device note').tap();
   await panel.getByText(remoteNew.text,{exact:true}).locator('..').getByRole('button',{name:'Copy cloud note',exact:true}).tap();
   await panel.getByText(privateNote.text,{exact:true}).locator('..').getByRole('button',{name:'Copy cloud note',exact:true}).tap();
   await button('Review device copies').tap();
   assert.deepEqual(await local(),[first,privateNote],'Review must not change the device');
   if(process.env.LIFEQUEST_QA_SHOTS){
     fs.mkdirSync(process.env.LIFEQUEST_QA_SHOTS,{recursive:true});
     await button('Confirm device copies').scrollIntoViewIfNeeded();
     await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/memory-sync-'+width+'.png'});
   }
   // Another device changes the revision during the import review.
   states.set(A,{...changed,revision:changed.revision+1});
   await button('Confirm device copies').tap();
   await panel.getByText(/Cloud notes changed/).waitFor();
   assert.deepEqual(await local(),[first,privateNote]);
   await button('Copy notes to this device').tap();
   await button('Replace device note').tap();
   await panel.getByText(remoteNew.text,{exact:true}).locator('..').getByRole('button',{name:'Copy cloud note',exact:true}).tap();
   await panel.getByText(privateNote.text,{exact:true}).locator('..').getByRole('button',{name:'Copy cloud note',exact:true}).tap();
   await button('Review device copies').tap();
   if(width===390){
     await page.evaluate(key=>{
       const write=Storage.prototype.setItem;
       Storage.prototype.setItem=function(k,v){
         if(k===key){Storage.prototype.setItem=write;throw new DOMException('QA quota','QuotaExceededError');}
         return write.call(this,k,v);
       };
     },deviceKey(A));
     await button('Confirm device copies').tap();
     await panel.getByText(/Could not save the copies/).waitFor();
     assert.deepEqual(await local(),[first,privateNote]);
   }
   await button('Confirm device copies').tap();
   await panel.getByText(/Selected copies saved on this device/).waitFor();
   assert.deepEqual(await local(),[remoteEdit,privateNote,JSON.parse(JSON.stringify(remoteNew))]);
   assert.equal(await page.getByText(/Imported cloud copy/).count(),2);
   // Explicit local edit detaches a copied note. A remote revoke and reconnect
   // remove only the still-managed copy, not device-authored work.
   await button('Close cloud memory').tap();
   await page.getByText(remoteNew.text,{exact:true}).locator('..').getByRole('button',{name:'Edit memory',exact:true}).tap();
   await page.getByRole('textbox',{name:'Memory note'}).fill('My own revised study note');
   await button('Save memory').tap();
   await page.getByText('My own revised study note',{exact:true}).waitFor();
   states.set(A,{revision:states.get(A).revision+1,enabled:false,notes:[]});
   await page.evaluate(()=>window.dispatchEvent(new Event('online')));
   await page.getByText(/Cloud change: 1 imported copy was removed/).waitFor();
   assert.deepEqual((await local()).map(n=>n.id),['private','shared-study']);
   assert.equal((await local()).find(n=>n.id==='shared-study').text,'My own revised study note');
   await button('Check cloud memory').tap();
   await panel.getByText('Sync off · no cloud notes',{exact:true}).waitFor();
   await button('Enable private sync').tap();
   await button('Confirm enable sync').tap();
   await cloudStatus(0).waitFor();
   await button('Manage cloud copies').tap();
   await panel.getByText(privateNote.text,{exact:true}).locator('..').getByRole('button',{name:'Share device note',exact:true}).tap();
   await button('Review cloud changes').tap();await button('Confirm cloud changes').tap();await cloudStatus(1).waitFor();
   await button('Disable and erase cloud memory').tap();
   await button('Confirm erase cloud notes').tap();
   await panel.getByText('Sync off · no cloud notes',{exact:true}).waitFor();
   assert.equal(states.get(A).enabled,false);assert.deepEqual(states.get(A).notes,[]);
   assert.equal((await local()).length,2,'Revocation preserves independent device notes');
   if(width===390){
     user=makeUser(B);
     await page.evaluate(({key,session})=>localStorage.setItem(key,JSON.stringify(session)),{key:authKey,session:sessionFor(user)});
     await page.reload();
     await button('Check cloud memory').tap();
     await panel.getByText('Sync off · no cloud notes',{exact:true}).waitFor();
     assert.equal(await page.getByText(privateNote.text,{exact:true}).count(),0,'Another account may not see device notes');
     assert.deepEqual(states.get(B),{revision:0,enabled:false,notes:[]});
   }
   assert.deepEqual(errors,[]);
   console.log(width+' px: no automatic cloud access, explicit sharing, stale review protection, reviewed imports, revocation, account isolation');
 }finally{await ctx.close();}
}
(async()=>{const b=await chromium.launch();try{for(const [w,h] of [[320,640],[390,844],[430,900]])await check(b,w,h);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
