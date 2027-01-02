// Real credential, actual authored course through the ordinary roadmap editor.
// Baseline diagnostic is only used against the preceding export.
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright'),{openProjectCard,cardSection}=require('./projectNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844;
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-learning-library',clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),baseline=process.env.LIFEQUEST_QA_LEARNING_BASELINE==='1';assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
const title='QA Kotlin course',parts=['Collections','Functions','Loops','Null safety','Classes','Interfaces','Exceptions','Algorithms'],chain=['Project setup','Build screen','Wire input','Add validation','Test cancel','Test restart','Package demo','Submit demo'];
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true}),errors=[],writes=[],external=[];
const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
const shot=async name=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
let step='login';
page.on('pageerror',e=>errors.push(e.message));
await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
 if(/\/rpc\/(.*(?:task_creation|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|create_task|delete_task|claim_reward))/.test(u.pathname)||['PATCH','DELETE'].includes(req.method()))writes.push(u.pathname);return route.continue();});
try{
 await page.clock.install({time:clock});await page.goto(site);await login('agenda@example.invalid','Agenda Birch');await b('Cards').tap();await b('New card').tap();await b('Project').tap();await f('Card name').fill(title);await f('Deadline').fill('2027-01-10');await b('Save card').tap();await heading(title).waitFor();await cardSection(page,'Plan');await b('Build learning path').tap();
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner,stored=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key),card=async()=>(await stored()).find(c=>c.title===title),path=async()=>(await card()).learningPath;
 step='author 16 distinct real steps in two batches';
 const add=async(names,dependent)=>{await b('Add several learning steps').tap();const editor=page.getByTestId('learning-roadmap-editor');await editor.waitFor();
  await f('Learning roadmap text').fill(names.map((n,i)=>(dependent&&i===7?'Milestone':'Lesson')+': '+n+' for 25 min').join('; '));await b('Review learning steps').tap();
  if(dependent)await editor.getByRole('checkbox',{name:'Require each selected step in order',exact:true}).tap();
  await b('Save selected learning steps').tap();await t('Learning roadmap saved. No tasks or rewards were added.').waitFor();};
 await add(parts,false);await add(chain,true);let original=await path();assert.equal(original.length,16);assert.equal(original[9].prerequisites[0],original[8].id);
 const root=page.getByTestId('learning-path-'+(await card()).id);
 step='baseline whole course navigation';
 if(baseline){assert.equal(await root.getByRole('heading',{name:'Submit demo',exact:true}).count(),1);assert.equal(await root.getByRole('button',{name:/Complete learning:/}).count(),16);
  const panel=await root.boundingBox(),last=await heading('Submit demo').boundingBox(),first=await heading('Collections').boundingBox();console.log('BASELINE '+w+' px, 16 detail rows mounted, panel height '+panel.height+', distance first to last '+(last.y-first.y));await heading('Learning path').scrollIntoViewIfNeeded();await shot('before-top');await heading('Submit demo').scrollIntoViewIfNeeded();await shot('before-last');return;}
 // Actual user-facing library, not a synthetic list or direct storage edit.
 const library=root.getByTestId('learning-step-library'),search=library.getByRole('textbox',{name:'Search learning steps',exact:true}),tab=n=>library.getByRole('tab',{name:n,exact:true});
 const count=async(text,n)=>{await library.getByText(text,{exact:true}).waitFor();assert.equal(await library.getByRole('heading').count(),n+1);};
 step='focused first ready page';await library.waitFor();await count('Showing 1–6 of 9 steps',6);assert.equal(await tab('Ready steps').getAttribute('aria-selected'),'true');
 assert.equal(await b('Add learning step').count(),0);assert.equal(await b('Add several learning steps').count(),0);
 const firstPanel=await root.boundingBox();assert(firstPanel&&firstPanel.height<3000,'Bounded initial learning page must not mount the whole course');console.log('FINAL '+w+' px, six ready rows, panel height '+firstPanel.height);
 await heading('Learning path').scrollIntoViewIfNeeded();await shot('after-top');
 for(const n of ['Ready steps','Waiting steps','Checked steps','All steps']){const box=await tab(n).boundingBox();assert(box&&box.height>=44&&box.width>=44&&box.x>=0&&box.x+box.width<=w,n+' touch target');}
 for(const n of ['Previous learning page','Next learning page']){const box=await b(n).boundingBox();assert(box&&box.height>=44&&box.width>=44,n+' full touch target');}
 await b('Next learning page').tap();await count('Showing 7–9 of 9 steps',3);await heading('Project setup').waitFor();assert.equal(await b('Next learning page').isDisabled(),true);
 await b('Previous learning page').tap();await count('Showing 1–6 of 9 steps',6);
 step='search and status filter exact read-only';
 if(w===430){await tab('Ready steps').focus();await tab('Ready steps').press('ArrowRight');assert.equal(await tab('Waiting steps').getAttribute('aria-selected'),'true');assert.equal(await tab('Waiting steps').evaluate(el=>document.activeElement===el),true);}else await tab('Waiting steps').tap();
 await count('Showing 1–6 of 7 steps',6);await search.fill('submit demo');await count('Showing 1–1 of 1 step',1);await heading('Submit demo').waitFor();assert.equal(await b('Complete learning: Submit demo').isDisabled(),true);assert.equal(await b('Next learning page').count(),0);
 const resultBox=await library.boundingBox();assert(resultBox&&resultBox.height<900,'Exact one-step search should be compact');console.log('FINAL '+w+' px, one waiting match, library height '+resultBox.height);
 await search.scrollIntoViewIfNeeded();await shot('after-exact-waiting');assert.deepEqual(await path(),original);
 await search.fill('not a saved step');await count('No matching steps. Try a different filter or search.',0);await search.fill('');await tab('All steps').tap();await count('Showing 1–6 of 16 steps',6);await b('Next learning page').tap();await count('Showing 7–12 of 16 steps',6);await b('Next learning page').tap();await count('Showing 13–16 of 16 steps',4);assert.deepEqual(await path(),original);
 // Exact review stays on its matched page; changing the status filter cannot
 // close or bypass an unfinished confirmation.
 step='completion cancel/confirm and actual dependency transition';
 await tab('Ready steps').tap();await search.fill('Project setup');await count('Showing 1–1 of 1 step',1);await b('Complete learning: Project setup').tap();assert.equal(await tab('Waiting steps').isDisabled(),true);assert.equal(await search.isEditable(),false);await b('Keep learning step').tap();assert.deepEqual(await path(),original);
 await b('Complete learning: Project setup').tap();await b('Confirm learning completion').tap();await t('Learning step checked.').waitFor();
 const completed=await path();assert.equal(completed[8].completedOn,clock.toISOString().slice(0,10));assert.equal(completed[9].completedOn,undefined);await search.fill('Build screen');await count('Showing 1–1 of 1 step',1);assert.equal(await b('Complete learning: Build screen').isDisabled(),false);
 await tab('Checked steps').tap();await search.fill('Project setup');await count('Showing 1–1 of 1 step',1);await b('Undo learning: Project setup').tap();await b('Confirm learning undo').tap();await t('Learning step reopened.').waitFor();assert.deepEqual(await path(),original);
 step='large prerequisite chooser preserves IDs across search and page';
 await b('Add learning steps').tap();await b('Add learning step').tap();await f('Learning step name').fill('Final independent review');const prereq=root.getByTestId('learning-prerequisite-library');
 await prereq.getByText('0 selected',{exact:true}).waitFor();await prereq.getByText('Showing 1–8 of 16 prerequisites',{exact:true}).waitFor();
 await f('Search learning prerequisites').fill('Collections');await page.getByRole('checkbox',{name:'Requires Collections',exact:true}).tap();await prereq.getByText('1 selected',{exact:true}).waitFor();
 await f('Search learning prerequisites').fill('');await b('Next prerequisites').tap();await prereq.getByText('Showing 9–16 of 16 prerequisites',{exact:true}).waitFor();await page.getByRole('checkbox',{name:'Requires Submit demo',exact:true}).tap();await prereq.getByText('2 selected',{exact:true}).waitFor();await prereq.getByText('Collections · Submit demo',{exact:true}).waitFor();
 await f('Search learning prerequisites').fill('Collections');assert.equal(await page.getByRole('checkbox',{name:'Requires Collections',exact:true}).getAttribute('aria-checked'),'true');
 await prereq.scrollIntoViewIfNeeded();await shot('prerequisite-selection');await b('Save learning step').tap();await t('Learning step saved.').waitFor();let saved=await path();assert.equal(saved.length,17);assert.deepEqual(saved.slice(0,16),original);assert.deepEqual(saved[16].prerequisites,[original[0].id,original[15].id]);
 // Author an actual dated target, then enter through X's existing exact route.
 step='exact selected target not repeated in paged library';
 await tab('Waiting steps').tap();await search.fill('Submit demo');await b('Edit learning: Submit demo').tap();await f('Learning step target date').fill('2026-12-28');await b('Save learning step').tap();await t('Learning step saved.').waitFor();saved=await path();assert.equal(saved[15].targetDate,'2026-12-28');
 await page.reload();await openProjectCard(page,title,{section:'Plan'});await b('Open learning path').tap();await library.waitFor();await tab('Waiting steps').tap();await search.fill('Final independent review');await count('Showing 1–1 of 1 step',1);assert.equal(await b('Complete learning: Final independent review').isDisabled(),true);assert.deepEqual(await path(),saved);
 await b('Home').tap();await b('Chat with X').tap();await f('Message X').fill('Show my project milestones');await b('Send message').tap();
 const roadmap=page.getByTestId('roadmap-target-review');await roadmap.getByRole('button',{name:/^Open roadmap target: Submit demo ·/}).tap();const selected=page.getByTestId('roadmap-selected-learning-step');await selected.getByRole('heading',{name:'Submit demo',exact:true}).waitFor();
 await tab('All steps').tap();await search.fill('Submit demo');await count('No matching steps. Try a different filter or search.',0);assert.equal(await heading('Submit demo').count(),1);assert.equal(await selected.getByRole('button',{name:'Complete learning: Submit demo',exact:true}).isDisabled(),true);assert.deepEqual(await path(),saved);await selected.scrollIntoViewIfNeeded();await shot('exact-selected-target');
 if(w===430){
  step='second owner cannot see course';
  await b('Chat').tap();await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await b('Cards').tap();assert.equal(await heading(title).count(),0);assert.equal(await page.getByRole('button',{name:'Open card: '+title,exact:true}).count(),0);assert.deepEqual(await path(),saved);
 }
 assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(external,[]);console.log('PASS '+w+'px actual 16-step authored learning library, exact bounded status/search/paging, guarded completion and prerequisite selection, cold restore and exact selected target without duplication'+(w===430?', keyboard and owner isolation':''));
}catch(e){console.error('FAILED '+step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-2800));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});process.exitCode=1;}finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
