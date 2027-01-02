const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-title-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000401';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'title-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'};
const session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'});
  try{
   const page=await ctx.newPage(),errors=[],writes=[];
   page.on('pageerror',e=>errors.push(e.message));
   let state={user_id:owner,level:4,xp_total:499,coins:4,trust:3,streak_current:0,streak_best:0,shutdowns_today:0,title_level_reached:4,equipped_title:null,equipped_character:null},fail=false,characterFail=false,wrongOwner=false,characterWrites=[],competingTitle=false;
   await page.addInitScript(s=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s))},session);
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    const reply=(data,status=200)=>route.fulfill({status,headers,json:data});
    if(method==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user;
    if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:'Nora',gender:'unset',timezone:'UTC',onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
    if(u.pathname.endsWith('/rest/v1/user_state'))data=state;
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
     if(action==='x_rewards_action'){assert.equal(args.expected_owner,owner);data={owner_id:owner,coins:4,level:state.level,tasks:0,best_streak:0,gift_day:1,claimed_today:false,room_open:true,owned:[],claimed:[],equipped:null,outcome:'view'};}
     else if(action==='equip_lifequest_title'){
      assert.equal(args.expected_owner,owner);writes.push(args);
      if(fail){fail=false;return reply({message:'Network failure'},503)}
      if(competingTitle){
       competingTitle=false;assert.equal(args.p_expected_title,'steady_steps');assert.equal(args.p_title,null);
       // The other device writes after the user has issued the stale removal,
       // not before an in-flight background refresh can legitimately see it.
       state={...state,title_level_reached:20,equipped_title:'own_rhythm'};
      }
      const outcome=args.p_expected_title!==state.equipped_title?'changed':'equipped';
      if(outcome==='equipped')state={...state,equipped_title:args.p_title};
      data={owner_id:owner,outcome,equipped_title:state.equipped_title,title_level_reached:state.title_level_reached};
     }else if(action==='equip_lifequest_character'){
      assert.equal(args.expected_owner,owner);characterWrites.push(args);
      if(characterFail){characterFail=false;return reply({message:'Network failure'},503)}
      if(wrongOwner){wrongOwner=false;return reply({owner_id:'other',outcome:'equipped',equipped_character:args.p_character,title_level_reached:5})}
      const outcome=args.p_expected_character!==state.equipped_character?'changed':'equipped';
      if(outcome==='equipped')state={...state,equipped_character:args.p_character};
      data={owner_id:owner,outcome,equipped_character:state.equipped_character,title_level_reached:state.title_level_reached};
     }else if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
    }
    return reply(data);
   });
   const b=name=>page.getByRole('button',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
   const styleTab=async name=>{await page.getByRole('tab',{name:'My styles',exact:true}).tap();await page.getByRole('tab',{name,exact:true}).tap();};
   await page.goto(site);await t('Nora').waitFor();
   await b('Achievements').tap();await styleTab('Titles');await t('Your titles').waitFor();
   await page.getByRole('tab',{name:'Character',exact:true}).tap();await t('Your character').waitFor();assert.equal(await b('Choose Violet traveler').count(),0);assert.equal(characterWrites.length,0);
   await b('Home').tap();state={...state,level:5,xp_total:500,title_level_reached:5};await b('Refresh').tap();await t('Lv.5').waitFor();
   await b('Achievements').tap();await styleTab('Character');await b('Choose Violet traveler').waitFor();await page.getByTestId('player-character-shelf').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/character-preview-'+w+'.png'});
   characterFail=true;await b('Choose Violet traveler').tap();await t('Couldn’t confirm your character. Refresh and try again.').waitFor();assert.equal(state.equipped_character,null);
   wrongOwner=true;await b('Choose Violet traveler').tap();await t('Couldn’t confirm your character. Refresh and try again.').waitFor();assert.equal(state.equipped_character,null);
   await b('Choose Violet traveler').tap();await t('Your character is on Home.').waitFor();assert.equal(state.equipped_character,'violet_traveler');
   await b('Choose Moon traveler').tap();await t('Your character is on Home.').waitFor();assert.equal(state.equipped_character,'moon_traveler');
   await b('Home').tap();await page.getByTestId('home-player-character').waitFor();await page.reload();await page.getByTestId('home-player-character').waitFor();await page.screenshot({path:out+'/character-home-'+w+'.png'});
   await b('Achievements').tap();await styleTab('Character');await b('Hide character').waitFor();await b('Hide character').tap();await t('Character hidden.').waitFor();assert.equal(state.equipped_character,null);
   assert.equal(characterWrites.length,5);await b('Home').tap();await page.getByTestId('home-player-character').waitFor({state:'hidden'});await b('Achievements').tap();await styleTab('Titles');await t('Your titles').waitFor();
   assert.equal(await b('Equip title Quiet Resolve').count(),0);assert.equal(await b('Equip title Own Rhythm').count(),0);
   await t('Steady Steps').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/titles-'+w+'.png'});
   fail=true;await b('Equip title Steady Steps').tap();await t('Couldn’t confirm the title change. Refresh and try again.').waitFor();assert.equal(state.equipped_title,null);
   await b('Equip title Steady Steps').tap();await t('Title equipped. It will appear on Home.').waitFor();
   assert.equal(state.equipped_title,'steady_steps');assert.equal(writes.length,2);
   await b('Home').tap();await t('Steady Steps').waitFor();
   await page.reload();await t('Steady Steps').waitFor();
   await page.screenshot({path:out+'/title-home-'+w+'.png'});
   state={...state,level:2,title_level_reached:5};await b('Refresh').tap();await t('Steady Steps').waitFor();
   await b('Achievements').tap();await styleTab('Titles');await b('Remove title').waitFor();
   if(w===390){
    competingTitle=true;
    await b('Remove title').tap();await t('Your title changed elsewhere. Choose again.').waitFor();
    assert.equal(state.equipped_title,'own_rhythm');
    await b('Equip title Quiet Resolve').tap();await t('Title equipped. It will appear on Home.').waitFor();
    assert.equal(state.equipped_title,'quiet_resolve');
   }
   await b('Remove title').tap();try{await t('Title removed.').waitFor();}catch(e){console.error('title remove state',state.equipped_title,JSON.stringify(writes),(await page.getByTestId('player-title-shelf').innerText()));await page.screenshot({path:out+'/title-remove-failure-'+w+'.png'});throw e;}assert.equal(state.equipped_title,null);
   await b('Home').tap();await t('Steady Steps').waitFor({state:'hidden'});assert.equal(state.coins,4);assert.equal(state.trust,3);
   assert.deepEqual(errors,[]);console.log('Earned titles and character '+w+'px: locked, failure, confirmed equip, reload, level decrease, remove PASS');
  }finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
