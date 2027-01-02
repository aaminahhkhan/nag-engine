const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-project-brief-shots';fs.mkdirSync(out,{recursive:true});
const A='00000000-0000-4000-8000-000000000981',B='00000000-0000-4000-8000-000000000982',today='2026-12-24',zone='Asia/Karachi',authKey='sb-lifequest-demo-auth-token';
const user=id=>({id,aud:'authenticated',role:'authenticated',email:'card-overview@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00Z'});
const session=id=>({access_token:'card-qa-only',refresh_token:'card-qa-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user:user(id)});
const key=id=>'@lifequest/project-cards/v1/'+id;
const data=[
 {id:'exam',title:'Software quality',kind:'exam',dueDate:'2026-12-27',nextStep:'Review test design',progress:[{id:'p1',date:'2026-12-22',note:'Finished black-box notes'}],chapters:[{id:'ch',subject:'SE',title:'Boundary values',estimatedMinutes:25,difficulty:'easy',status:'reviewed'}],studyPlan:{targetMinutes:60,sessions:[{id:'s1',day:'2026-12-23',topic:'Boundary values',minutes:20,complete:true,completedOn:'2026-12-23'},{id:'s2',day:'2026-12-25',topic:'Equivalence partitions',minutes:25,plannedTime:'09:00',complete:false},{id:'s3',day:'2027-01-03',topic:'Far saved revision',minutes:35,plannedTime:'14:00',complete:false},{id:'s4',day:'2027-01-04',topic:'Do not show other date',minutes:20,complete:false}]}},
 {id:'project-one',title:'FYP',kind:'project',dueDate:'2027-01-03',checkInOn:'2027-01-02',nextStep:'Check camera synchronization',progress:[{id:'p2',date:'2026-12-21',note:'Saved first baseline'}],learningPath:[{id:'step',kind:'practice',title:'Test handoff',minutes:30,prerequisites:[]}]},
 {id:'project-two',title:'FYP',kind:'project',dueDate:'2027-01-12',checkInOn:'2027-01-02',nextStep:'Write the reproducibility report',progress:[]},
 {id:'done',title:'Finished work',kind:'project',dueDate:'2026-12-21',nextStep:'Old fictional step',completed:true,progress:[]},
 ...Array.from({length:5},(_,i)=>({id:'extra-'+i,title:'Project '+(i+1),kind:'project',dueDate:'',...(i===0?{checkInOn:'2026-12-25'}:{}),nextStep:'',progress:[]}))
];
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'});
  let actor=A;const page=await ctx.newPage(),errors=[],writes=[];page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.clock.install({time:new Date(today+'T10:00:00+05:00')});
   await page.addInitScript(({authKey,s,cardKey,data})=>{if(!localStorage.getItem('card-brief-seeded')){localStorage.setItem('card-brief-seeded','1');localStorage.setItem(authKey,JSON.stringify(s));localStorage.setItem(cardKey,JSON.stringify(data));}},{authKey,s:session(A),cardKey:key(A),data});
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(route.request().method()==='OPTIONS')return route.fulfill({status:200,headers});
    let result=[];
    if(u.pathname==='/auth/v1/user')result=user(actor);
    if(u.pathname.endsWith('/rest/v1/profiles'))result={user_id:actor,display_name:actor===A?'Nora':'Mira',timezone:zone,onboarded_at:today+'T00:00Z',prayer_location:null,intensity:1,nags_enabled:false};
    if(u.pathname.endsWith('/rest/v1/user_state'))result={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.includes('/rpc/')){const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();result={};if(action==='log_owned_event')result={client_event_id:args.p_client_event_id,logged:true};else if(/create_task|create_reviewed_task|create_chat_task_batch|complete_occurrence|move|award|purchase|reward/.test(action))writes.push(action);}
    return route.fulfill({status:200,headers,json:result});
   });
   const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),panel=page.getByTestId('chat-project-brief'),ptext=name=>panel.getByText(name,{exact:true});
   async function ask(text){await f('Message X').fill(text);await b('Send message').tap();}
   const local=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key(A));
   await page.goto(site+'#/cards');await b('Open card calendar').tap();
   const direct=page.getByTestId('cards-project-horizon'),directText=name=>direct.getByText(name,{exact:true});
   await direct.getByRole('heading',{name:'Card dates · Next 30 days'}).waitFor();
   await direct.getByText('Check-ins',{exact:true}).waitFor();
   await direct.getByTestId('project-horizon-day-2026-12-25').getByText('X check-in · Project',{exact:true}).waitFor();
   await direct.getByText('Check-ins are chosen follow-up days, not deadlines or reserved work time.',{exact:true}).waitFor();
   await b('Calendar filters').tap();await b('Show: Check-ins').tap();await direct.getByRole('heading',{name:'Saved X check-ins · Next 30 days'}).waitFor();
   assert.equal(await direct.getByText('Saved deadlines',{exact:true}).count(),0);assert.equal(await direct.getByText('Saved sessions',{exact:true}).count(),0);
   await direct.getByRole('button',{name:'Open FYP · card 2 · project check-in · 2 Jan 2027'}).tap();await page.getByRole('heading',{name:'FYP',exact:true}).waitFor();await b('Log progress').waitFor();await page.getByText('X check-in: 2 Jan 2027',{exact:true}).waitFor();
   assert.equal(await page.getByText(/Check camera synchronization/).count(),0);await b('Back to card calendar').tap();await direct.getByRole('heading',{name:'Saved X check-ins · Next 30 days'}).waitFor();
   await b('Calendar filters').tap();assert.equal(await b('Show: Check-ins').getAttribute('aria-pressed'),'true');await b('Show: All dates').tap();await direct.getByRole('heading',{name:'Card dates · Next 30 days'}).waitFor();await b('Calendar filters').tap();
   await directText('80 min in unchecked sessions · 0 marked complete').waitFor();
   await b('Period: Next month').tap();await directText('1 Jan 2027 – 31 Jan 2027').waitFor();
   await b('Calendar filters').tap();await b('Show: Deadlines').tap();await b('Card type: Projects').tap();
   await direct.getByRole('heading',{name:'Saved deadlines · Next calendar month'}).waitFor();
   await direct.getByTestId('project-horizon-day-2027-01-12').waitFor();
   assert.equal(await direct.getByText('Software quality',{exact:true}).count(),0);
   await b('Calendar filters').tap();await page.screenshot({path:out+'/direct-card-calendar-'+w+'.png'});
   await direct.getByRole('button',{name:'Open FYP · deadline · 12 Jan 2027'}).tap();
   await page.getByRole('heading',{name:'FYP',exact:true}).waitFor();await page.getByRole('tab',{name:'Card overview'}).tap();await page.getByText(/Write the reproducibility report/).waitFor();
   assert.equal(await page.getByText(/Check camera synchronization/).count(),0);
   await b('Back to card calendar').tap();await directText('1 Jan 2027 – 31 Jan 2027').waitFor();
   await b('Calendar filters').tap();assert.equal(await b('Show: Deadlines').getAttribute('aria-pressed'),'true');
   assert.equal(await b('Card type: Projects').getAttribute('aria-pressed'),'true');
   await b('Card type: Exams').tap();await directText('No matching saved card dates in this period.').waitFor();
   await b('Card type: Projects').tap();await direct.getByTestId('project-horizon-day-2027-01-12').waitFor();
   assert.deepEqual(await local(),data);
   const peerCards=data.map(c=>c.id==='project-two'?{...c,nextStep:'Peer changed direct calendar'}:c);
   await page.evaluate(({k,v})=>localStorage.setItem(k,JSON.stringify(v)),{k:key(A),v:peerCards});
   await direct.getByRole('button',{name:'Open FYP · deadline · 12 Jan 2027'}).tap();
   await page.getByText('Saved cards are not ready.',{exact:true}).waitFor();
   assert.equal(await direct.count(),0);assert.deepEqual(await local(),peerCards);
   await b('Check calendar again').tap();await direct.getByTestId('project-horizon-day-2027-01-12').waitFor();
   await direct.getByRole('button',{name:'Open FYP · deadline · 12 Jan 2027'}).tap();await page.getByRole('heading',{name:'FYP',exact:true}).waitFor();await page.getByRole('tab',{name:'Card overview'}).tap();await page.getByText(/Peer changed direct calendar/).waitFor();
   await b('Back to card calendar').tap();await directText('1 Jan 2027 – 31 Jan 2027').waitFor();await b('Close card calendar').tap();await page.getByTestId('project-card-library').waitFor();
   await page.evaluate(({k,v})=>localStorage.setItem(k,JSON.stringify(v)),{k:key(A),v:data});
   await page.goto(site+'#/chat');await page.reload();
   await ask('What exams do I have?');await panel.getByRole('heading',{name:'Your exams'}).waitFor();
   await ptext('Software quality').waitFor();await ptext('Next step: Review test design').waitFor();
   await ptext('1 of 1 chapters marked reviewed · 20 min recorded complete · Next saved session: 25 Dec 2026 at 09:00 · 25 min').waitFor();
   await b('Saved history for Software quality, card 1').tap();await ptext('Most recent: 22 Dec 2026 · Finished black-box notes').waitFor();
   await page.screenshot({path:out+'/project-brief-exam-'+w+'.png'});
   await ask('Show my projects');await panel.getByRole('heading',{name:'Your projects'}).waitFor();await ptext('7 cards').waitFor();
   assert.equal(await panel.getByText('Finished work',{exact:true}).count(),0);assert.equal(await panel.getByText('Project 5',{exact:true}).count(),0);
   await b('Show more cards').tap();await ptext('Project 5').waitFor();
   await ask('Show my completed projects');await ptext('Finished work').waitFor();assert.equal(await panel.getByText('Old fictional step',{exact:true}).count(),0);
   await ask('Show project: FY');await ptext('No card matches that exact saved name.').waitFor();
   await ask('What’s my next step for project: FYP?');await ptext('2 cards · Same name; choose the right card.').waitFor();
   await ptext('Next step: Check camera synchronization').waitFor();await ptext('Next step: Write the reproducibility report').waitFor();
   await ptext('0 of 1 learning steps checked · First ready: Test handoff').waitFor();
   await b('Open FYP · card 2').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/project-brief-duplicates-'+w+'.png'});
   await b('Open FYP · card 2').tap();await page.getByRole('heading',{name:'FYP',exact:true}).waitFor();
   await page.getByText(/Write the reproducibility report/).waitFor();assert.equal(await page.getByText(/Check camera synchronization/).count(),0);assert.equal(await page.getByRole('heading',{name:'Software quality',exact:true}).count(),0);
   assert.deepEqual(await local(),data);assert.deepEqual(writes,[]);
   await page.goto(site+'#/chat');
   await ask('Show my study and deadlines on January 3, 2027');
   await panel.getByRole('heading',{name:'Saved study and deadlines · 3 Jan 2027',exact:true}).waitFor();
   await ptext('Far saved revision').waitFor();await ptext('In Cards only · not linked to Agenda').waitFor();await ptext('35 min · at 14:00 · Unchecked').waitFor();await ptext('Project deadline').waitFor();
   await ptext('Only your saved card dates. This is not your full schedule. Nothing is added, moved or marked.').waitFor();
   assert.equal(await panel.getByText('Do not show other date',{exact:true}).count(),0);
   assert.equal(await panel.getByText('Equivalence partitions',{exact:true}).count(),0);
   assert.equal(await panel.getByText('Next step: Write the reproducibility report',{exact:true}).count(),0);
   assert.deepEqual(await local(),data);assert.deepEqual(writes,[]);
   await panel.getByRole('heading',{name:'Saved study and deadlines · 3 Jan 2027',exact:true}).scrollIntoViewIfNeeded();
   await page.screenshot({path:out+'/project-brief-exact-date-'+w+'.png'});
   await b('Open Software quality · card 1').tap();await page.getByRole('heading',{name:'Software quality',exact:true}).waitFor();
   assert.equal(await page.getByRole('heading',{name:'FYP',exact:true}).count(),0);
   assert.deepEqual(await local(),data);assert.deepEqual(writes,[]);
   await page.goto(site+'#/chat');
   await ask('What deadlines do I have on 3 January 2027?');await panel.getByRole('heading',{name:'Saved deadlines · 3 Jan 2027',exact:true}).waitFor();
   await ptext('Project deadline').waitFor();assert.equal(await panel.getByText('Far saved revision',{exact:true}).count(),0);
   await ask('Show my study on January 3, 2027');await panel.getByRole('heading',{name:'Saved study · 3 Jan 2027',exact:true}).waitFor();
   await ptext('Far saved revision').waitFor();await ptext('In Cards only · not linked to Agenda').waitFor();assert.equal(await panel.getByText('FYP',{exact:true}).count(),0);
   await ask('Show my study on January 29');await page.getByText('Tell me the exact date for your saved study or deadlines. Nothing changed.',{exact:true}).waitFor();assert.equal(await panel.count(),0);
   await ask('Show my study on January 29, 2028');await page.getByText('That date is beyond the next 365 days I can show here. Open Cards for your saved plans.',{exact:true}).waitFor();assert.equal(await panel.count(),0);
   await ask('Show my study on January 5, 2027');await ptext('No saved study sessions on this date.').waitFor();
   const horizon=page.getByTestId('chat-project-horizon'),htext=text=>horizon.getByText(text,{exact:true}),dayPanel=day=>horizon.getByTestId('project-horizon-day-'+day);
   await ask('Show my study and deadlines over the next 30 days');await horizon.getByRole('heading',{name:'Study & deadlines · Next 30 days',exact:true}).waitFor();
   await htext('24 Dec 2026 – 22 Jan 2027').waitFor();await htext('80 min in unchecked sessions · 0 marked complete').waitFor();
   await htext('5 active cards have no verified deadline; not placed on a date.').waitFor();assert.equal(await horizon.getByText('Boundary values',{exact:true}).count(),0);
   await dayPanel('2026-12-25').getByText('Equivalence partitions',{exact:true}).waitFor();await dayPanel('2027-01-03').getByText('Far saved revision',{exact:true}).waitFor();
   assert.equal(await dayPanel('2027-01-12').count(),0);await b('Show more dates').tap();await dayPanel('2027-01-12').getByText('FYP',{exact:true}).waitFor();
   const positions=await Promise.all(['2026-12-25','2026-12-27','2027-01-03','2027-01-04','2027-01-12'].map(day=>dayPanel(day).boundingBox()));assert(positions.every(Boolean)&&positions.every((v,i)=>!i||v.y>positions[i-1].y));
   await horizon.getByRole('heading',{name:'Study & deadlines · Next 30 days'}).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/project-horizon-'+w+'.png'});
   const lastOpen=dayPanel('2027-01-12').getByRole('button',{name:'Open FYP · deadline · 12 Jan 2027'});assert((await lastOpen.boundingBox()).height>=44);await lastOpen.tap();await page.getByRole('heading',{name:'FYP',exact:true}).waitFor();await page.getByText(/Write the reproducibility report/).waitFor();assert.equal(await page.getByText(/Check camera synchronization/).count(),0);
   assert.deepEqual(await local(),data);assert.deepEqual(writes,[]);await page.goto(site+'#/chat');
   await ask('What project deadlines do I have next month?');await horizon.getByRole('heading',{name:'Saved deadlines · Next calendar month'}).waitFor();await htext('1 Jan 2027 – 31 Jan 2027').waitFor();await dayPanel('2027-01-12').getByText('FYP',{exact:true}).waitFor();assert.equal(await horizon.getByText('Software quality',{exact:true}).count(),0);assert.equal(await htext('Far saved revision').count(),0);
   await ask('Show my study this month');await horizon.getByRole('heading',{name:'Saved study · Rest of this month'}).waitFor();await htext('24 Dec 2026 – 31 Dec 2026').waitFor();await htext('25 min in unchecked sessions · 0 marked complete').waitFor();assert.equal(await htext('Project deadline').count(),0);
   await ask('Show my X check-ins next month');await horizon.getByRole('heading',{name:'Saved X check-ins · Next calendar month'}).waitFor();await dayPanel('2027-01-02').getByText('FYP · card 1',{exact:true}).waitFor();await dayPanel('2027-01-02').getByText('FYP · card 2',{exact:true}).waitFor();assert.equal(await dayPanel('2027-01-02').getByText('X check-in · Project',{exact:true}).count(),2);assert.equal(await horizon.getByText('Saved deadlines',{exact:true}).count(),0);assert.equal(await horizon.getByText('Saved sessions',{exact:true}).count(),0);
   await dayPanel('2027-01-02').getByRole('button',{name:'Open FYP · card 2 · project check-in · 2 Jan 2027'}).tap();await page.getByRole('heading',{name:'FYP',exact:true}).waitFor();await b('Log progress').waitFor();await page.getByText('X check-in: 2 Jan 2027',{exact:true}).waitFor();assert.deepEqual(await local(),data);await b('Chat').tap();
   await ask('Show my study and deadlines next month');await htext('55 min in unchecked sessions · 0 marked complete').waitFor();
   // An exact-date card changed after the calendar was reviewed: no stale navigation.
   await page.evaluate(({k,v})=>localStorage.setItem(k,JSON.stringify(v)),{k:key(A),v:data.map(c=>c.id==='project-two'?{...c,nextStep:'Peer changed the month card'}:c)});
   await dayPanel('2027-01-12').getByRole('button',{name:'Open FYP · deadline · 12 Jan 2027'}).tap();await page.getByText('The saved cards changed. Reload Cards before choosing a card.',{exact:true}).waitFor();
   await htext('Your saved cards or profile changed. Ask again when they are ready.').waitFor();assert.equal(await b('Open FYP · deadline · 12 Jan 2027').count(),0);
   await page.evaluate(({k,v})=>localStorage.setItem(k,JSON.stringify(v)),{k:key(A),v:data});await page.reload();
   await ask('Show project: FYP');await ptext('2 cards · Same name; choose the right card.').waitFor();
   // Device bytes changed without a React update; exact recheck at opening
   // prevents showing a stale card or opening another one by mistake.
   const newer=data.map(c=>c.id==='project-two'?{...c,nextStep:'Changed in another window'}:c);
   await page.evaluate(({k,v})=>localStorage.setItem(k,JSON.stringify(v)),{k:key(A),v:newer});
   await b('Open FYP · card 2').tap();await page.getByText('The saved cards changed. Reload Cards before choosing a card.',{exact:true}).waitFor();
   await ptext('Your saved cards or profile changed. Ask again when they are ready.').waitFor();
   assert.equal(await b('Open FYP · card 2').count(),0);assert.deepEqual(await local(),newer);
   await page.reload();await ask('Show project: FYP');await ptext('Next step: Changed in another window').waitFor();
   await ask('Show my study on January 3, 2027');await ptext('Far saved revision').waitFor();await ptext('In Cards only · not linked to Agenda').waitFor();
   const latest=newer.map(c=>c.id==='exam'?{...c,studyPlan:{...c.studyPlan,sessions:c.studyPlan.sessions.map(s=>s.id==='s3'?{...s,topic:'Changed saved revision'}:s)}}:c);
   await page.evaluate(({k,v})=>localStorage.setItem(k,JSON.stringify(v)),{k:key(A),v:latest});
   await b('Open Software quality · card 1').tap();
   await page.getByText('The saved cards changed. Reload Cards before choosing a card.',{exact:true}).waitFor();
   await ptext('Your saved cards or profile changed. Ask again when they are ready.').waitFor();
   assert.equal(await b('Open Software quality · card 1').count(),0);assert.deepEqual(await local(),latest);
   await page.reload();await ask('Show my study on January 3, 2027');await ptext('Changed saved revision').waitFor();assert.equal(await panel.getByText('Far saved revision',{exact:true}).count(),0);
   if(w===430){
    actor=B;await page.evaluate(({key,s})=>localStorage.setItem(key,JSON.stringify(s)),{key:authKey,s:session(B)});await page.reload();
    await ask('Show my projects');await ptext('No cards match this view yet.').waitFor();assert.equal(await panel.getByText('FYP',{exact:true}).count(),0);await ask('Show my study and deadlines on January 3, 2027');await ptext('No matching saved study sessions or deadlines on this date.').waitFor();assert.equal(await panel.getByText('Far saved revision',{exact:true}).count(),0);assert.deepEqual(await local(),latest);await ask('Show my study and deadlines next month');await horizon.getByText('No matching saved card dates in this period.',{exact:true}).waitFor();assert.equal(await horizon.getByText('FYP',{exact:true}).count(),0);await page.goto(site+'#/cards');await b('Open card calendar').tap();await directText('No matching saved card dates in this period.').waitFor();assert.equal(await direct.getByText('FYP',{exact:true}).count(),0);
   }
   assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
   console.log(w+'px: actual named exam/project read, factual progress, paged list, duplicate selection, exact card, stale peer refusal and account isolation PASS');
  }catch(e){console.error(w,await page.locator('body').innerText().catch(()=>''));await page.screenshot({path:out+'/project-brief-failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
