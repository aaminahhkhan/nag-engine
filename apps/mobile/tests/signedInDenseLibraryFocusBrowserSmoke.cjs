const assert=require('node:assert/strict'),fs=require('fs'),{chromium}=require('playwright');
const fixture='http://127.0.0.1:18765',site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),height=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-dense-library-focus';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage(),errors=[],writes=[],external=[];
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),r=n=>page.getByRole('radio',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true});
 const lib=page.getByTestId('project-card-library'),rows=lib.locator('[data-testid^="project-library-card-"]'),bar=lib.getByTestId('dense-card-browse-controls'),review=b('Review and history filters'),sort=b('Sort cards');
 let step='actual login and one ordinary authored card';
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor({timeout:30000});};
 const owner=()=>page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
 const shot=async name=>{assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
 const hit=async loc=>{const box=await loc.boundingBox();assert(box&&box.width>=44&&box.height>=44&&box.x>=0&&box.x+box.width<=w&&box.y>=0&&box.y+box.height<=height,JSON.stringify(box));assert(await loc.evaluate(el=>{const r=el.getBoundingClientRect(),p=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return p===el||el.contains(p);}));return box;};
 const reveal=async()=>{if(await review.getAttribute('aria-expanded')!=='true')await review.tap();};
 const collapse=async()=>{if(await review.getAttribute('aria-expanded')==='true')await review.tap();};
 const current=async()=>{await r('Current cards').tap();await t('Showing 1–8 of 25 cards').waitFor();};
 const open=async(label,id)=>{const row=b('Open card: '+label);assert.equal(await row.getAttribute('data-testid'),'project-library-card-'+id);await row.tap();};
 try{
  await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}const action=u.pathname.split('/rpc/')[1];if(action&&/(task_creation|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|create_task|delete_task|claim_reward)/.test(action)||['PATCH','DELETE'].includes(req.method()))writes.push(u.pathname);return route.continue();});
  await page.goto(site);await login('agenda@example.invalid','Agenda Birch');const actor=await owner(),key='@lifequest/project-cards/v1/'+actor,read=()=>page.evaluate(k=>localStorage.getItem(k),key);
  await b('Cards').tap();await b('New card').tap();await f('Card name').fill('Real authored card');await f('Deadline').fill('2027-01-10');await b('Save card').tap();await page.getByRole('heading',{name:'Real authored card',exact:true}).waitFor();await b('Show all cards').tap();
  // A fictional large local library uses the production schema; the first
  // record was created in the actual editor above. Nothing is uploaded.
  const saved=await page.evaluate(k=>{
   const existing=JSON.parse(localStorage.getItem(k));
   const items=Array.from({length:24},(_,i)=>({id:'focus-'+i,kind:i%2?'project':'exam',title:i===0||i===23?'Shared name':('Library '+String(23-i).padStart(2,'0')),dueDate:i===1?'2026-12-22':i===2?'2026-12-23':i===3?'':'2027-02-'+String(i+1).padStart(2,'0'),nextStep:i===1?'Review tuition test feedback':'Fictional next step '+i,progress:[],important:i%5===0,...(i<11?{checkInOn:i<2?'2026-12-23':i<5?'2026-12-22':'2026-12-'+String(24+i-5).padStart(2,'0')}:{ }),...(i===22?{chapters:[{id:'focus-chapter',subject:'Special topic',title:'Unique Networks',difficulty:'medium',estimatedMinutes:25,status:'not-started'}]}:{})}));
   const archive={...items[0],id:'focus-archive',title:'Archived only',archived:{day:'2026-12-22',zone:'Asia/Karachi'}};
   const complete={...items[5],id:'focus-completed',title:'Completed worksheet',completed:true};
   const value=JSON.stringify([...existing,...items,archive,complete]);localStorage.setItem(k,value);return value;
  },key);
  await page.reload();await lib.waitFor();await t('25 current · 1 completed · 1 archived').waitFor();await t('Showing 1–8 of 25 cards').waitFor();await page.clock.runFor(300);
  step='initial focused geometry and exact counts';
  await bar.waitFor();await t('Date review 3 · Check-ins 11').waitFor();assert.equal(await review.getAttribute('aria-expanded'),'false');assert.equal(await r('Date review cards').count(),0);assert.equal(await r('Archived cards').count(),0);assert.equal(await r('Sort by name').count(),0);
  for(const loc of [review,sort,f('Search cards'),r('Current cards'),r('Exam cards'),r('Project cards'),b('Next cards page from header')])await hit(loc);
  assert.equal(await rows.count(),8);const first=await rows.first().boundingBox(),second=await rows.nth(1).boundingBox();assert(first&&second&&first.y<=height*.65&&first.y+first.height<=height&&second.y<height*.88,JSON.stringify({first,second,height}));await hit(rows.first());console.log('Initial layout '+JSON.stringify({w,height,first,second}));await shot('landing');
  step='review disclosure and controlled keyboard traversal';
  if(w===430){
   await r('Current cards').focus();await page.keyboard.press('ArrowRight');assert.equal(await r('Exam cards').getAttribute('aria-checked'),'true');
   await page.keyboard.press('ArrowRight');assert.equal(await r('Project cards').getAttribute('aria-checked'),'true');
   await page.keyboard.press('ArrowRight');assert.equal(await r('Current cards').getAttribute('aria-checked'),'true');await review.focus();await page.keyboard.press('Enter');
   await r('Project cards').focus();await page.keyboard.press('ArrowRight');assert.equal(await r('Date review cards').getAttribute('aria-checked'),'true');
  }else{await reveal();await r('Date review cards').tap();}
  assert.equal(await review.getAttribute('aria-expanded'),'true');await t('Review saved dates').waitFor();assert.equal(await rows.count(),3);assert.equal(await sort.count(),0);await collapse();
  assert.equal(await r('Date review cards').getAttribute('aria-checked'),'true');assert.equal(await r('Important cards').count(),0);assert.equal(await rows.count(),3);await shot('date-review-selected');await open('Library 22','focus-1');await page.getByTestId('project-card-detail').getByText('1 day past deadline',{exact:true}).waitFor();
  await b('Show all cards').tap();await lib.waitFor();assert.equal(await review.getAttribute('aria-expanded'),'false');assert.equal(await r('Date review cards').getAttribute('aria-checked'),'true');assert.equal(await rows.count(),3);assert.equal(await read(),saved);
  step='completed and archived groups remain deliberately reachable';
  await reveal();await r('Completed cards').tap();await collapse();assert.equal(await r('Completed cards').getAttribute('aria-checked'),'true');assert.equal(await rows.count(),1);await open('Completed worksheet','focus-completed');await b('Reopen').waitFor();await b('Show all cards').tap();assert.equal(await r('Completed cards').getAttribute('aria-checked'),'true');
  await reveal();await r('Archived cards').tap();await collapse();assert.equal(await r('Archived cards').getAttribute('aria-checked'),'true');assert.equal(await rows.count(),1);await open('Archived only','focus-archive');await b('Restore card').waitFor();await b('Back to archived cards').tap();assert.equal(await r('Archived cards').getAttribute('aria-checked'),'true');
  step='follow-up selection and true full pagination';
  await reveal();await r('X check-ins').tap();await collapse();await t('Showing 1–8 of 11 cards').waitFor();assert.equal(await r('X check-ins').getAttribute('aria-checked'),'true');assert.equal(await sort.count(),0);await b('Next cards page from header').tap();await t('Showing 9–11 of 11 cards').waitFor();await lib.getByRole('heading',{name:'Upcoming check-ins',exact:true}).waitFor();await shot('follow-up-page');
  await current();await reveal();await r('Important cards').tap();await collapse();await t('Marked important by you').waitFor();assert.equal(await rows.count(),5);await current();
  step='sort is progressively disclosed and independent of the review list';
  await reveal();assert.equal(await review.getAttribute('aria-expanded'),'true');await sort.tap();assert.equal(await review.getAttribute('aria-expanded'),'false');assert.equal(await sort.getAttribute('aria-expanded'),'true');
  if(w===430){await r('Sort by deadline').focus();await page.keyboard.press('ArrowRight');assert.equal(await r('Sort by name').getAttribute('aria-checked'),'true');}else await r('Sort by name').tap();
  await t('Showing 1–8 of 25 cards').waitFor();assert.equal(await rows.first().getAttribute('data-testid'),'project-library-card-focus-22');await sort.tap();assert.equal(await r('Sort by name').count(),0);await t('Sort · A–Z').waitFor();await shot('name-sort-closed');
  await f('Search cards').fill('special topic unique networks');await t('1 matching card in this group').waitFor();assert.equal(await rows.count(),1);assert.equal(await sort.count(),0);await open('Library 01','focus-22');await b('Edit chapter: Unique Networks').waitFor();await b('Show all cards').tap();await lib.waitFor();assert.equal(await f('Search cards').inputValue(),'special topic unique networks');await b('Clear card search').tap();await t('Showing 1–8 of 25 cards').waitFor();assert.equal(await read(),saved);
  if(w===430){step='second owner is small, no dense controls or prior records';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');assert.notEqual(await owner(),actor);await b('Cards').tap();await lib.waitFor();await t('0 current · 0 completed').waitFor();await t('No cards yet. Add an exam or ongoing project when you’re ready.').waitFor();assert.equal(await bar.count(),0);assert.equal(await b('Open card: Library 01').count(),0);assert.equal(await read(),saved);await shot('other-owner');}
  assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log(w+'px dense card library: actual landing, visible primary category and card, explicit review and selected collapse, keyboard, exact sort/search/pagination and owner isolation PASS');
 }catch(e){console.error('Dense library failure',w,step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-4500),{writes,errors,external});await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
 finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
