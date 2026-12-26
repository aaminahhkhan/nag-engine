const {verifyThemeControls}=require('./selectedThemeContrast.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-style-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000461',other='00000000-0000-4000-8000-000000000462';
const uid=id=>({id,aud:'authenticated',role:'authenticated',email:'styles-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'});
const ses=id=>({access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:uid(id)});
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
  try{
   let current=owner,level=4,reached=4,coins=20,owned=[],theme=null,icons=null,fail=false,wrong=false,compete=false,skinWrong=false,skinConflict=false,writes=[];
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(s=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s))},ses(owner));
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'},reply=(data,status=200)=>route.fulfill({status,headers,json:data});
    if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});
    if(u.pathname==='/auth/v1/user')return reply(uid(current));
    if(u.pathname.endsWith('/rest/v1/profiles'))return reply({user_id:current,display_name:current===owner?'Nora':'Other account',gender:'unset',timezone:'UTC',onboarded_at:'2026-12-01T00:00:00Z',prayer_location:{enabled:false},intensity:1,nags_enabled:false});
    if(u.pathname.endsWith('/rest/v1/user_state'))return reply({user_id:current,level:current===owner?level:1,xp_total:0,coins:current===owner?coins:0,trust:0,streak_current:0,streak_best:0,shutdowns_today:0,title_level_reached:current===owner?reached:1,equipped_theme:current===owner?theme:null,equipped_icon_skin:current===owner?icons:null,player_style_owned:current===owner?owned:[]});
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),a=route.request().postDataJSON();
     if(action==='x_rewards_action')return reply({owner_id:current,coins:current===owner?coins:0,level:current===owner?level:1,tasks:0,best_streak:0,gift_day:1,claimed_today:false,room_open:true,owned:[],claimed:[],equipped:null,outcome:'view'});
     if(action==='progress_history_snapshot'){
      assert.equal(a.expected_owner,current);const day=a.expected_today,count=a.window_days;
      const days=Array.from({length:count},(_,i)=>({day:new Date(Date.parse(day+'T00:00:00Z')-(count-1-i)*86400000).toISOString().slice(0,10),closed:false,done:0,pending:0,skipped:0,task_xp:0,task_coins:0}));
      return reply({owner_id:current,profile_day:day,profile_timezone:a.expected_zone,window_days:count,days});
     }
     if(action==='log_owned_event')return reply({client_event_id:a.p_client_event_id,logged:true});
     if(action==='buy_lifequest_player_style'){
      assert.equal(current,owner);assert.equal(a.expected_owner,owner);writes.push(a);
      const price=a.p_item==='rainy_teal'?55:30;
      if(fail){fail=false;return reply({message:'Network failure'},503);}
      if(wrong){wrong=false;return reply({owner_id:other,item:a.p_item,price,coins:coins-price,owned_styles:[a.p_item],outcome:'purchased'});}
      if(compete){compete=false;coins-=10;}
      const outcome=owned.includes(a.p_item)?'already_owned':level<5?'locked':a.p_expected_cost!==price?'price_changed':a.p_expected_coins!==coins?'wallet_changed':coins<price?'not_enough_coins':'purchased';
      if(outcome==='purchased'){coins-=price;owned.push(a.p_item);}
      return reply({owner_id:owner,item:a.p_item,price,coins,owned_styles:owned,outcome});
     }
     if(action==='equip_lifequest_theme'){
      assert.equal(a.expected_owner,owner);
      const outcome=a.p_theme==='rainy_teal'&&!owned.includes('rainy_teal')?'locked':a.p_expected_theme!==theme&&a.p_theme!==theme?'changed':'equipped';
      if(outcome==='equipped')theme=a.p_theme;
      return reply({owner_id:owner,outcome,equipped_theme:theme,title_level_reached:reached,owned_styles:owned});
     }
     if(action==='equip_lifequest_icon_skin'){
      assert.equal(a.expected_owner,owner);
      if(skinWrong){skinWrong=false;return reply({owner_id:other,outcome:'equipped',equipped_icon_skin:a.p_skin,title_level_reached:reached,owned_styles:owned});}
      if(skinConflict){skinConflict=false;icons=null;}
      const outcome=a.p_skin&&!owned.includes('starlight_icons')?'locked':a.p_expected_skin!==icons&&a.p_skin!==icons?'changed':'equipped';
      if(outcome==='equipped')icons=a.p_skin;
      return reply({owner_id:owner,outcome,equipped_icon_skin:icons,title_level_reached:reached,owned_styles:owned});
     }
     return reply({});
    }
    return reply([]);
   });
   const b=name=>page.getByRole('button',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),shop=page.getByTestId('player-style-shop'),modal=page.getByTestId('player-style-preview');
   const color=async(id,expected)=>{await page.getByTestId(id).waitFor();await page.waitForFunction(({id,expected})=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).backgroundColor===expected,{id,expected});};
   const styleTab=async name=>{await page.getByRole('tab',{name:'My styles',exact:true}).tap();await page.getByRole('tab',{name,exact:true}).tap();};
   await page.goto(site);await t('Nora').waitFor();await b('Achievements').tap();await styleTab('Themes');await b('Browse theme styles').tap();await shop.waitFor();
   await b('Preview Rainy Teal').tap();await t('Unlock the shop at level 5.').waitFor();assert.equal(await b('Confirm style purchase').isEnabled(),false);await b('Cancel style purchase').tap();
   await b('Home').tap();level=5;reached=5;await b('Refresh').tap();await t('Lv.5').waitFor();await b('Shop').tap();await shop.waitFor();
   await b('Preview Rainy Teal').tap();await t('You need 35 more Coins.').waitFor();assert.equal(await b('Confirm style purchase').isEnabled(),false);await b('Cancel style purchase').tap();
   await b('Home').tap();coins=120;await b('Refresh').tap();await t('120 Coins').waitFor();await b('Shop').tap();
   await b('Preview Rainy Teal').tap();await t('You’ll have 65 Coins left.').waitFor();assert.equal(writes.length,0);
   await page.screenshot({path:out+'/teal-preview-'+w+'.png'});if(w===390){await page.keyboard.press('Escape');await modal.waitFor({state:'hidden'});assert.equal(await b('Preview Rainy Teal').evaluate(el=>el===document.activeElement),true);await b('Preview Rainy Teal').tap();}
   fail=true;await b('Confirm style purchase').tap();await t('Couldn’t confirm this purchase. Your collection and balance have not been changed here. Try again.').waitFor();assert.equal(coins,120);assert.deepEqual(owned,[]);
   wrong=true;await b('Confirm style purchase').tap();await t('Couldn’t confirm this purchase. Your collection and balance have not been changed here. Try again.').waitFor();assert.equal(coins,120);assert.deepEqual(owned,[]);
   compete=true;await b('Confirm style purchase').tap();await t('Your balance changed. Review the new amount before buying.').waitFor();assert.equal(coins,110);assert.deepEqual(owned,[]);
   await b('Confirm style purchase').tap();await t('Owned. Use it from Themes or Home icons in Achievements.').waitFor();assert.equal(coins,55);assert.equal(theme,null);assert.deepEqual(owned,['rainy_teal']);
   await b('Close style preview').tap();await b('Preview Starlight icons').tap();await t('You’ll have 25 Coins left.').waitFor();await page.screenshot({path:out+'/icon-preview-'+w+'.png'});
   await b('Confirm style purchase').tap();await t('Owned. Use it from Themes or Home icons in Achievements.').waitFor();assert.equal(coins,25);assert.equal(icons,null);assert.equal(writes.length,5);
   await b('View your styles').tap();await page.getByTestId('player-icon-shelf').waitFor();assert.equal(await page.getByTestId('player-theme-shelf').count(),0);if(w===430){await page.getByRole('tab',{name:'Home icons',exact:true}).focus();await page.keyboard.press('ArrowLeft');await page.getByRole('tab',{name:'Themes',exact:true}).waitFor();assert.equal(await page.getByRole('tab',{name:'Themes',exact:true}).getAttribute('aria-selected'),'true');}else await page.getByRole('tab',{name:'Themes',exact:true}).tap();await b('Use Rainy Teal theme').tap();await t('Theme saved.').waitFor();assert.equal(theme,'rainy_teal');await color('rewards-screen','rgb(33, 59, 64)');
   await page.getByRole('tab',{name:'Home icons',exact:true}).tap();skinWrong=true;await b('Use Starlight icons').tap();await t('Could not confirm the icon change. Refresh and try again.').waitFor();assert.equal(icons,null);
   await b('Use Starlight icons').tap();await t('Icons saved.').waitFor();assert.equal(icons,'starlight_icons');
   await b('Home').tap();await color('home-task-paper','rgb(234, 241, 223)');await page.getByTestId('starlight-icon-chat').waitFor();assert.deepEqual((await page.locator('[data-testid^="starlight-icon-"]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('data-testid')).sort())),['achievements','agenda','cards','chat','daily_gift','focus','help','medications','progress','promises','shop','x_room'].map(id=>'starlight-icon-'+id).sort());await page.screenshot({path:out+'/paid-styles-home-'+w+'.png'});
   await b('Agenda').tap();await color('agenda-blue-hour-review','rgb(33, 59, 64)');await b('← Home').tap();await b('Chat with X').tap();await color('x-chat-screen','rgb(33, 59, 64)');await verifyThemeControls(page,out,w,'teal');
   await page.goto(site);await t('Nora').waitFor();await page.getByTestId('starlight-icon-help').waitFor();level=1;await b('Refresh').tap();await t('Lv.1').waitFor();await color('home-task-paper','rgb(234, 241, 223)');
   await b('Achievements').tap();await styleTab('Home icons');await b('Use original icons').tap();await t('Icons saved.').waitFor();assert.equal(icons,null);assert.equal(theme,'rainy_teal');
   await b('Home').tap();await page.getByTestId('starlight-icon-chat').waitFor({state:'hidden'});await color('home-task-paper','rgb(234, 241, 223)');
   await b('Achievements').tap();await styleTab('Home icons');await b('Use Starlight icons').tap();await t('Icons saved.').waitFor();await page.getByRole('tab',{name:'Themes',exact:true}).tap();await b('Use Blue Hour theme').tap();await t('Theme saved.').waitFor();assert.equal(theme,null);assert.equal(icons,'starlight_icons');
   await b('Home').tap();await color('home-task-paper','rgb(246, 237, 214)');await page.getByTestId('starlight-icon-chat').waitFor();
   current=other;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),ses(other));await page.reload();await t('Other account').waitFor();await page.getByTestId('starlight-icon-chat').waitFor({state:'hidden'});await color('home-task-paper','rgb(246, 237, 214)');
   current=owner;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),ses(owner));await page.reload();await t('Nora').waitFor();await page.getByTestId('starlight-icon-help').waitFor();await t('25 Coins').waitFor();
   assert.deepEqual(errors,[]);console.log('Paid styles '+w+'px: locked/insufficient, cancel, wrong-owner, stale wallet, one debit each, independent equip, actual pixel icons and theme, reload/account isolation PASS');
  }catch(e){await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
