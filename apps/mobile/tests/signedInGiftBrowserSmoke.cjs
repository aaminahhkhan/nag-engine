// Verify the same loopback fictional reward contract used by the installed
// evidence phase, with real credentials and no injected auth session.
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const width=Number(process.env.LIFEQUEST_QA_WIDTH||390);
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-signed-in-gift';
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,timezoneId:'UTC'});
  const page=await ctx.newPage(),claims=[],errors=[],external=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/rpc/x_rewards_action')&&r.postDataJSON()?.p_action==='gift')claims.push(r.postDataJSON());});
  await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===new URL(site).origin||u.origin===fixture)return r.continue();external.push(u.origin);return r.abort();});
  const b=name=>page.getByRole('button',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
  const login=async email=>{await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();};
  const logout=async()=>{await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();};
  const post=async()=>{await b('Daily gift').tap();await page.getByTestId('daily-gift-view').waitFor();};
  const keepsakes=async n=>{await b('Open keepsakes').tap();await page.getByTestId('gift-photo-fragments').getByText(n+'/3 pieces',{exact:true}).waitFor();};
  const back=()=>b('← Back to today’s post').tap();
  const roomGift=b('Daily gift on the shelf');
  const room=()=>b("X's room").tap();
  const discover=async()=>{
   const envelope=page.getByTestId('room-gift-envelope');
   await envelope.waitFor();
   const art=await envelope.boundingBox(), target=await roomGift.boundingBox();
   assert(art&&target&&target.width>=44&&target.height>=44);
   const trophy=page.getByTestId('room-wall-trophy-first_steps');
   await trophy.waitFor();
   const base=await trophy.boundingBox();
   assert(base&&art.x+art.width<=base.x,'The gift and earned trophy have separate shelf space');
   const center={x:art.x+art.width/2,y:art.y+art.height/2};
   assert(await roomGift.evaluate((node,{x,y})=>node.contains(document.elementFromPoint(x,y)),center),
    'The physical shelf envelope receives the touch');
   await page.touchscreen.tap(center.x,center.y);
   await page.getByTestId('daily-gift-view').waitFor();
   await b('Back to room').waitFor();
   assert.equal(claims.length,0,'Discovering the envelope only opens the review');
  };
  try{
   await page.goto(site);await login('gift@example.invalid');await t('Gift Rowan').waitFor();await t('40 Coins').waitFor();
   await room();await discover();await b('Back to room').tap();await roomGift.waitFor();
   await page.screenshot({path:out+'/gift-shelf-'+width+'.png'});
   await discover();await t('40 Coins · Lv. 5').waitFor();
   await keepsakes(1);assert.equal(claims.length,0);await back();await b('Open gift · 15 Coins').tap();await t('Today’s gift is collected.').waitFor();await t('55 Coins · Lv. 5').waitFor();await keepsakes(2);await page.screenshot({path:out+'/gift-keepsakes-earned.png'});await back();assert.equal(await b('Open gift · 15 Coins').count(),0);assert.equal(claims.length,1);
   await b('Back to room').tap();
   await page.getByRole('heading',{name:'X’s room',exact:true}).waitFor();
   assert.equal(await page.getByTestId('room-gift-envelope').count(),0,'A confirmed claim removes the shelf envelope');
   await b('‹ Home').tap();await post();
   await page.reload();await t('55 Coins · Lv. 5').waitFor();await keepsakes(2);await back();assert.equal(await b('Open gift · 15 Coins').count(),0);await b('Home').tap();await logout();
   await login('returning@example.invalid');await t('Returning River').waitFor();await t('0 Coins').waitFor();await post();await keepsakes(0);await back();await t('0 Coins · Lv. 1').waitFor();assert.equal(claims.length,1);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
   console.log('Real credential gift fixture, exact single receipt, cold restore and owner isolation PASS');
  }catch(e){await page.screenshot({path:out+'/failure.png'}).catch(()=>{});throw e;}
  finally{await ctx.close();}
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
