const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-topic-memory';
fs.mkdirSync(out,{recursive:true});
const day='2026-12-24',A='00000000-0000-4000-8000-000000000171',B='00000000-0000-4000-8000-000000000172',auth='sb-lifequest-demo-auth-token';
const session=owner=>({access_token:'fixture-'+owner,refresh_token:'fixture-only',expires_at:4102444800,expires_in:999999999,user:{id:owner,aud:'authenticated',role:'authenticated',email:'topic-fixture@example.invalid',app_metadata:{},user_metadata:{},created_at:day+'T00:00:00Z'}});
const memoryKey=owner=>'@lifequest/planner-memory/v1/'+owner,historyKey=owner=>'@lifequest/device-chat-history/v1/'+owner;
const note=(id,text,minute,extra={})=>({id,text,scope:'study',kind:'preference',updatedAt:day+'T01:'+String(minute).padStart(2,'0')+':00Z',expiresOn:null,useInChat:true,...extra});
const notes=[note('old','Exam preparation: solve arrays',1),note('second','Exam prep: read chapter',2),note('third','Exam prep: write SQL',3),note('split','Preparation for the exam: check graphs',4),note('unrelated','Newest irrelevant lecture',9),note('private','Exam prep SECRET_PRIVATE',8,{useInChat:false}),note('expired','Exam prep SECRET_EXPIRED',7,{kind:'temporary',expiresOn:'2026-12-23'})];
async function check(browser,w,h){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],writes=[],external=[],requests=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.clock.install({time:new Date(day+'T12:00:00+05:00')});
  await page.addInitScript(({auth,s,key,notes,other,privateOther})=>{if(!localStorage.getItem(auth))localStorage.setItem(auth,JSON.stringify(s));if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(notes));if(!localStorage.getItem(other))localStorage.setItem(other,JSON.stringify(privateOther));},{auth,s:session(A),key:memoryKey(A),notes,other:memoryKey(B),privateOther:[note('other','Exam prep OTHER_OWNER',1)]});
  await ctx.route('**/*',async route=>{
   const u=new URL(route.request().url());if(u.origin===new URL(site).origin)return route.continue();
   const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
   if(u.hostname!=='lifequest-demo.invalid'){external.push(u.origin);return route.abort();}
   if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});
   const owner=route.request().headers().authorization?.includes(B)?B:A;let data=[];
   if(u.pathname==='/auth/v1/user')data=session(owner).user;
   if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:owner===A?'Nora':'Cedar',gender:'unset',timezone:'Asia/Karachi',onboarded_at:day+'T00:00:00Z',prayer_location:null,intensity:2,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
   if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0};
   if(u.pathname.includes('/rpc/')){
    const name=u.pathname.split('/').at(-1),args=route.request().postDataJSON()??{};data={};requests.push(JSON.stringify(args));
    if(name==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
    if(/(create_task|save_reviewed_task|create_chat_task|complete_occurrence|uncomplete_occurrence|purchase|adjust_trust|award|claim_passive|lifequest_memory_sync_write)/.test(name))writes.push(name);
   }
   return route.fulfill({status:200,headers,json:data});
  });
  const b=name=>page.getByRole('button',{name,exact:true}),input=page.getByRole('textbox',{name:'Message X',exact:true}),result=page.getByTestId('x-topic-memory-results'),send=async text=>{await input.fill(text);await b('Send message').tap();};
  const local=()=>page.evaluate(k=>localStorage.getItem(k),memoryKey(A)),history=()=>page.evaluate(k=>localStorage.getItem(k),historyKey(A));
  await page.goto(site+'#/chat');await input.waitFor();await b('Chat history').tap();await b('Keep future messages').tap();await page.getByText('History is on · Saved on this device',{exact:true}).waitFor();await b('Back to chat').tap();
  // Wait for the real local memory owner state, not a timing sleep.
  await b('X’s memory').tap();await page.getByText('Exam preparation: solve arrays',{exact:true}).waitFor();await b('Chat').tap();await input.waitFor();
  const before=await local();
  await input.fill('What do you remember about my exam prep?');await page.waitForTimeout(450);
  assert(!(await history()).includes('exam prep'),'Topic query draft must stay out of stored chat');
  await b('Send message').tap();await result.waitFor();await page.getByText('Here are 3 of 4 matching saved notes. You can review each one.',{exact:true}).waitFor();
  assert.deepEqual(await result.locator('[aria-label^="Review memory note"]').count(),3);
  for(const text of ['Exam prep: write SQL','Exam prep: read chapter','Exam preparation: solve arrays'])await result.getByText(text,{exact:true}).waitFor();
  for(const text of ['SECRET_PRIVATE','SECRET_EXPIRED','OTHER_OWNER','Preparation for the exam: check graphs','Newest irrelevant lecture'])assert.equal(await page.getByText(text,{exact:false}).count(),0);
  await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).messages.some(m=>m.text.includes('private memory note and was not saved')),historyKey(A));
  assert(!/exam prep|solve arrays|write SQL|SECRET_PRIVATE|SECRET_EXPIRED/i.test(await history()));
  assert.equal(await local(),before);assert.deepEqual(writes,[]);
  await result.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/memory-topic-'+w+'.png'});
  const review=result.getByRole('button',{name:'Review memory note 3',exact:true});const box=await review.boundingBox();assert(box&&box.height>=44);
  await review.tap();const editor=page.getByTestId('memory-note-editor');await editor.waitFor();assert.equal(await editor.getByRole('textbox',{name:'Memory note'}).inputValue(),'Exam preparation: solve arrays');assert.equal(await local(),before);
  await b('Cancel').tap();await b('Chat').tap();await input.waitFor();
  await send('Find my saved notes about SECRET PRIVATE');await page.getByText('I couldn’t find a current chat-enabled note matching that topic. You can check X’s memory.',{exact:true}).waitFor();
  assert.equal(await page.getByText('SECRET_PRIVATE',{exact:false}).count(),0);
  await send('Find my saved notes about SECRET EXPIRED');await page.waitForFunction(()=>document.body.textContent.split('I couldn’t find a current chat-enabled note matching that topic.').length>=3);
  // Revocation in another window hides the existing answer, not only new queries.
  const peer=await ctx.newPage();await peer.goto(site);
  await peer.evaluate(({key,notes})=>localStorage.setItem(key,JSON.stringify(notes.map(n=>n.id==='old'?{...n,useInChat:false}:n))),{key:memoryKey(A),notes});
  await page.getByText('This reply used a note that is no longer available to chat.',{exact:true}).waitFor();assert.equal(await result.count(),0);
  await peer.close();await b('X’s memory').tap();await b('Reload saved memory').tap();await page.getByText('Exam preparation: solve arrays',{exact:true}).waitFor();await b('Chat').tap();await input.waitFor();
  await send('What do you remember about my exam prep?');await result.waitFor();assert.equal(await result.getByText('Exam preparation: solve arrays',{exact:true}).count(),0);await result.getByText('Preparation for the exam: check graphs',{exact:true}).waitFor();
  await page.evaluate(({auth,s})=>localStorage.setItem(auth,JSON.stringify(s)),{auth,s:session(B)});await page.reload();await input.waitFor();
  await b('X’s memory').tap();await page.getByText('Exam prep OTHER_OWNER',{exact:true}).waitFor();await b('Chat').tap();await input.waitFor();await send('What do you remember about my exam prep?');await result.getByText('Exam prep OTHER_OWNER',{exact:true}).waitFor();
  assert.equal(await page.getByText('Exam prep: write SQL',{exact:true}).count(),0);
  assert(!requests.some(x=>/SECRET_PRIVATE|SECRET_EXPIRED|OTHER_OWNER|exam prep|solve arrays|write SQL/i.test(x)));
  assert.deepEqual(external,[]);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);console.log(w+'px topic recall exact match, consent/expiry, history redaction, exact edit entry, peer revocation, owner isolation PASS');
 }catch(e){await page.screenshot({path:out+'/memory-topic-fail-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
}
(async()=>{const browser=await chromium.launch({headless:true});try{for(const [w,h] of [[320,700],[390,844],[430,900]])await check(browser,w,h);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
