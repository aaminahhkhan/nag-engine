const assert=require('node:assert/strict');
const luminance=rgb=>rgb.map(v=>{const c=v/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
const ratio=(a,b)=>(Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05);
async function selectedContrast(page,locator,name,pressed=false){
 await locator.waitFor();await locator.scrollIntoViewIfNeeded();
 const effective=()=>locator.evaluate(e=>{
   const c=el=>getComputedStyle(el),rgb=s=>s.match(/[\d.]+/g).map(Number),mix=(fg,bg,opacity)=>fg.map((n,i)=>n*opacity+bg[i]*(1-opacity));
   let backdrop=[255,255,255];const parents=[];for(let p=e.parentElement;p;p=p.parentElement)parents.unshift(p);
   for(const p of parents){const paint=rgb(c(p).backgroundColor);if(paint.length>=3)backdrop=mix(paint.slice(0,3),backdrop,paint[3]??1);}
   const paint=rgb(c(e).backgroundColor),ink=rgb(c(e.firstElementChild||e).color),opacity=Number(c(e).opacity);
   return {bg:mix(paint.slice(0,3),backdrop,opacity*(paint[3]??1)),fg:mix(ink.slice(0,3),backdrop,opacity),border:c(e).borderBottomColor,opacity};
 });
 const data=await effective(),normal=ratio(data.bg,data.fg);
 console.log(name+' normal '+normal.toFixed(2));
 assert(normal>=4.5,name+' selected label contrast '+normal);
 if(pressed){const rect=await locator.boundingBox();await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);await page.mouse.down();
  try{await page.waitForFunction(el=>getComputedStyle(el).borderBottomColor!==el.dataset.qaRestBorder,await locator.evaluateHandle((e,b)=>{e.dataset.qaRestBorder=b;return e},data.border),{timeout:3000});const down=await effective(),r=ratio(down.bg,down.fg);console.log(name+' pressed '+r.toFixed(2));assert(r>=4.5,name+' pressed label contrast '+r);}
  finally{await page.mouse.up();}
 }
}
async function verifyThemeControls(page,out,w,name){
 const b=n=>page.getByRole('button',{name:n,exact:true}),t=n=>page.getByRole('tab',{name:n,exact:true}),r=n=>page.getByRole('radio',{name:n,exact:true});
 const settle=()=>page.waitForFunction(()=>Number(getComputedStyle(document.querySelector('[data-testid="lifequest-route-stage"]')).opacity)>=.999);
 await b('Home').tap();await b('Progress journal').tap();await t('Overview').waitFor();await settle();await page.getByTestId('progress-agenda-summary').getByText('Checked',{exact:true}).waitFor();
 assert.equal(await t('Overview').getAttribute('aria-selected'),'true');await selectedContrast(page,t('Overview'),name+' Overview',true);await selectedContrast(page,r('7 days'),name+' 7 days');
 const overview=page.getByTestId('progress-panel-overview'),days=page.getByTestId('progress-panel-days');
 const group=overview.getByRole('radiogroup',{name:'Activity dates'}),dates=group.getByRole('radio');
 await group.waitFor();assert.equal(await dates.count(),7);
 const chosen=group.locator('[role=radio][aria-checked=true]');
 assert.equal(await chosen.count(),1);assert.equal(await dates.last().getAttribute('aria-checked'),'true');
 assert.equal(await dates.evaluateAll(nodes=>nodes.filter(n=>n.tabIndex===0).length),1,'one date keyboard tab stop');
 await chosen.focus();await page.keyboard.press('ArrowLeft');assert.equal(await dates.nth(5).getAttribute('aria-checked'),'true');assert.equal(await dates.nth(5).evaluate(el=>el===document.activeElement),true);
 await selectedContrast(page,dates.nth(5),name+' selected date');
 await page.keyboard.press('Home');assert.equal(await dates.first().getAttribute('aria-checked'),'true');
 await page.keyboard.press('ArrowLeft');assert.equal(await dates.last().getAttribute('aria-checked'),'true');
 await page.keyboard.press('Home');await page.keyboard.press('End');assert.equal(await dates.last().getAttribute('aria-checked'),'true');assert.equal(await dates.last().evaluate(el=>el===document.activeElement),true);
 await page.screenshot({path:out+'/'+name+'-progress-'+w+'.png'});
 await t('Day by day').tap();await days.getByText('No saved Agenda entries',{exact:true}).first().waitFor();assert.equal(await t('Day by day').getAttribute('aria-selected'),'true');assert.equal(await overview.getAttribute('aria-hidden'),'true');assert.notEqual(await days.getAttribute('aria-hidden'),'true');
 const geometry=await days.evaluate(el=>({panel:el.getBoundingClientRect().toJSON(),scrollLeft:el.scrollLeft,clientWidth:el.clientWidth,scrollWidth:el.scrollWidth,first:el.querySelector('[data-testid^=progress-day-]')?.getBoundingClientRect().toJSON()}));
 console.log(name+' day geometry '+JSON.stringify(geometry));
 assert(geometry.scrollLeft===0&&geometry.scrollWidth<=geometry.clientWidth+1&&geometry.first&&geometry.first.x>=geometry.panel.x+10&&geometry.first.right<=geometry.panel.right-10,name+' day records must stay inside padded panel');
 await selectedContrast(page,t('Day by day'),name+' days');await r('14 days').tap();assert.equal(await r('14 days').getAttribute('aria-checked'),'true');await selectedContrast(page,r('14 days'),name+' 14 days');
 await b('Home').tap();await b('Chat with X').tap();await b('Quick actions').tap();await settle();
 assert.equal(await b('Close quick actions').getAttribute('aria-expanded'),'true');await selectedContrast(page,b('Close quick actions'),name+' expanded Chat');
 const purpose=b('Filter actions by purpose'),tray=page.getByTestId('chat-quick-tools');
 await purpose.waitFor();await purpose.scrollIntoViewIfNeeded();
 const labelPaint=async locator=>locator.evaluate(el=>{
  const rgb=s=>s.match(/[\d.]+/g).map(Number),mix=(fg,bg,opacity)=>fg.map((n,i)=>n*opacity+bg[i]*(1-opacity));
  const nodes=[];for(let p=el;p;p=p.parentElement)nodes.unshift(p);
  let bg=[255,255,255];for(const node of nodes){const paint=rgb(getComputedStyle(node).backgroundColor);if(paint.length>=3)bg=mix(paint.slice(0,3),bg,paint[3]??1);}
  return {bg,fg:rgb(getComputedStyle(el).color).slice(0,3)};
 });
 const readable=async(locator,label)=>{const paint=await labelPaint(locator);assert(ratio(paint.bg,paint.fg)>=4.5,name+' '+label+' contrast '+ratio(paint.bg,paint.fg));return paint.bg.join(',');};
 await readable(purpose.getByText('Browse by purpose',{exact:true}),'purpose caption');
 await readable(purpose.getByText(/All actions ·/),'purpose value');
 const headers=tray.getByTestId('chat-action-sections').getByRole('heading');
 const tones=[];for(let i=0;i<await headers.count();i++)tones.push(await readable(headers.nth(i),'purpose group '+i));
 assert(new Set(tones).size>=3,name+' distinct planning, care and records section tones');
 await purpose.tap();await b('Show Daily care actions').tap();await readable(purpose.getByText(/Daily care ·/),'selected purpose');await selectedContrast(page,b('Show all category actions'),name+' purpose reset');
 await page.screenshot({path:out+'/'+name+'-purpose-'+w+'.png'});await b('Show all category actions').tap();
 await page.screenshot({path:out+'/'+name+'-quick-'+w+'.png'});
}
module.exports={verifyThemeControls,selectedContrast,ratio};
