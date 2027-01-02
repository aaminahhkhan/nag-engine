const {cardSection}=require('./projectNavigation.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-reference-shots';fs.mkdirSync(out,{recursive:true});
const A='00000000-0000-4000-8000-000000000951',B='00000000-0000-4000-8000-000000000952',day='2026-12-26',key=id=>'@lifequest/project-cards/v1/'+id;
const user=id=>({id,aud:'authenticated',role:'authenticated',email:'reference-'+id.slice(-3)+'@example.invalid',app_metadata:{},user_metadata:{},created_at:day+'T00:00:00Z'});
const session=id=>({access_token:'synthetic-reference-'+id,refresh_token:'fixture-only',expires_at:4102444800,expires_in:99999999,token_type:'bearer',user:user(id)});
const seed=[{id:'project',title:'Course project',kind:'project',dueDate:'2027-01-03',nextStep:'Read rubric',progress:[],fileEvidence:{name:'Rubric.pdf',source:'manual',modifiedAt:null,checkedAt:1766743200000}},{id:'exam',title:'Networks exam',kind:'exam',dueDate:'',nextStep:'Review notes',progress:[]}];
const privateLink={id:'foreign',label:'Other private link',url:'https://other.invalid/private'};
(async()=>{const browser=await chromium.launch({headless:true});try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage(),errors=[],writes=[],opened=[];let actor=A;
 try{
  page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(day+'T10:00:00+05:00')});
  await page.addInitScript(({session,seed,keyA,keyB,other})=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(session));if(!localStorage.getItem(keyA))localStorage.setItem(keyA,JSON.stringify(seed));if(!localStorage.getItem(keyB))localStorage.setItem(keyB,JSON.stringify(other));},{session:session(A),seed,keyA:key(A),keyB:key(B),other:[{...seed[0],references:[privateLink]}]});
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin===new URL(site).origin)return route.continue();
   if(u.origin==='https://course.example.invalid'){opened.push(u.href);return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><h1>Fictional course resource</h1>'});}
   if(u.origin!=='https://lifequest-demo.invalid')throw Error('Unexpected external connection '+u.origin);
   const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
   if(req.method()==='OPTIONS')return route.fulfill({status:200,headers});
   let data=[];if(u.pathname==='/auth/v1/user')data=user(actor);
   if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:actor,display_name:actor===A?'Rowan':'River',timezone:'Asia/Karachi',onboarded_at:day+'T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false};
   if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:5,trust:0,streak_current:0,streak_best:0};
   if(u.pathname.includes('/rpc/')){const action=u.pathname.split('/').at(-1),args=req.postDataJSON();data={};if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};else if(/create|complete|reward|purchase|adjust_trust|delete|save/i.test(action))writes.push(action);}
   else if(req.method()==='PATCH'||req.method()==='DELETE')writes.push(u.pathname);
   return route.fulfill({status:200,headers,json:data});
  });
  const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),panel=page.getByTestId('project-reference-links'),leave=page.getByTestId('project-draft-leave');
  const saved=id=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key(id));
  const go=async()=>{await page.goto(site+'#/cards');await b('Open card: Course project').tap();await cardSection(page,'Records');await b('Open reference links').tap();};
  const enter=async(label,url)=>{await b('Add reference link').tap();await f('Reference name').fill(label);await f('Reference HTTPS address').fill(url);await b('Review reference').tap();};
  await go();await panel.getByText('No saved references yet.',{exact:true}).waitFor();
  await enter('Invalid','javascript:alert(1)');await panel.getByText('Enter a complete HTTPS link without spaces or credentials.',{exact:true}).waitFor();await b('Cancel reference draft').tap();
  await enter('Rubric reference','https://course.example.invalid/rubric');await page.getByTestId('reference-link-review').waitFor();assert.deepEqual(await saved(A),seed);assert.deepEqual(opened,[]);
  await b('Home').tap();await leave.waitFor();await b('Keep editing').tap();await page.getByTestId('reference-link-review').waitFor();assert.deepEqual(await saved(A),seed);
  await b('Discard reference review').tap();assert.deepEqual(await saved(A),seed);
  await enter('Rubric reference','https://course.example.invalid/rubric');await b('Confirm reference').tap();await panel.getByText('Reference saved on this device.',{exact:true}).waitFor();
  let current=await saved(A),ref=current[0].references[0];assert.equal(ref.url,'https://course.example.invalid/rubric');assert.deepEqual(current[0].fileEvidence,seed[0].fileEvidence);assert.deepEqual(current[1],seed[1]);assert.deepEqual(current[0].progress,[]);
  await enter('Duplicate','https://COURSE.example.invalid/rubric');await panel.getByText('This exact link is already saved on the card.',{exact:true}).waitFor();await b('Cancel reference draft').tap();
  assert.deepEqual(await saved(A),current);assert.deepEqual(opened,[]);
  await page.reload();await b('Open card: Course project').tap();await cardSection(page,'Records');await b('Open reference links').tap();await panel.getByText('Rubric reference',{exact:true}).waitFor();
  const popup=ctx.waitForEvent('page');await b('Open external link: Rubric reference').tap();const resource=await popup;await resource.getByRole('heading',{name:'Fictional course resource'}).waitFor();await resource.close();assert.deepEqual(opened,['https://course.example.invalid/rubric']);
  await b('Edit reference: Rubric reference').tap();await f('Reference name').fill('Updated rubric');await f('Reference HTTPS address').fill('https://course.example.invalid/updated');await b('Review reference').tap();
  if(w===390){
   await page.evaluate(k=>{const data=JSON.parse(localStorage.getItem(k));data[0].nextStep='Concurrent note kept';localStorage.setItem(k,JSON.stringify(data));},key(A));
   await b('Confirm reference').tap();await panel.getByText('Could not confirm the saved card. Reload its current version; nothing was overwritten.',{exact:true}).waitFor();
   assert.equal((await saved(A))[0].nextStep,'Concurrent note kept');assert.deepEqual((await saved(A))[0].references,[ref]);
   await page.reload();await b('Open card: Course project').tap();await cardSection(page,'Records');await b('Open reference links').tap();await b('Edit reference: Rubric reference').tap();await f('Reference name').fill('Updated rubric');await f('Reference HTTPS address').fill('https://course.example.invalid/updated');await b('Review reference').tap();
  }
  await b('Confirm reference').tap();await panel.getByText('Updated rubric',{exact:true}).waitFor();assert.equal((await saved(A))[0].references[0].id,ref.id);
  await enter('Course outline','https://course.example.invalid/outline');await b('Confirm reference').tap();await panel.getByText('Course outline',{exact:true}).waitFor();
  await panel.scrollIntoViewIfNeeded();
  for(const label of ['Open external link: Updated rubric','Edit reference: Updated rubric','Remove reference: Updated rubric','Add reference link']){
   const rect=await b(label).boundingBox(),box=await panel.boundingBox();assert(rect&&box&&rect.height>=44&&rect.x>=box.x&&rect.x+rect.width<=box.x+box.width+.01,label+' must stay inside the reference panel');
  }
  await page.screenshot({path:out+'/references-'+w+'.png'});
  await b('Remove reference: Updated rubric').tap();await b('Discard reference review').tap();assert.equal((await saved(A))[0].references.length,2);
  await b('Remove reference: Updated rubric').tap();await b('Confirm remove reference').tap();await panel.getByText('Reference removed.',{exact:true}).waitFor();assert.equal((await saved(A))[0].references.length,1);assert.equal((await saved(A))[0].references[0].label,'Course outline');
  current=await saved(A);assert.deepEqual(opened,['https://course.example.invalid/rubric']);assert.deepEqual(writes,[]);
  await page.goto(site+'#/chat');await f('Message X').fill('Show my project Course project');await b('Send message').tap();
  const brief=page.getByTestId('chat-project-brief');await brief.getByText('Course project',{exact:true}).waitFor();assert.equal(await brief.getByText(/course.example.invalid|Course outline/).count(),0);
  await page.goto(site+'#/cards');
  // Exact account switch and cold restart never expose the owner's private URL.
  actor=B;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),session(B));await page.reload();await b('Open card: Course project').tap();await cardSection(page,'Records');await b('Open reference links').tap();await panel.getByText('Other private link',{exact:true}).waitFor();assert.equal(await panel.getByText('Course outline',{exact:true}).count(),0);assert.deepEqual(await saved(A),current);assert.deepEqual(errors,[]);
  console.log(w+'px project references: validation, explicit review, draft guard, local exact edit/reload, safe manual external open, removal, stale/owner isolation, no automatic network or business mutation PASS');
 }catch(e){await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});console.error(await page.locator('body').innerText().catch(()=>''));throw e;}finally{await ctx.close();}
}}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
