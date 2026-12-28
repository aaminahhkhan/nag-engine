const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-personal-memory';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const errors=[],writes=[],payloads=[],external=[];let step='login';
 page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',async route=>{const u=new URL(route.request().url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
 if(route.request().method()==='POST'&&u.pathname.includes('/rpc/')){payloads.push(route.request().postData()||'');if(/memory_sync|save_reviewed|complete_occurrence|uncomplete_occurrence|create_task|adjust_trust|claim_reward|purchase_reward/.test(u.pathname))writes.push(u.pathname);}return route.continue();});
 const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),sw=()=>page.getByRole('switch',{name:'Let X use this in chat',exact:true}),lib=page.getByTestId('memory-library-intro'),editor=page.getByTestId('memory-note-editor'),records=page.getByTestId('saved-memory-note');
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const notes=()=>page.evaluate(()=>Object.entries(localStorage).filter(([k])=>k.startsWith('@lifequest/planner-memory/v1/')));
 const history=()=>page.evaluate(()=>Object.entries(localStorage).filter(([k])=>k.startsWith('@lifequest/device-chat-history/v1/')).map(([k,v])=>v).join(''));
 const send=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
 const phrase='Cedar enjoys quiet puzzle games',question='What do you remember about my interests?';
 const signOut=async()=>{await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();};
 try{
  await page.clock.install({time:clock});await page.goto(site);await login('agenda@example.invalid','Agenda Birch');await t('Birch chat check').waitFor();await b('Chat with X').tap();await b('Chat history').tap();await b('Keep future messages').tap();await t('History is on · Saved on this device').waitFor();await b('Back to chat').tap();
  step='private explicit capture';
  await send('Remember for personal: '+phrase);await editor.waitFor();assert.equal(await f('Memory note').inputValue(),phrase);assert.equal(await sw().getAttribute('aria-checked'),'false');
  assert.equal(await editor.getByRole('button',{name:'Personal',exact:true}).getAttribute('aria-pressed'),'true');
  for(const n of ['Study','Routine','Rest','Personal']){const box=await editor.getByRole('button',{name:n,exact:true}).boundingBox();assert(box&&box.width>=44&&box.height>=44&&box.x>=0&&box.x+box.width<=w,n);}
  for(const n of ['Preference','Commitment','Temporary']){const button=editor.getByRole('button',{name:n,exact:true});await button.waitFor();await page.waitForFunction(({name,w})=>{const b=[...document.querySelectorAll('[data-testid=memory-note-editor] [role=button]')].find(e=>e.getAttribute('aria-label')===name);if(!b)return false;const r=b.getBoundingClientRect();return r.width>=110&&r.height>=44&&r.x>=0&&r.right<=w;},{name:n,w});const box=await button.boundingBox();assert(box&&box.width>=110&&box.height>=44&&box.x>=0&&box.x+box.width<=w,JSON.stringify({n,box}));}
  assert.equal(await f('Minutes to keep for rest').count(),0);assert.equal((await notes()).length,0);
  await page.screenshot({path:out+'/personal-editor-'+w+'.png',animations:'disabled'});
  await b('Save memory').tap();await lib.waitFor();await records.getByText(phrase,{exact:true}).waitFor();
  const [key,bytes]=(await notes())[0],saved=JSON.parse(bytes);assert.equal(saved.entries.length,1);assert.deepEqual([saved.entries[0].scope,saved.entries[0].useInChat,saved.entries[0].plannerRestMinutes],['personal',false,undefined]);assert.deepEqual(saved.managedIds,[]);
  await b('Filter notes').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await t('No notes match this view.').waitFor();await page.getByRole('tab',{name:'Personal',exact:true}).tap();await records.getByText(phrase,{exact:true}).waitFor();await b('Hide filters').tap();
  await b('Chat').tap();await send(question);await t('No current notes are enabled for chat in that selection.').waitFor();assert(!((await history()).includes(phrase)));
  step='review consent and recall';
  await b('X’s memory').tap();await records.getByText(phrase,{exact:true}).waitFor();await b('Edit memory').tap();await sw().tap();await b('Save memory').tap();await records.getByText('Can be used in chat',{exact:true}).waitFor();const enabled=JSON.parse((await notes())[0][1]);assert.equal(enabled.entries[0].useInChat,true);assert.equal(enabled.entries[0].id,saved.entries[0].id);
  await page.reload();await records.getByText(phrase,{exact:true}).waitFor();await page.screenshot({path:out+'/personal-library-'+w+'.png',animations:'disabled'});
  await b('Chat').tap();await send(question);await t('From your saved notes: '+phrase).waitFor();
  await send('Find my saved notes about puzzle games');const result=page.getByTestId('x-topic-memory-results');await result.getByText(phrase,{exact:true}).waitFor();await result.getByText('Personal · Preference',{exact:true}).waitFor();await page.screenshot({path:out+'/personal-recall-'+w+'.png',animations:'disabled'});
  step='pause and forget via exact private review';
  await send('Pause memory for personal: '+phrase);await t('Pause one note?').waitFor();await b('Turn off chat access for selected note').tap();await page.getByText(/Chat access paused/).waitFor();await b('Return to X').tap();
  const paused=JSON.parse((await notes())[0][1]);assert.deepEqual(paused,{...enabled,entries:enabled.entries.map(n=>({...n,useInChat:false}))});
  await send(question);await t('No current notes are enabled for chat in that selection.').last().waitFor();
  await send('Forget memory for personal: '+phrase);await t('Forget one note?').waitFor();await b('Keep notes unchanged').tap();assert.equal((await notes())[0][1],JSON.stringify(paused));
  await send('Forget memory for personal: '+phrase);await t('Forget one note?').waitFor();await b('Confirm forget selected note').tap();await page.getByText(/Device note forgotten/).waitFor();await b('Return to X').tap();assert.deepEqual(JSON.parse((await notes())[0][1]).entries,[]);
  // A second saved private personal note and distinct account confirm that category does not alter account isolation.
  await send('Remember for personal: Cedar private preference');await editor.waitFor();await b('Save memory').tap();await records.getByText('Cedar private preference',{exact:true}).waitFor();
  const final=(await notes())[0][1];assert(!((await history()).includes(phrase)|| (await history()).includes('Cedar private preference')));
  if(w===430&&clock.getUTCHours()===23){
   step='midnight private draft refusal';
   await b('Edit memory').tap();await f('Memory note').fill('Unsaved changed personal note');
   await page.clock.fastForward(5*60*1000);
   await t('Your profile day or time zone changed. Cancel and reopen this note review. Nothing was saved.').waitFor();
   assert.equal(await b('Save memory').isEnabled(),false);assert.equal((await notes())[0][1],final);assert.equal(await f('Memory note').inputValue(),'Unsaved changed personal note');
   await b('Cancel').tap();await b('Discard draft and continue').tap();await records.getByText('Cedar private preference',{exact:true}).waitFor();
  }
  await b('Chat').tap();await signOut();await login('returning@example.invalid','Returning River');await b('Chat with X').tap();await b('X’s memory').tap();await t('No saved memories yet.').waitFor();assert.equal((await notes()).find(([k])=>k===key)[1],final);
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(external,[]);assert(!payloads.some(x=>x.includes(phrase)||x.includes('Cedar private preference')));
  console.log('PASS '+w+' personal capture, privacy by default, filter, explicit consent, scoped/topic recall, exact pause/forget, cold restore and account isolation');
 }catch(e){console.error('FAIL',step,(await page.locator('body').innerText().catch(()=>'' )).slice(-4000));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
 finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
