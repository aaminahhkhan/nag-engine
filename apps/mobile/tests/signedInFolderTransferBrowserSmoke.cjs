const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright'),{cardSection}=require('./projectNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-transfer-auth-qa',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844;
const now=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);assert(Number.isFinite(+now));const date=n=>new Date(+now+n*86400000).toISOString().slice(0,10);
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],bad=[],external=[],posts=[];
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true}),tab=n=>page.getByRole('tab',{name:n,exact:true});
 page.on('pageerror',e=>errors.push(e.message));page.on('response',resp=>{const u=new URL(resp.url());if(u.origin===fixture&&resp.status()>=400)bad.push({path:u.pathname,status:resp.status()});});page.on('request',req=>{if(new URL(req.url()).origin===fixture&&req.method()==='POST')posts.push([req.url(),req.postData()]);});
 await ctx.route('**/*',route=>{const origin=new URL(route.request().url()).origin;if(origin===new URL(site).origin||origin===fixture)return route.continue();external.push(origin);return route.abort()});
 const title='Transfer evidence exam',filename=title+' notes.txt',otherFile='Private unselected filename.txt',capturedAt=+now-86400000;
 const snapshot={format:'lifequest-folder-list-v1',capturedAt,files:[{name:filename,modifiedAt:capturedAt-1000},{name:otherFile,modifiedAt:null}]};
 const file={name:'lifequest-folder-list.txt',mimeType:'text/plain',buffer:Buffer.from(JSON.stringify(snapshot))};
 const snap=async name=>{assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
 const choose=async selected=>{const [chooser]=await Promise.all([page.waitForEvent('filechooser'),b('Open transferred folder list').tap()]);await chooser.setFiles(selected);};
 let step='login';
 try{
  await page.clock.install({time:now});await page.goto(site);await f('Email').fill('agenda@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Agenda Birch').waitFor();
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner;
  const store=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key),exam=async()=>(await store()).find(c=>c.title===title);
  step='create real card';await b('Chat with X').tap();await f('Message X').fill('I have '+title+' on '+date(5));await b('Send message').tap();await heading('Review what’s on your plate').waitFor();await b('Save selected cards').tap();await heading('Review what’s on your plate').waitFor({state:'hidden'});
  const original=await exam();assert(original);
  const command=async value=>{await f('Message X').fill(value);await b('Send message').tap();};
  step='real folder check from X';await command('Check my project files');await b('Use a folder list from another device').tap();await heading('Computer folder handoff').waitFor();
  if(w===320){
   step='cancel delayed file read';await page.evaluate(()=>{const original=File.prototype.arrayBuffer??Blob.prototype.arrayBuffer;window.__restoreFolderRead=()=>{File.prototype.arrayBuffer=original;};File.prototype.arrayBuffer=async function(){const result=await original.call(this);await new Promise(resolve=>{window.__releaseFolderRead=resolve;});return result;};});
   await choose(file);await b('Reading transfer file…').waitFor();await page.waitForFunction(()=>typeof window.__releaseFolderRead==='function');await b('Close transfer tools').tap();await b('Use a folder list from another device').tap();
   await page.evaluate(()=>{window.__releaseFolderRead();window.__restoreFolderRead();});await b('Open transferred folder list').waitFor();assert.equal(await heading('Review before saving').count(),0);assert.deepEqual(await exam(),original);
  }
  step='review selected clues';await choose(file);await heading('Review before saving').waitFor();await page.getByText(/historical, not a live computer check/).waitFor();
  assert.equal(await b('Save selected file clues').isDisabled(),true);await page.getByRole('checkbox',{name:'Select '+filename+' for '+title,exact:true}).tap();
  assert.deepEqual(await exam(),original);assert.equal(await t(otherFile).count(),0);await snap('transfer-review');
  await b('Save selected file clues').tap();await t('Saved 1 file clue. No card was marked complete.').waitFor();
  const saved=await exam(),clue=saved.fileEvidence;assert.equal(clue.name,filename);assert.equal(clue.source,'transfer');assert.equal(clue.transferredAt,capturedAt);assert.equal(clue.modifiedAt,capturedAt-1000);assert.deepEqual(saved,{...original,fileEvidence:clue});assert(!JSON.stringify(await store()).includes(otherFile));
  await page.goto(site+'#/cards');await page.reload();await b('Open card: '+title).tap();await cardSection(page,'Records');await b('File evidence').tap();await page.getByText(/List dated .*Not a live check of the computer/).waitFor();assert.deepEqual(await exam(),saved);await snap('transfer-saved');
  if(w===430){
   step='owner isolation';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await f('Email').fill('returning@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Returning River').waitFor();await b('Agenda').tap();await tab('Study').tap();await b('Open project cards').tap();await page.getByTestId('project-card-library').waitFor();assert.equal(await b('Open card: '+title).count(),0);assert.deepEqual(await exam(),saved);
  }
  assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);assert.deepEqual(external,[]);assert(!JSON.stringify(posts).includes(filename));assert(!JSON.stringify(posts).includes(otherFile));assert(!JSON.stringify(posts).includes('lifequest-folder-list-v1'));assert(!posts.some(([url])=>/\/rpc\/(complete_occurrence|uncomplete_occurrence|award|purchase|adjust_trust|create_task|delete_task)/.test(url)));
  console.log(w+'px real credential folder handoff: exact created card, explicit historical clue, exact local persistence/cold readback'+(w===320?', cancelled delayed read':w===430?', owner isolation':'')+' PASS');
 }catch(e){console.error('Failed stage',step,await page.locator('body').innerText().catch(()=>''),JSON.stringify({bad,errors,external}));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
