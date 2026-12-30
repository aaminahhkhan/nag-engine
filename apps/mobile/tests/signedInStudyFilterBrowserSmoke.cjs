const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-study-filter';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
const today=clock.toISOString().slice(0,10);
(async()=>{const browser=await chromium.launch({headless:true});let step='login';try{
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'});
 const page=await ctx.newPage(),errors=[],writes=[],external=[],bad=[];
 try{
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{const u=new URL(r.url());if(u.origin===fixture&&r.status()>=400)bad.push(u.pathname);});
 await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin!==new URL(site).origin&&u.origin!==fixture){external.push(u.origin);return route.abort();}if(u.origin===fixture&&(/\/rpc\/(create_task|create_chat_task_batch|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|delete_task)/.test(u.pathname)||['PATCH','DELETE'].includes(req.method())))writes.push({path:u.pathname,body:req.postDataJSON()});return route.continue();});
 const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true});
 const send=async value=>{await f('Message X').fill(value);await b('Send message').tap()};
 const chat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor()};
 await page.clock.install({time:clock});await page.goto(site);await f('Email').fill('agenda@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Agenda Birch').waitFor();await chat();
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner,store=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key);

 step='author real exam, seven blocks across days';
 await send('I have QA study filter exam on 2027-01-04');await heading('Review what’s on your plate').waitFor();await b('Save selected cards').tap();await heading('Review what’s on your plate').waitFor({state:'hidden'});
 const names=['Current Arrays','Current Lists','Future Trees','Future Graphs','Future Queues','Future Stacks','Future Maps'];
 await send('Add chapters to QA study filter exam: '+names.map(name=>'Testing / '+name+' / 20 min').join('; '));
 await page.getByTestId('chat-syllabus-review').waitFor();await b('Add 7 selected chapters').tap();await b('Open saved syllabus').tap();await heading('QA study filter exam').waitFor();await b('Open syllabus').tap();
 const tomorrow=new Date(+clock+86400000).toISOString().slice(0,10);
 for(const name of names){await b('Plan study: '+name).tap();await f('Chapter study day').fill(name.startsWith('Current')?today:tomorrow);await b('Save chapter study block').tap();await t('Study block added to Agenda.').waitFor();}
 const base=await store();assert.equal(base.find(c=>c.title==='QA study filter exam').studyPlan.sessions.length,7);
 await b('Chat').tap();await f('Message X').waitFor();await b('Home').tap();await b('Agenda').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();
 const panel=page.getByTestId('study-session-filter'),section=page.getByTestId('agenda-study-section'),row=name=>page.getByRole('checkbox',{name:'Studied: Testing: '+name,exact:true});
 await panel.waitFor();assert.equal(await section.getByRole('checkbox').count(),5);
 const summary=page.getByTestId('study-today-summary');assert.match(await summary.innerText(),/0 \/ 40 min/);
 await b('Show all upcoming study').tap();assert.equal(await section.getByRole('checkbox').count(),7);
 await b('Show fewer upcoming study').tap();assert.equal(await section.getByRole('checkbox').count(),5);assert.deepEqual(await store(),base);
 step='filter and find across hidden future rows';
 await b('Find & filter study').tap();
 for(const control of [b('Find & filter study'),f('Search study sessions'),panel.getByRole('radio',{name:'Show upcoming study sessions'})]){const box=await control.boundingBox();assert(box&&box.width>=44&&box.height>=44);}
 await panel.getByRole('radio',{name:'Show upcoming study sessions'}).tap();assert.equal(await section.getByRole('checkbox').count(),5);
 await f('Search study sessions').fill('FILTER  queues '+tomorrow);
 await row('Future Queues').waitFor();assert.equal(await section.getByRole('checkbox').count(),1);
 assert.equal(await row('Future Queues').getAttribute('aria-disabled'),'true');
 await t('Showing 1 of 7 linked sessions').waitFor();assert.match(await summary.innerText(),/0 \/ 40 min/);
 await panel.scrollIntoViewIfNeeded();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),w);await page.screenshot({path:out+'/filtered-'+w+'.png'});
 await b('Find & filter study').tap();await t('Showing 1 of 7 linked sessions').waitFor();
 await b('Edit study: Testing: Future Queues').tap();assert.equal(await b('Clear study filters').getAttribute('aria-disabled'),'true');
 await b('Cancel edit').tap();await b('Clear study filters').tap();assert.equal(await section.getByRole('checkbox').count(),5);assert.deepEqual(await store(),base);
 await b('Find & filter study').tap();await f('Search study sessions').fill('no-such-topic');await t('No matching sessions. Try another topic or clear the filters.').waitFor();assert.equal(await section.getByRole('checkbox').count(),0);
 await b('Clear study filters').tap();await panel.getByRole('radio',{name:'Show today study sessions'}).tap();assert.equal(await section.getByRole('checkbox').count(),2);
 await row('Current Lists').tap();await panel.getByRole('radio',{name:'Show studied study sessions'}).tap();await row('Current Lists').waitFor();assert.equal(await row('Current Lists').getAttribute('aria-checked'),'true');assert.equal(await section.getByRole('checkbox').count(),1);
 await row('Current Lists').tap();await t('No matching sessions. Try another topic or clear the filters.').waitFor();await b('Clear study filters').tap();await row('Current Lists').waitFor();assert.equal(await row('Current Lists').getAttribute('aria-checked'),'false');assert.deepEqual(await store(),base);
 await page.reload();await page.getByRole('tab',{name:'Study',exact:true}).tap();await panel.waitFor();assert.equal(await section.getByRole('checkbox').count(),5);assert.deepEqual(await store(),base);
 await panel.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/compact-'+w+'.png'});
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(bad,[]);
 console.log(w+'px actual authoring, compact upcoming list, search/filter, exact edit guard, studied/undo, cold and zero writes PASS');
 }catch(e){console.error('FAILED STEP',step,e);await page.screenshot({path:out+'/failure-'+w+'.png'});throw e;}
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
