const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-stale-card';
const clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),errors=[],writes=[],external=[];
await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}if(/\/rpc\/(create_task|save_reviewed_task_creation|complete_occurrence|uncomplete_occurrence|adjust_trust|claim_reward|purchase_reward)/.test(u.pathname))writes.push(u.pathname);return route.continue();});
try{
 await page.goto(site);await f('Email').fill('agenda@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Agenda Birch').waitFor();await b('Cards').tap();await b('New card').tap();
 const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),key='@lifequest/project-cards/v1/'+owner;
 const stored=()=>page.evaluate(k=>localStorage.getItem(k),key),before=await stored();
 await b('Project').tap();await f('Card name').fill('Rollover project');await b('Today').tap();const old=await f('Deadline').inputValue();assert.equal(old,clock.toISOString().slice(0,10));await f('Next step').fill('Old review stays unsaved');
 // Keep the scroll midway through the form; a day-change warning must stay
 // visible without discovering it below the disabled inputs.
 await f('Deadline').scrollIntoViewIfNeeded();await page.clock.fastForward(5*60_000);
 const message=t('The profile day or time zone changed. Cancel this draft and start again.');
 await message.waitFor();
 assert.equal(await b('Save card').isEnabled(),false);assert.equal(await f('Deadline').isEditable(),false);assert.equal(await f('Next step').inputValue(),'Old review stays unsaved');assert.equal(await stored(),before);
 const panel=page.getByTestId('stale-ordinary-card-banner');
 await page.screenshot({path:out+'/stale-before-scan-'+w+'.png'});
 assert.equal(await panel.count(),1,'A fixed warning and cancel must explain disabled fields');
 for(const target of [panel,b('Cancel')]){const r=await target.boundingBox();assert(r&&r.width>=44&&r.height>=44&&r.y>=0&&r.y+r.height<=h&&r.x>=0&&r.x+r.width<=w);}
 await page.screenshot({path:out+'/stale-card-'+w+'.png',animations:'disabled'});
 await b('Cancel').tap();assert.equal(await stored(),before);await b('New card').tap();await b('Project').tap();await f('Card name').fill('Rollover project');await b('Today').tap();assert.notEqual(await f('Deadline').inputValue(),old);assert.equal(await f('Deadline').inputValue(),new Date(+clock+5*60_000).toISOString().slice(0,10));
 await f('Next step').fill('New exact draft');await b('Save card').tap();await page.getByRole('heading',{name:'Rollover project',exact:true}).waitFor();
 const actual=JSON.parse(await stored());assert.equal(actual.length,1);assert.equal(actual[0].title,'Rollover project');assert.equal(actual[0].nextStep,'New exact draft');assert.equal(actual[0].dueDate,new Date(+clock+5*60_000).toISOString().slice(0,10));await page.reload();await b('Open card: Rollover project').tap();await t('Next: New exact draft').waitFor();
 assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(external,[]);console.log('PASS '+w+' exact stale draft refusal, fixed visible cancel, new-day review and cold persistence');
}catch(e){console.error(e,(await page.locator('body').innerText().catch(()=>'' )).slice(-1600));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});process.exitCode=1;}
finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
