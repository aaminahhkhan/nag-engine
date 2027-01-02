const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-recovery';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:'UTC',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const errors=[],external=[],requests=[],changes=[],otherWrites=[];let step='sign-in entry';
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true});
 const login=async(email,password)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await b('Sign in').tap();};
 const savedSession=()=>page.evaluate(()=>{const e=Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k));return e?JSON.parse(e[1]):null;});
 const receipt=async()=>{const r=await ctx.request.post(fixture+'/qa/recovery-link',{headers:{apikey:'local-signed-in-fixture-only','X-LifeQuest-QA-Control':'local-fixture-clock'},data:{}});assert(r.ok());return r.json();};
 const response='If an account exists for that email, check your inbox for a recovery link. Open it in your browser.';
 await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
  if(u.pathname==='/auth/v1/recover')requests.push({body:req.postDataJSON(),target:u.searchParams.get('redirect_to')});
  else if(u.pathname==='/auth/v1/user'&&req.method()==='PUT')changes.push(req.postDataJSON());
  else if(['PATCH','DELETE'].includes(req.method())||/\/rpc\/(?:complete_occurrence|uncomplete_occurrence|save_reviewed|purchase|award|claim|create_chat_task|adjust_trust)/.test(u.pathname)||u.pathname.includes('/functions/v1/'))otherWrites.push(u.pathname);
  return route.continue();});
 try{
  await page.goto(site);await heading('Sign in').waitFor();
  await f('Email').fill('recovery@example.invalid');await page.getByLabel('Password',{exact:true}).fill('Never send this password');
  await b('Forgot password?').tap();await heading('Reset your password').waitFor();assert.equal(await f('Email').inputValue(),'recovery@example.invalid');assert.equal(await page.getByLabel('Password',{exact:true}).count(),0);assert.equal(requests.length,0);
  await page.screenshot({path:out+'/recovery-request-'+w+'.png'});
  if(w===390){
   await f('Email').fill('unknown-recovery@example.invalid');await b('Send recovery link').tap();await t(response).waitFor();assert.equal((await receipt()).link,null);assert.equal(requests[0].body.email,'unknown-recovery@example.invalid');
   await b('Back to sign in').tap();await b('Forgot password?').tap();
  }
  await f('Email').fill('recovery@example.invalid');await b('Send recovery link').tap();await t(response).waitFor();const issued=await receipt();assert(issued.link?.access_token);assert.equal(issued.changes,0);assert(requests.every(r=>r.target==='http://127.0.0.1:8766/?recover=1'&&!JSON.stringify(r.body).includes('Never send')));assert.equal(await savedSession(),null);
  step='ordinary other account remains active outside recovery';
  await b('Back to sign in').tap();await login('returning@example.invalid','fixturepass123');await t('Returning River').waitFor();const ordinary=await savedSession();assert(ordinary?.user?.email==='returning@example.invalid');
  step='invalid recovery route cannot overwrite other saved owner';
  await page.goto(site+'?recover=1#type=recovery&access_token=invalid-only');await heading('Recovery link unavailable').waitFor();assert.equal(await page.evaluate(()=>location.hash),'');assert.deepEqual(await savedSession(),ordinary);await b('Return to LifeQuest').tap();await t('Returning River').waitFor();
  step='verified isolated recovery link and explicit password update';
  const link=site+'?recover=1#'+new URLSearchParams({type:'recovery',...issued.link,token_type:'bearer',expires_in:'1800'}).toString();
  await page.goto(link);await t('recovery@example.invalid').waitFor();assert.equal(await page.evaluate(()=>location.hash),'');assert.deepEqual(await savedSession(),ordinary);
  assert.equal(await page.evaluate(()=>Object.keys(localStorage).some(k=>k.includes('lifequest-ephemeral-recovery'))),false);
  await page.screenshot({path:out+'/verified-recovery-'+w+'.png'});
  const next='new-fixture-password456';await page.getByLabel('New password',{exact:true}).fill(next);await page.getByLabel('Confirm new password',{exact:true}).fill('mismatch');
  assert.equal(await b('Save new password').isEnabled(),false);assert.equal(changes.length,0);
  await page.getByLabel('Confirm new password',{exact:true}).fill(next);await b('Save new password').tap();await heading('Password changed').waitFor();
  assert.equal((await receipt()).changes,1);assert.deepEqual(changes,[{password:next,code_challenge:null,code_challenge_method:null}]);assert.deepEqual(await savedSession(),ordinary);
  await b('Return to LifeQuest').tap();await t('Returning River').waitFor();
  if(w===390){await page.goto(link);await heading('Recovery link unavailable').waitFor();assert.equal((await receipt()).changes,1);assert.deepEqual(await savedSession(),ordinary);await b('Return to LifeQuest').tap();await t('Returning River').waitFor();}
  await b('Settings').tap();await b('Sign out').tap();await heading('Sign in').waitFor();
  step='only the new password signs into the recovered account';
  await login('recovery@example.invalid','fixturepass123');await t('Invalid login credentials').waitFor();await login('recovery@example.invalid',next);await t('Recovery Willow').waitFor();await t('0 Coins').waitFor();assert.equal((await savedSession()).user.email,'recovery@example.invalid');
  assert.deepEqual(otherWrites,[]);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);console.log(w+'px actual fictional recovery request, invalid-link refusal, verified isolated password change, other owner preserved, new sign-in and no business writes PASS');
 }catch(e){console.error('FAILED',step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-2000));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
 finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
