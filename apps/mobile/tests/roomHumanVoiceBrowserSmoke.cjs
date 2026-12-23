const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8765/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-room-human-voice';
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const [w,h] of [[320,640],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'});
  try{
   const page=await ctx.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.clock.install({time:new Date('2026-12-23T10:00:00+05:00')});
   await page.goto(site);
   await page.getByTestId('lifequest-room-offline-preview').waitFor();
   const lampLit=page.getByRole('button',{name:'Wall lamp, Lit',exact:true}),lampOff=page.getByRole('button',{name:'Wall lamp, Unlit',exact:true});
   await lampLit.tap();await lampOff.waitFor();
   await page.getByText('That’s a little cosier.',{exact:true}).waitFor();
   await lampOff.tap();await lampLit.waitFor();
   await page.getByText('That’s a little cosier.',{exact:true}).waitFor({state:'hidden'});
   assert.equal(await page.getByText('Ah, much better.',{exact:true}).count(),0,'A rapid reversal need not force another speech line');
   await page.clock.fastForward(3000);
   await lampLit.tap();await lampOff.waitFor();
   await page.getByText('Okay, lights down.',{exact:true}).waitFor();
   await page.screenshot({path:out+'/lamp-'+w+'.png'});
   await page.clock.fastForward(12000);
   const poke=page.getByRole('button',{name:'Tap X in the room'});
   for(let i=0;i<10;i++)await poke.tap();
   await page.clock.fastForward(11000);
   // Actual room exit uses the existing boundary and not a random friendly filler.
   const exit=page.getByText('Out. I need a minute.',{exact:true});
   if(!await exit.isVisible())await page.getByRole('button',{name:'Re-enter X’s room'}).waitFor({timeout:12000});
   assert.deepEqual(errors,[]);
   console.log('Room human voice '+w+'px: visible lamp state, no rapid stale narration, fresh reply and actual poke boundary PASS');
  }finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
