const assert=require('node:assert/strict'),fs=require('fs'),{chromium}=require('playwright');
const fixture='http://127.0.0.1:18765',site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-study-planner-entry';
const today=clock.toISOString().slice(0,10),tomorrow=new Date(+clock+86400000).toISOString().slice(0,10);
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?700:w===430?900:844},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const reads=[],writes=[],errors=[],external=[];let step='login';
 const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),h=n=>page.getByRole('heading',{name:n,exact:true});
 const section=page.getByTestId('agenda-study-section'),summary=page.getByTestId('study-today-summary'),entry=page.getByTestId('study-quiet-plan-entry'),planner=page.getByTestId('study-slot-planner'),preview=page.getByTestId('study-slot-review'),motion=page.getByTestId('agenda-panel-motion');
 const send=async value=>{await f('Message X').fill(value);await b('Send message').tap();};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor({timeout:30000});};
 const snap=async name=>{assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
 const visible=async loc=>{const r=await loc.boundingBox(),p=await motion.boundingBox();assert(r&&p&&r.width>=44&&r.height>=44&&r.x>=p.x&&r.x+r.width<=p.x+p.width+1&&r.y>=p.y&&r.y+r.height<=p.y+p.height+1,JSON.stringify({r,p}));assert(await loc.evaluate(el=>{const r=el.getBoundingClientRect(),p=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return p===el||el.contains(p);}));};
 const openByHeader=async(keyboard=false)=>{await visible(entry);if(keyboard){await entry.focus();await page.keyboard.press('Enter');}else await entry.tap();await planner.waitFor();await f('Free window start').waitFor();await page.clock.runFor(250);assert.equal(await entry.count(),0);assert.equal(await b('Plan quiet study time').count(),0);if(keyboard){await page.waitForFunction(()=>document.activeElement?.textContent==='Find time to study');}};
 const author=async function(title,date,subject,topics){
  await send('I have '+title+' on '+date);await h('Review what’s on your plate').waitFor();await b('Save selected cards').tap();await h('Review what’s on your plate').waitFor({state:'hidden'});
  await send('Add chapters to '+title+': '+topics.map(x=>subject+' / '+x[0]+' / '+x[2]+' min').join('; '));await page.getByTestId('chat-syllabus-review').waitFor();await b('Add '+topics.length+' selected chapters').tap();await b('Open saved syllabus').tap();await h(title).waitFor();await b('Open syllabus').tap();
  for(const [name,day] of topics){await b('Plan study: '+name).tap();await f('Chapter study day').fill(day);await b('Save chapter study block').tap();await t('Study block added to Agenda.').waitFor();}
  await b('Chat').tap();await f('Message X').waitFor();
 };
 try{
  await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
   const action=u.pathname.split('/rpc/')[1];if(action?.includes('study_slot_snapshot'))reads.push({action,body:req.postDataJSON()});if(action&&/(complete_occurrence|uncomplete_occurrence|create.*task|save_reviewed_task|move.*task|archive.*task|delete.*task|adjust_trust|award|purchase|claim_reward)/.test(action)||['PATCH','DELETE'].includes(req.method()))writes.push({action:action||u.pathname});return route.continue();});
  await page.goto(site);await login('agenda@example.invalid','Agenda Birch');await b('Chat with X').tap();await f('Message X').waitFor();
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner,read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key);
  step='actual mixed cards and seven linked study sessions';
  await author('QA core exam','2027-01-04','Testing',[['Current Arrays',today,20],['Current Lists',today,20],['Future Trees',tomorrow,20],['Future Graphs',tomorrow,20],['Future Queues',tomorrow,20]]);
  await author('QA second exam','2027-01-06','Networking',[['Current Routes',today,30],['Future Links',tomorrow,30]]);
  await send('Add cards: project: QA teaching project due 2027-01-09; project: QA portfolio due 2027-01-10');await h('Review your new cards').waitFor();await b('Save selected cards').tap();await h('Review your new cards').waitFor({state:'hidden'});
  const original=await read(),core=original.find(c=>c.title==='QA core exam'),second=original.find(c=>c.title==='QA second exam'),project=original.find(c=>c.title==='QA teaching project');
  assert(core&&second&&project);assert.equal(core.studyPlan.sessions.length,5);assert.equal(second.studyPlan.sessions.length,2);
  await b('Home').tap();await b('Agenda').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await section.waitFor();await summary.getByText('0 / 70 min',{exact:true}).waitFor();await page.clock.runFor(300);
  step='visible distinct planning and current-study actions without scrolling';
  await entry.waitFor();assert.equal(await b('Plan quiet study time').count(),1);assert.equal(await planner.count(),0);await visible(entry);
  const focus=page.getByTestId('study-priority-block').getByRole('button',{name:/Focus study/});await visible(focus);await t('7 linked sessions').waitFor();
  await snap('study-main');assert.deepEqual(await read(),original);assert.equal(reads.length,0);
  step='open edit guards its own form';
  await b('Edit study: Testing: Current Arrays').tap();await f('Study minutes').waitFor();await f('Study minutes').fill('35');assert.equal(await entry.isDisabled(),true);assert.equal(await f('Study minutes').inputValue(),'35');await b('Cancel edit').tap();await entry.scrollIntoViewIfNeeded();await page.clock.runFor(250);assert.equal(await entry.isDisabled(),false);assert.deepEqual(await read(),original);
  step='open same planner, close and restore entry';
  await openByHeader(w===430);await h('Find time to study').waitFor();await snap('planner-open');await b('Close time planner').tap();await entry.waitFor();await page.clock.runFor(300);await visible(entry);if(w===430)await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Plan quiet study time');
  assert.equal(await planner.count(),0);assert.deepEqual(await read(),original);assert.equal(reads.length,0);
  step='actual existing slot review and explicit cancel';
  await openByHeader();await f('Free window start').fill('12:30');await f('Free window end').fill('13:00');await b('Choose study order').tap();await page.getByRole('radio',{name:'Prioritize QA second exam',exact:true}).tap();
  await b('Review study times').tap();await preview.getByRole('checkbox',{name:'Choose Networking: Current Routes at 12:30',exact:true}).waitFor();assert.equal(await preview.getByRole('checkbox').count(),1);assert.deepEqual(await read(),original);
  await preview.scrollIntoViewIfNeeded();await snap('review-selected');await b('Keep my plan as it is').tap();assert.deepEqual(await read(),original);await b('Close time planner').tap();await entry.waitFor();await visible(entry);
  step='real selected save, exact only that session and no reminder';
  await openByHeader();await f('Free window start').fill('12:30');await f('Free window end').fill('13:00');await b('Choose study order').tap();await page.getByRole('radio',{name:'Prioritize QA second exam',exact:true}).tap();await b('Review study times').tap();await preview.getByRole('checkbox',{name:'Choose Networking: Current Routes at 12:30',exact:true}).waitFor();await b('Save selected study times').tap();await t('Study times saved. No reminders were enabled.').waitFor();
  const saved=await read(),after=saved.find(c=>c.id===second.id),target=second.studyPlan.sessions.find(s=>s.day===today),chosen=after.studyPlan.sessions.find(s=>s.id===target.id);
  assert.equal(chosen.plannedTime,'12:30');assert.equal(chosen.reminderTime,null);assert.equal(chosen.complete,false);assert.deepEqual(after.studyPlan.sessions.filter(s=>s.id!==target.id),second.studyPlan.sessions.filter(s=>s.id!==target.id));
  assert.deepEqual(saved.find(c=>c.id===core.id),core);assert.deepEqual(saved.find(c=>c.id===project.id),project);await section.getByText('Study time: 12:30 · No alert',{exact:true}).waitFor();await snap('saved-time');
  await page.reload();await page.getByRole('tab',{name:'Study',exact:true}).tap();await section.getByText('Study time: 12:30 · No alert',{exact:true}).waitFor();assert.deepEqual(await read(),saved);
  await entry.waitFor();await visible(entry);assert.equal(await b('Plan quiet study time').count(),1);
  assert(reads.length>=3);assert(reads.every(r=>r.body.expected_owner===owner&&r.body.expected_day===today));assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log(w+'px actual mixed Study: visible plan and focus, edit guard, exact canceled and confirmed quiet planner, stable cold readback PASS');
 }catch(e){console.error('Study planner entry failure',w,step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-4000),{reads,writes,errors,external});await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
 finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
