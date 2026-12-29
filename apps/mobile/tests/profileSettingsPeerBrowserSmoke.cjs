const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-settings-peer-shots';
const owner='00000000-0000-4000-8000-000000000211',today='2026-12-24';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'settings-peer@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
const session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 for(const [w,h] of [[320,700],[390,844],[430,900]]){
  const contexts=[],patches=[],errors=[];
  let profile={user_id:owner,display_name:'Nora',gender:'unset',timezone:'Asia/Karachi',onboarded_at:today+'T00:00:00Z',prayer_location:null,intensity:2,nags_enabled:true,quiet_hours_start:null,quiet_hours_end:null,evening_review_time:null,morning_review_time:null},failNext=false;
  const create=async()=>{
   const ctx=await browser.newContext({viewport:{width:w,height:h},timezoneId:w===430?'UTC':'Asia/Karachi',isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'});contexts.push(ctx);
   const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(today+'T12:00:00+05:00')});
   await page.addInitScript(s=>{localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s));},session);
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    const reply=(data,status=200)=>route.fulfill({status,headers,json:data});
    if(method==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user;
    if(u.pathname.endsWith('/rest/v1/profiles')){
     if(method==='PATCH'){
      const fields=route.request().postDataJSON(),filters=Object.fromEntries(u.searchParams);patches.push({fields,filters});
      assert.equal(filters.user_id,'eq.'+owner);assert.equal(filters.timezone,'eq.Asia/Karachi');
      if(failNext){failNext=false;return reply({code:'XX000',message:'Temporary save error'},500);}
      const match=[...u.searchParams].filter(([k])=>k!=='select').every(([k,v])=>v==='is.null'?profile[k]===null:v.startsWith('eq.')?(typeof profile[k]==='object'?JSON.stringify(profile[k]):String(profile[k]))===v.slice(3):true);
      if(!match)return reply({code:'PGRST116',message:'The profile changed while you were editing.'},406);
      profile={...profile,...fields};return reply({user_id:owner});
     }data=profile;
    }
    if(u.pathname.endsWith('/rest/v1/user_state'))data={user_id:owner,level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.endsWith('/rpc/log_owned_event')){const a=route.request().postDataJSON();data={client_event_id:a.p_client_event_id,logged:true};}
    return reply(data);
   });
   await page.goto(site);await page.getByText(profile.display_name,{exact:true}).waitFor();
   return {page,b:name=>page.getByRole('button',{name,exact:true}),f:name=>page.getByRole('textbox',{name,exact:true}),r:name=>page.getByRole('radio',{name,exact:true}),sw:name=>page.getByRole('switch',{name,exact:true})};
  };
  const sheet=({page})=>page.getByRole('heading',{name:'Profile & Settings',exact:true});
  const open=async d=>{await d.b('Settings').tap();await sheet(d).waitFor()};
  const assertAnchor=async(d,name)=>{await d.page.waitForFunction(label=>{
    const sc=document.querySelector('[data-testid="settings-form-scroll"]'),row=document.querySelector('[aria-label="'+label+'"]');
    if(!sc||!row)return false;const a=sc.getBoundingClientRect(),b=row.getBoundingClientRect();
    return b.top>=a.top-2&&b.bottom<=a.bottom+2&&b.height>=44;
  },name);};
  const group=async(d,name)=>{const row=d.b(name);await row.waitFor();if(await row.getAttribute('aria-expanded')!=='true'){await row.tap();await assertAnchor(d,name);}assert.equal(await row.getAttribute('aria-expanded'),'true');};
  const save=async d=>{await d.b('Save changes').tap();await sheet(d).waitFor({state:'hidden'})};
  const close=async d=>{await d.b('Close settings').tap();await d.b('Discard changes and continue').tap();await sheet(d).waitFor({state:'hidden'})};
  try{
   const a=await create(),b=await create();
   await open(a);
   const headerPaint=async name=>a.b(name).evaluate(el=>({bg:getComputedStyle(el).backgroundColor,ink:getComputedStyle(el.querySelector('[data-testid^="settings-section-title-"]')).color}));
   const tones=await Promise.all(['Prayer and calendar settings','Reminder settings','Daily check-in settings','Optional local AI settings'].filter(n=>n!=='Optional local AI settings').map(headerPaint));
   assert.equal(new Set(tones.map(v=>v.bg)).size,3,'Calendar, reminders and check-ins remain visually distinct');
   const contrast=({bg,ink})=>{const l=s=>s.match(/[\d.]+/g).slice(0,3).map(v=>{const c=+v/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);const a=l(bg),b=l(ink);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);};
   assert(tones.every(t=>contrast(t)>=4.5));
   for(const [label,id] of [['Profile settings','cards'],['Prayer and calendar settings','agenda'],['Reminder settings','chat'],['Daily check-in settings','rest']]){const art=a.b(label).getByTestId('quest-glyph-'+id);await art.waitFor();const size=await art.boundingBox();assert(size&&size.width===28&&size.height===28,label+' art is visible and decorative');}
   if(await a.b('Optional local AI settings').count()){const guide=a.b('Optional local AI settings').getByTestId('quest-glyph-help');await guide.waitFor();assert((await guide.boundingBox()).width===28);}
   const clean=await a.page.getByText('No unsaved profile changes',{exact:true}).evaluate(el=>getComputedStyle(el).backgroundColor);
   const footer=await a.b('Done').boundingBox();assert(footer?.height>=44&&footer.y+footer.height<=h);await a.page.screenshot({path:out+'/settings-overview-'+w+'.png'});
   await a.f('Display name').fill('Nora edited');
   assert.notEqual(await a.page.getByText('Unsaved changes · Save changes to apply',{exact:true}).evaluate(el=>getComputedStyle(el).backgroundColor),clean);
   assert.equal(await a.f('Quiet hours start').count(),0,'Unrelated settings stay collapsed');
   if(w===430){await a.b('Reminder settings').focus();await a.page.keyboard.press('Enter');await a.page.getByTestId('settings-content-reminders').waitFor();await assertAnchor(a,'Reminder settings');}else await group(a,'Reminder settings');
   const phoneStatus=a.page.getByTestId('phone-alert-status');await phoneStatus.waitFor();
   // Do not scroll into this heading before checking. Opening a different
   // section must not land below the first phone-permission explanation.
   await a.page.waitForFunction(()=>{
     const sc=document.querySelector('[data-testid="settings-form-scroll"]'),heading=document.querySelector('[data-testid="phone-alert-heading"]');
     if(!sc||!heading)return false;const a=sc.getBoundingClientRect(),b=heading.getBoundingClientRect();
     return b.top>=a.top&&b.bottom<=a.bottom;
   });await a.page.screenshot({path:out+'/reminder-opening-'+w+'.png'});
   assert.equal(await phoneStatus.getByTestId('phone-alert-heading').innerText(),'Phone alerts · browser');assert.match(await phoneStatus.innerText(),/cannot deliver phone alerts/);
   assert.equal(await phoneStatus.getByTestId('phone-alert-saved').innerText(),'Saved X reminders: On');
   assert.equal(await phoneStatus.getByTestId('phone-alert-draft').count(),0);
   assert.equal(await phoneStatus.getByRole('button').count(),0,'Browser cannot request native permission');
   const reminderTarget=await a.sw('X reminders').boundingBox();assert(reminderTarget&&reminderTarget.height>=44&&reminderTarget.width>=44,'Reminder switch target is reachable');await a.f('Quiet hours start').fill('25:00');await a.f('Quiet hours end').fill('07:00');
   await group(a,'Profile settings');assert.equal(await a.f('Display name').inputValue(),'Nora edited');await a.b('Save changes').tap();
   await a.page.getByText(/Quiet hours must be in 24-hour/).waitFor();assert.equal(await a.b('Reminder settings').getAttribute('aria-expanded'),'true');
   assert.equal(patches.length,0,'Collapsed invalid values must not be silently saved');
   await a.f('Quiet hours start').fill('');await a.f('Quiet hours end').fill('');assert.equal(await a.page.getByText(/Quiet hours must be in 24-hour/).count(),0,'Corrected validation must not leave a stale error');await group(a,'Profile settings');
   assert.equal(await a.f('Display name').inputValue(),'Nora edited');assert.deepEqual(await a.b('Save changes').boundingBox(),footer);
   await a.page.screenshot({path:out+'/profile-focus-'+w+'.png'});
   await group(a,'Prayer and calendar settings');await a.b('Review timezone change').scrollIntoViewIfNeeded();const oldY=await a.page.getByTestId('settings-form-scroll').evaluate(el=>el.scrollTop);if(w===430){await a.b('Review timezone change').focus();await a.page.keyboard.press('Enter');}else await a.b('Review timezone change').tap();
   const leave=a.page.getByTestId('settings-unsaved-review');await leave.waitFor();await a.page.screenshot({path:out+'/settings-leave-review-'+w+'.png'});
   assert.equal(await a.page.getByRole('heading',{name:'Time zone review'}).count(),0);
   await a.b('Keep editing').tap();await leave.waitFor({state:'hidden'});assert.equal(await a.b('Prayer and calendar settings').getAttribute('aria-expanded'),'true');
   await a.page.waitForFunction(y=>Math.abs(document.querySelector('[data-testid="settings-form-scroll"]').scrollTop-y)<8,oldY);if(w===430)await a.page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Review timezone change');await group(a,'Profile settings');
   assert.equal(await a.f('Display name').inputValue(),'Nora edited');assert.equal(patches.length,0);
   // A second real app context edits four controls while the first editor is open.
   await open(b);await group(b,'Reminder settings');await b.sw('X reminders').tap();await b.page.getByTestId('phone-alert-draft').waitFor();assert.equal(await b.page.getByTestId('phone-alert-saved').innerText(),'Saved X reminders: On');assert.equal(await b.page.getByTestId('phone-alert-draft').innerText(),'Draft: Off · Save changes to apply.');assert.equal(patches.length,0);await b.r('Gentle').tap();await group(b,'Prayer and calendar settings');const prayerTarget=await b.sw('Daily Prayer Tracker').boundingBox();assert(prayerTarget&&prayerTarget.height>=44&&prayerTarget.width>=44,'Prayer switch target is reachable');await b.sw('Daily Prayer Tracker').tap();await group(b,'Reminder settings');assert.equal(await b.r('Gentle').getAttribute('aria-checked'),'true');await b.page.screenshot({path:out+'/settings-reminders-'+w+'.png'});
   await b.f('Quiet hours start').fill('22:00');await b.f('Quiet hours end').fill('07:00');await save(b);
   assert.deepEqual(patches[0].fields,{nags_enabled:false,intensity:1,prayer_location:{enabled:false,method:1,school:1},quiet_hours_start:'22:00:00',quiet_hours_end:'07:00:00'});
   assert.equal(patches[0].filters.nags_enabled,'eq.true');assert.equal(patches[0].filters.quiet_hours_start,'is.null');assert.equal(patches[0].filters.quiet_hours_end,'is.null');
   await save(a);assert.deepEqual(patches[1].fields,{display_name:'Nora edited'});
   assert.equal(profile.nags_enabled,false);assert.equal(profile.intensity,1);assert.equal(profile.prayer_location.enabled,false);assert.equal(profile.quiet_hours_start,'22:00:00');assert.equal(profile.quiet_hours_end,'07:00:00');
   await open(a);await a.f('Display name').fill('Stale name');
   await b.page.reload();await b.page.getByText('Nora edited',{exact:true}).waitFor();await open(b);await b.f('Display name').fill('Peer name');await save(b);
   await a.b('Save changes').tap();await a.page.getByText(/These settings changed on another device/).waitFor();
   assert.equal(profile.display_name,'Peer name');assert.deepEqual(patches[3].fields,{display_name:'Stale name'});assert.equal(patches[3].filters.display_name,'eq.Nora edited');
   await a.page.screenshot({path:out+'/stale-'+w+'.png'});await close(a);
   await a.page.reload();await a.page.getByText('Peer name',{exact:true}).waitFor();await open(a);await a.b('Done').tap();await sheet(a).waitFor({state:'hidden'});assert.equal(patches.length,4,'Clean Settings close must not write');
   // A half of a quiet-hour interval is not independent. Both old clocks must match.
   await open(a);await group(a,'Reminder settings');await a.f('Quiet hours start').fill('21:00');
   await open(b);await group(b,'Reminder settings');await b.f('Quiet hours end').fill('08:00');await save(b);
   await a.b('Save changes').tap();await a.page.getByText(/These settings changed on another device/).waitFor();
   assert.equal(profile.quiet_hours_start,'22:00:00');assert.equal(profile.quiet_hours_end,'08:00:00');
   assert.equal(patches[5].filters.quiet_hours_start,'eq.22:00:00');assert.equal(patches[5].filters.quiet_hours_end,'eq.07:00:00');await close(a);
   // Explicit change after failure retains draft and retries just that field.
   await a.page.reload();await a.page.getByText('Peer name',{exact:true}).waitFor();await open(a);await group(a,'Reminder settings');await a.r('Direct').tap();failNext=true;
   await a.b('Save changes').tap();await a.page.getByText('Temporary save error',{exact:true}).waitFor();assert.equal(profile.intensity,1);
   await save(a);assert.equal(profile.intensity,3);assert.deepEqual(patches[6].fields,{intensity:3});assert.deepEqual(patches[7].fields,{intensity:3});
   assert.equal(profile.nags_enabled,false);assert.equal(profile.prayer_location.enabled,false);
   await open(a);await group(a,'Reminder settings');assert.equal(await a.r('Direct').getAttribute('aria-checked'),'true');assert.equal(await a.page.getByTestId('phone-alert-saved').innerText(),'Saved X reminders: Off');assert.equal(await a.page.getByTestId('phone-alert-draft').count(),0);await a.page.screenshot({path:out+'/saved-'+w+'.png'});await a.b('Close settings').tap();await sheet(a).waitFor({state:'hidden'});
   // Leaving for the actual account-data route must not silently discard an edit.
   await open(a);await a.f('Display name').fill('Saved before privacy');
   await a.b('Your data & privacy').tap();await leave.waitFor();assert.equal(patches.length,8);
   await a.b('Save changes and continue').tap();await a.page.getByRole('heading',{name:'Your data',exact:true}).waitFor();
   assert.equal(profile.display_name,'Saved before privacy');assert.deepEqual(patches[8].fields,{display_name:'Saved before privacy'});
   assert.equal(patches[8].filters.display_name,'eq.Peer name');
   // A zero-length window never silences anything. The actual form must not
   // write that misleading interval, including when a different section is open.
   await a.page.reload();await a.page.getByRole('heading',{name:'Your data',exact:true}).waitFor();await a.b('Settings').tap();await sheet(a).waitFor();await group(a,'Reminder settings');
   const quiet=a.page.getByTestId('quiet-hours-summary');
   await quiet.getByText('10h quiet time · overnight',{exact:true}).waitFor();
   await a.f('Quiet hours end').fill('22:00');await quiet.getByText('No quiet time · identical clocks').waitFor();
   const invalidPaint=await quiet.evaluate(e=>({bg:getComputedStyle(e).backgroundColor,ink:getComputedStyle(e.querySelector('div')).color}));assert(contrast(invalidPaint)>=4.5);
   await quiet.scrollIntoViewIfNeeded();await a.page.screenshot({path:out+'/quiet-identical-'+w+'.png'});
   await group(a,'Profile settings');await a.b('Save changes').tap();await a.page.getByText(/Quiet hours need different start and end times/).waitFor();
   assert.equal(patches.length,9);assert.equal(profile.quiet_hours_end,'08:00:00');
   await a.f('Quiet hours end').fill('07:00');await quiet.getByText('9h quiet time · overnight',{exact:true}).waitFor();
   const windowPaint=await quiet.evaluate(e=>({bg:getComputedStyle(e).backgroundColor,ink:getComputedStyle(e.querySelector('div')).color}));assert(contrast(windowPaint)>=4.5);assert.notEqual(windowPaint.bg,invalidPaint.bg);
   await quiet.scrollIntoViewIfNeeded();await a.page.screenshot({path:out+'/quiet-overnight-'+w+'.png'});
   const clear=await a.b('Clear quiet hours').boundingBox();assert(clear&&clear.height>=44);
   await save(a);assert.deepEqual(patches[9].fields,{quiet_hours_start:'22:00:00',quiet_hours_end:'07:00:00'});
   // Existing identical saved clocks remain untouched on unrelated edits, but
   // they are never labelled as an active quiet window. Explicit clearing is atomic.
   profile={...profile,quiet_hours_start:'22:00:00',quiet_hours_end:'22:00:00'};
   await a.page.reload();await a.page.getByText('Saved before privacy',{exact:true}).waitFor();await open(a);await group(a,'Reminder settings');await quiet.getByText('No quiet time · identical clocks').waitFor();
   await a.r('Gentle').tap();await save(a);assert.deepEqual(patches[10].fields,{intensity:1});
   assert.equal(profile.quiet_hours_start,'22:00:00');assert.equal(profile.quiet_hours_end,'22:00:00');
   await open(a);await group(a,'Reminder settings');await a.b('Clear quiet hours').tap();await quiet.getByText('Quiet hours off').waitFor();await save(a);
   assert.deepEqual(patches[11].fields,{quiet_hours_start:null,quiet_hours_end:null});assert.equal(patches[11].filters.quiet_hours_start,'eq.22:00:00');assert.equal(patches[11].filters.quiet_hours_end,'eq.22:00:00');
   // A malformed read is not a new requested clock. Repair requires an explicit edit,
   // and unrelated settings must not overwrite the untouched returned value.
   profile={...profile,morning_review_time:'24:00:00',evening_review_time:'21:00:00'};
   await a.page.reload();await a.page.getByText('Saved before privacy',{exact:true}).waitFor();await open(a);
   await group(a,'Daily check-in settings');await a.page.getByTestId('settings-checkin-guide').getByText('In-app only · Asia/Karachi',{exact:true}).waitFor();
   assert.equal(await a.f('Morning check-in time').inputValue(),'24:00');assert.equal(await a.f('Evening review time').inputValue(),'21:00');await a.b('Done').tap();await sheet(a).waitFor({state:'hidden'});assert.equal(patches.length,12);
   await open(a);await a.f('Display name').fill('Unrelated clock-safe edit');await save(a);assert.deepEqual(patches[12].fields,{display_name:'Unrelated clock-safe edit'});assert.equal(profile.morning_review_time,'24:00:00');
   await open(a);await group(a,'Daily check-in settings');await a.f('Morning check-in time').fill('25:00');await group(a,'Profile settings');await a.b('Save changes').tap();await a.page.getByText(/Enter a morning check-in time/).waitFor();assert.equal(await a.b('Daily check-in settings').getAttribute('aria-expanded'),'true');assert.equal(patches.length,13);
   await a.f('Morning check-in time').fill('08:00');await save(a);assert.deepEqual(patches[13].fields,{morning_review_time:'08:00:00'});assert.equal(patches[13].filters.morning_review_time,'eq.24:00:00');assert.equal(profile.evening_review_time,'21:00:00');
   assert.deepEqual(errors,[]);console.log(w+'px grouped Settings: fixed Save, hidden invalid-clock reveal, preserve section edits, explicit leave review, exact save-and-go, two real contexts, no-op, stale peer/CAS and retry PASS');
  }catch(e){console.error('Settings peer failure',w,await contexts[0]?.pages()[0]?.locator('body').innerText().catch(()=>''));throw e;}
  finally{for(const ctx of contexts)await ctx.close()}
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1})
