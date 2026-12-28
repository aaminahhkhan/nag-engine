const {openSettingsSection}=require('./settingsNavigation.cjs');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/';
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-tz-review-shots';fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true,channel:process.env.LIFEQUEST_QA_BROWSER_CHANNEL||undefined});
 try{
 for(const [width,height] of [[360,780],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width,height},timezoneId:'Asia/Karachi',isMobile:true,hasTouch:true,locale:'en-GB'});
  try {
   const page=await ctx.newPage();const errors=[],writes=[],reviews=[];
   page.on('pageerror',e=>errors.push(e.message));
   const today='2027-03-10',user={id:'00000000-0000-4000-8000-000000000151',aud:'authenticated',role:'authenticated',email:'timezone-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
   const fixture={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
   const profile={display_name:'Nora',gender:'unset',timezone:'Asia/Karachi',onboarded_at:today+'T00:00:00Z',prayer_location:{enabled:false},intensity:2,nags_enabled:false,quiet_hours_start:'23:00:00',quiet_hours_end:'07:00:00'};
   const med={version:1,records:[],reminders:[{id:'sample',name:'Fictional medication',dose:'as written',unit:'unit',instructions:'',source:'sample label',times:['09:00'],startDate:today,endDate:null,active:true,createdAt:today+'T00:00:00Z',timeZone:'Asia/Karachi'}]};
   await page.clock.install({time:new Date('2027-03-10T16:00:00Z')});
   await page.addInitScript(({fixture,med})=>{
    if(location.hostname!=='127.0.0.1')return;
    const uid=fixture.user.id;
    localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(fixture));
    if(!localStorage.getItem('@lifequest/medications/v1/'+uid))localStorage.setItem('@lifequest/medications/v1/'+uid,JSON.stringify(med));
    if(!localStorage.getItem('@lifequest/project-cards/v1/'+uid))localStorage.setItem('@lifequest/project-cards/v1/'+uid,JSON.stringify([{
      id:'exam',title:'Practice exam',kind:'exam',dueDate:'2027-03-21',nextStep:'Arrays',progress:[],
      studyPlan:{targetMinutes:30,sessions:[{id:'session',day:'2027-03-11',topic:'Arrays',minutes:30,complete:false,onAgenda:true,reminderTime:'10:00'}]},
    }]));
    if(!localStorage.getItem('@lifequest/protected-time/v1/'+uid))localStorage.setItem('@lifequest/protected-time/v1/'+uid,JSON.stringify({version:1,entries:[{id:'rest',kind:'rest',title:'Rest after class',day:'2027-03-11',time:'15:00',minutes:30},{id:'faith',kind:'prayer',title:'Asr prayer break',day:'2027-03-11',time:'16:00',minutes:15,prayerWindow:{id:'sample-asr',prayer:'asr',date:'2027-03-11',zone:'Asia/Karachi',startsAt:'2027-03-11T10:30Z',endsAt:'2027-03-11T12:00Z'}},{id:'exam-sitting',kind:'exam',title:'Networks exam sitting',day:'2027-03-12',time:'01:00',minutes:120,examZone:'Asia/Karachi'}]}));
   },{fixture,med});
   let fail=true;
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(method==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user;
    if(u.pathname.endsWith('/rest/v1/profiles'))data=profile;
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:0,coins:0,trust:20,streak_current:0,streak_best:0,shutdowns_today:0};
    if(method==='PATCH'||method==='DELETE'||method==='PUT')writes.push(u.pathname);
    if(u.pathname.includes('/rpc/')){
      const action=u.pathname.split('/').at(-1);
      if(action==='review_profile_timezone'){
        const req=route.request().postDataJSON();reviews.push(req);
        assert.deepEqual(req,{p_target_zone:'America/New_York'});
        if(fail){fail=false;return route.fulfill({status:503,headers,json:{message:'Fixture review unavailable'}});}
        data={owner:user.id,profileZone:'Asia/Karachi',targetZone:'America/New_York',checkedAt:'2027-03-10T16:00:00Z',
          oldDay:today,targetDay:today,reviewRevision:'a'.repeat(32),complete:true,pendingCount:2,routineCount:1,settledCount:4,savedPrayerCount:5,
          prayersEnabled:true,prayerLocationConfigured:true,quietStart:'23:00',quietEnd:'07:00',
          pending:[{id:'future',taskId:'task1',title:'Flight check-in',day:'2027-03-12',scheduledAt:'2027-03-11T20:00:00Z',minutes:15},
            {id:'untimed',taskId:'task2',title:'Read notes',day:'2027-03-12',scheduledAt:null,minutes:20}],
          routines:[{id:'routine',title:'Early revision',clock:'02:30:00',minutes:20,days:[7],createdAt:'2027-02-01T00:00:00Z'}]};
      }else{
        if(/(apply_profile_timezone|apply_reviewed_profile_timezone|save.*timezone|complete_occurrence|uncomplete_occurrence|move_one_off_task|move_reviewed_one_off_task|create_task|create_reviewed_task|mark_prayer)/.test(action))writes.push(action);
        data={};
      }
    }
    await route.fulfill({status:200,headers,json:data});
   });
   const btn=name=>page.getByRole('button',{name,exact:true});
   await page.goto(site);
   await btn('Settings').tap();
   await openSettingsSection(page,'calendar');await btn('Review timezone change').tap();
   await page.getByRole('heading',{name:'Time zone review',exact:true}).waitFor();
   const input=page.getByRole('textbox',{name:'Proposed timezone',exact:true});
   assert.equal(await input.inputValue(),'Asia/Karachi');
   await input.fill('Not/AZone');
   assert.equal(await btn('Review timezone impact').isEnabled(),false);
   assert.equal(reviews.length,0);
   await btn('Select time zone America/New_York').tap();
   await btn('Review timezone impact').tap();
   await page.getByText('Could not review the saved schedule. Nothing changed.',{exact:true}).waitFor();
   await btn('Review timezone impact').tap();
   const report=page.getByTestId('timezone-impact-review');await report.waitFor();
   await report.getByText('Flight check-in',{exact:true}).waitFor();
   const fixed=report.getByTestId('timezone-impact-one-off-future');
   await fixed.getByText('Before: 2027-03-12 · 01:00',{exact:true}).waitFor();
   await fixed.getByText('Proposed: 2027-03-11 · 15:00',{exact:true}).waitFor();
   await report.getByText(/Missing or repeated local clock on 2027-03-14/).waitFor();
   await report.getByText('Practice exam · Arrays',{exact:true}).waitFor();
   await report.getByText('Rest after class',{exact:true}).waitFor();
   const faith=report.getByTestId('timezone-impact-protected-faith');
   await faith.getByText('Before: 2027-03-11 · 16:00',{exact:true}).waitFor();
   await faith.getByText('Proposed: 2027-03-11 · 06:00',{exact:true}).waitFor();
   await faith.getByText(/exact saved prayer break stays fixed in its original Asia\/Karachi/).waitFor();
   const exam=report.getByTestId('timezone-impact-protected-exam-sitting');
   await exam.getByText('Before: 2027-03-12 · 01:00 – 2027-03-12 · 03:00',{exact:true}).waitFor();
   await exam.getByText('Proposed: 2027-03-11 · 15:00 – 2027-03-11 · 17:00',{exact:true}).waitFor();
   await exam.getByText('Local date changes',{exact:true}).waitFor();
   await exam.getByText('Fixed exam sitting',{exact:true}).waitFor();
   assert.equal(await exam.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(243, 221, 211)');
   assert.equal(await exam.getByText('Networks exam sitting',{exact:true}).evaluate(el=>getComputedStyle(el).color),'rgb(107, 59, 60)');
   await exam.getByText(/exact saved exam sitting stays fixed in its original Asia\/Karachi/).waitFor();
   await report.getByText(/“Rest after class” on 2027-03-11 would newly overlap fixed exam “Networks exam sitting”/).waitFor();
   await exam.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/'+width+'-pinned-exam-zone.png'});
   await report.getByText('1 medication schedule pinned to Asia/Karachi',{exact:true}).waitFor();
   await report.getByText(/4 completed\/skipped task records and 5 saved current or later prayer windows/).waitFor();
   await report.getByText(/A safe, reviewed calendar-transition save is not enabled yet/).waitFor();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await page.screenshot({path:out+'/'+width+'-timezone-review.png'});
   assert.deepEqual(writes,[]);assert.equal(reviews.length,2);
   await input.fill('UTC');assert.equal(await report.count(),0);
   assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).reminders[0].timeZone,'@lifequest/medications/v1/'+user.id),'Asia/Karachi');
   await btn('Settings').tap();
   await page.getByRole('heading',{name:'Profile & Settings',exact:true}).waitFor();await openSettingsSection(page,'calendar');
   await page.getByText(/Saved time zone: Asia\/Karachi/).waitFor();
   assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
   console.log(width+'px: reviewed cloud/local timezone impacts, fixed instant/date, DST, local study/protected/medication, failure/retry and no writes passed');
  }finally{await ctx.close();}
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
