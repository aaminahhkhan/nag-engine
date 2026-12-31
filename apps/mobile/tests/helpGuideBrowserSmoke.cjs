const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-help-shots';
fs.mkdirSync(out,{recursive:true});
const day='2026-12-24',owner='00000000-0000-4000-8000-000000000071';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'guide@example.invalid',app_metadata:{},user_metadata:{},created_at:day+'T00:00:00Z'};
const altTheme=process.env.LIFEQUEST_HELP_THEME==='plum_glow'?'plum_glow':null;
const session={access_token:'guide-fixture-only',refresh_token:'guide-fixture-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const topics=[['Daily life','plan',[['Agenda','heading','Agenda'],['First plan','id','starter-plan-screen'],['Protected time','id','protected-time-screen'],['Water & sleep log','id','daily-care-screen'],['Health reminders','heading','Medication & supplements'],['Prayer history','id','prayer-history']]],
 ['Study','study',[['Study & project cards','heading','Project cards'],['Focus sessions','id','focus-reward-screen'],['Progress journal','id','progress-journal'],['Chat with X','id','x-chat-screen']]],
 ['X & room','x',[['Chat with X','id','x-chat-screen'],['X’s room','id','room-chair-art'],['Promises','heading','Promises'],['Daily Gift','heading','Daily gift'],['Shop','heading','Shop'],['Achievements','heading','Achievements'],['Written memories','id','written-memory-shelf']]],
 ['Settings','settings',[['Settings','id','profile-settings-sheet'],['X reminders & quiet hours','id','profile-settings-sheet'],['Phone alert categories','id','profile-settings-sheet'],['Prayer & calendar settings','id','profile-settings-sheet'],['Daily check-in settings','id','profile-settings-sheet'],['Optional local AI','id','profile-settings-sheet'],['X’s memory','id','memory-screen'],['Your data & privacy','id','account-privacy-screen']]]];
