// Actual fictional credentials, real guide routes and private review controls.
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/focused-help';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?640:w===430?932:844},isMobile:true,hasTouch:true,timezoneId:w===430?'America/New_York':'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),h=n=>page.getByRole('heading',{name:n,exact:true}),help=page.getByTestId('lifequest-help'),sheet=page.getByTestId('profile-settings-sheet'),search=f('Find a LifeQuest feature'),results=page.getByTestId('help-search-results'),errors=[],external=[],writes=[],focusViews=[];
 let track=false,step='sign in';
 const snap=async name=>{await page.clock.runFor(220);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
 const find=async(query,label)=>{await help.waitFor();await search.fill(query);const route=results.getByRole('button',{name:label,exact:true});await route.waitFor();assert.equal(await route.count(),1);return route;};
 const focused=async(id,section)=>{await sheet.waitFor();const header=sheet.getByRole('button',{name:section,exact:true});await header.waitFor();assert.equal(await header.getAttribute('aria-expanded'),'true');for(const other of ['profile','calendar','reminders','categories','checkins','localAI']){const content=sheet.getByTestId('settings-content-'+other);if(other===id){assert.notEqual(await content.getAttribute('aria-hidden'),'true');assert(await content.isVisible());}else assert.equal(await content.getAttribute('aria-hidden'),'true');}
 // Actual narrow screen should open at the selected section, not at profile.
 const box=await header.boundingBox(),viewport=page.viewportSize();assert(box&&box.height>=44&&box.y>=0&&box.y+box.height<=viewport.height,'Focused header not visible: '+JSON.stringify(box));};
 const close=async query=>{await b('Close settings').tap();await sheet.waitFor({state:'hidden'});await help.waitFor();if(query!==undefined)assert.equal(await search.inputValue(),query);};
 const helpFromHome=async()=>{await b('Help').tap();await help.waitFor();};
 try{
  await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',r=>{const req=r.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return r.continue();if(u.origin!==fixture){external.push(u.origin);return r.abort();}if(track&&u.pathname.endsWith('/rpc/reviewed_focus_reward_action')){const args=req.postDataJSON();if(args?.p_action==='view'&&args.p_session_id===null&&args.p_minutes===null)focusViews.push(args);else writes.push({path:u.pathname,action:args?.p_action});}else if(track&&(['PATCH','DELETE'].includes(req.method())||/\/rpc\/(.*(?:create.*task|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|claim_reward|memory_sync_(?:push|save)|apply_profile_timezone|record_prayer|mark_prayer))/.test(u.pathname)))writes.push(u.pathname);return r.continue();});
  await page.goto(site);await f('Email').fill('agenda@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Agenda Birch').waitFor();await t('0 Coins').waitFor();track=true;
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),noteKey='@lifequest/achievement-notes/v1/'+owner,chatKey='@lifequest/device-chat-history/v1/'+owner;
  const read=k=>page.evaluate(k=>localStorage.getItem(k),k);
  const initialNotes=await read(noteKey),initialChat=await read(chatKey);
  await helpFromHome();
  step='direct reminder settings and no writes';
  const alerts=await find('phone alerts','X reminders & quiet hours');await snap('help-phone-alerts');await alerts.tap();await focused('reminders','Reminder settings');const phone=sheet.getByTestId('phone-alert-status');await phone.waitFor();await phone.getByTestId('phone-alert-saved').waitFor();await snap('direct-reminders');
  assert.equal(await phone.getByTestId('phone-alert-saved').innerText(),'Saved X reminders: Off');await close('phone alerts');
  step='all existing focused settings in real review sheet';
  for(const [query,label,id,section,target] of [
   ['phone alert categories','Phone alert categories','categories','Phone alert categories','device-alert-categories'],
   ['morning check-in time','Daily check-in settings','checkins','Daily check-in settings','settings-checkin-guide'],
   ['ollama','Optional local AI','localAI','Optional local AI settings',null],
   ['time zone','Prayer & calendar settings','calendar','Prayer and calendar settings',null],
   ['display name','Settings','profile','Profile settings',null]
  ]){
   await (await find(query,label)).tap();
   // Use the exact existing profile section name.
   await focused(id,section);
   if(target)await sheet.getByTestId(target).waitFor();
   if(id==='localAI'){await sheet.getByRole('button',{name:'Set up local AI',exact:true}).waitFor();assert.deepEqual(external,[]);}
   if(id==='calendar')await sheet.getByRole('button',{name:'Review timezone change',exact:true}).waitFor();
   await snap('direct-'+id);await close(query);
  }
  step='timezone subreview returns to the original Help-backed calendar settings';
  await (await find('time zone','Prayer & calendar settings')).tap();await focused('calendar','Prayer and calendar settings');await b('Review timezone change').tap();await h('Time zone review').waitFor();await b('Settings').tap();await focused('calendar','Prayer and calendar settings');await close();await help.waitFor();
  step='prayer history read-only with actual Help return';
  await (await find('prayer history','Prayer history')).tap();await page.getByTestId('prayer-history').waitFor();await h('Prayer history').waitFor();await page.getByTestId('prayer-history-day').waitFor();await t('No saved prayers for this date').waitFor();await t('Dates without records are unknown, not missed prayers.').waitFor();await snap('prayer-history');await b('Help').tap();await help.waitFor();
  step='written memory shelf exact, dirty review refused by shared guard';
  await (await find('written memories','Written memories')).tap();const shelf=page.getByTestId('written-memory-shelf');await shelf.waitFor();await t('0 written memories').waitFor();await snap('written-memory-shelf');
  await b('Write a memory').tap();await f('Written memory title').fill('Fictional unfinished note');await f('Written memory note').fill('Must remain unsaved.');await b('Help').tap();await page.getByTestId('written-memory-leave').waitFor();await b('Keep writing').tap();assert.equal(await f('Written memory note').inputValue(),'Must remain unsaved.');await b('Help').tap();await b('Discard and continue').tap();await help.waitFor();assert.equal(await read(noteKey),initialNotes);assert.equal(await read(chatKey),initialChat);
  step='ordinary X memory and Focus & earn return to Help';
  await (await find('x memory','X’s memory')).tap();await page.getByTestId('memory-screen').waitFor();await b('Help').tap();await help.waitFor();
  await (await find('focus sessions','Focus sessions')).tap();await page.getByTestId('focus-reward-screen').waitFor();await b('Help').tap();await help.waitFor();
  step='ordinary Home setup is still Profile; X written-memory flow still returns to Chat';
  await b('Home').tap();await t('0 Coins').waitFor();await b('Settings').tap();await sheet.waitFor();await focused('profile','Profile settings');await b('Close settings').tap();
  await b('Chat with X').tap();await f('Message X').fill('Show my written memories');await b('Send message').tap();await shelf.waitFor();await b('Chat').tap();await f('Message X').waitFor();
  assert.equal(await read(noteKey),initialNotes);assert(focusViews.length>0&&focusViews.every(v=>v.expected_owner===owner),'Focus guide must only fetch the same owner’s idle session');assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await b('Home').tap();await t('0 Coins').waitFor();console.log('PASS '+w+' genuine credentials: six exact Settings entries, no write, direct prayer/written-memory routes, dirty-note refusal, actual Help returns, old Home/Chat preserved.');
 }catch(e){console.error('FAIL '+step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-4500),{errors,external,writes});await snap('failure').catch(()=>{});process.exitCode=1;}
 finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
