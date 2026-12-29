const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844;
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-card-library-search',clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true}),lib=page.getByTestId('project-card-library'),detail=page.getByTestId('project-card-detail'),errors=[],writes=[],external=[];
const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
const chat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor();};
const send=async text=>{await f('Message X').fill(text);await b('Send message').tap();};
const owner=()=>page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id);
const read=id=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),'@lifequest/project-cards/v1/'+id);
await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}if(/\/rpc\/(.*(?:task_creation|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|create_task|delete_task|claim_reward))/.test(u.pathname)||['PATCH','DELETE'].includes(req.method()))writes.push(u.pathname);return route.continue();});
let step='login';
try{
 await page.goto(site);await login('agenda@example.invalid','Agenda Birch');const id=await owner();
 await b('Cards').tap();await b('New card').tap();await f('Card name').fill('Cedar library exam');await f('Deadline').fill('2027-01-10');await b('Save card').tap();await heading('Cedar library exam').waitFor();
 await b('Log progress').tap();await f('Progress note').fill('Private orchard note');await b('Save progress').tap();await t('Private orchard note').waitFor();
 await b('Home').tap();await chat();step='author exact chapter labels through X';
 await send('Add chapters to Cedar library exam: Networking / Subnetting / 30 min; Testing / Regression / 25 min');const syllabus=page.getByTestId('chat-syllabus-review');await syllabus.waitFor();await b('Add 2 selected chapters').tap();await t('Saved 2 chapters to “Cedar library exam”. No study time or reminders were added.').waitFor();
 await b('Home').tap();await b('Cards').tap();await b('New card').tap();await b('Project').tap();await f('Card name').fill('Cedar library project');await b('Save card').tap();await heading('Cedar library project').waitFor();await b('Home').tap();await chat();
 step='author exact roadmap';await send('Add learning steps to Cedar library project: Lesson: Grid alignment for 25 minutes; Practice: Layout exercise for 40 minutes');await b('Review learning steps').tap();await b('Save selected learning steps').tap();await t('Learning roadmap saved. No tasks or rewards were added.').waitFor();
 const saved=await read(id);assert.equal(saved.find(c=>c.title==='Cedar library exam').chapters.length,2);assert.equal(saved.find(c=>c.title==='Cedar library project').learningPath.length,2);
 step='find chapter from standard signed-in card screen';await b('Show all cards').tap();await lib.waitFor();await f('Search cards').fill('networking subnetting');
 await lib.getByText('1 matching card in this group',{exact:true}).waitFor();await b('Open card: Cedar library exam').getByText('Networking · Subnetting',{exact:true}).waitFor();assert.equal(await b('Open card: Cedar library project').count(),0);
 await page.screenshot({path:out+'/chapter-'+w+'.png'});await b('Open card: Cedar library exam').tap();await detail.getByRole('button',{name:'Hide syllabus',exact:true}).waitFor();await b('Edit chapter: Subnetting').waitFor();await b('Show all cards').tap();await lib.waitFor();assert.equal(await f('Search cards').inputValue(),'networking subnetting');
 await b('Clear card search').tap();await f('Search cards').fill('private orchard');await t('No matching cards. Try another search.').waitFor();
 step='find roadmap and no writes';await f('Search cards').fill('grid alignment');await b('Open card: Cedar library project').getByText('Grid alignment',{exact:true}).waitFor();await page.screenshot({path:out+'/roadmap-'+w+'.png'});await b('Open card: Cedar library project').tap();await b('Hide learning path').waitFor();await detail.getByText('Grid alignment',{exact:true}).waitFor();
 await b('Show all cards').tap();await lib.waitFor();await b('Clear card search').tap();assert.deepEqual(await read(id),saved);await page.reload();await lib.waitFor();await f('Search cards').fill('grid alignment');await b('Open card: Cedar library project').waitFor();assert.deepEqual(await read(id),saved);
 if(w===430){step='other real account';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');assert.notEqual(await owner(),id);await b('Cards').tap();await lib.waitFor();assert.equal(await b('Open card: Cedar library project').count(),0);assert.equal(await b('Open card: Cedar library exam').count(),0);assert.deepEqual(await read(id),saved);}
 assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(external,[]);console.log('PASS '+w+' genuine credentials, authored syllabus/roadmap lookup, exact section, private notes excluded, cold readback and no writes');
}catch(e){console.error('FAILED '+step,await page.locator('body').innerText().catch(()=>''),JSON.stringify({errors,writes,external}));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
