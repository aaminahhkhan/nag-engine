const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright'),{cardSection}=require('./projectNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-chat-reference';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,timezoneId:w===430?'America/New_York':'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),h=n=>page.getByRole('heading',{name:n,exact:true}),panel=page.getByTestId('chat-card-reference-screen'),links=panel.getByTestId('project-reference-links'),editor=panel.getByTestId('reference-link-editor'),review=panel.getByTestId('reference-link-review'),replies=page.getByTestId('chat-message-x'),errors=[],external=[],opened=[],writes=[],requests=[];
let step='login',track=false,allowOpen=false;
const url='https://course.example.invalid/guide',draftUrl='https://private.example.invalid/secret-draft';
const send=async msg=>{await f('Message X').waitFor();await f('Message X').fill(msg);await b('Send message').tap();};
const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
const ready=async()=>{await f('Message X').waitFor();await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Plan a saved next step').waitFor();await page.waitForFunction(()=>document.querySelector('[aria-label="Plan a saved next step"]')?.getAttribute('aria-disabled')!=='true');await b('Close quick actions').tap();};
const chat=async()=>{await b('Chat with X').tap();await ready();};
const read=k=>page.evaluate(k=>localStorage.getItem(k),k);
const ask=async msg=>{await send(msg);await panel.waitFor({timeout:30000});};
const close=async()=>{await b('Close reference review').tap();await panel.waitFor({state:'detached'});await f('Message X').waitFor();};
const snap=async n=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/'+n+'-'+w+'.png'});};
try{
 await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',r=>{const req=r.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return r.continue();
  if(allowOpen&&u.href===url){opened.push(u.href);return r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><h1>Fictional course guide</h1>'});}
  if(u.origin!==fixture){external.push(u.origin);return r.abort();}
  if(track){if(req.postData())requests.push(req.postData());if(['PATCH','DELETE'].includes(req.method())||/\/rpc\/(.*(?:create.*task|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|claim_reward|memory_sync))/.test(u.pathname))writes.push(u.pathname);}
  return r.continue();});
 await page.goto(site);await login('agenda@example.invalid','Agenda Birch');const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner,chatKey='@lifequest/device-chat-history/v1/'+owner;
 await chat();
 step='actual authored cards and optional chat history';
 await b('Chat history').tap();await t('History is off').waitFor();await b('Keep future messages').tap();await t('History is on · Saved on this device').waitFor();await b('Back to chat').tap();
 await send('Add cards: project: Cedar library due 2027-01-25; exam: Cedar library due 2027-01-26; project: My Cedar library due 2027-01-27; project: Cedar archived due 2027-01-28');
 await page.getByTestId('card-batch-review').waitFor();await b('Save selected cards').tap();await t('Saved 4 new cards. No tasks moved or reminders were scheduled.').waitFor();
 const original=JSON.parse(await read(key)),project=original.find(c=>c.title==='Cedar library'&&c.kind==='project'),exam=original.find(c=>c.title==='Cedar library'&&c.kind==='exam'),archive=original.find(c=>c.title==='Cedar archived');assert(project&&exam&&archive);
 const base=await read(key);track=true;
 step='private unsent draft and invalid input';
 await f('Message X').fill('Ordinary draft fixture');await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)||'{}').draft==='Ordinary draft fixture',chatKey);
 await f('Message X').fill('Save reference for project Cedar library | Private draft marker | '+draftUrl);await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)||'{}').draft==='',chatKey);assert(!(await read(chatKey)).includes(draftUrl));await f('Message X').fill('');
 await ask('Save reference for project Cedar library | Invalid address | https://user:password@course.example.invalid/guide');await editor.waitFor();await b('Review reference').tap();await links.getByText('Enter a complete HTTPS link without spaces or credentials.',{exact:true}).waitFor();assert.equal(await read(key),base);
 await f('Reference HTTPS address').fill(url);await f('Reference name').fill('Discarded guide');await b('Review reference').tap();await review.waitFor();assert.equal(await read(key),base);await b('Discard reference review').tap();await panel.waitFor({state:'detached'});assert.equal(await read(key),base);
 step='same-name choice, edited label and exact reviewed save';
 await ask('Save reference for Cedar library | Course guide | '+url);await h('Which saved card?').waitFor();assert.equal(await editor.count(),0);await snap('reference-choice');
 const choose=kind=>panel.getByRole('button',{name:/Choose reference card/}).filter({hasText:kind+' · Active'});
 await choose('Exam').tap();await editor.waitFor();await f('Reference name').fill('Discarded exam draft');await b('Choose another card (discard draft)').tap();await h('Which saved card?').waitFor();assert.equal(await read(key),base);
 await choose('Project').tap();await editor.waitFor();assert.equal(await f('Reference name').inputValue(),'Course guide');assert.equal(await f('Reference HTTPS address').inputValue(),url);
 await f('Reference name').fill('Reviewed course guide');await snap('reference-editor');await b('Review reference').tap();await review.waitFor();await review.getByText(url,{exact:true}).waitFor();await snap('reference-confirmation');assert.equal(await read(key),base);assert.deepEqual(opened,[]);
 await b('Confirm reference').tap();await panel.waitFor({state:'detached'});await t('Saved on that card, on this device. Nothing was opened or marked done.').waitFor();
 let saved=JSON.parse(await read(key)),ref=saved.find(c=>c.id===project.id).references[0];assert.deepEqual(ref,{id:ref.id,label:'Reviewed course guide',url});assert.deepEqual(saved,original.map(c=>c.id===project.id?{...c,references:[ref]}:c));assert(!saved.find(c=>c.id===exam.id).references?.length);
 let exact=await read(key);
 step='read same saved source, no inferred changes and explicit external open only';
 await ask('Show reference links for project Cedar library');await links.getByText('Reviewed course guide',{exact:true}).waitFor();await panel.getByText('1 saved link · private on this device',{exact:true}).waitFor();assert.equal(await b('Add reference link').count(),0);assert.equal(await b('Edit reference: Reviewed course guide').count(),0);assert.equal(await b('Remove reference: Reviewed course guide').count(),0);await snap('read-links');assert.deepEqual(opened,[]);
 if(w===390){allowOpen=true;const popup=ctx.waitForEvent('page');await b('Open external link: Reviewed course guide').tap();const resource=await popup;await resource.getByRole('heading',{name:'Fictional course guide'}).waitFor();await resource.close();allowOpen=false;await page.bringToFront();if(await panel.isVisible())await close();assert.deepEqual(opened,[url]);}
 else await close();
 assert.equal(await read(key),exact);
 step='duplicate and missing or literal name, quick action only prefills';
 await ask('Save reference for project Cedar library | Duplicate title | https://COURSE.example.invalid/guide');await b('Review reference').tap();await links.getByText('This exact link is already saved on the card.',{exact:true}).waitFor();await b('Cancel reference draft').tap();await panel.waitFor({state:'detached'});assert.equal(await read(key),exact);
 await ask('Show references for My Cedar library');await links.getByText('No saved references yet.',{exact:true}).waitFor();assert.equal(await panel.getByText('Reviewed course guide',{exact:true}).count(),0);await close();
 await ask('Show reference links for Not Cedar');await h('No matching saved card').waitFor();assert.equal(await links.count(),0);await close();
 const n=await page.getByTestId('chat-message-you').count();await b('Quick actions').tap();await f('Search X actions').fill('save a reference link');await b('Save a reference link').tap();assert.equal(await f('Message X').inputValue(),'Save reference for project ');assert.equal(await page.getByTestId('chat-message-you').count(),n);await f('Message X').fill('');
 await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)||'{}').messages?.some(m=>m.text==='Review a private card reference'),chatKey);
 const history=await read(chatKey);for(const privateText of [url,draftUrl,'Invalid address','Discarded guide','Duplicate title','Reviewed course guide','username:password','user:password'])assert(!history.includes(privateText),'Private text leaked to history: '+privateText);
 step='ordinary Records confirms exact local reference after reload';
 await b('Home').tap();await b('Cards').tap();await page.getByTestId('project-library-card-'+project.id).tap();await cardSection(page,'Records');await b('Open reference links').tap();const ordinary=page.getByTestId('project-reference-links');await ordinary.getByText('Reviewed course guide',{exact:true}).waitFor();await ordinary.getByText(url,{exact:true}).waitFor();assert.equal(await read(key),exact);
 await b('Home').tap();await chat();
 if(w===390){
  step='actual second-tab reference edit invalidates prior capture';
  await ask('Save reference for project Cedar library | Private stale attempt | https://course.example.invalid/stale');await b('Review reference').tap();await review.waitFor();assert.equal(await read(key),exact);
  const peer=await ctx.newPage();await peer.clock.install({time:clock});await peer.goto(site+'#/cards');await peer.getByTestId('project-library-card-'+project.id).tap();await cardSection(peer,'Records');await peer.getByRole('button',{name:'Open reference links',exact:true}).tap();await peer.getByRole('button',{name:'Edit reference: Reviewed course guide',exact:true}).tap();await peer.getByRole('textbox',{name:'Reference name',exact:true}).fill('Peer revised guide');await peer.getByRole('button',{name:'Review reference',exact:true}).tap();await peer.getByRole('button',{name:'Confirm reference',exact:true}).tap();await peer.getByText('Reference saved on this device.',{exact:true}).waitFor();
  exact=await peer.evaluate(k=>localStorage.getItem(k),key);await peer.close();await page.bringToFront();if(await panel.isVisible()){await panel.getByRole('alert').filter({hasText:'Saved references changed'}).waitFor();assert.equal(await b('Confirm reference').count(),0);await close();}
  assert.equal(JSON.parse(exact).find(c=>c.id===project.id).references.length,1);assert.equal(JSON.parse(exact).find(c=>c.id===project.id).references[0].label,'Peer revised guide');
  await page.reload();await ready();await ask('Show reference links for project Cedar library');await links.getByText('Peer revised guide',{exact:true}).waitFor();assert.equal(await links.getByText('Reviewed course guide',{exact:true}).count(),0);await close();
 }
 if(w===430){
  step='archived card is readable but cannot receive links and distinct real owner is isolated';
  await ask('Save reference for project Cedar archived | Archived guide | https://course.example.invalid/archive');await b('Review reference').tap();await b('Confirm reference').tap();await panel.waitFor({state:'detached'});
  await b('Home').tap();await b('Cards').tap();await page.getByTestId('project-library-card-'+archive.id).tap();await cardSection(page,'Overview');await b('Archive card').tap();await b('Archive this card').tap();await t('Card archived. Your original records are retained.').waitFor();
  exact=await read(key);const archived=JSON.parse(exact).find(c=>c.id===archive.id);assert(archived.archived);assert.equal(archived.references[0].label,'Archived guide');await b('Home').tap();await chat();await ask('Show references for project Cedar archived');await links.getByText('Archived guide',{exact:true}).waitFor();await close();await ask('Save link for project Cedar archived | Later | https://course.example.invalid/later');await h('No editable card matches').waitFor();await close();
  track=false;await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await chat();track=true;await ask('Show reference links for project Cedar library');await h('No matching saved card').waitFor();assert.equal(await links.count(),0);await close();assert.equal(await read(key),exact);
 }
 if(w===320){step='Escape cancels exact capture';await ask('Save reference for project Cedar library | Escape draft | https://course.example.invalid/escape');await editor.waitFor();await page.keyboard.press('Escape');await panel.waitFor({state:'detached'});}
 assert.equal(await read(key),exact);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert(!requests.some(s=>/course\.example\.invalid|private\.example\.invalid|Reviewed course guide|Private stale attempt|Discarded guide/.test(s)));
 console.log('PASS '+w+' actual named-reference capture/choice/explicit save and private read, ordinary Records, owner and no automatic network/business writes');
}catch(e){console.error('FAIL '+step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-4000),{writes,errors,external,opened});await snap('failure').catch(()=>{});process.exitCode=1;}finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
