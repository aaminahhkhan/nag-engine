const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const {openProjectCard}=require('./projectNavigation.cjs');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',fixture='http://127.0.0.1:18765',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),h=w===320?700:w===430?900:844;
const out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-recall-worksheet',clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW);assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({acceptDownloads:true,viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const title='Worksheet QA exam',first='What is a regression test?',second='Which join keeps left rows?',other='What is a wireframe?',b=n=>page.getByRole('button',{name:n,exact:true}),r=n=>page.getByRole('radio',{name:n,exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),heading=n=>page.getByRole('heading',{name:n,exact:true}),sheet=page.getByTestId('recall-worksheet'),review=page.getByTestId('recall-worksheet-review'),library=page.getByTestId('revision-card-library'),errors=[],writes=[],external=[],downloads=[];
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor();};
 const send=async text=>{await f('Message X').waitFor();await f('Message X').fill(text);await b('Send message').tap();};
 const goChat=async()=>{await b('Chat with X').tap();await f('Message X').waitFor();};
 const author=async(text,chapter)=>{await send('Add recall cards to '+title+': '+text);await heading('Recall cards from X').waitFor();await b('Review recall cards').tap();await r('Recall batch QA: '+chapter).tap();await b('Save selected recall cards').tap();await t('Recall cards saved. Start a practice round whenever you like.').waitFor();};
 const save=async()=>{const pending=page.waitForEvent('download');await b('Save private text file').tap();const download=await pending;assert.equal(download.suggestedFilename(),'lifequest-recall-2026-12-23.txt');await t('Practice sheet download started.').waitFor();return fs.readFileSync(await download.path(),'utf8');};
 await page.clock.install({time:clock});page.on('pageerror',e=>errors.push(e.message));page.on('download',d=>downloads.push(d.suggestedFilename()));
 await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}if(['PATCH','DELETE'].includes(req.method())||/\/rpc\/(?:complete_occurrence|uncomplete_occurrence|save_reviewed|purchase|award|claim|adjust_trust|create_chat_task)/.test(u.pathname)||u.pathname.includes('/functions/v1/'))writes.push(u.pathname);return route.continue();});
 let step='login';
 try{
  await page.goto(site);await login('agenda@example.invalid','Agenda Birch');await goChat();
  const owner=await page.evaluate(()=>JSON.parse(Object.entries(localStorage).find(([k])=>/^sb-.*-auth-token$/.test(k))[1]).user.id),store='@lifequest/project-cards/v1/'+owner,read=()=>page.evaluate(k=>localStorage.getItem(k),store);
  step='author exact two chapters and independent recall cards';
  await send('I have '+title+' on 2027-01-04');await heading('Review what’s on your plate').waitFor();await b('Save selected cards').tap();await heading('Review what’s on your plate').waitFor({state:'hidden'});
  await send('Add chapters to '+title+': QA / Regression / 30 min; QA / Design / 25 min');await page.getByTestId('chat-syllabus-review').waitFor();await b('Add 2 selected chapters').tap();await t('Saved 2 chapters to “'+title+'”. No study time or reminders were added.').waitFor();
  await author('Q: '+first+' | A: Check existing behavior; Q: '+second+' | A: Inner join | B: Left join | C: Cross join | Correct: B | Why: Preserves left rows','Regression');await b('Chat').tap();await f('Message X').waitFor();
  await author('Q: '+other+' | A: Unrelated design answer','Design');await b('Chat').tap();await b('Home').tap();await b('Cards').tap();await openProjectCard(page,title,{section:'Practice'});await b('Open revision practice').tap();await b('Revision chapter Regression').tap();await t('2 due · 2 total').waitFor();
  const initial=await read(),data=JSON.parse(initial).find(c=>c.title===title);assert.equal(data.revisionQuestions.length,3);
  step='literal question search stays anchored as result controls change';
  const search=f('Search recall questions');
  const anchor=()=>search.evaluate(el=>el.getBoundingClientRect().top-el.closest('[data-testid="revision-card-library"]').getBoundingClientRect().top);
  await search.scrollIntoViewIfNeeded();const beforeSearch=await anchor();
  await search.fill('unmatched private phrase');await t('No matching recall cards.').waitFor();assert.equal(await search.inputValue(),'unmatched private phrase');
  assert(Math.abs(await anchor()-beforeSearch)<=1,'Zero matches moved the active field');
  await search.fill('regression test?');await t('1 due · 1 total').waitFor();assert.equal(await search.inputValue(),'regression test?');
  assert(Math.abs(await anchor()-beforeSearch)<=1,'Exact punctuation match moved the active field');
  assert.equal(await library.getByTestId('revision-library-row').count(),1);await t(first).waitFor();
  await search.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/literal-search-'+w+'.png'});
  await search.fill('Check existing behavior');await t('No matching recall cards.').waitFor();
  await b('Clear recall filters').tap();assert.equal(await search.inputValue(),'');await t('3 due · 3 total').waitFor();
  await b('Revision chapter Regression').tap();await t('2 due · 2 total').waitFor();assert.equal(await read(),initial);

  step='actual compact question actions';
  const row=page.getByTestId('revision-library-row').filter({hasText:first});await row.waitFor();
  await row.scrollIntoViewIfNeeded();await page.clock.runFor(100);
  const rowGeometry=async()=>Promise.all(['Practice only: ','Edit question: ','Remove question: '].map(async prefix=>{
    const control=row.getByRole('button',{name:prefix+first,exact:true});
    return control.evaluate(el=>{
      const text=el.querySelector('div');if(!text)throw Error('Missing visible label');
      const range=document.createRange();range.selectNodeContents(text);
      const lines=[...new Set([...range.getClientRects()].filter(rect=>rect.width>0&&rect.height>0).map(rect=>Math.round(rect.top)))];
      const box=el.getBoundingClientRect();
      return {label:text.textContent,width:box.width,height:box.height,lines:lines.length,y:box.y,x:box.x,background:getComputedStyle(el).backgroundColor,color:getComputedStyle(text).color};
    });
  }));
  const geometry=await rowGeometry();await page.screenshot({path:out+'/library-actions-'+w+'.png'});console.log('Recall action geometry '+w,JSON.stringify(geometry));
  if(process.env.LIFEQUEST_RECALL_ACTION_BASELINE==='1'){assert.equal(await read(),initial);return;}
  assert(geometry.every(r=>r.width>=44&&r.height>=44&&r.lines===1),JSON.stringify(geometry));
  assert(geometry.every((r,i)=>!i||Math.abs(r.y-geometry[0].y)<1&&r.x>=geometry[i-1].x+geometry[i-1].width),JSON.stringify(geometry));
  assert.notEqual(geometry[0].background,geometry[1].background,'Practice is the primary action, not another identically styled tool');
  assert(geometry[0].width>=74&&geometry[2].width>=70,'reserve word widths even on the compact viewport');
  const contrast=(fg,bg)=>{const l=s=>s.match(/\d+/g).slice(0,3).map(n=>Number(n)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0);return (Math.max(l(fg),l(bg))+.05)/(Math.min(l(fg),l(bg))+.05);};
  for(const action of geometry)assert(contrast(action.color,action.background)>=4.5,JSON.stringify(action));

  // All controls retain the exact existing routes. Cancel removal and edit
  // without saving, then return to the same actual filtered library.
  await b('Remove question: '+first).tap();await t('Remove this recall card?').waitFor();await b('Keep question').tap();assert.equal(await read(),initial);
  await b('Edit question: '+first).tap();await heading('Edit recall card').waitFor();await b('Cancel question edit').tap();await row.waitFor();assert.equal(await read(),initial);
  step='question-only private review and real download';
  await b('Save practice sheet').tap();await sheet.waitFor();await t('2 of 2 selected').waitFor();assert.equal(await sheet.getByText(other,{exact:true}).count(),0);assert.equal(await sheet.getByText('Check existing behavior',{exact:true}).count(),0);assert.equal(await sheet.getByRole('checkbox',{name:'Include answer key',exact:true}).getAttribute('aria-checked'),'false');
  await page.screenshot({path:out+'/selection-'+w+'.png'});await b('Review practice sheet').tap();await review.waitFor();await t('2 selected questions · questions only').waitFor();assert.equal(await sheet.getByText(/ANSWER KEY/).count(),0);await page.screenshot({path:out+'/questions-'+w+'.png'});
  const plain=await save();assert.equal(plain,[
   'LifeQuest — private practice sheet','Card: '+title,'Selected authored questions: 2','Reviewed date: 2026-12-23','','QUESTIONS','',
   '1. '+first,'   Topic: QA · Regression','   Answer: ________________________________________','','2. '+second,'   Topic: QA · Regression','   A. Inner join','   B. Left join','   C. Cross join',''
  ].join('\n'));assert.equal(await read(),initial);
  step='select exact quiz and deliberately include key';
  await b('Change worksheet selection').tap();await b('Clear question selection').tap();await sheet.getByRole('checkbox',{name:'Select worksheet question 2: '+second,exact:true}).tap();await t('1 of 2 selected').waitFor();await sheet.getByRole('checkbox',{name:'Include answer key',exact:true}).tap();await b('Review practice sheet').tap();await t('1 selected question · with answer key').waitFor();
  await page.screenshot({path:out+'/answer-key-'+w+'.png'});const keyed=await save();assert(keyed.includes('ANSWER KEY — original authored answers\n\n1. B. Left join\n   Explanation: Preserves left rows'));assert(!keyed.includes(first)&&!keyed.includes(other)&&!keyed.includes('private-card'));assert.equal(await read(),initial);
  await b('Back to recall cards').tap();await library.waitFor();await t('2 due · 2 total').waitFor();assert.equal(await b('Practice only: '+other).count(),0);
  if(w===390){
   step='changed source refuses stale download';await b('Save practice sheet').tap();await t('2 of 2 selected').waitFor();await b('Review practice sheet').tap();await review.waitFor();
   const peer=await ctx.newPage(),peerURL=site+'worksheet-peer.html';await ctx.route(peerURL,route=>route.fulfill({contentType:'text/html',body:'<title>Fictional second tab</title>'}));await peer.goto(peerURL);
   const changed=await peer.evaluate(k=>{const rows=JSON.parse(localStorage.getItem(k));rows.find(c=>c.title==='Worksheet QA exam').revisionQuestions.find(q=>q.prompt==='What is a regression test?').answer='Updated authored definition';const text=JSON.stringify(rows);localStorage.setItem(k,text);return text;},store);await peer.close();
   await b('Save private text file').tap();await sheet.getByRole('alert').filter({hasText:'Saved recall cards changed'}).waitFor();assert.equal(downloads.length,2);assert.equal(await read(),changed);assert.equal(await b('Save private text file').count(),0);await page.screenshot({path:out+'/stale-'+w+'.png'});
   await b('Back to recall cards').tap();await b('Try again').tap();await library.waitFor();await t('2 due · 2 total').waitFor();
   await b('Save practice sheet').tap();await t('2 of 2 selected').waitFor();await sheet.getByRole('checkbox',{name:'Include answer key',exact:true}).tap();await b('Review practice sheet').tap();await review.waitFor();const fresh=await save();assert(fresh.includes('Updated authored definition'));assert(!fresh.includes('Check existing behavior'));assert.equal(await read(),changed);await b('Back to recall cards').tap();await library.waitFor();
  }
  if(w===430){
   step='actual authored large set and bounded selection pages';await b('Home').tap();await goChat();
   await author(Array.from({length:10},(_,i)=>'Q: Additional worksheet prompt '+(i+1)+' | A: Authored answer '+(i+1)).join('; '),'Regression');await b('Chat').tap();await b('Home').tap();await b('Cards').tap();await openProjectCard(page,title,{section:'Practice'});await b('Open revision practice').tap();await b('Revision chapter Regression').tap();await t('12 due · 12 total').waitFor();const larger=await read();
   await b('Save practice sheet').tap();await t('12 of 12 selected').waitFor();assert.equal(await sheet.getByRole('checkbox',{name:/Select worksheet question/}).count(),8);await b('Next worksheet questions').tap();assert.equal(await sheet.getByRole('checkbox',{name:/Select worksheet question/}).count(),4);await sheet.getByRole('checkbox',{name:/Select worksheet question 9:/}).tap();await t('11 of 12 selected').waitFor();await b('Review practice sheet').tap();await t('11 selected questions · questions only').waitFor();await b('Back to recall cards').tap();await library.waitFor();assert.equal(await read(),larger);
   step='isolated other account';await b('Home').tap();await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await b('Cards').tap();await page.getByTestId('project-card-library').waitFor();assert.equal(await b('Open card: '+title).count(),0);assert.equal(await read(),larger);
  }
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.deepEqual(external,[]);console.log('PASS '+w+' actual credentials, scoped authored sheet, question-only/keyed exact downloads, selection and preserved library, peer refusal and owner isolation; no writes');
 }catch(e){console.error('FAILED '+step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-5000),JSON.stringify({errors,writes,external,downloads}));await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
