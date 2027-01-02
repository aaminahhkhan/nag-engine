const assert=require('node:assert/strict'),fs=require('fs'),{chromium}=require('playwright');
const fixture='http://127.0.0.1:18765',site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',w=Number(process.env.LIFEQUEST_AUTH_WIDTH||390),clock=new Date(process.env.LIFEQUEST_QA_FIXED_NOW),out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-dense-home';
assert(Number.isFinite(+clock));fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true}),ctx=await browser.newContext({viewport:{width:w,height:w===320?700:844},isMobile:true,hasTouch:true,timezoneId:'Asia/Karachi',reducedMotion:w===430?'reduce':'no-preference'}),page=await ctx.newPage();
 const writes=[],errors=[],external=[];let step='sign in';
 const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByText(n,{exact:true}),f=n=>page.getByRole('textbox',{name:n,exact:true});
 const home=page.getByTestId('home-blue-hour'),paper=home.getByTestId('home-task-paper'),content=home.getByTestId('home-content'),dock=home.getByTestId('home-primary-dock'),nav=home.getByTestId('home-preview-navigation'),link=home.getByTestId('home-dense-agenda-link'),priority=home.getByTestId('home-priority-task');
 const agenda=page.getByTestId('agenda-blue-hour-review'),rows=agenda.locator('[data-testid^="agenda-task-row-"]');
 const exactRow=label=>rows.filter({has:page.getByText(label,{exact:true})});
 const box=async loc=>{const r=await loc.boundingBox();assert(r);return r;};
 const visible=async(loc,scope)=>{const r=await box(loc),s=await box(scope);assert(r.width>=44&&r.height>=44&&r.x>=s.x&&r.x+r.width<=s.x+s.width+1&&r.y>=s.y&&r.y+r.height<=s.y+s.height+1,JSON.stringify({r,s}));assert(await loc.evaluate(el=>{const r=el.getBoundingClientRect(),p=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return p===el||el.contains(p);}));return r;};
 const snap=async name=>{assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth));await page.screenshot({path:out+'/'+name+'-'+w+'.png'});};
 const login=async(email,name)=>{await f('Email').fill(email);await page.getByLabel('Password',{exact:true}).fill('fixturepass123');await b('Sign in').tap();await t(name).waitFor({timeout:30000});};
 try{
  page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:clock});
  await ctx.route('**/*',route=>{const req=route.request(),u=new URL(req.url());if(u.origin===new URL(site).origin)return route.continue();if(u.origin!==fixture){external.push(u.origin);return route.abort();}
   const action=u.pathname.split('/rpc/')[1];if(action&&/(complete_occurrence|uncomplete_occurrence|create.*task|save_reviewed_task|move.*task|archive.*task|delete.*task|adjust_trust|award|purchase|claim_reward)/.test(action)||['PATCH','DELETE'].includes(req.method()))writes.push({action:action||u.pathname,id:req.method()==='POST'?req.postDataJSON()?.p_occurrence_id:null});return route.continue();
  });
  await page.goto(site);await login('agenda@example.invalid','Agenda Birch');await paper.getByText('1 of 112 done',{exact:true}).waitFor();await page.clock.runFor(300);
  step='complete-day count, focused preview and both exact labels';
  assert.equal(await paper.getByRole('checkbox').count(),5);await nav.getByText('5 of 113 entries shown',{exact:true}).waitFor();
  await priority.getByText('Spotlight prepare Grade 10',{exact:true}).waitFor();await priority.getByText('25 min',{exact:true}).waitFor();await visible(priority,content);const l=await visible(link,content),p=await box(priority);assert(p.y+p.height<=l.y+2);
  const labels=['Spotlight review notes · entry 1','Spotlight review notes · entry 2'];
  for(const label of labels)await paper.getByText(label,{exact:true}).waitFor();
  const match=paper.getByRole('checkbox',{name:/Spotlight review notes.*40 min/});await match.waitFor();assert.equal(await match.count(),1);
  const other=paper.getByRole('checkbox',{name:/Spotlight review notes.*No estimate/});await other.waitFor();assert.equal(await other.count(),1);
  const selected=labels[(await match.innerText()).includes(labels[0])?0:1],unselected=labels.find(x=>x!==selected);
  assert.equal(await match.getByText(selected,{exact:true}).count(),1);
  const dockBefore=await box(dock);await snap('home-focused');
  step='visible preview exit opens real full Agenda';
  if(w===430){await link.focus();await page.keyboard.press('Enter');}else await link.tap();
  await agenda.getByText('All 113 tasks',{exact:true}).waitFor();assert.equal(await rows.count(),40);
  const selectedRow=exactRow(selected),otherRow=exactRow(unselected);await selectedRow.waitFor();await otherRow.waitFor();
  const id=(await selectedRow.getAttribute('data-testid')).replace('agenda-task-row-',''),otherId=(await otherRow.getAttribute('data-testid')).replace('agenda-task-row-','');assert.notEqual(id,otherId);
  await selectedRow.getByText('40 min',{exact:true}).waitFor();
  assert.equal(await selectedRow.getByRole('checkbox').getAttribute('aria-checked'),'false');assert.equal(await otherRow.getByRole('checkbox').getAttribute('aria-checked'),'false');
  await snap('agenda-matching-labels');assert.deepEqual(writes,[]);
  step='exact Home check on selected duplicate';
  await b('← Home').tap();await match.waitFor();await page.clock.runFor(350);const dockAfter=await box(dock);for(const k of ['x','y','width','height'])assert(Math.abs(dockBefore[k]-dockAfter[k])<=1,JSON.stringify({dockBefore,dockAfter}));
  await match.scrollIntoViewIfNeeded();await match.tap();await paper.getByText('2 of 112 done',{exact:true}).waitFor();
  assert.deepEqual(writes,[{action:'complete_occurrence',id}]);await other.waitFor();assert.equal(await other.getByText(unselected,{exact:true}).count(),1);
  await page.reload();await paper.getByText('2 of 112 done',{exact:true}).waitFor();await other.waitFor();assert.equal(await other.getByText(unselected,{exact:true}).count(),1);
  await b('Agenda').tap();await b('Filter & find').tap();await page.getByRole('radio',{name:'Show done tasks'}).tap();
  await agenda.getByText('Showing 2 of 113 tasks',{exact:true}).waitFor();await selectedRow.waitFor();assert.equal(await otherRow.count(),0);assert.equal(await selectedRow.getByRole('checkbox').getAttribute('aria-checked'),'true');await selectedRow.scrollIntoViewIfNeeded();await snap('exact-checked');
  step='ordinary Agenda undo and unchanged other identity';
  await selectedRow.getByRole('checkbox').tap();await agenda.getByText('Showing 1 of 113 tasks',{exact:true}).waitFor();
  assert.deepEqual(writes,[{action:'complete_occurrence',id},{action:'uncomplete_occurrence',id}]);
  await b('← Home').tap();await paper.getByText('1 of 112 done',{exact:true}).waitFor();await match.waitFor();assert.equal(await match.getByText(selected,{exact:true}).count(),1);await other.waitFor();
  if(w===390){
   step='dense preview respects an actual reserved rest window';
   await b('Chat with X').tap();await f('Message X').fill('Set aside time for rest today at 11:10 for 30 min');await b('Send message').tap();
   await f('Window start').waitFor();await b('Save window').tap();await b('Chat').tap();await f('Message X').waitFor();await b('Home').tap();
   await home.getByTestId('home-saved-window').getByText('Next saved window',{exact:true}).waitFor();await page.clock.fastForward(11*60000);
   await home.getByTestId('home-saved-window').getByText('Time set aside',{exact:true}).waitFor();
   assert.equal(await priority.count(),0);await nav.getByText('Today’s preview',{exact:true}).waitFor();
   assert.equal(await nav.getByText('More from today',{exact:true}).count(),0);await visible(link,content);
   const first=await box(paper.getByRole('checkbox').first());assert((await box(nav)).y+ (await box(nav)).height<=first.y+1);
   await snap('home-dense-protected');await page.reload();await home.getByTestId('home-saved-window').getByText('Time set aside',{exact:true}).waitFor();
   assert.equal(await priority.count(),0);await nav.getByText('Today’s preview',{exact:true}).waitFor();
  }
  if(w===430){
   step='account switch with one task keeps ordinary navigation, no previous labels';
   await b('Settings').tap();await b('Sign out').tap();await b('Sign in').waitFor();await login('returning@example.invalid','Returning River');await paper.getByText('River private task',{exact:true}).waitFor();
   assert.equal(await nav.count(),0);assert.equal(await paper.getByText(/Spotlight review notes/).count(),0);await b('See all in Agenda (1) →').waitFor();await snap('single-owner');
  }
  assert.deepEqual(writes,[{action:'complete_occurrence',id},{action:'uncomplete_occurrence',id}]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log(w+'px Home dense hierarchy and exact duplicate identity across Home, Agenda, explicit check, cold read and undo PASS');
 }catch(e){console.error('Dense Home failure',w,step,e,(await page.locator('body').innerText().catch(()=>'' )).slice(-4500),{writes,errors,external});await page.screenshot({path:out+'/failure-'+w+'.png'}).catch(()=>{});throw e;}
 finally{await ctx.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
