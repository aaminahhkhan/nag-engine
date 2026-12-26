const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const url=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',shots=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-guest-timing-shots';
fs.mkdirSync(shots,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true});try{
for(const [width,height] of [[320,700],[390,844],[430,900]].filter(([w])=>!process.env.LIFEQUEST_QA_WIDTH||w===Number(process.env.LIFEQUEST_QA_WIDTH))){
 const ctx=await browser.newContext({viewport:{width,height},timezoneId:'Asia/Karachi',isMobile:true,hasTouch:true,reducedMotion:width===430?'reduce':'no-preference'});
 try{
 const page=await ctx.newPage();await page.clock.install({time:new Date('2026-12-26T10:00:00+05:00')});
 const errors=[],network=[];page.on('pageerror',e=>errors.push(e.message));await ctx.route('https://lifequest-demo.invalid/**',r=>{network.push(r.request().url());return r.abort();});
 const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true});
 const stored=()=>page.evaluate(()=>{const id=localStorage.getItem('@lifequest/guest-installation/v1');return JSON.parse(localStorage.getItem('@lifequest/guest-plan/v1/'+id));});
 const add=async(title,date,time,duration)=>{await b('New task').tap();await f('Offline task title').fill(title);await f('Offline task date').fill(date);await b('Timing and effort details').tap();await f('Offline task time').fill(time);await f('Offline task duration').fill(duration);};
 await page.goto(url);await b('Plan offline as guest').tap();await page.getByRole('heading',{name:'Plan here, even offline.'}).waitFor();
 await add('Read notes','2026-12-27','17:30','60');await b('Add offline task').tap();await t('Read notes').waitFor();
 await add('Write handout','2026-12-27','17:45','30');await b('Add offline task').tap();
 const review=page.getByTestId('guest-timing-review');await review.waitFor();assert.equal((await stored()).tasks.length,1);
 await review.getByText(/Read notes/).waitFor();
 const confirm=b('Keep overlapping times');let box=await confirm.boundingBox();assert(box&&box.height>=44&&box.x>=0&&box.x+box.width<=width&&box.y+box.height<=height);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
 await page.screenshot({path:shots+'/review-'+width+'.png'});
 await b('Adjust timing').tap();assert.equal(await f('Offline task title').inputValue(),'Write handout');assert.equal((await stored()).tasks.length,1);
 await f('Offline task time').fill('18:30');await b('Add offline task').tap();await t('Write handout').waitFor();assert.equal((await stored()).tasks.length,2);
 await b('Task options: Write handout').tap();await b('Edit Write handout').tap();await f('Offline task time').fill('18:00');await b('Save local changes').tap();await review.waitFor();
 // A separate local window changes the other task after the review.
 const peer=await ctx.newPage();try{await peer.goto(url);await peer.evaluate(()=>{const id=localStorage.getItem('@lifequest/guest-installation/v1'),key='@lifequest/guest-plan/v1/'+id,plan=JSON.parse(localStorage.getItem(key));plan.tasks.find(t=>t.title==='Read notes').durationMinutes=90;localStorage.setItem(key,JSON.stringify(plan));});await review.getByText(/Your local plan or date changed/).waitFor();assert.equal(await confirm.isEnabled(),false);assert.equal((await stored()).tasks.find(t=>t.title==='Write handout').scheduleTime,'18:30');}finally{await peer.close();}
 await b('Adjust timing').tap();assert.equal(await f('Offline task time').inputValue(),'18:00');await b('Save local changes').tap();await review.waitFor();await confirm.tap();await t('Local changes saved.').waitFor();const actual=await stored();assert.equal(actual.tasks.find(t=>t.title==='Write handout').scheduleTime,'18:00');assert.equal(actual.tasks.find(t=>t.title==='Read notes').durationMinutes,90);
 await page.reload();await page.getByRole('tab',{name:'Upcoming',exact:true}).tap();await t('Write handout').waitFor();assert.deepEqual(await stored(),actual);
 // The candidate is a real routine, not a duplicate one-off. Its first-week
 // projection includes both saved one-offs without writing any occurrences.
 await add('Evening review','2026-12-27','17:45','20');await page.getByRole('radio',{name:'Daily routine',exact:true}).tap();
 await b('Add offline task').tap();await review.waitFor();await review.getByText(/2 saved overlaps/).waitFor();await review.getByText(/first seven calendar days/).waitFor();
 await page.screenshot({path:shots+'/routine-'+width+'.png'});
 await b('Adjust timing').tap();await b('Cancel local task').tap();await b('Discard draft and continue').tap();
 assert.deepEqual(await stored(),actual);assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
 console.log(width+' guest timing review PASS: no silent overlap, adjust retains draft, touching allowed, stale peer refusal, explicit keep and reload, zero backend');
 }finally{await ctx.close();}
}
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
