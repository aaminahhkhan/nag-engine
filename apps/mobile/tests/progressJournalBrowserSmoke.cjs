const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-progress-shots';
fs.mkdirSync(out,{recursive:true});
const walletId=i=>'00000000-0000-4000-8000-'+String(1000-i).padStart(12,'0'),otherWalletId='00000000-0000-4000-8000-000000002000';
const A='00000000-0000-4000-8000-000000000931',B='00000000-0000-4000-8000-000000000932',today='2026-12-23',zone='Asia/Karachi',authKey='sb-lifequest-demo-auth-token';
const user=id=>({id,aud:'authenticated',role:'authenticated',email:'progress-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'});
const session=id=>({access_token:'progress-qa-only',refresh_token:'progress-qa-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:user(id)});
const study=id=>[{id:'exam-'+id,title:'Exam',kind:'exam',dueDate:'',nextStep:'',progress:[{id:'focus-'+id,date:'2026-12-22',note:'Focus',focusLog:{minutes:25,finishedAtMs:Date.parse('2026-12-22T12:00:00+05:00'),finishedZone:zone,studySessionId:'study-'+id,studyTopic:'Study'}}],
 studyPlan:{targetMinutes:0,sessions:[{id:'study-'+id,day:'2026-12-21',completedOn:'2026-12-22',minutes:id===A?25:80,topic:'Study',complete:true},{id:'not-done',day:today,minutes:120,topic:'Pending',complete:false}]}}];
const reviews=[{day:'2026-12-20',stage:'morning',energy:'unspecified',note:'A quiet day',focusTitle:null,timeZone:zone,counts:{done:0,pending:0,skipped:0,studyDoneMinutes:0,studyPendingMinutes:0},updatedAt:'2026-12-20T04:00:00Z'},{day:'2026-12-22',stage:'morning',energy:'low',note:'Private morning wording',focusTitle:'One chapter',timeZone:zone,counts:{done:0,pending:1,skipped:0,studyDoneMinutes:0,studyPendingMinutes:25},updatedAt:'2026-12-22T04:00:00Z'},{day:'2026-12-22',stage:'evening',energy:'steady',note:'Private text not sent',focusTitle:null,counts:{done:2,pending:1,skipped:0,studyDoneMinutes:25,studyPendingMinutes:0},updatedAt:'2026-12-22T20:00:00Z'}];
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const [w,h]of[[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
  const errors=[],requests=[],mutations=[],walletReads=[];let owner=A,wrong=w===390,wrongWallet=w===390,failClosureRead=w===430;
  page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.clock.install({time:new Date(today+'T12:00:00+05:00')});
   await page.addInitScript(({key,s,A,B,aStudy,bStudy,reviews})=>{
    if(localStorage.getItem('progress-seeded'))return;localStorage.setItem('progress-seeded','1');localStorage.setItem(key,JSON.stringify(s));
    localStorage.setItem('@lifequest/project-cards/v1/'+A,JSON.stringify(aStudy));localStorage.setItem('@lifequest/project-cards/v1/'+B,JSON.stringify(bStudy));
    localStorage.setItem('@lifequest/day-reviews/v1/'+A,JSON.stringify(reviews));
   },{key:authKey,s:session(A),A,B,aStudy:study(A),bStudy:study(B),reviews});
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(method==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=user(owner);
    if(u.pathname.endsWith('/rest/v1/profiles'))data={display_name:owner===A?'Journal A':'Journal B',gender:'unset',timezone:zone,onboarded_at:today+'T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
    // This fixture explicitly has all seven past days already closed. The
    // app's normal startup recovery must not manufacture closure writes here.
    if(u.pathname.endsWith('/rest/v1/day_closures')){
     assert.equal(u.searchParams.get('user_id'),'eq.'+owner);
     if(failClosureRead){failClosureRead=false;return route.fulfill({status:503,headers,json:{message:'Synthetic closure read outage'}});}
     data=Array.from({length:7},(_,i)=>({date:new Date(Date.parse(today+'T00:00:00Z')-(i+1)*86400000).toISOString().slice(0,10)}));
    }
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:owner===A?123:9,coins:owner===A?17:2,trust:20,streak_current:2,streak_best:5,shutdowns_today:0};
    if(u.pathname.endsWith('/rest/v1/coin_ledger')){
     walletReads.push(owner);assert.equal(method,'GET');assert.equal(u.searchParams.get('user_id'),'eq.'+owner);
     assert.equal(u.searchParams.get('select'),'id,user_id,delta,reason,created_at');
     assert.equal(u.searchParams.get('limit'),'11');assert.equal(u.searchParams.get('order'),'created_at.desc,id.desc');
     data=owner===A?Array.from({length:31},(_,i)=>({id:walletId(i),user_id:wrongWallet?B:A,delta:i===0?-30:10,reason:i===0?'x_room_purchase':'x_daily_gift',created_at:'2026-12-22T12:00:00Z'})):
      [{id:otherWalletId,user_id:B,delta:2,reason:'task_completed',created_at:'2026-12-22T12:00:00Z'}];
     const filter=u.searchParams.get('or');
     if(filter){const m=/^\(created_at\.lt\.([^,]+),and\(created_at\.eq\.([^,]+),id\.(lt|lte)\.([0-9a-f-]+)\)\)$/.exec(filter);assert(m&&m[1]===m[2]);data=data.filter(row=>row.created_at<m[1]||(row.created_at===m[1]&&(row.id<m[4]||m[3]==='lte'&&row.id===m[4])));}
     data=data.slice(0,11);
     wrongWallet=false;
    }
    if(u.pathname.includes('/rpc/')){
     const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
     if(['ensure_occurrences','prepare_routine_week','ensure_prayer_occurrences','evaluate_promises','close_day'].includes(action))
      assert.deepEqual(args,{p_date:args.p_date,expected_owner:owner,expected_zone:zone,expected_today:today});
     if(action==='progress_history_snapshot'){
      requests.push(args);assert.deepEqual(args,{expected_owner:owner,expected_zone:zone,expected_today:today,window_days:args.window_days});assert.ok([7,14,30].includes(args.window_days));
      const days=Array.from({length:args.window_days},(_,i)=>{
       const day=new Date(Date.parse(today+'T00:00:00Z')-(args.window_days-1-i)*86400000).toISOString().slice(0,10);
       const selected=day==='2026-12-22';
       return {day,closed:day!==today,done:selected?(owner===A?3:1):0,pending:selected&&owner===A?1:0,skipped:selected&&owner===A?1:0,task_xp:selected?(owner===A?30:9):0,task_coins:selected?(owner===A?5:1):0};
      });
      data={owner_id:wrong?B:owner,profile_day:today,profile_timezone:zone,window_days:args.window_days,days};wrong=false;
     } else if(action==='recovery_day_snapshot'){
      assert.equal(args.expected_owner,owner);assert.equal(args.expected_zone,zone);assert.equal(args.requested_day,'2026-12-10');
      data={owner_id:owner,profile_day:today,profile_timezone:zone,day:args.requested_day,closed:true,rows:[{id:'journal-exact-day',task_id:'past-task',status:'done',title:'Saved exact journal task',kind:'one_off',unavailable:false,can_carry:false,can_correct:false}]};
     } else if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
     else if(/(create_task|complete_occurrence|award|purchase|close_day|carry_forward|adjust_trust)/.test(action))mutations.push(action);
    }else if(method==='PATCH')mutations.push(u.pathname);
    return route.fulfill({status:200,headers,json:data});
   });
   const b=n=>page.getByRole('button',{name:n,exact:true}),r=n=>page.getByRole('radio',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),tab=n=>page.getByRole('tab',{name:n,exact:true});
   const choose=async n=>{await tab(n).tap();assert.equal(await tab(n).getAttribute('aria-selected'),'true');};
   await page.goto(site);await b('Progress journal').tap();await page.getByRole('heading',{name:'Progress journal',exact:true}).waitFor();
   const header=page.getByTestId('blue-hour-screen-header');
   // The initial title may briefly reflow while layout settles. Keep the
   // exact geometry assertion and wait only for that observable condition.
   let backBox,refreshBox;
   for(let attempt=0;attempt<25;attempt++){
    backBox=await header.getByRole('button',{name:'Home',exact:true}).boundingBox();refreshBox=await header.getByRole('button',{name:'Refresh',exact:true}).boundingBox();
    if(backBox&&refreshBox&&Math.abs(backBox.y-refreshBox.y)<3)break;
    await page.clock.runFor(50);
   }
   assert.ok(backBox&&refreshBox&&Math.abs(backBox.y-refreshBox.y)<3,'Journal toolbar controls share a row');
   const row=page.getByTestId('progress-day-2026-12-22');
   if(w===390){await page.getByTestId('progress-panel-overview').getByText(/Couldn’t verify your saved Agenda history/).waitFor();assert.equal(await row.count(),0);assert.equal(await page.getByTestId('progress-calendar').count(),0);assert.equal(await r('Days with records').count(),0);await b('Retry history').tap();}
   await row.waitFor({state:'attached'});assert.equal(await row.isVisible(),false);assert.equal(await tab('Overview').getAttribute('aria-selected'),'true');
   for(const name of ['Overview','Day by day','Coin history']){const rect=await tab(name).boundingBox();assert(rect&&rect.height>=44&&rect.width>=44&&rect.y+rect.height<=h);}
   const overview=page.getByTestId('progress-panel-overview'),summary=page.getByTestId('progress-agenda-summary');
   const metrics=await Promise.all(['Level','Total XP','Wallet Coins','Trust'].map(name=>overview.getByText(name,{exact:true}).locator('..').boundingBox()));
   assert(metrics.every(Boolean));assert(Math.abs(metrics[0].y-metrics[1].y)<3&&Math.abs(metrics[2].y-metrics[3].y)<3&&metrics[2].y>metrics[0].y,'Progression must form a balanced two-by-two grid');
   assert(Math.abs(metrics[0].x-metrics[2].x)<3&&Math.abs(metrics[1].x-metrics[3].x)<3);
   const counts=await Promise.all(['Checked','Left open','Skipped'].map(name=>summary.getByText(name,{exact:true}).locator('..').boundingBox()));
   assert(counts.every(Boolean)&&Math.max(...counts.map(r=>r.y))-Math.min(...counts.map(r=>r.y))<3,'Agenda status counts share one compact row');
   const color=async(locator)=>locator.evaluate(el=>({bg:getComputedStyle(el).backgroundColor,fg:getComputedStyle(el.querySelector('[data-testid="progress-metric-number"]')).color,label:getComputedStyle(el.lastElementChild).color}));
   const contrast=({fg,bg})=>{const lum=str=>{const [r,g,b]=str.match(/\d+/g).slice(0,3).map(n=>{const x=Number(n)/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4});return .2126*r+.7152*g+.0722*b;};const a=lum(fg),b=lum(bg);return(Math.max(a,b)+.05)/(Math.min(a,b)+.05);};
   const tones=await Promise.all(['Level','Total XP','Wallet Coins','Trust'].map(name=>color(overview.getByText(name,{exact:true}).locator('..'))));
   assert.equal(new Set(tones.map(t=>t.bg)).size,4,'progression concepts must not collapse to one color');assert.ok(tones.every(t=>contrast(t)>=4.5&&contrast({...t,fg:t.label})>=4.5));
   for(const [label,id] of [['Level','progress'],['Total XP','xp'],['Wallet Coins','coin'],['Trust','promises']]){const art=overview.getByText(label,{exact:true}).locator('..').getByTestId('quest-glyph-'+id);await art.waitFor();const size=await art.boundingBox();assert(size&&size.width===28&&size.height===28,label+' icon is readable and not a separate action');}
   const statusTones=await Promise.all(['Checked','Left open','Skipped'].map(name=>color(summary.getByText(name,{exact:true}).locator('..'))));
   assert.deepEqual(statusTones.map(t=>t.bg),['rgb(220, 235, 220)','rgb(247, 228, 186)','rgb(233, 225, 239)']);assert.ok(statusTones.every(t=>contrast(t)>=4.5&&contrast({...t,fg:t.label})>=4.5));
   const calendar=page.getByTestId('progress-calendar'),selected=page.getByTestId('progress-calendar-selection'),date=day=>calendar.getByTestId('progress-calendar-date-'+day);
   await calendar.waitFor();
   assert.equal(await calendar.locator('[data-testid^="progress-calendar-date-"]').count(),7);
   assert.equal(await date(today).getAttribute('aria-checked'),'true');
   await selected.getByText('No saved Agenda entries',{exact:true}).waitFor();
   await selected.getByText('No study minutes logged',{exact:true}).waitFor();
   assert.equal(await b('Earlier activity dates').isDisabled(),true);
   assert.equal(await b('Later activity dates').isDisabled(),true);
   for(const tile of await calendar.locator('[data-testid^="progress-calendar-date-"]').all()){
    const rect=await tile.boundingBox();assert(rect&&rect.width>=44&&rect.height>=44&&rect.x>=0&&rect.x+rect.width<=w);
   }
   const keyboardReads=requests.length;await date(today).focus();await page.keyboard.press('ArrowLeft');
   assert.equal(await date('2026-12-22').getAttribute('aria-checked'),'true');assert.equal(await date('2026-12-22').evaluate(el=>el===document.activeElement),true);
   await selected.getByText('3 checked, 1 left open, 1 skipped',{exact:true}).waitFor();await selected.getByText('25 min study logged',{exact:true}).waitFor();
   assert.equal(requests.length,keyboardReads,'keyboard selection reads the same verified snapshot');
   await date('2026-12-22').tap();assert.equal(await date('2026-12-22').getAttribute('aria-checked'),'true');
   await selected.getByText('3 checked, 1 left open, 1 skipped',{exact:true}).waitFor();
   await selected.getByText('25 min study logged',{exact:true}).waitFor();
   await selected.getByText('25 min finished timer · separate from study',{exact:true}).waitFor();
   assert.equal(await selected.getByText('Private morning wording',{exact:true}).count(),0);
   const open=await b('Open saved records for 22 Dec 2026').boundingBox();assert(open&&open.width>=44&&open.height>=44);
   const selectionColors=await selected.evaluate(el=>({bg:getComputedStyle(el).backgroundColor,fg:getComputedStyle(el.firstElementChild).color}));
   assert(contrast(selectionColors)>=4.5,'Calendar selected date has readable text contrast');
   await calendar.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/progress-journal-'+w+'.png'});
   await b('Refresh').tap();await date('2026-12-22').waitFor();assert.equal(await date('2026-12-22').getAttribute('aria-checked'),'true');
   await selected.getByText('25 min study logged',{exact:true}).waitFor();
   // The calendar pages through the chosen snapshot, with no new query on date/page selection.
   await r('14 days').tap();await date(today).waitFor();assert.equal(await date(today).getAttribute('aria-checked'),'true');
   const readsOnPage=requests.length;await b('Earlier activity dates').tap();await date('2026-12-10').waitFor();
   await date('2026-12-10').tap();assert.equal(await date('2026-12-10').getAttribute('aria-checked'),'true');
   // Selecting the already-active period must not discard the older date.
   await r('14 days').tap();await date('2026-12-10').waitFor();assert.equal(await date('2026-12-10').getAttribute('aria-checked'),'true');
   assert.equal(requests.length,readsOnPage);
   await b('Later activity dates').tap();await date(today).waitFor();assert.equal(await date(today).getAttribute('aria-checked'),'true');
   await b('Earlier activity dates').tap();await date('2026-12-10').tap();
   await b('Open saved records for 10 Dec 2026').tap();await t('Saved exact journal task').waitFor();await b('← Journal').tap();
   await calendar.waitFor();await date('2026-12-10').waitFor();assert.equal(await date('2026-12-10').getAttribute('aria-checked'),'true');
   assert.equal(await r('14 days').getAttribute('aria-checked'),'true');assert.equal(await tab('Overview').getAttribute('aria-selected'),'true');
   await r('30 days').tap();await date(today).waitFor();
   for(let i=0;i<4;i++)await b('Earlier activity dates').tap();
   await date('2026-11-24').waitFor();assert.equal(await calendar.locator('[data-testid^="progress-calendar-date-"]').count(),2);assert.equal(await b('Earlier activity dates').isDisabled(),true);
   const firstPage=calendar.getByRole('radiogroup',{name:'Activity dates'}).getByRole('radio');const partialReads=requests.length;
   await firstPage.last().focus();await page.keyboard.press('ArrowRight');assert.equal(await firstPage.first().getAttribute('aria-checked'),'true');assert.equal(await firstPage.first().evaluate(el=>el===document.activeElement),true);
   await page.keyboard.press('End');assert.equal(await firstPage.last().getAttribute('aria-checked'),'true');assert.equal(requests.length,partialReads);
   await r('7 days').tap();await date(today).waitFor();await calendar.scrollIntoViewIfNeeded();
   await b('See today in day by day').tap();await page.getByTestId('progress-day-'+today).waitFor();assert.equal(await tab('Day by day').getAttribute('aria-selected'),'true');await choose('Overview');

   if(w===430){await tab('Overview').focus();await page.keyboard.press('ArrowRight');await page.waitForFunction(()=>document.activeElement?.getAttribute('role')==='tab'&&document.activeElement?.getAttribute('aria-label')==='Day by day');assert.equal(await tab('Day by day').getAttribute('aria-selected'),'true');}else await choose('Day by day');assert.equal(await page.getByTestId('progress-agenda-summary').isVisible(),false);await row.waitFor();await row.getByText('3 checked · 1 left open · 1 skipped',{exact:true}).waitFor();
   await row.getByText('Task credit: 30 XP · 5 Coins',{exact:true}).waitFor();
   await row.getByText('25 min studied · 25 min finished timer (local)',{exact:true}).waitFor();
   await row.getByText('Energy: steady · saved evening check-in',{exact:true}).waitFor();assert.equal(await t('Private text not sent').count(),0);
   assert.equal(await page.locator('[data-testid^="progress-day-"]').count(),7);
   await r('Days with records').tap();await page.getByText('2 of 7 dates have saved tasks, study, timers or check-ins.',{exact:true}).waitFor();
   assert.equal(await page.locator('[data-testid^="progress-day-"]').count(),2);
   assert.equal(await page.getByTestId('progress-day-2026-12-20').count(),1,'Note-only day with unspecified energy is not filtered out');
   assert.equal(await t('Private morning wording').count(),0);assert.equal(await t('A quiet day').count(),0);
   const read=b('Read saved check-ins for 22 Dec 2026');const target=await read.boundingBox();assert(target&&target.height>=44&&target.width>=44);
   await read.tap();await t('Private morning wording').waitFor();await t('Private text not sent').waitFor();await t('Chosen focus: One chapter').waitFor();
   await page.getByTestId('journal-reflection-2026-12-22-evening').getByText('Original time zone not recorded',{exact:true}).waitFor();
   await page.getByTestId('journal-reflection-2026-12-22-morning').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/journal-reflections-'+w+'.png'});
   await b('Read saved check-ins for 20 Dec 2026').tap();await t('A quiet day').waitFor();assert.equal(await t('Private morning wording').count(),0);
   await b('Hide saved check-ins for 20 Dec 2026').tap();assert.equal(await t('A quiet day').count(),0);
   await r('All calendar dates').tap();assert.equal(await page.locator('[data-testid^="progress-day-"]').count(),7);
   // Calendar week uses the same verified seven-day source, but excludes
   // Sunday’s private note and retains Tuesday’s study/check-in records.
   const beforeCurrentWeek=requests.length;
   await r('This week').tap();
   assert.equal(await page.locator('[data-testid^="progress-day-"]').count(),3);
   assert.equal(await page.getByTestId('progress-day-2026-12-20').count(),0);
   await row.getByText('25 min studied · 25 min finished timer (local)',{exact:true}).waitFor();
   await r('Days with records').tap();await t('1 of 3 dates have saved tasks, study, timers or check-ins.').waitFor();
   assert.equal(await page.locator('[data-testid^="progress-day-"]').count(),1);
   await row.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/calendar-week-local-'+w+'.png'});
   await r('All calendar dates').tap();await r('7 days').tap();
   assert.equal(await page.locator('[data-testid^="progress-day-"]').count(),7);
   assert.equal(await page.getByTestId('progress-day-2026-12-20').count(),1);
   assert.equal(requests.length,beforeCurrentWeek);
   if(w===390){
    await r('Days with records').tap();
    const privateKey='@lifequest/day-reviews/v1/'+A,original=await page.evaluate(k=>localStorage.getItem(k),privateKey);
    await page.evaluate(k=>localStorage.setItem(k,'damaged fictional reviews'),privateKey);await b('Refresh').tap();
    await page.getByText('Showing all dates because saved check-ins could not be opened.',{exact:true}).waitFor();
    assert.equal(await r('Days with records').isDisabled(),true);assert.equal(await r('All calendar dates').getAttribute('aria-checked'),'true');assert.equal(await page.locator('[data-testid^="progress-day-"]').count(),7);
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),privateKey),'damaged fictional reviews');
    await page.evaluate(({k,v})=>localStorage.setItem(k,v),{k:privateKey,v:original});await b('Refresh').tap();await r('Days with records').waitFor();await r('All calendar dates').tap();await row.waitFor();
   }


   await page.clock.runFor(300);await row.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/progress-daily-'+w+'.png'});
   const wallet=page.getByTestId('wallet-history');
   assert.deepEqual(walletReads,[],'Wallet reads are explicit');
   await choose('Coin history');assert.equal(await row.isVisible(),false);assert.equal(await r('7 days').count(),0);
   if(w===390){await wallet.getByText(/Couldn’t verify your wallet history/).waitFor();assert.equal(await wallet.getByTestId('wallet-receipt-'+walletId(0)).count(),0);await b('Refresh Coin history').tap();}
   await wallet.getByTestId('wallet-receipt-'+walletId(0)).getByText('-30 Coins',{exact:true}).waitFor();
   assert.equal(await wallet.locator('[data-testid^="wallet-receipt-"]').count(),10);
   const spent=wallet.getByTestId('wallet-receipt-'+walletId(0)),earned=wallet.getByTestId('wallet-receipt-'+walletId(1));
   const receiptTone=async(row,amount)=>({bg:await row.evaluate(el=>getComputedStyle(el).backgroundColor),fg:await row.getByText(amount,{exact:true}).evaluate(el=>getComputedStyle(el).color)});
   const receiptTones=await Promise.all([receiptTone(spent,'-30 Coins'),receiptTone(earned,'+10 Coins')]);assert.notEqual(receiptTones[0].bg,receiptTones[1].bg);assert.ok(receiptTones.every(t=>contrast(t)>=4.5));
   await wallet.getByTestId('wallet-receipt-'+walletId(0)).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/wallet-history-'+w+'.png'});
   await b('Older receipts').tap();await wallet.getByTestId('wallet-receipt-'+walletId(19)).waitFor();assert.equal(await wallet.locator('[data-testid^="wallet-receipt-"]').count(),10);
   await b('Older receipts').tap();await wallet.getByTestId('wallet-receipt-'+walletId(29)).waitFor();assert.equal(await wallet.locator('[data-testid^="wallet-receipt-"]').count(),10);
   await b('Older receipts').tap();await wallet.getByTestId('wallet-receipt-'+walletId(30)).waitFor();assert.equal(await wallet.locator('[data-testid^="wallet-receipt-"]').count(),1);
   assert.equal(await b('Older receipts').isDisabled(),true);
   await b('Newer receipts').tap();await wallet.getByTestId('wallet-receipt-'+walletId(29)).waitFor();
   await b('Newer receipts').tap();await wallet.getByTestId('wallet-receipt-'+walletId(19)).waitFor();
   await b('Newer receipts').tap();await wallet.getByTestId('wallet-receipt-'+walletId(0)).waitFor();assert.equal(await wallet.locator('[data-testid^="wallet-receipt-"]').count(),10);
   await b('Hide Coin history').tap();assert.equal(await tab('Day by day').getAttribute('aria-selected'),'true');
   assert.equal(await wallet.getByTestId('wallet-receipt-'+walletId(0)).count(),0);
   await r('14 days').tap();await page.getByTestId('progress-day-2026-12-10').waitFor();assert.equal(await page.locator('[data-testid^="progress-day-"]').count(),14);
   await r('30 days').tap();await page.getByTestId('progress-day-2026-11-24').waitFor();assert.equal(await page.locator('[data-testid^="progress-day-"]').count(),30);
   await page.getByRole('button',{name:'View saved tasks for 10 Dec 2026',exact:true}).tap();
   await page.getByRole('heading',{name:'Day history',exact:true}).waitFor();await t('Saved exact journal task').waitFor();await t('Older saved records').waitFor();
   await b('← Journal').tap();await tab('Day by day').waitFor();assert.equal(await tab('Day by day').getAttribute('aria-selected'),'true');
   await page.getByTestId('progress-day-2026-12-10').waitFor();assert.ok(await r('30 days').getAttribute('aria-checked')==='true','return keeps the selected date available');
   await b('Home').tap();await page.evaluate(()=>location.hash='#/chat');
   const ask=async text=>{await page.getByRole('textbox',{name:'Message X',exact:true}).fill(text);await b('Send message').tap();};
   const requestsBefore=requests.length,coinsBefore=walletReads.length,choice=page.getByTestId('chat-history-choice'),input=page.getByRole('textbox',{name:'Message X',exact:true});
   await ask('What did I do last week?');await t('I can look at this calendar week, or the last 7, 14 or 30 dates including today. Which one do you want?').waitFor();await choice.waitFor();assert.equal(requests.length,requestsBefore);
   for(const label of ['This week','7 days','14 days','30 days','Not now']){const rect=await choice.getByRole('button',{name:label,exact:true}).boundingBox();assert(rect&&rect.height>=44&&rect.width>=44&&rect.x+rect.width<=w);}
   await choice.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/progress-choice-'+w+'.png'});
   await input.fill('An unsent draft');await choice.getByRole('button',{name:'14 days',exact:true}).tap();await tab('Overview').waitFor();await overview.getByText('3',{exact:true}).first().waitFor();
   assert.equal(await r('14 days').getAttribute('aria-checked'),'true');assert.equal(requests.at(-1).window_days,14);
   assert.equal(walletReads.length,coinsBefore);const back=await b('Chat').boundingBox();assert(back&&back.height>=44);
   await page.screenshot({path:out+'/progress-chat-period-'+w+'.png'});await choose('Day by day');
   await page.getByRole('button',{name:'View saved tasks for 10 Dec 2026',exact:true}).tap();await t('Saved exact journal task').waitFor();await b('← Journal').tap();await r('14 days').waitFor();assert.equal(await r('14 days').getAttribute('aria-checked'),'true');
   await b('Chat').tap();assert.equal(await input.inputValue(),'An unsent draft');await choice.waitFor({state:'hidden'});
   await ask('Show my progress');await choice.waitFor();await ask('thirty days please');await r('30 days').waitFor();await page.getByTestId('progress-day-2026-11-24').waitFor({state:'attached'});assert.equal(requests.at(-1).window_days,30);await b('Chat').tap();
   await ask('What did I do last Monday?');await choice.getByText('Choose a past date',{exact:true}).waitFor();await ask('10 Dec 2026');await t('Saved exact journal task').waitFor();await b('← Chat').tap();
   const beforeDismiss=requests.length;
   await ask('Show my progress');await choice.waitFor();await choice.getByRole('button',{name:'Not now'}).tap();await choice.waitFor({state:'hidden'});await ask('14 days');assert.equal(requests.length,beforeDismiss);
   await ask('Show my progress');await choice.waitFor();await ask('Tell me a joke');await choice.waitFor({state:'hidden'});await ask('14 days');assert.equal(requests.length,beforeDismiss);
   await ask('Show my progress');await choice.waitFor();await page.clock.fastForward(120001);await choice.waitFor({state:'hidden'});await ask('14 days');assert.equal(requests.length,beforeDismiss);
   await ask('Show my progress');await choice.waitFor();await b('Home').tap();await b('Chat with X').tap();await choice.waitFor({state:'hidden'});await ask('14 days');assert.equal(requests.length,beforeDismiss);
   await ask('What did I accomplish in the last 14 days?');await r('14 days').waitFor();await page.getByTestId('progress-day-2026-12-10').waitFor({state:'attached'});assert.equal(requests.at(-1).window_days,14);await b('Chat').tap();
   await ask('Open my progress journal');await tab('Overview').waitFor();await choose('Day by day');await row.waitFor();
   owner=B;await page.evaluate(({key,s})=>localStorage.setItem(key,JSON.stringify(s)),{key:authKey,s:session(B)});await page.reload();await tab('Overview').waitFor();assert.equal(await tab('Overview').getAttribute('aria-selected'),'true');assert.equal(await r('7 days').getAttribute('aria-checked'),'true');await date(today).waitFor();await date('2026-12-22').tap();await selected.getByText('1 checked, 0 left open, 0 skipped',{exact:true}).waitFor();await selected.getByText('80 min study logged',{exact:true}).waitFor();assert.equal(await selected.getByText('25 min study logged',{exact:true}).count(),0);assert.equal(walletReads.includes(B),false,'New account does not inherit the old explicit Coin history opening');await choose('Day by day');await row.getByText('1 checked · 0 left open · 0 skipped',{exact:true}).waitFor();
   await row.getByText('80 min studied · 25 min finished timer (local)',{exact:true}).waitFor();assert.equal(await row.getByText(/Energy:/).count(),0);assert.equal(await b('Read saved check-ins for 22 Dec 2026').count(),0);assert.equal(await t('Private morning wording').count(),0);
   await choose('Coin history');assert.equal(await row.isVisible(),false);assert.equal(await r('7 days').count(),0);await wallet.getByTestId('wallet-receipt-'+otherWalletId).getByText('+2 Coins',{exact:true}).waitFor();
   assert.equal(await wallet.getByTestId('wallet-receipt-'+walletId(0)).count(),0);
   assert.deepEqual(mutations,[]);assert.deepEqual(errors,[]);assert.ok(requests.some(v=>v.expected_owner===B));assert.ok(walletReads.includes(B));
   console.log('Progress '+w+'px PASS: exact owner/calendar 7/14/30, wrong-owner refusal, local study separate from focus, energy only from saved check-in, real Home and X routes, explicit bounded Coin receipts, no writes.');
  }catch(error){const failed=ctx.pages()[0];if(failed){await failed.screenshot({path:out+'/progress-failure-'+w+'.png'}).catch(()=>{});console.error('Progress failure visible text:',(await failed.locator('body').innerText().catch(()=>'' )).slice(0,2000));}throw error;}finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
