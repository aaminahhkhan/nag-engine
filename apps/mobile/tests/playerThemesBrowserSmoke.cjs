const {verifyThemeControls}=require('./selectedThemeContrast.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-theme-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000441',other='00000000-0000-4000-8000-000000000442';
const uid=id=>({id,aud:'authenticated',role:'authenticated',email:'themes-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'});
const ses=id=>({access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:uid(id)});
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]].filter(([w])=>!process.env.LIFEQUEST_AUTH_WIDTH||w===Number(process.env.LIFEQUEST_AUTH_WIDTH))){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'});
  const page=await ctx.newPage();
  try{
   const errors=[],writes=[];
   page.on('pageerror',e=>errors.push(e.message));
   let current=owner,level=2,reached=2,selected=null,fail=false,wrong=false,compete=false;
   await page.addInitScript(s=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s))},ses(owner));
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),method=route.request().method();
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    const reply=(data,status=200)=>route.fulfill({status,headers,json:data});
    if(method==='OPTIONS')return route.fulfill({status:200,headers});
    if(u.pathname==='/auth/v1/user')return reply(uid(current));
    if(u.pathname.endsWith('/rest/v1/profiles'))return reply({user_id:current,display_name:current===owner?'Nora':'Other account',gender:'unset',timezone:'UTC',onboarded_at:'2026-12-01T00:00:00Z',prayer_location:{enabled:false},intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null});
    if(u.pathname.endsWith('/rest/v1/user_state'))return reply({user_id:current,level:current===owner?level:1,xp_total:0,coins:13,trust:4,streak_current:0,streak_best:0,shutdowns_today:0,title_level_reached:current===owner?reached:1,equipped_theme:current===owner?selected:null,player_style_owned:current===owner&&selected==='rainy_teal'?['rainy_teal']:[]});
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),a=route.request().postDataJSON();
     if(action==='x_rewards_action')return reply({owner_id:current,coins:13,level:current===owner?level:1,tasks:0,best_streak:0,gift_day:1,claimed_today:false,room_open:true,owned:[],claimed:[],equipped:null,outcome:'view'});
     if(action==='progress_history_snapshot'){
      assert.equal(a.expected_owner,current);const day=a.expected_today,count=a.window_days;
      const days=Array.from({length:count},(_,i)=>({day:new Date(Date.parse(day+'T00:00:00Z')-(count-1-i)*86400000).toISOString().slice(0,10),closed:false,done:0,pending:0,skipped:0,task_xp:0,task_coins:0}));
      return reply({owner_id:current,profile_day:day,profile_timezone:a.expected_zone,window_days:count,days});
     }
     if(action==='log_owned_event')return reply({client_event_id:a.p_client_event_id,logged:true});
     if(action==='equip_lifequest_theme'){
      assert.equal(current,owner);assert.equal(a.expected_owner,owner);writes.push(a);
      if(fail){fail=false;return reply({message:'Network failure'},503);}
      if(wrong){wrong=false;return reply({owner_id:other,title_level_reached:3,equipped_theme:a.p_theme,outcome:'equipped'});}
      if(compete){compete=false;selected='indigo_moon';}
      const outcome=selected!==a.p_expected_theme&&selected!==a.p_theme?'changed':'equipped';
      if(outcome==='equipped')selected=a.p_theme;
      return reply({owner_id:owner,title_level_reached:reached,equipped_theme:selected,outcome});
     }
     return reply({});
    }
    return reply([]);
   });
   const b=name=>page.getByRole('button',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),theme=page.getByTestId('player-theme-shelf');
   const color=async (l,expected)=>{await l.waitFor();await page.waitForFunction(({id,expected})=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).backgroundColor===expected,{id:await l.getAttribute('data-testid'),expected});};
   const homeColors=async(paper,night)=>{await color(page.getByTestId('home-task-paper'),paper);assert.equal(await page.getByTestId('home-blue-hour').evaluate(el=>getComputedStyle(el).backgroundColor),night,'Home shell follows equipped palette, not hard-coded Blue Hour');};
   const styleTab=async name=>{await page.getByRole('tab',{name:'My styles',exact:true}).tap();await page.getByRole('tab',{name,exact:true}).tap();};
   await page.goto(site);await t('Nora').waitFor();assert((await b('Settings').boundingBox()).height>=44);assert(await b('Achievements').getByText('Achievements',{exact:true}).evaluate(el=>el.scrollWidth<=el.clientWidth),'Achievements must not be clipped at narrow widths');await homeColors('rgb(246, 237, 214)','rgb(38, 37, 66)');
   if(process.env.LIFEQUEST_QA_ROOT_ONLY==='1'){
    level=15;reached=15;selected='plum_glow';await b('Refresh').tap();await homeColors('rgb(249, 234, 223)','rgb(56, 39, 62)');
    await page.screenshot({path:out+'/plum-root-'+w+'.png'});
    selected='indigo_moon';await b('Refresh').tap();await homeColors('rgb(237, 234, 247)','rgb(37, 42, 73)');
    await page.screenshot({path:out+'/indigo-root-'+w+'.png'});await page.reload();await homeColors('rgb(237, 234, 247)','rgb(37, 42, 73)');
    selected='rainy_teal';await b('Refresh').tap();await homeColors('rgb(234, 241, 223)','rgb(33, 59, 64)');await page.screenshot({path:out+'/rainy-root-'+w+'.png'});
    assert.notEqual(await b('Cards').evaluate(el=>getComputedStyle(el).backgroundColor),await b('Health log').evaluate(el=>getComputedStyle(el).backgroundColor),'Semantic color cues survive the equipped palette');
    current=other;await page.evaluate(session=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session)),ses(other));await page.reload();await t('Other account').waitFor();await homeColors('rgb(246, 237, 214)','rgb(38, 37, 66)');
    assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);console.log('Home palette root '+w+'px: actual owner theme, reload and separate account PASS');continue;
   }
   await b('Achievements').tap();await styleTab('Themes');await theme.waitFor();assert.equal(await b('Use Plum Glow theme').count(),0);
   await b('Home').tap();level=3;reached=3;await b('Refresh').tap();await t('Lv.3').waitFor();
   await b('Achievements').tap();await styleTab('Themes');await b('Use Plum Glow theme').waitFor();assert.equal(await b('Use Indigo Moon theme').count(),0);
   fail=true;await b('Use Plum Glow theme').tap();await t('Could not confirm the theme change. Refresh and try again.').waitFor();assert.equal(selected,null);
   wrong=true;await b('Use Plum Glow theme').tap();await t('Could not confirm the theme change. Refresh and try again.').waitFor();assert.equal(selected,null);
   await b('Use Plum Glow theme').tap();await t('Theme saved.').waitFor();assert.equal(selected,'plum_glow');
   await color(page.getByTestId('rewards-screen'),'rgb(56, 39, 62)');
   await theme.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/theme-picker-'+w+'.png'});
   await b('Home').tap();await homeColors('rgb(249, 234, 223)','rgb(56, 39, 62)');
   await page.screenshot({path:out+'/plum-home-'+w+'.png'});await page.reload();await homeColors('rgb(249, 234, 223)','rgb(56, 39, 62)');
   await b('Agenda').tap();await color(page.getByTestId('agenda-blue-hour-review'),'rgb(56, 39, 62)');await page.screenshot({path:out+'/plum-agenda-'+w+'.png'});
   await b('← Home').tap();await b('Chat with X').tap();await color(page.getByTestId('x-chat-screen'),'rgb(56, 39, 62)');await page.screenshot({path:out+'/plum-chat-'+w+'.png'});await verifyThemeControls(page,out,w,'plum');
   await page.goto(site);await t('Nora').waitFor();await b('Settings').tap();await t('Profile & Settings').waitFor();await color(page.getByTestId('profile-settings-sheet'),'rgb(255, 242, 236)');assert.equal(await page.getByTestId('profile-settings-sheet').evaluate(el=>{for(let p=el;p;p=p.parentElement)if(Number(getComputedStyle(p).opacity)<.999)return false;return true;}),true);await page.screenshot({path:out+'/plum-settings-'+w+'.png'});
   await page.goto(site);await t('Nora').waitFor();level=15;reached=15;await b('Refresh').tap();await t('Lv.15').waitFor();
   await b('Achievements').tap();await styleTab('Themes');await b('Use Indigo Moon theme').waitFor();
   if(w===390){compete=true;await b('Use Blue Hour theme').tap();await t('Theme changed elsewhere. Choose again.').waitFor();assert.equal(selected,'indigo_moon');
    await b('Use Plum Glow theme').tap();await t('Theme saved.').waitFor();}
   await b('Use Indigo Moon theme').tap();await t('Theme saved.').waitFor();assert.equal(selected,'indigo_moon');
   await color(page.getByTestId('rewards-screen'),'rgb(37, 42, 73)');await b('Home').tap();await homeColors('rgb(237, 234, 247)','rgb(37, 42, 73)');
   level=1;await b('Refresh').tap();await t('Lv.1').waitFor();await homeColors('rgb(237, 234, 247)','rgb(37, 42, 73)');await page.screenshot({path:out+'/indigo-home-'+w+'.png'});await b('Chat with X').tap();await verifyThemeControls(page,out,w,'indigo');await b('Home').tap();
   // Use independent owner identity, not a stale palette from the previous account.
   current=other;await page.evaluate(session=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session)),ses(other));await page.reload();await t('Other account').waitFor();await homeColors('rgb(246, 237, 214)','rgb(38, 37, 66)');
   current=owner;await page.evaluate(session=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session)),ses(owner));await page.reload();await t('Nora').waitFor();await homeColors('rgb(237, 234, 247)','rgb(37, 42, 73)');
   await b('Achievements').tap();await styleTab('Themes');await b('Use Blue Hour theme').tap();await t('Theme saved.').waitFor();assert.equal(selected,null);await b('Home').tap();await homeColors('rgb(246, 237, 214)','rgb(38, 37, 66)');await t('13 Coins').waitFor();await b('Chat with X').tap();await verifyThemeControls(page,out,w,'blue-hour');
   assert.deepEqual(errors,[]);console.log('Actual earned themes '+w+'px: level gates, failure/owner, Home/Agenda/Chat, persistence, switch and original palette PASS');
  }catch(e){await page.screenshot({path:out+'/theme-failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
