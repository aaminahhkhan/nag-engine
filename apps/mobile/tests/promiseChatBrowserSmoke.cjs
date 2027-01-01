const {openPromiseView}=require('./promiseNavigation.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-promise-chat-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000581',day='2026-12-23',zone='Asia/Karachi';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'promise-chat@example.invalid',app_metadata:{},user_metadata:{},created_at:day+'T00:00Z'};
const session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const p={id:'00000000-0000-4000-8000-000000000582',user_id:owner,text:'Read my notes',check_type:'vow',weight:1,params:{},status:'active',starts_at:day+'T00:00:00Z',ends_at:null,created_at:day+'T00:00:00Z'};
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'});
  try{
   const page=await ctx.newPage(),errors=[],writes=[],reads=[];let wrong=false,empty=false;
   page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(day+'T16:00:00+05:00')});
   await page.addInitScript(s=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s));},session);
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(method==='OPTIONS')return route.fulfill({status:200,headers});let data=[];
    if(u.pathname==='/auth/v1/user')data=user;
    if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:day+'T00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:20,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.endsWith('/rest/v1/promises')){
      if(u.searchParams.get('status')==='eq.active'){
        assert.equal(u.searchParams.get('user_id'),'eq.'+owner);reads.push(u.toString());
        data=empty?[]:wrong?[{...p,user_id:'other',text:'Other private promise'}]:[p];
        if((route.request().headers().prefer||'').includes('count=exact')){headers['content-range']=data.length?'0-0/1':'*/0';headers['access-control-expose-headers']='Content-Range';}
      }else data=[p,{...p,id:'00000000-0000-4000-8000-000000000583',status:'ended',text:'Old ended promise'}];
    }
    if(u.pathname.includes('/rpc/')){
      const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
      if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
      else if(/create.*promise|end_promise|check.*vow|complete_occurrence|purchase|award/.test(action))writes.push(action);
    }else if(u.pathname.includes('/rest/v1/')&&method!=='GET')writes.push(u.pathname);
    return route.fulfill({status:200,headers,json:data});
   });
   const btn=name=>page.getByRole('button',{name,exact:true}),field=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
   const send=async value=>{await field('Message X').fill(value);await btn('Send message').tap();};
   await page.goto(site+'#/chat');await field('Message X').waitFor();
   await send('Add: Draft notes');await t('Task draft').waitFor();
   await send('What did I promise?');await t('Finish or close your current review first. I won’t replace it with another one.').waitFor();
   assert.equal(reads.length,0);assert.equal(await field('Draft task title').inputValue(),'Draft notes');
   await btn('Discard draft').tap();
   if(w===390)wrong=true;
   await send('What did I promise?');const panel=page.getByTestId('promise-chat-recap');await panel.waitFor();
   if(w===390){await panel.getByText(/couldn’t verify your saved promises/).waitFor();assert.equal(await panel.getByText('Other private promise').count(),0);wrong=false;await btn('Retry promise recap').tap();}
   await panel.getByText('Read my notes',{exact:true}).waitFor();assert.equal(await panel.getByText('Old ended promise').count(),0);
   await panel.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/recap-'+w+'.png'});
   await btn('Open Promises').tap();await page.getByRole('heading',{name:'Promises',exact:true}).waitFor();
   await openPromiseView(page,'past');await t('Old ended promise').waitFor();await btn('Chat').tap();await field('Message X').waitFor();
   await send('I promise to read two chapters.');await page.getByRole('heading',{name:'Make a Promise',exact:true}).waitFor();
   assert.equal(await field('Promise text').inputValue(),'read two chapters');
   assert.deepEqual(writes,[]);await field('Promise text').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/draft-'+w+'.png'});
   await btn('Chat').tap();await page.getByTestId('promise-unsaved-leave').waitFor();await btn('Keep editing').tap();assert.equal(await field('Promise text').inputValue(),'read two chapters');await btn('Chat').tap();await btn('Discard and continue').tap();await field('Message X').waitFor();empty=true;
   await send('Show my active promises');await panel.getByText(/No saved active promises/).waitFor();
   await btn('Close promise recap').tap();assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
   console.log(w+'px promise chat: exact fresh owner recap, existing review protected, wrong-owner refusal, real Promises history and editable unsubmitted vow draft PASS');
  }finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
