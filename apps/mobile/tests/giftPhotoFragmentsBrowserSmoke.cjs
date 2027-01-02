const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-gift-photo-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000451',other='00000000-0000-4000-8000-000000000452';
const user=id=>({id,aud:'authenticated',role:'authenticated',email:'gift-photo@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'});
const ses=id=>({access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:user(id)});
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'});
  const page=await ctx.newPage();
  try{
   let current=owner,pieces=1,pages=0,day=5,claimed=false,coins=40,fail=false,wrong=false,writes=0;
   await page.addInitScript(s=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s))},ses(owner));
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    const reply=(data,status=200)=>route.fulfill({status,headers,json:data});
    if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});
    if(u.pathname==='/auth/v1/user')return reply(user(current));
    if(u.pathname.endsWith('/rest/v1/profiles'))return reply({user_id:current,display_name:current===owner?'Nora':'Other account',gender:'unset',timezone:'UTC',onboarded_at:'2026-12-01T00:00:00Z',prayer_location:{enabled:false},intensity:1,nags_enabled:false});
    if(u.pathname.endsWith('/rest/v1/user_state'))return reply({user_id:current,level:5,xp_total:500,coins:current===owner?coins:0,trust:0,streak_current:0,streak_best:0,shutdowns_today:0,title_level_reached:5});
    if(u.pathname.includes('/rpc/')){
     const a=route.request().postDataJSON(),name=u.pathname.split('/').at(-1);
     if(name==='x_rewards_action'){
      assert.equal(a.expected_owner,current);let outcome='view';
      if(a.p_action==='gift'){
       assert.equal(current,owner);writes++;
       if(fail){fail=false;return reply({message:'Network failure'},503);}
       if(wrong){wrong=false;return reply({owner_id:other,coins:55,level:5,tasks:0,best_streak:0,gift_day:5,claimed_today:true,room_open:true,owned:[],claimed:[],equipped:null,outcome:'gift_claimed',gift_photo_pieces:3});}
       if(claimed)outcome='already_claimed';else {claimed=true;coins+=day===7?40:15;if(day===5)pieces=Math.min(3,pieces+1);if(day===7)pages=Math.min(5,pages+1);outcome='gift_claimed';}
      }
      return reply({owner_id:current,coins:current===owner?coins:0,level:5,tasks:0,best_streak:0,gift_day:current===owner?day:1,claimed_today:current===owner?claimed:false,room_open:true,owned:[],claimed:[],equipped:null,outcome,gift_photo_pieces:current===owner?pieces:0,gift_note_pages:current===owner?pages:0});
     }
     if(name==='log_owned_event')return reply({client_event_id:a.p_client_event_id,logged:true});
     return reply({});
    }
    return reply([]);
   });
   const b=name=>page.getByRole('button',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),panel=page.getByTestId('gift-photo-fragments');
   const keep=b('Open keepsakes'),back=b('← Back to today’s post');
   const photoView=async()=>{await keep.or(panel).first().waitFor();if(await keep.count()){await keep.waitFor();await keep.tap();}await page.getByTestId('gift-keepsakes-view').waitFor();assert.equal(await page.getByTestId('daily-gift-view').count(),0,'Separate focused keepsake view');};
   const postView=async()=>{await back.or(page.getByTestId('daily-gift-view')).first().waitFor();if(await back.count()){await back.tap();}await page.getByTestId('daily-gift-view').waitFor();assert.equal(await page.getByTestId('gift-keepsakes-view').count(),0,'Separate focused post view');};
   const showPieces=async n=>{await photoView();await panel.getByText(n+'/3 pieces',{exact:true}).waitFor();assert.equal(await panel.locator('[data-testid^="gift-photo-revealed-"]').count(),n);};
   await page.goto(site);await t('Nora').waitFor();await b('Daily gift').tap();await keep.waitFor();await t('A photo piece is tucked inside today’s gift.').waitFor();assert.equal(await panel.count(),0);const seal=await page.getByTestId('gift-envelope-seal').boundingBox(),mark=await page.getByTestId('gift-envelope-postmark').boundingBox();assert(seal&&mark&&seal.y+seal.height+3<=mark.y,'Wax seal must not overlap the address');await page.screenshot({path:out+'/today-post-'+w+'.png'});await showPieces(1);
   await panel.getByText('The fifth gift includes the next piece.',{exact:true}).waitFor();await panel.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/one-piece-'+w+'.png'});assert.equal(writes,0);await postView();
   const open=b('Open gift · 15 Coins');
   fail=true;await open.tap();await t('Rewards couldn’t load or save. No change is shown until it’s confirmed. Try again.').waitFor();await showPieces(1);await postView();await b('Try again').tap();await open.waitFor();
   wrong=true;await open.tap();await t('Rewards couldn’t load or save. No change is shown until it’s confirmed. Try again.').waitFor();await showPieces(1);await postView();await b('Try again').tap();await open.waitFor();
   await open.tap();await t('Today’s gift is collected.').waitFor();await showPieces(2);assert.equal(coins,55);await postView();assert.equal(await page.getByTestId('confirmed-reward-glint').count(),0,'Returning to a collected post must not replay celebration');assert.equal(await open.count(),0);
   await page.reload();await showPieces(2);await postView();assert.equal(await open.count(),0);
   // Advance the fictional server to the fifth day of the next cycle.
   claimed=false;day=5;await b('Home').tap();await b('Daily gift').tap();await showPieces(2);await postView();await open.tap();await page.getByTestId('gift-letter-open').waitFor();await showPieces(3);
   assert.equal(coins,70);assert.equal(writes,4);await panel.getByText('X: “...you kept every piece?”',{exact:true}).waitFor();
   await panel.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/complete-photo-'+w+'.png'});
   await page.reload();await showPieces(3);await postView();assert.equal(await open.count(),0);
   current=other;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),ses(other));await page.reload();await showPieces(0);
   current=owner;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),ses(owner));await page.reload();await showPieces(3);
   // Seventh-step page is an additional durable keepsake, never a second Coin reward.
   const archive=page.getByTestId('gift-note-archive');await archive.getByText('0/5 pages',{exact:true}).waitFor();
   assert.equal(await b('Read page 1: A small thing').count(),0);await postView();
   day=7;claimed=false;await b('Home').tap();await b('Daily gift').tap();await t('A new page from X is tucked inside today’s gift.').waitFor();await photoView();await archive.getByText('The seventh gift includes a new page.',{exact:true}).waitFor();await postView();
   await b('Open gift · 40 Coins').tap();await page.getByTestId('gift-letter-open').waitFor();await photoView();await archive.getByText('1/5 pages',{exact:true}).waitFor();assert.equal(coins,110);
   await b('Read page 1: A small thing').tap();await archive.getByText('I kept this here. Don’t have a big reaction or anything. It’s just a piece of paper.',{exact:true}).waitFor();
   await archive.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/gift-note-'+w+'.png'});
   await page.reload();await photoView();await archive.getByText('1/5 pages',{exact:true}).waitFor();await b('Read page 1: A small thing').tap();
   await b('Return to pages').tap();assert.equal(await b('Read page 2: The unfinished list').count(),0);assert.equal(writes,5);
   // Compare live colors and usable controls in the actual UI, not a static mock.
   for(const loc of [back,b('Read page 1: A small thing')]){const r=await loc.boundingBox();assert(r&&r.width>=44&&r.height>=44);}
   const color=loc=>loc.evaluate(e=>getComputedStyle(e).backgroundColor);
   assert.equal(await color(panel),'rgb(220, 238, 230)');assert.equal(await color(archive),'rgb(248, 231, 193)');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),w);
   await postView();assert.equal(await keep.count(),1);assert.equal(await color(keep),'rgb(224, 234, 241)');
   assert.equal(writes,5,'Browsing must never claim a gift');await page.screenshot({path:out+'/collected-post-'+w+'.png'});
   assert.deepEqual(errors,[]);console.log('Gift photo and note '+w+'px: exact fifth-step bonus, failed/wrong-owner claim, one reward, three pieces, restore and isolation PASS');
  }catch(e){await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
