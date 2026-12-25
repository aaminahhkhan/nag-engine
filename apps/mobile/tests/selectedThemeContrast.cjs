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
 await page.screenshot({path:out+'/'+name+'-progress-'+w+'.png'});
 await t('Day by day').tap();await page.getByText('No saved Agenda entries',{exact:true}).first().waitFor();assert.equal(await t('Day by day').getAttribute('aria-selected'),'true');
 await selectedContrast(page,t('Day by day'),name+' days');await r('14 days').tap();assert.equal(await r('14 days').getAttribute('aria-checked'),'true');await selectedContrast(page,r('14 days'),name+' 14 days');
 await b('Home').tap();await b('Chat with X').tap();await b('Quick actions').tap();await settle();
 assert.equal(await b('Close quick actions').getAttribute('aria-expanded'),'true');await selectedContrast(page,b('Close quick actions'),name+' expanded Chat');
 await page.screenshot({path:out+'/'+name+'-quick-'+w+'.png'});
}
module.exports={verifyThemeControls,selectedContrast,ratio};