async function check(browser,w,h){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage(),errors=[],mutations=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.clock.install({time:new Date(day+'T12:00:00+05:00')});
  await page.addInitScript(s=>{if(location.hostname==='127.0.0.1')localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s));},session);
  await ctx.route('https://lifequest-demo.invalid/**',async route=>{
   const req=route.request(),u=new URL(req.url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
   if(req.method()==='OPTIONS')return route.fulfill({status:200,headers});
   let data=[];
   if(u.pathname==='/auth/v1/user')data=user;
   if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:'Nora',gender:'unset',timezone:'Asia/Karachi',onboarded_at:day+'T00:00:00Z',prayer_location:null,intensity:2,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
   if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,...(altTheme?{user_id:owner,level:3,title_level_reached:3,equipped_theme:altTheme}: {})};
   if(u.pathname.includes('/rpc/')){
    const name=u.pathname.split('/').at(-1),args=req.postDataJSON()??{};data={};
    if(name==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
    if(name==='x_rewards_action'){assert.equal(args.expected_owner,owner);data={owner_id:owner,coins:4,level:2,tasks:3,best_streak:0,gift_day:1,claimed_today:false,room_open:true,owned:['lamp'],claimed:[],equipped:'lamp',outfit_owned:['starter_coat'],equipped_outfit:'starter_coat',outcome:'view'};}
    if(/(save_reviewed|create_task|create_chat_task|complete_occurrence|uncomplete_occurrence|adjust_trust|delete_account|award|purchase)/.test(name) || ((name==='x_rewards_action'||name.includes('focus'))&&['buy','claim','earn','purchase','complete'].includes(args.action??args.p_action)))mutations.push([name,args]);
   }
   if(req.method()==='PATCH')mutations.push([u.pathname,req.method()]);
   return route.fulfill({status:200,headers,json:data});
  });
  const help=page.getByTestId('lifequest-help');
  const b=name=>page.getByRole('button',{name,exact:true});
  const tab=name=>page.getByRole('tab',{name,exact:true});
  async function openHelp(){await page.goto(site+'#/help');await help.waitFor();}
  await page.goto(site);await b('Help').tap();await help.waitFor();
  if(altTheme)assert.equal(await help.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(56, 39, 62)','Actual equipped Plum palette must reach Help');
  assert.equal(await tab('Daily life').getAttribute('aria-selected'),'true');
  for(const [label] of topics){const r=await tab(label).boundingBox();assert(r&&r.width>=44&&r.height>=44&&r.x>=0&&r.x+r.width<=w,'Minimum guide tab target '+label+' at '+w+'px: '+JSON.stringify(r));}
  await tab('Daily life').focus();await page.keyboard.press('End');await page.getByTestId('help-topic-settings').waitFor();assert.equal(await tab('Settings').getAttribute('aria-selected'),'true');
  await page.keyboard.press('Home');await page.getByTestId('help-topic-plan').waitFor();assert.equal(await tab('Daily life').getAttribute('aria-selected'),'true');
  for(const [label,id,links] of topics){
   await tab(label).tap();const panel=page.getByTestId('help-topic-'+id);await panel.waitFor();
   for(const [,other] of topics)if(other!==id)assert.equal(await page.getByTestId('help-topic-'+other).count(),0);
   assert.equal(await tab(label).getAttribute('aria-selected'),'true');
   const colors=await Promise.all(links.map(async([link])=>{const route=panel.getByRole('button',{name:link,exact:true});return {bg:await route.evaluate(el=>getComputedStyle(el).backgroundColor),fg:await route.getByText(link,{exact:true}).evaluate(el=>getComputedStyle(el).color)};}));
   const lum=value=>value.match(/\d+/g).slice(0,3).map(n=>{const c=+n/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
   assert(new Set(colors.map(x=>x.bg)).size>=2,'Guide links must express different meanings');
   assert(colors.every(({bg,fg})=>{const a=lum(bg),b=lum(fg);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5;}),'Actual guide labels must have readable contrast');
   await page.screenshot({path:out+'/help-'+id+'-'+w+'.png'});
   for(const [link,kind,target] of links){
    const choice=panel.getByRole('button',{name:link,exact:true});const r=await choice.boundingBox();assert(r&&r.height>=44&&r.width>=44,'Guide action target '+link);
    await choice.tap();
    const destination=kind==='id'?page.getByTestId(target):page.getByRole('heading',{name:target,exact:true});
    await destination.waitFor();
    // Settings opens as a modal, other actions leave Help for the real route.
    if(link==='Water & sleep log'){await b('Help').tap();await help.waitFor();}
    if(target==='profile-settings-sheet'){await page.getByRole('button',{name:'Close settings',exact:true}).tap();await destination.waitFor({state:'hidden'});}
    await openHelp();await tab(label).tap();await panel.waitFor();
   }
  }
  // A real all-topic search replaces the long list without sending messages.
  const search=page.getByRole('textbox',{name:'Find a LifeQuest feature',exact:true});
  const results=page.getByTestId('help-search-results');
  await tab('Study').tap();await search.fill('Where can I find medicine?');await results.waitFor();
  assert.equal(await tab('Study').count(),0);
  await results.getByText('1 matching feature',{exact:true}).waitFor();
  assert.equal(await results.getByRole('button',{name:'Health reminders',exact:true}).count(),1);
  await search.press('Enter');
  await results.waitFor();
  assert.deepEqual(mutations,[]);
  await page.screenshot({path:out+'/help-search-medicine-'+w+'.png'});
  await results.getByRole('button',{name:'Health reminders',exact:true}).tap();
  await page.getByRole('heading',{name:'Medication & supplements',exact:true}).waitFor();
  await openHelp();await tab('Study').tap();
  await search.fill('chat with x');await results.getByText('1 matching feature',{exact:true}).waitFor();
  assert.equal(await results.getByRole('button',{name:'Chat with X',exact:true}).count(),1);
  await search.fill('paper plane');await results.getByRole('button',{name:'X’s room',exact:true}).waitFor();
  await page.screenshot({path:out+'/help-search-room-'+w+'.png'});
  await results.getByRole('button',{name:'X’s room',exact:true}).tap();
  await page.getByTestId('room-chair-art').waitFor();
  await openHelp();await tab('Study').tap();
  await search.fill('phone alerts');await results.getByRole('button',{name:'X reminders & quiet hours',exact:true}).waitFor();
  await results.getByRole('button',{name:'X reminders & quiet hours',exact:true}).tap();
  await page.getByTestId('profile-settings-sheet').waitFor();await page.getByTestId('phone-alert-status').waitFor();assert.equal(await b('Reminder settings').getAttribute('aria-expanded'),'true');
  await b('Close settings').tap();await page.getByTestId('profile-settings-sheet').waitFor({state:'hidden'});
  assert.equal(await search.inputValue(),'phone alerts');
  await search.fill('impossible fake feature 123');await results.getByText('No matching feature.',{exact:true}).waitFor();
  await page.screenshot({path:out+'/help-search-empty-'+w+'.png'});
  const clear=b('Clear guide search');const target=await clear.boundingBox();assert(target&&target.width>=44&&target.height>=44);
  await clear.tap();await page.getByTestId('help-topic-study').waitFor();assert.equal(await tab('Study').getAttribute('aria-selected'),'true');
  await search.fill('a');await results.waitFor();
  const more=b('Show more guide results');await more.waitFor();
  assert.equal(await results.getByRole('button').count(),7);
  await more.tap();assert(await results.getByRole('button').count()>7);
  await search.fill('exam date');await results.getByRole('button',{name:'Study & project cards',exact:true}).waitFor();
  assert.equal(await more.count(),0);
  await page.screenshot({path:out+'/help-search-exam-'+w+'.png'});
  await results.getByRole('button',{name:'Study & project cards',exact:true}).tap();
  await page.getByRole('heading',{name:'Project cards',exact:true}).waitFor();
  await openHelp();assert.equal(await search.inputValue(),'');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.deepEqual(mutations,[]);assert.deepEqual(errors,[]);
  console.log(w+'px focused guide: four exclusive topics, keyboard navigation, all real destinations, cross-topic search, no business mutations PASS');
 }catch(e){await page.screenshot({path:out+'/help-failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}
(async()=>{const browser=await chromium.launch({headless:true});try{const widths=process.env.LIFEQUEST_QA_WIDTH?[[+process.env.LIFEQUEST_QA_WIDTH,+process.env.LIFEQUEST_QA_HEIGHT]]:[[320,640],[390,844],[430,932]];for(const [w,h] of widths)await check(browser,w,h);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
