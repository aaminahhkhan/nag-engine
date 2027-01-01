const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright'),{openProjectCard,cardSection}=require('./projectNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844;
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-learning-targets',clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
const name='QA Portfolio',today=clock.toISOString().slice(0,10);
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true}),errors=[],writes=[],external=[];
const send=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
const chat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor();};
const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
 if(/\/rpc\/(.*(?:task_creation|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|create_task|delete_task|claim_reward))/.test(u.pathname)||['PATCH','DELETE'].includes(req.method()))writes.push(u.pathname);return route.continue();});
let step='login';
try{
 await page.goto(site);await login('agenda@example.invalid','Agenda Birch');await b('Cards').tap();await b('New card').tap();await b('Project').tap();await f('Card name').fill(name);await f('Deadline').fill('2027-01-10');await b('Save card').tap();await heading(name).waitFor();
 // One card has nothing to sort; the compact control appears only after a
 // second real saved card. Use deliberately different deadline/name order.
 await b('Show all cards').tap();await b('Open card: '+name).waitFor();
 assert.equal(await b('Sort cards').count(),0);
 await b('New card').tap();await b('Exam').tap();await f('Card name').fill('Zulu sorting exam');await f('Deadline').fill('2026-12-24');await b('Save card').tap();await heading('Zulu sorting exam').waitFor();
 await b('Show all cards').tap();await b('Open card: Zulu sorting exam').waitFor();
 const library=page.getByTestId('project-card-library'),first=()=>library.getByRole('button',{name:/Open card:/}).first().getAttribute('aria-label');
 assert.equal(await first(),'Open card: Zulu sorting exam');
 await b('Sort cards').tap();await page.getByRole('radio',{name:'Sort by name'}).tap();
 assert.equal(await first(),'Open card: '+name);
 await page.screenshot({path:out+'/two-authored-cards-'+w+'.png'});
 await page.getByRole('radio',{name:'Sort by deadline'}).tap();assert.equal(await first(),'Open card: Zulu sorting exam');
 await b('Sort cards').tap();await b('Home').tap();await chat();
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner,stored=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key),card=async()=>(await stored()).find(c=>c.title===name),path=async()=>(await card()).learningPath;
 step='actual X batch target review';
 await send('Add learning steps to '+name+': Lesson: Draft layout for 25 min | target: 2026-12-24; Milestone: Submit demo | target: 2027-01-05; Practice: Optional experiment');
 await b('Review learning steps').waitFor();await b('Review learning steps').tap();
 const editor=page.getByTestId('learning-roadmap-editor');await editor.getByText('Lesson · 25 min · Target 24 Dec 2026',{exact:true}).waitFor();await editor.getByText('Milestone · No estimate · Target 5 Jan 2027',{exact:true}).waitFor();
 await editor.getByRole('checkbox',{name:'Include Optional experiment',exact:true}).tap();await editor.getByRole('checkbox',{name:'Require each selected step in order',exact:true}).tap();
 assert.equal((await card()).learningPath,undefined);await b('Save selected learning steps').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/target-batch-'+w+'.png'});
 await b('Save selected learning steps').tap();await t('Learning roadmap saved. No tasks or rewards were added.').waitFor();
 const initial=await path();assert.equal(initial.length,2);assert.deepEqual(initial.map(s=>s.targetDate),['2026-12-24','2027-01-05']);assert.deepEqual(initial[1].prerequisites,[initial[0].id]);
 await b('Chat').tap();await f('Message X').waitFor();
 step='factual read-only target summary';await send('Show my project milestones');const review=page.getByTestId('roadmap-target-review');await review.waitFor();const draftRow=review.getByTestId('roadmap-target-row-'+(await card()).id+'-'+initial[0].id),waitingRow=review.getByTestId('roadmap-target-row-'+(await card()).id+'-'+initial[1].id);await draftRow.getByText('Target: 24 Dec 2026',{exact:true}).waitFor();await draftRow.getByText('Ready',{exact:true}).waitFor();await waitingRow.getByText('Target: 5 Jan 2027',{exact:true}).waitFor();await waitingRow.getByText('Waiting for prerequisites',{exact:true}).waitFor();assert.deepEqual(await path(),initial);await page.screenshot({path:out+'/target-chat-'+w+'.png'});await review.getByRole('button',{name:'Close roadmap targets',exact:true}).tap();
 await page.goto(site+'#/cards');await openProjectCard(page,name,{section:'Plan'});await b('Open learning path').tap();await t('Target: 24 Dec 2026').waitFor();await t('Target: 5 Jan 2027').waitFor();
 step='invalid target refused, exact single edit preserved';
 await b('Edit learning: Submit demo').tap();await f('Learning step target date').waitFor();assert.equal(await f('Learning step target date').inputValue(),'2027-01-05');
 await f('Learning step target date').fill('2027-02-30');await b('Save learning step').tap();await t('Use a valid target date (YYYY-MM-DD), or leave it blank.').waitFor();assert.deepEqual(await path(),initial);
 await f('Learning step target date').fill('2027-01-11');await b('Save learning step').tap();await t('The target is after this project’s saved deadline. Choose an earlier target or review the project deadline first.').waitFor();assert.deepEqual(await path(),initial);
 await f('Learning step target date').fill('2027-01-06');await b('Save learning step').tap();await t('Target: 6 Jan 2027').waitFor();const updated=await path();assert.equal(updated[1].targetDate,'2027-01-06');assert.deepEqual(updated[0],initial[0]);
 await b('Edit learning: Submit demo').tap();await f('Learning step target date').fill('');await b('Cancel learning edit').tap();assert.deepEqual(await path(),updated);
 await b('Edit learning: Submit demo').tap();await f('Learning step target date').fill('');await b('Save learning step').tap();await t('Learning step saved.').waitFor();assert.equal((await path())[1].targetDate,undefined);
 await b('Edit learning: Submit demo').tap();await f('Learning step target date').fill('2027-01-06');await b('Save learning step').tap();await t('Target: 6 Jan 2027').waitFor();assert.deepEqual(await path(),updated);

 step='optional independent past target';await b('Add learning step').tap();await b('Save learning step').waitFor();await f('Learning step name').fill('Review old draft');await f('Learning step target date').fill('2026-12-22');await b('Save learning step').tap();await t('Target passed: 22 Dec 2026').waitFor();const three=await path();assert.equal(three.length,3);assert.equal(three[2].targetDate,'2026-12-22');
 await b('Complete learning: Draft layout').tap();await b('Confirm learning completion').tap();await t('Learning step checked.').waitFor();assert.equal((await path())[0].completedOn,today);assert.equal((await path())[0].targetDate,'2026-12-24');
 await b('Undo learning: Draft layout').tap();await b('Confirm learning undo').tap();await t('Learning step reopened.').waitFor();assert.deepEqual(await path(),three);
 step='cold restoration and moved parent deadline stays explicit';
 await page.reload();await openProjectCard(page,name,{section:'Plan'});await b('Open learning path').tap();await t('Target: 6 Jan 2027').waitFor();await cardSection(page,'Overview');await b('Edit '+name).tap();await f('Deadline').fill('2027-01-04');await b('Review affected roadmap targets').tap();const displaced=page.getByTestId('project-roadmap-deadline-review');await displaced.getByText('Saved target: 6 Jan 2027',{exact:true}).waitFor();assert.equal(await b('Confirm project date and targets').isEnabled(),false);assert.deepEqual(await path(),three);await b('Keep all original target dates').tap();await displaced.getByText('0 moved · 1 kept',{exact:true}).waitFor();await b('Confirm project date and targets').tap();await heading(name).waitFor();await t('Deadline: 4 Jan 2027').waitFor();
 await t('Target: 6 Jan 2027 · After project deadline').waitFor();await page.getByText(/target date needs review after the project deadline changed/).waitFor();assert.deepEqual(await path(),three);
 await page.getByText('Target: 6 Jan 2027 · After project deadline',{exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/target-conflict-'+w+'.png'});
 if(w===430){
  step='actual stale other-tab target review';await b('Edit learning: Submit demo').tap();await f('Learning step target date').fill('2027-01-03');
  const peer=await ctx.newPage();await peer.clock.install({time:clock});await peer.goto(site+'#/cards');await openProjectCard(peer,name,{section:'Plan'});await peer.getByRole('button',{name:'Open learning path',exact:true}).tap();await peer.getByRole('button',{name:'Edit learning: Submit demo',exact:true}).tap();await peer.getByRole('textbox',{name:'Learning step target date',exact:true}).fill('2027-01-02');await peer.getByRole('button',{name:'Save learning step',exact:true}).tap();await peer.getByText('Target: 2 Jan 2027',{exact:true}).waitFor();await peer.close();
  await t('This saved step, project deadline or profile calendar changed. Cancel and open a fresh review.').waitFor();assert.equal(await b('Save learning step').isEnabled(),false);assert.equal((await path())[1].targetDate,'2027-01-02');await b('Cancel and reload learning path').tap();await openProjectCard(page,name,{section:'Plan'});await t('Target: 2 Jan 2027').waitFor();
  if(clock.getUTCHours()===23){
   step='stale edit across real profile midnight';await b('Edit learning: Submit demo').tap();await f('Learning step target date').fill('2027-01-03');
   const r=await fetch(fixture+'/qa/advance-calendar',{method:'POST',headers:{apikey:'local-signed-in-fixture-only','Content-Type':'application/json','X-LifeQuest-QA-Control':'local-fixture-clock'},body:JSON.stringify({expected_now:clock.toISOString().replace('.000Z','+00:00'),seconds:300})});assert.equal(r.status,200);await page.clock.fastForward(300000);
   await t('This saved step, project deadline or profile calendar changed. Cancel and open a fresh review.').waitFor();assert.equal(await b('Save learning step').isEnabled(),false);assert.equal((await path())[1].targetDate,'2027-01-02');await b('Cancel learning edit').tap();
  }
  await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await chat();await send('Show my project milestones');await page.getByText(/No open dated roadmap steps are saved yet/).waitFor();assert.equal(await page.getByTestId('roadmap-target-review').count(),0);assert.equal(await page.getByText(/Your saved roadmap targets: QA Portfolio/).count(),0);assert.equal((await path())[1].targetDate,'2027-01-02');
 }
 assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(external,[]);console.log('PASS '+w+' genuine authored dated roadmap, validation, selection, completion/undo, moved deadline conflict, cold history and read-only X recap'+(w===430?', peer and owner isolation':''));
}catch(e){console.error('FAILED '+step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-2500));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});process.exitCode=1;}
finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
