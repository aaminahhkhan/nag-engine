const {openProjectCard}=require('./projectNavigation.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-folder-transfer-shots';
fs.mkdirSync(out,{recursive:true});
const root=fs.mkdtempSync(path.join(os.tmpdir(),'lq-transfer-')),folder=path.join(root,'private-location');
fs.mkdirSync(folder);fs.mkdirSync(path.join(folder,'hidden-path'));
for(const name of ['Cedar lesson.md','Grade 10 test.pdf','Old notes.txt','Physics notes.pdf'])fs.writeFileSync(path.join(folder,name),'PRIVATE CONTENT NEVER READ');
fs.writeFileSync(path.join(folder,'hidden-path','old NOTES.txt'),'OTHER PRIVATE CONTENT');
const at=Date.parse('2026-12-23T12:00Z'),zone='Asia/Karachi',A='00000000-0000-4000-8000-000000000541',B='00000000-0000-4000-8000-000000000542';
for(const file of fs.readdirSync(folder)){const full=path.join(folder,file);if(fs.statSync(full).isFile())fs.utimesSync(full,new Date(at-3600000),new Date(at-3600000));}fs.utimesSync(path.join(folder,'hidden-path','old NOTES.txt'),new Date(at-3600000),new Date(at-3600000));
const user=id=>({id,aud:'authenticated',role:'authenticated',email:'transfer-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'});
const session=id=>({access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:user(id)});
const evidence=(name,checkedAt)=>({name,modifiedAt:null,checkedAt,source:'manual'});
const card=(id,title,fileEvidence)=>({id,title,kind:'project',dueDate:'',nextStep:'Review',progress:[],completed:false,...(fileEvidence?{fileEvidence}:{})});
const seed=[card('cedar','Cedar lesson'),card('g10','Grade 10 test',evidence('Grade 10 test.pdf',at-1000)),card('old','Class notes',evidence('old notes.txt',at-1000)),card('newer','Physics notes',evidence('Physics notes.pdf',at+60000))];
const other=[card('secret','Other owner',evidence('Only B.txt',at-1000))];
async function setup(browser,width,height,desktop=false){
 const ctx=await browser.newContext({viewport:{width,height},timezoneId:zone,acceptDownloads:true,isMobile:!desktop,hasTouch:!desktop,reducedMotion:width===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],requests=[],unexpected=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.clock.install({time:new Date(at+(desktop?0:120000))});
 await page.addInitScript(({a,b,seed,other,desktop})=>{
  const key=id=>'@lifequest/project-cards/v1/'+id;
  if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(a));
  if(!localStorage.getItem(key(a.user.id)))localStorage.setItem(key(a.user.id),JSON.stringify(seed));
  if(!localStorage.getItem(key(b.user.id)))localStorage.setItem(key(b.user.id),JSON.stringify(other));
  if(desktop){
   for(const name of ['arrayBuffer','text','stream','slice'])Object.defineProperty(File.prototype,name,{value(){throw Error('Original file bytes accessed: '+name)},configurable:true});
   Object.defineProperty(File.prototype,'webkitRelativePath',{get(){throw Error('Original private path accessed')},configurable:true});
  }
 },{a:session(A),b:session(B),seed,other,desktop});
 await ctx.route('https://lifequest-demo.invalid/**',async route=>{
  const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
  const reply=data=>route.fulfill({status:200,headers,json:data});
  if(method==='OPTIONS')return route.fulfill({status:200,headers});
  requests.push({url:u.pathname,body:route.request().postData()});
  let data=[];
  if(u.pathname==='/auth/v1/user')data=user(A);
  if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:A,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
  if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
  if(u.pathname.includes('/rpc/')){
   const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
   if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
   else if(/complete_occurrence|create_task|adjust_trust|award|purchase|delete_task|file_evidence/.test(action))unexpected.push(action);
  }
  return reply(data);
 });
 const b=name=>page.getByRole('button',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),saved=id=>page.evaluate(id=>JSON.parse(localStorage.getItem('@lifequest/project-cards/v1/'+id)),id);
 const verify=()=>{assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);assert(!JSON.stringify(requests).includes('Cedar lesson.md'));assert(!JSON.stringify(requests).includes('PRIVATE CONTENT'));assert(!JSON.stringify(requests).includes('private-location'));};
 return {ctx,page,b,t,saved,verify};
}
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const desktop=await setup(browser,1100,800,true);
  const transferFile=path.join(root,'lifequest-folder-list.txt');let capturedAt;
  try{
   const {page,b,t,saved,verify}=desktop;await page.goto(site+'#/cards');await b('Check project files').click();await b('Use a folder list from another device').click();await page.getByRole('tab',{name:'Make a list',exact:true}).click();
   const chooser=page.waitForEvent('filechooser');await b('Choose folder to make a list').click();await(await chooser).setFiles(folder);
   await t('5 filenames ready').waitFor();assert.deepEqual(await saved(A),seed);
   await page.screenshot({path:out+'/desktop-prepared.png'});
   const download=page.waitForEvent('download');await b('Download private folder list').click();const file=await download;assert.equal(file.suggestedFilename(),'lifequest-folder-list.txt');await file.saveAs(transferFile);
   const json=JSON.parse(fs.readFileSync(transferFile,'utf8'));assert.equal(json.format,'lifequest-folder-list-v1');assert.equal(json.files.length,5);capturedAt=json.capturedAt;assert(Number.isSafeInteger(capturedAt)&&capturedAt>=at&&capturedAt<at+60000,'Capture must be within the desktop fixture minute');assert.deepEqual(Object.keys(json).sort(),['capturedAt','files','format']);
   for(const entry of json.files)assert.deepEqual(Object.keys(entry).sort(),['modifiedAt','name']);
   assert(!JSON.stringify(json).includes('hidden-path'));assert(!JSON.stringify(json).includes('PRIVATE CONTENT'));assert.deepEqual(await saved(A),seed);verify();
  }finally{await desktop.ctx.close();}
  for(const [w,h] of [[320,700],[390,844],[430,900]]){
   const mobile=await setup(browser,w,h);
   try{
    const {page,b,t,saved,verify}=mobile;
    if(w===390){await page.goto(site+'#/cards');await b('Check project files').tap();}
    else {await page.goto(site+'#/chat');await page.getByRole('textbox',{name:'Message X',exact:true}).fill('Check my project files');await b('Send message').tap();}
    const panel=page.getByTestId('folder-evidence-review'),open=async()=>{await b('Use a folder list from another device').tap();await b('Open transferred folder list').waitFor();const rect=await b('Open transferred folder list').boundingBox();assert(rect&&rect.height>=44&&rect.y>=0&&rect.y+rect.height<=h,'Import action must be in the first viewport');};
    const importFile=async file=>{const chooser=page.waitForEvent('filechooser');await b('Open transferred folder list').tap();await(await chooser).setFiles(file);};
    await open();await page.screenshot({path:out+'/transfer-'+w+'.png'});
    if(w===430){const malicious=path.join(root,'invalid.txt');fs.writeFileSync(malicious,JSON.stringify({format:'lifequest-folder-list-v1',capturedAt:at,files:[{name:'private/example.txt',modifiedAt:null}]}));await importFile(malicious);await t('This is not a complete LifeQuest folder list. Nothing was saved.').waitFor();assert.deepEqual(await saved(A),seed);}
    await importFile(transferFile);await panel.getByText('5 transferred filenames · 1 exact · 1 possible · 2 without a unique match',{exact:true}).waitFor();
    assert.equal(await panel.getByText(/historical, not a live computer check/).count(),1);
    await panel.getByRole('tab',{name:'Needs attention',exact:true}).tap();
    await t('Your saved clue is newer than this list. It stays unchanged.').waitFor();await t('More than one file has this name. Choose a narrower folder; nothing will be guessed.').waitFor();
    await panel.getByRole('tab',{name:'Matches',exact:true}).tap();
    const selected=panel.getByRole('checkbox',{name:'Select Cedar lesson.md for Cedar lesson',exact:true});
    assert.equal(await selected.isChecked(),false);await selected.tap();
    await page.screenshot({path:out+'/review-'+w+'.png'});
    assert.deepEqual(await saved(A),seed);
    if(w===320){await b('Discard folder review').tap();assert.deepEqual(await saved(A),seed);await open();await importFile(transferFile);await selected.tap();}
    await b('Save selected file clues').tap();await t('Saved 1 file clue. No card was marked complete.').waitFor();
    const result=await saved(A);assert.equal(result[0].fileEvidence.name,'Cedar lesson.md');assert.equal(result[0].fileEvidence.source,'transfer');assert.equal(result[0].fileEvidence.transferredAt,capturedAt);assert.equal(result[0].completed,false);assert.deepEqual(result.slice(1),seed.slice(1));assert.deepEqual(await saved(B),other);
    await page.reload();await page.goto(site+'#/cards');await openProjectCard(page,'Cedar lesson',{section:'Records'});await b('File evidence').tap();
    await page.getByText(/List dated .*Not a live check of the computer/).waitFor();await page.screenshot({path:out+'/saved-'+w+'.png'});
    await page.goto(site+'#/chat');await page.getByRole('textbox',{name:'Message X',exact:true}).fill('File clue for Cedar lesson');await b('Send message').tap();await page.getByText('You reviewed “Cedar lesson.md” from a transferred folder list. I haven’t checked your computer or the work itself.',{exact:true}).waitFor();
    assert.deepEqual(await saved(A),result);verify();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    console.log('Desktop folder-list download → independent '+w+'px import, older/duplicate refusal, explicit selection, persisted provenance and X factual readback PASS');
   }finally{await mobile.ctx.close();}
  }
 }finally{await browser.close();fs.rmSync(root,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
