const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-proof-backup-shots';
fs.mkdirSync(out,{recursive:true});
const A='00000000-0000-4000-8000-000000000511',B='00000000-0000-4000-8000-000000000512',today='2026-12-23';
const user=id=>({id,aud:'authenticated',role:'authenticated',email:'proof-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'});
const session=id=>({access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:user(id)});
const base64=fs.readFileSync(path.resolve(__dirname,'../assets/room-moments/paper-star.png')).toString('base64');
const card={id:'fictional-proof',title:'Finished a demo',note:'Owner-approved fictional proof',createdAt:today+'T10:00:00.000Z',photo:{mime:'image/png',base64}};
const other={...card,id:'other-proof',title:'Other owner memory',note:'Other private note'};
const token='00000000-0000-4000-8000-000000000513';
const key=(owner,id)=>'@lifequest/achievement-proof/v1/'+owner+'/'+id;
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference',acceptDownloads:true});
 try{
 const page=await ctx.newPage(),errors=[],writes=[],reads=[],unexpected=[],archiveReads=[];
 let owner=A,revision=0,stored=null,lost=w===320;
 page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(today+'T16:00:00+05:00')});
 await page.addInitScript(({a,b,card,other})=>{
  if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(a));
  if(!localStorage.getItem('qa-proof-seeded')){localStorage.setItem('qa-proof-seeded','1');localStorage.setItem('@lifequest/achievement-proof/v1/'+a.user.id+'/'+card.id,JSON.stringify(card));localStorage.setItem('@lifequest/achievement-proof/v1/'+b.user.id+'/'+other.id,JSON.stringify(other));}
 },{a:session(A),b:session(B),card,other});
 const meta=()=>stored?{id:stored.id,token,title:stored.title,created_at:stored.createdAt,backed_up_at:today+'T11:00:00Z',photo_chars:stored.photo.base64.length}:null;
 await ctx.route('https://lifequest-demo.invalid/**',async route=>{
  const u=new URL(route.request().url()),m=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
  const reply=(data,status=200)=>route.fulfill({status,headers,json:data});
  if(m==='OPTIONS')return route.fulfill({status:200,headers});
  let data=[];
  if(u.pathname==='/auth/v1/user')data=user(owner);
  if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:owner===A?'Nora':'Lina',gender:'unset',timezone:'Asia/Karachi',onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
  if(u.pathname.endsWith('/rest/v1/user_state'))data={level:6,xp_total:20,coins:45,trust:30,streak_current:0,streak_best:0,shutdowns_today:0};
  if(u.pathname.includes('/rpc/')){
   const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
   if(action==='x_rewards_action'){assert.equal(args.expected_owner,owner);if(args.p_action!=='view')unexpected.push(action);data={owner_id:owner,coins:45,level:6,tasks:2,best_streak:1,gift_day:2,claimed_today:false,room_open:true,owned:['lamp'],claimed:[],equipped:'lamp',star_jar_available:true,outcome:'view'};}
   else if(action==='lifequest_achievement_backups'){
    assert.equal(args.expected_owner,owner);reads.push(action);
    data={owner_id:owner,revision:owner===A?revision:0,used_bytes:owner===A&&stored?JSON.stringify(stored).length:0,rows:owner===A&&stored?[meta()]:[]};
   }else if(action==='lifequest_save_achievement_backup'){
    assert.equal(owner,A);assert.equal(args.expected_owner,A);assert.deepEqual(args.selected_card,card);writes.push(args);
    if(stored){data={owner_id:A,id:card.id,token,revision,outcome:'already_saved'};}
    else{assert.equal(args.expected_revision,revision);stored=card;revision++;data={owner_id:A,id:card.id,token,revision,outcome:'saved'};}
    if(lost){lost=false;return reply({message:'Lost confirmation'},503);}
   }else if(action==='lifequest_read_achievement_backup'){
    assert.equal(owner,A);assert.deepEqual(args,{expected_owner:A,selected_id:card.id,selected_token:token});reads.push(action);
    data={owner_id:A,id:card.id,token,outcome:'found',card:stored};
   }else if(action==='lifequest_remove_achievement_backup'){
    assert.equal(owner,A);assert.equal(args.expected_owner,A);assert.equal(args.selected_token,token);writes.push(args);
    if(args.expected_revision!==revision)data={owner_id:A,id:card.id,outcome:'stale',revision};
    else{stored=null;revision++;data={owner_id:A,id:card.id,outcome:'removed',revision};}
   }else if(action==='lifequest_achievement_backup_archive'){
    assert.equal(args.expected_owner,owner);archiveReads.push(owner);data={owner_id:owner,rows:owner===A&&stored?[{user_id:A,card:stored,backed_up_at:today+'T11:00:00Z'}]:[]};
   }else if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
   else if(/complete_occurrence|create_task|adjust_trust|award|purchase|delete_task/.test(action))unexpected.push(action);
   if(action!=='lifequest_save_achievement_backup')assert(!JSON.stringify(args).includes(base64),'Photo bytes are never sent by other RPCs');
  }
  return reply(data);
 });
 const b=name=>page.getByRole('button',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
 const cards=page.getByTestId('personal-achievement-card'),panel=page.getByTestId('achievement-backup-panel'),review=page.getByTestId('proof-backup-review');
 const storedLocal=(id,c)=>page.evaluate(k=>localStorage.getItem(k),key(id,c.id));
 await page.goto(site+'#/achievements');await page.getByRole('tab',{name:'My memories',exact:true}).tap();await cards.getByText(card.title,{exact:true}).waitFor();assert.equal(reads.length,0);assert.equal(writes.length,0);
 await b('Manage private backups').tap();await b('Back up: '+card.title).tap();await review.getByText('Review private upload',{exact:true}).waitFor();
 assert.equal(writes.length,0);await page.getByRole('tab',{name:'Milestones',exact:true}).tap();await page.getByTestId('achievement-leave-review').waitFor();await b('Keep working').tap();await review.getByText('Review private upload',{exact:true}).waitFor();await b('Cancel backup review').tap();assert.equal(writes.length,0);
 await b('Back up: '+card.title).tap();await review.getByText('Review private upload',{exact:true}).waitFor();
 await page.getByRole('tab',{name:'My styles',exact:true}).tap();await page.getByTestId('achievement-leave-review').waitFor();await b('Discard and continue').tap();
 await page.getByRole('heading',{name:'Make it yours',exact:true}).waitFor();assert.equal(writes.length,0);
 await page.getByRole('tab',{name:'My memories',exact:true}).tap();await b('Manage private backups').tap();
 await b('Back up: '+card.title).tap();await review.getByText('Review private upload',{exact:true}).waitFor();
 await review.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/upload-review-'+w+'.png'});
 await b('Confirm private backup').tap();
 if(w===320){await panel.getByText('Couldn’t confirm this backup. Open the backup list or retry the same reviewed copy.',{exact:true}).waitFor();assert.equal(revision,1);await b('Confirm private backup').tap();}
 await panel.getByText('Private account copy saved. Your device memory and rewards stayed unchanged.',{exact:true}).waitFor();
 assert.equal(revision,1);assert.equal(writes.length,w===320?2:1);assert.deepEqual(JSON.parse(await storedLocal(A,card)),card);
 await b('View account backups').tap();await b('Review restore: '+card.title).waitFor();
 // Explicit device-only removal must not remove the account copy.
 await b('Close private backups').tap();await b('Open memory: '+card.title).tap();await b('Remove memory').tap();await b('Confirm remove memory').tap();await t('A little shelf for your first achievement.').waitFor();await cards.waitFor({state:'detached'});
 assert.equal(await storedLocal(A,card),null);assert(stored);
 // The panel was closed by the local deletion review. Reopen and restore.
 await b('Manage private backups').tap();await b('View account backups').tap();await b('Review restore: '+card.title).tap();
 await review.getByText('Review memory to restore',{exact:true}).waitFor();await review.getByText(card.note,{exact:true}).waitFor();
 await b('Restore selected memory').tap();await panel.getByText('Restored this memory on this device. Your cloud copy remains private.',{exact:true}).waitFor();await b('Close private backups').tap();await cards.getByText(card.title,{exact:true}).waitFor();
 assert.deepEqual(JSON.parse(await storedLocal(A,card)),card);assert.deepEqual(JSON.parse(await storedLocal(B,other)),other);
 // Export only explicit cloud backup category and confirm no hidden token in file.
 await page.goto(site);await b('Settings').tap();await b('Your data & privacy').tap();
 await page.getByRole('radio',{name:'Saved in your account',exact:true}).tap();await page.getByRole('checkbox',{name:'Private cloud achievement backups',exact:true}).tap();
 await b('Prepare export').tap();await t('Private cloud achievement backups: 1 record').waitFor();
 const download=page.waitForEvent('download');await b('Save export file').tap();const file=await download,archive=JSON.parse(fs.readFileSync(await file.path(),'utf8'));
 assert.equal(archive.sections.length,1);assert.deepEqual(archive.sections[0].cloud.achievement_backups[0].card,card);assert.equal(archive.sections[0].cloud.achievement_backups[0].token,undefined);assert.deepEqual(archiveReads,[A]);
 await page.goto(site+'#/achievements');await page.getByRole('tab',{name:'My memories',exact:true}).tap();await cards.waitFor();await b('Manage private backups').tap();await b('View account backups').tap();await b('Remove cloud copy: '+card.title).tap();
 if(w===390){revision++;await b('Confirm remove cloud copy').tap();await panel.getByText('The cloud copy changed. Review the backup list again before removing it.',{exact:true}).waitFor();assert(stored);await b('View account backups').tap();await b('Remove cloud copy: '+card.title).tap();}
 if(w===430){
  owner=B;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),session(B));await page.reload();await page.getByRole('tab',{name:'My memories',exact:true}).tap();await cards.getByText(other.title,{exact:true}).waitFor();
  await b('Manage private backups').tap();await b('View account backups').tap();await panel.getByText('No private account copies yet.',{exact:true}).waitFor();assert.equal(await b('Review restore: '+card.title).count(),0);
  owner=A;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),session(A));await page.reload();await page.getByRole('tab',{name:'My memories',exact:true}).tap();await cards.getByText(card.title,{exact:true}).waitFor();await b('Manage private backups').tap();await b('View account backups').tap();await b('Remove cloud copy: '+card.title).tap();
 }
 await b('Confirm remove cloud copy').tap();await panel.getByText('Cloud copy removed. Your device memory was not deleted.',{exact:true}).waitFor();
 assert.equal(stored,null);assert.deepEqual(JSON.parse(await storedLocal(A,card)),card);
 assert.deepEqual(JSON.parse(await storedLocal(B,other)),other);assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
 await page.getByText('45 Coins · Lv. 6',{exact:true}).waitFor();
 console.log('Private proof backup '+w+'px: reviewed upload only, exact retry, device removal/restore, selected export, stale removal/account switch, no reward mutations PASS');
 }finally{await ctx.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
