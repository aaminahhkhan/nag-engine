const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844,clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-agenda-finder';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
const date=n=>new Date(+clock+n*86400000).toISOString().slice(0,10),dateText=n=>new Date(date(n)+'T00:00:00Z').toLocaleDateString('en-GB',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:h},timezoneId:'Asia/Karachi',isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
const b=n=>page.getByRole('button',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),radio=n=>page.getByRole('radio',{name:n,exact:true}),finder=page.getByTestId('agenda-saved-task-finder'),results=page.getByTestId('agenda-saved-task-results');
const errors=[],external=[],writes=[],queries=[];let hold=false,release=null,readHeld=false,foreignOnce=false;
page.on('pageerror',e=>errors.push(e.message));
await page.clock.install({time:clock});
await ctx.route('**/*',async route=>{
 const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
 if(req.method()==='POST'&&u.pathname.endsWith('/rpc/agenda_saved_task_search')){
   const q=req.postDataJSON();queries.push(q);
   if(foreignOnce&&q.p_title==='prepare lesson'){foreignOnce=false;const response=await route.fetch();const body=await response.json();return route.fulfill({response,json:{...body,owner_id:'foreign-fictional-owner'}});}
   if(hold&&q.p_title==='chat check'){hold=false;readHeld=true;const res=await route.fetch();await new Promise(resolve=>{release=resolve});return route.fulfill({response:res}).catch(()=>{});}
 }
 if(/\/rpc\/(?:complete_occurrence|uncomplete_occurrence|create_task|create_chat_task|save_reviewed|move_one_off_task|x_rewards_action|award|purchase|claim_reward)/.test(u.pathname))writes.push(u.pathname);
 // Baseline export uses a different fictional key. Only repair the test
 // transport for the actual old app; never alter production credentials.
 if(process.env.LIFEQUEST_FINDER_BEFORE==='1')return route.continue({headers:{...req.headers(),apikey:'local-signed-in-fixture-only'}});
 return route.continue();
});
const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
const openFinder=async()=>{
 const ink=page.getByText('Find saved task across dates ›',{exact:true});
 const ratio=await ink.evaluate(el=>{
   const rgb=x=>(x.match(/\d+(?:\.\d+)?/g)||[]).map(Number),lum=c=>c.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((v,x,i)=>v+x*[.2126,.7152,.0722][i],0);
   let back=el;while(back){const c=rgb(getComputedStyle(back).backgroundColor);if(c.length===3||c.length===4&&c[3]===1){const a=lum(rgb(getComputedStyle(el).color)),b=lum(c);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);}back=back.parentElement;}return 0;
 });
 assert(ratio>=4.5,'Finder entry contrast '+ratio);
 const bounds=await b('Find saved task across dates').boundingBox();assert(bounds&&bounds.height>=44);
 await b('Find saved task across dates').tap();await finder.waitFor();await t('Find the day you need').waitFor();};
