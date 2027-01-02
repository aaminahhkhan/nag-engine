const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765';
const w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/route-motion';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'America/New_York':'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),tab=n=>page.getByRole('tab',{name:n,exact:true}),stage=page.getByTestId('lifequest-route-stage'),panel=page.getByTestId('agenda-panel-motion');
let step='login',track=false;const errors=[],writes=[],external=[],samples=[];
const surface=async (loc,label)=>{const s=await loc.evaluate(el=>{const c=getComputedStyle(el),r=el.getBoundingClientRect(),m=c.transform==='none'?null:new DOMMatrixReadOnly(c.transform);return {opacity:Number(c.opacity),x:m?.m41??0,y:m?.m42??0,transform:c.transform,top:r.top,bottom:r.bottom,wall:Date.now(),mono:performance.now(),visibility:document.visibilityState};});samples.push({label,...s});return s;};
const bounded=s=>{assert(Number.isFinite(s.opacity)&&s.opacity>=.7599&&s.opacity<=1.0001,JSON.stringify(s));assert(Math.abs(s.x)<.001&&s.y>=-.001&&s.y<=5.001,'Route translation exceeds the intended five pixels: '+JSON.stringify(s));};
const settled=s=>{bounded(s);assert(s.opacity>=.9999&&Math.abs(s.y)<.001,'Route not settled: '+JSON.stringify(s));};
const center=async loc=>{await loc.scrollIntoViewIfNeeded();return loc.evaluate(el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {width:r.width,height:r.height,hit:!!hit&&el.contains(hit)};});};
// Leave enough wall-clock margin for a loaded runner to deliver pauseAt.
// The deliberate rollback happens only after the real navigation begins.
const freeze=async()=>{await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+3000));};
const shot=async label=>page.screenshot({path:out+'/'+label+'-'+w+'.png'});
try{
 await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',r=>{const req=r.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return r.continue();if(u.origin!==fixture){external.push(u.origin);return r.abort();}if(track&&(['PATCH','DELETE'].includes(req.method())||/\/rpc\/(.*(?:create.*task|complete_occurrence|uncomplete_occurrence|adjust_trust|award|purchase|claim_reward|save_reviewed))/.test(u.pathname)))writes.push(u.pathname);return r.continue();});
 await page.goto(site);await page.getByRole('textbox',{name:'Email',exact:true}).fill('agenda@example.invalid');await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t('Agenda Birch').waitFor();await t('0 Coins').waitFor();await page.clock.runFor(250);track=true;
 // A page wall-clock rollback does not affect the monotonic animation clock.
 step='normal route entry then backward wall clock';
 await freeze();await b('Agenda').press('Enter');await tab('Today').waitFor();await page.clock.runFor(16);const first=await surface(stage,'first-frame');bounded(first);
 if(w===430){assert.equal(first.transform,'none');settled(first);}else assert(first.opacity<.999&&first.y>0,'Normal motion must actually begin, not be disabled: '+JSON.stringify(first));
 const wall=await page.evaluate(()=>Date.now());await page.clock.setSystemTime(new Date(wall-600_000));await page.clock.runFor(32);const rolled=await surface(stage,'wall-clock-rollback');await shot('wall-rollback');bounded(rolled);
 assert(rolled.opacity>=first.opacity-.001&&rolled.y<=first.y+.001,'Animation went backwards with the wall clock');
 await page.clock.setSystemTime(new Date(wall+32));await page.clock.runFor(220);settled(await surface(stage,'restored-clock-settled'));await page.clock.resume();
 const real=await center(tab('Coming up'));assert(real.width>=44&&real.height>=44&&real.hit,'Tab must be an actual visible touch target '+JSON.stringify(real));
 // Deliberate visibility lifecycle on the genuine nested Agenda reveal,
 // then resume via the real visible control. Does not change any owner data.
 step='nested Agenda panel leaves and returns to foreground mid-reveal';
 await freeze();await tab('Coming up').press('Enter');await page.clock.runFor(16);const nested=await surface(panel,'nested-entry');bounded(nested);
 if(w===430){assert.equal(nested.transform,'none');settled(nested);}else assert(nested.opacity<.999&&nested.y>0,'Nested panel still animates normally');
 const hiddenWall=await page.evaluate(()=>Date.now());
 await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});document.dispatchEvent(new Event('visibilitychange'));});
 await page.clock.setSystemTime(new Date(hiddenWall-120_000));await page.clock.runFor(32);
 const hidden=await surface(panel,'nested-hidden');bounded(hidden);settled(hidden);
 await page.evaluate(()=>{delete document.visibilityState;document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('focus'));});
 await page.clock.setSystemTime(new Date(hiddenWall+32));await page.clock.runFor(16);settled(await surface(panel,'nested-foreground'));await shot('after-foreground');await page.clock.resume();
 const hit=await center(tab('Study'));assert(hit.width>=44&&hit.height>=44&&hit.hit,'Study must remain an actual touch target '+JSON.stringify(hit));await tab('Study').tap();await page.clock.runFor(250);settled(await surface(panel,'nested-next-actual-tap'));
 await b('← Home').tap();await t('Agenda Birch').waitFor();await page.clock.runFor(250);settled(await surface(stage,'home-return'));await t('0 Coins').waitFor();
 // Two real keyboard routes replace an active reveal before its next
 // completion. A cancelled earlier frame must not re-hide the new route.
 step='rapid actual route replacement';await freeze();await b('Chat with X').press('Enter');await page.getByRole('textbox',{name:'Message X',exact:true}).waitFor();await page.clock.runFor(16);const chatEntry=await surface(stage,'rapid-chat-entry');bounded(chatEntry);if(w!==430)assert(chatEntry.opacity<.999);
 await b('Agenda').press('Enter');await tab('Today').waitFor();await page.clock.runFor(16);bounded(await surface(stage,'rapid-agenda-entry'));await page.clock.runFor(230);settled(await surface(stage,'rapid-agenda-settled'));await page.clock.resume();
 const homeHit=await center(b('← Home'));assert(homeHit.width>=44&&homeHit.height>=44&&homeHit.hit);await b('← Home').tap();await t('Agenda Birch').waitFor();await page.clock.runFor(250);settled(await surface(stage,'rapid-home-return'));await t('0 Coins').waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log(w+'px genuine route motion: monotonic bounded 185ms reveal, wall-clock rollback, foreground settlement, rapid replacement, actual touch targets, reduced motion and no writes PASS');
}catch(e){console.error('FAIL '+step,e,samples,{writes,errors,external});await shot('failure').catch(()=>{});process.exitCode=1;}finally{fs.writeFileSync(out+'/samples-'+w+'.json',JSON.stringify(samples,null,2));await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
