const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-tone-preview';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});const bank=require('../../../packages/core/src/content/lines.sus.json').pools;
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},timezoneId:w===430?'America/Los_Angeles':'UTC',isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),h=n=>page.getByRole('heading',{name:n,exact:true}),r=n=>page.getByRole('radio',{name:n,exact:true}),tab=n=>page.getByRole('tab',{name:n,exact:true}),preview=page.getByTestId('x-tone-preview'),sample=preview.getByTestId('x-tone-sample'),sheet=page.getByTestId('profile-settings-sheet'),launch=b('Preview X’s tone');
const patches=[],events=[],business=[],external=[],errors=[];let step='sign in';
await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
 if(req.method()==='PATCH'&&u.pathname.endsWith('/profiles'))patches.push(req.postDataJSON());
 if(u.pathname.endsWith('/rpc/log_owned_event')){const p=req.postDataJSON();if(['nag_shown','x_poked','task_completed','task_created','task_deleted'].includes(p.p_type))events.push(p);}
 if(/\/rpc\/.*(?:complete_occurrence|uncomplete_occurrence|create.*task|adjust_trust|purchase|award|claim_reward|claim_passive|apply_owned_shutdown)/.test(u.pathname))business.push(u.pathname);return route.continue();});
const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
const open=async()=>{await b('Settings').tap();await b('Reminder settings').tap();await r('Gentle').waitFor();};
const start=async()=>{await launch.scrollIntoViewIfNeeded();const box=await launch.boundingBox();assert(box&&box.height>=44&&box.width>=44);if(w===430){await launch.focus();await page.keyboard.press('Enter');}else await launch.tap();await preview.waitFor();await h('How should X talk?').waitFor();};
const own=()=>page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
const snap=async name=>{assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
const draftKey=()=>page.evaluate(()=>Object.entries(localStorage).filter(([k])=>k.startsWith('@lifequest/chat-voice-history')||k.startsWith('@lifequest/device-chat')).sort());
const expected=(pool)=>bank[pool][0].replace('{task}','Read a chapter');
try{
 await page.goto(site);await login('returning@example.invalid','Returning River');await t('River private task').waitFor();const owner=await own(),stored=await draftKey();
 step='actual reminder settings';await open();
 if(process.env.LIFEQUEST_TONE_PREVIEW_BEFORE==='1'){assert.equal(await launch.count(),0);await r('Regular').scrollIntoViewIfNeeded();await snap('before');console.log('BASELINE: reminder settings offer tone choices but no examples');return;}
 await r('Gentle').scrollIntoViewIfNeeded();await snap('entry');await start();
 step='real preview only';await preview.getByTestId('x-tone-trust').getByText(/saved Trust 60/).waitFor();
 assert.equal(await r('Gentle tone preview').getAttribute('aria-checked'),'true');await sample.getByText(expected('B1_beat_1_grudging_mild'),{exact:true}).waitFor();
 await snap('gentle');assert.equal(await b('Use Gentle tone').isVisible(),true);
 if(w===430)await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Back to settings from tone preview');
 await r('Direct tone preview').tap();await sample.getByText(expected('B1_beat_1_grudging_strict'),{exact:true}).waitFor();
 await r('Regular tone preview').tap();await sample.getByText(expected('B1_beat_1_grudging'),{exact:true}).waitFor();
 await r('Direct tone preview').tap();await tab('Single poke example').tap();await sample.getByText(expected('A1_taps_1_2_grudging_strict'),{exact:true}).waitFor();
 const first=await sample.innerText();await b('Another example').tap();assert.notEqual(await sample.innerText(),first);await snap('direct-poke');
 if(w===430){await tab('Single poke example').focus();await page.keyboard.press('ArrowRight');}else await tab('Encouragement example').tap();
 await sample.getByText('Pick one real action. Do it before you make another plan.',{exact:true}).waitFor();
 await snap('direct-chat');assert.deepEqual(patches,[]);assert.deepEqual(events,[]);assert.deepEqual(business,[]);assert.deepEqual(await draftKey(),stored);
 step='cancel does not select tone';await b('Back to settings from tone preview').tap();await preview.waitFor({state:'hidden'});assert.equal(await r('Gentle').getAttribute('aria-checked'),'true');await t('No unsaved profile changes').waitFor();assert.deepEqual(patches,[]);
 if(w===430)await page.waitForFunction(()=>document.activeElement?.getAttribute('data-testid')==='settings-tone-preview-launch');
 step='apply only to ordinary settings draft';await f('Quiet hours start').fill('22:00');await f('Quiet hours end').fill('07:00');await start();await r('Direct tone preview').tap();await b('Use Direct tone').tap();await preview.waitFor({state:'hidden'});
 assert.equal(await r('Direct').getAttribute('aria-checked'),'true');assert.equal(await f('Quiet hours start').inputValue(),'22:00');assert.equal(await f('Quiet hours end').inputValue(),'07:00');
 await t('Unsaved changes · Save changes to apply').waitFor();assert.deepEqual(patches,[]);assert.deepEqual(events,[]);await b('Clear quiet hours').tap();await b('Save changes').tap();await sheet.waitFor({state:'hidden'});assert.deepEqual(patches,[{intensity:3}]);
 step='actual saved chat uses chosen intensity; sample not consumed';await page.reload();await t('Returning River').waitFor();await t('River private task').waitFor();await b('Chat with X').tap();await f('Message X').fill('Motivate me');await b('Send message').tap();
 await t('Pick one real action. Do it before you make another plan.').waitFor();await page.waitForFunction(owner=>JSON.parse(localStorage.getItem('@lifequest/chat-voice-history/v1/'+owner)||'{}').lines?.includes('Pick one real action. Do it before you make another plan.'),owner);
 await b('Home').tap();await b('Settings').tap();await b('Reminder settings').tap();assert.equal(await r('Direct').getAttribute('aria-checked'),'true');await start();assert.equal(await r('Direct tone preview').getAttribute('aria-checked'),'true');await b('Back to settings from tone preview').tap();await b('Done').tap();await sheet.waitFor({state:'hidden'});
 if(w===390){
  step='real poke uses saved direct tone';await b('Settings').tap();await b('Reminder settings').tap();const toggle=page.getByRole('switch',{name:'X reminders',exact:true});await toggle.tap();await b('Save changes').tap();await sheet.waitFor({state:'hidden'});assert.deepEqual(patches,[{intensity:3},{nags_enabled:true}]);
  await b('Poke X').tap();await page.clock.fastForward(1500);await t(expected('A1_taps_1_2_grudging_strict')).waitFor();
  for(let i=0;i<30&&!events.some(e=>e.p_type==='nag_shown'&&e.p_payload?.rule_id==='A1_poke_flat');i++){await page.clock.fastForward(200);await new Promise(r=>setTimeout(r,25));}
  assert(events.some(e=>e.p_type==='nag_shown'&&e.p_payload?.line_id?.startsWith('A1_taps_1_2_grudging_strict')));
 }
 if(w===430){step='switch account';await b('Settings').tap();await b('Sign out').tap();await login('agenda@example.invalid','Agenda Birch');await t('Birch chat check').waitFor();await open();await start();await preview.getByTestId('x-tone-trust').getByText(/saved Trust 0/).waitFor();assert.equal(await r('Gentle tone preview').getAttribute('aria-checked'),'true');await b('Back to settings from tone preview').tap();await b('Done').tap();}
 assert.deepEqual(business,[]);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);console.log('PASS '+w+' actual settings voice preview, real banks, cancel/draft/save/cold readback, real chat voice, no sample events and owner isolation');
}catch(e){console.error('FAIL '+step,await page.locator('body').innerText().catch(()=>''),{patches,events,business,external,errors});await snap('failed').catch(()=>{});throw e;}finally{await ctx.close();await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
