const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/';
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp';
const width=Number(process.env.LIFEQUEST_AUTH_WIDTH||390);
const baseline=process.env.LIFEQUEST_ARCHIVE_BASELINE==='1';
(async()=>{
 const browser=await chromium.launch({headless:true});
 let step='sign in';
 try{
 const ctx=await browser.newContext({viewport:{width,height:width===320?640:844},isMobile:true,hasTouch:true,timezoneId:'Asia/Karachi',reducedMotion:width===430?'reduce':'no-preference',acceptDownloads:true});
 const page=await ctx.newPage(),errors=[],reads=[];
 let fault='prefix';
 page.on('pageerror',e=>errors.push(e.message));
 await page.clock.install({time:new Date('2026-12-23T11:00:00Z')});
 await ctx.route('http://127.0.0.1:18765/rest/v1/**',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(req.method()!=='GET'||url.searchParams.get('select')!=='*'||!['events','nag_log'].includes(url.pathname.split('/').at(-1)))return route.continue();
  const response=await route.fetch(),rows=await response.json(),headers=response.headers();
  const table=url.pathname.split('/').at(-1),cursor=url.searchParams.get('id');
  reads.push({table,cursor,owner:url.searchParams.get('user_id'),prefer:req.headers()['prefer']||'',count:headers['content-range']});
  if(table==='events'){
   if(fault==='prefix'&&!cursor)rows.pop();
   if(fault==='second'&&cursor)rows.pop();
   if(fault==='missing'&&!cursor)delete headers['content-range'];
   if(fault==='changed'&&cursor)headers['content-range']='0-4/6';
   if(fault==='foreign'&&!cursor)rows[0]={...rows[0],user_id:'00000000-0000-4000-8000-999999999999'};
  }
  return route.fulfill({response,headers,json:rows});
 });
 const b=name=>page.getByRole('button',{name,exact:true}),box=name=>page.getByRole('checkbox',{name,exact:true}),t=value=>page.getByText(value,{exact:true});
 const login=async(email,name)=>{await page.getByRole('textbox',{name:'Email',exact:true}).fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const open=async()=>{await b('Settings').tap();await b('Your data & privacy').scrollIntoViewIfNeeded();await b('Your data & privacy').tap();await page.getByTestId('account-privacy-screen').waitFor();await page.getByRole('radio',{name:'Saved in your account'}).tap();await box('Cloud X interaction history').tap();};
 const owner=()=>page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
 const download=async()=>{const [file]=await Promise.all([page.waitForEvent('download'),b('Save export file').tap()]);return JSON.parse(await fs.readFile(await file.path(),'utf8'));};
 await page.goto(site);await login('returning@example.invalid','Returning River');const first=await owner();await open();
 step='truncated first page';
 await b('Prepare export').tap();
 if(baseline){
  await t('Cloud X interaction history: 199 records').waitFor();await page.screenshot({path:out+'/baseline-'+width+'.png'});
  const data=await download();assert.equal(data.sections[0].cloud.events.length,199);assert.equal(reads.filter(x=>x.table==='events').length,1);
  console.log(width+'px BASELINE reproduced incomplete 199/205-record archive accessible for download');return;
 }
 const failure=async()=>{await page.getByRole('alert').getByText(/No partial file was prepared|Nothing was prepared/).waitFor();assert.equal(await b('Save export file').count(),0);assert.equal(await box('Cloud X interaction history').getAttribute('aria-checked'),'true');};
 await failure();await page.screenshot({path:out+'/refusal-'+width+'.png'});
 if(width===390){
  for(const kind of ['second','missing','changed','foreign']){step='refuse '+kind;fault=kind;await b('Prepare export').tap();await failure();}
 }
 fault='none';step='complete counted archive';
 const start=reads.length;await b('Prepare export').tap();await t('Cloud X interaction history: 205 records').waitFor();
 assert.deepEqual(reads.slice(start).map(r=>[r.table,!!r.cursor,r.prefer.includes('count=exact')]),[['events',false,true],['events',true,true],['nag_log',false,true]]);
 await b('Show record breakdown').tap();await t('X activity events: 205 records').waitFor();await t('Nag history: 0 records').waitFor();
 await page.screenshot({path:out+'/review-'+width+'.png'});
 for(const target of [b('Hide record breakdown'),b('Save export file')]){await target.scrollIntoViewIfNeeded();const rect=await target.boundingBox();assert(rect&&rect.height>=44&&rect.width>=44);}
 const archive=await download(),rows=archive.sections[0].cloud.events;
 assert.equal(rows.length,205);assert.equal(new Set(rows.map(r=>r.id)).size,205);assert(rows.every(r=>r.user_id===first));assert.equal(rows.at(-1).payload.label,'River archive 205');assert.deepEqual(archive.sections[0].cloud.nag_log,[]);
 assert.equal(archive.sections.length,1);assert(!JSON.stringify(archive).includes('Willow archive'));
 if(width===430){
  step='separate authenticated account';await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('prayer@example.invalid','Prayer Willow');const second=await owner();assert.notEqual(second,first);await open();await b('Prepare export').tap();await t('Cloud X interaction history: 1 record').waitFor();const other=await download();assert.equal(other.sections[0].cloud.events[0].user_id,second);assert.equal(other.sections[0].cloud.events[0].payload.label,'Willow archive 1');assert(!JSON.stringify(other).includes('River archive')); }
 assert.deepEqual(errors,[]);console.log(width+'px actual credential complete archive: short page refused, 205 exact records and private breakdown'+(width===390?', missing/changed count, short second page and foreign row refused':width===430?', separate actual owner and reduced motion':'')+' PASS');
 }catch(e){console.error('FAILED AT '+step,e);await browser.contexts()[0]?.pages()[0]?.screenshot({path:out+'/failure-'+width+'.png'}).catch(()=>{});throw e}
 finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
