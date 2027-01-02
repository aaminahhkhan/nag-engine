const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright'),{openProjectCard}=require('./projectNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-roadmap-row-edit';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'Asia/Karachi':'UTC',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),c=n=>page.getByRole('checkbox',{name:n,exact:true}),r=n=>page.getByRole('radio',{name:n,exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true});
const editor=page.getByTestId('learning-roadmap-editor'),row=page.getByTestId('roadmap-row-editor'),errors=[],writes=[],external=[];
const send=async text=>{await f('Message X').waitFor();await f('Message X').fill(text);await b('Send message').tap();};
const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
const owner=()=>page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),read=id=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),'@lifequest/project-cards/v1/'+id);
const title='Cedar reviewed teaching steps';
await page.clock.install({time:clock});page.on('pageerror',err=>errors.push(err.message));
await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}if(['PATCH','DELETE'].includes(req.method())||/\/rpc\/(?:complete_occurrence|uncomplete_occurrence|save_reviewed|purchase|award|claim|create_chat_task|adjust_trust)/.test(u.pathname)||u.pathname.includes('/functions/v1/'))writes.push(u.pathname);return route.continue();});
let step='login';
try{
 await page.goto(site);await login('learning-schedule@example.invalid','Learning Rowan');const id=await owner();
 await b('Cards').tap();await b('New card').tap();await b('Project').tap();await f('Card name').fill(title);await f('Deadline').fill('2027-01-08');await b('Save card').tap();await heading(title).waitFor();const baseline=await read(id);
 await b('Home').tap();await b('Chat with X').tap();
 async function open(){await send('Plan lesson notes preparation for project '+title);await heading('Teaching preparation from X').waitFor();await b('Review learning steps').tap();await heading('Review learning roadmap').waitFor();}
 await open();step='choose subset and chain';
 const checkBox=await c('Include Draft notes and examples').boundingBox(),editBox=await b('Edit reviewed step: Draft notes and examples').boundingBox();
 assert(checkBox&&editBox&&checkBox.height>=44&&checkBox.width>=44&&editBox.height>=44&&editBox.width>=44&&checkBox.x+checkBox.width<=editBox.x&&editBox.x+editBox.width<=w,'review and edit are distinct, reachable 44px targets');
 await c('Include Prepare the teaching copy').tap();await c('Require each selected step in order').tap();await t('3 selected · no tasks or reminders yet').waitFor();
 await b('Edit reviewed step: Draft notes and examples').tap();await row.waitFor();
 assert.equal(await f('Reviewed step name').inputValue(),'Draft notes and examples');assert.equal(await f('Reviewed step minutes').inputValue(),'');assert.equal(await b('Save selected learning steps').isEnabled(),false);assert.equal(await c('Include Check facts and exercises').isEnabled(),false);
 step='invalid edit stays local';
 await f('Reviewed step name').fill('Choose lesson scope');await b('Apply step edit').tap();await row.getByText('Give each step a distinct name.',{exact:true}).waitFor();
 await f('Reviewed step name').fill('Draft annotated examples');await f('Reviewed step minutes').fill('0');await b('Apply step edit').tap();await row.getByText('Enter 1–240 minutes or leave the estimate blank.',{exact:true}).waitFor();
 await f('Reviewed step minutes').fill('35');await f('Reviewed step target date').fill('2027-02-30');await b('Apply step edit').tap();await row.getByText('Use a valid target date (YYYY-MM-DD), or leave it blank.',{exact:true}).waitFor();
 await f('Reviewed step target date').fill('2027-01-09');await b('Apply step edit').tap();await row.getByText(/target is after this project/).waitFor();assert.deepEqual(await read(id),baseline);
 await f('Reviewed step target date').fill('2027-01-04');await r('Reviewed step type Practice').tap();await row.evaluate(el=>el.scrollIntoView({block:'center'}));await page.screenshot({path:out+'/row-edit-'+w+'.png'});
 await b('Apply step edit').tap();await row.waitFor({state:'hidden'});await c('Include Draft annotated examples').getByText('Practice · 35 min · Target 4 Jan 2027',{exact:true}).waitFor();assert.equal(await c('Include Draft annotated examples').getAttribute('aria-checked'),'true');await t('Requires Draft annotated examples').waitFor();
 step='cancel and edit unselected step';
 await b('Edit reviewed step: Choose lesson scope').tap();await f('Reviewed step name').fill('Unapplied title');await b('Cancel step edit').tap();await c('Include Choose lesson scope').waitFor();assert.equal(await c('Include Unapplied title').count(),0);
 await b('Edit reviewed step: Prepare the teaching copy').tap();await f('Reviewed step name').fill('Optional print copy');await b('Apply step edit').tap();await c('Include Optional print copy').waitFor();assert.equal(await c('Include Optional print copy').getAttribute('aria-checked'),'false');
 await t('3 selected · no tasks or reminders yet').waitFor();assert.equal(await c('Require each selected step in order').getAttribute('aria-checked'),'true');assert.deepEqual(await read(id),baseline);
 step='back to editable text and restore deliberate choices';
 await b('Back to roadmap text').tap();const draft=await f('Learning roadmap text').inputValue();assert(draft.includes('Practice: Draft annotated examples for 35 min | target: 2027-01-04'));assert(draft.includes('Milestone: Optional print copy'));
 await b('Review learning steps').tap();await heading('Review learning roadmap').waitFor();assert.equal(await c('Include Optional print copy').getAttribute('aria-checked'),'false');assert.equal(await c('Require each selected step in order').getAttribute('aria-checked'),'true');await t('Requires Draft annotated examples').waitFor();
 await heading('Review learning roadmap').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/reviewed-'+w+'.png'});assert.deepEqual(await read(id),baseline);
 step='one selected save and exact cold readback';await b('Save selected learning steps').tap();await t('Learning roadmap saved. No tasks or rewards were added.').waitFor();
 const saved=await read(id),card=saved.find(card=>card.title===title);assert.equal(card.learningPath.length,3);assert.deepEqual(card.learningPath.map(s=>[s.title,s.kind,s.minutes,s.targetDate]),[['Choose lesson scope','milestone',null,undefined],['Draft annotated examples','practice',35,'2027-01-04'],['Check facts and exercises','review',null,undefined]]);
 assert.deepEqual(card.learningPath.map(s=>s.prerequisites),[[],[card.learningPath[0].id],[card.learningPath[1].id]]);assert(card.learningPath.every(s=>!s.completedOn));assert.deepEqual(card.progress,[]);
 await page.reload();await openProjectCard(page,title,{section:'Plan'});await b('Open learning path').tap();await t('Ready now (1)').waitFor();await t('Waiting (2)').waitFor();await t('Draft annotated examples').waitFor();assert.deepEqual(await read(id),saved);
 if(w===430){await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');assert.notEqual(await owner(),id);await b('Cards').tap();await page.getByTestId('project-card-library').waitFor();assert.equal(await b('Open card: '+title).count(),0);assert.deepEqual(await read(id),saved);}
 assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(external,[]);console.log('PASS '+w+' actual credentials: invalid/cancelled/selected and unselected edits, restored choices, atomic exact chain, cold and owner isolation');
}catch(e){console.error('FAILED '+step,await page.locator('body').innerText().catch(()=>''),JSON.stringify({errors,writes,external}));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
