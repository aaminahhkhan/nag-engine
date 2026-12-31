const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/focus-peer',clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW||'2026-12-23T11:00:00Z');
const email='returning@example.invalid',name='Returning River';
(async()=>{
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({headless:true}),contexts=[],writes=[],reads=[],errors=[],external=[];
  let fault='',step='login';
  const make=async(label,account=email,display=name)=>{
    const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'});contexts.push(ctx);
    const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:clock});
    await ctx.route('**/*',async route=>{
      const req=route.request(),u=new URL(req.url());
      if(u.origin===new URL(site).origin)return route.continue();
      if(u.origin!==fixture){external.push(u.origin);return route.abort();}
      if(u.pathname.endsWith('/rpc/reviewed_focus_reward_action')){
        const body=req.postDataJSON();if(body.p_action!=='view')writes.push({label,...body});
        else reads.push({label,kind:'view',id:body.p_session_id});
      }
      if(u.pathname.endsWith('/rpc/reviewed_focus_reward_recovery')){
        reads.push({label,kind:'recovery'});const res=await route.fetch(),data=await res.json();
        if(label==='first'&&fault==='foreign'){fault='';return route.fulfill({response:res,json:{...data,owner_id:'00000000-0000-4000-8000-999999999999'}});}
        if(label==='first'&&fault==='outage'){fault='';return route.fulfill({response:res,status:503,json:{message:'Fictional service unavailable'}});}
        return route.fulfill({response:res,json:data});
      }
      return route.continue();
    });
    const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true});
    await page.goto(site);await page.getByRole('textbox',{name:'Email',exact:true}).fill(account);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(display).waitFor();
    await b('Focus & earn').tap();await page.getByTestId('focus-reward-screen').waitFor();
    const start=async n=>{await b(n+' min').tap();await b('Start focus session').tap();await t('SERVER-TIMED SESSION · '+n+' MIN').waitFor();};
    const cancel=async()=>{await b('Cancel session').tap();await b('Confirm cancellation').tap();await t('Session cancelled').waitFor();};
    const pointer=()=>page.evaluate(()=>{const key=Object.keys(localStorage).find(k=>k.startsWith('@lifequest/focus-reward-retry/v1/'));return key?JSON.parse(localStorage.getItem(key)):null;});
    const snap=async(n,locator)=>{if(locator)await locator.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/'+n+'-'+w+'.png'});};
    return {ctx,page,b,t,start,cancel,pointer,snap};
  };
  const advance=async seconds=>{const r=await fetch(fixture+'/qa/advance-focus',{method:'POST',headers:{'apikey':'local-signed-in-fixture-only','Content-Type':'application/json','X-LifeQuest-QA-Control':'local-fixture-clock'},body:JSON.stringify({email,seconds})});assert.equal(r.status,200);};
  try{
    const first=await make('first');
    step='first completes terminal session';await first.start(15);await first.cancel();const original=await first.pointer();assert.equal(original.minutes,15);
    await advance(1);
    step='independent second login starts new session';const peer=await make('peer');await peer.start(25);const peerPointer=await peer.pointer();assert.notEqual(peerPointer.id,original.id);
    const n=writes.length;
    await first.page.bringToFront();await first.b('Check').tap();
    if(process.env.LIFEQUEST_FOCUS_PEER_BASELINE==='1'){
      await first.t('Session cancelled').waitFor();await first.b('Start focus session').waitFor();
      assert.equal(await first.t('SERVER-TIMED SESSION · 25 MIN').count(),0);
      assert.deepEqual(await first.pointer(),original);assert.equal(writes.length,n);await first.snap('baseline-old-cancel',first.b('Start focus session'));
      console.log('REPRO: real peer starts 25 minutes but first device retains cancelled 15-minute receipt and only offers a new start.');return;
    }
    const saved=first.page.getByTestId('focus-peer-review');
    step='review exact peer';await saved.waitFor();await saved.getByText('25-minute saved session',{exact:true}).waitFor();
    assert.equal(await saved.getByText('ANOTHER SAVED SESSION',{exact:true}).evaluate(e=>getComputedStyle(e).color),'rgb(49, 78, 102)');
    assert.equal(await first.b('Start focus session').count(),0);assert.deepEqual(await first.pointer(),original);assert.equal(writes.length,n);
    const open=first.b('Open saved session');await open.scrollIntoViewIfNeeded();const rect=await open.boundingBox();assert(rect&&rect.width>=44&&rect.height>=44&&rect.x>=0&&rect.x+rect.width<=w&&rect.y>=0&&rect.y+rect.height<=h);await first.snap('peer-review',open);
    if(w===390){
      step='actual remote cancellation after review';await peer.page.bringToFront();await peer.cancel();await advance(1);await peer.start(45);const replacement=await peer.pointer();assert.notEqual(replacement.id,peerPointer.id);
      const before=writes.length;
      // The read before confirm must see a changed server snapshot, not adopt a replacement.
      await first.page.bringToFront();await open.tap();await first.t('The saved session changed. Check again before opening it.').waitFor();
      assert.deepEqual(await first.pointer(),original);assert.equal(writes.length,before);await first.snap('stale-refusal');
      await first.b('Check').tap();await saved.getByText('45-minute saved session',{exact:true}).waitFor();
      await open.tap();await first.t('SERVER-TIMED SESSION · 45 MIN').waitFor();assert.deepEqual(await first.pointer(),replacement);assert.equal(writes.length,before);
    }else{
      step='cancel review and retry verification';await first.b('Keep previous receipt').tap();assert.equal(await saved.count(),0);assert.deepEqual(await first.pointer(),original);
      fault=w===320?'outage':'foreign';await first.b('Check').tap();await first.t('Could not check for another saved session. Your previous receipt is kept.').waitFor();
      assert.deepEqual(await first.pointer(),original);assert.equal(writes.length,n);await first.b('Check').tap();await saved.getByText('25-minute saved session',{exact:true}).waitFor();
      if(w===430){
        const key='@lifequest/focus-reward-retry/v1/'+original.owner;
        const changed={...original,id:'00000000-0000-4000-8000-888888888888'};
        await first.page.evaluate(({key,changed})=>localStorage.setItem(key,JSON.stringify(changed)),{key,changed});
        await open.tap();await first.t('The saved session changed in another window. Check it again before acting.').waitFor();
        assert.deepEqual(await first.pointer(),changed);assert.equal(writes.length,n);
        await first.snap('local-pointer-refusal');
        await first.page.evaluate(({key,original})=>localStorage.setItem(key,JSON.stringify(original)),{key,original});
        await first.b('Check').tap();await saved.getByText('25-minute saved session',{exact:true}).waitFor();
      }
      await open.tap();await first.t('SERVER-TIMED SESSION · 25 MIN').waitFor();assert.deepEqual(await first.pointer(),peerPointer);assert.equal(writes.length,n);
    }
    await first.snap('resumed',first.page.getByTestId('focus-clock'));
    const exact=await first.pointer();await first.page.reload();await first.t('SERVER-TIMED SESSION · '+exact.minutes+' MIN').waitFor();assert.deepEqual(await first.pointer(),exact);
    assert.equal(await first.b('Confirm halfway check-in').isDisabled(),true);assert.equal(await first.b('Claim focus reward').isDisabled(),true);
    const beforeHistory=writes.length;await first.b('Show focus history').tap();await first.t('15 minutes · Cancelled').waitFor();await first.t(exact.minutes+' minutes · Last saved: active').waitFor();await first.b('Close focus history').tap();assert.equal(writes.length,beforeHistory);
    assert.equal(writes.filter(r=>r.label==='first').length,2);
    if(w===320){
      // Keep the first real UI foregrounded. Another independently signed-in
      // loopback client starts after its last successful terminal Check.
      step='peer starts between terminal check and explicit new start';await first.cancel();const settled=await first.pointer();await first.b('25 min').tap();
      const call=async(path,body,token)=>{const headers={apikey:'local-signed-in-fixture-only','Content-Type':'application/json'};if(token)headers.Authorization='Bearer '+token;const r=await fetch(fixture+path,{method:'POST',headers,body:JSON.stringify(body)});assert.equal(r.status,200);return r.json();};
      await advance(1);const auth=await call('/auth/v1/token?grant_type=password',{email,password:'fixturepass123'}),lateId=crypto.randomUUID();
      const late=await call('/rest/v1/rpc/reviewed_focus_reward_action',{expected_owner:auth.user.id,p_action:'start',p_session_id:lateId,p_minutes:45},auth.access_token);assert.equal(late.outcome,'active');
      const before=writes.length;await first.b('Start focus session').tap();await saved.getByText('45-minute saved session',{exact:true}).waitFor();assert.deepEqual(await first.pointer(),settled);assert.equal(writes.length,before);await first.snap('preflight-peer',open);
      await open.tap();await first.t('SERVER-TIMED SESSION · 45 MIN').waitFor();assert.equal((await first.pointer()).id,lateId);assert.equal(writes.length,before);
    }
    step='different owner';const other=await make('other','agenda@example.invalid','Agenda Birch');await other.b('Start focus session').waitFor();assert.equal(await other.page.getByTestId('focus-peer-review').count(),0);assert.equal(await other.pointer(),null);
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
    console.log('PASS '+w+' real independent credential sessions: exact peer review, stale/fault refusal, resume/reload without second start or reward, other owner separate.');
  }catch(e){console.error('FAIL '+step,e);for(const ctx of contexts){const page=ctx.pages()[0];console.error((await page.locator('body').innerText().catch(()=>'' )).slice(-3500));}throw e;}
  finally{for(const ctx of contexts)await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
