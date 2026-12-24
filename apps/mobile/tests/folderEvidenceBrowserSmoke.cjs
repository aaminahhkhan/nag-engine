const {openProjectCard}=require('./projectNavigation.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-folder-review-shots';
fs.mkdirSync(out,{recursive:true});
const root=fs.mkdtempSync(path.join(os.tmpdir(),'lq-folder-fixture-'));
const normal=path.join(root,'chosen-fixture'),large=path.join(root,'too-large');
fs.mkdirSync(normal);fs.mkdirSync(large);fs.mkdirSync(path.join(normal,'private-path-sentinel'));
for(const name of ['Grade 10 Test.pdf','Physics Notes final.pdf','Physics Notes draft.pdf','old.txt','finished.pdf','unrelated-external-secret.txt'])fs.writeFileSync(path.join(normal,name),'PRIVATE FILE CONTENT MUST NEVER APPEAR');
fs.writeFileSync(path.join(normal,'private-path-sentinel','OLD.TXT'),'OTHER PRIVATE CONTENT');
for(let i=0;i<1001;i++)fs.writeFileSync(path.join(large,'unrelated-'+i+'.txt'),'fake');
const A='00000000-0000-4000-8000-000000000501',B='00000000-0000-4000-8000-000000000502',today='2026-12-23',zone='Asia/Karachi',at=Date.parse(today+'T12:00:00Z');
const user=id=>({id,aud:'authenticated',role:'authenticated',email:'folder-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'});
const session=id=>({access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:user(id)});
const evidence=name=>({name,modifiedAt:null,checkedAt:at-1000,source:'manual'});
const card=(id,title,fileEvidence,completed=false)=>({id,title,kind:'project',dueDate:'',nextStep:'Review work',progress:[],completed,...(fileEvidence?{fileEvidence}:{})});
const seed=[card('exact','Grade 10 test',evidence('GRADE 10 TEST.pdf')),card('new','Physics Notes'),card('ambiguous','Class notes',evidence('old.txt')),card('missing','English notes',evidence('missing.docx')),card('no','Maths homework'),card('done','Closed card',evidence('finished.pdf'),true)];
const other=[card('private-b','Other owner only',evidence('B private name.txt'))];
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},timezoneId:w===430?'UTC':zone,isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'});
 try{
  const page=await ctx.newPage(),errors=[],unexpected=[],requests=[];
  let owner=A;
  page.on('pageerror',e=>errors.push(e.message));
  await page.clock.install({time:new Date(at)});
  await page.addInitScript(({a,b,seed,other})=>{
   const auth='sb-lifequest-demo-auth-token',key=id=>'@lifequest/project-cards/v1/'+id;
   if(!localStorage.getItem(auth))localStorage.setItem(auth,JSON.stringify(a));
   if(!localStorage.getItem(key(a.user.id)))localStorage.setItem(key(a.user.id),JSON.stringify(seed));
   if(!localStorage.getItem(key(b.user.id)))localStorage.setItem(key(b.user.id),JSON.stringify(other));
   // Throw if the feature touches a file's private path or bytes.
   for(const name of ['arrayBuffer','text','stream','slice'])Object.defineProperty(File.prototype,name,{value(){throw Error('Private file bytes accessed: '+name)},configurable:true});
   Object.defineProperty(File.prototype,'webkitRelativePath',{get(){throw Error('Private file path accessed')},configurable:true});
  },{a:session(A),b:session(B),seed,other});
  await ctx.route('https://lifequest-demo.invalid/**',async route=>{
   const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
   const reply=(data,status=200)=>route.fulfill({status,headers,json:data});
   if(method==='OPTIONS')return route.fulfill({status:200,headers});
   requests.push({url:u.pathname,body:route.request().postData()});
   let data=[];
   if(u.pathname==='/auth/v1/user')data=user(owner);
   if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
   if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
   if(u.pathname.includes('/rpc/')){
    const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
    if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
    else if(/complete_occurrence|create_task|adjust_trust|award|purchase|delete_task|file_evidence/.test(action))unexpected.push(action);
   }
   return reply(data);
  });
  const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
  const saved=id=>page.evaluate(id=>JSON.parse(localStorage.getItem('@lifequest/project-cards/v1/'+id)),id);
  const panel=page.getByTestId('folder-evidence-review');
  const select=(file,title)=>panel.getByRole('checkbox',{name:'Select '+file+' for '+title,exact:true});
  const choose=async folder=>{const picker=page.waitForEvent('filechooser');await panel.getByRole('button',{name:'Choose a folder',exact:true}).tap();await (await picker).setFiles(folder,{timeout:folder===large?120000:30000});};
  const open=async()=>{await b('Check project files').tap();await panel.getByRole('button',{name:'Choose a folder',exact:true}).waitFor();};
  if(w===390){await page.goto(site+'#/cards');await open();}
  else{await page.goto(site+'#/chat');await f('Message X').fill('Check my project files');await b('Send message').tap();await panel.getByRole('button',{name:'Choose a folder',exact:true}).waitFor();}
  assert.deepEqual(await saved(A),seed);
  if(w===430){await choose(large);await panel.getByText('Choose a folder with at most 1,000 files. No partial check was made.',{exact:true}).waitFor();assert.deepEqual(await saved(A),seed);}
  await choose(normal);await panel.getByRole('heading',{name:'Review before saving'}).waitFor();
  await panel.getByText('7 files selected · 1 exact · 1 possible · 3 without a unique match',{exact:true}).waitFor();
  const matchesTab=panel.getByRole('tab',{name:'Matches',exact:true}),attentionTab=panel.getByRole('tab',{name:'Needs attention',exact:true});
  assert.equal(await matchesTab.getAttribute('aria-selected'),'true');
  assert.equal(await panel.getByText('Class notes',{exact:true}).count(),0);
  const savedock=panel.getByRole('button',{name:'Save selected file clues',exact:true});
  const bounds=await savedock.boundingBox();assert(bounds&&bounds.height>=44&&bounds.y+bounds.height<=h,'Save must be visible before scrolling');
  await attentionTab.tap();
  await panel.getByText('More than one file has this name. Choose a narrower folder; nothing will be guessed.',{exact:true}).waitFor();
  await panel.getByText('Not found in this folder. Your saved clue stays unchanged.',{exact:true}).waitFor();
  assert.equal(await select('Grade 10 Test.pdf','Grade 10 test').count(),0);
  await page.screenshot({path:out+'/attention-'+w+'.png'});
  if(w===430){await attentionTab.focus();await page.keyboard.press('ArrowLeft');await matchesTab.waitFor();assert.equal(await matchesTab.getAttribute('aria-selected'),'true');}
  else await matchesTab.tap();
  assert.equal(await select('Grade 10 Test.pdf','Grade 10 test').isChecked(),false);
  assert.equal(await panel.getByRole('button',{name:'Save selected file clues',exact:true}).isEnabled(),false);
  assert.equal(await panel.getByText('Closed card',{exact:true}).count(),0);
  assert.equal(await page.getByText(/PRIVATE FILE CONTENT|private-path-sentinel|unrelated-external-secret/).count(),0);
  await panel.getByRole('button',{name:'Select exact matches',exact:true}).tap();await select('Physics Notes final.pdf','Physics Notes').tap();
  await select('Physics Notes draft.pdf','Physics Notes').tap();
  assert.equal(await select('Physics Notes final.pdf','Physics Notes').isChecked(),false);
  assert.equal(await select('Physics Notes draft.pdf','Physics Notes').isChecked(),true);
  await panel.getByText('2 selected · only these filename clues will change.',{exact:true}).waitFor();
  await panel.getByRole('button',{name:'Close folder review',exact:true}).tap();await page.getByTestId('project-draft-leave').waitFor();await b('Keep editing').tap();await panel.getByText('2 selected · only these filename clues will change.',{exact:true}).waitFor();assert.equal(await select('Physics Notes draft.pdf','Physics Notes').isChecked(),true);
  await panel.getByRole('button',{name:'Save selected file clues',exact:true}).scrollIntoViewIfNeeded();
  await page.screenshot({path:out+'/review-'+w+'.png'});assert.deepEqual(await saved(A),seed);
  await panel.getByRole('button',{name:'Discard folder review',exact:true}).tap();assert.deepEqual(await saved(A),seed);
  await choose(normal);await panel.getByRole('button',{name:'Select exact matches',exact:true}).tap();await select('Physics Notes draft.pdf','Physics Notes').tap();
  if(w===390){
   // Simulate another already-open LifeQuest tab writing a progress note.
   await page.evaluate(({owner})=>{const k='@lifequest/project-cards/v1/'+owner;const data=JSON.parse(localStorage.getItem(k));data[2].progress=[{id:'other-tab',date:'2026-12-23',note:'Concurrent edit kept'}];localStorage.setItem(k,JSON.stringify(data));},{owner:A});
   await panel.getByRole('button',{name:'Save selected file clues',exact:true}).tap();
   await t('Saved cards or the review changed. Reload the cards before retrying; nothing was overwritten.').waitFor();
   assert.equal((await saved(A))[0].fileEvidence.name,'GRADE 10 TEST.pdf');assert.equal((await saved(A))[2].progress[0].note,'Concurrent edit kept');
   await b('Try again').tap();await panel.getByRole('button',{name:'Choose a folder',exact:true}).waitFor();await choose(normal);await panel.getByRole('button',{name:'Select exact matches',exact:true}).tap();await select('Physics Notes draft.pdf','Physics Notes').tap();
  }
  if(w===320){
   await page.evaluate(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k.startsWith('@lifequest/project-cards/v1/')){Storage.prototype.setItem=original;throw new DOMException('QA write failure','QuotaExceededError')}return original.call(this,k,v);};});
   await panel.getByRole('button',{name:'Save selected file clues',exact:true}).tap();await panel.getByText('Could not save the selected clues. Nothing was overwritten. Reload if the cards changed.',{exact:true}).waitFor();
   assert.deepEqual(await saved(A),seed);
  }
  await panel.getByRole('button',{name:'Save selected file clues',exact:true}).tap();await panel.getByText('Saved 2 file clues. No card was marked complete.',{exact:true}).waitFor();
  const result=await saved(A);assert.equal(result[0].fileEvidence.name,'Grade 10 Test.pdf');assert.equal(result[0].fileEvidence.source,'folder');assert.equal(result[1].fileEvidence.name,'Physics Notes draft.pdf');
  assert.equal(result[0].completed,false);assert.equal(result[1].completed,false);
  for(let i=2;i<result.length;i++)assert.deepEqual(result[i],w===390&&i===2?{...seed[i],progress:[{id:'other-tab',date:'2026-12-23',note:'Concurrent edit kept'}]}:seed[i]);
  assert.deepEqual(await saved(B),other);
  await page.reload();await openProjectCard(page,'Grade 10 test',{section:'Records'});await t('File clue: Grade 10 Test.pdf. This does not mark Grade 10 test complete.').waitFor();
  await b('File evidence').tap();
  const tabs=page.getByRole('tablist',{name:'File evidence sections'}),findTab=tabs.getByRole('tab',{name:'Find in folder'}),manualTab=tabs.getByRole('tab',{name:'Enter filename'});
  assert.equal(await tabs.getByRole('tab',{name:'Saved clue'}).getAttribute('aria-selected'),'true');
  const expectedStamp=await page.evaluate(({at,zone})=>new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short',timeZone:zone}).format(new Date(at)),{at:result[0].fileEvidence.checkedAt,zone});
  await page.getByText('Filename checked '+expectedStamp+'. Ask X “File clue for Grade 10 test” to recall it.',{exact:true}).waitFor();
  const oneChoose=async(label,folder)=>{const event=page.waitForEvent('filechooser');await b(label).tap();await(await event).setFiles(folder);};
  await oneChoose('Choose folder to recheck saved filename',normal);await t('Found one file with this name. Its contents were not checked.').waitFor();
  await b('Review folder check').tap();await page.getByRole('heading',{name:'Confirm folder check'}).waitFor();await page.screenshot({path:out+'/single-review-'+w+'.png'});await b('Discard file clue draft').tap();assert.deepEqual(await saved(A),result);
  if(w===390){await b('Review folder check').tap();await b('Save folder check').tap();await b('Choose folder to recheck saved filename').waitFor();const refreshed=(await saved(A))[0].fileEvidence;assert.equal(refreshed.name,result[0].fileEvidence.name);assert.equal(refreshed.source,'folder');assert(refreshed.checkedAt>=result[0].fileEvidence.checkedAt);result[0].fileEvidence=refreshed;}
  await findTab.tap();await f('Words to find in filenames').fill('old');
  await oneChoose('Choose a folder to check',normal);await page.getByText(/No unique matching names found.*Duplicate filenames were excluded/).waitFor();
  assert.equal(await b('Save clue: old.txt').count(),0);assert.deepEqual(await saved(A),result);
  if(w===430){
   await f('Words to find in filenames').fill('Grade 10 test');
   const late=page.waitForEvent('filechooser');await b('Choose a folder to check').tap();const oldPicker=await late;
   await f('Words to find in filenames').fill('Physics Notes');await oldPicker.setFiles(normal);await page.waitForTimeout(100);
   assert.equal(await b('Save clue: Physics Notes draft.pdf').count(),0,'A stale picker result was applied to a changed search');
  }
  await manualTab.tap();await f('Filename to record manually').fill('private/path.txt');await b('Review filename').tap();await t('Enter the filename only, without any folders or path.').waitFor();
  await f('Filename to record manually').fill('Teacher checklist.txt');await b('Review filename').tap();await b('Discard file clue draft').tap();assert.deepEqual(await saved(A),result);
  await b('Review filename').tap();await b('Replace file clue').tap();await t('File clue: Teacher checklist.txt. This does not mark Grade 10 test complete.').waitFor();
  result[0].fileEvidence=(await saved(A))[0].fileEvidence;
  assert.equal(result[0].fileEvidence.name,'Teacher checklist.txt');assert.equal(result[0].fileEvidence.source,'manual');
  assert.equal(result[0].completed,false);assert.deepEqual(await saved(A),result);
  await page.reload();await openProjectCard(page,'Grade 10 test',{section:'Records'});await t('File clue: Teacher checklist.txt. This does not mark Grade 10 test complete.').waitFor();
  if(w===430){owner=B;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),session(B));await page.reload();await b('Open card: Other owner only').waitFor();assert.equal(await b('Open card: Grade 10 test').count(),0);assert.equal(await page.getByTestId('project-card-detail').count(),0);assert.deepEqual(await saved(A),result);assert.deepEqual(await saved(B),other);}
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
  assert(!JSON.stringify(requests).includes('Physics Notes draft.pdf'));assert(!JSON.stringify(requests).includes('PRIVATE FILE CONTENT'));
  console.log('Folder evidence '+w+'px: actual selected-folder metadata only, exact/suggested/ambiguous/missing, choose/discard, storage guard/retry or account isolation, focused fixed action, one-card recheck/duplicate/manual review, persistence and no cloud writes PASS');
 }finally{await ctx.close()}
 }}finally{await browser.close();fs.rmSync(root,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
