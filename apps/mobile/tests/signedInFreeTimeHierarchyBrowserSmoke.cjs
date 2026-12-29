// Actual credential entry; baseline screenshots, explicit selected mode,
// semantic color contrast and independent rest/full-plan touch paths.
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844;
const clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),baseline=process.env.LIFEQUEST_FREE_TIME_BASELINE==='1',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-free-time-hierarchy';assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
const contrast=(fg,bg)=>{const l=s=>s.match(/\d+/g).slice(0,3).map(n=>Number(n)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0);return (Math.max(l(fg),l(bg))+.05)/(Math.min(l(fg),l(bg))+.05);};
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference',timezoneId:w===430?'Asia/Karachi':'UTC'}),page=await ctx.newPage();
 const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),writes=[],external=[],errors=[];
 const screenshot=async n=>{await page.clock.runFor(100);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),w);await page.screenshot({path:out+'/'+n+'-'+w+'.png'});};
 const style=locator=>locator.evaluate(el=>({bg:getComputedStyle(el).backgroundColor,fg:getComputedStyle(el.firstElementChild).color}));
 try{
  await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));await ctx.route('**/*',route=>{
   const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
   if(/\/rpc\/(.*(?:task_creation|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|create_task|claim_reward|move_reviewed))/.test(u.pathname)||['PATCH','DELETE'].includes(req.method()))writes.push(u.pathname);
   return route.continue();
  });
  await page.goto(site);await f('Email').fill('agenda@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Agenda Birch').waitFor();await t('Birch chat check').waitFor();
  await b('Agenda').tap();await b('Plan or rest').tap();const work=b('Suggest work for 25 minutes'),rest=b('Rest'),plan=b('Plan the rest of today'),protect=b('Manage protected time');
  await work.waitFor();await page.waitForFunction(()=>document.querySelector('[aria-label="Suggest work for 25 minutes"]')?.getAttribute('aria-disabled')!=='true');await screenshot(baseline?'baseline':'initial');
  if(baseline){console.log('Baseline '+w+' captured');return;}
  const card=page.getByTestId('free-time-card'),preview=page.getByTestId('agenda-day-preview');
  await card.getByText('LOOKING BEYOND THIS GAP',{exact:true}).waitFor();
  const controls=[...([15,25,45].map(n=>b('Suggest work for '+n+' minutes'))),rest,plan,protect],styles=await Promise.all(controls.map(style));
  assert.equal(styles[0].bg,styles[1].bg);assert.equal(styles[1].bg,styles[2].bg);
  assert.equal(new Set([styles[0].bg,styles[3].bg,styles[4].bg,styles[5].bg]).size,4,'separate quick work, rest, primary plan and protected-time roles');
  const initialQuick=await Promise.all(controls.slice(0,4).map(c=>c.boundingBox()));assert(Math.max(...initialQuick.map(r=>r.y))-Math.min(...initialQuick.map(r=>r.y))<1,'all four quick options stay aligned on the same row');
  for(let i=0;i<controls.length;i++){assert(contrast(styles[i].fg,styles[i].bg)>=4.5,JSON.stringify(styles[i]));const box=await controls[i].boundingBox();assert(box&&box.width>=44&&box.height>=44);}
  assert.equal(await work.getAttribute('aria-pressed'),'false');assert.equal(await rest.getAttribute('aria-pressed'),'false');
  await work.tap();await t('Birch chat check · about 5 min').waitFor();assert.equal(await work.getAttribute('aria-pressed'),'true');assert.equal(await rest.getAttribute('aria-pressed'),'false');const activeWork=await style(work);assert(contrast(activeWork.fg,activeWork.bg)>=4.5);assert(Math.abs((await work.boundingBox()).width-initialQuick[1].width)<1);await screenshot('quick-work');
  await rest.tap();await t('Take a break. Your tasks will still be here.').waitFor();assert.equal(await rest.getAttribute('aria-pressed'),'true');assert.equal(await work.getAttribute('aria-pressed'),'false');const activeRest=await style(rest);assert(contrast(activeRest.fg,activeRest.bg)>=4.5);assert(Math.abs((await rest.boundingBox()).width-initialQuick[3].width)<1);await screenshot('rest');
  await plan.tap();await preview.waitFor();assert.equal(await t('Take a break. Your tasks will still be here.').count(),0);assert.equal(await rest.getAttribute('aria-pressed'),'false');await screenshot('day-plan');
  await work.tap();await t('Birch chat check · about 5 min').waitFor();assert.equal(await preview.count(),0);assert.equal(await work.getAttribute('aria-pressed'),'true');
  await b('Clear suggestion').tap();assert.equal(await work.getAttribute('aria-pressed'),'false');
  if(w===430){await rest.focus();await rest.press('Enter');await t('Take a break. Your tasks will still be here.').waitFor();assert.equal(await rest.getAttribute('aria-pressed'),'true');await b('Clear suggestion').tap();}
  await protect.tap();await page.getByTestId('protected-time-screen').waitFor();assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(writes,[]);
  console.log(w+'px actual credential free time: semantic contrast, selected choice, rest, exclusive preview, exact protected route, no writes PASS');
 }catch(e){console.error(e,(await page.locator('body').innerText().catch(()=>'' )).slice(-2400));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});process.exitCode=1}
 finally{await ctx.close();await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
