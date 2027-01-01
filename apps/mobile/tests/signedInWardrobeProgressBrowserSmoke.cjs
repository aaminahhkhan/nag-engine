const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?640:w===430?900:844,out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-wardrobe-progress';
const fixed=process.env.LIFEQUEST_QA_FIXED_NOW,before=process.env.LIFEQUEST_QA_WARDROBE_BEFORE==='1';
if(!fixed)throw Error('Use exact fixture clock');fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:'UTC',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true});
 const card=page.getByTestId('shop-wardrobe-card-blue_hour_cardigan'),modal=page.getByRole('dialog',{name:'Blue Hour cardigan try-on',exact:true}),progress=modal.getByTestId('cardigan-unlock-progress');
 const reward=[],focus=[],errors=[],external=[],sideWrites=[];let owner,stage='login',fault=null;
 const snap=async n=>{stage=n;assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),w);
  // Capture a settled visual, not the legitimate translucent fade frame.
  await page.waitForFunction(()=>{const dialog=document.querySelector('[role="dialog"][aria-label="Blue Hour cardigan try-on"]');if(!dialog)return true;for(let el=dialog;el;el=el.parentElement)if(Number(getComputedStyle(el).opacity)<.999)return false;return true;});
  await page.screenshot({path:out+'/'+n+'-'+w+'.png'});console.log('PASS',w,n);};
 const login=async(email,name)=>{await page.getByLabel('Email',{exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');const auth=page.waitForResponse(r=>r.url().includes('/auth/v1/token')&&r.ok());await b('Sign in').tap();owner=(await(await auth).json()).user.id;await t(name).waitFor();};
 const shop=async()=>{await b('Shop').tap();await b('Try on Blue Hour cardigan').waitFor();};
 const jump=async(name,anchor,allowEndClamp=false)=>{const target=b('Jump to '+name);await target.scrollIntoViewIfNeeded();const box=await target.boundingBox(),wallet=await page.getByTestId('shop-wallet-strip').boundingBox();assert(box&&wallet&&box.height>=44&&box.width>=44);
  if(w===430){await target.focus();await page.keyboard.press('Enter');}else await target.tap();
  const a=page.getByTestId(anchor);await a.waitFor();
  await page.waitForFunction(({id,clamp})=>{const x=document.querySelector('[data-testid="'+id+'"]'),s=document.querySelector('[data-testid="shop-content"]');if(!x||!s)return false;const b=x.getBoundingClientRect(),v=s.getBoundingClientRect();return b.y>=v.y-3&&(clamp?b.y+b.height<=v.bottom+2:b.y<v.y+100);},{id:anchor,clamp:allowEndClamp});
  const after=await page.getByTestId('shop-wallet-strip').boundingBox();assert(after&&Math.abs(wallet.y-after.y)<2,'Wallet remains fixed across shelf jumps');
  if(w===430)await page.waitForFunction(id=>document.activeElement?.getAttribute('data-testid')===id,anchor);
 };
 const preview=async()=>{await b('Try on Blue Hour cardigan').tap();await modal.waitFor();};
 const noWrites=()=>{assert(reward.every(r=>r.p_action==='view'));assert(focus.every(r=>r.p_action==='view'));assert.deepEqual(sideWrites,[]);};
 const advance=async seconds=>{const r=await fetch(fixture+'/qa/advance-focus',{method:'POST',headers:{apikey:'local-signed-in-fixture-only','Content-Type':'application/json','X-LifeQuest-QA-Control':'local-fixture-clock'},body:JSON.stringify({email:'returning@example.invalid',seconds})});assert(r.ok);assert.equal((await r.json()).advanced,seconds);};
 try{
  page.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',async r=>{const u=new URL(r.request().url());if(u.origin!==new URL(site).origin&&u.origin!==fixture){external.push(u.origin);return r.abort();}
   if(u.origin===fixture&&u.pathname.includes('/rpc/')){
    const name=u.pathname.split('/').at(-1),body=r.request().postDataJSON();
    if(name==='x_rewards_action'){assert.equal(body.expected_owner,owner);reward.push(body);if(fault&&body.p_action==='view'){fault=null;return r.fulfill({status:503,json:{message:'Fictional unavailable'},headers:{'access-control-allow-origin':'*'}});}}
    else if(name==='reviewed_focus_reward_action'){assert.equal(body.expected_owner,owner);focus.push(body);}
    else if(/^(buy_|complete_|uncomplete_|purchase_|award_)/.test(name))sideWrites.push(name);
   }return r.continue();});
  await page.clock.install({time:new Date(fixed)});await page.goto(site);await login('returning@example.invalid','Returning River');await shop();await t('40 Coins · Lv. 5').waitFor();
  if(before){await t('Complete 3 focus sessions').scrollIntoViewIfNeeded();await snap('before-card');await preview();await modal.getByText('Earn this by completing three real tasks. Progress is never purchasable.',{exact:true}).waitFor();await modal.getByText('Earned after three completed tasks. A midnight-blue cardigan with gold stitching.',{exact:true}).waitFor();assert.equal(await modal.getByRole('button',{name:'Equip Blue Hour cardigan'}).count(),0);await snap('before-contradictory-preview');noWrites();return;}
  await b('Jump to X’s wardrobe').waitFor();await b('Jump to X’s wardrobe').scrollIntoViewIfNeeded();await snap('shop-shelves');
  if(w===430){await jump('Room goods','shop-shelf-room');await jump('Your look','shop-shelf-your-look');await jump('Streak grace','shop-shelf-grace',true);await snap('exact-grace-shelf');await jump('X’s wardrobe','shop-shelf-wardrobe');}else await jump('X’s wardrobe','shop-shelf-wardrobe');
  await card.getByText('2 of 3 claimed focus sessions',{exact:true}).waitFor();await card.scrollIntoViewIfNeeded();await snap('locked-card');
  await preview();await progress.getByText('2 of 3 claimed focus sessions',{exact:true}).waitFor();assert(!(await modal.innerText()).includes('three completed tasks'));assert(!(await modal.innerText()).includes('three real tasks'));assert.equal(await modal.getByRole('button',{name:'Equip Blue Hour cardigan'}).count(),0);assert.equal(await modal.getByRole('button',{name:'Confirm outfit purchase'}).count(),0);noWrites();
  const footer=modal.getByTestId('wardrobe-preview-actions'),beforeFooter=await footer.boundingBox();assert(beforeFooter);
  for(const name of ['Open Focus & earn','Refresh wardrobe progress','Close try-on']){const bb=await modal.getByRole('button',{name,exact:true}).boundingBox();assert(bb&&bb.height>=44&&bb.width>=44&&bb.y>=0&&bb.y+bb.height<=h,name+' must be reachable without scrolling at '+w);}
  await snap('locked-preview');await progress.scrollIntoViewIfNeeded();const afterFooter=await footer.boundingBox();assert(afterFooter&&Math.abs(afterFooter.y-beforeFooter.y)<2,'Preview controls stay fixed while artwork and reading scroll');await snap('progress-clear');
  if(w===390){fault='view';await modal.getByRole('button',{name:'Refresh wardrobe progress'}).tap();await modal.getByRole('alert').waitFor();assert.equal(await modal.getByRole('button',{name:'Open Focus & earn'}).isDisabled(),true);await snap('unavailable-preview');await modal.getByRole('button',{name:'Refresh wardrobe progress'}).tap();await progress.getByText('2 of 3 claimed focus sessions',{exact:true}).waitFor();await modal.getByRole('button',{name:'Open Focus & earn'}).waitFor();}
  if(w===430){await modal.getByRole('button',{name:'Close try-on'}).focus();await page.keyboard.press('Escape');await modal.waitFor({state:'hidden'});assert.equal(await b('Try on Blue Hour cardigan').evaluate(e=>document.activeElement===e),true);await preview();}
  await modal.getByRole('button',{name:'Open Focus & earn'}).tap();await page.getByTestId('focus-reward-screen').waitFor();await b('Start focus session').waitFor();noWrites();await snap('focus-ready');
  await b('15 min').tap();await b('Start focus session').tap();await b('Cancel session').waitFor();await advance(480);await b('Check').tap();await b('Confirm halfway check-in').tap();await t('Halfway check-in saved. Finish at your own pace.').waitFor();await advance(430);await b('Check').tap();await b('Claim focus reward').tap();await t('Reward received').waitFor();await t('+15 XP · +1 Coin').waitFor();assert.deepEqual(focus.filter(r=>r.p_action!=='view').map(r=>r.p_action),['start','confirm','claim']);assert(reward.every(r=>r.p_action==='view'));await snap('legitimate-focus-claim');
  await b('Shop').tap();await b('Try on Blue Hour cardigan').waitFor();await card.getByText('Owned',{exact:true}).waitFor();await t('41 Coins · Lv. 5').waitFor();await preview();await modal.getByText('Owned forever on this account.',{exact:true}).waitFor();assert.equal(await progress.count(),0);await snap('earned-without-equip');assert.equal(reward.filter(r=>r.p_action==='equip').length,0);
  await modal.getByRole('button',{name:'Equip Blue Hour cardigan'}).tap();await modal.getByText('X is wearing this now.',{exact:true}).waitFor();assert.deepEqual(reward.filter(r=>r.p_action!=='view'),[{p_action:'equip',p_item:'blue_hour_cardigan',expected_owner:owner}]);await modal.getByRole('button',{name:'Close try-on'}).tap();await card.getByText('Wearing',{exact:true}).waitFor();await page.reload();await b('Try on Blue Hour cardigan').or(t('Returning River')).first().waitFor();if(!await b('Try on Blue Hour cardigan').count())await shop();await card.getByText('Wearing',{exact:true}).waitFor();await t('41 Coins · Lv. 5').waitFor();await card.scrollIntoViewIfNeeded();await snap('owned-after-reload');
  if(w!==320){
   await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();
   await login('agenda@example.invalid','Agenda Birch');await shop();await jump('X’s wardrobe','shop-shelf-wardrobe');await preview();// Agenda Birch already has one older completed occurrence in its ordinary fixture, in addition to the one seeded for this test.
   await progress.getByText('2 of 3 completed tasks',{exact:true}).waitFor();assert.equal(await modal.getByRole('button',{name:'Open Focus & earn'}).count(),0);await snap('legacy-capped-locked');await modal.getByRole('button',{name:'Close try-on'}).tap();await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();
   await login('gift@example.invalid','Gift Rowan');await shop();await preview();await modal.getByText('Owned forever on this account.',{exact:true}).waitFor();assert.equal(await progress.count(),0);assert(!(await modal.innerText()).includes('three completed tasks'));assert.equal(await modal.getByRole('button',{name:'Equip Blue Hour cardigan'}).count(),1);await snap('durable-legacy-ownership');
  }
  assert.deepEqual(sideWrites,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.equal(reward.filter(r=>r.p_action!=='view').length,1);console.log('WARDROBE PROGRESS PASS',w);
 }catch(e){console.error('FAIL',w,stage,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-3500));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
