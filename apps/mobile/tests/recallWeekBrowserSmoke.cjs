const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-due-recall-shots';
fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000871',today='2026-12-23',zone='Asia/Karachi',key='@lifequest/project-cards/v1/'+owner;
const user={id:owner,aud:'authenticated',role:'authenticated',email:'due-recall@example.invalid',app_metadata:{},user_metadata:{},created_at:today+'T00:00:00Z'};
const auth={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
const question=(id,prompt,answer)=>({id,prompt,answer});
const baseline=[
 {id:'early',kind:'exam',title:'January exam',dueDate:'2027-01-10',nextStep:'Study',progress:[{id:'prior-note',date:today,note:'Earlier study'}],revisionQuestions:[{...question('regression','What is regression?','Check unchanged behavior'),explanation:'Changes can break working code'},question('boundary','What is a boundary?','Edge of an input range'),{...question('later','Future-due question','Not due yet'),schedule:{stage:3,lastReviewedOn:'2026-12-20',dueOn:'2027-01-01'}}]},
 {id:'project',kind:'project',title:'Kotlin course',dueDate:'2027-01-30',nextStep:'Practice',progress:[],revisionQuestions:[question('arrays','What is an array?','Ordered data')]},
 {id:'closed',kind:'project',title:'Closed course',dueDate:'',nextStep:'',progress:[],completed:true,revisionQuestions:[question('closed-q','Closed question','Not active')]},
 {id:'tomorrow',kind:'exam',title:'Later exam',dueDate:'2027-02-01',nextStep:'',progress:[],revisionQuestions:[{...question('tomorrow-q','Tomorrow question','Saved answer'),schedule:{stage:1,lastReviewedOn:today,dueOn:'2026-12-24'}},question('unrelated-due','Unrelated due today','Different answer'),{...question('unrelated-future','Unrelated later question','Different answer'),schedule:{stage:3,lastReviewedOn:today,dueOn:'2027-01-06'}}]}
];
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.LIFEQUEST_CHROMIUM_PATH||undefined});
 try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,timezoneId:w===430?'UTC':zone,reducedMotion:w===430?'reduce':'no-preference'});
  const page=await ctx.newPage(),errors=[],writes=[],ai=[];let currentUser=user;
  try{
   page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(today+'T10:00:00+05:00')});
   await page.addInitScript(({auth,key,baseline})=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(auth));if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(baseline));},{auth,key,baseline});
   await ctx.route('http://127.0.0.1:11434/**',route=>{ai.push(route.request().url());return route.abort()});
   await ctx.route('https://lifequest-demo.invalid/**',async route=>{
    const u=new URL(route.request().url()),method=route.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};
    if(method==='OPTIONS')return route.fulfill({status:200,headers});
    let data=[];
    if(u.pathname==='/auth/v1/user')data=currentUser;
    if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:currentUser.id,display_name:'Nora',gender:'unset',timezone:zone,onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
    if(u.pathname.endsWith('/rest/v1/user_state'))data={level:2,xp_total:10,coins:4,trust:0,streak_current:0,streak_best:0,shutdowns_today:0};
    if(u.pathname.includes('/rpc/')){
      const action=u.pathname.split('/').at(-1),args=route.request().postDataJSON();data={};
      if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};
      else if(/(uncomplete_occurrence|complete_occurrence|create_task|move_reviewed|adjust_trust|award|purchase|delete_task|create_chat_task_batch)/.test(action))writes.push(action);
    }else if(method==='PATCH'||method==='DELETE')writes.push(u.pathname);
    return route.fulfill({status:200,headers,json:data});
   });
   const b=name=>page.getByRole('button',{name,exact:true}),f=name=>page.getByRole('textbox',{name,exact:true}),t=name=>page.getByText(name,{exact:true}),heading=name=>page.getByRole('heading',{name,exact:true});
   const queue=page.getByTestId('due-recall-queue'),stored=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
   const send=async value=>{await f('Message X').fill(value);await b('Send message').tap()};
   const ensureChat=async()=>{await f('Message X').waitFor();await b('Quick actions').tap();await page.getByRole('tab',{name:'Study',exact:true}).tap();await b('Review due recall').click({trial:true});await b('Close quick actions').tap();};
   const chat=async()=>{await page.goto(site+'#/chat');await page.reload();await ensureChat();};

   const week=page.getByTestId('recall-week'),link=b('Open recall week');
   const day=(date,count,prefix='')=>page.getByRole('radio',{name:prefix+date+': '+count+(count===1?' question':' questions'),exact:true});
   await page.goto(site+'#/cards');await b('Open card: January exam').waitFor();await b('View recall week').tap();await week.waitFor();
   await heading('Recall over the next 7 days').waitFor();await t('5 questions on the saved recall schedule.').waitFor();
   assert.equal(await week.getByRole('radio').count(),7);await day(today,4,'Today, ').waitFor();
   const todayRadio=day(today,4,'Today, '),tomorrowRadio=day('2026-12-24',1),emptyRadio=day('2026-12-25',0);
   const background=el=>el.evaluate(node=>getComputedStyle(node).backgroundColor);
   assert.equal(await background(todayRadio),'rgb(247, 228, 186)');assert.equal(await background(tomorrowRadio),'rgb(224, 234, 241)');assert.equal(await background(emptyRadio),'rgb(233, 225, 239)');
   for(const radio of await week.getByRole('radio').all()){
    const box=await radio.boundingBox();assert(box&&box.width>=44&&box.height>=44);
    const contrasts=await radio.evaluate(node=>{
     const luminance=value=>{const rgb=value.match(/\d+(?:\.\d+)?/g).slice(0,3).map(n=>Number(n)/255).map(n=>n<=0.04045?n/12.92:((n+0.055)/1.055)**2.4);return rgb[0]*0.2126+rgb[1]*0.7152+rgb[2]*0.0722;};
     const bg=luminance(getComputedStyle(node).backgroundColor);
     return [...node.children].map(child=>{const fg=luminance(getComputedStyle(child).color);return (Math.max(bg,fg)+.05)/(Math.min(bg,fg)+.05);});
    });
    assert(contrasts.length>=2&&contrasts.every(n=>n>=4.5),'Calendar text must meet 4.5:1 contrast');
   }
   await page.screenshot({path:out+'/recall-calendar-'+w+'.png'});
   await todayRadio.focus();await page.keyboard.press('ArrowRight');assert.equal(await tomorrowRadio.getAttribute('aria-checked'),'true');assert.equal(await tomorrowRadio.evaluate(node=>document.activeElement===node),true);
   await page.keyboard.press('Home');assert.equal(await todayRadio.getAttribute('aria-checked'),'true');
   await b('Review 1: January exam').tap();await b('Open revision practice').tap();await t('2 due · 2 total').waitFor();assert.equal(await page.getByText('Future-due question',{exact:true}).count(),0);
   assert.equal(await b('Add question').count(),0);assert.equal(await b('Start revision').count(),0);assert.equal(await b('Review due cards').count(),1);assert.equal(await page.getByRole('radiogroup',{name:'Filter recall cards'}).count(),0);await b('Back to recall week').tap();await tomorrowRadio.tap();
   await b('Practise early 1: Later exam').tap();await heading('Later exam').waitFor();await b('Open revision practice').tap();await t('0 due · 1 total').waitFor();
   await heading('Selected date recall').waitFor();assert.equal(await page.getByText('Unrelated due today',{exact:true}).count(),0);assert.equal(await page.getByText('Unrelated later question',{exact:true}).count(),0);
   assert.equal(await b('Add question').count(),0);assert.equal(await b('Edit question: Tomorrow question').count(),0);assert.equal(await b('Review due cards').count(),0);assert.equal(await page.getByRole('radiogroup',{name:'Filter recall cards'}).count(),0);
   await page.screenshot({path:out+'/recall-selected-date-'+w+'.png'});
   await b('Start revision').tap();await heading('Tomorrow question').waitFor();
   assert.equal(await b('Back to recall week').isDisabled(),true);assert.equal(await b('Home').isDisabled(),true);
   await b('Reveal answer').tap();await b('I remembered').tap();await b('Log revision result').tap();await b('Revision result saved').waitFor();
   const after=await stored(),later=after.find(c=>c.id==='tomorrow');
   assert.deepEqual(later.revisionQuestions[0].schedule,baseline[3].revisionQuestions[0].schedule);
   assert.equal(later.progress.length,1);assert.equal(later.progress[0].revisionRound.answers.length,1);assert.equal(later.progress[0].revisionRound.answers[0].question.id,'tomorrow-q');assert.deepEqual(later.revisionQuestions.slice(1),baseline[3].revisionQuestions.slice(1));assert.deepEqual(after.slice(0,3),baseline.slice(0,3));
   await b('Back to recall week').tap();await week.waitFor();assert.equal(await day('2026-12-24',1).getAttribute('aria-checked'),'true');
   await day('2026-12-25',0).tap();await t('No saved recall is due on this date.').waitFor();await page.screenshot({path:out+'/recall-week-empty-'+w+'.png'});
   await b('Close recall queue').tap();await chat();
   await send(w===390?'Show my recall forecast':'What should I revise this week?');await link.waitFor();await page.getByText(/4 recall questions due today, 1 on your saved dates/).waitFor();
   if(w===390){
    const peer=await ctx.newPage();await peer.goto(site+'#/cards');await peer.evaluate(key=>{const rows=JSON.parse(localStorage.getItem(key));rows.find(card=>card.id==='early').nextStep='Peer edit';localStorage.setItem(key,JSON.stringify(rows));},key);await peer.close();
    await link.tap();await t('I couldn’t verify the saved recall cards. Reload Cards and ask again. Nothing was changed.').waitFor();assert.equal(await week.count(),0);
    await page.reload();await ensureChat();await send('What should I revise this week?');await link.waitFor();
   }
   if(w===430){
    await page.clock.fastForward(16*60*60*1000);await link.waitFor({state:'hidden'});await send('What should I revise this week?');await page.getByText(/5 recall questions due today, 0 on your saved dates/).waitFor();await link.waitFor();
   }
   await link.tap();await week.waitFor();await heading('Recall over the next 7 days').waitFor();await page.screenshot({path:out+'/recall-week-chat-'+w+'.png'});
   assert.equal(await week.getByRole('radio').count(),7);assert.equal(await b('Chat').isEnabled(),true);await b('Chat').tap();await f('Message X').waitFor();
   if(w===430){
    const other={...user,id:'00000000-0000-4000-8000-000000000872',email:'other@example.invalid'},otherAuth={...auth,user:other,access_token:'other-qa-test-only',refresh_token:'other-qa-no-refresh'},otherKey='@lifequest/project-cards/v1/'+other.id;
    currentUser=other;const otherCards=[{...baseline[0],id:'other',title:'Other exam',revisionQuestions:[{...question('later-other','Other question','Answer'),schedule:{stage:1,lastReviewedOn:today,dueOn:'2026-12-26'}}]}];
    await page.evaluate(({otherAuth,otherKey,otherCards})=>{localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(otherAuth));localStorage.setItem(otherKey,JSON.stringify(otherCards));},{otherAuth,otherKey,otherCards});await page.reload();await ensureChat();
    await send('What should I revise this week?');await link.waitFor();await page.getByText(/Nothing due today. One recall question is coming up/).waitFor();await link.tap();await week.waitFor();await day('2026-12-26',1).tap();await b('Practise early 1: Other exam').waitFor();
    assert.equal(await b('Practise early 1: Later exam').count(),0);assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),otherKey),otherCards);
    await b('Practise early 1: Other exam').tap();await b('Open revision practice').tap();await t('0 due · 1 total').waitFor();
    await b('Start revision').tap();await heading('Other question').waitFor();await b('Reveal answer').tap();await b('I remembered').tap();
    await page.clock.fastForward(24*60*60*1000);
    await t('This recall date changed with your profile calendar. Return to the week and choose again.').waitFor();
    assert.equal(await b('Log revision result').isDisabled(),true);
    assert.equal(await b('Back to recall week').isDisabled(),true);await b('Back to questions').tap();
    assert.equal(await b('Start revision').count(),0);await b('Back to recall week').tap();await week.waitFor();
    assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),otherKey),otherCards);
   }
   assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(ai,[]);
   console.log(w+'px recall week actual manual and X entry: exact chosen date mixed-library slice, keyboard and touch, empty day, early practice unchanged schedule, protected round, peer/day/owner guard, no model/tasks/rewards PASS');
  }catch(error){console.error('Recall week '+w+'px:',await page.locator('body').innerText().catch(()=>''));await page.screenshot({path:out+'/recall-week-failure-'+w+'.png'}).catch(()=>{});throw error;}
  finally{await ctx.close();}
 }}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
