const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');

const url=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8765/';
const output=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lifequest-room-shots';
fs.mkdirSync(output,{recursive:true});

async function checkRoom(browser,width,height){
  const context=await browser.newContext({viewport:{width,height},
    deviceScaleFactor:1,hasTouch:true,isMobile:true});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push('PAGEERROR: '+String(error)));
  page.on('requestfailed',request=>errors.push('REQUEST FAILED: '+request.url()+' '+(request.failure()?.errorText||'')));
  page.on('response',response=>{if(response.status()>=400) errors.push('HTTP '+response.status()+' '+response.url());});
  page.on('console',message=>{
    if(message.type()==='error') errors.push(message.text());
  });
  const prefix=width+'x'+height;
  try{
    await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
    await page.locator('[data-testid="lifequest-room-offline-preview"]').waitFor({timeout:12000});
    await page.getByText('X’s room',{exact:true}).waitFor({timeout:15000});
    await page.screenshot({path:path.join(output,prefix+'-chair.png')});

    // The airplane must visibly travel in the original room.
    await page.getByRole('button',{name:"Fold paper airplane on X's desk"}).click();
    await page.getByRole('button',{name:'Fold the paper'}).click();
    await page.getByRole('button',{name:/Tap to throw/}).click();
    await page.getByRole('img',{name:/Paper airplane flying across X's room/})
      .waitFor({state:'visible',timeout:8000});
    await page.waitForTimeout(450);
    await page.screenshot({path:path.join(output,prefix+'-airborne.png')});
    await page.getByRole('button',{name:'Pick up airplane from the floor'})
      .waitFor({state:'visible',timeout:8000});
    await page.screenshot({path:path.join(output,prefix+'-landed.png')});
    await page.getByRole('button',{name:'‹ Back'}).click();

    // Navigate without a menu-modal changing routes behind the user's back.
    await page.getByRole('button',{name:'Cupboard ›'}).click();
    await page.getByRole('button',{name:"Open X's cupboard doors"})
      .waitFor({state:'visible',timeout:12000});
    await page.screenshot({path:path.join(output,prefix+'-cupboard-closed.png')});
    await page.getByRole('button',{name:"Open X's cupboard doors"}).click();
    await page.getByRole('button',{name:'Close cupboard doors'}).waitFor({state:'visible',timeout:5000});
    await page.waitForTimeout(550);
    await page.screenshot({path:path.join(output,prefix+'-cupboard-open.png')});
    await page.getByRole('button',{name:'Close cupboard doors'}).click();
    await page.getByRole('button',{name:'‹ Chair'}).click();
    await page.getByRole('button',{name:"Fold paper airplane on X's desk"})
      .waitFor({state:'visible',timeout:12000});

    assert.deepEqual(errors,[],prefix+' browser console errors');
    process.stdout.write('PASS: '+prefix+' chair → physical airplane flight → cupboard → chair\n');
  }catch(error){
    await page.screenshot({path:path.join(output,prefix+'-failure.png')}).catch(()=>{});
    console.error('Browser errors at '+prefix+':',errors);
    console.error('Final URL:',page.url());
    console.error('Page body:',(await page.locator('body').innerText().catch(()=>'' )).slice(0,1200));
    console.error('Document HTML:',(await page.content().catch(()=>'' )).slice(0,1000));
    throw error;
  }finally{await context.close();}
}
(async()=>{
  // Use the Chromium bundle installed by Playwright CI, not a system Chrome channel.
  const browser=await chromium.launch({headless:true});
  try{
    for(const [width,height] of [[360,780],[390,844],[430,900]]) {
      await checkRoom(browser,width,height);
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
