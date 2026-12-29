const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-paired-folder';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,now=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);
const label='Chosen private paired folder',title='Paired coursework exam',filename=title+' notes.txt',other='Private extra notes.txt',content='PRIVATE ORIGINAL BYTES NEVER READ';assert(Number.isFinite(+now));
fs.mkdirSync(out,{recursive:true});
const date=n=>new Date(+now+n*86400000).toISOString().slice(0,10);
(async()=>{const browser=await chromium.launch({headless:true}),contexts=[],requests=[],errors=[],external=[];
 let lostPublish=w===320,corruptReceive=false,deletionOwner=null;
 try{
  async function context(desktop=false){
   const ctx=await browser.newContext({viewport:desktop?{width:1100,height:850}:{width:w,height:h},isMobile:!desktop,hasTouch:!desktop,timezoneId:'UTC',reducedMotion:w===430?'reduce':'no-preference'});contexts.push(ctx);
   if(desktop)await ctx.addInitScript(({label})=>{
    window._folderCounters={picker:0,permission:0,entries:0,files:0};window._folderDeny=false;
    window.showDirectoryPicker=async options=>{if(options.mode!=='read')throw Error('Unexpected writable permission');window._folderCounters.picker++;return (await navigator.storage.getDirectory()).getDirectoryHandle(label);};
    Object.defineProperty(FileSystemHandle.prototype,'requestPermission',{configurable:true,value:async function(options){if(options.mode!=='read')throw Error('Unexpected write request');window._folderCounters.permission++;return window._folderDeny?'denied':'granted';}});
    const values=FileSystemDirectoryHandle.prototype.values,read=FileSystemFileHandle.prototype.getFile;
    FileSystemDirectoryHandle.prototype.values=function(){window._folderCounters.entries++;return values.call(this);};
    FileSystemFileHandle.prototype.getFile=async function(){window._folderCounters.files++;return read.call(this);};
    for(const n of ['arrayBuffer','text','stream','slice'])Object.defineProperty(File.prototype,n,{value(){throw Error('Original file bytes accessed');},configurable:true});
    Object.defineProperty(File.prototype,'webkitRelativePath',{get(){throw Error('Private path accessed');},configurable:true});
   },{label});
   await ctx.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin===new URL(site).origin)return route.continue();
    if(url.origin!==fixture){external.push(url.origin);return route.abort();}
    if(req.method()==='POST'){
     requests.push([url.pathname,req.postData()]);
     if(url.pathname.endsWith('/rpc/lifequest_folder_peer')){
      const body=req.postDataJSON();
      if(lostPublish&&body.operation==='publish'){lostPublish=false;const result=await route.fetch();assert.equal((await result.json()).status,'published');return route.abort();}
      if(corruptReceive&&body.operation==='receive'){corruptReceive=false;const result=await route.fetch(),r=await result.json();assert.equal(r.status,'received');const bytes=Buffer.from(r.sealed,'base64');bytes[bytes.length-1]^=1;return route.fulfill({response:result,json:{...r,sealed:bytes.toString('base64')}});}
     }
     if(url.pathname==='/functions/v1/delete-account'){
      const args=req.postDataJSON();assert.equal(args.expected_owner,deletionOwner);assert.equal(args.confirmation,'DELETE');assert.equal(args.password,'fixturepass123');return route.fulfill({status:200,json:{deleted:true,deleted_owner:deletionOwner},headers:{'access-control-allow-origin':'*'}});
     }
    }
    return route.continue();
   });
   return ctx;
  }
  async function pageIn(ctx,email,name,signIn=true){
   const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:now});
   const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true});
   await page.goto(site);if(signIn){await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').click();}await t(name).waitFor();
   const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner;
   const cards=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key);
   const cmd=async text=>{await f('Message X').fill(text);await b('Send message').click();};
   const folderTools=async()=>{await page.goto(site+'#/cards');await page.reload();await b('Check project files').click();};
   const pairPanel=async()=>{await folderTools();await b('Pair computer and another device').click();await heading('Paired computer folder').waitFor();};
   const readPeer=()=>page.evaluate(owner=>new Promise((resolve,reject)=>{
    const q=indexedDB.open('lifequest-private-folder-peer-v1',1);
    q.onupgradeneeded=()=>q.result.createObjectStore('peers',{keyPath:'owner'});q.onerror=()=>reject(q.error);q.onsuccess=()=>{const db=q.result,tx=db.transaction('peers','readonly'),r=tx.objectStore('peers').get(owner);r.onsuccess=()=>{const v=r.result;resolve(v?{owner:v.owner,role:v.role,pairId:v.pairId,scopeId:v.scopeId,deviceId:v.deviceId,lastReceived:v.lastReceived,retired:v.retired===true,keyExtractable:v.key?.extractable,proofExtractable:v.proofKey?.extractable}:null);};tx.oncomplete=()=>db.close();};
   }),owner);
   return {page,b,f,t,heading,owner,cards,cmd,folderTools,pairPanel,readPeer};
  }
  const desktop=await context(true),phone=await context(false);
  const send=await pageIn(desktop,'agenda@example.invalid','Agenda Birch'),recv=await pageIn(phone,'agenda@example.invalid','Agenda Birch');assert.equal(send.owner,recv.owner);
  await send.page.evaluate(async({label,filename,other,content})=>{const root=await navigator.storage.getDirectory(),folder=await root.getDirectoryHandle(label,{create:true}),nested=await folder.getDirectoryHandle('hidden directory',{create:true});for(const [dir,name] of [[folder,filename],[nested,other]]){const file=await dir.getFileHandle(name,{create:true}),writer=await file.createWritable();await writer.write(content);await writer.close();}},{label,filename,other,content});
  await send.folderTools();await send.b('Send once between devices').click();await send.b('Use a remembered computer folder').click();await send.b('Choose computer folder').click();await send.b('Remember this folder').click();await send.t('Folder remembered. Nothing has been checked or sent.').waitFor();
  await recv.b('Chat with X').click();await recv.cmd('I have '+title+' on '+date(5));await recv.heading('Review what’s on your plate').waitFor();await recv.b('Save selected cards').click();await recv.heading('Review what’s on your plate').waitFor({state:'hidden'});const initial=await recv.cards();assert.equal(initial.length,1);
  await send.pairPanel();await send.b('Pair this computer').click();await send.t(label).waitFor();await send.page.screenshot({path:out+'/exact-scope-'+w+'.png'});
  await send.b('Create device invitation').click();await send.f('Generated pairing invitation').waitFor();
  const raw=await send.f('Generated pairing invitation').inputValue(),secret=raw.replaceAll('-','');assert.match(secret,/^[0-9a-f]{64}$/);const sentCred=await send.readPeer();assert.equal(sentCred.role,'sender');assert.equal(sentCred.keyExtractable,false);assert.equal(sentCred.proofExtractable,false);
  const callLog=()=>requests.filter(([url])=>url.endsWith('/rpc/lifequest_folder_peer')).map(([,body])=>JSON.parse(body));
  const invite=callLog().find(x=>x.operation==='invite').request;
  const idBytes=crypto.createHash('sha256').update('lifequest-peer-id-v1:'+send.owner+':'+secret).digest().subarray(0,16);idBytes[6]=(idBytes[6]&15)|64;idBytes[8]=(idBytes[8]&63)|128;
  const id=idBytes.toString('hex'),pairId=id.slice(0,8)+'-'+id.slice(8,12)+'-'+id.slice(12,16)+'-'+id.slice(16,20)+'-'+id.slice(20);assert.equal(invite.pair_id,pairId);assert.equal(sentCred.pairId,pairId);
  const salt=Buffer.from('lifequest-peer-v1:'+send.owner+':'+pairId);
  const joinProof=Buffer.from(crypto.hkdfSync('sha256',Buffer.from(secret,'hex'),salt,Buffer.from('invitation-proof'),32)).toString('hex');
  const aesKey=Buffer.from(crypto.hkdfSync('sha256',Buffer.from(secret,'hex'),salt,Buffer.from('snapshot-aes-gcm'),32));
  assert.equal(invite.invite_hash,crypto.createHash('sha256').update(joinProof).digest('hex'));
  assert.equal(await send.b('Check paired folder').count(),0);assert.equal((await send.page.evaluate(()=>window._folderCounters)).files,0);
  if(w===390){
   const foreignCtx=await context(false),foreign=await pageIn(foreignCtx,'returning@example.invalid','Returning River');assert.notEqual(foreign.owner,send.owner);
   await foreign.b('Chat with X').click();await foreign.cmd('I have Foreign test exam on '+date(5));await foreign.heading('Review what’s on your plate').waitFor();await foreign.b('Save selected cards').click();await foreign.heading('Review what’s on your plate').waitFor({state:'hidden'});
   await foreign.pairPanel();await foreign.b('Pair a receiving browser').click();await foreign.f('Private pairing invitation').fill(raw);await foreign.b('Request paired connection').click();await foreign.page.getByText(/invitation is not available/).waitFor();assert.equal(await foreign.readPeer(),null);
  }
  await recv.pairPanel();await recv.b('Enter computer invitation').click();await recv.f('Private pairing invitation').fill('f'.repeat(64));await recv.b('Request paired connection').click();await recv.page.getByText(/invitation is not available/).waitFor();assert.equal(await recv.readPeer(),null);
  await recv.f('Private pairing invitation').fill(raw);await recv.b('Request paired connection').click();await recv.page.getByText(/Waiting for the computer/).waitFor();assert.equal(await recv.b('Open paired folder list').count(),0);
  const requested=await recv.readPeer();assert.equal(requested.role,'receiver');assert.equal(requested.pairId,pairId);assert.notEqual(requested.deviceId,sentCred.deviceId);assert.equal(requested.scopeId,sentCred.scopeId);assert.equal(requested.keyExtractable,false);
  await recv.t(requested.deviceId.slice(-8).toUpperCase()).waitFor();assert.equal(await recv.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await recv.page.screenshot({path:out+'/receiver-code-'+w+'.png'});
  await send.b('Refresh paired connection').click();await send.b('Approve receiving device').waitFor();await send.t(requested.deviceId.slice(-8).toUpperCase()).waitFor();await recv.t(requested.deviceId.slice(-8).toUpperCase()).waitFor();await send.page.screenshot({path:out+'/approve-'+w+'.png'});await send.b('Approve receiving device').click();await send.b('Check paired folder').waitFor();assert.equal((await send.page.evaluate(()=>window._folderCounters)).files,0);
  await recv.b('Refresh paired connection').click();await recv.page.getByText(/PAIRED ·/).waitFor();assert.equal(await recv.b('Open paired folder list').count(),0);
  await send.pairPanel();await send.b('Check paired folder').waitFor();await recv.pairPanel();await recv.page.getByText(/PAIRED ·/).waitFor();assert.deepEqual(await send.readPeer(),sentCred);assert.deepEqual(await recv.readPeer(),requested);assert.equal((await send.page.evaluate(()=>window._folderCounters)).files,0);
  await send.page.evaluate(()=>window._folderDeny=true);await send.b('Check paired folder').click();await send.t('Folder access was not granted. Nothing was checked.').waitFor();assert.equal((await send.page.evaluate(()=>window._folderCounters)).files,0);
  await send.page.evaluate(()=>window._folderDeny=false);await send.b('Check paired folder').click();await send.t(filename).waitFor();await send.t(other).waitFor();await send.page.screenshot({path:out+'/review-'+w+'.png'});
  assert.equal(callLog().filter(x=>x.operation==='publish').length,0);
  await send.b('Send encrypted paired list').click();
  if(w===320){await send.page.getByText(/request was not confirmed/).waitFor();await send.b('Refresh paired connection').click();await send.b('Retry exact encrypted list').click();await send.t('The exact encrypted list was already sent.').waitFor();assert.equal(callLog().filter(x=>x.operation==='publish').length,1);}
  else await send.page.getByText(/Encrypted list sent/).waitFor();
  const first=callLog().find(x=>x.operation==='publish').request;assert.equal(first.sequence,1);
  const cipher=Buffer.from(first.sealed,'base64'),decrypt=crypto.createDecipheriv('aes-256-gcm',aesKey,cipher.subarray(0,12));
  decrypt.setAAD(Buffer.from('LifeQuest paired folder v1:'+send.owner+':'+pairId+':'+sentCred.scopeId+':'+first.message_id+':1'));decrypt.setAuthTag(cipher.subarray(-16));const decoded=JSON.parse(Buffer.concat([decrypt.update(cipher.subarray(12,-16)),decrypt.final()]));assert.deepEqual(decoded.files.map(x=>x.name).sort(),[filename,other].sort());
  await recv.page.clock.setSystemTime(new Date(decoded.capturedAt+2000));await recv.b('Refresh paired connection').click();const open=recv.b('Open paired folder list');await open.scrollIntoViewIfNeeded();const hit=await open.boundingBox();assert(hit&&hit.height>=44&&hit.width>=44&&hit.x>=0&&hit.x+hit.width<=w);await recv.page.screenshot({path:out+'/receiver-ready-'+w+'.png'});await open.click();await recv.heading('Review before saving').waitFor();assert.deepEqual(await recv.cards(),initial);
  await recv.page.getByRole('checkbox',{name:'Select '+filename+' for '+title,exact:true}).click();await recv.b('Save selected file clues').click();await recv.t('Saved 1 file clue. No card was marked complete.').waitFor();const saved=await recv.cards();assert.deepEqual(saved,[{...initial[0],fileEvidence:saved[0].fileEvidence}]);assert.equal(saved[0].fileEvidence.source,'transfer');assert.equal((await recv.readPeer()).lastReceived,1);
  // Repeated transfer without copying another invitation. Tampering must fail
  // closed on one test width; the actual server consumes the corrupted offer.
  await send.b('Refresh paired connection').click();await send.b('Check paired folder').click();await send.t(filename).waitFor();await send.b('Send encrypted paired list').click();await send.page.getByText(/Encrypted list sent/).waitFor();
  await recv.pairPanel();await recv.b('Open paired folder list').waitFor();corruptReceive=w===430;
  await recv.page.clock.setSystemTime(new Date(await send.page.evaluate(()=>Date.now())+2000));await recv.b('Open paired folder list').click();
  if(w===430){await recv.t('The list could not be opened safely. It has been consumed; ask for a fresh encrypted list.').waitFor();assert.deepEqual(await recv.cards(),saved);assert.equal((await recv.readPeer()).lastReceived,1);}
  else{await recv.heading('Review before saving').waitFor();await recv.b('Discard folder review').click();assert.deepEqual(await recv.cards(),saved);assert.equal((await recv.readPeer()).lastReceived,2);}
  await send.b('Refresh paired connection').click();await send.b('Check paired folder').click();await send.t(filename).waitFor();
  if(w===390){
   const peer=await pageIn(desktop,'agenda@example.invalid','Agenda Birch',false);await peer.folderTools();await peer.b('Send once between devices').click();await peer.b('Use a remembered computer folder').click();await peer.b('Forget remembered folder').click();await peer.b('Confirm forget folder').click();await peer.t('Folder forgotten. LifeQuest no longer holds its grant.').waitFor();
   const before=callLog().filter(x=>x.operation==='publish').length;await send.b('Send encrypted paired list').click();await send.t('The original folder connection changed. The prepared list was discarded without sending.').waitFor();assert.equal(callLog().filter(x=>x.operation==='publish').length,before);
  }else{await send.b('Send encrypted paired list').click();await send.page.getByText(/Encrypted list sent/).waitFor();}
  await recv.pairPanel();if(w!==390)await recv.b('Open paired folder list').waitFor();
  // A third signed-in browser, which has no cryptographic key, can revoke the
  // exact account connection from privacy management without seeing files.
  const thirdCtx=await context(false),third=await pageIn(thirdCtx,'agenda@example.invalid','Agenda Birch');
  await third.b('Settings').click();await third.b('Your data & privacy').click();await third.b('Privacy checkup').click();await third.b('Manage paired connection').click();await third.page.getByText(/Connection .* · paired/).waitFor();
  await third.b('Revoke paired connection').click();await third.b('Keep paired connection').click();await third.b('Revoke paired connection').click();await third.b('Confirm revoke paired connection').click();await third.t('Pairing revoked. Its pending encrypted list was erased.').waitFor();
  if(w!==390){await recv.b('Open paired folder list').click();await recv.t('That exact list is not available. Ask the computer to send a fresh list.').waitFor();}else await recv.b('Refresh paired connection').click();assert.deepEqual(await recv.cards(),saved);
  await send.b('Refresh paired connection').click();await send.b('Forget old local connection').waitFor();
  if(w===430){
   // The old local paired key must be deleted by the canonical confirmed
   // account-cleanup action even without separately forgetting it first.
   deletionOwner=send.owner;await send.page.goto(site);await send.page.reload();await send.b('Settings').click();await send.b('Your data & privacy').click();await send.b('Review account deletion').click();await send.page.getByLabel('Account password for deletion').fill('fixturepass123');await send.f('Type DELETE to confirm').fill('DELETE');await send.b('Permanently delete account').click();await send.f('Email').waitFor();await send.page.getByText(/Account deleted\. Its saved data/).waitFor();assert.equal((await send.readPeer()).retired,true);
  }else{await send.b('Forget old local connection').click();await send.b('Confirm forget old connection').click();await send.t('Old local connection removed.').waitFor();assert.equal(await send.readPeer(),null);}
  await recv.b('Forget old local connection').click();await recv.b('Confirm forget old connection').click();await recv.t('Old local connection removed.').waitFor();assert.equal(await recv.readPeer(),null);
  const network=JSON.stringify(requests);for(const forbidden of [label,filename,other,'hidden directory',content,secret,aesKey.toString('hex')])assert(!network.includes(forbidden),'Private file or encryption secret crossed the network');
  assert(!requests.some(([url])=>/\/rpc\/(complete_occurrence|award|purchase|adjust_trust|create_task|delete_task)/.test(url)));assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
  console.log(w+'px durable paired browser credentials, explicit two approvals, nonextractable keys/reload, two manual transfers, sender metadata only, exact third-device revoke'+(w===320?', lost publish receipt':w===430?', ciphertext tamper and confirmed deletion':', foreign account and forgotten folder refusal')+' PASS');
 }finally{for(const c of contexts)await c.close();await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
