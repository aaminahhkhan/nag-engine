const {cardSection}=require('./projectNavigation.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const url=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-project-library-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000941',other='00000000-0000-4000-8000-000000000942',day='2026-12-24',zone='Asia/Karachi';
const key=id=>'@lifequest/project-cards/v1/'+id;
const auth=id=>({id,aud:'authenticated',role:'authenticated',email:'fixture-'+id.slice(-3)+'@example.invalid',app_metadata:{},user_metadata:{},created_at:day+'T00:00:00Z'});
const session=id=>({access_token:'synthetic-project-'+id,refresh_token:'fixture-only',expires_at:4102444800,expires_in:99999999,token_type:'bearer',user:auth(id)});
const seed=[
 {id:'exam',title:'Networks exam',kind:'exam',dueDate:'2027-01-12',nextStep:'Review subnetting',progress:[]},
 {id:'course',title:'Kotlin course',kind:'project',dueDate:'2027-01-30',nextStep:'Practice collections',progress:[]},
 {id:'past',title:'Past exam',kind:'exam',dueDate:'2026-12-23',nextStep:'Review result',progress:[],chapters:[
  {id:'r',subject:'Math',title:'Algebra',estimatedMinutes:25,difficulty:'easy',status:'reviewed'},
  {id:'p',subject:'Math',title:'Sets',estimatedMinutes:30,difficulty:'medium',status:'learning'}
 ]},
 {id:'today',title:'Today project',kind:'project',dueDate:day,nextStep:'Practise layout',progress:[],learningPath:[
  {id:'l',kind:'lesson',title:'Learn grid',minutes:20,prerequisites:[],completedOn:day},
  {id:'p',kind:'practice',title:'Layout practice',minutes:40,prerequisites:['l']}
 ]},
 {id:'near',title:'Upcoming exam',kind:'exam',dueDate:'2026-12-25',nextStep:'Review notes',progress:[]},
 {id:'finished',title:'Old worksheet',kind:'project',dueDate:'2026-12-20',nextStep:'',completed:true,progress:[]},
];
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'});
  const page=await ctx.newPage(),writes=[],errors=[];let actor=owner;
  try{
   await page.clock.install({time:new Date(day+'T10:00:00+05:00')});page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(({s,seed,owner,other})=>{const key=id=>'@lifequest/project-cards/v1/'+id;if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s));if(!localStorage.getItem(key(owner)))localStorage.setItem(key(owner),JSON.stringify(seed));if(!localStorage.getItem(key(other)))localStorage.setItem(key(other),JSON.stringify([{id:'other',title:'Other account project',kind:'project',dueDate:'',nextStep:'First private step',progress:[]},{id:'other2',title:'Other account project',kind:'project',dueDate:'',nextStep:'Second private step',progress:[]}]));},{s:session(owner),seed,owner,other});
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const req=route.request(),u=new URL(req.url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(req.method()==='OPTIONS')return route.fulfill({status:200,headers});let data=[];
    if(u.pathname==='/auth/v1/user')data=auth(actor);
    if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:actor,display_name:actor===owner?'Nora':'Lina',gender:'unset',timezone:zone,onboarded_at:day+'T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0};
    if(u.pathname.includes('/rpc/')){const action=u.pathname.split('/').at(-1),args=req.postDataJSON();data={};if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};else if(/create_task|complete_occurrence|adjust_trust|award|purchase|delete_task/.test(action))writes.push(action);}
    else if(req.method()==='PATCH'||req.method()==='DELETE')writes.push(u.pathname);
    return route.fulfill({status:200,headers,json:data});
   });
   const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),r=name=>page.getByRole('radio',{name,exact:true}),lib=page.getByTestId('project-card-library'),detail=page.getByTestId('project-card-detail'),leave=page.getByTestId('project-draft-leave');
   const saved=id=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key(id));
   await page.goto(url+'#/cards');await lib.waitFor();await b('Open card: Networks exam').waitFor();
   assert.equal(await detail.count(),0);assert.equal(await b('Open syllabus').count(),0);assert.equal(await b('Open card: Old worksheet').count(),0);
   for(const label of ['Current cards','Exam cards','Project cards','Completed cards']){const size=await r(label).boundingBox();assert(size&&size.height>=44&&size.x>=0&&size.x+size.width<=w);}
   const row=await b('Open card: Networks exam').boundingBox();assert(row&&row.height>=44&&row.x>=0&&row.x+row.width<=w);
   const tone=locator=>locator.evaluate(el=>({bg:getComputedStyle(el).backgroundColor,fg:getComputedStyle(el.querySelector('[dir="auto"]')||el.firstElementChild).color}));
   const examTone=await tone(b('Open card: Networks exam')),projectTone=await tone(b('Open card: Kotlin course'));
   for(const [name,id] of [['Open card: Networks exam','cards'],['Open card: Kotlin course','plan']]){const art=b(name).getByTestId('quest-glyph-'+id);await art.waitFor();const size=await art.boundingBox();assert(size&&size.width===28&&size.height===28,name+' has its own visual category cue');}
   assert.equal(examTone.bg,'rgb(224, 234, 241)');assert.equal(projectTone.bg,'rgb(220, 238, 230)');assert.equal((await tone(b('New card'))).bg,'rgb(129, 63, 72)','New card is the library primary action');
   const status=locator=>locator.getByTestId('card-deadline-state');
   for(const [name,label,bg] of [
     ['Past exam','1 day past deadline','rgb(243, 221, 211)'],
     ['Today project','Due today','rgb(247, 228, 186)'],
     ['Upcoming exam','1 day left','rgb(247, 228, 186)'],
     ['Networks exam','19 days left','rgb(224, 234, 241)']
   ]){const chip=status(b('Open card: '+name));await chip.getByText(label,{exact:true}).waitFor();assert.equal(await chip.evaluate(e=>getComputedStyle(e).backgroundColor),bg);}
   for(const [name,label] of [['Past exam','1 of 2 chapters reviewed'],['Today project','1 of 2 steps checked']]){
    const row=b('Open card: '+name);await row.getByText(label,{exact:true}).waitFor();
    const bar=row.getByRole('progressbar',{name:'Saved checklist progress'});assert.equal(await bar.getAttribute('aria-valuenow'),'1');assert.equal(await bar.getAttribute('aria-valuemax'),'2');
    const [track,fill]=await Promise.all([bar.boundingBox(),row.getByTestId('saved-checklist-fill').boundingBox()]);assert(track&&fill&&Math.abs(fill.width-(track.width-2)/2)<1);
   }
   assert.equal(await b('Open card: Networks exam').getByRole('progressbar').count(),0,'No invented whole-course progress');
   assert.deepEqual(await saved(owner),seed);
   const first=await b('Open card: Past exam').boundingBox(),second=await b('Open card: Today project').boundingBox();
   assert(first&&first.y<h*.55&&first.y+first.height<h,'the first saved card is fully visible near the top of the library');
   assert(second&&second.y<h*.8,'the next saved card is already within the initial viewport');
   await page.screenshot({path:out+'/library-'+w+'.png'});
   // Small collections keep ordering out of the first viewport until the
   // owner asks. The existing geometry checks above are unchanged.
   assert.equal(await r('Sort by name').count(),0);await b('Sort cards').tap();await r('Sort by name').tap();
   assert.equal(await lib.getByRole('button',{name:/Open card:/}).first().getAttribute('aria-label'),'Open card: Kotlin course');
   await r('Sort by deadline').tap();await b('Sort cards').tap();assert.equal(await r('Sort by name').count(),0);
   assert.equal(await lib.getByRole('button',{name:/Open card:/}).first().getAttribute('aria-label'),'Open card: Past exam');

   await b('Open card: Past exam').tap();await detail.getByText('1 day past deadline',{exact:true}).waitFor();await detail.getByText('1 of 2 chapters reviewed',{exact:true}).waitFor();
   await page.screenshot({path:out+'/past-detail-'+w+'.png'});
   await cardSection(page,'Plan');await b('Open syllabus').tap();await b('Edit chapter: Sets').tap();await r('Reviewed').tap();await b('Save chapter').tap();
   await detail.getByText('2 of 2 marked reviewed · 0 cards due',{exact:true}).waitFor();assert.equal(await detail.getByRole('progressbar',{name:'Saved checklist progress'}).count(),0);await cardSection(page,'Overview');
   await detail.getByText('2 of 2 chapters reviewed',{exact:true}).waitFor();
   await b('Show all cards').tap();await lib.waitFor();await b('Open card: Past exam').getByText('2 of 2 chapters reviewed',{exact:true}).waitFor();
   await page.reload();await b('Open card: Past exam').getByText('2 of 2 chapters reviewed',{exact:true}).waitFor();
   assert.equal((await saved(owner)).find(c=>c.id==='past').chapters[1].status,'reviewed');
   await b('Open card: Past exam').tap();await cardSection(page,'Plan');await b('Open syllabus').tap();await b('Edit chapter: Sets').tap();await r('Learning').tap();await b('Save chapter').tap();
   await detail.getByText('1 of 2 marked reviewed · 0 cards due',{exact:true}).waitFor();await cardSection(page,'Overview');
   await detail.getByText('1 of 2 chapters reviewed',{exact:true}).waitFor();await b('Show all cards').tap();await lib.waitFor();
   await b('Open card: Past exam').getByText('1 of 2 chapters reviewed',{exact:true}).waitFor();assert.deepEqual(await saved(owner),seed);
   if(w===430){
    // Unlike Playwright tap(), page.keyboard.press() does not wait for
    // actionability. Returning from the detail intentionally disables the
    // library until hydration and its layout frame settle.
    const examFilter=r('Exam cards');await examFilter.waitFor();
    await page.waitForFunction(()=>{const e=document.querySelector('[role="radio"][aria-label="Exam cards"]');return !!e&&e.getAttribute('aria-disabled')!=='true'&&!e.hasAttribute('disabled');});
    await examFilter.focus();await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Exam cards');
    await page.keyboard.press('Space');await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Exam cards'&&document.activeElement?.getAttribute('aria-checked')==='true');
    await page.keyboard.press('ArrowRight');await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Project cards'&&document.activeElement?.getAttribute('aria-checked')==='true');
    await page.keyboard.press('ArrowLeft');await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Exam cards'&&document.activeElement?.getAttribute('aria-checked')==='true');
   }else await r('Exam cards').tap();assert.equal(await r('Exam cards').getAttribute('aria-checked'),'true');assert.equal(await b('Open card: Kotlin course').count(),0);
   await r('Project cards').tap();await b('Open card: Kotlin course').waitFor();assert.equal(await b('Open card: Networks exam').count(),0);
   await f('Search cards').fill('nothing');await lib.getByText('No matching cards. Try another search.',{exact:true}).waitFor();
   await f('Search cards').fill('collections');await b('Open card: Kotlin course').waitFor();await f('Search cards').fill('');
   // Search authored subject/topic and roadmap labels, never private contents.
   await r('Current cards').tap();await f('Search cards').fill('sets math');
   await lib.getByText('1 matching card in this group',{exact:true}).waitFor();
   await b('Open card: Past exam').getByTestId('library-match-past').getByText('Math · Sets',{exact:true}).waitFor();
   assert.equal(await b('Open card: Networks exam').count(),0);
   await page.screenshot({path:out+'/chapter-search-'+w+'.png'});
   await b('Open card: Past exam').tap();await detail.waitFor();
   await detail.getByRole('button',{name:'Hide syllabus',exact:true}).waitFor();
   await detail.getByRole('button',{name:'Edit chapter: Sets',exact:true}).waitFor();
   await b('Show all cards').tap();await lib.waitFor();assert.equal(await f('Search cards').inputValue(),'sets math');
   await b('Clear card search').tap();await f('Search cards').fill('layout grid');
   await lib.getByText('No matching cards. Try another search.',{exact:true}).waitFor();
   await f('Search cards').fill('learn grid');await b('Open card: Today project').getByTestId('library-match-today').getByText('Learn grid',{exact:true}).waitFor();
   await page.screenshot({path:out+'/roadmap-search-'+w+'.png'});
   await b('Open card: Today project').tap();await detail.waitFor();
   await detail.getByRole('button',{name:'Hide learning path',exact:true}).waitFor();
   await detail.getByText('Learn grid',{exact:true}).waitFor();
   await b('Show all cards').tap();await lib.waitFor();assert.equal(await f('Search cards').inputValue(),'learn grid');
   await b('Clear card search').tap();assert.equal(await f('Search cards').inputValue(),'');
   assert.deepEqual(await saved(owner),seed);
   const utility=page.getByTestId('card-library-tools');
   const controls=await utility.getByRole('button').all();
   const boxes=await Promise.all(controls.map(v=>v.boundingBox()));
   assert.equal(boxes.length,4);assert(boxes.every(v=>v&&v.width>=44&&v.height>=44&&v.x>=0&&v.x+v.width<=w&&v.y===boxes[0].y),'utility strip has a single row of reachable 44px controls');
   await r('Completed cards').tap();await b('Open card: Old worksheet').waitFor();await b('Open card: Old worksheet').getByTestId('quest-glyph-achievements').waitFor();assert.equal((await tone(b('Open card: Old worksheet'))).bg,'rgb(220, 235, 220)');assert.equal(await status(b('Open card: Old worksheet')).count(),0,'Completed card is not overdue');await page.screenshot({path:out+'/completed-'+w+'.png'});await b('Open card: Old worksheet').tap();await detail.waitFor();assert.equal(await lib.count(),0);await b('Reopen').waitFor();
   assert.equal(await detail.getByRole('heading',{name:'Old worksheet',exact:true}).count(),1);
   await b('Show all cards').tap();await lib.waitFor();assert.equal(await r('Completed cards').getAttribute('aria-checked'),'true');await r('Current cards').tap();await b('Open card: Networks exam').tap();await detail.getByRole('heading',{name:'Networks exam',exact:true}).waitFor();await detail.getByTestId('quest-glyph-cards').waitFor();assert.equal(await b('Open learning path').count(),0);
   assert.equal(await b('Open syllabus').count(),0);assert.equal(await b('Focus for 15 min').count(),0);assert.equal(await b('File evidence').count(),0);
   assert.equal((await tone(b('Log progress'))).bg,'rgb(129, 63, 72)');assert.notEqual((await tone(b('New card'))).bg,'rgb(129, 63, 72)','New card is secondary in a focused card');
   const fixedTabs=page.getByRole('tablist',{name:'Card sections'});await fixedTabs.waitFor();const tb=await fixedTabs.boundingBox();assert(tb&&tb.y+tb.height<=h);await page.screenshot({path:out+'/detail-'+w+'.png'});
   await b('Edit Networks exam').tap();await f('Card name').fill('Changed exam');
   assert.equal(await detail.isVisible(),false);assert.equal(await b('Open syllabus').count(),0);assert.equal(await b('New card').count(),0);
   await b('Home').tap();await leave.waitFor();assert.deepEqual(await saved(owner),seed);await b('Keep editing').tap();assert.equal(await f('Card name').inputValue(),'Changed exam');
   await f('Card name').fill('Networks exam');await f('Next step').fill('Review subnetting and routing');await b('Save card').tap();await detail.getByText('Next: Review subnetting and routing',{exact:true}).waitFor();
   assert.equal((await saved(owner))[0].nextStep,'Review subnetting and routing');await b('Log progress').tap();await f('Progress note').fill('Unsent important note');await b('Home').tap();await leave.waitFor();await b('Keep editing').tap();assert.equal(await f('Progress note').inputValue(),'Unsent important note');
   await b('Save progress').tap();await detail.getByText('Unsent important note',{exact:true}).waitFor();
   await cardSection(page,'Plan');assert.equal(await b('Log progress').count(),0);assert.equal(await b('File evidence').count(),0);await b('Open syllabus').tap();await b('Add chapter').tap();await f('Chapter title').fill('Unsent chapter');await fixedTabs.getByRole('tab',{name:'Card records',exact:true}).tap();await leave.waitFor();await b('Keep editing').tap();assert.equal(await f('Chapter title').inputValue(),'Unsent chapter');assert.equal(await fixedTabs.getByRole('tab',{name:'Card plan',exact:true}).getAttribute('aria-selected'),'true');await b('Show all cards').tap();await leave.waitFor();await b('Keep editing').tap();assert.equal(await f('Chapter title').inputValue(),'Unsent chapter');
   await b('Show all cards').tap();await b('Discard draft and continue').tap();await lib.waitFor();await b('Open card: Networks exam').tap();await detail.waitFor();assert.equal(await f('Chapter title').count(),0);assert.equal((await saved(owner))[0].chapters,undefined);
   const current=await saved(owner);await b('Show all cards').tap();await b('New card').tap();await f('Card name').fill('Unsent new card');await b('Home').tap();await leave.waitFor();await page.screenshot({path:out+'/leave-'+w+'.png'});await b('Discard draft and continue').tap();await page.waitForURL(/#\/home$|\/#?$/);assert.deepEqual(await saved(owner),current);
   await page.goto(url+'#/cards');await lib.waitFor();await b('Open card: Networks exam').waitFor();
   if(w===430){actor=other;await page.evaluate(s=>localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s)),session(other));await page.reload();await b('Open card: Other account project · card 1').waitFor();assert.equal(await status(b('Open card: Other account project · card 1')).count(),0);assert.equal(await b('Open card: Other account project · card 1').getByRole('progressbar').count(),0);await b('Open card: Other account project · card 2').tap();await detail.getByText('Next: Second private step',{exact:true}).waitFor();assert.equal(await detail.getByText('Next: First private step',{exact:true}).count(),0);assert.equal(await b('Open card: Networks exam').count(),0);assert.deepEqual(await saved(owner),current);}
   assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
   console.log(w+'px Project library: filters/search, single detail, editor focus, retained/discarded nested draft, exact save, owner isolation PASS');
  }catch(e){await page.screenshot({path:out+'/fail-'+w+'.png'}).catch(()=>{});console.error(await page.locator('body').innerText().catch(()=>''));throw e;}finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