const search=async(term,range='All saved dates',day)=>{await f('Search saved task names').fill(term);await radio(range).tap();if(day)await f('Saved task search date').fill(day);await b('Search saved tasks').tap();await results.waitFor();};
const change=async()=>{await b('Change saved task search').tap();await f('Search saved task names').waitFor();assert.equal(await results.count(),0);};
const pick=async title=>{const r=results.getByRole('radio',{name:new RegExp(title)});await r.waitFor();await r.tap();};
const shot=async name=>{await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
let step='sign in';
try{
 await page.goto(site);await login('agenda@example.invalid','Agenda Birch');await b('Agenda').tap();await page.getByRole('checkbox',{name:/Birch chat check/}).waitFor();
 if(process.env.LIFEQUEST_FINDER_BEFORE==='1'){assert.equal(await b('Find saved task across dates').count(),0);await shot('before-agenda');console.log('Actual baseline Agenda lacks cross-date saved task finder');return;}
 await shot('after-agenda');await openFinder();await shot('finder-form');
 step='invalid date and explicit request';await f('Search saved task names').fill('cha');await radio('One date').tap();await f('Saved task search date').fill('2026-02-30');assert.equal(queries.length,0);await b('Search saved tasks').tap();await t(/Choose a valid task name and date/).waitFor();assert.equal(queries.length,0);await f('Saved task search date').fill(date(0));await b('Search saved tasks').tap();await results.waitFor();await results.getByText('Birch chat check',{exact:true}).waitFor();assert.equal(queries.length,1);const owner=queries[0].expected_owner;assert.equal(queries[0].p_match,'contains');assert.equal(queries[0].start_day,date(0));assert.equal(queries[0].end_day,date(0));await shot('today-match');
 step='current date and real Timeline';await b('Open '+dateText(0)).tap();await page.getByTestId('agenda-blue-hour-review').waitFor();await page.getByText('Birch chat check',{exact:true}).waitFor();await b('← Find task').tap();await finder.waitFor();
 step='duplicate matches and choose exact upcoming date';await search('Birch','Today & later');await results.getByText('Birch prepare lesson',{exact:true}).waitFor();assert.equal(await b('Choose an entry to open its day').isDisabled(),true);await pick('Birch prepare lesson');const selected=await results.getByRole('radio',{name:/Birch prepare lesson/}).boundingBox(),openDate=await b('Open '+dateText(2)).boundingBox();assert(selected&&openDate&&openDate.y>=selected.y+selected.height&&openDate.y-(selected.y+selected.height)<=8&&openDate.height>=44,'Primary must follow the selected result');await shot('chosen-match');await b('Open '+dateText(2)).tap();await page.getByText('Birch prepare lesson',{exact:true}).waitFor();await b('← Find task').tap();await finder.waitFor();
 step='past archived date';await search('archived hist','Past 30 days');await results.getByText('Checked off · One-off · Archived',{exact:true}).waitFor();await b('Open '+dateText(-12)).tap();await t('Day history').waitFor();await page.getByText('Birch archived history',{exact:true}).waitFor();await b('← Find task').tap();await finder.waitFor();
 step='far-date plan and return';await search('later appoint');await results.getByText('Birch later appointment',{exact:true}).waitFor();await b('Open '+dateText(58)).tap();await page.getByTestId('later-agenda-screen').waitFor();await page.getByText('Birch later appointment',{exact:true}).waitFor();await b('Find task').tap();await finder.waitFor();
 step='bounded result, no falsely complete page';await search('Overflow fictional');await results.getByText(/More than 24 saved entries match/).waitFor();assert.equal(await results.getByRole('radio').count(),0);await change();await search('Overflow fictional','One date',date(20));await results.getByText('Overflow fictional task',{exact:true}).waitFor();await change();
 step='no materialization';await search('future routine');await results.getByText(/No saved entry matches that name fragment/).waitFor();await change();
 if(w===390){step='foreign response refused, actual explicit retry';foreignOnce=true;await search('prepare lesson');await results.getByText(/couldn’t verify the saved entries/).waitFor();assert.equal(await results.getByRole('radio').count(),0);await b('Retry task lookup').tap();await results.getByText('Birch prepare lesson',{exact:true}).waitFor();await change();step='canceled late response and changed search';hold=true;await search('chat check');await results.getByText('Checking saved entries…',{exact:true}).waitFor();for(let i=0;i<30&&!readHeld;i++)await page.waitForTimeout(100);assert(readHeld);await change();release?.();await search('prepare lesson');await results.getByText('Birch prepare lesson',{exact:true}).waitFor();assert.equal(await results.getByText('Birch chat check',{exact:true}).count(),0);await change();}
 step='cold reload and coming-up entry';await page.reload();await finder.waitFor();assert.equal(await f('Search saved task names').inputValue(),'');assert.equal(await results.count(),0);await b('Agenda').tap();await page.getByRole('tab',{name:'Coming up',exact:true}).tap();await openFinder();await b('Agenda').tap();assert.equal(await page.getByRole('tab',{name:'Coming up',exact:true}).getAttribute('aria-selected'),'true');
 if(w===430){step='second owner isolation';await b('← Home').tap();await t('0 Coins').waitFor();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await b('Agenda').tap();await page.getByRole('checkbox',{name:/River private task/}).waitFor();await openFinder();await search('Birch');await results.getByText(/No saved entry matches/).waitFor();assert.notEqual(queries.at(-1).expected_owner,owner);await change();await search('River private');await results.getByText('River private task',{exact:true}).waitFor();}
 assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log('PASS '+w+' actual credential Agenda finder, explicit partial read, current/past/far and return, bounded/no projection, cancel/reload and owner isolation; no task/reward writes');
}catch(e){console.error('FAILED '+step,await page.locator('body').innerText().catch(()=>''),JSON.stringify({queries,writes,errors,external}));await shot('failure').catch(()=>{});throw e;}
finally{release?.();await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
