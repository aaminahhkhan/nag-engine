const {openSettingsSection}=require('./settingsNavigation.cjs');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/';
const out=process.env.LIFEQUEST_QA_SHOTS;
if(out)require('node:fs').mkdirSync(out,{recursive:true});
const today='2026-12-23',next='2026-12-24',zone='Asia/Karachi';
const user={id:'00000000-0000-4000-8000-000000000121',aud:'authenticated',role:'authenticated',email:'prayers@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
const session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const timings={TimeZone:zone,Fajr:'05:10',Sunrise:'07:00',Dhuhr:'12:00',Asr:'15:25',Maghrib:'17:15',Isha:'18:45',NextFajr:'05:11'};
const clockRows=[['fajr','Fajr','Sunrise'],['dhuhr','Dhuhr','Asr'],['asr','Asr','Maghrib'],['maghrib','Maghrib','Isha'],['isha','Isha','NextFajr']];
const rows=(day,t)=>clockRows.map(([prayer,start,end])=>({id:day+'-'+prayer,prayer,occurrence_date:day,status:prayer==='fajr'?'done':'pending',window_start:new Date(day+'T'+t[start]+':00+05:00').toISOString(),window_end:new Date((end==='NextFajr'?new Date(Date.parse(day+'T00:00:00Z')+86400000).toISOString().slice(0,10):day)+'T'+t[end]+':00+05:00').toISOString(),xp_awarded:prayer==='fajr'?10:0,coins_awarded:0,marked_at:null,within_window:null}));
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.LIFEQUEST_QA_CHROMIUM?{executablePath:process.env.LIFEQUEST_QA_CHROMIUM}:{})});
 try{for(const [width,height] of [[320,700],[390,844],[430,900]]){
   const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,timezoneId:width===430?'UTC':zone,locale:'en-GB',reducedMotion:width===430?'reduce':'no-preference'});
   const page=await ctx.newPage(),errors=[],external=[],previews=[],saves=[],profileWrites=[],prayerWrites=[];
   let releaseInitialAgenda,initialAgendaHeld=false;const initialAgendaGate=new Promise(resolve=>{releaseInitialAgenda=resolve;});
   try{
   let currentDay=today,profile={display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:today+'T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
   let days={},wrongZone=true,failSave=true,outage=false;
   page.on('pageerror',e=>errors.push(e.message));
   await page.clock.install({time:new Date(today+'T16:00:00+05:00')});
   await page.addInitScript(s=>{if(location.hostname==='127.0.0.1')localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s));},session);
   await ctx.route('**/*',async route=>{
     const u=new URL(route.request().url());
     if(u.origin===new URL(site).origin)return route.continue();
     if(u.host!=='lifequest-demo.invalid'){external.push(u.host);return route.abort();}
     const method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
     if(method==='OPTIONS')return route.fulfill({status:200,headers});
     const reply=(json,status=200)=>route.fulfill({status,headers,json});
     let data=[];
     if(u.pathname==='/auth/v1/user')data=user;
     if(u.pathname.endsWith('/rest/v1/profiles')){
       if(method==='PATCH'){profileWrites.push(route.request().postDataJSON());profile={...profile,...profileWrites.at(-1)};return reply({user_id:user.id});}
       data=profile;
     }
     if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:0,trust:20,streak_current:0,streak_best:0,shutdowns_today:0};
     if(u.pathname.endsWith('/rest/v1/prayer_occurrences')){
       assert.equal(u.searchParams.get('user_id'),'eq.'+user.id);
       data=days[u.searchParams.get('occurrence_date')?.slice(3)]??[];
     }
     if(u.pathname.endsWith('/rest/v1/prayer_daily_locks'))data={locked:false,early_attempts:0,locked_until:null};
     if(u.pathname.endsWith('/functions/v1/prayer-times')){
       const args=route.request().postDataJSON();assert.equal(args.expected_owner,user.id);assert.equal(args.expected_zone,zone);previews.push(args);
       if(outage)return reply({error:'Synthetic provider outage'},503);
       const choice=args.lat===undefined?profile.prayer_location:args;
       const t={...timings,Asr:choice.lat===31.52?'15:30':'15:25'};
       if(wrongZone){wrongZone=false;t.TimeZone='America/New_York';}
       return reply({date:args.date,lat_rounded:choice.lat,lng_rounded:choice.lng,method:choice.method,school:choice.school,times:t});
     }
     if(u.pathname.includes('/rpc/')){
       const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON()??{};
       data={};
       if(action==='review_prayer_location')data={user_id:user.id,timezone:zone,location:profile.prayer_location,today:currentDay,day:days[currentDay]?.length?next:currentDay};
       if(action==='save_reviewed_prayer_location'){
         saves.push(args);assert.equal(args.p_expected_timezone,zone);assert.deepEqual(args.p_expected_location,profile.prayer_location);
         assert.equal(args.p_day,days[currentDay]?.length?next:currentDay);
         if(failSave){failSave=false;return reply({message:'Synthetic stale review'},409);}
         const loc={enabled:true,lat:args.p_lat,lng:args.p_lng,method:args.p_method,school:args.p_school,effective_date:args.p_day};
         profile={...profile,prayer_location:loc};
         if(args.p_day===currentDay)days[currentDay]=rows(currentDay,args.p_times);
         data={user_id:user.id,day:args.p_day,location:loc};
       }
       if(action==='ensure_occurrences'&&!initialAgendaHeld){initialAgendaHeld=true;await initialAgendaGate;}
       if(action==='ensure_prayer_occurrences'){assert.equal(args.p_date,currentDay);if(!days[currentDay])days[currentDay]=rows(currentDay,{...timings,Asr:profile.prayer_location.lat===31.52?'15:30':'15:25'});data=5;}
       if(['mark_prayer','unmark_prayer','x_rewards_action'].includes(action))prayerWrites.push(action);
     }
     return reply(data);
   });
   await page.goto(site+'#/dev'); // release route guard
   await page.getByRole('button',{name:'Settings',exact:true}).waitFor();
   const setup=page.getByRole('button',{name:'Set prayer location',exact:true});
   // The actual primary card changes its geometry when the initial Agenda
   // load finishes. The old product exposed an actionable prayer button
   // before that change; a real touch could land on the moving layout.
   await page.getByText('Nora',{exact:true}).waitFor();await setup.waitFor();
   try{assert.equal(await setup.isEnabled(),false,'Prayer setup must not be actionable during the initial calendar load');assert.equal(previews.length,0);}
   finally{releaseInitialAgenda();}
   await setup.tap();
   const modal=page.getByTestId('prayer-location-settings');
   await modal.getByRole('heading',{name:'Prayer location',exact:true}).waitFor();await page.clock.runFor(220);
   const dock=modal.getByTestId('prayer-location-action-dock'),body=modal.getByTestId('prayer-location-scroll');
   const fixedAction=async name=>{const b=dock.getByRole('button',{name,exact:true}),r=await b.boundingBox();assert(r&&r.height>=44&&r.y>=0&&r.y+r.height<=height,'Fixed action is visible and accessible: '+name);assert(await b.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}),'Action is not covered');return r;};
   const formAction=await fixedAction('Review prayer times');await body.evaluate(el=>{el.scrollTop=el.scrollHeight;});await page.clock.runFor(150);assert.deepEqual(await fixedAction('Review prayer times'),formAction,'Review action stays visible when form scrolls');await body.evaluate(el=>{el.scrollTop=0;});
   if(out)await page.screenshot({path:out+'/prayer-form-'+width+'.png'});
   await modal.getByRole('button',{name:'Review prayer times',exact:true}).tap();
   await modal.getByText(/Enter valid latitude/).waitFor();assert.equal(previews.length,0);
   const city=modal.getByRole('radio',{name:'Faisalabad',exact:true});await city.tap();assert.equal(await city.getAttribute('aria-checked'),'true');
   const color=await city.evaluate(el=>getComputedStyle(el).backgroundColor);assert.notEqual(color,await modal.getByRole('radio',{name:'Lahore',exact:true}).evaluate(el=>getComputedStyle(el).backgroundColor),'Selection is visually distinct');
   await modal.getByRole('button',{name:'Review prayer times',exact:true}).tap();
   await modal.getByText(/timetable does not match/).waitFor();assert.equal(saves.length,0);
   await modal.getByRole('button',{name:'Review prayer times',exact:true}).tap();
   await page.getByTestId('review-prayer-timetable').waitFor();await fixedAction('Confirm prayer location');await fixedAction('Discard review');
   await modal.getByText('05:10 – 07:00 sunrise',{exact:true}).waitFor();
   await modal.getByText('18:45 – 05:11 next day',{exact:true}).waitFor();
   assert.equal(profile.prayer_location,null);assert.equal(saves.length,0);
   await modal.getByRole('button',{name:'Discard review',exact:true}).tap();
   await page.getByTestId('review-prayer-timetable').waitFor({state:'hidden'});
   await modal.getByRole('button',{name:'Review prayer times',exact:true}).tap();
   await page.getByTestId('review-prayer-timetable').waitFor();
   if(out)await page.screenshot({path:out+'/prayer-review-'+width+'.png'});
   await modal.getByRole('button',{name:'Confirm prayer location',exact:true}).tap();
   await modal.getByText(/save could not be confirmed/).waitFor();assert.equal(profile.prayer_location,null);
   await modal.getByRole('button',{name:'Review prayer times',exact:true}).tap();
   await page.getByTestId('review-prayer-timetable').waitFor();
   await modal.getByRole('button',{name:'Confirm prayer location',exact:true}).tap();
   await modal.getByText(/Location saved from/).waitFor();
   assert.equal(profile.prayer_location.lat,31.45);assert.equal(days[today].length,5);
   await fixedAction('Done');await modal.getByRole('button',{name:'Done',exact:true}).tap();
   await page.getByRole('checkbox',{name:/Asr/}).waitFor();
   const original=JSON.stringify(days[today]);const previousCount=previews.length;
   await page.reload();await page.getByRole('checkbox',{name:/Asr/}).waitFor();
   assert.equal(previews.length,previousCount,'saved day does not depend on provider');
   await page.getByRole('button',{name:'Settings',exact:true}).tap();
   await page.getByRole('textbox',{name:'Display name',exact:true}).fill('Unsaved name');
   assert.equal(await page.getByText('Developer tools',{exact:true}).count(),0);
   await openSettingsSection(page,'calendar');await page.getByRole('button',{name:'Prayer location',exact:true}).tap();
   await modal.getByRole('radio',{name:'Lahore',exact:true}).tap();
   await modal.getByRole('button',{name:'Review prayer times',exact:true}).tap();
   await modal.getByText(/Today’s recorded timetable stays as it is/).waitFor();
   await modal.getByRole('button',{name:'Confirm prayer location',exact:true}).tap();
   await modal.getByText(/Location saved from/).waitFor();
   assert.equal(profile.prayer_location.effective_date,next);assert.equal(JSON.stringify(days[today]),original);
   await modal.getByRole('button',{name:'Done',exact:true}).tap();
   await openSettingsSection(page,'profile');await page.getByRole('textbox',{name:'Display name',exact:true}).waitFor();
   assert.equal(await page.getByRole('textbox',{name:'Display name',exact:true}).inputValue(),'Unsaved name');
   await page.getByRole('button',{name:'Close settings',exact:true}).tap();
   await page.getByRole('button',{name:'Discard changes and continue',exact:true}).tap();
   currentDay=next;outage=true;
   await page.clock.setSystemTime(new Date(next+'T16:00:00+05:00'));
   await page.reload();
   await page.getByText(/Verified prayer times are unavailable/).waitFor();
   assert.equal(await page.getByRole('checkbox',{name:/Asr/}).count(),0,'no stale prior-day prayer controls');
   outage=false;
   await page.getByRole('button',{name:'Refresh',exact:true}).tap();
   await page.getByRole('checkbox',{name:/Asr/}).waitFor();
   assert.equal(days[next].length,5);assert.equal(JSON.stringify(days[today]),original);
   assert.deepEqual(profileWrites,[],'location never overwrites general profile');
   assert.deepEqual(prayerWrites,[],'review never marks prayers or grants rewards');
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   console.log(width+'px Prayer location: real Home/Settings review, invalid and wrong zone, stale receipt, saved timetable, future change, isolated draft and outage/retry PASS');
   }catch(e){if(out)await page.screenshot({path:out+'/prayer-location-failure-'+width+'.png'}).catch(()=>{});console.error(width+'px prayer UI',await page.locator('body').innerText().catch(()=>''),{errors,previews:previews.length,saves:saves.length});throw e;}finally{releaseInitialAgenda();await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
