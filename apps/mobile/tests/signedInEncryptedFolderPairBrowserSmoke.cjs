const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-encrypted-pair';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,now=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);assert(Number.isFinite(+now));
const root=fs.mkdtempSync(path.join(os.tmpdir(),'lq-encrypted-')),folder=path.join(root,'PRIVATE_PATH_SENTINEL'),title='Encrypted evidence exam',filename=title+' notes.txt',otherFile='Private unrelated filename.txt';
fs.mkdirSync(folder);for(const n of [filename,otherFile]){const p=path.join(folder,n);fs.writeFileSync(p,'PRIVATE CONTENT NEVER READ');fs.utimesSync(p,new Date(+now-3600000),new Date(+now-3600000));}
fs.mkdirSync(out,{recursive:true});const date=n=>new Date(+now+n*86400000).toISOString().slice(0,10);
(async()=>{const browser=await chromium.launch({headless:true});const contexts=[],requests=[],errors=[],external=[];let lostCreate=w===320,tamperClaim=false,holdClaim=false,releaseClaim=null;
 try{
  async function setup(email,name,desktop=false){
   const ctx=await browser.newContext({viewport:desktop?{width:1100,height:800}:{width:w,height:h},isMobile:!desktop,hasTouch:!desktop,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'});contexts.push(ctx);
   if(desktop)await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin:new URL(site).origin});
   const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:now});
   if(desktop)await page.addInitScript(()=>{for(const n of ['arrayBuffer','text','stream','slice'])Object.defineProperty(File.prototype,n,{value(){throw Error('Original file bytes accessed');},configurable:true});Object.defineProperty(File.prototype,'webkitRelativePath',{get(){throw Error('Original file path accessed');},configurable:true});});
   await ctx.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin===new URL(site).origin)return route.continue();
    if(url.origin!==fixture){external.push(url.origin);return route.abort();}
    if(req.method()==='POST'){
     requests.push([url.pathname,req.postData()]);
     if(url.pathname.endsWith('/rpc/lifequest_folder_handoff')){
      const args=req.postDataJSON();
      if(lostCreate&&args.operation==='create'){lostCreate=false;const result=await route.fetch();assert.equal(result.status(),200);return route.abort();}
      if(tamperClaim&&args.operation==='claim'){tamperClaim=false;const result=await route.fetch(),data=await result.json();assert.equal(data.status,'claimed');const bytes=Buffer.from(data.sealed,'base64');bytes[bytes.length-1]^=1;return route.fulfill({response:result,json:{...data,sealed:bytes.toString('base64')}});}
      if(holdClaim&&args.operation==='claim'){holdClaim=false;const result=await route.fetch();await new Promise(resolve=>{releaseClaim=resolve;});return route.fulfill({response:result});}
     }
    }
    return route.continue();
   });
   const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true}),tab=n=>page.getByRole('tab',{name:n,exact:true});
   await page.goto(site);await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in')[desktop?'click':'tap']();await t(name).waitFor();
   const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner;
   const store=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key);
   const cmd=async text=>{await f('Message X').fill(text);await b('Send message')[desktop?'click':'tap']();};
   if(desktop){await page.goto(site+'#/cards');await b('Check project files').click();}
   else{await b('Chat with X').tap();await cmd('I have '+title+' on '+date(5));await heading('Review what’s on your plate').waitFor();await b('Save selected cards').tap();await heading('Review what’s on your plate').waitFor({state:'hidden'});await cmd('Check my project files');}
   const original=await store();assert.equal(original.length,desktop?0:1);
   const open=async()=>{await b('Send once between devices')[desktop?'click':'tap']();await heading('Send once to another device').waitFor();};
   await open();
   return {page,b,f,t,heading,tab,owner,store,original,open,cmd};
  }
  const send=await setup('agenda@example.invalid','Agenda Birch',true),receive=await setup('agenda@example.invalid','Agenda Birch');
  assert.equal(send.owner,receive.owner);assert.equal(send.original.length,0,'Desktop sender need not have any cards');assert.equal(receive.original.length,1);
  const pairRequests=()=>requests.filter(([url])=>url.endsWith('/rpc/lifequest_folder_handoff')).map(([,body])=>JSON.parse(body));
  assert.equal(pairRequests().length,0,'Opening transfer does not contact the service');
  const prepare=async()=>{
   assert.equal(await send.tab('Receive code').count(),0,'Sender without cards cannot consume a code');
   const [chooser]=await Promise.all([send.page.waitForEvent('filechooser'),send.b('Choose folder for encrypted transfer').click()]);
   await chooser.setFiles(folder);await send.t(filename).waitFor();await send.t(otherFile).waitFor();
   await send.page.screenshot({path:out+'/sender-reviewed-'+w+'.png'});
  };
  const generated=async()=>{await send.f('Generated private device code').waitFor();const raw=await send.f('Generated private device code').inputValue();assert.match(raw,/^[0-9a-f]{8}(?:-[0-9a-f]{8}){3}$/);return raw;};
  await prepare();assert.equal(pairRequests().length,0);assert.deepEqual(await send.store(),send.original);
  await send.b('Create encrypted device code').click();
  if(w===320){await send.page.getByText(/request could not be confirmed/).waitFor();assert.equal(await send.f('Generated private device code').count(),0);await send.b('Check pending transfer').click();}
  const code=await generated(),secret=code.replaceAll('-',''),create=pairRequests().find(r=>r.operation==='create');
  if(w===390){await send.b('Copy device code').click();await send.t('Code copied. Paste it on your other device.').waitFor();assert.equal(await send.page.evaluate(()=>navigator.clipboard.readText()),code);}
  assert.equal(create.expected_owner,send.owner);assert.equal(create.token_hash,crypto.createHash('sha256').update('lifequest-folder-handoff:v1:'+send.owner+':'+secret).digest('hex'));
  // Independently decrypt real app-produced AES-GCM ciphertext, not a mock cipher.
  const bytes=Buffer.from(create.sealed,'base64'),decrypt=crypto.createDecipheriv('aes-128-gcm',Buffer.from(secret,'hex'),bytes.subarray(0,12));
  decrypt.setAAD(Buffer.from('LifeQuest folder handoff v1:'+send.owner+':'+create.token_hash));decrypt.setAuthTag(bytes.subarray(-16));
  const decoded=JSON.parse(Buffer.concat([decrypt.update(bytes.subarray(12,-16)),decrypt.final()]));
  assert.equal(decoded.format,'lifequest-folder-list-v1');assert.deepEqual(decoded.files.map(f=>f.name).sort(),[filename,otherFile].sort());assert(!JSON.stringify(decoded).includes('PRIVATE_PATH_SENTINEL'));
  assert.deepEqual(await send.store(),send.original);
  if(w===430){
   const foreign=await setup('returning@example.invalid','Returning River');assert.notEqual(foreign.owner,send.owner);
   await foreign.f('Private device code').fill(code);await foreign.b('Open encrypted list').tap();await foreign.page.getByText(/not available for your account/).waitFor();assert.deepEqual(await foreign.store(),foreign.original);
  }
  await receive.f('Private device code').fill(code.slice(0,12));assert.equal(await receive.b('Open encrypted list').isEnabled(),false);
  // Independently installed test clocks start at different wall instants. Align
  // them to the same physical moment before receiving a historical snapshot.
  await receive.page.clock.setSystemTime(new Date(w===320?decoded.capturedAt-30_000:await send.page.evaluate(()=>Date.now())+2000));
  await receive.f('Private device code').fill(code);await receive.b('Open encrypted list').tap();
  if(w===320){
   await receive.t('Wait for the local clock').waitFor();assert.deepEqual(await receive.store(),receive.original);
   await receive.b('Review after clock catches up').tap();await receive.page.getByText(/captured time is still ahead/).waitFor();
   await receive.page.clock.setSystemTime(new Date(decoded.capturedAt+1000));await receive.b('Review after clock catches up').tap();
  }
  try{await receive.heading('Review before saving').waitFor({timeout:10000});}catch(e){console.log('Recipient status:',await receive.page.locator('[data-testid="device-folder-pair"] [aria-live]').allTextContents());console.log('Receiver now',await receive.page.evaluate(()=>Date.now()),'capture',decoded.capturedAt,'requests',pairRequests().map(r=>r.operation));throw e;}
  await receive.page.getByText(/historical, not a live computer check/).waitFor();assert.deepEqual(await receive.store(),receive.original);
  assert.equal(await receive.b('Save selected file clues').isEnabled(),false);assert.equal(await receive.t(otherFile).count(),0);
  await receive.page.getByRole('checkbox',{name:'Select '+filename+' for '+title,exact:true}).tap();assert.deepEqual(await receive.store(),receive.original);
  await receive.page.screenshot({path:out+'/receiver-review-'+w+'.png'});
  await receive.b('Save selected file clues').tap();await receive.t('Saved 1 file clue. No card was marked complete.').waitFor();
  const saved=await receive.store(),clue=saved[0].fileEvidence;assert.equal(clue.name,filename);assert.equal(clue.source,'transfer');assert.equal(clue.transferredAt,decoded.capturedAt);assert.deepEqual(saved,[{...receive.original[0],fileEvidence:clue}]);assert.deepEqual(await send.store(),send.original);
  await receive.b('Send once between devices').tap();await receive.f('Private device code').fill(code);await receive.b('Open encrypted list').tap();await receive.page.getByText(/not available for your account/).waitFor();
  await send.b('Check pending transfer').click();await send.page.getByText(/No active transfer/).waitFor();
  await prepare();await send.b('Create encrypted device code').click();const second=await generated();assert.notEqual(second,code);
  if(w===430){tamperClaim=true;await receive.f('Private device code').fill(second);await receive.b('Open encrypted list').tap();await receive.page.getByText(/one-time code is spent/).waitFor();assert.deepEqual(await receive.store(),saved);await send.b('Check pending transfer').click();await send.page.getByText(/No active transfer/).waitFor();await prepare();await send.b('Create encrypted device code').click();}
  if(w===430){
   const cancelledCode=await generated();holdClaim=true;
   await receive.f('Private device code').fill(cancelledCode);await receive.b('Open encrypted list').tap();
   for(let i=0;i<100&&!releaseClaim;i++)await new Promise(resolve=>setTimeout(resolve,50));
   assert(releaseClaim,'The actual claim response must be held');
   await receive.b('Close folder review').tap();releaseClaim();releaseClaim=null;
   await receive.b('Check project files').waitFor();assert.deepEqual(await receive.store(),saved);
   await receive.b('Check project files').tap();await receive.b('Send once between devices').tap();await receive.heading('Send once to another device').waitFor();assert.equal(await receive.heading('Review before saving').count(),0);
   await send.b('Check pending transfer').click();await send.page.getByText(/No active transfer/).waitFor();await prepare();await send.b('Create encrypted device code').click();
  }
  const finalCode=await generated();
  await send.b('Revoke pending transfer').click();await send.b('Keep transfer').click();await send.b('Revoke pending transfer').click();await send.b('Confirm revoke').click();await send.t('Transfer revoked. The code can no longer be used.').waitFor();
  await receive.f('Private device code').fill(finalCode);await receive.b('Open encrypted list').tap();await receive.page.getByText(/not available for your account/).waitFor();
  assert.deepEqual(await receive.store(),saved);assert.deepEqual(await send.store(),send.original);
  const network=JSON.stringify(requests);
  for(const forbidden of [filename,otherFile,'PRIVATE_PATH_SENTINEL','PRIVATE CONTENT NEVER READ','lifequest-folder-list-v1',secret,second.replaceAll('-',''),finalCode.replaceAll('-','')])assert(!network.includes(forbidden),'Private data crossed network');
  assert(!requests.some(([url])=>/\/rpc\/(complete_occurrence|award|purchase|adjust_trust|create_task|delete_task)/.test(url)));assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
  await receive.page.goto(site+'#/cards');await receive.page.reload();await receive.b('Open card: '+title).waitFor();assert.deepEqual(await receive.store(),saved);
  console.log(w+'px two actual credential contexts: encrypted source, independent recipient, owner/hash, explicit card save, replay/revoke'+(w===320?', lost receipt and clock-skew recovery':w===430?', foreign owner, tamper and stale-route refusal':'')+' PASS');
 }finally{if(releaseClaim)releaseClaim();for(const ctx of contexts)await ctx.close();await browser.close();fs.rmSync(root,{recursive:true,force:true});}
})().catch(err=>{console.error(err.message);process.exitCode=1;});
