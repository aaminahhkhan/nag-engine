const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright'),{cardSection}=require('./projectNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-text-evidence-qa',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844;
const now=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);assert(Number.isFinite(+now));const date=n=>new Date(+now+n*86400000).toISOString().slice(0,10);
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],bad=[],external=[],posts=[];
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true}),tab=n=>page.getByRole('tab',{name:n,exact:true});
 const observe=p=>{p.on('pageerror',e=>errors.push(e.message));p.on('response',resp=>{const u=new URL(resp.url());if(u.origin===fixture&&resp.status()>=400)bad.push({path:u.pathname,status:resp.status()});});p.on('request',req=>{if(new URL(req.url()).origin===fixture&&req.method()==='POST')posts.push([req.url(),req.postData()]);});};observe(page);
 await ctx.route('**/*',route=>{const origin=new URL(route.request().url()).origin;if(origin===new URL(site).origin||origin===fixture)return route.continue();external.push(origin);return route.abort()});
 await page.addInitScript(()=>{window.__fileReads=[];const read=File.prototype.arrayBuffer??Blob.prototype.arrayBuffer;File.prototype.arrayBuffer=function(){window.__fileReads.push(this.name);return read.call(this);};});
 const snap=async name=>{assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
 const choose=async(file,button='Choose text file')=>{const [chooser]=await Promise.all([page.waitForEvent('filechooser'),b(button).tap()]);await chooser.setFiles(file);};
 const note='Reviewed worksheet draft, three examples ready.', extra='Line 3', combined=extra+'\n'+note, expected=w===390?combined:note;
 const contents=['PRIVATE unchosen line', '**Draft** <script> literal', 'Line 3', 'Line 4', 'Line 5', 'Line 6',note,'y'.repeat(399),'x'.repeat(401)].join('\n');
 const file={name:'fictional-teaching-review.txt',mimeType:'text/plain',buffer:Buffer.from(contents)};
 let step='login';try{
  await page.clock.install({time:now});await page.goto(site);await f('Email').fill('agenda@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Agenda Birch').waitFor();
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner;
  const store=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key),exam=async()=>(await store()).find(c=>c.title==='Text evidence exam');
  step='author card';await b('Chat with X').tap();await f('Message X').fill('I have Text evidence exam on '+date(5));await b('Send message').tap();await heading('Review what’s on your plate').waitFor();await b('Save selected cards').tap();await heading('Review what’s on your plate').waitFor({state:'hidden'});
  let original=await exam();assert(original);
  step='explicit chat selected file handoff';
  // The earlier exact 430px run saved the card but the live calendar/card
  // guard was still loading; X correctly refused the premature read. Wait
  // for the actual action which shares that readiness gate, not a delay.
  await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Review a text file').waitFor();
  await page.waitForFunction(()=>{const e=document.querySelector('[aria-label="Review a text file"]');return !!e&&e.getAttribute('aria-disabled')!=='true'&&!e.disabled;});await b('Close quick actions').tap();
  const command=async value=>{await f('Message X').fill(value);await b('Send message').tap();};
  await command('Review a text file for exam Missing exam');await page.getByText(/couldn’t find an active exam with that exact name/).waitFor();assert.deepEqual(await exam(),original);
  await command('Review a text file for exam "Text evidence exam"');
  await heading('Review file for saved card').waitFor();await heading('Review a local text file').waitFor();
  assert.equal(await b('Save progress').count(),0);assert.deepEqual(await page.evaluate(()=>window.__fileReads),[]);assert.deepEqual(await exam(),original);await snap('chat-file-entry');
  await b('Cancel file review').tap();await b('Cancel note').tap();await b('Chat').tap();await f('Message X').waitFor();assert.deepEqual(await exam(),original);
  await b('Home').tap();await b('Agenda').tap();await tab('Study').tap();await b('Open project cards').tap();await b('Open card: Text evidence exam').tap();await heading('Text evidence exam').waitFor();
  step='selected file review and refusal';
  await b('Log progress').tap();await b('Review a text file').tap();await heading('Review a local text file').waitFor();assert.equal(await b('Save progress').count(),0);
  await choose({name:'not-a-note.pdf',mimeType:'application/pdf',buffer:Buffer.from('Bad')});await t('Choose one plain-text .txt or .md file.').waitFor();assert.deepEqual(await page.evaluate(()=>window.__fileReads),[]);
  await choose({name:'too-big.txt',mimeType:'text/plain',buffer:Buffer.alloc(16385,65)});await t('Choose a nonempty text file of at most 16 KB.').waitFor();assert.deepEqual(await page.evaluate(()=>window.__fileReads),[]);
  if(w===320){
   // A selected file's asynchronous read must not repopulate a cancelled/reopened editor.
   await page.evaluate(()=>{const original=File.prototype.arrayBuffer;window.__restoreTextRead=()=>{File.prototype.arrayBuffer=original;};File.prototype.arrayBuffer=async function(){const bytes=await original.call(this);await new Promise(resolve=>{window.__releaseTextRead=resolve;});return bytes;};});
   await choose(file);await b('Reading chosen file…').waitFor();await page.waitForFunction(()=>typeof window.__releaseTextRead==='function');
   await b('Cancel file review').tap();await f('Progress note').waitFor();assert.equal(await f('Progress note').inputValue(),'');await b('Review a text file').tap();
   await page.evaluate(()=>{window.__releaseTextRead();window.__restoreTextRead();window.__fileReads=[];});
   await b('Choose text file').waitFor();assert.equal(await t(file.name).count(),0);assert.deepEqual(await exam(),original);
  }
  await choose(file);await t('fictional-teaching-review.txt').waitFor();await t('PRIVATE unchosen line').waitFor();assert.equal(await f('Progress note').count(),0);assert.deepEqual(await exam(),original);
  assert.deepEqual(await page.evaluate(()=>window.__fileReads),[file.name]);await t('**Draft** <script> literal').waitFor();assert.equal(await page.locator('script').filter({hasText:'literal'}).count(),0);
  await snap('file-review');await b('Next lines').tap();await t(note).waitFor();assert.equal(await t('PRIVATE unchosen line').count(),0);assert.equal(await b('Use selected line').isDisabled(),true);
  step='literal local search and multi-selection';await b('Choose several lines').tap();
  const check=(n,text)=>page.getByRole('checkbox',{name:'Select line '+n+' from file: '+text,exact:true});
  await f('Find text in selected file').fill('WORKSHEET');await t('1 matching line').waitFor();await check(7,note).tap();
  await f('Find text in selected file').fill('Line 3');await check(3,extra).tap();await t(combined).waitFor();
  await f('Find text in selected file').fill('yyyy');await check(8,'y'.repeat(399)).tap();await t('The selected lines exceed 400 characters together. Deselect a line first.').waitFor();assert.equal(await check(8,'y'.repeat(399)).getAttribute('aria-checked'),'false');
  await f('Find text in selected file').fill('no matching words');await t('0 matching lines').waitFor();await t(combined).waitFor();await snap('excerpt-search');
  assert.deepEqual(await exam(),original);await b('Clear selected lines').tap();assert(await b('Use selected lines').isDisabled());
  await b('Cancel file review').tap();await f('Progress note').waitFor();assert.equal(await f('Progress note').inputValue(),'');assert.deepEqual(await exam(),original);
  step='selected line and explicit note';
  if(w===390){await b('Cancel note').tap();await b('Home').tap();await b('Chat with X').tap();await command('Choose a local text file for exam "Text evidence exam"');await heading('Review a local text file').waitFor();}
  else await b('Review a text file').tap();
  await choose(file);if(w===390){await b('Choose several lines').tap();await f('Find text in selected file').fill('worksheet');await check(7,note).tap();await f('Find text in selected file').fill('Line 3');await check(3,extra).tap();await b('Use selected lines').tap();}else{await b('Next lines').tap();await page.getByRole('radio',{name:'Select line 7 from file: '+note,exact:true}).tap();await b('Use selected line').tap();}await heading('Review note from your file').waitFor();assert.equal(await f('Progress note').inputValue(),expected);assert.deepEqual(await exam(),original);assert.equal(await t(file.name).count(),0);await snap('review-note');
  if(w===430){
   step='actual peer stale card refusal';const peer=await ctx.newPage();observe(peer);await peer.clock.install({time:now});await peer.goto(site+'#/cards');await peer.getByRole('button',{name:'Open card: Text evidence exam',exact:true}).tap();await peer.getByRole('button',{name:'Edit Text evidence exam',exact:true}).tap();await peer.getByRole('textbox',{name:'Next step',exact:true}).fill('Newer next step');await peer.getByRole('button',{name:'Save card',exact:true}).tap();await peer.getByText('Next: Newer next step',{exact:true}).waitFor();await peer.close();await b('Save progress').tap();await page.getByText(/Saved cards or the review changed|The saved card or profile calendar changed/).first().waitFor();assert.equal((await exam()).progress.length,0);assert.equal((await exam()).nextStep,'Newer next step');
   await b('Cancel note').tap();await page.goto(site+'#/cards');await page.reload();await b('Open card: Text evidence exam').tap();await heading('Text evidence exam').waitFor();original=await exam();await b('Log progress').tap();await b('Review a text file').tap();await choose(file);await b('Next lines').tap();await page.getByRole('radio',{name:'Select line 7 from file: '+note,exact:true}).tap();await b('Use selected line').tap();await heading('Review note from your file').waitFor();
  }
  step='exact save and cold readback';await b('Save progress').tap();
  // Hosted 320px screenshot showed the disabled editor during the actual write;
  // waiting for the note text alone matched the textarea before storage committed.
  await heading('Review note from your file').waitFor({state:'hidden'});await page.getByText(/^Progress note saved for .* No tasks or rewards changed\.$/).waitFor();
  await page.getByTestId('project-progress-history').getByText(expected,{exact:true}).waitFor();const saved=await exam(),entry=saved.progress[0];assert.equal(entry.note,expected);assert.equal(entry.date,date(0));assert.deepEqual(saved,{...original,progress:[entry,...original.progress]});assert(!JSON.stringify(await store()).includes('PRIVATE unchosen line'));assert(!JSON.stringify(await store()).includes(file.name));await snap('saved-note');
  await page.goto(site+'#/cards');await page.reload();await b('Open card: Text evidence exam').tap();await cardSection(page,'Records');await t(expected).waitFor();assert.deepEqual(await exam(),saved);
  if(w===430){
   step='isolated owner';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await f('Email').fill('returning@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Returning River').waitFor();await b('Agenda').tap();await tab('Study').tap();await b('Open project cards').tap();await page.getByTestId('project-card-library').waitFor();assert.equal(await b('Open card: Text evidence exam').count(),0);assert.deepEqual(await exam(),saved);
  }
  assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);assert.deepEqual(external,[]);assert(!JSON.stringify(posts).includes(note));assert(!JSON.stringify(posts).includes(file.name));assert(!JSON.stringify(posts).includes('PRIVATE unchosen line'));assert(!posts.some(([url])=>/\/rpc\/(complete_occurrence|uncomplete_occurrence|award|purchase|adjust_trust|create_task|delete_task)/.test(url)));
  console.log(w+'px actual credential file selection: bounded .txt review, invalid files unread, paged literal file, local search, multi-selection/overflow refusal, cancel, exact chosen private note, cold restore'+(w===390?', actual combined excerpt saved in file order':'')+(w===430?', actual peer stale refusal and owner isolation':'')+' PASS');
 }catch(e){console.error('Failed stage',step,await page.locator('body').innerText().catch(()=>''),JSON.stringify({bad,errors,external}));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
