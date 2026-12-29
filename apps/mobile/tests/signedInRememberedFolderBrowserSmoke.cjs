const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-remembered-folder';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,now=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),title='Remembered evidence exam',filename=title+' notes.txt',second='Private unrelated file.txt',label='Chosen private work',content='PRIVATE ORIGINAL BYTES NEVER READ';assert(Number.isFinite(+now));
fs.mkdirSync(out,{recursive:true});
const date=n=>new Date(+now+n*86400000).toISOString().slice(0,10);
(async()=>{const browser=await chromium.launch({headless:true});const contexts=[],requests=[],errors=[],external=[];let deletionOwner=null;
 try{
  async function setup(desktop=false){
   const ctx=await browser.newContext({viewport:desktop?{width:1100,height:850}:{width:w,height:h},isMobile:!desktop,hasTouch:!desktop,timezoneId:'UTC',reducedMotion:w===430?'reduce':'no-preference'});contexts.push(ctx);
   if(desktop)await ctx.addInitScript(({label})=>{
    // Real Chromium OPFS directory/file handles and structured clone. Replace
    // only the OS picker and permission decision with an explicit fixture; the
    // app's IndexedDB storage, enumeration, metadata, crypto and UI are real.
    window._folderCounters={picker:0,permission:0,entries:0,files:0};
    window._folderDeny=false;window._folderCancel=false;
    window.showDirectoryPicker=async options=>{
     if(options.mode!=='read')throw Error('Unexpected writable permission');
     window._folderCounters.picker++;if(window._folderCancel)throw new DOMException('cancel','AbortError');
     const root=await navigator.storage.getDirectory();return root.getDirectoryHandle(window._folderLabel||label,{create:false});
    };
    Object.defineProperty(FileSystemHandle.prototype,'requestPermission',{configurable:true,value:async function(options){
     if(options.mode!=='read')throw Error('Unexpected write request');
     window._folderCounters.permission++;return window._folderDeny?'denied':'granted';
    }});
    const values=FileSystemDirectoryHandle.prototype.values,read=FileSystemFileHandle.prototype.getFile;
    FileSystemDirectoryHandle.prototype.values=function(){window._folderCounters.entries++;return values.call(this);};
    FileSystemFileHandle.prototype.getFile=async function(){
     window._folderCounters.files++;
     if(window._holdFile){window._holdFile=false;await new Promise(resolve=>{window._releaseFile=resolve;});window._releaseFile=null;}
     return read.call(this);
    };
    for(const n of ['arrayBuffer','text','stream','slice'])Object.defineProperty(File.prototype,n,{value(){throw Error('Original file bytes accessed');},configurable:true});
    Object.defineProperty(File.prototype,'webkitRelativePath',{get(){throw Error('Private path accessed');},configurable:true});
   },{label});
   await ctx.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin===new URL(site).origin)return route.continue();
    if(url.origin!==fixture){external.push(url.origin);return route.abort();}
    if(req.method()==='POST'){
     requests.push([url.pathname,req.postData()]);
     if(url.pathname==='/functions/v1/delete-account'){
      const args=req.postDataJSON();assert.equal(args.expected_owner,deletionOwner);assert.equal(args.confirmation,'DELETE');assert.equal(args.password,'fixturepass123');
      return route.fulfill({status:200,json:{deleted:true,deleted_owner:deletionOwner},headers:{'access-control-allow-origin':'*'}});
     }
    }
    return route.continue();
   });
   return ctx;
  }
  async function pageIn(ctx,email,name,signIn=true){
   const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:now});
   const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true});
   await page.goto(site);
   if(signIn){await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').click();}
   await t(name).waitFor();
   const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner;
   const cards=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key);
   const command=async text=>{await f('Message X').fill(text);await b('Send message').click();};
   const dbRead=()=>page.evaluate(owner=>new Promise((resolve,reject)=>{
    const q=indexedDB.open('lifequest-private-folder-grants-v1',1);
    q.onupgradeneeded=()=>q.result.createObjectStore('grants',{keyPath:'owner'});
    q.onerror=()=>reject(q.error);q.onsuccess=()=>{const db=q.result,tx=db.transaction('grants','readonly'),r=tx.objectStore('grants').get(owner);r.onsuccess=()=>{const v=r.result;resolve(v?{owner:v.owner,label:v.label,revision:v.revision,retired:v.retired===true,kind:v.handle?.kind}:null);};tx.oncomplete=()=>db.close();};
   }),owner);
   const counts=()=>page.evaluate(()=>({...window._folderCounters}));
   const sender=async()=>{
    await page.goto(site+'#/cards');await page.reload();await b('Check project files').click();await b('Send once between devices').click();await heading('Send once to another device').waitFor();
    if(await page.getByRole('tab',{name:'Send list',exact:true}).count())await page.getByRole('tab',{name:'Send list',exact:true}).click();
    await b('Use a remembered computer folder').click();await heading('Remembered computer folder').waitFor();
   };
   return {page,b,f,t,heading,owner,cards,command,dbRead,counts,sender};
  }
  const desktop=await setup(true),mobile=await setup(false),send=await pageIn(desktop,'agenda@example.invalid','Agenda Birch'),recv=await pageIn(mobile,'agenda@example.invalid','Agenda Birch');
  assert.equal(send.owner,recv.owner);
  await send.page.evaluate(async({label,filename,second,content})=>{
   const root=await navigator.storage.getDirectory(),folder=await root.getDirectoryHandle(label,{create:true}),nested=await folder.getDirectoryHandle('hidden nested path',{create:true});
   for(const [dir,name] of [[folder,filename],[nested,second]]){const file=await dir.getFileHandle(name,{create:true}),writer=await file.createWritable();await writer.write(content);await writer.close();}
  },{label,filename,second,content});
  await recv.b('Chat with X').click();await recv.command('I have '+title+' on '+date(5));await recv.heading('Review what’s on your plate').waitFor();await recv.b('Save selected cards').click();await recv.heading('Review what’s on your plate').waitFor({state:'hidden'});await recv.command('Check my project files');await recv.b('Send once between devices').click();await recv.heading('Send once to another device').waitFor();
  const original=await recv.cards();assert.equal(original.length,1);assert.deepEqual(await send.cards(),[]);
  await send.sender();await send.t('No folder remembered.').waitFor();
  await send.page.evaluate(()=>window._folderCancel=true);await send.b('Choose computer folder').click();await send.t('Folder selection cancelled. Nothing was changed.').waitFor();
  await send.page.evaluate(()=>window._folderCancel=false);await send.b('Choose computer folder').click();await send.b('Remember this folder').waitFor();
  assert.equal(await send.dbRead(),null);assert.equal((await send.counts()).files,0);await send.b('Cancel folder connection').click();await send.t('No folder remembered.').waitFor();
  await send.b('Choose computer folder').click();await send.b('Remember this folder').waitFor();await send.page.screenshot({path:out+'/consent-'+w+'.png'});
  await send.b('Remember this folder').click();await send.t('Folder remembered. Nothing has been checked or sent.').waitFor();
  const savedGrant=await send.dbRead();assert.equal(savedGrant.owner,send.owner);assert.equal(savedGrant.label,label);assert.equal(savedGrant.kind,'directory');assert(!savedGrant.retired);
  assert.equal((await send.counts()).files,0);assert.equal((await send.counts()).entries,0);
  await send.sender();await send.t(label).waitFor();assert.deepEqual(await send.dbRead(),savedGrant);assert.deepEqual(await send.counts(),{picker:0,permission:0,entries:0,files:0});await send.page.screenshot({path:out+'/remembered-'+w+'.png'});
  await send.page.evaluate(()=>window._folderDeny=true);await send.b('Check remembered folder').click();await send.t('Folder access was not granted. Nothing was checked.').waitFor();assert.equal((await send.counts()).files,0);assert.equal((await send.counts()).entries,0);
  await send.page.evaluate(()=>window._folderDeny=false);await send.b('Check remembered folder').click();await send.t(filename).waitFor();await send.t(second).waitFor();assert.equal((await send.counts()).files,2);assert.equal((await send.counts()).picker,0);
  assert.equal(requests.filter(([url])=>url.endsWith('/rpc/lifequest_folder_handoff')).length,0);await send.page.screenshot({path:out+'/prepared-'+w+'.png'});
  await send.b('Create encrypted device code').click();await send.f('Generated private device code').waitFor();
  const code=await send.f('Generated private device code').inputValue(),secret=code.replaceAll('-',''),create=requests.filter(([url])=>url.endsWith('/rpc/lifequest_folder_handoff')).map(([,body])=>JSON.parse(body)).find(r=>r.operation==='create');
  const bytes=Buffer.from(create.sealed,'base64'),decrypt=crypto.createDecipheriv('aes-128-gcm',Buffer.from(secret,'hex'),bytes.subarray(0,12));decrypt.setAAD(Buffer.from('LifeQuest folder handoff v1:'+send.owner+':'+create.token_hash));decrypt.setAuthTag(bytes.subarray(-16));
  const decoded=JSON.parse(Buffer.concat([decrypt.update(bytes.subarray(12,-16)),decrypt.final()]));assert.deepEqual(decoded.files.map(x=>x.name).sort(),[filename,second].sort());
  // OPFS timestamps have the runtime wall clock. Only capturedAt controls
  // receipt clock; align independent browser contexts before consuming.
  await recv.page.clock.setSystemTime(new Date(decoded.capturedAt+2000));await recv.f('Private device code').fill(code);await recv.b('Open encrypted list').click();
  await recv.heading('Review before saving').waitFor();assert.deepEqual(await recv.cards(),original);await recv.page.getByRole('checkbox',{name:'Select '+filename+' for '+title,exact:true}).click();await recv.b('Save selected file clues').click();await recv.t('Saved 1 file clue. No card was marked complete.').waitFor();
  const received=await recv.cards();assert.equal(received[0].fileEvidence.name,filename);assert.equal(received[0].fileEvidence.source,'transfer');assert(!received[0].completed);assert.deepEqual(received,[{...original[0],fileEvidence:received[0].fileEvidence}]);
  await send.b('Check pending transfer').click();await send.page.getByText(/No active transfer/).waitFor();await send.sender();await send.t(label).waitFor();
  // Independent same-browser tab can revoke the current exact grant. A stale
  // tab may ask permission but it must never enumerate or save afterward.
  const peer=await pageIn(desktop,'agenda@example.invalid','Agenda Birch',false);await peer.sender();await peer.t(label).waitFor();await peer.b('Forget remembered folder').click();await peer.b('Confirm forget folder').click();await peer.t('Folder forgotten. LifeQuest no longer holds its grant.').waitFor();
  assert.equal(await peer.dbRead(),null);const before=await send.counts();await send.b('Check remembered folder').click();await send.t('The folder connection changed. No filenames were read or saved.').waitFor();assert.equal((await send.counts()).files,before.files);
  await send.t('No folder remembered.').waitFor();await send.b('Choose computer folder').click();await send.b('Remember this folder').click();await send.t('Folder remembered. Nothing has been checked or sent.').waitFor();assert.notEqual((await send.dbRead()).revision,savedGrant.revision);
  if(w===390){
   await peer.sender();await peer.t(label).waitFor();
   const countBefore=(await send.counts()).files;
   await send.page.evaluate(()=>window._holdFile=true);await send.b('Check remembered folder').click();
   await send.page.waitForFunction(()=>typeof window._releaseFile==='function');
   await peer.b('Forget remembered folder').click();await peer.b('Confirm forget folder').click();await peer.t('Folder forgotten. LifeQuest no longer holds its grant.').waitFor();
   await send.page.evaluate(()=>window._releaseFile());await send.t('The folder connection changed during the check. Nothing was saved.').waitFor();
   assert.equal((await send.counts()).files,countBefore+1,'Only the already in-flight metadata read may finish; no further file can be read.');
   assert.deepEqual(await send.cards(),[]);assert.equal(await send.heading('Review 2 filenames').count(),0);
   await send.b('Choose computer folder').click();await send.b('Remember this folder').click();await send.t('Folder remembered. Nothing has been checked or sent.').waitFor();
   // The same remembered grant also feeds the ordinary direct local card
   // review, without a transfer RPC or any change before explicit Save.
   await send.page.goto(site+'#/chat');await send.command('I have '+title+' on '+date(5));
   await send.heading('Review what’s on your plate').waitFor();await send.b('Save selected cards').click();await send.heading('Review what’s on your plate').waitFor({state:'hidden'});
   const directBefore=await send.cards();assert.equal(directBefore.length,1);
   await send.command('Check my project files');await send.b('Use a remembered computer folder').click();await send.t(label).waitFor();
   const transferCount=requests.filter(([url])=>url.endsWith('/rpc/lifequest_folder_handoff')).length;
   await send.b('Check remembered folder').click();await send.heading('Review before saving').waitFor();assert.deepEqual(await send.cards(),directBefore);
   await send.page.getByRole('checkbox',{name:'Select '+filename+' for '+title,exact:true}).click();await send.b('Save selected file clues').click();await send.t('Saved 1 file clue. No card was marked complete.').waitFor();
   const direct=await send.cards();assert.equal(direct[0].fileEvidence.source,'folder');assert.deepEqual(direct,[{...directBefore[0],fileEvidence:direct[0].fileEvidence}]);
   assert.equal(requests.filter(([url])=>url.endsWith('/rpc/lifequest_folder_handoff')).length,transferCount);
   // Corrupted local grant: no guessed handle, explicit repair cannot affect
   // the ordinary saved clue. A subsequent valid folder can be chosen again.
   await send.page.evaluate(owner=>new Promise((resolve,reject)=>{const q=indexedDB.open('lifequest-private-folder-grants-v1',1);q.onsuccess=()=>{const db=q.result,tx=db.transaction('grants','readwrite');const os=tx.objectStore('grants'),row=os.get(owner);row.onsuccess=()=>{os.put({...row.result,label:'Different folder label'});};tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>reject(tx.error);};q.onerror=()=>reject(q.error);}),send.owner);
   await send.b('Use a remembered computer folder').click();await send.t('Connection status is unavailable. No folder was checked.').waitFor();
   await send.b('Review removal of unreadable connection').click();await send.b('Cancel removal').click();assert(await send.dbRead());
   await send.b('Review removal of unreadable connection').click();await send.b('Remove unreadable connection').click();await send.t('Unreadable folder connection removed. Original files and clues are unchanged.').waitFor();
   assert.equal(await send.dbRead(),null);assert.deepEqual(await send.cards(),direct);
  }
  if(w===430){
   await peer.sender();await peer.t(label).waitFor();
   const oldRevision=(await peer.dbRead()).revision;
   await send.b('Forget remembered folder').click();await send.b('Confirm forget folder').click();await send.t('Folder forgotten. LifeQuest no longer holds its grant.').waitFor();
   await send.b('Choose computer folder').click();await send.b('Remember this folder').click();await send.t('Folder remembered. Nothing has been checked or sent.').waitFor();
   const replacement=await send.dbRead();assert.notEqual(replacement.revision,oldRevision);
   await peer.b('Forget remembered folder').click();await peer.b('Confirm forget folder').click();await peer.t('The connection changed in another tab. No replacement was removed.').waitFor();assert.deepEqual(await peer.dbRead(),replacement);
   // Switch account on the same browser via canonical Sign out and Sign in,
   // not a fabricated auth localStorage entry. The other owner sees no grant.
   await peer.page.goto(site);await peer.b('Settings').click();await peer.b('Sign out').click();await peer.f('Email').waitFor();await peer.f('Email').fill('returning@example.invalid');await peer.page.getByLabel('Password',{exact:true}).fill('fixturepass123');await peer.b('Sign in').click();await peer.t('Returning River').waitFor();
   const other=await pageIn(desktop,'returning@example.invalid','Returning River',false);assert.notEqual(other.owner,send.owner);
   await other.sender();await other.t('No folder remembered.').waitFor();assert.equal(await other.dbRead(),null);assert.equal((await other.counts()).files,0);
   await other.b('Choose computer folder').click();await other.b('Remember this folder').click();await other.t('Folder remembered. Nothing has been checked or sent.').waitFor();const otherGrant=await other.dbRead();
   await other.page.goto(site);await other.b('Settings').click();await other.b('Sign out').click();await other.f('Email').waitFor();await other.f('Email').fill('agenda@example.invalid');await other.page.getByLabel('Password',{exact:true}).fill('fixturepass123');await other.b('Sign in').click();await other.t('Agenda Birch').waitFor();
   const current=await pageIn(desktop,'agenda@example.invalid','Agenda Birch',false);
   await current.b('Settings').click();await current.b('Your data & privacy').click();await current.b('Privacy checkup').click();await current.b('Manage remembered folder').click();await current.t(label).waitFor();
   await current.b('Forget remembered folder').click();await current.b('Keep folder connection').click();assert.equal((await current.dbRead()).owner,current.owner);
   // Use a confirmed fictional deletion response through the actual app UI.
   deletionOwner=current.owner;await current.b('Your data').click();await current.b('Review account deletion').click();await current.page.getByLabel('Account password for deletion').fill('fixturepass123');await current.f('Type DELETE to confirm').fill('DELETE');await current.b('Permanently delete account').click();await current.f('Email').waitFor();
   await current.page.getByText(/Account deleted\. Its saved data/).waitFor();
   assert.deepEqual(await current.dbRead(),{owner:current.owner,label:undefined,revision:undefined,retired:true,kind:undefined});
   assert.deepEqual(await other.dbRead(),otherGrant);
  }
  const network=JSON.stringify(requests);for(const forbidden of [filename,second,label,'hidden nested path',content,secret])assert(!network.includes(forbidden),'Private folder data crossed network');
  assert.deepEqual(external,[]);assert.deepEqual(errors,[]);assert.deepEqual(await recv.cards(),received);
  console.log(w+'px actual credentials, persisted Chromium folder handle, explicit permission/check, no content or background reads, encrypted handoff, peer revocation'+(w===390?', in-flight revocation, direct card review and damaged grant recovery':w===430?', owner isolation, privacy management, confirmed deletion cleanup':'')+' PASS');
 }finally{for(const ctx of contexts)await ctx.close();await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
