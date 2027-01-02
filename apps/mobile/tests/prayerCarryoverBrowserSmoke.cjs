const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/';
const today='2026-12-23',prior='2026-12-22',zone='Asia/Karachi';
const user={id:'00000000-0000-4000-8000-000000000141',aud:'authenticated',role:'authenticated',email:'carryover@example.invalid',app_metadata:{},user_metadata:{},created_at:prior+'T00:00:00Z'};
const session={access_token:'fixture-night-test',refresh_token:'fixture-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const previous={id:'last-night-isha',prayer:'isha',occurrence_date:prior,status:'pending',window_start:prior+'T14:00:00.000Z',window_end:today+'T00:10:00.000Z',xp_awarded:0,coins_awarded:0,marked_at:null,within_window:null};
const current=()=>[['fajr','00:10','02:00'],['dhuhr','07:00','10:25'],['asr','10:25','12:15'],['maghrib','12:15','13:45'],['isha','13:45','23:59']].map(([prayer,start,end])=>({id:'today-'+prayer,prayer,occurrence_date:today,status:'pending',window_start:today+'T'+start+':00.000Z',window_end:today+'T'+end+':00.000Z',xp_awarded:0,coins_awarded:0,marked_at:null,within_window:null}));
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.LIFEQUEST_QA_CHROMIUM?{executablePath:process.env.LIFEQUEST_QA_CHROMIUM}:{})});
 try{for(const [w,h] of [[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone});
  try{
   const page=await ctx.newPage(),errors=[],marks=[],shown=[],history=[];let before={...previous},rows=[],outage=true,clock='01:00';
   page.on('pageerror',e=>errors.push(e.message));
   await page.clock.install({time:new Date(today+'T01:00:00+05:00')});
   await page.addInitScript(s=>{if(location.hostname==='127.0.0.1')localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s));},session);
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    const reply=(json,status=200)=>route.fulfill({status,headers,json});
    if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user;
    if(u.pathname.endsWith('/rest/v1/profiles'))data={display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:prior+'T00:00:00Z',prayer_location:{enabled:true,lat:31.45,lng:73.14,method:1,school:1},intensity:2,nags_enabled:true,quiet_hours_start:null,quiet_hours_end:null};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:0,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.endsWith('/rest/v1/prayer_occurrences')){
      assert.equal(u.searchParams.get('user_id'),'eq.'+user.id);
      const day=u.searchParams.get('occurrence_date');
      data=day==='eq.'+prior?[before]:day==='eq.'+today?rows:[];
    }
    if(u.pathname.endsWith('/rest/v1/prayer_daily_locks'))data={locked:false,early_attempts:0,locked_until:null};
    if(u.pathname.endsWith('/functions/v1/prayer-times'))return outage?reply({error:'synthetic outage'},503):reply({ok:true});
    if(u.pathname.endsWith('/rest/v1/events')){data=history.slice().sort((a,b)=>b.received_at.localeCompare(a.received_at)||b.id.localeCompare(a.id));}
    if(u.pathname.includes('/rpc/')){
      const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON()??{};data={};
      if(action==='ensure_prayer_occurrences'){assert.equal(args.p_date,today);rows=current();data=5;}
      if(action==='mark_prayer'||action==='unmark_prayer'){
        assert.equal(args.p_date,prior,'Never change the current day when marking last night');
        assert.equal(args.p_prayer,'isha');marks.push({action,date:args.p_date});
        before={...before,status:action==='mark_prayer'?'done':'pending',within_window:action==='mark_prayer'?clock==='01:00':null};
        data={ok:true,prayer:'isha',occurrence_date:prior,within_window:before.within_window};
      }
      if(action==='log_owned_event'){
        if(!history.some(e=>e.client_event_id===args.p_client_event_id)){
          const event={id:args.p_client_event_id,client_event_id:args.p_client_event_id,type:args.p_type,screen:args.p_screen,payload:args.p_payload,occurred_at:args.p_occurred_at,received_at:args.p_occurred_at};
          history.push(event);if(event.type==='nag_shown')shown.push(event);
        }
        data={client_event_id:args.p_client_event_id,logged:true};
      }
    }
    return reply(data);
   });
   await page.goto(site);
   const carry=page.getByTestId('prior-isha-chip');
   await carry.waitFor();await carry.getByText('Due',{exact:true}).waitFor();
   await page.getByText(/Verified prayer times are unavailable/).waitFor();
   assert.equal(await page.getByRole('checkbox',{name:/^Fajr/}).count(),0);
   await carry.tap();await carry.getByText('✓',{exact:true}).waitFor();
   await carry.tap();await carry.getByText('Due',{exact:true}).waitFor();
   assert.equal(marks.length,2);
   await page.evaluate(()=>location.hash='#/chat');await page.getByRole('textbox',{name:'Message X',exact:true}).waitFor();
   clock='05:30';outage=false;
   await page.clock.setSystemTime(new Date(today+'T05:30:00+05:00'));await page.clock.fastForward(30000);
   try{await page.getByTestId('x-global-nag').getByText(/last night’s Isha|Isha last night/i).waitFor({timeout:10000});}catch(e){console.log('Carryover diagnostic',JSON.stringify(shown),(await page.locator('body').innerText()).slice(0,1500));await page.screenshot({path:'/tmp/isha-carry-fail-'+w+'.png'});throw e;}
   for(let i=0;i<50&&!shown.some(e=>e.payload.prayer_date===prior);i++)await new Promise(r=>setTimeout(r,50));
   assert(shown.some(e=>e.payload.prayer_date===prior&&e.payload.prayer==='isha'));
   const count=shown.filter(e=>e.payload.prayer_date===prior).length;
   await page.reload();await page.getByRole('textbox',{name:'Message X',exact:true}).waitFor();
   await page.clock.fastForward(30000);assert.equal(shown.filter(e=>e.payload.prayer_date===prior).length,count);
   await page.goto(site+'#/agenda');await page.getByRole('tab',{name:'Timeline',exact:true}).tap();
   const entry=page.getByRole('button',{name:/Open Last night’s Isha · Previous prayer day/});await entry.waitFor();
   assert.equal(await page.getByRole('checkbox',{name:/Last night’s Isha/}).count(),0);
   await entry.tap();const selected=page.getByTestId('selected-prayer-chip');
   await selected.getByText('Mark late',{exact:true}).waitFor();
   await page.getByText('0/5',{exact:true}).waitFor();
   if(process.env.LIFEQUEST_QA_SHOTS)await page.screenshot({path:process.env.LIFEQUEST_QA_SHOTS+'/isha-carry-'+w+'.png'});
   await selected.tap();await selected.getByText('✓',{exact:true}).waitFor();
   assert.equal(marks.length,3);assert(rows.every(r=>r.status==='pending'));
   await page.getByText('0/5',{exact:true}).waitFor();
   assert.deepEqual(errors,[]);
   console.log(w+'px previous Isha: provider outage, exact mark/undo, timed late nag/dedup, Timeline and current-day count separation PASS');
  }finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
