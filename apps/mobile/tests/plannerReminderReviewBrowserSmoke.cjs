const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8765/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-reminder-review-shots';
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{for(const width of [320,390,430]){
 const height=width===320?640:width===390?844:900,ctx=await browser.newContext({viewport:{width,height},timezoneId:width===430?'UTC':'Asia/Karachi',isMobile:true,hasTouch:true,reducedMotion:width===430?'reduce':'no-preference'}),p=await ctx.newPage(),errors=[];
 const button=name=>p.getByRole('button',{name,exact:true}),row=id=>p.getByTestId('agenda-task-row-'+id),review=p.getByTestId('planner-reminder-review');
 const capture=async(name)=>p.screenshot({path:out+'/'+name+'-'+width+'.png'});
 const fit=async(locator)=>{const b=await locator.boundingBox();assert(b&&b.height>=44&&b.width>=44&&b.x>=0&&b.x+b.width<=width&&b.y>=0&&b.y+b.height<=height,JSON.stringify(b));};
 try{
  p.on('pageerror',e=>errors.push(e.message));await p.clock.install({time:new Date('2026-12-10T17:12:00+05:00')});
  await p.goto(site+'?fixture=planner-reminder-review');await row('call').waitFor();
  const check=row('call').getByRole('checkbox');assert.equal(await check.getAttribute('aria-checked'),'false');
  await button('Sample task alert').tap();await review.waitFor();
  await review.getByText('School call',{exact:true}).waitFor();await review.getByText('Pending',{exact:true}).waitFor();
  await fit(button('Open this task in Agenda'));await fit(button('Return to previous screen'));await capture('task-review');
  await button('Return to previous screen').tap();await review.waitFor({state:'hidden'});assert.equal(await check.getAttribute('aria-checked'),'false');
  await button('Sample task alert').tap();await button('Open this task in Agenda').tap();await p.getByTestId('agenda-reminder-focus').waitFor();
  assert.equal(await row('class').count(),0);assert.equal(await row('notes').count(),0);assert.equal(await check.getAttribute('aria-checked'),'false');await fit(check);await capture('task-focused');
  await check.tap();assert.equal(await check.getAttribute('aria-checked'),'true');
  await button('Show all tasks').tap();await row('class').waitFor();assert.equal(await row('class').getByRole('checkbox').getAttribute('aria-checked'),'false');
  await button('Sample task alert').tap();await review.getByText('Already done',{exact:true}).waitFor();await button('Return to previous screen').tap();
  await button('Sample old alert').tap();await review.getByText('This reminder is out of date',{exact:true}).waitFor();assert.equal(await button('Open this task in Agenda').count(),0);await capture('stale-review');await button('Return to previous screen').tap();
  await button('Sample study alert').tap();await review.getByText('Arrays',{exact:true}).waitFor();await review.getByText('Not studied yet',{exact:true}).waitFor();
  await fit(button('Review study focus'));await capture('study-review');await button('Review study focus').tap();
  await p.getByTestId('study-focus-screen').waitFor();await p.getByText('Arrays',{exact:true}).waitFor();await button('Start planned study focus').waitFor();await capture('study-unstarted');
  assert.equal(await p.getByText('Start when ready. Study is recorded only after your review; no XP or Coins.',{exact:true}).count(),1);
  await button('Back to Agenda').tap();await row('class').waitFor();
  await button('Sample study alert').tap();await review.getByText('Not studied yet',{exact:true}).waitFor();await button('Return to previous screen').tap();
  assert.deepEqual(errors,[]);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  console.log('PASS actual offline fixture UI, exact task focus/check/cancel and stale refusal, study review without auto-start',width);
 }catch(err){await capture('failure').catch(()=>{});throw err;}finally{await ctx.close();}
}}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
